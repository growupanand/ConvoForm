import { describe, expect, it } from "bun:test";

import {
  type GoogleForm,
  convertGoogleFormToNewForm,
  googleFormSchema,
  importGoogleFormSchema,
} from "../src/schema/google";

const NO_VALID_INPUT_FIELD_MESSAGE =
  "The Google Form must contain at least one valid input field";

const textItem = {
  itemId: "text-1",
  title: "What is your name?",
  questionItem: {
    question: { questionId: "q1", required: true, textQuestion: {} },
  },
};

const pageBreakItem = {
  itemId: "break-1",
  title: "Section 2",
  pageBreakItem: {},
};

const imageItem = {
  itemId: "image-1",
  title: "Our office",
  imageItem: { image: { contentUri: "https://example.com/office.png" } },
};

const videoItem = {
  itemId: "video-1",
  title: "Intro",
  videoItem: { video: { youtubeUri: "https://youtube.com/watch?v=abc" } },
};

const textBlockItem = {
  itemId: "block-1",
  title: "Please read",
  textItem: {},
};

const gridItem = {
  itemId: "grid-1",
  title: "Rate each day",
  questionGroupItem: {
    questions: [{ questionId: "row1", rowQuestion: { title: "Monday" } }],
    grid: {
      columns: { type: "RADIO", options: [{ value: "Good" }] },
    },
  },
};

const nonQuestionItems = [
  ["section break", pageBreakItem],
  ["image", imageItem],
  ["video", videoItem],
  ["text block", textBlockItem],
  ["grid", gridItem],
] as const;

function googleForm(items?: unknown[]) {
  return { formId: "form-1", info: { title: "Survey" }, items };
}

/** Same two parses as the `getGoogleForm` API route, then the conversion. */
function importForm(form: unknown) {
  const validForm = importGoogleFormSchema.parse(form);
  return convertGoogleFormToNewForm(googleFormSchema.parse(validForm));
}

function fieldNames(form: unknown) {
  return importForm(form).formFields.map((field) => field.fieldName);
}

describe("Google Form import", () => {
  it.each(nonQuestionItems)(
    "skips a %s next to a text question",
    (_name, item) => {
      expect(fieldNames(googleForm([item, textItem]))).toEqual([
        "What is your name?",
      ]);
    },
  );

  it("keeps every question, in order, around skipped items", () => {
    const secondTextItem = {
      ...textItem,
      title: "What is your role?",
      questionItem: { question: { questionId: "q2", textQuestion: {} } },
    };

    expect(
      fieldNames(
        googleForm([
          imageItem,
          textItem,
          pageBreakItem,
          gridItem,
          secondTextItem,
        ]),
      ),
    ).toEqual(["What is your name?", "What is your role?"]);
  });

  it.each([
    ["only non-question items", [pageBreakItem, imageItem, gridItem]],
    ["an empty item list", []],
    ["no item list", undefined],
  ])("rejects a form with %s", (_name, items) => {
    const result = importGoogleFormSchema.safeParse(googleForm(items));

    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      NO_VALID_INPUT_FIELD_MESSAGE,
    ]);
  });

  it("still rejects a malformed question", () => {
    const malformedItem = {
      title: "Broken",
      questionItem: { question: { textQuestion: {} } },
    };

    expect(
      importGoogleFormSchema.safeParse(googleForm([textItem, malformedItem]))
        .success,
    ).toBe(false);
  });

  it("does not throw when the converter gets unfiltered items", () => {
    const form = googleForm([pageBreakItem, textItem, gridItem]) as GoogleForm;

    expect(
      convertGoogleFormToNewForm(form).formFields.map(
        (field) => field.fieldName,
      ),
    ).toEqual(["What is your name?"]);
  });
});
