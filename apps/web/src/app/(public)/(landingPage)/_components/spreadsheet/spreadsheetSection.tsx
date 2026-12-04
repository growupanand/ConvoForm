import { SpreadsheetStage } from "./spreadsheetStage";

const steps = [
  {
    number: "01",
    title: "Bring the sheet.",
    description: "Start with a Google Sheet, or upload an .xlsx file.",
  },
  {
    number: "02",
    title: "Choose the columns.",
    description:
      "Only the columns a person should answer become questions. Internal columns, like Counsellor, stay untouched.",
  },
  {
    number: "03",
    title: "Get the row back.",
    description:
      "A Google Sheet gets one new row underneath the existing ones. For an uploaded Excel file, download a filled copy.",
  },
] as const;

export function SpreadsheetSection() {
  return (
    <section
      id="spreadsheet"
      aria-labelledby="spreadsheet-heading"
      className="relative isolate min-w-0 overflow-x-clip px-4 py-[76px] min-[900px]:py-[112px]"
    >
      <div className="mx-auto min-w-0 max-w-[1160px]">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase leading-none tracking-[0.08em] text-marketing-blue-600">
            <span
              aria-hidden="true"
              className="size-1.5 rounded-full bg-marketing-blue-600"
            />
            Spreadsheet
          </span>
          <h2
            id="spreadsheet-heading"
            className="mx-auto mt-3 max-w-[760px] font-display text-[clamp(32px,4.2vw,50px)] font-bold leading-[1.06] tracking-[-0.03em] text-marketing-ink"
          >
            Start from the sheet you already{" "}
            <span className="text-marketing-blue-600">use</span>
          </h2>
          <p className="mx-auto mt-4 max-w-[620px] font-body text-[17px] leading-[1.6] text-marketing-muted">
            Choose a Google Sheet or upload an Excel file. Pick the columns you
            want to ask about. Each finished conversation adds one row under
            those columns.
          </p>
        </div>

        <SpreadsheetStage />

        <div className="mx-auto mt-12 grid max-w-[1080px] grid-cols-1 gap-7 min-[900px]:grid-cols-3">
          {steps.map((step) => (
            <div
              key={step.number}
              className="border-t-[1.25px] border-marketing-hair pt-[18px]"
            >
              <span className="font-mono text-[11px] font-medium leading-none tracking-[0.08em] text-marketing-blue-600">
                {step.number}
              </span>
              <h3 className="mt-3 font-display text-[20px] font-semibold leading-[1.2] tracking-[-0.01em] text-marketing-ink">
                {step.title}
              </h3>
              <p className="mt-2 font-body text-[15px] leading-[1.55] text-marketing-muted">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
