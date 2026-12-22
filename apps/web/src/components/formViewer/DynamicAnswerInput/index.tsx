import type { UseConvoFormReturnType } from "@/hooks/useConvoForm";
import type {
  ExtraStreamData,
  FieldConfiguration,
} from "@convoform/db/src/schema";
import dynamic from "next/dynamic";

import { FileUploadInput } from "./fileUploadInput";
import { MultiChoiceInput } from "./multiChoiceInput";
import { NumberInput } from "./numberInput";
import { RatingInput } from "./ratingInput";
import { RepeatableGroupInput } from "./repeatableGroupInput";
import { TextInput } from "./textInput";

// The date picker pulls chrono-node and react-day-picker. Keep that chunk out
// of the first form load (including the landing demo) until a date field is
// actually active.
const DatePickerInput = dynamic(
  () => import("./datePickerInput").then((module) => module.DatePickerInput),
  {
    ssr: false,
    loading: () => (
      <div aria-hidden="true" className="h-10 w-full rounded-md bg-muted" />
    ),
  },
);

// getUserMedia/MediaRecorder and the recorder UI stay out of every form load
// until a video field is actually active.
const VideoInput = dynamic(
  () => import("./videoInput").then((module) => module.VideoInput),
  {
    ssr: false,
    loading: () => (
      <div aria-hidden="true" className="h-24 w-full rounded-xl bg-muted" />
    ),
  },
);

// getUserMedia, image decoding and the photo UI stay out of every form load
// until a photo field is actually active.
const PhotoInput = dynamic(
  () => import("./photoInput").then((module) => module.PhotoInput),
  {
    ssr: false,
    loading: () => (
      <div aria-hidden="true" className="h-24 w-full rounded-xl bg-muted" />
    ),
  },
);

export type InputProps = {
  currentField: ExtraStreamData["currentField"];
  submitAnswer: UseConvoFormReturnType["submitAnswer"];
  currentQuestion?: string | null;
};

type Props = InputProps & {
  fieldConfiguration: FieldConfiguration;
};

export function DynamicAnswerInput({
  fieldConfiguration,
  ...inputProps
}: Readonly<Props>) {
  switch (fieldConfiguration.inputType) {
    case "text":
      return (
        <TextInput
          inputConfiguration={fieldConfiguration.inputConfiguration}
          {...inputProps}
        />
      );

    case "number":
      return (
        <NumberInput
          inputConfiguration={fieldConfiguration.inputConfiguration}
          {...inputProps}
        />
      );

    case "multipleChoice":
      return (
        <MultiChoiceInput
          inputConfiguration={fieldConfiguration.inputConfiguration}
          {...inputProps}
        />
      );

    case "datePicker":
      return (
        <DatePickerInput
          inputConfiguration={fieldConfiguration.inputConfiguration}
          {...inputProps}
        />
      );

    case "rating":
      return (
        <RatingInput
          inputConfiguration={fieldConfiguration.inputConfiguration}
          {...inputProps}
        />
      );

    case "fileUpload":
      return (
        <FileUploadInput
          inputConfiguration={fieldConfiguration.inputConfiguration}
          {...inputProps}
        />
      );

    case "repeatableGroup":
      return (
        <RepeatableGroupInput
          inputConfiguration={fieldConfiguration.inputConfiguration}
          {...inputProps}
        />
      );

    case "video":
      return (
        <VideoInput
          inputConfiguration={fieldConfiguration.inputConfiguration}
          {...inputProps}
        />
      );

    case "photo":
      return (
        <PhotoInput
          inputConfiguration={fieldConfiguration.inputConfiguration}
          {...inputProps}
        />
      );

    default:
      return null;
  }
}
