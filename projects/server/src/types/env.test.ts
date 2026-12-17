import { describe, expect, test } from 'bun:test';
import { envSchema } from './env';

const required = { DISCORD_TOKEN: 'token', GUILD_ID: '1', CHANNEL_ID: '2' };

describe('envSchema listen hosts', () => {
  test('leaves the hosts undefined when they are unset', () => {
    const env = envSchema.parse(required);
    expect(env.SOCKET_HOST).toBeUndefined();
    expect(env.BRIDGE_HOST).toBeUndefined();
  });

  test('accepts addresses and trims surrounding whitespace', () => {
    const env = envSchema.parse({ ...required, SOCKET_HOST: '127.0.0.1', BRIDGE_HOST: ' ::1 ' });
    expect(env.SOCKET_HOST).toBe('127.0.0.1');
    expect(env.BRIDGE_HOST).toBe('::1');
  });

  test('keeps an empty value empty instead of choosing an address', () => {
    const env = envSchema.parse({ ...required, SOCKET_HOST: '', BRIDGE_HOST: '  ' });
    expect(env.SOCKET_HOST).toBe('');
    expect(env.BRIDGE_HOST).toBe('');
  });
});
