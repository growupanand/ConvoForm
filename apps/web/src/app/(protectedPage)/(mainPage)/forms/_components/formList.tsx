"use client";

import { DURATION, EASE } from "@/lib/motion";
import { motion, useReducedMotion } from "motion/react";

import {
  EmptyCard,
  IllustrationImageEnum,
} from "@/components/common/emptyCard";
import { ListCard } from "@/components/common/list";
import { api } from "@/trpc/react";
import CreateFormButton from "./createFormButton";
import { FormListItem } from "./formListItem";

export function FormList() {
  const shouldReduceMotion = useReducedMotion();
  const [data] = api.form.getAll.useSuspenseQuery();

  const forms = data ?? [];
  const emptyForms = forms.length === 0;

  const [formWithConversationsCount] =
    api.conversation.getCountByFormIds.useSuspenseQuery({
      formIds: forms.map((form) => form.id),
    });

  const getConversationsCount = (formId: string) => {
    return (
      formWithConversationsCount?.find((form) => form.id === formId)
        ?.conversationCount ?? 0
    );
  };

  return (
    <div className="h-full">
      {emptyForms && (
        <EmptyCard
          title="No Forms Yet"
          description="Get started by creating your first form. Click the button below to get started."
          illustration={IllustrationImageEnum.UnboxingDoodle}
          actionButton={<CreateFormButton />}
        />
      )}
      {!emptyForms && (
        <ListCard>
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
              />
            </motion.div>
          ))}
        </ListCard>
      )}
    </div>
  );
}
