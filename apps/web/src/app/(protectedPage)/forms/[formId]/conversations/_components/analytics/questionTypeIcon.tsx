import type { QuestionAnalytics } from "@convoform/api";

import { cn } from "@/lib/utils";
import {
  Calendar,
  Camera,
  Hash,
  Layers,
  ListChecks,
  type LucideIcon,
  Paperclip,
  Star,
  Type,
  Video,
} from "lucide-react";

const ICONS: Record<QuestionAnalytics["inputType"], LucideIcon> = {
  text: Type,
  number: Hash,
  multipleChoice: ListChecks,
  datePicker: Calendar,
  rating: Star,
  fileUpload: Paperclip,
  repeatableGroup: Layers,
  video: Video,
  photo: Camera,
};

export function QuestionTypeIcon({
  inputType,
  className,
}: {
  inputType: QuestionAnalytics["inputType"];
  className?: string;
}) {
  const Icon = ICONS[inputType];
  return (
    <Icon
      aria-hidden="true"
      className={cn("size-4 shrink-0 text-muted-foreground", className)}
    />
  );
}
