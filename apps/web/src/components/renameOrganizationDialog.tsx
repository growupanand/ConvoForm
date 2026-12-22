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
import { useEffect, useState } from "react";

import { authClient } from "@/lib/auth-client";

export function RenameOrganizationDialog({
  open,
  onOpenChange,
  organizationId,
  currentName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  currentName: string;
}) {
  const router = useRouter();
  const [name, setName] = useState(currentName);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setName(currentName);
    }
  }, [open, currentName]);

  const trimmedName = name.trim();
  const isNameEmpty = trimmedName.length === 0;
  const hasChanges = trimmedName !== currentName;
  const canSave = !isNameEmpty && hasChanges;
  const nameHelpId = "rename-organization-name-help";
  const nameErrorId = "rename-organization-name-error";

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSaving) {
      return;
    }

    if (!nextOpen) {
      setName(currentName);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSave || isSaving) {
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await authClient.organization.update({
        organizationId,
        data: { name: trimmedName },
      });

      if (error) {
        toast.error(error.message ?? "Could not rename the organization");
        return;
      }

      toast.success("Organization name updated");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Could not rename the organization. Try again.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} aria-busy={isSaving}>
          <DialogHeader>
            <DialogTitle>Rename organization</DialogTitle>
            <DialogDescription>
              Update the name shown in your organization switcher and across
              ConvoForm.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-4">
            <Label htmlFor="rename-organization-name">Name</Label>
            <Input
              id="rename-organization-name"
              className="h-11"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Acme"
              disabled={isSaving}
              autoFocus
              required
              aria-invalid={isNameEmpty}
              aria-describedby={isNameEmpty ? nameErrorId : nameHelpId}
            />
            {isNameEmpty ? (
              <p
                id={nameErrorId}
                role="alert"
                className="text-xs text-destructive-strong"
              >
                Organization name is required.
              </p>
            ) : (
              <p id={nameHelpId} className="text-xs text-muted-foreground">
                Changing the name does not change your organization&apos;s URL.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              className="h-11"
              disabled={isSaving}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="h-11"
              disabled={!canSave || isSaving}
            >
              {isSaving ? "Saving..." : "Save changes"}
            </Button>
          </DialogFooter>
          <p role="status" aria-live="polite" className="sr-only">
            {isSaving ? "Saving organization name" : ""}
          </p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
