import { once } from 'node:events';
import { createServer } from 'node:net';
import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from 'bun:test';
import { MinecraftHandler } from './minecraft';
import { initialize } from '../util';

import type { Application } from '../application';

describe('MinecraftHandler listen host', () => {
  let info: Mock<typeof console.info>;

  beforeEach(() => {
    initialize('en-US', {});
    info = spyOn(console, 'info').mockImplementation(() => {});
  });

  afterEach(() => info.mockRestore());

  const logged = () => info.mock.calls.map((call) => call.join(' ')).join('\n');

  test('gives neither server a host when the variables are empty', async () => {
    const handler = await createHandler({ SOCKET_HOST: '', BRIDGE_HOST: '' });
    try {
      const { port } = handler.socket.server.options;
      // Only the port, exactly as before the host variables existed.
      expect(handler.socket.server.options.webSocketOptions).toStrictEqual({ port });
      expect(handler.script.host).toBeUndefined();
      expect(logged()).toContain(`/connect localhost:${port}`);
      expect(logged()).not.toContain('(host:');
    } finally {
      await handler.stop();
    }
  });

  test('gives each server its own host', async () => {
    const handler = await createHandler({ SOCKET_HOST: '127.0.0.1', BRIDGE_HOST: '::1' });
    try {
      const { port } = handler.socket.server.options;
      expect(handler.socket.server.options.webSocketOptions?.host).toBe('127.0.0.1');
      expect(handler.script.host).toBe('::1');
      // Only the chosen address accepts connections, so it is the only command suggested.
      expect(logged()).toContain(`/connect 127.0.0.1:${port}`);
      expect(logged()).not.toContain('/connect localhost');
    } finally {
      await handler.stop();
    }
  });
});

async function createHandler(hosts: { SOCKET_HOST: string; BRIDGE_HOST: string }): Promise<MinecraftHandler> {
  const app = {
    config: { debug: false, bridge: { disable_encryption: false } },
    env: { SOCKET_PORT: await getAvailablePort(), BRIDGE_PORT: await getAvailablePort(), ...hosts },
  } as unknown as Application;
  const handler = new MinecraftHandler(app);
  // socket-be starts listening in its constructor; wait so that stop() closes a running server.
  await once(handler.socket.server.network.wss, 'listening');
  return handler;
}

async function getAvailablePort(): Promise<number> {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Failed to allocate test port');
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  return address.port;
}
