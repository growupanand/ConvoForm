"use client";

import { getByokProvider } from "@convoform/ai/src/byok/providers";
import type { AiUseCase } from "@convoform/db/src/schema";
import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@convoform/ui";
import { useState } from "react";

import { api } from "@/trpc/react";
import {
  type AiSettings,
  type ConnectionTestState,
  type SavedCredential,
  USE_CASES,
  USE_CASE_IDS,
  getSelectableCredentials,
} from "./aiProviders.utils";
import { TestResult } from "./connectionForm";
import { useRefreshAiProviders } from "./useRefreshAiProviders";

const DEFAULT_CHOICE = "default";
const DEFAULT_CHOICE_NAME = "ConvoForm default (free)";

type Props = {
  credentials: SavedCredential[];
  settings: AiSettings;
  canManage: boolean;
};

export function ModelChoices({
  credentials,
  settings,
  canManage,
}: Readonly<Props>) {
  return (
    <section aria-labelledby="model-choices" className="space-y-3">
      <div>
        <h2 id="model-choices" className="text-base font-semibold">
          Which model does what
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose the account and model for each kind of work. If your own key
          fails, ConvoForm's default model can step in, up to a daily limit.
        </p>
      </div>
      <ul className="divide-y rounded-lg border bg-card">
        {USE_CASE_IDS.map((useCase) => {
          const choice = settings[useCase];
          return (
            <li key={useCase} className="p-4">
              {canManage ? (
                <ModelChoiceForm
                  // A saved or cleared choice starts the row afresh.
                  key={`${choice.credentialId}:${choice.model}`}
                  useCase={useCase}
                  choice={choice}
                  credentials={credentials}
                />
              ) : (
                <ModelChoiceSummary
                  useCase={useCase}
                  choice={choice}
                  credentials={credentials}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type RowProps = {
  useCase: AiUseCase;
  choice: AiSettings[AiUseCase];
  credentials: SavedCredential[];
};

function ModelChoiceSummary({
  useCase,
  choice,
  credentials,
}: Readonly<RowProps>) {
  const credential = credentials.find(({ id }) => id === choice.credentialId);

  return (
    <div className="grid gap-2 sm:grid-cols-2 sm:gap-6">
      <UseCaseText useCase={useCase} />
      <p className="min-w-0 break-words text-sm">
        {credential
          ? `${credential.label}, ${choice.model}`
          : DEFAULT_CHOICE_NAME}
      </p>
    </div>
  );
}

function ModelChoiceForm({ useCase, choice, credentials }: Readonly<RowProps>) {
  const refresh = useRefreshAiProviders();
  const [credentialId, setCredentialId] = useState(choice.credentialId);
  const [model, setModel] = useState(choice.model ?? "");
  const [test, setTest] = useState<ConnectionTestState>({ status: "untested" });
  const testMutation = api.aiProvider.test.useMutation();
  const saveMutation = api.aiProvider.setUseCaseModel.useMutation({
    onSuccess: () => toast.success(`${USE_CASES[useCase].name} model saved`),
    onSettled: refresh,
  });

  const options = getSelectableCredentials(
    credentials,
    useCase,
    choice.credentialId,
  );
  const credential = options.find(({ id }) => id === credentialId);
  const provider = credential && getByokProvider(credential.provider);
  const modelName = model.trim();
  const isChanged =
    credentialId !== choice.credentialId ||
    (credentialId !== null && modelName !== choice.model);
  const isBusy = test.status === "testing" || saveMutation.isPending;
  const isIncomplete = credentialId !== null && !modelName;
  const fieldId = `ai-model-${useCase}`;

  const handleProviderChange = (value: string) => {
    const next = options.find(({ id }) => id === value);
    setCredentialId(next?.id ?? null);
    setTest({ status: "untested" });
    setModel(
      next
        ? next.id === choice.credentialId
          ? choice.model ?? ""
          : getByokProvider(next.provider).defaultTestModel ?? ""
        : "",
    );
  };

  const handleTest = async () => {
    if (!credentialId || !modelName) {
      return;
    }

    setTest({ status: "testing" });
    try {
      const result = await testMutation.mutateAsync({
        id: credentialId,
        model: modelName,
      });
      setTest(
        result.ok
          ? { status: "passed" }
          : { status: "failed", message: result.message },
      );
    } catch {
      // The shared mutation handler already shows the reason in a toast.
      setTest({
        status: "failed",
        message: "The test did not finish. Try again.",
      });
    }
    await refresh();
  };

  return (
    <form
      className="grid gap-4 sm:grid-cols-2 sm:gap-6"
      aria-label={`${USE_CASES[useCase].name} model`}
      onSubmit={(event) => {
        event.preventDefault();
        if (isChanged && !isBusy && !isIncomplete) {
          saveMutation.mutate({
            useCase,
            credentialId,
            model: credentialId ? modelName : null,
          });
        }
      }}
    >
      <div className="space-y-2">
        <UseCaseText useCase={useCase} />
        {useCase === "decisions" && (
          <p className="text-sm text-muted-foreground">
            ConvoForm's default is Clef, a small model made for this. Other
            models are slower here and less reliable.
          </p>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <Label htmlFor={`${fieldId}-provider`}>Provider</Label>
          <Select
            value={credentialId ?? DEFAULT_CHOICE}
            onValueChange={handleProviderChange}
            disabled={isBusy}
          >
            <SelectTrigger id={`${fieldId}-provider`} className="mt-2">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={DEFAULT_CHOICE}>
                {DEFAULT_CHOICE_NAME}
              </SelectItem>
              {options.map(({ id, label, last4 }) => (
                <SelectItem key={id} value={id}>
                  {label} (••••{last4})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {provider && (
          <div>
            <Label htmlFor={fieldId}>Model</Label>
            <Input
              id={fieldId}
              className="mt-2"
              value={model}
              maxLength={200}
              list={`${fieldId}-suggestions`}
              placeholder="Model name"
              autoComplete="off"
              spellCheck={false}
              disabled={isBusy}
              onChange={(event) => {
                setModel(event.target.value);
                setTest({ status: "untested" });
              }}
            />
            <datalist id={`${fieldId}-suggestions`}>
              {provider.suggestedModels.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>
        )}

        {credential && credential.status !== "active" && (
          <p className="text-sm text-amber-800">
            This key can't be used right now, so ConvoForm's default model is
            used. Test or replace the key above.
          </p>
        )}

        <TestResult
          test={test}
          untestedText=""
          passedText="This model works."
        />

        {(credential || isChanged) && (
          <div className="flex flex-wrap gap-2">
            {credential && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={handleTest}
                disabled={isBusy || isIncomplete}
              >
                Test
              </Button>
            )}
            {isChanged && (
              <Button type="submit" size="sm" disabled={isBusy || isIncomplete}>
                {saveMutation.isPending ? "Checking and saving…" : "Save"}
              </Button>
            )}
          </div>
        )}
      </div>
    </form>
  );
}

function UseCaseText({ useCase }: Readonly<{ useCase: AiUseCase }>) {
  const { name, description } = USE_CASES[useCase];

  return (
    <div className="min-w-0">
      <h3 className="text-sm font-medium">{name}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>
    </div>
  );
}
