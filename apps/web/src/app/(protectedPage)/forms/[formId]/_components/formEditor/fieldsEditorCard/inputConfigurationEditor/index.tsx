import type { InputTypeSchema } from "@convoform/db/src/schema";
import type { UseFormReturn } from "react-hook-form";

import { MutedText } from "@convoform/ui";
import type { FormHookData } from "../useFieldSheet";
import { DatePickerInputConfiguration } from "./datePickerInputConfiguration";
import { FileUploadInputConfiguration } from "./fileUploadInputConfiguration";
import { MultiChoiceInputConfiguration } from "./multiChoiceInputConfiguration";
import { NumberInputConfiguration } from "./numberInputConfiguration";
import { PhotoInputConfiguration } from "./photoInputConfiguration";
import { RatingInputConfiguration } from "./ratingInputConfiguration";
import { RepeatableGroupInputConfiguration } from "./repeatableGroupInputConfiguration";
import { TextInputConfigurationEditor } from "./textInputConfigurationEditor";
import { VideoInputConfiguration } from "./videoInputConfiguration";

type Props = {
  inputType: InputTypeSchema;
  formHook: UseFormReturn<FormHookData>;
};

export function InputConfigurationEditor({
  inputType,
  formHook,
}: Readonly<Props>) {
  const renderInputConfiguration = () => {
    switch (inputType) {
      case "text":
        return <TextInputConfigurationEditor formHook={formHook} />;
      case "multipleChoice":
        return <MultiChoiceInputConfiguration formHook={formHook} />;
      case "datePicker":
        return <DatePickerInputConfiguration formHook={formHook} />;
      case "rating":
        return <RatingInputConfiguration formHook={formHook} />;
      case "fileUpload":
        return <FileUploadInputConfiguration formHook={formHook} />;
      case "repeatableGroup":
        return <RepeatableGroupInputConfiguration formHook={formHook} />;
      case "video":
        return <VideoInputConfiguration formHook={formHook} />;
      case "photo":
        return <PhotoInputConfiguration formHook={formHook} />;
      case "number":
        return <NumberInputConfiguration formHook={formHook} />;
      default:
        return null;
    }
  };

  return (
    <InputConfigurationEditorWraper>
      {renderInputConfiguration()}
    </InputConfigurationEditorWraper>
  );
}

function InputConfigurationEditorWraper({
  children,
}: { children: React.ReactNode }) {
  return <div className="grid space-y-4 pt-4">{children}</div>;
}

export function OptionalText() {
  return <MutedText>(optional)</MutedText>;
}
