import { describe, expect, it } from "bun:test";
import type { Form, FormField } from "../src/schema";
import {
  FORM_SECTIONS_ENUMS,
  type FormDesignTheme,
} from "../src/schema/formDesigns";
import { hashFormVersionSnapshot } from "../src/schema/formVersions/hash";
import {
  buildFormDesignSnapshots,
  buildFormVersionSnapshot,
  formVersionSnapshotSchema,
} from "../src/schema/formVersions/snapshot";
import { DEFAULT_FORM_LABEL_SETTINGS } from "../src/schema/forms/labelSettings";

function createForm(overrides: Partial<Form> = {}): Form {
  return {
    id: "form_1",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    name: "Contact form",
    overview: "Tell us about yourself",
    welcomeScreenTitle: "Welcome",
    welcomeScreenMessage: "Fill this in",
    welcomeScreenCTALabel: "Start",
    isPublished: true,
    publishedAt: new Date("2026-01-01T00:00:00.000Z"),
    userId: "user_1",
    organizationId: "org_1",
    isAIGenerated: false,
    showOrganizationName: false,
    organizationName: null,
    showOrganizationLogo: false,
    organizationLogoUrl: null,
    showCustomEndScreenMessage: false,
    customEndScreenMessage: null,
    formFieldsOrders: ["field_1"],
    endScreenCTAUrl: null,
    endScreenCTALabel: null,
    googleFormId: null,
    hiddenFields: [],
    answerCheckProvider: "none",
    labelSettings: DEFAULT_FORM_LABEL_SETTINGS,
    ...overrides,
  } as Form;
}

function createFields(): FormField[] {
  return [
    {
      id: "field_1",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      fieldName: "Name",
      fieldDescription: "Your name",
      fieldConfiguration: { inputType: "text", inputConfiguration: {} },
      formId: "form_1",
    },
  ];
}

function createDesignRows() {
  return [
    {
      screenType: FORM_SECTIONS_ENUMS.questionsScreen,
      backgroundColor: "#FAFAFA",
      fontColor: "#111111",
      useDefaultDesign: false,
      theme: {
        buttonColor: "#2563EB",
        buttonTextColor: "#FFFFFF",
        accentColor: "#2563EB",
        cornerRadius: "pill" as const,
        presetId: null,
        brandColor: null,
      },
      createdAt: new Date("2026-01-03T00:00:00.000Z"),
    },
    {
      screenType: FORM_SECTIONS_ENUMS.defaultScreen,
      backgroundColor: "#F9FAFB",
      fontColor: "#020817",
      useDefaultDesign: true,
      theme: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    },
    {
      screenType: FORM_SECTIONS_ENUMS.landingScreen,
      backgroundColor: "#F9FAFB",
      fontColor: "#020817",
      useDefaultDesign: true,
      theme: null,
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
    },
    {
      screenType: FORM_SECTIONS_ENUMS.endingScreen,
      backgroundColor: "#F9FAFB",
      fontColor: "#020817",
      useDefaultDesign: true,
      theme: null,
      createdAt: new Date("2026-01-04T00:00:00.000Z"),
    },
  ];
}

describe("form design snapshots", () => {
  it("includes designs sorted by screenType", () => {
    const snapshot = buildFormVersionSnapshot(
      createForm(),
      createFields(),
      createDesignRows(),
    );

    expect(snapshot.formDesigns?.map((design) => design.screenType)).toEqual([
      "default-screen",
      "ending-screen",
      "landing-screen",
      "questions-screen",
    ]);
    expect(snapshot.formDesigns?.[3]?.theme?.buttonColor).toBe("#2563EB");
  });

  it("keeps the oldest row when duplicate screen types exist", () => {
    const snapshots = buildFormDesignSnapshots([
      {
        screenType: FORM_SECTIONS_ENUMS.defaultScreen,
        backgroundColor: "#FFFFFF",
        fontColor: "#000000",
        useDefaultDesign: true,
        theme: null,
        createdAt: new Date("2026-02-01T00:00:00.000Z"),
      },
      {
        screenType: FORM_SECTIONS_ENUMS.defaultScreen,
        backgroundColor: "#EEEEEE",
        fontColor: "#111111",
        useDefaultDesign: true,
        theme: null,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      },
    ]);

    expect(snapshots).toHaveLength(1);
    expect(snapshots[0]?.backgroundColor).toBe("#EEEEEE");
  });

  it("hashes null theme the same as an all-default theme", () => {
    const withNull = buildFormVersionSnapshot(createForm(), createFields(), [
      {
        screenType: FORM_SECTIONS_ENUMS.defaultScreen,
        backgroundColor: "#F9FAFB",
        fontColor: "#020817",
        useDefaultDesign: true,
        theme: null,
      },
    ]);
    const withDefaults = buildFormVersionSnapshot(
      createForm(),
      createFields(),
      [
        {
          screenType: FORM_SECTIONS_ENUMS.defaultScreen,
          backgroundColor: "#F9FAFB",
          fontColor: "#020817",
          useDefaultDesign: true,
          theme: {
            buttonColor: null,
            buttonTextColor: null,
            accentColor: null,
            cornerRadius: "default",
            presetId: null,
            brandColor: null,
          },
        },
      ],
    );

    expect(hashFormVersionSnapshot(withDefaults)).toBe(
      hashFormVersionSnapshot(withNull),
    );
  });

  it("changes the hash for a design edit and reverts cleanly", () => {
    const designs = createDesignRows();
    const baseline = hashFormVersionSnapshot(
      buildFormVersionSnapshot(createForm(), createFields(), designs),
    );

    const editedDesigns = designs.map((design) =>
      design.screenType === FORM_SECTIONS_ENUMS.defaultScreen
        ? {
            ...design,
            theme: { ...(design.theme as FormDesignTheme | null) },
          }
        : design,
    );
    const editedSnapshot = buildFormVersionSnapshot(
      createForm(),
      createFields(),
      editedDesigns,
    );
    expect(hashFormVersionSnapshot(editedSnapshot)).toBe(baseline);

    const themedDesigns = designs.map((design) =>
      design.screenType === FORM_SECTIONS_ENUMS.defaultScreen
        ? {
            ...design,
            theme: {
              buttonColor: "#123456",
              buttonTextColor: null,
              accentColor: null,
              cornerRadius: "default" as const,
              presetId: null,
              brandColor: null,
            },
          }
        : design,
    );
    const themedHash = hashFormVersionSnapshot(
      buildFormVersionSnapshot(createForm(), createFields(), themedDesigns),
    );
    expect(themedHash).not.toBe(baseline);

    const revertedHash = hashFormVersionSnapshot(
      buildFormVersionSnapshot(createForm(), createFields(), designs),
    );
    expect(revertedHash).toBe(baseline);
  });

  it("ignores preset bookkeeping when hashing", () => {
    const baseTheme: FormDesignTheme = {
      buttonColor: "#2563EB",
      buttonTextColor: "#FFFFFF",
      accentColor: "#2563EB",
      cornerRadius: "pill",
      presetId: null,
      brandColor: null,
    };
    const makeSnapshot = (theme: FormDesignTheme | null) =>
      buildFormVersionSnapshot(createForm(), createFields(), [
        {
          screenType: FORM_SECTIONS_ENUMS.defaultScreen,
          backgroundColor: "#F9FAFB",
          fontColor: "#020817",
          useDefaultDesign: true,
          theme,
        },
      ]);

    expect(
      hashFormVersionSnapshot(
        makeSnapshot({
          ...baseTheme,
          presetId: "ocean",
          brandColor: "#16A34A",
        }),
      ),
    ).toBe(hashFormVersionSnapshot(makeSnapshot(baseTheme)));
    expect(
      hashFormVersionSnapshot(
        makeSnapshot({ ...baseTheme, cornerRadius: "square" }),
      ),
    ).not.toBe(hashFormVersionSnapshot(makeSnapshot(baseTheme)));
  });

  it("parses legacy snapshots without formDesigns", () => {
    const legacy = buildFormVersionSnapshot(createForm(), createFields());
    expect("formDesigns" in legacy).toBe(false);

    const parsed = formVersionSnapshotSchema.parse(legacy);
    expect(parsed.formDesigns).toBeUndefined();
  });
});
