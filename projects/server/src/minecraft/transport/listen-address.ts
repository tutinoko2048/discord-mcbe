const WILDCARD_HOSTS = new Set(['0.0.0.0', '::']);

/** Whether `host` limits listening to one address, as opposed to being unset or a wildcard. */
export function isSpecificHost(host: string): boolean {
  return host !== '' && !WILDCARD_HOSTS.has(host);
}

/** Formats `host:port` for display, bracketing IPv6 addresses. */
export function formatHostPort(host: string, port: number): string {
  return host.includes(':') ? `[${host}]:${port}` : `${host}:${port}`;
}

/** Startup-log suffix naming the listen address. Empty when listening on all interfaces. */
export function listenHostSuffix(host: string): string {
  return host ? ` (host: ${host})` : '';
}

/**
 * Explains a listen failure caused by a host that does not belong to this machine, naming the environment
 * variable to fix. Any other error is returned as it is.
 */
export function describeListenError(error: unknown, envName: string, host: string): unknown {
  if (!host || !Error.isError(error) || (error as NodeJS.ErrnoException).code !== 'EADDRNOTAVAIL') {
    return error;
  }
  return new Error(
    `Cannot listen on ${envName}=${host} because it is not an address of this machine. ` +
      `Set ${envName} to one of this machine's addresses, or remove it to listen on all interfaces.`,
    { cause: error },
  );
}
