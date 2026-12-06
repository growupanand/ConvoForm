"use client";

import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  toast,
} from "@convoform/ui";
import { ArrowRight, Building2, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";
import { OrganizationViewAnalytics } from "./organizationViewAnalytics";

type Organization = {
  id: string;
  name: string;
  slug: string;
};

function slugify(name: string) {
  const base = name
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  const suffix = Math.random().toString(36).slice(2, 8);
  return `${base || "workspace"}-${suffix}`;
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [name, setName] = useState("");

  const openOrganization = async (organizationId: string) => {
    const { error } = await authClient.organization.setActive({
      organizationId,
    });

    if (error) {
      toast.error(error.message ?? "Could not open organization");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  };

  const createOrganization = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      return;
    }

    setIsSubmitting(true);
    const { data, error } = await authClient.organization.create({
      name: trimmedName,
      slug: slugify(trimmedName),
    });

    if (error) {
      setIsSubmitting(false);
      toast.error(error.message ?? "Could not create organization");
      return;
    }

    if (data?.id) {
      await authClient.organization.setActive({ organizationId: data.id });
    }

    setIsSubmitting(false);
    setIsCreating(false);
    setName("");
    router.push("/forms");
    router.refresh();
  };

  return (
    <>
      <OrganizationViewAnalytics />
      <div className="w-full max-w-[480px]">
        <div className="mb-5">
          <h1 className="text-xl font-semibold">Choose an organization</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Forms, responses and integrations are scoped to an organization.
          </p>
        </div>
        <div className="grid gap-3">
          {organizations.map((organization) => (
            <Card
              key={organization.id}
              className="flex items-center justify-between gap-3 p-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <Building2 className="size-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">
                      {organization.name}
                    </p>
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
          className="mt-4 w-full"
          onClick={() => setIsCreating(true)}
        >
          <Plus className="me-2 size-4" />
          Create organization
        </Button>
      </div>

      <Dialog open={isCreating} onOpenChange={setIsCreating}>
        <DialogContent>
          <form onSubmit={createOrganization}>
            <DialogHeader>
              <DialogTitle>Create organization</DialogTitle>
              <DialogDescription>
                You will be its owner and can invite teammates later.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2 py-4">
              <Label htmlFor="new-organization-name">Name</Label>
              <Input
                id="new-organization-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Acme"
                autoFocus
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setIsCreating(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting || !name.trim()}>
                {isSubmitting ? "Creating..." : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
