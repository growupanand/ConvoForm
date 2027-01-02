import createMDX from "@next/mdx";
import { withPostHogConfig } from "@posthog/nextjs-config";
import type { NextConfig } from "next";

// Validate environment variables
import "./src/env";
import { getSecurityHeaders } from "./src/lib/securityHeaders";

const nextConfig = {
  output: "standalone",
  reactStrictMode: true,
  poweredByHeader: false,
  agentRules: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "github.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
  experimental: {
    agentUpgrade: false,
    optimizePackageImports: [
      "@convoform/ai",
      "@convoform/ui",
      "@convoform/db",
      "@convoform/api",
      "@convoform/common",
      "@convoform/tailwind-config",
      "@convoform/websocket-client",
      "@tanstack/react-query",
      "@trpc/react-query",
      "@trpc/server",
      "lucide-react",
      "zod",
      "@convoform/file-storage",
    ],
    // ppr: true,
  },
  // Configure `pageExtensions` to include MDX files
  pageExtensions: ["js", "jsx", "mdx", "ts", "tsx"],
  transpilePackages: [
    "@convoform/ai",
    "@convoform/ui",
    "@convoform/db",
    "@convoform/api",
    "@convoform/common",
    "@convoform/websocket-client",
    "@convoform/file-storage",
  ],

  typescript: { ignoreBuildErrors: true },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: getSecurityHeaders({
          isDevelopment: process.env.NODE_ENV === "development",
          posthogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST,
        }),
      },
      {
        source: "/api/:path*",
        headers: [
          {
            key: "Access-Control-Allow-Origin",
            value: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
          },
          {
            key: "Access-Control-Allow-Methods",
            value: "GET, POST, PUT, DELETE, OPTIONS",
          },
          {
            key: "Access-Control-Allow-Headers",
            value: "Content-Type, Authorization",
          },
        ],
      },
    ];
  },
} satisfies NextConfig;

const withMDX = createMDX({
  // Add markdown plugins here, as desired
  options: {
    remarkPlugins: [
      // Note: comment out to make turbopack work
      // [remarkGfm, remarkGFMOptions]
    ],
    rehypePlugins: [],
  },
}) as (config: NextConfig) => NextConfig;

// Enable bundle analyzer in production build
// const analyzeBundles = withBundleAnalyzer({
//   enabled: process.env.ANALYZE === 'true',
// });

// // Apply all plugins
// export default analyzeBundles(withMDX(nextConfig));
// export default withMDX(nextConfig);

function getFinalNextConfig() {
  if (process.env.POSTHOG_API_KEY && process.env.POSTHOG_ENV_ID) {
    return withPostHogConfig(withMDX(nextConfig), {
      personalApiKey: process.env.POSTHOG_API_KEY ?? "", // Personal API Key
      envId: process.env.POSTHOG_ENV_ID ?? "", // Environment ID
      host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "", // (optional), defaults to https://us.posthog.com
      sourcemaps: {
        // (optional)
        enabled: true, // (optional) Enable sourcemaps generation and upload, default to true on production builds
        project: "my-application", // (optional) Project name, defaults to repository name
        version: "1.0.0", // (optional) Release version, defaults to current git commit
        deleteAfterUpload: true, // (optional) Delete sourcemaps after upload, defaults to true
      },
    });
  }

  return withMDX(nextConfig);
}

export default getFinalNextConfig();
