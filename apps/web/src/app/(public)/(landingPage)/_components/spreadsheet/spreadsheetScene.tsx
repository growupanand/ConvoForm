"use client";

import type { RefObject } from "react";

import {
  type Act,
  Stage,
  type StageHandle,
  type StageStatus,
} from "@/components/common/stageshow";

import {
  SPREADSHEET_INITIAL,
  SPREADSHEET_POSTER,
  SpreadsheetSceneBody,
  type SpreadsheetState,
} from "./spreadsheetSceneBody";
import { SPREADSHEET_CHAT } from "./spreadsheetStory";

// ConvoForm "Start from the sheet you already use", built the Stageshow way.
// The sheet already holds two rows. Name, Country and Budget are picked as
// questions, Counsellor is skipped, and the Asks arrow draws to the chat.
// Priya's conversation runs through one budget follow-up. Her finished answers
// land as row 4, highlighted, and the New row arrow draws back to the sheet.
// The script ends on SPREADSHEET_POSTER and plays once; the Stage's replay
// control starts it again from SPREADSHEET_INITIAL.

async function ask(a: Act<SpreadsheetState>, i: number, dots: number) {
  a.put({ typing: true, msgs: i });
  await a.wait(dots);
  a.put({ typing: false, msgs: i + 1 });
}

async function script(a: Act<SpreadsheetState>) {
  a.mark("sheet");
  await a.wait(800);

  // Pick the three columns a person should answer; Counsellor is skipped.
  a.put({ picked: 1 });
  await a.wait(360);
  a.put({ picked: 2 });
  await a.wait(360);
  a.put({ picked: 3 });
  await a.wait(520);

  // The Asks arrow draws toward the conversation.
  a.mark("asks");
  a.put({ asks: true });
  await a.wait(800);

  a.mark("chat");
  await ask(a, 0, 430);
  await a.wait(300);
  a.put({ msgs: 2 });
  await a.wait(320);

  await ask(a, 2, 430);
  await a.wait(300);
  a.put({ msgs: 4 });
  await a.wait(300);

  a.mark("followup");
  await ask(a, 4, 480);
  await a.wait(420);
  a.put({ msgs: 6 });
  await a.wait(300);

  await ask(a, 6, 340);
  await a.wait(300);
  a.put({ msgs: SPREADSHEET_CHAT.length });
  await a.wait(500);

  // Priya's answers become row 4; the New row arrow draws back.
  a.mark("row");
  a.put({ row: true });
  await a.wait(620);

  a.mark("back");
  a.put({ back: true });
  await a.wait(900);

  a.mark("payoff");
  await a.wait(400);
}

export function SpreadsheetScene({
  onReady,
  onStatusChange,
  handleRef,
}: {
  onReady?: () => void;
  onStatusChange?: (status: StageStatus) => void;
  handleRef?: RefObject<StageHandle | null>;
}) {
  return (
    <Stage
      width={1040}
      height={500}
      compact={{ below: 700, width: 360, height: 900 }}
      initial={SPREADSHEET_INITIAL}
      poster={SPREADSHEET_POSTER}
      script={script}
      play="once"
      className="sh"
      onReady={onReady}
      onStatusChange={onStatusChange}
      handleRef={handleRef}
    >
      {(s, _rect, layout) => <SpreadsheetSceneBody state={s} layout={layout} />}
    </Stage>
  );
}
