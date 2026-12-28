import {
  PermissionFieldset,
  ReadOnlyNotice,
} from "@/components/common/readOnlyAccess";
import type { Metadata } from "next";
import { PageShell } from "../_components/pageShell";
import { ChannelConnectionsList } from "./_components/channelConnectionsList";

export const metadata: Metadata = {
  title: "Channels",
};

/**
 * Server component for the centralized Channels management page.
 * Displays all channel connections across every form in the current organization.
 *
 * @example
 * ```tsx
 * <ChannelsPage />
 * ```
 */
export default function ChannelsPage() {
  return (
    <PageShell title="Channels">
      <ReadOnlyNotice permissions={{ channel: ["manage"] }} />
      <PermissionFieldset permissions={{ channel: ["manage"] }}>
        <ChannelConnectionsList />
      </PermissionFieldset>
    </PageShell>
  );
}
