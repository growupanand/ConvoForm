"use client";

import {
  Button,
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
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";
import {
  marketingPrimaryButtonClass,
  marketingSecondaryButtonClass,
} from "@/lib/marketingStyles";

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

export function CreateOrganizationDialog({
  open,
  onOpenChange,
  tone = "app",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tone?: "app" | "marketing";
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const primaryButtonClass =
    tone === "marketing" ? marketingPrimaryButtonClass : undefined;
  const secondaryButtonClass =
    tone === "marketing" ? marketingSecondaryButtonClass : undefined;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSubmitting) {
      return;
    }

    if (!nextOpen) {
      setName("");
    }
    onOpenChange(nextOpen);
  };

  const createOrganization = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      return;
    }

    setIsSubmitting(true);
    try {
      const { data, error } = await authClient.organization.create({
        name: trimmedName,
        slug: slugify(trimmedName),
      });

      if (error) {
        toast.error(error.message ?? "Could not create organization");
        return;
      }

      if (data?.id) {
        const { error: activeError } = await authClient.organization.setActive({
          organizationId: data.id,
        });

        if (activeError) {
          setName("");
          onOpenChange(false);
          toast.error(
            "Organization created, but it could not be opened. Choose it from All organizations.",
          );
          router.push("/organizations");
          router.refresh();
          return;
        }
      }

      setName("");
      onOpenChange(false);
      router.push("/forms");
      router.refresh();
    } catch {
      toast.error("Could not create organization. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={createOrganization}>
          <DialogHeader>
            <DialogTitle>Create organization</DialogTitle>
            <DialogDescription>
              Forms, responses and integrations are scoped to an organization.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-4">
            <Label htmlFor="organization-name">Name</Label>
            <Input
              id="organization-name"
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
              className={secondaryButtonClass}
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className={primaryButtonClass}
              disabled={isSubmitting || !name.trim()}
            >
              {isSubmitting ? "Creating..." : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
