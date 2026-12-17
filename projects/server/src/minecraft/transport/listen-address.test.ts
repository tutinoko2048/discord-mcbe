import { describe, expect, test } from 'bun:test';
import { describeListenError, formatHostPort, isSpecificHost, listenHostSuffix } from './listen-address';

describe('listen address helpers', () => {
  test('treats an unset host and wildcards as listening on all interfaces', () => {
    expect(isSpecificHost('')).toBe(false);
    expect(isSpecificHost('0.0.0.0')).toBe(false);
    expect(isSpecificHost('::')).toBe(false);
    expect(isSpecificHost('127.0.0.1')).toBe(true);
    expect(isSpecificHost('::1')).toBe(true);
  });

  test('brackets IPv6 addresses when formatting host and port', () => {
    expect(formatHostPort('127.0.0.1', 3063)).toBe('127.0.0.1:3063');
    expect(formatHostPort('localhost', 3063)).toBe('localhost:3063');
    expect(formatHostPort('::1', 3063)).toBe('[::1]:3063');
  });

  test('adds the host to the startup log only when it is set', () => {
    expect(listenHostSuffix('')).toBe('');
    expect(listenHostSuffix('127.0.0.1')).toBe(' (host: 127.0.0.1)');
  });
});

describe('describeListenError', () => {
  const unavailable = Object.assign(new Error('listen EADDRNOTAVAIL'), { code: 'EADDRNOTAVAIL' });

  test('names the variable and host when the address is not available', () => {
    const error = describeListenError(unavailable, 'SOCKET_HOST', '192.0.2.1') as Error;
    expect(error.message).toContain('SOCKET_HOST=192.0.2.1');
    expect(error.message).toContain('not an address of this machine');
    expect(error.cause).toBe(unavailable);
  });

  test('returns other errors as they are', () => {
    const inUse = Object.assign(new Error('listen EADDRINUSE'), { code: 'EADDRINUSE' });
    expect(describeListenError(inUse, 'SOCKET_HOST', '127.0.0.1')).toBe(inUse);
    expect(describeListenError(unavailable, 'SOCKET_HOST', '')).toBe(unavailable);
    expect(describeListenError('not an error', 'SOCKET_HOST', '127.0.0.1')).toBe('not an error');
  });
});
