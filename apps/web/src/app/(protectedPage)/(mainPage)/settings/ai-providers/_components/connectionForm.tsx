"use client";

import {
  getByokProvider,
  listByokProviders,
} from "@convoform/ai/src/byok/providers";
import type { AiProviderId } from "@convoform/db/src/schema";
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
import { CircleAlert, CircleCheck } from "lucide-react";
import { useRef, useState } from "react";

import { Spinner } from "@/components/common/spinner";
import { api } from "@/trpc/react";
import {
  type ConnectionTestState,
  type ConnectionValues,
  type SavedCredential,
  getConnectionProblem,
  toConnectionInput,
} from "./aiProviders.utils";
import { useRefreshAiProviders } from "./useRefreshAiProviders";

type Props = {
  /** Set when the key of a connected provider is replaced. */
  credential?: SavedCredential;
  onClose: () => void;
};

/** The key lives in this component's state only, and is gone once it closes. */
export function ConnectionForm({ credential, onClose }: Readonly<Props>) {
  const refresh = useRefreshAiProviders();
  // The input of a finished mutation holds the key, so it is dropped at once.
  const mutationOptions = { gcTime: 0 };
  const testMutation = api.aiProvider.test.useMutation(mutationOptions);
  const createMutation = api.aiProvider.create.useMutation(mutationOptions);
  const replaceMutation = api.aiProvider.replace.useMutation(mutationOptions);
  const [isSaving, setIsSaving] = useState(false);
  const [test, setTest] = useState<ConnectionTestState>({ status: "untested" });
  const testedValues = useRef<ConnectionValues | null>(null);
  const [values, setValues] = useState<ConnectionValues>({
    provider: credential?.provider ?? "openai",
    label: credential?.label ?? getByokProvider("openai").name,
    secret: "",
    accountId: "",
    baseUrl: credential?.baseUrl ?? "",
    model: "",
  });

  const handleChange = (change: Partial<ConnectionValues>) => {
    setValues((current) => ({ ...current, ...change }));

    // A result only counts for the exact connection that was tested.
    if (Object.keys(change).some((field) => field !== "label")) {
      testedValues.current = null;
      setTest({ status: "untested" });
    }
  };

  const handleTest = async () => {
    const problem = getConnectionProblem(values, {
      isReplacing: credential !== undefined,
    });
    if (problem) {
      setTest({ status: "failed", message: problem });
      return;
    }

    testedValues.current = values;
    setTest({ status: "testing" });

    let result: ConnectionTestState;
    try {
      const response = await testMutation.mutateAsync({
        // The server fills in the saved details that are not sent.
        ...(credential
          ? { replaceId: credential.id }
          : { provider: values.provider }),
        ...toConnectionInput(values),
        model: values.model.trim() || undefined,
      });
      result = response.ok
        ? { status: "passed" }
        : { status: "failed", message: response.message };
    } catch {
      // The shared mutation handler already shows the reason in a toast.
      result = {
        status: "failed",
        message: "The test did not finish. Try again.",
      };
    }

    // The fields changed while the test was running.
    if (testedValues.current === values) {
      setTest(result);
    }
  };

  const handleSave = async () => {
    const connection = {
      label: values.label.trim(),
      ...toConnectionInput(values),
    };
    setIsSaving(true);

    let savedId: string;
    try {
      const saved = credential
        ? await replaceMutation.mutateAsync({
            id: credential.id,
            ...connection,
          })
        : await createMutation.mutateAsync({
            provider: values.provider,
            ...connection,
          });
      savedId = saved.id;
    } catch {
      // The shared mutation handler already shows the reason in a toast.
      setIsSaving(false);
      return;
    }

    try {
      // A saved key can only be used after a test of the saved copy.
      const result = await testMutation.mutateAsync({
        id: savedId,
        model: values.model.trim() || undefined,
      });
      if (result.ok) {
        toast.success(credential ? "Key replaced" : "Provider connected");
      } else {
        toast.error(`Key saved, but the last check failed. ${result.message}`);
      }
    } catch {
      // The key is saved as "Not tested" and can be tested from the list.
    }

    await refresh();
    onClose();
  };

  return (
    <ConnectionFormView
      values={values}
      test={test}
      isReplacing={credential !== undefined}
      isSaving={isSaving}
      onChange={handleChange}
      onTest={handleTest}
      onSave={handleSave}
      onCancel={onClose}
    />
  );
}

type ViewProps = {
  values: ConnectionValues;
  test: ConnectionTestState;
  isReplacing: boolean;
  isSaving: boolean;
  onChange: (change: Partial<ConnectionValues>) => void;
  onTest: () => void;
  onSave: () => void;
  onCancel: () => void;
};

export function ConnectionFormView({
  values,
  test,
  isReplacing,
  isSaving,
  onChange,
  onTest,
  onSave,
  onCancel,
}: Readonly<ViewProps>) {
  const provider = getByokProvider(values.provider);
  const canSave =
    test.status === "passed" && values.label.trim() !== "" && !isSaving;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (canSave) {
      onSave();
    } else if (test.status !== "testing" && !isSaving) {
      onTest();
    }
  };

  const handleProviderChange = (value: string) => {
    const next = getByokProvider(value as AiProviderId);
    onChange({
      provider: next.id,
      // Keep a name that the person typed.
      ...(values.label === provider.name ? { label: next.name } : {}),
      secret: "",
      accountId: "",
      baseUrl: "",
      model: "",
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4"
      aria-label={isReplacing ? "Replace key" : "Add provider"}
    >
      <fieldset disabled={isSaving} className="grid gap-4 sm:grid-cols-2">
        {!isReplacing && (
          <Field label="Provider" id="ai-provider" hint={provider.description}>
            <Select
              value={values.provider}
              onValueChange={handleProviderChange}
              disabled={isSaving}
            >
              <SelectTrigger id="ai-provider">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {listByokProviders().map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <Field
          label="Name"
          id="ai-provider-label"
          hint="Shown only to your team."
        >
          <Input
            id="ai-provider-label"
            value={values.label}
            maxLength={80}
            onChange={(event) => onChange({ label: event.target.value })}
          />
        </Field>
        {provider.requiresAccountId && (
          <Field
            label="Account ID"
            id="ai-provider-account"
            hint={
              isReplacing
                ? "Leave empty to keep the current account ID."
                : "You can find it in your Cloudflare dashboard, under Workers AI."
            }
          >
            <Input
              id="ai-provider-account"
              value={values.accountId}
              maxLength={128}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => onChange({ accountId: event.target.value })}
            />
          </Field>
        )}
        {provider.requiresBaseUrl && (
          <>
            <Field
              label="Base URL"
              id="ai-provider-url"
              hint="Must start with https:// and use the standard port, so no port number."
            >
              <Input
                id="ai-provider-url"
                inputMode="url"
                value={values.baseUrl}
                placeholder={provider.baseUrlPlaceholder}
                maxLength={2_048}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => onChange({ baseUrl: event.target.value })}
              />
            </Field>
            <Field
              label="Model for the test"
              id="ai-provider-model"
              hint="The name of any model this provider has."
            >
              <Input
                id="ai-provider-model"
                value={values.model}
                maxLength={200}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => onChange({ model: event.target.value })}
              />
            </Field>
          </>
        )}
        <Field
          label={isReplacing ? "New API key" : "API key"}
          id="ai-provider-key"
          hint="Stored encrypted. We never show it again after you save it."
          className="sm:col-span-2"
        >
          <Input
            id="ai-provider-key"
            type="password"
            className="ph-no-capture"
            value={values.secret}
            placeholder={provider.secretPlaceholder}
            maxLength={4_096}
            autoComplete="new-password"
            spellCheck={false}
            onChange={(event) => onChange({ secret: event.target.value })}
          />
        </Field>
      </fieldset>

      <TestResult test={test} />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          onClick={onTest}
          disabled={test.status === "testing" || isSaving}
        >
          Test connection
        </Button>
        <Button type="submit" disabled={!canSave}>
          {isSaving ? "Saving…" : "Save"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          disabled={isSaving}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  hint,
  className,
  children,
}: Readonly<{
  id: string;
  label: string;
  hint: string;
  className?: string;
  children: React.ReactNode;
}>) {
  return (
    <div className={className}>
      <Label htmlFor={id}>{label}</Label>
      <div className="mt-2">{children}</div>
      <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

export function TestResult({
  test,
  untestedText = "Test the connection first. You can save it once the test passes.",
  passedText = "The connection works. You can save it now.",
}: Readonly<{
  test: ConnectionTestState;
  untestedText?: string;
  passedText?: string;
}>) {
  return (
    <div role="status" className="text-sm empty:sr-only">
      {test.status === "untested" && untestedText && (
        <p className="text-muted-foreground">{untestedText}</p>
      )}
      {test.status === "testing" && (
        <Spinner size="sm" label="Testing with a small real request…" />
      )}
      {test.status === "passed" && (
        <p className="flex items-start gap-2 text-green-700">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          {passedText}
        </p>
      )}
      {test.status === "failed" && (
        <p className="flex items-start gap-2 text-red-700">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {test.message}
        </p>
      )}
    </div>
  );
}
