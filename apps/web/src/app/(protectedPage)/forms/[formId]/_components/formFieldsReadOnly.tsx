import type { FormWithFormFields } from "@convoform/db/src/schema";

import { ReadOnlyNotice } from "@/components/common/readOnlyAccess";

/** What members see in the editor tab: the questions, without edit controls. */
export function FormFieldsReadOnly({
  form,
}: Readonly<{ form: Pick<FormWithFormFields, "overview" | "formFields"> }>) {
  return (
    <div className="space-y-6 p-1">
      <ReadOnlyNotice permissions={{ form: ["update"] }} />
      {form.overview ? (
        <section className="space-y-1">
          <h2 className="text-sm font-semibold">About this form</h2>
          <p className="whitespace-pre-wrap text-sm text-muted-foreground">
            {form.overview}
          </p>
        </section>
      ) : null}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Questions</h2>
        <ol className="divide-y rounded-lg border bg-background">
          {form.formFields.map((field, index) => (
            <li key={field.id} className="flex gap-3 px-4 py-3">
              <span className="text-sm tabular-nums text-muted-foreground">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">{field.fieldName}</p>
                <p className="text-sm text-muted-foreground">
                  {field.fieldDescription}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
