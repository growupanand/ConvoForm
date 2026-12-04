import type { Layout } from "@/components/common/stageshow";

import {
  SPREADSHEET_INITIAL,
  SPREADSHEET_POSTER,
  SpreadsheetSceneBody,
  type SpreadsheetState,
} from "./spreadsheetSceneBody";
import "./spreadsheetFrames.css";

// The Spreadsheet still frames. They render the same scene body as the live
// Stage, from a fixed state, and scale it with a container-relative design
// pixel. The first paint, the reduced-motion poster and the replay line up.

function Frame({
  state,
  layout,
}: {
  state: SpreadsheetState;
  layout: Layout;
}) {
  return (
    <div className={`sh-variant sh-variant--${layout}`}>
      <SpreadsheetSceneBody state={state} layout={layout} />
    </div>
  );
}

/** The first frame: the sheet before any column is picked, chat still empty. */
export function SpreadsheetStartFrame() {
  return (
    <div className="sh-frame sh">
      <Frame state={SPREADSHEET_INITIAL} layout="compact" />
      <Frame state={SPREADSHEET_INITIAL} layout="wide" />
    </div>
  );
}

/** The final frame: columns marked, chat complete, Priya's row in the sheet. */
export function SpreadsheetFinalFrame() {
  return (
    <div className="sh-frame sh">
      <Frame state={SPREADSHEET_POSTER} layout="compact" />
      <Frame state={SPREADSHEET_POSTER} layout="wide" />
    </div>
  );
}
