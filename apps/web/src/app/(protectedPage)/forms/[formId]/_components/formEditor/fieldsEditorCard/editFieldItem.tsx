"use client";

import {
  type FormField as FormFieldSchema,
  patchFormFieldSchema,
} from "@convoform/db/src/schema";
import { Button } from "@convoform/ui";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormMessage,
  Textarea,
} from "@convoform/ui";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Grip, Settings } from "lucide-react";
import { type KeyboardEvent, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";

import { useFormContext } from "@/components/formViewer/formContext";
import { useAutoHeightHook } from "@/hooks/auto-height-hook";
import { api } from "@/trpc/react";
import { useQuietAutosave } from "../quietAutosave";

type Props = {
  formField: FormFieldSchema;
  onEdit: (formField: FormFieldSchema) => void;
  orderId: string;
  handleMoveFocusToNextField: (
    event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
    currentFieldId: string,
  ) => void;
};

const formHookSchema = patchFormFieldSchema.pick({ fieldDescription: true });

export function EditFieldItem({
  formField,
  onEdit,
  orderId,
  handleMoveFocusToNextField,
}: Readonly<Props>) {
  const { updateFieldDescriptionDraft, clearFieldDescriptionDraft } =
    useFormContext();

  const queryClient = useQueryClient();
  const patchFormFieldMutation = api.formField.patchFormField.useMutation({
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [["form"]],
      });
    },
  });

  const formHook = useForm({
    defaultValues: {
      fieldDescription: formField.fieldDescription,
    },
    resolver: zodResolver(formHookSchema),
  });

  const fieldDescription = formHook.watch("fieldDescription") ?? "";

  const { inputRef } = useAutoHeightHook({ value: fieldDescription ?? "" });

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: orderId });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const { schedule, syncSaved } = useQuietAutosave<{
    fieldDescription: string;
  }>({
    sourceId: `field-description-${formField.id}`,
    getSnapshot: () => ({
      fieldDescription: formHook.getValues("fieldDescription") ?? "",
    }),
    isEqual: (a, b) => a.fieldDescription === b.fieldDescription,
    validate: () => formHook.trigger("fieldDescription"),
    save: async (snapshot) => {
      await patchFormFieldMutation.mutateAsync({
        id: formField.id,
        fieldDescription: snapshot.fieldDescription,
      });
    },
  });

  const previousDescriptionRef = useRef(fieldDescription);
  useEffect(() => {
    if (previousDescriptionRef.current === fieldDescription) {
      return;
    }
    previousDescriptionRef.current = fieldDescription;
    schedule();
  }, [fieldDescription, schedule]);

  // Apply external field changes (for example from the edit sheet) only when
  // the inline input has no local edits of its own.
  const lastServerDescriptionRef = useRef(formField.fieldDescription ?? "");
  useEffect(() => {
    const incoming = formField.fieldDescription ?? "";
    const previousIncoming = lastServerDescriptionRef.current;
    if (incoming === previousIncoming) {
      return;
    }
    lastServerDescriptionRef.current = incoming;
    const current = formHook.getValues("fieldDescription") ?? "";
    if (current === previousIncoming) {
      previousDescriptionRef.current = incoming;
      formHook.reset({ fieldDescription: incoming });
      syncSaved({ fieldDescription: incoming });
    }
  }, [formField.fieldDescription, formHook, syncSaved]);

  // Preview inline description edits immediately, before autosave. Only keep
  // an overlay while it differs from the saved field so a later save or field
  // sheet edit is not masked by a stale copy.
  useEffect(() => {
    const nextDescription = fieldDescription ?? "";
    if (nextDescription === formField.fieldDescription) {
      clearFieldDescriptionDraft(formField.id);
      return;
    }
    updateFieldDescriptionDraft(formField.id, nextDescription);
  }, [
    fieldDescription,
    formField.fieldDescription,
    formField.id,
    clearFieldDescriptionDraft,
    updateFieldDescriptionDraft,
  ]);

  useEffect(() => {
    return () => {
      clearFieldDescriptionDraft(formField.id);
    };
  }, [formField.id, clearFieldDescriptionDraft]);

  return (
    <div ref={setNodeRef} style={style}>
      <Form {...formHook}>
        <form onSubmit={formHook.handleSubmit(() => schedule(0))}>
          <FormField
            control={formHook.control}
            name="fieldDescription"
            render={({ field }) => (
              <FormItem>
                <FormControl>
                  <div className="relative flex items-start justify-between gap-x-1">
                    <div className="grow me-2">
                      <Textarea
                        placeholder="Field description"
                        {...field}
                        disabled={isDragging}
                        rows={1}
                        className="overflow-hidden"
                        id={formField.id}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                          }
                          handleMoveFocusToNextField(event, formField.id);
                        }}
                        ref={(e) => {
                          field.ref(e);
                          inputRef.current = e;
                        }}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      className="size-8 h-auto p-2 rounded-lg"
                      disabled={isDragging}
                      onClick={() => onEdit(formField)}
                    >
                      <Settings className="size-4 " />
                    </Button>
                    <Button
                      variant="secondary"
                      type="button"
                      size="icon"
                      className="size-8 h-auto p-2 rounded-lg"
                      style={{
                        cursor: isDragging ? "grabbing" : "grab",
                      }}
                      {...listeners}
                      {...attributes}
                    >
                      <Grip className=" size-4" />
                    </Button>
                  </div>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </form>
      </Form>
    </div>
  );
}
