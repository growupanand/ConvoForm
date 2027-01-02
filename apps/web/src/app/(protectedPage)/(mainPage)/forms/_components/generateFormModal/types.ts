import type {
  Form as DBForm,
  FormField as DBFormField,
  fieldConfigurationSchema,
} from "@convoform/db/src/schema";
import type { z } from "zod/v4";

export type GenerationStep =
  | "idle"
  | "generating-fields"
  | "reviewing-fields"
  | "generating-metadata"
  | "saving-form"
  | "completed"
  | "error";

export type GeneratedField = {
  fieldName: string;
  fieldDescription: string;
  /** Dates are still text here. The server turns them into dates. */
  fieldConfiguration: z.input<typeof fieldConfigurationSchema>;
};

export type State = {
  currentStep: GenerationStep;
  progress: number;
  error?: string;
  generatedFields?: GeneratedField[];
  selectedFields?: GeneratedField[];
};

export type GenerateFormModalProps = {
  onFormGenerated?: (
    form: DBForm & {
      formFields: DBFormField[];
    },
  ) => Promise<void>;
  open: boolean;
  setOpen: (open: boolean) => void;
};

export type Template = {
  id: string;
  name: string;
  context: string;
};
