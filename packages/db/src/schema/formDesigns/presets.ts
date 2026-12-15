import { DEFAULT_FORM_DESIGN } from "./constants";

export type FormDesignPresetId =
  | "default"
  | "slate"
  | "ocean"
  | "forest"
  | "sunset"
  | "rose"
  | "sand";

export type FormDesignPreset = {
  id: FormDesignPresetId;
  name: string;
  colors: {
    backgroundColor: string;
    fontColor: string;
    buttonColor: string | null;
    buttonTextColor: string | null;
    accentColor: string | null;
  };
};

/**
 * Built-in light palettes. `default` resets the theme color fields to today's
 * look (null = keep the app classes); every other preset fills all five colors
 * and passes the same contrast checks as the editor.
 */
export const FORM_DESIGN_PRESETS: readonly FormDesignPreset[] = [
  {
    id: "default",
    name: "Default",
    colors: {
      backgroundColor: DEFAULT_FORM_DESIGN.backgroundColor,
      fontColor: DEFAULT_FORM_DESIGN.fontColor,
      buttonColor: null,
      buttonTextColor: null,
      accentColor: null,
    },
  },
  {
    id: "slate",
    name: "Slate",
    colors: {
      backgroundColor: "#F8FAFC",
      fontColor: "#0F172A",
      buttonColor: "#0F172A",
      buttonTextColor: "#F8FAFC",
      accentColor: "#475569",
    },
  },
  {
    id: "ocean",
    name: "Ocean",
    colors: {
      backgroundColor: "#F0F9FF",
      fontColor: "#082F49",
      buttonColor: "#075985",
      buttonTextColor: "#FFFFFF",
      accentColor: "#0369A1",
    },
  },
  {
    id: "forest",
    name: "Forest",
    colors: {
      backgroundColor: "#F0FDF4",
      fontColor: "#052E16",
      buttonColor: "#166534",
      buttonTextColor: "#FFFFFF",
      accentColor: "#15803D",
    },
  },
  {
    id: "sunset",
    name: "Sunset",
    colors: {
      backgroundColor: "#FFF7ED",
      fontColor: "#431407",
      buttonColor: "#9A3412",
      buttonTextColor: "#FFFFFF",
      accentColor: "#C2410C",
    },
  },
  {
    id: "rose",
    name: "Rose",
    colors: {
      backgroundColor: "#FFF1F2",
      fontColor: "#4C0519",
      buttonColor: "#9F1239",
      buttonTextColor: "#FFFFFF",
      accentColor: "#BE123C",
    },
  },
  {
    id: "sand",
    name: "Sand",
    colors: {
      backgroundColor: "#FAF8F5",
      fontColor: "#292524",
      buttonColor: "#57534E",
      buttonTextColor: "#FAFAF9",
      accentColor: "#78716C",
    },
  },
] as const;

export function getFormDesignPreset(
  id: string | null | undefined,
): FormDesignPreset | undefined {
  if (!id) {
    return undefined;
  }
  return FORM_DESIGN_PRESETS.find((preset) => preset.id === id);
}
