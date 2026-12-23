"use client";

import type { Form } from "@convoform/db/src/schema";
import { HeadingInput } from "@convoform/ui";
import { useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { api } from "@/trpc/react";
import { useQuietAutosave } from "./formEditor/quietAutosave";

type Props = {
  form: Form;
  className?: string;
};

export default function ChangeNameInput({ form, className }: Props) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(form.name);
  const nameRef = useRef(name);
  nameRef.current = name;
  const lastServerNameRef = useRef(form.name);

  const updateForm = api.form.patch.useMutation({
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: [["form"]],
      });
    },
  });

  const { schedule, syncSaved } = useQuietAutosave<{ name: string }>({
    sourceId: "form-name",
    getSnapshot: () => ({ name: nameRef.current }),
    isEqual: (a, b) => a.name === b.name,
    validate: () => nameRef.current.trim().length > 0,
    save: async (snapshot) => {
      await updateForm.mutateAsync({
        id: form.id,
        name: snapshot.name,
      });
    },
  });

  useEffect(() => {
    if (form.name === lastServerNameRef.current) {
      return;
    }
    const previousServerName = lastServerNameRef.current;
    lastServerNameRef.current = form.name;
    if (nameRef.current === previousServerName) {
      nameRef.current = form.name;
      setName(form.name);
      syncSaved({ name: form.name });
    }
  }, [form.name, syncSaved]);

  const handleFormNameInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const updatedName = event.target.value;
    nameRef.current = updatedName;
    setName(updatedName);
    schedule();
  };

  const isNameEmpty = name.trim().length === 0;
  const errorId = "form-name-required-error";

  return (
    <>
      <HeadingInput
        value={name}
        className={cn(className, isNameEmpty && "ring-1 ring-red-400")}
        type="text"
        aria-invalid={isNameEmpty}
        aria-describedby={isNameEmpty ? errorId : undefined}
        title={isNameEmpty ? "Form name is required" : undefined}
        onChange={handleFormNameInputChange}
      />
      {isNameEmpty ? (
        <span id={errorId} role="alert" className="sr-only">
          Form name is required
        </span>
      ) : null}
    </>
  );
}
