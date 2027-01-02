type RequestContext = {
  headers?: Headers;
  req?: Request;
};

/**
 * Resolve the caller's IP from the proxy headers added by the hosting platform.
 * Falls back to a stable value so anonymous callers still share a bucket.
 *
 * Every proxy adds the address it received the request from at the end of
 * `x-forwarded-for`, so only the last entries can be trusted. A caller can put
 * anything before them. `TRUSTED_PROXY_COUNT` is the number of proxies in front
 * of ConvoForm, 1 by default.
 */
export function getClientIp(ctx: RequestContext): string {
  const headers = ctx.headers ?? ctx.req?.headers;
  const forwardedIps = (headers?.get("x-forwarded-for") ?? "")
    .split(",")
    .map((ip) => ip.trim())
    .filter(Boolean);

  return (
    forwardedIps.at(-getTrustedProxyCount()) ??
    // Fewer entries than proxies: the closest one is still the safest.
    forwardedIps.at(-1) ??
    headers?.get("x-real-ip") ??
    "unknown"
  );
}

function getTrustedProxyCount(): number {
  const count = Number(process.env.TRUSTED_PROXY_COUNT);
  return Number.isInteger(count) && count > 0 ? count : 1;
}
