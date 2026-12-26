"use client";

import { useEffect, useRef } from "react";
import { prefersStatic } from "../useSequence";
import { GLOBE_LAT_START, GLOBE_ROWS, GLOBE_STEP } from "./globeData";

type Place = { lat: number; lng: number };

const RAD = Math.PI / 180;

/** Unit vectors of every land dot. */
const land = GLOBE_ROWS.flatMap((row, rowIndex) => {
  const lat = (GLOBE_LAT_START + rowIndex * GLOBE_STEP) * RAD;
  const count = Math.max(1, Math.round((360 * Math.cos(lat)) / GLOBE_STEP));
  const dots: Array<readonly [number, number, number]> = [];
  let at = 0;
  let isLand = false;
  for (const run of row.split(" ")) {
    const length = Number.parseInt(run, 36);
    if (isLand) {
      for (let i = at; i < at + length; i++) {
        const lng = (-180 + ((i + 0.5) * 360) / count) * RAD;
        dots.push([
          Math.cos(lat) * Math.sin(lng),
          Math.sin(lat),
          Math.cos(lat) * Math.cos(lng),
        ]);
      }
    }
    at += length;
    isLand = !isLand;
  }
  return dots;
});

const toVector = ({ lat, lng }: Place) =>
  [
    Math.cos(lat * RAD) * Math.sin(lng * RAD),
    Math.sin(lat * RAD),
    Math.cos(lat * RAD) * Math.cos(lng * RAD),
  ] as const;

/** A dotted globe that turns to `focus` and marks the other `places`. */
export function Globe({
  places,
  focus,
  label,
  className,
}: {
  places: ReadonlyArray<Place>;
  focus?: Place;
  label: string;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ places, focus, focusedAt: 0 });

  useEffect(() => {
    const before = latest.current.focus;
    const moved = before?.lat !== focus?.lat || before?.lng !== focus?.lng;
    latest.current = {
      places,
      focus,
      focusedAt: moved ? performance.now() : latest.current.focusedAt,
    };
  }, [places, focus]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const still = prefersStatic();
    let lng = latest.current.focus?.lng ?? 78;
    let lat = latest.current.focus?.lat ?? 18;
    let frame = 0;
    let onScreen = false;

    const draw = (time: number) => {
      const size = canvas.clientWidth;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(size * ratio)) {
        canvas.width = Math.round(size * ratio);
        canvas.height = canvas.width;
      }
      const { places, focus, focusedAt } = latest.current;

      if (focus) {
        // The short way round, slowing down as it arrives.
        const turn = ((focus.lng - lng + 540) % 360) - 180;
        const ease = still ? 1 : 0.055;
        lng += turn * ease;
        lat += (Math.max(-35, Math.min(45, focus.lat)) - lat) * ease;
      } else if (!still) lng += 0.12;

      const radius = size / 2 - 10;
      const centre = size / 2;
      const [sinLng, cosLng] = [Math.sin(lng * RAD), Math.cos(lng * RAD)];
      const [sinLat, cosLat] = [Math.sin(lat * RAD), Math.cos(lat * RAD)];
      const project = ([x, y, z]: readonly [number, number, number]) => {
        const turnedX = x * cosLng - z * sinLng;
        const turnedZ = x * sinLng + z * cosLng;
        return {
          x: centre + turnedX * radius,
          y: centre - (y * cosLat - turnedZ * sinLat) * radius,
          depth: y * sinLat + turnedZ * cosLat,
        };
      };
      const disc = (x: number, y: number, r: number) => {
        context.beginPath();
        context.arc(x, y, r, 0, Math.PI * 2);
      };

      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, size, size);
      disc(centre, centre, radius + 6);
      context.fillStyle = "#ffffff";
      context.fill();
      context.strokeStyle = "#e1e4ea";
      context.lineWidth = 1;
      context.stroke();

      context.fillStyle = "#1b2130";
      const dot = Math.max(0.8, size / 260);
      for (const vector of land) {
        const point = project(vector);
        if (point.depth <= 0.02) continue;
        context.globalAlpha = 0.12 + point.depth * 0.5;
        disc(point.x, point.y, dot);
        context.fill();
      }

      context.fillStyle = "#2563eb";
      for (const place of places) {
        const point = project(toVector(place));
        if (point.depth <= 0.05) continue;
        context.globalAlpha = 0.55;
        disc(point.x, point.y, dot * 2.6);
        context.fill();
      }
      if (focus) {
        const point = project(toVector(focus));
        if (point.depth > 0.05) {
          const age = still ? 0.4 : ((time - focusedAt) % 2200) / 2200;
          context.globalAlpha = (1 - age) * 0.35;
          disc(point.x, point.y, 5 + age * 20);
          context.fill();
          context.globalAlpha = 1;
          disc(point.x, point.y, 5.5);
          context.fill();
          context.strokeStyle = "#ffffff";
          context.lineWidth = 2;
          context.stroke();
        }
      }
      context.globalAlpha = 1;
      if (onScreen) frame = requestAnimationFrame(draw);
    };

    const observer = new IntersectionObserver(([entry]) => {
      const visible = entry?.isIntersecting ?? false;
      if (visible === onScreen) return;
      onScreen = visible;
      cancelAnimationFrame(frame);
      if (visible) frame = requestAnimationFrame(draw);
    });
    observer.observe(canvas);

    return () => {
      onScreen = false;
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: the canvas is a picture
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className={className}
      style={{ aspectRatio: "1" }}
    />
  );
}
