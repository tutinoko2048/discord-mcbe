import { once } from 'node:events';
import { createServer } from 'node:net';
import { describe, expect, test } from 'bun:test';
import { WebSocketBridgeServer } from './server';

import type { Application } from '../../../application';

describe('WebSocketBridgeServer', () => {
  test('passes the listen host through to socket-be', async () => {
    const port = await getAvailablePort();
    const app = { config: {}, env: { SOCKET_HOST: '127.0.0.1' } } as unknown as Application;
    const bridge = new WebSocketBridgeServer(
      app,
      { port, webSocketOptions: { host: '127.0.0.1' } },
      () => null,
    );
    try {
      await once(bridge, 'open');
      expect(bridge.server.network.wss.address()).toMatchObject({ address: '127.0.0.1', port });
    } finally {
      await bridge.server.stop();
    }
  });
});

async function getAvailablePort(): Promise<number> {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Failed to allocate test port');
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  return address.port;
}
