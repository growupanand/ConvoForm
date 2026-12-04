import { Bubble, type Layout, Thread } from "@/components/common/stageshow";

import {
  SPREADSHEET_CHAT,
  SPREADSHEET_COLUMNS,
  SPREADSHEET_NEW_ROW,
  SPREADSHEET_ROWS,
} from "./spreadsheetStory";
import "./spreadsheetScene.css";

// The Spreadsheet scene, rendered from any state. The live Stage drives it
// with a script; the still frames render the same body from a fixed state, so
// the first paint, the poster and the replay can never drift apart.

export type SpreadsheetState = {
  /** How many columns have been picked: 0 to 3 (Counsellor is skipped). */
  picked: number;
  /** The Asks arrow has drawn toward the conversation. */
  asks: boolean;
  /** Priya's row 4 is in the sheet. */
  row: boolean;
  /** The New row arrow has drawn back to the sheet. */
  back: boolean;
  msgs: number;
  typing: boolean;
};

export const SPREADSHEET_INITIAL: SpreadsheetState = {
  picked: 0,
  asks: false,
  row: false,
  back: false,
  msgs: 0,
  typing: false,
};

export const SPREADSHEET_POSTER: SpreadsheetState = {
  picked: 3,
  asks: true,
  row: true,
  back: true,
  msgs: SPREADSHEET_CHAT.length,
  typing: false,
};

const LETTERS = ["A", "B", "C", "D"] as const;
const ASK_COUNT = 3;
const BUDGET = 2;

function GridIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
      <path
        d="M1.5 1.5h9v9h-9zM1.5 4.5h9M1.5 7.5h9M4.5 1.5v9M7.5 1.5v9"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
      />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
      <path
        d="M2.5 1.5h4l3 3v6h-7zM6.5 1.5v3h3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Sheet({ s }: { s: SpreadsheetState }) {
  return (
    <div className="sh-sheet">
      <div className="sh-sources">
        <span className="sh-source">
          <GridIcon />
          Google Sheet
        </span>
        <span className="sh-source">
          <FileIcon />
          Excel .xlsx
        </span>
      </div>

      <div className="sh-formula">
        <span className="sh-namebox">A1</span>
        <span className="sh-fx">fx</span>
        <span className="sh-formula__text">Name</span>
      </div>

      <div className="sh-grid">
        <div className="sh-row sh-row--letters">
          <span className="sh-cell sh-corner" />
          {LETTERS.map((letter) => (
            <span key={letter} className="sh-cell sh-letter">
              {letter}
            </span>
          ))}
        </div>

        <div className="sh-row sh-row--head">
          <span className="sh-cell sh-rownum">1</span>
          {SPREADSHEET_COLUMNS.map((column, i) => (
            <span key={column} className="sh-cell sh-headcell">
              <span className="sh-headname">{column}</span>
              {i < ASK_COUNT ? (
                <span
                  className="sh-mark sh-mark--ask"
                  data-on={s.picked > i || undefined}
                >
                  Ask
                </span>
              ) : (
                <span
                  className="sh-mark sh-mark--skip"
                  data-on={s.picked >= ASK_COUNT || undefined}
                >
                  Skip
                </span>
              )}
            </span>
          ))}
          <span
            aria-hidden="true"
            className="sh-underline"
            data-on={s.picked >= ASK_COUNT || undefined}
          />
        </div>

        {SPREADSHEET_ROWS.map((row, r) => (
          <div key={row[0]} className="sh-row sh-row--data">
            <span className="sh-cell sh-rownum">{r + 2}</span>
            {row.map((value, c) => (
              <span
                key={SPREADSHEET_COLUMNS[c]}
                className="sh-cell sh-val"
                data-skip={c === ASK_COUNT || undefined}
                data-budget={c === BUDGET || undefined}
              >
                {value}
              </span>
            ))}
          </div>
        ))}

        <div className="sh-newrow" data-on={s.row || undefined}>
          <div className="sh-row sh-row--data sh-row--new">
            <span className="sh-cell sh-rownum">4</span>
            {SPREADSHEET_NEW_ROW.map((value, c) => (
              <span
                key={SPREADSHEET_COLUMNS[c]}
                className="sh-cell sh-val"
                data-skip={c === ASK_COUNT || undefined}
                data-budget={c === BUDGET || undefined}
                data-empty={value === "—" || undefined}
              >
                {value}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="sh-tabs">
        <span className="sh-tab">Sheet1</span>
      </div>
    </div>
  );
}

function ArrowIcon({ back, compact }: { back: boolean; compact: boolean }) {
  // The path starts at the tail and finishes at the arrowhead, so the line
  // draws in the direction the data moves.
  const d = compact
    ? back
      ? "M24 52V6M13 17 24 6l11 11"
      : "M24 6v46M13 41l11 11 11-11"
    : back
      ? "M108 30H4M16 19 4 30l12 11"
      : "M4 30h104M96 19l12 11-12 11";

  return (
    <svg
      className="sh-arrow"
      width={compact ? 48 : 112}
      height={compact ? 58 : 60}
      viewBox={compact ? "0 0 48 58" : "0 0 112 60"}
      fill="none"
      aria-hidden
    >
      <path
        className="sh-arrow__path"
        d={d}
        pathLength={1}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Connector({
  s,
  layout,
}: {
  s: SpreadsheetState;
  layout: Layout;
}) {
  if (layout === "compact") {
    return (
      <div className="sh-connector sh-connector--compact">
        <div className="sh-conn" data-on={s.asks || undefined}>
          <span className="sh-conn__label">Asks</span>
          <ArrowIcon back={false} compact />
        </div>
        <div className="sh-conn" data-on={s.back || undefined}>
          <ArrowIcon back compact />
          <span className="sh-conn__label">New row</span>
        </div>
      </div>
    );
  }

  return (
    <div className="sh-connector sh-connector--wide">
      <div className="sh-conn" data-on={s.asks || undefined}>
        <span className="sh-conn__label">Asks</span>
        <ArrowIcon back={false} compact={false} />
      </div>
      <div className="sh-conn" data-on={s.back || undefined}>
        <ArrowIcon back compact={false} />
        <span className="sh-conn__label">New row</span>
      </div>
    </div>
  );
}

function Conversation({ s }: { s: SpreadsheetState }) {
  const shown = s.msgs + (s.typing && s.msgs < SPREADSHEET_CHAT.length ? 1 : 0);

  return (
    <div className="sh-convo">
      <div className="sh-convo__head">
        <span className="sh-convo__title">Study abroad enquiry</span>
        <span className="sh-convo__sub">Admissions assistant</span>
      </div>
      <div className="sh-convo__body">
        <Thread app="chat" className="sh-thread">
          {SPREADSHEET_CHAT.slice(0, shown).map((message, i) => (
            <Bubble
              key={message.text}
              from={message.from}
              typing={i === s.msgs}
              className={message.followUp ? "sh-followup" : undefined}
            >
              {message.followUp ? (
                <>
                  <span className="sh-followup__tag">Follow-up</span>
                  {message.text}
                </>
              ) : (
                message.text
              )}
            </Bubble>
          ))}
        </Thread>
      </div>
      <div className="sh-composer">
        <span className="sh-composer__ph">Type your answer…</span>
      </div>
    </div>
  );
}

export function SpreadsheetSceneBody({
  state,
  layout,
}: {
  state: SpreadsheetState;
  layout: Layout;
}) {
  return (
    <div className="sh-scene" data-layout={layout}>
      <div className="sh-gridbg" aria-hidden />
      <Sheet s={state} />
      <Connector s={state} layout={layout} />
      <Conversation s={state} />
    </div>
  );
}
