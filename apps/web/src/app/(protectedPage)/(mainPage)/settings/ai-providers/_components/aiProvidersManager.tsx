"use client";

import { Button, Skeleton } from "@convoform/ui";
import { TriangleAlert } from "lucide-react";

import { authClient } from "@/lib/auth-client";
import { api } from "@/trpc/react";
import {
  type AiProviderList,
  getFailureNotice,
  getLimitsNote,
} from "./aiProviders.utils";
import { ConnectedProviders } from "./connectedProviders";
import { ModelChoices } from "./modelChoices";

export function AiProvidersManager() {
  const { data: session, isPending: isSessionPending } =
    authClient.useSession();
  const { data: organization, isPending: isOrganizationPending } =
    authClient.useActiveOrganization();
  const { data, isPending, isError, refetch, isRefetching } =
    api.aiProvider.list.useQuery();

  if (isError && !data) {
    return (
      <div className="flex flex-col items-start gap-3 py-6">
        <p className="text-sm text-muted-foreground">
          Could not load your AI providers.
        </p>
        <Button
          variant="outline"
          onClick={() => refetch()}
          disabled={isRefetching}
        >
          Try again
        </Button>
      </div>
    );
  }

  if (isPending || isSessionPending || isOrganizationPending) {
    return <AiProvidersSkeleton />;
  }

  // Only decides what is shown. The server checks the role on every change.
  const role = organization?.members.find(
    ({ userId }) => userId === session?.user.id,
  )?.role;

  return (
    <AiProvidersContent
      list={data}
      canManage={role === "owner" || role === "admin"}
    />
  );
}

function AiProvidersContent({
  list,
  canManage,
}: Readonly<{ list: AiProviderList; canManage: boolean }>) {
  return (
    <div className="max-w-3xl space-y-8">
      <div className="space-y-4">
        <p className="max-w-[65ch] text-sm text-muted-foreground">
          Use your own AI account. Your key is stored encrypted, and we never
          show it again after you save it. Your AI provider bills you for what
          you use.
          {!canManage && " Only owners and admins can change these settings."}
        </p>
        <FailureNotice notice={getFailureNotice(list)} />
      </div>
      <ConnectedProviders
        credentials={list.credentials}
        settings={list.settings}
        canManage={canManage}
      />
      <ModelChoices
        credentials={list.credentials}
        settings={list.settings}
        canManage={canManage}
      />
      <section aria-labelledby="ai-limits" className="space-y-1">
        <h2 id="ai-limits" className="text-base font-semibold">
          Free limits
        </h2>
        <p className="max-w-[65ch] text-sm text-muted-foreground">
          {getLimitsNote(list)}
        </p>
      </section>
    </div>
  );
}

export function FailureNotice({
  notice,
}: Readonly<{ notice: ReturnType<typeof getFailureNotice> }>) {
  if (!notice) {
    return null;
  }

  return (
    <div
      role="alert"
      className="flex gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        <p className="font-medium">{notice.title}</p>
        <p className="mt-0.5">{notice.description}</p>
      </div>
    </div>
  );
}

export function AiProvidersSkeleton() {
  return (
    <div
      className="max-w-3xl space-y-8"
      aria-busy="true"
      aria-label="Loading AI providers"
    >
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-80 w-full" />
    </div>
  );
}
