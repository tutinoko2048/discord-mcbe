import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';
import { gray, green } from 'colorette';
import {
  DisconnectReason,
  ActionId,
  type DiscordChat,
  type ResponseData,
  type ServerBoundApplicationRequestPacket,
  type ServerBoundNotificationPacket,
} from '@discord-mcbe/shared';
import { ServerNetBridgeServer, type ISession, WebSocketBridgeServer, SocketSession } from './transport';
import {
  describeListenError,
  formatHostPort,
  isSpecificHost,
  listenHostSuffix,
} from './transport/listen-address';
import { _t, Logger } from '../util';
import { WorldConnectEvent, WorldDisconnectEvent } from '../events';

import type { RawMessage } from '@minecraft/server';
import type { Application } from '../application';
import { ScriptWorld } from './bridge';

export class MinecraftHandler {
  private readonly logger: Logger;

  public readonly socket: WebSocketBridgeServer;
  public readonly script: ServerNetBridgeServer;

  public readonly worlds = new Map<ISession, ScriptWorld>();

  /** Add-ons already warned about because their chat was dropped by `allow_addon_messages`. */
  private readonly rejectedChatSources = new Set<string>();

  constructor(private readonly app: Application) {
    this.logger = new Logger('Minecraft', this.app.config);
    const handlePacket = (
      session: ISession,
      packet: ServerBoundApplicationRequestPacket | ServerBoundNotificationPacket,
    ) => this.handlePacket(session, packet);
    const { BRIDGE_HOST: bridgeHost, SOCKET_HOST: socketHost } = this.app.env;
    this.script = new ServerNetBridgeServer({
      port: this.app.env.BRIDGE_PORT,
      host: bridgeHost || undefined,
      handlePacket,
    });
    this.socket = new WebSocketBridgeServer(
      this.app,
      {
        port: this.app.env.SOCKET_PORT,
        // Left out when unset, so socket-be keeps listening on all interfaces.
        ...(socketHost ? { webSocketOptions: { host: socketHost } } : {}),
        debug: this.app.config.debug,
        disableEncryption: this.app.config.bridge.disable_encryption,
      },
      handlePacket,
    );

    this.socket.on('clientConnect', this.onClientConnect.bind(this));
    this.script.on('clientConnect', this.onClientConnect.bind(this));
    this.socket.on('clientDisconnect', this.onClientDisconnect.bind(this));
    this.script.on('clientDisconnect', this.onClientDisconnect.bind(this));
    this.socket.on('sessionDestroy', this.onSessionDestroy.bind(this));
    this.script.on('sessionDestroy', this.onSessionDestroy.bind(this));
    this.socket.on('open', this.onOpen.bind(this));
    this.script.on('error', this.onError.bind(this));

    this.logger.debug('Initialized');
  }

  async start(): Promise<void> {
    const host = this.app.env.BRIDGE_HOST;
    try {
      await this.script.start();
    } catch (error) {
      throw describeListenError(error, 'BRIDGE_HOST', host);
    }
    this.logger.info(_t('console.script.ready', this.script.port) + listenHostSuffix(host));
  }

  async stop() {
    await this.socket.server.stop();
    await this.script.stop();
  }

  getWorlds(): ScriptWorld[] {
    return Array.from(this.worlds.values());
  }

  getWorldBySession(session: ISession): ScriptWorld | undefined {
    return this.worlds.get(session);
  }

  async broadcastCommand(command: string) {
    return await Promise.allSettled(this.getWorlds().map((world) => world.runCommand(command)));
  }

  async broadcastMessage(message: string | RawMessage | (string | RawMessage)[]): Promise<void> {
    await Promise.allSettled(this.getWorlds().map((world) => world.sendMessage(message)));
  }

  /** Sends a chat message relayed from Discord to every world. */
  async broadcastDiscordChat(chat: DiscordChat): Promise<void> {
    await Promise.allSettled(this.getWorlds().map((world) => world.sendDiscordChat(chat)));
  }

  private onClientConnect(session: ISession) {
    this.logger.debug('onClientConnect', session.id);
  }

  private onClientDisconnect(session: ISession, reason: DisconnectReason) {
    this.logger.debug('onClientDisconnect', session.id, DisconnectReason[reason]);
  }

  private onSessionDestroy(session: ISession) {
    this.logger.debug('onSessionDestroy', session.id);
    const world = this.worlds.get(session);
    if (!world) return;
    new WorldDisconnectEvent(this.app, world).emit();
    this.worlds.delete(session);
  }

  private onOpen() {
    const { SOCKET_HOST: host, SOCKET_PORT: port } = this.app.env;
    this.logger.info(_t('console.socket.ready', port) + listenHostSuffix(host));
    this.logger.info(_t('console.socket.command'));
    if (isSpecificHost(host)) {
      // Only this address accepts connections, so the localhost and network hints would not all work.
      this.logger.info(`  Address: ${green(`/connect ${formatHostPort(host, port)}`)}`);
      return;
    }
    this.logger.info(`  Local:   ${green(`/connect localhost:${port}`)}`);
    const networkCommands = getNetworkIPv4Addresses().map(({ address, interfaceName }) => ({
      command: `/connect ${address}:${port}`,
      interfaceName,
    }));
    const commandWidth = Math.max(0, ...networkCommands.map(({ command }) => command.length));
    for (const { command, interfaceName } of networkCommands) {
      this.logger.info(`  Network: ${green(command.padEnd(commandWidth))}  ${gray(interfaceName)}`);
    }
  }

  private onError(error: Error) {
    this.logger.error(error);
  }

  private handlePacket(
    session: ISession,
    packet: ServerBoundApplicationRequestPacket | ServerBoundNotificationPacket,
  ): ResponseData<ActionId.WorldInitialize> | null {
    switch (packet.type) {
      case ActionId.WorldInitialize: {
        const world = new ScriptWorld(this.app, session, session instanceof SocketSession);
        this.worlds.set(session, world);
        world.onInitialize(packet.data);
        new WorldConnectEvent(this.app, world).emit();
        return { settings: { allowAddonMessages: this.app.config.bot.allow_addon_messages } };
      }

      case ActionId.PlayerJoin: {
        const world = this.getWorldBySession(session);
        if (!world) throw new Error(`World not found: ${session.id}`);
        world.onPlayerJoin(packet.data.player);
        return null;
      }

      case ActionId.PlayerLeave: {
        const world = this.getWorldBySession(session);
        if (!world) throw new Error(`World not found: ${session.id}`);
        world.onPlayerLeave(packet.data.playerUniqueId);
        return null;
      }

      case ActionId.PlayerDie: {
        const world = this.getWorldBySession(session);
        if (!world) throw new Error(`World not found: ${session.id}`);
        world.onPlayerDie(packet.data.playerUniqueId, packet.data.cause, packet.data.damagingEntity);
        return null;
      }

      case ActionId.ChatSend: {
        const world = this.getWorldBySession(session);
        if (!world) throw new Error(`World not found: ${session.id}`);
        const { senderUniqueId, message, formatting, source } = packet.data;
        if (source !== undefined && !this.app.config.bot.allow_addon_messages) {
          if (!this.rejectedChatSources.has(source)) {
            this.rejectedChatSources.add(source);
            this.logger.warn(
              `Dropped chat from add-on "${source}" in ${world.name} because bot.allow_addon_messages is false.`,
            );
          }
          return null;
        }
        world.onChatSend(senderUniqueId, message, formatting, source);
        return null;
      }

      case ActionId.DiscordSend: {
        if (!this.app.config.bot.allow_addon_messages) return null;
        const world = this.getWorldBySession(session);
        if (!world) throw new Error(`World not found: ${session.id}`);
        void this.app.bot
          .sendApiMessage(packet.data.message, packet.data.source)
          .catch((error) => this.logger.error(`Failed to send IPC message from ${world.name}:`, error));
        return null;
      }

      default:
        return assertNever(packet);
    }
  }
}

export function getNetworkIPv4Addresses(
  interfaces: Record<
    string,
    Pick<NetworkInterfaceInfo, 'address' | 'family' | 'internal'>[] | undefined
  > = networkInterfaces(),
): { address: string; interfaceName: string }[] {
  const addresses = new Map<string, string>();
  for (const [interfaceName, entries] of Object.entries(interfaces)) {
    for (const { address, family, internal } of entries ?? []) {
      if (family === 'IPv4' && !internal && !addresses.has(address)) addresses.set(address, interfaceName);
    }
  }
  return [...addresses].map(([address, interfaceName]) => ({ address, interfaceName }));
}

function assertNever(value: never): never {
  throw new Error(`Unsupported server-bound packet: ${String(value)}`);
}
