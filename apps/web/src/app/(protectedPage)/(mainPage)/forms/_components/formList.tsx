"use client";

import { DURATION, EASE } from "@/lib/motion";
import { motion, useReducedMotion } from "motion/react";

import {
  EmptyCard,
  IllustrationImageEnum,
} from "@/components/common/emptyCard";
import { FluidHoverList } from "@/components/common/fluidHoverList";
import { usePermission } from "@/contexts/OrganizationRoleContext";
import { api } from "@/trpc/react";
import { Button } from "@convoform/ui";
import CreateFormButton from "./createFormButton";
import { FormListItem } from "./formListItem";
import FormListLoading from "./formListLoading";

export function FormList() {
  const shouldReduceMotion = useReducedMotion();
  const canCreate = usePermission({ form: ["create"] });
  const {
    data,
    isLoading: isFormsLoading,
    isError: isFormsError,
    refetch: refetchForms,
  } = api.form.getAll.useQuery();

  const forms = data ?? [];
  const emptyForms = forms.length === 0;

  const { data: formWithConversationsCount } =
    api.conversation.getCountByFormIds.useQuery(
      {
        formIds: forms.map((form) => form.id),
      },
      { enabled: forms.length > 0 },
    );

  const getConversationsCount = (formId: string) => {
    return (
      formWithConversationsCount?.find((form) => form.id === formId)
        ?.conversationCount ?? 0
    );
  };

  if (isFormsLoading) {
    return <FormListLoading />;
  }

  if (isFormsError && !data) {
    return (
      <div className="flex flex-col items-center gap-3 py-10">
        <p className="text-sm text-muted-foreground">Could not load forms.</p>
        <Button variant="outline" onClick={() => refetchForms()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="h-full">
      {emptyForms && (
        <EmptyCard
          title="No Forms Yet"
          description={
            canCreate
              ? "Get started by creating your first form. Click the button below to get started."
              : "Forms created by your organization's owners and admins will show up here."
          }
          illustration={IllustrationImageEnum.UnboxingDoodle}
          actionButton={canCreate ? <CreateFormButton /> : undefined}
        />
      )}
      {!emptyForms && (
        <FluidHoverList className="divide-border grid divide-y">
          {forms.map((form, index) => (
            <motion.div
              className="slide-down-list-item"
              initial={
                shouldReduceMotion
                  ? false
                  : { opacity: 0, translate: "0 -0.5rem" }
              }
              animate={{ opacity: 1, translate: 0 }}
              transition={{
                delay: shouldReduceMotion
                  ? 0
                  : Math.min(index, 5) * DURATION.stagger,
                duration: shouldReduceMotion ? 0 : DURATION.fast,
                ease: EASE.smoothOut,
              }}
              key={form.id}
            >
              <FormListItem
                form={form}
                conversationsCount={getConversationsCount(form.id)}
                index={index}
              />
            </motion.div>
          ))}
        </FluidHoverList>
      )}
    </div>
  );
}
