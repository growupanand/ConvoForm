"use client";

import { Badge, Button, Card, toast } from "@convoform/ui";
import { ArrowRight, Building2, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CreateOrganizationDialog } from "@/components/createOrganizationDialog";
import { ReceivedInvitations } from "@/components/receivedInvitations";
import { authClient } from "@/lib/auth-client";
import {
  marketingCardClass,
  marketingSecondaryButtonClass,
} from "@/lib/marketingStyles";
import { OrganizationViewAnalytics } from "./organizationViewAnalytics";

type Organization = {
  id: string;
  name: string;
  slug: string;
};

function isPersonalWorkspace(organization: Organization) {
  return organization.slug.startsWith("personal-");
}

export function OrganizationPicker({
  organizations,
  activeOrganizationId,
}: {
  organizations: Organization[];
  activeOrganizationId: string | null;
}) {
  const router = useRouter();
  const [isCreating, setIsCreating] = useState(false);

  const openOrganization = async (organizationId: string) => {
    try {
      const { error } = await authClient.organization.setActive({
        organizationId,
      });

      if (error) {
        toast.error(error.message ?? "Could not open organization");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Could not open organization. Try again.");
    }
  };

  return (
    <>
      <OrganizationViewAnalytics />
      <div className="w-full max-w-[480px]">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-semibold tracking-tight">
            Choose an organization
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Forms, responses and integrations are scoped to an organization.
          </p>
        </div>
        <ReceivedInvitations tone="marketing" />
        <div className="mt-6 grid gap-3">
          {organizations.map((organization) => (
            <Card
              key={organization.id}
              className={`${marketingCardClass} flex items-center justify-between gap-3 p-4`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-marketing-blue-50 text-marketing-blue-600">
                  <Building2 className="size-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <p className="min-w-0 max-w-full truncate text-sm font-medium">
                      {organization.name}
                    </p>
                    {isPersonalWorkspace(organization) ? (
                      <Badge
                        variant="outline"
                        className="shrink-0 px-1.5 py-0 text-[10px] font-medium"
                      >
                        Personal
                      </Badge>
                    ) : null}
                    {organization.id === activeOrganizationId ? (
                      <Badge variant="secondary">Current</Badge>
                    ) : null}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {organization.slug}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="shrink-0"
                onClick={() => {
                  void openOrganization(organization.id);
                }}
              >
                Open
                <ArrowRight className="ms-1 size-4" />
              </Button>
            </Card>
          ))}
        </div>
        <Button
          type="button"
          variant="secondary"
          className={`mt-4 w-full ${marketingSecondaryButtonClass}`}
          onClick={() => setIsCreating(true)}
        >
          <Plus className="me-2 size-4" />
          Create organization
        </Button>
      </div>

      <CreateOrganizationDialog
        open={isCreating}
        onOpenChange={setIsCreating}
        tone="marketing"
      />
    </>
  );
}
