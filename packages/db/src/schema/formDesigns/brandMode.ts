import {
  MIN_CONTRAST_RATIO,
  contrastRatio,
  getReadableTextColor,
  hexToHsl,
  hslToHex,
  isValidHexColor,
  normalizeHexColor,
} from "./contrast";

export type BrandModePalette = {
  backgroundColor: string;
  fontColor: string;
  buttonColor: string;
  buttonTextColor: string;
  accentColor: string;
};

/**
 * Turn one brand color into a deterministic, readable light palette.
 *
 * - Background is a soft tint of the brand hue.
 * - Font is a dark shade of the same hue, darkened until it reaches 4.5:1
 *   against the background (falling back to black).
 * - Button and accent use the brand color.
 * - Button text is black or white, whichever reads better. If rounding ever
 *   leaves it under 4.5:1, the button lightness is nudged until it passes.
 */
export function generateBrandPalette(brandColor: string): BrandModePalette {
  if (!isValidHexColor(brandColor)) {
    throw new Error(`Invalid brand color: ${brandColor}`);
  }

  const normalized = normalizeHexColor(brandColor);
  const { h, s } = hexToHsl(normalized);

  const backgroundColor = hslToHex(h, Math.min(30, s * 0.35), 96);

  const fontSaturation = Math.min(55, s * 0.6);
  let fontLightness = 16;
  let fontColor = hslToHex(h, fontSaturation, fontLightness);
  while (
    contrastRatio(fontColor, backgroundColor) < MIN_CONTRAST_RATIO &&
    fontLightness > 0
  ) {
    fontLightness -= 1;
    fontColor = hslToHex(h, fontSaturation, fontLightness);
  }
  if (contrastRatio(fontColor, backgroundColor) < MIN_CONTRAST_RATIO) {
    fontColor = "#000000";
  }

  let buttonColor = normalized;
  let buttonTextColor = getReadableTextColor(buttonColor);

  if (contrastRatio(buttonColor, buttonTextColor) < MIN_CONTRAST_RATIO) {
    const hsl = hexToHsl(normalized);
    const direction = hsl.l >= 50 ? 1 : -1;
    let lightness = hsl.l;

    while (
      contrastRatio(buttonColor, buttonTextColor) < MIN_CONTRAST_RATIO &&
      lightness > 0 &&
      lightness < 100
    ) {
      lightness = Math.min(100, Math.max(0, lightness + direction));
      buttonColor = hslToHex(hsl.h, hsl.s, lightness);
      buttonTextColor = getReadableTextColor(buttonColor);
    }
  }

  return {
    backgroundColor,
    fontColor,
    buttonColor,
    buttonTextColor,
    accentColor: normalized,
  };
}
