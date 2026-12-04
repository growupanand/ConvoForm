// The Spreadsheet example data, shared by the live scene and its still frames.

export const SPREADSHEET_COLUMNS = [
  "Name",
  "Country",
  "Budget",
  "Counsellor",
] as const;

/** Rows already in the sheet: row 1 is the header, so these are rows 2 and 3. */
export const SPREADSHEET_ROWS = [
  ["Rahul M.", "UK", "₹15 lakh / year", "Anita"],
  ["Ananya K.", "Australia", "₹25 lakh / year", "Rohit"],
] as const;

/** Priya's finished conversation lands as row 4; the skipped column stays empty. */
export const SPREADSHEET_NEW_ROW = [
  "Priya S.",
  "Canada",
  "₹20 lakh / year",
  "—",
] as const;

export type SpreadsheetMessage = {
  from: "me" | "them";
  text: string;
  followUp?: boolean;
};

export const SPREADSHEET_CHAT: readonly SpreadsheetMessage[] = [
  { from: "them", text: "Which country are you considering?" },
  { from: "me", text: "Canada" },
  { from: "them", text: "What's your budget for studying abroad?" },
  { from: "me", text: "20" },
  {
    from: "them",
    text: "₹20 lakh per year, or in total?",
    followUp: true,
  },
  { from: "me", text: "Per year" },
  { from: "them", text: "Lastly, your name?" },
  { from: "me", text: "Priya S." },
];
