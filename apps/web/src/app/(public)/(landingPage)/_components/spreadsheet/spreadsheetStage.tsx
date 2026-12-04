"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import type { StageHandle, StageStatus } from "@/components/common/stageshow";

import { StageControl } from "../stageControl";
import "../stageLayers.css";
import {
  SpreadsheetFinalFrame,
  SpreadsheetStartFrame,
} from "./spreadsheetFrames";

const SpreadsheetScene = dynamic(
  () => import("./spreadsheetScene").then((module) => module.SpreadsheetScene),
  { ssr: false },
);

const STAGE_LABEL =
  "Illustrative example: a spreadsheet with Name, Country, Budget and Counsellor columns already holds two rows. Name, Country and Budget are marked Ask and Counsellor Skip, the Asks arrow points to a conversation, and Priya's answers about Canada, her budget with one follow-up, and her name land as a highlighted fourth row, leaving Counsellor blank.";

export function SpreadsheetStage() {
  // The head script sets `data-js` before paint, so the start frame is already
  // showing. This only decides whether to load the live Stage: never for
  // reduced motion or `?static=1`, which keep the CSS final frame.
  const [animate, setAnimate] = useState(false);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<StageStatus>("paused");
  const handleRef = useRef<StageHandle | null>(null);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      const isStatic =
        new URLSearchParams(window.location.search).get("static") === "1";
      const shouldAnimate = !motionQuery.matches && !isStatic;
      setAnimate(shouldAnimate);
      if (!shouldAnimate) setReady(false);
    };

    update();
    motionQuery.addEventListener("change", update);
    return () => motionQuery.removeEventListener("change", update);
  }, []);

  return (
    <div className="stage-container">
      <div className="-mx-4 mt-10 min-[900px]:mx-0">
        <div
          role="img"
          aria-label={STAGE_LABEL}
          data-ready={ready || undefined}
          className="stage-shell stage-shell--sheet mx-auto bg-marketing-paper"
        >
          <div aria-hidden="true" className="stage-layer stage-layer--final">
            <SpreadsheetFinalFrame />
          </div>
          <div aria-hidden="true" className="stage-layer stage-layer--start">
            <SpreadsheetStartFrame />
          </div>
          {animate ? (
            <div aria-hidden="true" className="stage-layer stage-layer--live">
              <SpreadsheetScene
                onReady={() => setReady(true)}
                onStatusChange={setStatus}
                handleRef={handleRef}
              />
            </div>
          ) : null}
        </div>
        {/* The control's slot is reserved even before it mounts, so the
            caption never shifts and the stage keeps CLS at 0. */}
        <div className="mx-auto mt-3 grid min-h-11 max-w-[360px] grid-cols-[2rem_auto_2rem] items-center justify-center gap-2">
          <span aria-hidden="true" />
          <p className="font-mono text-xs leading-[1.4] tracking-[0.04em] text-marketing-label">
            Illustrative example
          </p>
          <div className="flex justify-end">
            {animate && ready ? (
              <StageControl
                status={status}
                onPause={() => handleRef.current?.pause()}
                onPlay={() => handleRef.current?.play()}
                onReplay={() => handleRef.current?.replay()}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
