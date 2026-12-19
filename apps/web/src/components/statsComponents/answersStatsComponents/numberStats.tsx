"use client";

import { QueryComponent } from "@/components/queryComponents/queryComponent";
import { api } from "@/trpc/react";

import { formatNumberWithAffixes } from "@convoform/db/src/schema";
import { Badge, Card, CardContent, CardHeader, Skeleton } from "@convoform/ui";
import { Hash } from "lucide-react";
import { StatsGrid } from "../statsGrid";
import { StatsTitle, StatsTitleSkeleton } from "../statsTitle";

type NumberStatsProps = {
  formId: string;
  title?: string;
};

export const NumberStats = ({
  formId,
  title = "Number Question Analysis",
}: NumberStatsProps) => {
  const numberStatsQuery = api.conversation.numberStats.useQuery({
    formId,
  });

  return (
    <QueryComponent
      query={numberStatsQuery}
      loadingComponent={<NumberStatsSkeleton title={title} />}
    >
      {(data) => (
        <div>
          <StatsTitle title={title} icon={Hash} />
          <StatsGrid minWidth="250px" className="mb-8 gap-6">
            {data.length === 0 ? (
              <p className="text-muted-foreground">No number data available.</p>
            ) : (
              data.map((field) => {
                const affixes = {
                  prefix: field.prefix ?? undefined,
                  suffix: field.suffix ?? undefined,
                };

                return (
                  <Card key={field.fieldId} className="group">
                    <CardHeader>
                      <div className="mb-2 gap-4 flex justify-between items-start">
                        <h4 className="font-semibold leading-tight">
                          {field.fieldName}
                        </h4>
                        <Badge
                          variant="secondary"
                          className="whitespace-nowrap font-medium"
                        >
                          {field.count} total
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <dl className="grid grid-cols-3 gap-3">
                        <div>
                          <dt className="text-sm text-muted-foreground">Min</dt>
                          <dd className="font-semibold tabular-nums">
                            {formatNumberWithAffixes(field.min, affixes)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-sm text-muted-foreground">
                            Average
                          </dt>
                          <dd className="font-semibold tabular-nums">
                            {formatNumberWithAffixes(field.average, affixes)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-sm text-muted-foreground">Max</dt>
                          <dd className="font-semibold tabular-nums">
                            {formatNumberWithAffixes(field.max, affixes)}
                          </dd>
                        </div>
                      </dl>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </StatsGrid>
        </div>
      )}
    </QueryComponent>
  );
};

function NumberStatsSkeleton({
  title = "Number Question Analysis",
}: { title?: string }) {
  return (
    <div>
      <StatsTitleSkeleton title={title} icon={Hash} />

      <StatsGrid minWidth="250px" className="mb-8 gap-6">
        {[1, 2, 3].map((index) => (
          <Card key={index} className="group">
            <CardHeader>
              <div className="text-sm font-medium mb-2 flex justify-between items-start">
                <Skeleton className="h-5 w-1/2" />
                <Badge variant="secondary">
                  <Skeleton className="h-2" />
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            </CardContent>
          </Card>
        ))}
      </StatsGrid>
    </div>
  );
}
