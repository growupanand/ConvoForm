"use client";

import { usePermission } from "@/contexts/OrganizationRoleContext";
import { api } from "@/trpc/react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@convoform/ui";
import { toast } from "@convoform/ui";
import { Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import IntegrationListLoading from "./integrationListLoading";

/**
 * Renders a list of available integrations and handles connection/disconnection logic.
 *
 * @example
 * ```tsx
 * <IntegrationList />
 * ```
 */
export function IntegrationList() {
  const router = useRouter();
  const utils = api.useUtils();
  const canConnect = usePermission({ integration: ["manage"] });
  const {
    data: integrations,
    isLoading,
    isError,
    refetch,
  } = api.integration.list.useQuery(undefined, {
    refetchOnMount: true,
    refetchOnWindowFocus: true,
  });

  const connectMutation = api.integration.connect.useMutation({
    onSuccess: (data) => {
      window.location.href = data.url;
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const disconnectMutation = api.integration.disconnect.useMutation({
    onSuccess: () => {
      toast.success("Disconnected successfully");
      router.refresh(); // Refresh server components
      utils.integration.list.invalidate(); // Invalidate client cache
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const handleConnect = (provider: string) => {
    connectMutation.mutate({ provider });
  };

  const handleDisconnect = (provider: string) => {
    if (confirm("Are you sure you want to disconnect?")) {
      disconnectMutation.mutate({ provider });
    }
  };

  if (isLoading) {
    return <IntegrationListLoading />;
  }

  if (isError && !integrations) {
    return (
      <div className="flex flex-col items-center gap-3 py-10">
        <p className="text-sm text-muted-foreground">
          Could not load integrations.
        </p>
        <Button variant="outline" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {integrations?.map((integration) => (
        <Card key={integration.id}>
          <CardHeader className="flex flex-row items-center gap-4">
            <div className="p-2 bg-primary/10 rounded-full">
              <Zap className="h-6 w-6 text-primary" />
            </div>
            <div>
              <CardTitle>{integration.name}</CardTitle>
              <CardDescription>
                {integration.connected ? "Connected" : "Not connected"}
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {integration.connected && !integration.canDisconnect ? (
              <p className="text-sm text-muted-foreground">
                This connection is used by a form, so only owners and admins can
                disconnect it.
              </p>
            ) : integration.connected ? (
              <Button
                variant="destructive"
                onClick={() => handleDisconnect(integration.id)}
                disabled={disconnectMutation.isPending}
              >
                Disconnect
              </Button>
            ) : !canConnect ? (
              <p className="text-sm text-muted-foreground">
                Only owners and admins can connect integrations.
              </p>
            ) : (
              <Button
                onClick={() => handleConnect(integration.id)}
                disabled={connectMutation.isPending}
              >
                Connect
              </Button>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
