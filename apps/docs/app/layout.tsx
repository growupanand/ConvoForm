import { appName, siteUrl } from "@/lib/shared";
import { RootProvider } from "fumadocs-ui/provider/next";
import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { bricolageGrotesque, jetBrainsMono } from "./fonts";
import "./global.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: appName, template: `%s | ${appName}` },
  description: "How to build, share and self-host forms with ConvoForm.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${GeistSans.variable} ${jetBrainsMono.variable} ${bricolageGrotesque.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-screen flex-col font-sans">
        <RootProvider theme={{ hotKey: false }}>{children}</RootProvider>
      </body>
    </html>
  );
}
