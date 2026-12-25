/** Hostnames that always resolve to the machine running the app. */
export function isLocalHost(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "127.0.0.1" ||
    hostname === "0.0.0.0" ||
    hostname === "::1" ||
    hostname === "[::1]" ||
    hostname === "host.docker.internal"
  );
}

export function isLocalDatabaseUrl(databaseUrl: string | undefined) {
  if (!databaseUrl) {
    return false;
  }

  try {
    return isLocalHost(new URL(databaseUrl).hostname);
  } catch {
    return false;
  }
}
