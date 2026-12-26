import type { NumberBin } from "./types";

const MAX_BINS = 8;

/** Linear interpolation between the two closest values. */
export function getQuantile(sortedValues: number[], quantile: number): number {
  const position = (sortedValues.length - 1) * quantile;
  const lower = sortedValues[Math.floor(position)] ?? 0;
  const upper = sortedValues[Math.ceil(position)] ?? lower;
  return roundFloat(
    lower + (upper - lower) * (position - Math.floor(position)),
  );
}

export function getNumberStats(values: number[]) {
  if (values.length === 0) return null;

  const sorted = [...values].sort((first, second) => first - second);

  return {
    min: sorted[0] as number,
    max: sorted[sorted.length - 1] as number,
    median: getQuantile(sorted, 0.5),
    lowerQuartile: getQuantile(sorted, 0.25),
    upperQuartile: getQuantile(sorted, 0.75),
    bins: getNumberBins(sorted),
  };
}

/**
 * Equal, round-numbered ranges. Whole numbers get ranges that do not overlap
 * (0–4, 5–9). For fractions a value on a boundary belongs to the upper range,
 * except the maximum, which stays in the last one.
 */
export function getNumberBins(sortedValues: number[]): NumberBin[] {
  const min = sortedValues[0];
  const max = sortedValues[sortedValues.length - 1];
  if (min === undefined || max === undefined || min === max) return [];

  const isWhole = sortedValues.every(Number.isInteger);
  const roundStep = getRoundStep((max - min) / (MAX_BINS - 1));
  const step = isWhole ? Math.max(1, Math.ceil(roundStep)) : roundStep;
  const start = roundFloat(Math.floor(roundFloat(min / step)) * step);
  const span = roundFloat((max - start) / step);
  const binCount = isWhole ? Math.floor(span) + 1 : Math.ceil(span);

  const bins: NumberBin[] = Array.from({ length: binCount }, (_, index) => {
    const from = roundFloat(start + index * step);
    return {
      from,
      to: roundFloat(from + step - (isWhole ? 1 : 0)),
      count: 0,
    };
  });

  for (const value of sortedValues) {
    const index = Math.floor(roundFloat((value - start) / step));
    const bin = bins[Math.min(index, binCount - 1)];
    if (bin) bin.count += 1;
  }

  return bins;
}

/** The next 1, 2, 2.5 or 5 times a power of ten. */
function getRoundStep(rawStep: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const factor = [1, 2, 2.5, 5].find(
    (candidate) => rawStep <= candidate * magnitude * (1 + 1e-9),
  );
  return (factor ?? 10) * magnitude;
}

/** Drops floating point noise such as 0.30000000000000004. */
function roundFloat(value: number): number {
  return Number(value.toPrecision(12));
}
