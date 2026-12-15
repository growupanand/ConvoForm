import { describe, expect, it } from "bun:test";
import {
  DEFAULT_FORM_DESIGN,
  DEFAULT_FORM_DESIGN_THEME,
  DEFAULT_THEME_COLORS,
  FORM_DESIGN_PRESETS,
  FORM_SECTIONS_ENUMS,
  type FormDesignTheme,
  type FormSections,
  contrastRatio,
  formDesignThemePatchSchema,
  formDesignThemeSchema,
  generateBrandPalette,
  getReadableTextColor,
  isDefaultFormDesignTheme,
  resolveFormDesignTheme,
  resolveScreenFormDesign,
} from "../src/schema/formDesigns";

describe("formDesignThemeSchema", () => {
  it("fills the defaults", () => {
    expect(formDesignThemeSchema.parse({})).toEqual({
      buttonColor: null,
      buttonTextColor: null,
      accentColor: null,
      cornerRadius: "default",
      presetId: null,
      brandColor: null,
    });
    expect(DEFAULT_FORM_DESIGN_THEME).toEqual(formDesignThemeSchema.parse({}));
  });

  it("rejects invalid hex values", () => {
    expect(() => formDesignThemeSchema.parse({ buttonColor: "red" })).toThrow();
    expect(() =>
      formDesignThemeSchema.parse({ accentColor: "#12345" }),
    ).toThrow();
    expect(() =>
      formDesignThemePatchSchema.parse({ buttonTextColor: "#GGGGGG" }),
    ).toThrow();
  });

  it("rejects unknown keys", () => {
    expect(() =>
      formDesignThemeSchema.parse({ fontFamily: "Inter" }),
    ).toThrow();
    expect(() =>
      formDesignThemePatchSchema.parse({ borderRadius: "pill" }),
    ).toThrow();
  });

  it("parses valid partial theme patches", () => {
    expect(
      formDesignThemePatchSchema.parse({
        accentColor: "#2563EB",
        cornerRadius: "pill",
      }),
    ).toEqual({ accentColor: "#2563EB", cornerRadius: "pill" });
  });

  it("resolves missing and invalid stored themes to defaults", () => {
    expect(resolveFormDesignTheme(null)).toEqual(DEFAULT_FORM_DESIGN_THEME);
    expect(resolveFormDesignTheme("broken")).toEqual(DEFAULT_FORM_DESIGN_THEME);
    expect(resolveFormDesignTheme({ buttonColor: "not-a-color" })).toEqual(
      DEFAULT_FORM_DESIGN_THEME,
    );
    expect(resolveFormDesignTheme({ unknown: true })).toEqual(
      DEFAULT_FORM_DESIGN_THEME,
    );
  });

  it("recognises the default theme", () => {
    expect(isDefaultFormDesignTheme(null)).toBe(true);
    expect(isDefaultFormDesignTheme(DEFAULT_FORM_DESIGN_THEME)).toBe(true);
    expect(
      isDefaultFormDesignTheme({
        ...DEFAULT_FORM_DESIGN_THEME,
        cornerRadius: "pill",
      }),
    ).toBe(false);
  });
});

describe("resolveScreenFormDesign", () => {
  const defaultScreen = {
    screenType: FORM_SECTIONS_ENUMS.defaultScreen as FormSections,
    backgroundColor: "#FFFFFF",
    fontColor: "#111111",
    useDefaultDesign: false,
    theme: {
      buttonColor: "#112233",
      buttonTextColor: null,
      accentColor: "#445566",
      cornerRadius: "rounded" as const,
      presetId: null,
      brandColor: null,
    },
  };

  it("inherits colours and theme together from the default screen", () => {
    const designs = [
      defaultScreen,
      {
        screenType: FORM_SECTIONS_ENUMS.questionsScreen,
        backgroundColor: "#000000",
        fontColor: "#FFFFFF",
        useDefaultDesign: true,
        theme: { cornerRadius: "pill" },
      },
    ];

    const resolved = resolveScreenFormDesign(
      designs,
      FORM_SECTIONS_ENUMS.questionsScreen,
    );

    expect(resolved.backgroundColor).toBe("#FFFFFF");
    expect(resolved.fontColor).toBe("#111111");
    expect(resolved.theme.buttonColor).toBe("#112233");
    expect(resolved.theme.cornerRadius).toBe("rounded");
  });

  it("keeps a screen's own design when it opts out of the default", () => {
    const designs = [
      defaultScreen,
      {
        screenType: FORM_SECTIONS_ENUMS.questionsScreen,
        backgroundColor: "#FAFAFA",
        fontColor: "#222222",
        useDefaultDesign: false,
        theme: { accentColor: "#AA0000" },
      },
    ];

    const resolved = resolveScreenFormDesign(
      designs,
      FORM_SECTIONS_ENUMS.questionsScreen,
    );

    expect(resolved.backgroundColor).toBe("#FAFAFA");
    expect(resolved.fontColor).toBe("#222222");
    expect(resolved.theme.accentColor).toBe("#AA0000");
    expect(resolved.theme.buttonColor).toBeNull();
  });

  it("falls back to DEFAULT_FORM_DESIGN when rows are missing", () => {
    const resolved = resolveScreenFormDesign(
      [],
      FORM_SECTIONS_ENUMS.landingScreen,
    );

    expect(resolved).toEqual({
      backgroundColor: DEFAULT_FORM_DESIGN.backgroundColor,
      fontColor: DEFAULT_FORM_DESIGN.fontColor,
      theme: DEFAULT_FORM_DESIGN_THEME,
    });
  });

  it("picks the oldest duplicate row for a screen", () => {
    const resolved = resolveScreenFormDesign(
      [
        {
          ...defaultScreen,
          backgroundColor: "#FFFFFF",
          createdAt: new Date("2026-02-01T00:00:00.000Z"),
        },
        {
          ...defaultScreen,
          backgroundColor: "#EEEEEE",
          createdAt: new Date("2026-01-01T00:00:00.000Z"),
        },
      ],
      FORM_SECTIONS_ENUMS.defaultScreen,
    );

    expect(resolved.backgroundColor).toBe("#EEEEEE");
  });

  it("treats a null theme as defaults", () => {
    const resolved = resolveScreenFormDesign(
      [
        {
          ...defaultScreen,
          theme: null,
        },
      ],
      FORM_SECTIONS_ENUMS.defaultScreen,
    );

    expect(resolved.theme).toEqual(DEFAULT_FORM_DESIGN_THEME);
  });
});

describe("contrast helpers", () => {
  it("computes the known black/white ratio", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
  });

  it("derives a readable text colour", () => {
    expect(getReadableTextColor("#FFFFFF")).toBe("#000000");
    expect(getReadableTextColor("#000000")).toBe("#FFFFFF");
    expect(getReadableTextColor("#777777")).toBe("#000000");
  });
});

describe("brand mode", () => {
  const inputs = [
    "#FFFFFF",
    "#000000",
    "#FFFF00",
    "#777777",
    "#2563EB",
    "#16A34A",
    "#DC2626",
    "#F472B6",
    "#7C3AED",
    "#0EA5E9",
  ];

  it("is deterministic", () => {
    expect(generateBrandPalette("#2563EB")).toEqual(
      generateBrandPalette("#2563EB"),
    );
  });

  it("always generates readable font and button text", () => {
    for (const input of inputs) {
      const palette = generateBrandPalette(input);

      expect(
        contrastRatio(palette.fontColor, palette.backgroundColor),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(palette.buttonColor, palette.buttonTextColor),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(
          palette.accentColor,
          getReadableTextColor(palette.accentColor),
        ),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("theme presets", () => {
  it("includes Default plus six light presets", () => {
    expect(FORM_DESIGN_PRESETS.map((preset) => preset.id)).toEqual([
      "default",
      "slate",
      "ocean",
      "forest",
      "sunset",
      "rose",
      "sand",
    ]);
  });

  it("every preset passes the contrast checks", () => {
    for (const preset of FORM_DESIGN_PRESETS) {
      const buttonColor =
        preset.colors.buttonColor ?? DEFAULT_THEME_COLORS.buttonColor;
      const buttonTextColor =
        preset.colors.buttonTextColor ?? DEFAULT_THEME_COLORS.buttonTextColor;
      const accentColor =
        preset.colors.accentColor ?? DEFAULT_THEME_COLORS.accentColor;

      expect(
        contrastRatio(preset.colors.fontColor, preset.colors.backgroundColor),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(buttonColor, buttonTextColor),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(accentColor, getReadableTextColor(accentColor)),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("defaults match today's look", () => {
  it("keeps DEFAULT_FORM_DESIGN colours unchanged", () => {
    expect(DEFAULT_FORM_DESIGN).toEqual({
      backgroundColor: "#F9FAFB",
      fontColor: "#020817",
    });
  });

  it("theme defaults mean unset", () => {
    const theme: FormDesignTheme = formDesignThemeSchema.parse({});
    expect(theme.buttonColor).toBeNull();
    expect(theme.accentColor).toBeNull();
    expect(theme.cornerRadius).toBe("default");
  });
});
