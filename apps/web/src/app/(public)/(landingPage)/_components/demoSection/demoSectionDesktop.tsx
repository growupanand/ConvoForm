"use client";

import { api } from "@/trpc/react";
import dynamic from "next/dynamic";
import { DEMO_FORM_ID } from "../constants";
import { LazyLiveDemoResponses } from "./LazyLiveDemoResponses";
import { DemoResponsesShell } from "./demoResponsesShell";
import { DemoSectionSkeleton } from "./demoSectionSkeleton";

const LazyDemoSectionCard = dynamic(
  () => import("./demoSectionCard").then((mod) => mod.DemoSectionCard),
  {
    loading: () => <DemoSectionSkeleton />,
  },
);

function DemoFormColumn() {
  const { data: formData, isLoading } = api.form.getOneWithFields.useQuery({
    id: DEMO_FORM_ID,
  });

  if (isLoading) {
    return <DemoSectionSkeleton />;
  }

  if (!formData) {
    return null;
  }

  return <LazyDemoSectionCard form={formData} />;
}

export function DemoSectionDesktop() {
  return (
    <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
      <div className="min-h-[640px] min-w-0">
        <DemoFormColumn />
      </div>
      <div className="h-[640px] min-w-0">
        <DemoResponsesShell>
          <LazyLiveDemoResponses />
        </DemoResponsesShell>
      </div>
    </div>
  );
}
