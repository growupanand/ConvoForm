import type { Conversation, Transcript } from "@convoform/db/src/schema";
import { getLanguageInfo } from "@convoform/db/src/schema";
import { SectionHeading } from "@convoform/ui";
import { CardContent, CardHeader, CardTitle } from "@convoform/ui";
import { Skeleton } from "@convoform/ui";
import { Popover, PopoverContent, PopoverTrigger } from "@convoform/ui";

import { ConversationStatusBadge } from "@/components/StatusBadge";
import { ConversationLabelChips } from "@/components/conversationLabelChips";
import { FormFieldResponsesTable } from "@/components/formFieldResponsesTable";
import { FormFieldResponsesTableSkeleton } from "@/components/formFieldResponsesTableSkeleton";
import { formatDuration } from "@/lib/utils";
import { FileText, Globe, Info, Languages, Send, Timer } from "lucide-react";
import Link from "next/link";
import {
  ConversationJourney,
  ConversationJourneySkeleton,
} from "./conversationJourney";
import type { ConversationJourneyData } from "./conversationJourney.utils";
import InsightsCard from "./insightsCard";
import MetadataCard from "./metadataCard";
import TranscriptCard from "./transcriptCard";
import { buildTranscriptFileKinds } from "./transcriptFileKinds";

type Props = {
  conversation: Conversation;
  journeyData?: ConversationJourneyData;
};

/**
 * The response page. The marketing site renders this same component with sample
 * data and finds its parts by `data-part`.
 */
export default function ConversationDetail({
  conversation,
  journeyData,
}: Readonly<Props>) {
  const transcript: Transcript[] = conversation.transcript ?? [];
  const fileKinds = buildTranscriptFileKinds(conversation.formFieldResponses);
  const trackingParams = conversation.metaData?.trackingParams ?? {};
  const trackingEntries = Object.entries(trackingParams);
  const timeTaken = conversation.finishedAt
    ? formatDuration(
        conversation.finishedAt.getTime() - conversation.createdAt.getTime(),
        true,
      )
    : formatDuration(
        conversation.updatedAt.getTime() - conversation.createdAt.getTime(),
        true,
      );

  return (
    <>
      <CardHeader className="sticky flex flex-row items-center justify-between gap-x-6 top-0 z-30 bg-white/70 backdrop-blur-md mb-6">
        <div className="  flex justify-start items-start gap-2 text-nowrap">
          <FileText className="size-10" />
          <div className="flex flex-col items-start ">
            <CardTitle className=" text-primary text-xl capitalize max-w-xs truncate hover:text-wrap">
              {conversation.name}
            </CardTitle>
            <div className="text-sm text-subtle-foreground">
              {conversation.createdAt.toLocaleString()}
            </div>
          </div>
        </div>
        <MetadataCard
          metaData={{
            Status: <ConversationStatusBadge conversation={conversation} />,
            "Time taken": {
              value: timeTaken,
              icon: Timer,
            },
            Channel: {
              value:
                conversation.channelType?.toLowerCase() === "telegram" &&
                conversation.metaData.channel ? (
                  <ChannelDetailsPopover
                    channel={
                      conversation.metaData.channel as Record<string, unknown>
                    }
                    channelType={conversation.channelType}
                  />
                ) : (
                  <span className="capitalize">
                    {conversation.channelType || "Web"}
                  </span>
                ),
              icon:
                conversation.channelType?.toLowerCase() === "telegram"
                  ? Send
                  : Globe,
            },
            OS: {
              value: conversation.metaData.userAgent?.os?.name,
            },
            Browser: {
              value: conversation.metaData.userAgent?.browser?.name,
              icon: Globe,
            },
            Device: {
              value: conversation.metaData.userAgent?.device?.vendor,
            },
            Country: {
              value: conversation.metaData.geoDetails?.country ? (
                <span>
                  {conversation.metaData.geoDetails?.flag}{" "}
                  {conversation.metaData.geoDetails?.country}
                </span>
              ) : undefined,
            },
            City: {
              value: conversation.metaData.geoDetails?.city,
            },
            Language: {
              value: conversation.metaData.language
                ? `${getLanguageInfo(conversation.metaData.language)?.name ?? conversation.metaData.language} (${conversation.metaData.language})`
                : undefined,
              icon: Languages,
            },
          }}
        />
        {/* {getStatusBadge()} */}
      </CardHeader>
      <CardContent>
        <div data-part="journey">
          <ConversationJourney
            conversation={conversation}
            journeyData={journeyData}
          />
        </div>
        <div className="grid gap-10 grid-cols-5 px-2">
          <div className="col-span-2 space-y-6">
            {conversation.metaData?.insights && (
              <div data-part="summary">
                <InsightsCard insights={conversation.metaData.insights} />
              </div>
            )}
            <div data-part="answers">
              <ConversationDetailSectionHeading>
                Collected information
              </ConversationDetailSectionHeading>
              <div className="border rounded-lg">
                <FormFieldResponsesTable
                  formFieldResponses={conversation.formFieldResponses}
                />
              </div>
            </div>
            {trackingEntries.length > 0 && (
              <div data-part="tracking">
                <ConversationDetailSectionHeading>
                  Tracking
                </ConversationDetailSectionHeading>
                <div className="space-y-3 rounded-lg border p-4">
                  <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                    {trackingEntries.map(([name, value]) => (
                      <div key={name} className="space-y-1">
                        <dt className="font-mono text-xs font-medium text-subtle-foreground">
                          {name}
                        </dt>
                        <dd className="break-all text-sm">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-xs text-muted-foreground">
                    Captured from the form link. URL parameters can be edited by
                    the respondent, so treat them as attribution hints, not
                    identity.
                  </p>
                </div>
              </div>
            )}
          </div>
          <div className="col-span-3 space-y-6 ">
            <div data-part="chat">
              <div className="flex justify-between items-baseline">
                <ConversationDetailSectionHeading>
                  Chat History
                </ConversationDetailSectionHeading>
                <ConversationLabelChips metaData={conversation.metaData} />
              </div>
              {conversation.metaData.usedDefaultModel && (
                <p
                  data-part="default-model-note"
                  className="mb-3 text-sm text-muted-foreground"
                >
                  Answered with ConvoForm's default model, because your own AI
                  key did not work.{" "}
                  <Link
                    href="/settings/ai-providers"
                    className="text-foreground underline underline-offset-4"
                  >
                    Check your AI providers
                  </Link>
                </p>
              )}
              <TranscriptCard
                isBusy={conversation.isInProgress}
                transcript={transcript}
                fileKinds={fileKinds}
              />
            </div>
          </div>
        </div>
      </CardContent>
    </>
  );
}

const ConversationDetailSkeleton = () => {
  return (
    <>
      <CardHeader className="sticky flex flex-row items-center justify-between gap-x-6 top-0 z-30 bg-white/70 backdrop-blur-md mb-6">
        <div className="flex justify-start items-center gap-2 text-nowrap">
          <FileText className="size-10" />
          <div className="flex flex-col items-start gap-1">
            <CardTitle>
              <Skeleton className="h-4 w-40" />
            </CardTitle>
            <div>
              <Skeleton className="h-2 w-20" />
            </div>
          </div>
        </div>
        <MetadataCard.Skeleton />
      </CardHeader>
      <CardContent>
        <ConversationJourneySkeleton />
        <div className="grid gap-10 grid-cols-5 px-2">
          <div className="col-span-2 space-y-6">
            <InsightsCard.Skeleton />
            <div>
              <ConversationDetailSectionHeading>
                Collected information
              </ConversationDetailSectionHeading>
              <div className="border rounded-lg">
                <FormFieldResponsesTableSkeleton />
              </div>
            </div>
          </div>
          <div className="col-span-3 space-y-6">
            <div>
              <ConversationDetailSectionHeading>
                Chat History
              </ConversationDetailSectionHeading>
              <TranscriptCard.Skeleton />
            </div>
          </div>
        </div>
      </CardContent>
    </>
  );
};

ConversationDetail.ConversationDetailSkeleton = ConversationDetailSkeleton;

function ConversationDetailSectionHeading({
  children,
}: {
  children: React.ReactNode;
}) {
  return <SectionHeading className="py-2 mb-2">{children}</SectionHeading>;
}

function ChannelDetailsPopover({
  channel,
  channelType,
}: { channel: Record<string, unknown>; channelType?: string | null }) {
  const fromUser = channel.fromUser as Record<string, any> | undefined;

  let channelName = "Channel";
  if (channelType?.toLowerCase() === "telegram") {
    channelName = "Telegram";
  } else if (channelType) {
    channelName = channelType.charAt(0).toUpperCase() + channelType.slice(1);
  }

  return (
    <Popover>
      <PopoverTrigger className="hover:underline flex items-center gap-1.5 decoration-primary underline-offset-4 outline-hidden">
        {channelName}
        <Info className="size-3.5 text-subtle-foreground" />
      </PopoverTrigger>
      <PopoverContent className="w-72 p-4 outline-hidden" sideOffset={10}>
        <div className="space-y-4">
          <h4 className="font-semibold text-sm leading-none">
            {channelName} Profile
          </h4>
          <div className="grid grid-cols-2 gap-y-4 gap-x-4 pt-2">
            {fromUser?.firstName && (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-medium text-subtle-foreground uppercase tracking-widest">
                  First Name
                </span>
                <span className="text-xs font-medium text-foreground">
                  {fromUser.firstName}
                </span>
              </div>
            )}
            {fromUser?.lastName && (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-medium text-subtle-foreground uppercase tracking-widest">
                  Last Name
                </span>
                <span className="text-xs font-medium text-foreground">
                  {fromUser.lastName}
                </span>
              </div>
            )}
            {fromUser?.username && (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-medium text-subtle-foreground uppercase tracking-widest">
                  Username
                </span>
                <span className="text-xs font-medium text-foreground">
                  @{fromUser.username}
                </span>
              </div>
            )}
            {channel.chatType && (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-medium text-subtle-foreground uppercase tracking-widest">
                  Chat Type
                </span>
                <span className="text-xs font-medium text-foreground capitalize">
                  {String(channel.chatType)}
                </span>
              </div>
            )}
            {fromUser?.languageCode && (
              <div className="flex flex-col gap-1">
                <span className="text-[10px] font-medium text-subtle-foreground uppercase tracking-widest">
                  Language
                </span>
                <span className="text-xs font-medium text-foreground uppercase">
                  {fromUser.languageCode}
                </span>
              </div>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
