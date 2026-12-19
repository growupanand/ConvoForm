export const INPUT_TYPES = [
  "text",
  "number",
  "multipleChoice",
  "datePicker",
  "rating",
  "fileUpload",
  "repeatableGroup",
  "video",
  "photo",
] as const;

type InputTypeMap = Record<
  (typeof INPUT_TYPES)[number],
  {
    name: string;
    description: string;
    /**
     * When true, the exact value provided by the user is saved in the database without validation.
     * When false, the value goes through validation (E.g using AI to validate) and processing before being stored.
     */
    saveExactValue: boolean;
  }
>;

export const INPUT_TYPES_MAP: InputTypeMap = {
  text: {
    name: "Text",
    description: "Respondent can type an answer",
    saveExactValue: false,
  },
  number: {
    name: "Number",
    description: "Respondent enters a number",
    saveExactValue: true,
  },
  multipleChoice: {
    name: "Multiple Choice",
    description: "Respondent can select an answer from a list of choices",
    saveExactValue: true,
  },
  datePicker: {
    name: "Date Picker",
    description: "Respondent can pick a date",
    saveExactValue: true,
  },
  rating: {
    name: "Rating",
    description: "Respondent can rate on a scale using stars",
    saveExactValue: true,
  },
  fileUpload: {
    name: "File Upload",
    description: "Respondent can upload files (images, PDFs)",
    saveExactValue: true,
  },
  repeatableGroup: {
    name: "Repeatable group",
    description: "Respondent can add several entries of the same set of fields",
    saveExactValue: true,
  },
  video: {
    name: "Video",
    description: "Respondent records a short video answer",
    saveExactValue: true,
  },
  photo: {
    name: "Photo",
    description: "Respondent takes or uploads a photo",
    saveExactValue: true,
  },
};
