import { describe, expect, it } from "bun:test";

import { type ItemRect, pickNearest } from "./use-fluid-hover";

const containerRect = { left: 0, top: 0, width: 200, height: 300 };
const scroll = { x: 0, y: 0 };
const border = { x: 0, y: 0 };
const layoutSize = { width: 200, height: 300 };

const verticalRects: ItemRect[] = [
  { left: 0, top: 0, width: 100, height: 40 },
  { left: 0, top: 60, width: 100, height: 40 },
  { left: 0, top: 120, width: 100, height: 40 },
];

const horizontalRects: ItemRect[] = [
  { left: 0, top: 0, width: 40, height: 40 },
  { left: 60, top: 0, width: 40, height: 40 },
  { left: 120, top: 0, width: 40, height: 40 },
];

describe("pickNearest", () => {
  it("resolves a vertical list by row containment and nearest center", () => {
    expect(
      pickNearest({
        axis: "y",
        point: { x: 10, y: 70 },
        rects: verticalRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(1);

    expect(
      pickNearest({
        axis: "y",
        point: { x: 10, y: 49 },
        rects: verticalRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(0);

    expect(
      pickNearest({
        axis: "y",
        point: { x: 10, y: 51 },
        rects: verticalRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(1);

    expect(
      pickNearest({
        axis: "y",
        point: { x: 10, y: 250 },
        rects: verticalRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(2);
  });

  it("resolves a horizontal strip on the x coordinate", () => {
    expect(
      pickNearest({
        axis: "x",
        point: { x: 70, y: 10 },
        rects: horizontalRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(1);

    expect(
      pickNearest({
        axis: "x",
        point: { x: 49, y: 10 },
        rects: horizontalRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(0);

    expect(
      pickNearest({
        axis: "x",
        point: { x: 51, y: 10 },
        rects: horizontalRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(1);

    expect(
      pickNearest({
        axis: "x",
        point: { x: 250, y: 10 },
        rects: horizontalRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(2);
  });

  it("picks the nearest center across both axes, letting containment win", () => {
    const gridRects: ItemRect[] = [
      { left: 0, top: 0, width: 40, height: 40 },
      { left: 100, top: 0, width: 40, height: 40 },
    ];

    expect(
      pickNearest({
        axis: "xy",
        point: { x: 60, y: 20 },
        rects: gridRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(0);

    expect(
      pickNearest({
        axis: "xy",
        point: { x: 80, y: 20 },
        rects: gridRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(1);

    const overlappingRects: ItemRect[] = [
      { left: 0, top: 0, width: 200, height: 200 },
      { left: 0, top: 0, width: 10, height: 10 },
    ];

    // The pointer is inside the large rect; its center is farther away than
    // the small rect's center, but containment wins.
    expect(
      pickNearest({
        axis: "xy",
        point: { x: 12, y: 12 },
        rects: overlappingRects,
        containerRect,
        scroll,
        border,
        layoutSize,
      }),
    ).toBe(0);
  });

  it("skips disabled items for both containment and nearest lookup", () => {
    expect(
      pickNearest({
        axis: "y",
        point: { x: 10, y: 10 },
        rects: verticalRects,
        containerRect,
        scroll,
        border,
        layoutSize,
        isDisabled: (index) => index === 0,
      }),
    ).toBe(1);
  });
});
