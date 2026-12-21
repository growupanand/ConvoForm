import "@convoform/channels/src/env";

const nextConfig = {
  output: "standalone",
  typescript: { ignoreBuildErrors: true },
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
