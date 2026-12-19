import { describe, expect, it } from "bun:test";

import { spring } from "../lib/springs";
import {
  resolveHighlightSource,
  resolveHighlightTransition,
  toTarget,
} from "./fluid-hover-highlight";

const rect = { top: 10, left: 20, width: 120, height: 48 };
const nextRect = { top: 60, left: 20, width: 120, height: 48 };

describe("toTarget", () => {
  it("maps a measured rect to transform and size targets", () => {
    expect(toTarget(rect)).toEqual({
      x: 20,
      y: 10,
      width: 120,
      height: 48,
    });
  });
});

describe("resolveHighlightTransition", () => {
  it("snaps position but keeps the fade when travel is disabled", () => {
    expect(resolveHighlightTransition(false, false)).toEqual({
      duration: 0,
      opacity: { duration: 0.08 },
    });
  });

  it("snaps position and keeps the fade under reduced motion", () => {
    expect(resolveHighlightTransition(spring.fast, true)).toEqual({
      duration: 0,
      opacity: { duration: 0.08 },
    });
  });

  it("keeps the spring tier and adds the fade", () => {
    const transition = resolveHighlightTransition(spring.fast, false);

    expect(transition).toMatchObject({
      type: "spring",
      duration: 0.08,
      bounce: 0,
    });
    expect(transition.opacity).toEqual({ duration: 0.08 });
  });
});

describe("resolveHighlightSource", () => {
  const hover = {
    activeIndex: 1,
    itemRects: [rect, nextRect],
    isMeasured: true,
    session: 4,
  };

  it("returns no rect when items have not been measured", () => {
    expect(
      resolveHighlightSource({
        hover: { ...hover, isMeasured: false },
      }),
    ).toEqual({ rect: null, session: 4 });
  });

  it("returns no rect when nothing is highlighted", () => {
    expect(
      resolveHighlightSource({
        hover: { ...hover, activeIndex: null },
      }),
    ).toEqual({ rect: null, session: 4 });
  });

  it("returns the active item rect once measured", () => {
    expect(resolveHighlightSource({ hover })).toEqual({
      rect: nextRect,
      session: 4,
    });
  });

  it("returns no rect while hidden", () => {
    expect(resolveHighlightSource({ hover, hidden: true })).toEqual({
      rect: null,
      session: 4,
    });
  });

  it("passes a direct rect and session through unchanged", () => {
    expect(resolveHighlightSource({ rect, session: 7 })).toEqual({
      rect,
      session: 7,
    });
  });
});
