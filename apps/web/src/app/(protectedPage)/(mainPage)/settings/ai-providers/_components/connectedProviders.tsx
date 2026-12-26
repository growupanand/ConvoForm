"use client";

import { getByokProvider } from "@convoform/ai/src/byok/providers";
import { Badge, Button, Input, Label, toast } from "@convoform/ui";
import { Plus } from "lucide-react";
import { useState } from "react";

import { ConfirmAction } from "@/components/common/confirmAction";
import { api } from "@/trpc/react";
import {
  type AiSettings,
  STATUS_BADGES,
  type SavedCredential,
  getCredentialProblem,
  getRemoveWarning,
  getUseCasesOf,
} from "./aiProviders.utils";
import { ConnectionForm } from "./connectionForm";
import { useRefreshAiProviders } from "./useRefreshAiProviders";

type Props = {
  credentials: SavedCredential[];
  settings: AiSettings;
  canManage: boolean;
};

export function ConnectedProviders({
  credentials,
  settings,
  canManage,
}: Readonly<Props>) {
  const [isAdding, setIsAdding] = useState(false);

  return (
    <section aria-labelledby="connected-providers" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="connected-providers" className="text-base font-semibold">
          Connected providers
        </h2>
        {canManage && !isAdding && (
          <Button size="sm" onClick={() => setIsAdding(true)}>
            <Plus className="mr-2 size-4" aria-hidden />
            Add provider
          </Button>
        )}
      </div>

      {isAdding && (
        <div className="rounded-lg border bg-card p-4">
          <ConnectionForm onClose={() => setIsAdding(false)} />
        </div>
      )}

      {credentials.length > 0 ? (
        <ul className="divide-y rounded-lg border bg-card">
          {credentials.map((credential) => (
            <li key={credential.id} className="p-4">
              <ProviderRow
                credential={credential}
                settings={settings}
                canManage={canManage}
              />
            </li>
          ))}
        </ul>
      ) : (
        !isAdding && (
          <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
            No provider is connected, so everything runs on ConvoForm's default
            model.{" "}
            {canManage
              ? "Add one to use your own AI account."
              : "An owner or admin can add one."}
          </p>
        )
      )}
    </section>
  );
}

function ProviderRow({
  credential,
  settings,
  canManage,
}: Readonly<{
  credential: SavedCredential;
  settings: AiSettings;
  canManage: boolean;
}>) {
  const refresh = useRefreshAiProviders();
  const [openForm, setOpenForm] = useState<"replace" | "test" | null>(null);
  const [testModel, setTestModel] = useState("");
  const testMutation = api.aiProvider.test.useMutation({
    onSuccess: (result) => {
      if (result.ok) {
        setOpenForm(null);
        toast.success("The key works");
      } else {
        toast.error(result.message);
      }
    },
    onSettled: refresh,
  });
  const deleteMutation = api.aiProvider.delete.useMutation({
    onSuccess: () => toast.success("Provider removed"),
    onSettled: refresh,
  });

  const { name, defaultTestModel } = getByokProvider(credential.provider);
  const badge = STATUS_BADGES[credential.status];
  const problem = getCredentialProblem(credential);
  const isBusy = testMutation.isPending || deleteMutation.isPending;
  const [usedBy] = getUseCasesOf(settings, credential.id);
  const knownModel = usedBy ? settings[usedBy].model : null;

  const handleTest = () => {
    // A custom host has no default model, so ask for one when none is chosen.
    if (!defaultTestModel && !knownModel) {
      setOpenForm(openForm === "test" ? null : "test");
      return;
    }
    testMutation.mutate({
      id: credential.id,
      model: defaultTestModel ? undefined : knownModel ?? undefined,
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 break-words text-sm font-medium">
              {credential.label}
            </h3>
            <Badge variant={badge.variant}>{badge.label}</Badge>
          </div>
          <p className="break-words text-sm text-muted-foreground">
            {credential.label === name ? "Key" : `${name}, key`}{" "}
            <span className="font-mono">••••{credential.last4}</span>
            {credential.baseUrl && (
              <span className="break-all"> at {credential.baseUrl}</span>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            Added by {credential.createdByName ?? "a former member"} on{" "}
            {credential.createdAt.toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </p>
        </div>

        {canManage && openForm !== "replace" && (
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={handleTest}
              disabled={isBusy}
            >
              {testMutation.isPending ? "Testing…" : "Test"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setOpenForm("replace")}
              disabled={isBusy}
            >
              Replace key
            </Button>
            <ConfirmAction
              title={`Remove ${credential.label}?`}
              description={getRemoveWarning(credential, settings)}
              confirmText="Remove"
              onConfirm={() => deleteMutation.mutate({ id: credential.id })}
            >
              <Button
                size="sm"
                variant="ghost"
                className="text-red-700 hover:text-red-700"
                disabled={isBusy}
              >
                {deleteMutation.isPending ? "Removing…" : "Remove"}
              </Button>
            </ConfirmAction>
          </div>
        )}
      </div>

      {problem && <p className="text-sm text-red-700">{problem}</p>}

      {canManage && openForm === "test" && (
        <form
          className="flex flex-wrap items-end gap-2 border-t pt-3"
          onSubmit={(event) => {
            event.preventDefault();
            testMutation.mutate({ id: credential.id, model: testModel.trim() });
          }}
        >
          <div className="min-w-0 grow">
            <Label htmlFor={`test-model-${credential.id}`}>
              Model for the test
            </Label>
            <Input
              id={`test-model-${credential.id}`}
              className="mt-2"
              value={testModel}
              maxLength={200}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setTestModel(event.target.value)}
            />
          </div>
          <Button
            type="submit"
            variant="secondary"
            disabled={isBusy || !testModel.trim()}
          >
            Run test
          </Button>
        </form>
      )}

      {canManage && openForm === "replace" && (
        <div className="border-t pt-4">
          <ConnectionForm
            credential={credential}
            onClose={() => setOpenForm(null)}
          />
        </div>
      )}
    </div>
  );
}
