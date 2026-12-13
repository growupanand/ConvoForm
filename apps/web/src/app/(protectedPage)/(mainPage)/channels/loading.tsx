import { PageShell } from "../_components/pageShell";
import { ChannelConnectionsListLoading } from "./_components/channelConnectionsListLoading";

export default function Loading() {
  return (
    <PageShell title="Channels">
      <ChannelConnectionsListLoading />
    </PageShell>
  );
}
