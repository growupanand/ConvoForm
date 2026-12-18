"use client";

import type { Form } from "@convoform/db/src/schema";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Label,
  MutedText,
  Skeleton,
  Switch,
  toast,
} from "@convoform/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { authClient } from "@/lib/auth-client";
import { api } from "@/trpc/react";

type Props = {
  form: Pick<Form, "id" | "showOrganizationName" | "showOrganizationLogo">;
};

export function DefaultScreenSettings({ form }: Readonly<Props>) {
  const { data: organization, isPending: isOrganizationPending } =
    authClient.useActiveOrganization();

  if (isOrganizationPending) {
    return (
      <Card>
        <CardHeader>
          <div className="grid space-y-2">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-72" />
          </div>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!organization) {
    return null;
  }

  return (
    <DefaultScreenSettingsCard
      form={form}
      organization={{
        name: organization.name,
        logo: organization.logo,
      }}
    />
  );
}

function DefaultScreenSettingsCard({
  form,
  organization,
}: Readonly<Props & { organization: { name: string; logo?: string | null } }>) {
  const queryClient = useQueryClient();
  const [showOrganizationName, setShowOrganizationName] = useState(
    form.showOrganizationName,
  );
  const [showOrganizationLogo, setShowOrganizationLogo] = useState(
    form.showOrganizationLogo,
  );

  useEffect(() => {
    setShowOrganizationName(form.showOrganizationName);
    setShowOrganizationLogo(form.showOrganizationLogo);
  }, [form.showOrganizationName, form.showOrganizationLogo]);

  const params = new URLSearchParams();
  params.set("height", "30");
  params.set("width", "30");
  params.set("quality", "100");
  params.set("fit", "crop");

  const organizationLogoUrl = organization.logo
    ? `${organization.logo}${organization.logo.includes("?") ? "&" : "?"}${params.toString()}`
    : null;
  const hasOrganizationLogo = Boolean(organizationLogoUrl);

  const updateShowOrganizationName =
    api.form.updateShowOrganizationName.useMutation({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: [["form"]],
        });
      },
    });
  const updateShowOrganizationLogo =
    api.form.updateShowOrganizationLogo.useMutation({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: [["form"]],
        });
      },
    });

  function showPromiseSonner(promise: Promise<unknown>) {
    toast.promise(promise, {
      loading: "Saving changes...",
      success: "Changes saved successfully",
      error: "Unable to save changes",
    });
  }

  const handleToggleShowOrganizationName = async (checked: boolean) => {
    const previous = showOrganizationName;
    setShowOrganizationName(checked);
    const updatePromise = updateShowOrganizationName.mutateAsync({
      formId: form.id,
      showOrganizationName: checked,
      organizationName: organization.name,
    });
    showPromiseSonner(updatePromise);
    try {
      await updatePromise;
    } catch {
      setShowOrganizationName(previous);
    }
  };

  const handleToggleShowOrganizationLogo = async (checked: boolean) => {
    const previous = showOrganizationLogo;
    setShowOrganizationLogo(checked);
    const updatePromise = updateShowOrganizationLogo.mutateAsync({
      formId: form.id,
      showOrganizationLogo: checked,
      organizationLogoUrl: organizationLogoUrl ?? undefined,
    });
    showPromiseSonner(updatePromise);
    try {
      await updatePromise;
    } catch {
      setShowOrganizationLogo(previous);
    }
  };

  return (
    <Card data-testid="default-screen-settings">
      <CardHeader>
        <CardTitle className="text-base font-semibold">
          Default screen
        </CardTitle>
        <CardDescription>
          Branding shown on the form submission page header.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="grid space-y-1.5">
            <Label
              htmlFor="showOrganizationNameSwitch"
              className="cursor-pointer"
            >
              Company name
            </Label>
            <MutedText>
              Display <span className="font-semibold">{organization.name}</span>{" "}
              on the form submission page header
            </MutedText>
          </div>
          <Switch
            className="shrink-0"
            disabled={updateShowOrganizationName.isPending}
            checked={showOrganizationName}
            onCheckedChange={handleToggleShowOrganizationName}
            id="showOrganizationNameSwitch"
          />
        </div>

        <div className="flex items-start justify-between gap-4">
          <div className="grid space-y-1.5">
            <Label
              htmlFor="showOrganizationLogoSwitch"
              className="cursor-pointer"
            >
              Company logo
              {organizationLogoUrl ? (
                <img
                  src={organizationLogoUrl}
                  alt="logo of organization"
                  width={20}
                  height={20}
                  className="ml-2 inline-block"
                />
              ) : null}
            </Label>
            <MutedText>
              Display current organization logo on the form submission page
              header
            </MutedText>
          </div>
          <Switch
            className="shrink-0"
            disabled={
              !hasOrganizationLogo || updateShowOrganizationLogo.isPending
            }
            checked={hasOrganizationLogo && showOrganizationLogo}
            onCheckedChange={handleToggleShowOrganizationLogo}
            id="showOrganizationLogoSwitch"
          />
        </div>
      </CardContent>
    </Card>
  );
}
