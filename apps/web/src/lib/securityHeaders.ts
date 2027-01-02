type Header = { key: string; value: string };

type SecurityHeaderOptions = {
  isDevelopment: boolean;
  /** PostHog host. It also serves the recorder and survey scripts. */
  posthogHost?: string;
};

/**
 * Headers for every page and API route.
 *
 * Scripts may only come from this app and the hosts listed here. Inline scripts
 * stay allowed: Next.js needs them, and a nonce would turn every static
 * marketing page into a dynamic one.
 */
export function getSecurityHeaders(options: SecurityHeaderOptions): Header[] {
  return [
    {
      key: "Content-Security-Policy",
      value: getContentSecurityPolicy(options),
    },
    // For browsers that don't support `frame-ancestors`.
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Form links can carry hidden field values, so other sites never see them.
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      // Photo and video questions use the camera and microphone.
      value: "camera=(self), microphone=(self), geolocation=(), payment=()",
    },
  ];
}

function getContentSecurityPolicy({
  isDevelopment,
  posthogHost,
}: SecurityHeaderOptions): string {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'",
      // React and the Next.js dev server use eval for debugging.
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
      ...getPosthogOrigins(posthogHost),
      // Google Picker
      "https://apis.google.com",
      "https://sponsoranysite.com",
    ],
    "style-src": ["'self'", "'unsafe-inline'"],
    "font-src": ["'self'", "data:"],
    // Form owners can use a logo from any website.
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "media-src": ["'self'", "blob:", "https:"],
    // Uploads go straight to the storage host and live updates to the realtime
    // server. Both addresses are chosen by whoever runs ConvoForm.
    "connect-src": ["'self'", "https:", "wss:", "ws:"],
    "worker-src": ["'self'", "blob:"],
    "frame-src": [
      "https://docs.google.com",
      "https://drive.google.com",
      "https://content.googleapis.com",
      "https://accounts.google.com",
    ],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };

  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

/** PostHog Cloud serves its scripts from a separate `-assets` host. */
function getPosthogOrigins(host: string | undefined): string[] {
  if (!host || !URL.canParse(host)) {
    return [];
  }

  const { origin } = new URL(host);
  const assets = origin.replace(
    /^https:\/\/(us|eu)\.i\./,
    "https://$1-assets.i.",
  );
  return [...new Set([origin, assets])];
}
