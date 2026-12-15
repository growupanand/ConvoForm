"use client";

import { api } from "@/trpc/react";
import type {
  FormDesignLike,
  FormDesignRenderSchema,
  FormDesignTheme,
  FormSections,
} from "@convoform/db/src/schema";
import {
  DEFAULT_FORM_DESIGN,
  FORM_SECTIONS_ENUMS,
} from "@convoform/db/src/schema/formDesigns/constants";
import { resolveScreenFormDesign } from "@convoform/db/src/schema/formDesigns/resolve";
import { DEFAULT_FORM_DESIGN_THEME } from "@convoform/db/src/schema/formDesigns/theme";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

export type ViewerFormDesignRecord = FormDesignLike & {
  id?: string;
};

/**
 * Unsaved design values from the editor. They override stored rows for the
 * live preview only; nothing is written to the database until Save.
 */
export type PreviewFormDesign = {
  backgroundColor: string;
  fontColor: string;
  useDefaultDesign: boolean;
  theme: FormDesignTheme;
};

export type PreviewFormDesignMap = Partial<
  Record<FormSections, PreviewFormDesign>
>;

type FormDesignContext = {
  isLoadingFormDesign: boolean;
  defaultFormDesign: FormDesignRenderSchema;
  getCurrentSectionFormDesign: (
    currentSection: FormSections,
  ) => FormDesignRenderSchema;
  formDesigns?: ViewerFormDesignRecord[];
  previewFormDesigns: PreviewFormDesignMap;
  setPreviewFormDesigns: (designs: PreviewFormDesignMap) => void;
  hasPreviewOverrides: boolean;
};

const FormViewerContext = createContext<FormDesignContext | undefined>(
  undefined,
);

type FormDesignProviderProps = {
  formId: string;
  children: React.ReactNode;
  disableFetchFormDesign?: boolean;
  /**
   * Published design served from the form version snapshot. When supplied the
   * provider does not call `formDesign.getAll`, so respondents never see draft
   * design or wait for a second query.
   */
  initialFormDesigns?: FormDesignLike[];
};

const FALLBACK_DESIGN: FormDesignRenderSchema = {
  ...DEFAULT_FORM_DESIGN,
  theme: DEFAULT_FORM_DESIGN_THEME,
};

export function FormDesignProvider({
  children,
  formId,
  disableFetchFormDesign,
  initialFormDesigns,
}: Readonly<FormDesignProviderProps>) {
  const hasInitialDesigns = initialFormDesigns !== undefined;
  const { data: fetchedDesigns, isLoading: isLoadingFetchedDesigns } =
    api.formDesign.getAll.useQuery(
      {
        formId,
      },
      {
        enabled: !disableFetchFormDesign && !hasInitialDesigns,
      },
    );

  const [previewFormDesigns, setPreviewFormDesignsState] =
    useState<PreviewFormDesignMap>({});

  const setPreviewFormDesigns = useCallback((next: PreviewFormDesignMap) => {
    setPreviewFormDesignsState((previous) => {
      if (
        Object.keys(previous).length === 0 &&
        Object.keys(next).length === 0
      ) {
        return previous;
      }
      return next;
    });
  }, []);

  const formDesigns: ViewerFormDesignRecord[] | undefined =
    initialFormDesigns ?? fetchedDesigns;
  const isLoadingFormDesign = hasInitialDesigns
    ? false
    : isLoadingFetchedDesigns;

  // Merge unsaved editor drafts over the stored rows before resolving, so the
  // preview follows default-screen inheritance and per-screen overrides live.
  const effectiveDesigns = useMemo<ViewerFormDesignRecord[] | undefined>(() => {
    const entries = Object.entries(previewFormDesigns).flatMap(
      ([screenType, draft]) =>
        draft ? [[screenType as FormSections, draft] as const] : [],
    );

    if (entries.length === 0) {
      return formDesigns;
    }

    const base = formDesigns ?? [];
    const overriddenScreens = new Set(
      entries.map(([screenType]) => screenType),
    );
    const merged = base.filter((row) => !overriddenScreens.has(row.screenType));

    for (const [screenType, draft] of entries) {
      const existing = base.find((row) => row.screenType === screenType);
      merged.push({
        screenType,
        backgroundColor: draft.backgroundColor,
        fontColor: draft.fontColor,
        useDefaultDesign: draft.useDefaultDesign,
        theme: draft.theme,
        createdAt: existing?.createdAt,
      });
    }

    return merged;
  }, [formDesigns, previewFormDesigns]);

  const getCurrentSectionFormDesign = useCallback(
    (currentSection: FormSections): FormDesignRenderSchema => {
      if (disableFetchFormDesign) {
        return FALLBACK_DESIGN;
      }

      const resolved = resolveScreenFormDesign(
        effectiveDesigns,
        currentSection,
      );
      return {
        backgroundColor: resolved.backgroundColor,
        fontColor: resolved.fontColor,
        theme: resolved.theme,
      };
    },
    [disableFetchFormDesign, effectiveDesigns],
  );

  const defaultFormDesign = getCurrentSectionFormDesign(
    FORM_SECTIONS_ENUMS.defaultScreen,
  );
  const hasPreviewOverrides = Object.keys(previewFormDesigns).length > 0;

  return (
    <FormViewerContext.Provider
      value={{
        isLoadingFormDesign,
        defaultFormDesign,
        getCurrentSectionFormDesign,
        formDesigns,
        previewFormDesigns,
        setPreviewFormDesigns,
        hasPreviewOverrides,
      }}
    >
      {children}
    </FormViewerContext.Provider>
  );
}

export function useFormDesign() {
  const context = useContext(FormViewerContext);
  if (context === undefined) {
    throw new Error("useFormViewer must be used within a FormDesignProvider");
  }
  return context;
}
