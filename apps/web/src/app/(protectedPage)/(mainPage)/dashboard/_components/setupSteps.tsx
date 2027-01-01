"use client";

import type { DashboardSetup } from "@convoform/api";
import { Button } from "@convoform/ui";
import { Check } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";
import { CreateFormActions } from "../../forms/_components/createFormActions";
import { DashboardCard } from "./dashboardCard";

/** What to do until the first response arrives. */
export function SetupSteps({
  setup,
  hasForm,
}: { setup: DashboardSetup; hasForm: boolean }) {
  const steps = [
    {
      title: "Create a form",
      description: "Describe what you want to ask, or import a form you have.",
      isDone: hasForm,
      action: <CreateFormActions />,
    },
    {
      title: "Publish it",
      description: "People can only open a form after you publish it.",
      isDone: setup.hasPublishedForm,
      action: <FormsLink />,
    },
    {
      title: "Share the link",
      description:
        "Send it on WhatsApp, by email or on your website. Responses appear here.",
      isDone: false,
      action: <FormsLink />,
    },
  ];
  const currentIndex = steps.findIndex(({ isDone }) => !isDone);

  return (
    <div className="max-w-2xl">
      <DashboardCard title="Get your first response">
        <ol className="divide-y">
          {steps.map(({ title, description, isDone, action }, index) => (
            <li key={title} className="flex gap-3 py-4">
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border text-sm",
                  isDone && "border-brand-600 bg-brand-600 text-white",
                )}
              >
                {isDone ? <Check className="size-4" /> : index + 1}
              </span>
              <div className="min-w-0">
                <p className="font-medium">
                  {title}
                  {isDone && <span className="sr-only"> (done)</span>}
                </p>
                <p className="text-muted-foreground text-sm">{description}</p>
                {index === currentIndex && <div className="mt-3">{action}</div>}
              </div>
            </li>
          ))}
        </ol>
      </DashboardCard>
    </div>
  );
}

function FormsLink() {
  return (
    <Button asChild variant="outline" size="sm">
      <Link href="/forms">Open your forms</Link>
    </Button>
  );
}
