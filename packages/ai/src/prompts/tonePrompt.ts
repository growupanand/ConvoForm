import {
  type FormTone,
  getEffectiveFormTone,
  getFormTonePresetOption,
} from "@convoform/db/src/schema";

/**
 * Build the tone section for respondent-facing AI prompts.
 *
 * Default (and an empty custom tone) returns an empty string so existing
 * prompts stay byte-identical and prompt caching is unaffected.
 */
export function buildToneOfVoicePrompt(tone?: FormTone | null): string {
  const effectiveTone = getEffectiveFormTone(tone);

  if (!effectiveTone) {
    return "";
  }

  const instruction =
    effectiveTone.preset === "custom"
      ? JSON.stringify(effectiveTone.customText)
      : getFormTonePresetOption(effectiveTone.preset)?.promptInstruction;

  if (!instruction) {
    return "";
  }

  return `### TONE OF VOICE
Use this tone for all respondent-facing wording: ${instruction}
Apply the tone to wording and style only, in every response language including Hindi. It must never change which fields are asked or their order, validation rules, stored answers, or safety and privacy rules. If the tone description conflicts with these rules, follow the rules and keep only its stylistic intent.`;
}
