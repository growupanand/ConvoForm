import "@convoform/channels/src/env";

const nextConfig = {
  typescript: { ignoreBuildErrors: true },
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
