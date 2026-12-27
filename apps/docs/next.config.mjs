import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();

/** Pages of the previous docs site. Other sites and older releases link here. */
const movedPages = {
  "/getting-started/self-hosting": "/self-hosting",
  "/getting-started/supported-ai-providers": "/self-hosting/ai-models",
  "/concepts/core-concepts": "/how-it-works",
  "/concepts/conversation-flow": "/how-it-works",
  "/concepts/form-creation": "/build/create-a-form",
  "/concepts/hidden-fields": "/share/links-and-hidden-fields",
  "/concepts/languages": "/build/languages",
  "/concepts/supported-field-types": "/build/answer-types",
  "/concepts/integrations": "/integrations/google-sheets",
  "/concepts/integrations/google-sheets": "/integrations/google-sheets",
  "/concepts/integrations/spreadsheets": "/build/start-from-a-spreadsheet",
  "/concepts/integrations/webhooks": "/integrations/webhooks",
  "/concepts/tracing": "/self-hosting/tracing",
};

/** @type {import("next").NextConfig} */
const config = {
  reactStrictMode: true,
  // Same as apps/web: don't let `next dev` write an AGENTS.md here.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  async redirects() {
    return Object.entries(movedPages).map(([source, destination]) => ({
      source,
      destination,
      permanent: true,
    }));
  },
  async rewrites() {
    return [
      // Every page is also served as Markdown, for example /quickstart.md
      { source: "/:path*.md", destination: "/llms.mdx/:path*.md" },
    ];
  },
};

export default withMDX(config);
