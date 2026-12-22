import { describe, expect, it } from "bun:test";
import type { Form, FormField } from "../src/schema";
import {
  FORM_SECTIONS_ENUMS,
  type FormDesignTheme,
} from "../src/schema/formDesigns";
import { hashFormVersionSnapshot } from "../src/schema/formVersions/hash";
import {
  type FormVersionSnapshot,
  buildFormDesignSnapshots,
  buildFormVersionSnapshot,
  formVersionSnapshotSchema,
  normalizeFormDesignSnapshots,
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

const blueTheme: FormDesignTheme = {
  buttonColor: "#2563EB",
  buttonTextColor: "#FFFFFF",
  accentColor: "#2563EB",
  cornerRadius: "pill",
  fontSize: "medium",
  presetId: null,
  brandColor: null,
};

const redTheme: FormDesignTheme = {
  buttonColor: "#DC2626",
  buttonTextColor: "#FFFFFF",
  accentColor: "#DC2626",
  cornerRadius: "rounded",
  fontSize: "medium",
  presetId: null,
  brandColor: null,
};

function createDesignRows() {
  return [
    {
      screenType: FORM_SECTIONS_ENUMS.questionsScreen,
      backgroundColor: "#FAFAFA",
      fontColor: "#111111",
      theme: blueTheme,
      createdAt: new Date("2026-01-03T00:00:00.000Z"),
    },
    {
      screenType: FORM_SECTIONS_ENUMS.landingScreen,
      backgroundColor: "#F9FAFB",
      fontColor: "#020817",
      theme: null,
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
    },
    {
      screenType: FORM_SECTIONS_ENUMS.endingScreen,
      backgroundColor: "#F9FAFB",
      fontColor: "#020817",
      theme: null,
      createdAt: new Date("2026-01-04T00:00:00.000Z"),
    },
  ];
}

describe("form design snapshots", () => {
  it("includes independent designs sorted by screenType", () => {
    const snapshot = buildFormVersionSnapshot(
      createForm(),
      createFields(),
      createDesignRows(),
    );

    expect(snapshot.formDesigns?.map((design) => design.screenType)).toEqual([
      "ending-screen",
      "landing-screen",
      "questions-screen",
    ]);
    expect(snapshot.formDesigns?.[2]?.theme?.buttonColor).toBe("#2563EB");
    expect("useDefaultDesign" in (snapshot.formDesigns?.[0] ?? {})).toBe(false);
  });

  it("keeps the oldest row when duplicate screen types exist", () => {
    const snapshots = buildFormDesignSnapshots([
      {
        screenType: FORM_SECTIONS_ENUMS.questionsScreen,
        backgroundColor: "#FFFFFF",
        fontColor: "#000000",
        theme: null,
        createdAt: new Date("2026-02-01T00:00:00.000Z"),
      },
      {
        screenType: FORM_SECTIONS_ENUMS.questionsScreen,
        backgroundColor: "#EEEEEE",
        fontColor: "#111111",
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
        screenType: FORM_SECTIONS_ENUMS.landingScreen,
        backgroundColor: "#F9FAFB",
        fontColor: "#020817",
        theme: null,
      },
    ]);
    const withDefaults = buildFormVersionSnapshot(
      createForm(),
      createFields(),
      [
        {
          screenType: FORM_SECTIONS_ENUMS.landingScreen,
          backgroundColor: "#F9FAFB",
          fontColor: "#020817",
          theme: {
            buttonColor: null,
            buttonTextColor: null,
            accentColor: null,
            cornerRadius: "default",
            fontSize: "medium",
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
      design.screenType === FORM_SECTIONS_ENUMS.questionsScreen
        ? { ...design, theme: { ...blueTheme, buttonColor: "#123456" } }
        : design,
    );
    const editedHash = hashFormVersionSnapshot(
      buildFormVersionSnapshot(createForm(), createFields(), editedDesigns),
    );
    expect(editedHash).not.toBe(baseline);

    const revertedHash = hashFormVersionSnapshot(
      buildFormVersionSnapshot(createForm(), createFields(), designs),
    );
    expect(revertedHash).toBe(baseline);
  });

  it("ignores preset bookkeeping when hashing", () => {
    const makeSnapshot = (theme: FormDesignTheme | null) =>
      buildFormVersionSnapshot(createForm(), createFields(), [
        {
          screenType: FORM_SECTIONS_ENUMS.endingScreen,
          backgroundColor: "#F9FAFB",
          fontColor: "#020817",
          theme,
        },
      ]);

    expect(
      hashFormVersionSnapshot(
        makeSnapshot({
          ...blueTheme,
          presetId: "ocean",
          brandColor: "#16A34A",
        }),
      ),
    ).toBe(hashFormVersionSnapshot(makeSnapshot(blueTheme)));
    expect(
      hashFormVersionSnapshot(
        makeSnapshot({ ...blueTheme, cornerRadius: "square" }),
      ),
    ).not.toBe(hashFormVersionSnapshot(makeSnapshot(blueTheme)));
    expect(
      hashFormVersionSnapshot(
        makeSnapshot({ ...blueTheme, fontSize: "large" }),
      ),
    ).not.toBe(hashFormVersionSnapshot(makeSnapshot(blueTheme)));
  });

  it("parses legacy snapshots without formDesigns", () => {
    const legacy = buildFormVersionSnapshot(createForm(), createFields());
    expect("formDesigns" in legacy).toBe(false);

    const parsed = formVersionSnapshotSchema.parse(legacy);
    expect(parsed.formDesigns).toBeUndefined();
  });

  it("normalizes legacy inherited snapshots into independent screens", () => {
    const parsed = formVersionSnapshotSchema.parse({
      ...buildFormVersionSnapshot(createForm(), createFields()),
      formDesigns: [
        {
          screenType: "default-screen",
          backgroundColor: "#FFFFFF",
          fontColor: "#111111",
          useDefaultDesign: false,
          theme: blueTheme,
        },
        {
          screenType: "landing-screen",
          backgroundColor: "#F9FAFB",
          fontColor: "#020817",
          useDefaultDesign: true,
          theme: null,
        },
        {
          screenType: "questions-screen",
          backgroundColor: "#FAFAFA",
          fontColor: "#222222",
          useDefaultDesign: false,
          theme: redTheme,
        },
        {
          screenType: "ending-screen",
          backgroundColor: "#F9FAFB",
          fontColor: "#020817",
          useDefaultDesign: true,
          theme: null,
        },
      ],
    });

    expect(normalizeFormDesignSnapshots(parsed.formDesigns ?? [])).toEqual([
      {
        screenType: "ending-screen",
        backgroundColor: "#FFFFFF",
        fontColor: "#111111",
        theme: blueTheme,
      },
      {
        screenType: "landing-screen",
        backgroundColor: "#FFFFFF",
        fontColor: "#111111",
        theme: blueTheme,
      },
      {
        screenType: "questions-screen",
        backgroundColor: "#FAFAFA",
        fontColor: "#222222",
        theme: redTheme,
      },
    ]);
  });

  it("hashes a legacy inherited snapshot the same as its independent materialization", () => {
    const base = buildFormVersionSnapshot(createForm(), createFields());
    const legacySnapshot = {
      ...base,
      formDesigns: [
        {
          screenType: "default-screen",
          backgroundColor: "#FFFFFF",
          fontColor: "#111111",
          useDefaultDesign: false,
          theme: blueTheme,
        },
        {
          screenType: "landing-screen",
          backgroundColor: "#F9FAFB",
          fontColor: "#020817",
          useDefaultDesign: true,
          theme: null,
        },
        {
          screenType: "questions-screen",
          backgroundColor: "#FAFAFA",
          fontColor: "#222222",
          useDefaultDesign: false,
          theme: redTheme,
        },
        {
          screenType: "ending-screen",
          backgroundColor: "#F9FAFB",
          fontColor: "#020817",
          useDefaultDesign: true,
          theme: null,
        },
      ],
    } as FormVersionSnapshot;

    const independentSnapshot = buildFormVersionSnapshot(
      createForm(),
      createFields(),
      [
        {
          screenType: FORM_SECTIONS_ENUMS.landingScreen,
          backgroundColor: "#FFFFFF",
          fontColor: "#111111",
          theme: blueTheme,
        },
        {
          screenType: FORM_SECTIONS_ENUMS.questionsScreen,
          backgroundColor: "#FAFAFA",
          fontColor: "#222222",
          theme: redTheme,
        },
        {
          screenType: FORM_SECTIONS_ENUMS.endingScreen,
          backgroundColor: "#FFFFFF",
          fontColor: "#111111",
          theme: blueTheme,
        },
      ],
    );

    expect(hashFormVersionSnapshot(legacySnapshot)).toBe(
      hashFormVersionSnapshot(independentSnapshot),
    );
  });
});
