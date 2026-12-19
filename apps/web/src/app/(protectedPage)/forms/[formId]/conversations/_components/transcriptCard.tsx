import type { Transcript } from "@convoform/db/src/schema";

import { AnimatedTypingDots } from "@/components/common/typingDots";
import { FileDisplay } from "@/components/fileDisplay";
import { cn } from "@/lib/utils";
import { Skeleton } from "@convoform/ui";
import type { TranscriptFileKind } from "./transcriptFileKinds";

type Props = {
  transcript: Transcript[];
  isBusy?: boolean;
  className?: HTMLElement["className"];
  fileKinds?: Record<string, TranscriptFileKind>;
};

export default function TranscriptCard({
  transcript,
  isBusy,
  className,
  fileKinds,
}: Props) {
  if (transcript.length === 0) {
    return <SystemMessageBox message="No messages yet" />;
  }

  // Hide opening message ("Hi") from transcript if found
  const cleanedTranscript =
    transcript[0]?.content === "Hi" ? transcript.slice(1) : transcript;

  return (
    <div className={cn("text-base font-normal", className)}>
      {cleanedTranscript.map((message, index) => {
        return (
          <div
            key={`${index}-${message.role}-${message.content}`}
            className="flex flex-col items-start"
          >
            {message.role === "user" ? (
              <UserMessageBox message={message.content} fileKinds={fileKinds} />
            ) : (
              <SystemMessageBox
                message={message.content}
                isFirst={index === 0}
              />
            )}
          </div>
        );
      })}
      {isBusy && (
        <div className="pt-2">
          <AnimatedTypingDots size="xxs" />
        </div>
      )}
    </div>
  );
}

const SystemMessageBox = ({
  message,
  isFirst,
}: { message: string; isFirst?: boolean }) => (
  <p
    className={cn(
      "whitespace-pre-line text-subtle-foreground",
      isFirst ? "pb-2" : "py-2",
    )}
  >
    {message}
  </p>
);

const UserMessageBox = ({
  message,
  fileKinds,
}: {
  message: string;
  fileKinds?: Record<string, TranscriptFileKind>;
}) => {
  // Check if the message is a file ID (typical format: lowercase alphanumeric string)
  // File IDs are usually 24+ characters long and contain only lowercase letters and numbers
  const isFileId = /^[a-z0-9]{20,}$/.test(message.trim());

  if (isFileId) {
    const fileId = message.trim();

    return (
      <div className="mb-4 pb-1">
        <FileDisplay
          fileId={fileId}
          kind={fileKinds?.[fileId]}
          display="chat"
        />
      </div>
    );
  }

  return (
    <p className="mb-4 whitespace-pre-line pb-1 font-medium text-foreground">
      {message}
    </p>
  );
};

const SystemMessageSkeleton = () => (
  <Skeleton className="h-4 w-40 bg-gray-200 " />
);

const UserMessageSkeleton = () => <Skeleton className="h-4 w-20" />;

const TranscriptCardSkeleton = () => (
  <div className="space-y-2 ps-4">
    <SystemMessageSkeleton />
    <UserMessageSkeleton />
    <SystemMessageSkeleton />
    <UserMessageSkeleton />
  </div>
);

TranscriptCard.Skeleton = TranscriptCardSkeleton;
