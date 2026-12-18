import { z } from "zod/v4";

export const MAX_FORM_TONE_CUSTOM_TEXT_LENGTH = 100;

export const FORM_TONE_PRESET_IDS = [
  "default",
  "friendly",
  "professional",
  "concise",
  "playful",
  "empathetic",
  "custom",
] as const;

export type FormTonePreset = (typeof FORM_TONE_PRESET_IDS)[number];

export const formTonePresetSchema = z.enum(FORM_TONE_PRESET_IDS);

export type FormTonePresetOption = {
  id: FormTonePreset;
  label: string;
  description: string;
  /** One illustrative question line shown beside the description in the editor. */
  example: string | null;
  /** Style instruction sent to the model. Null for default/custom. */
  promptInstruction: string | null;
};

export const FORM_TONE_PRESET_OPTIONS: readonly FormTonePresetOption[] = [
  {
    id: "default",
    label: "Default",
    description: "Matches your form's topic automatically.",
    example: null,
    promptInstruction: null,
  },
  {
    id: "friendly",
    label: "Friendly",
    description: "Warm, approachable and encouraging.",
    example: "Hey! What's your name?",
    promptInstruction: "Warm, approachable and encouraging.",
  },
  {
    id: "professional",
    label: "Professional",
    description: "Polished, respectful and businesslike.",
    example: "Could you please share your full name?",
    promptInstruction: "Polished, respectful and businesslike.",
  },
  {
    id: "concise",
    label: "Concise",
    description: "Short, direct and to the point.",
    example: "Your full name?",
    promptInstruction: "Short, direct and to the point, with no filler.",
  },
  {
    id: "playful",
    label: "Playful",
    description: "Light, upbeat and fun while staying clear.",
    example: "What should we call you? Let's get started!",
    promptInstruction: "Light, upbeat and fun while staying clear.",
  },
  {
    id: "empathetic",
    label: "Empathetic",
    description: "Calm, kind and reassuring.",
    example: "Whenever you're ready, what's your full name?",
    promptInstruction:
      "Calm, kind and reassuring, with sensitivity to feelings.",
  },
  {
    id: "custom",
    label: "Custom",
    description: "Describe the tone you want in your own words.",
    example: null,
    promptInstruction: null,
  },
];

export function getFormTonePresetOption(
  preset: FormTonePreset,
): FormTonePresetOption | undefined {
  return FORM_TONE_PRESET_OPTIONS.find((option) => option.id === preset);
}

export const formToneSchema = z.object({
  preset: formTonePresetSchema.default("default"),
  customText: z
    .string()
    .trim()
    .max(
      MAX_FORM_TONE_CUSTOM_TEXT_LENGTH,
      `Custom tone must be ${MAX_FORM_TONE_CUSTOM_TEXT_LENGTH} characters or fewer`,
    )
    .default(""),
});

/**
 * Input validation for saved forms. A custom preset must include instructions;
 * stored rows use the lenient schema so defaults and historical values parse.
 */
export const formToneInputSchema = formToneSchema.superRefine((tone, ctx) => {
  if (tone.preset === "custom" && tone.customText.length === 0) {
    ctx.addIssue({
      code: "custom",
      message: "Describe the tone you want the AI to use.",
      path: ["customText"],
    });
  }
});

export type FormTone = z.infer<typeof formToneSchema>;

export const DEFAULT_FORM_TONE: FormTone = {
  preset: "default",
  customText: "",
};

/**
 * Resolve the tone that actually affects AI wording. Default (and an empty
 * custom tone) returns null so prompts stay unchanged. Built-in presets omit
 * any stale custom text; custom tones are trimmed.
 */
export function getEffectiveFormTone(
  tone: FormTone | null | undefined,
): FormTone | null {
  if (!tone) {
    return null;
  }

  const parsed = formToneSchema.safeParse(tone);
  if (!parsed.success) {
    return null;
  }

  const { preset, customText } = parsed.data;

  if (preset === "default") {
    return null;
  }

  if (preset === "custom") {
    return customText.length > 0 ? { preset, customText } : null;
  }

  return { preset, customText: "" };
}

export function isDefaultFormTone(tone: FormTone | null | undefined): boolean {
  return getEffectiveFormTone(tone) === null;
}
