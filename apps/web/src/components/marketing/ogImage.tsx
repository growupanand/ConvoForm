import { ImageResponse } from "next/og";

// Shared social-share card. Every public page owns an `opengraph-image.tsx`
// (and a matching `twitter-image.tsx`) that renders through this helper, so the
// card keeps the marketing design tokens while the title, description and
// eyebrow stay unique per page.

export const OG_IMAGE_SIZE = { width: 1200, height: 630 };
export const OG_IMAGE_CONTENT_TYPE = "image/png";

const INK = "#0b1533";
const SLATE = "#94a3b8";
const BLUE = "#2563eb";
const ANSWER = "#ffc53d";

type OgImageProps = {
  /** The form's line, in the white bubble. */
  title: string;
  /** The reply, in the marigold bubble. */
  description: string;
};

type LoadedFont = {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 500 | 600 | 700;
  style: "normal";
};

const fontCache = new Map<string, Promise<LoadedFont | null>>();

async function loadGoogleFont(
  family: string,
  weight: LoadedFont["weight"],
): Promise<LoadedFont | null> {
  const cacheKey = `${family}-${weight}`;
  const cached = fontCache.get(cacheKey);
  if (cached) return cached;

  const load = async () => {
    try {
      const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(
        family,
      )}:wght@${weight}&display=swap`;
      const cssResponse = await fetch(cssUrl, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(8000),
      });
      if (!cssResponse.ok) return null;

      const css = await cssResponse.text();
      const match = css.match(/src: url\(([^)]+)\)/);
      if (!match?.[1]) return null;

      const fontResponse = await fetch(match[1], {
        signal: AbortSignal.timeout(8000),
      });
      if (!fontResponse.ok) return null;

      return {
        name: family,
        data: await fontResponse.arrayBuffer(),
        weight,
        style: "normal" as const,
      };
    } catch {
      // The card still renders with the built-in font when the network is
      // unavailable (for example an offline local build).
      return null;
    }
  };

  fontCache.set(cacheKey, load());
  return fontCache.get(cacheKey) ?? null;
}

export async function loadFonts() {
  const fonts = await Promise.all([
    loadGoogleFont("Anek Latin", 700),
    loadGoogleFont("Bricolage Grotesque", 700),
    loadGoogleFont("Inter", 500),
  ]);

  return fonts.filter((font): font is LoadedFont => font !== null);
}

function Mark() {
  const bar = {
    position: "absolute",
    width: 34,
    height: 11,
    borderRadius: 5.5,
  } as const;

  return (
    <div
      style={{ position: "relative", display: "flex", width: 46, height: 30 }}
    >
      <div style={{ ...bar, left: 0, top: 1, backgroundColor: SLATE }} />
      <div style={{ ...bar, left: 11, top: 18, backgroundColor: BLUE }} />
    </div>
  );
}

export async function renderOgImage({ title, description }: OgImageProps) {
  const fonts = await loadFonts();

  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        backgroundColor: BLUE,
        color: INK,
        fontFamily: "Inter",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          justifyContent: "center",
          padding: "0 64px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            maxWidth: 960,
            padding: "34px 48px 30px",
            backgroundColor: "#ffffff",
            borderRadius: "44px 44px 44px 10px",
            fontFamily: "Anek Latin",
            fontWeight: 700,
            fontSize: title.length > 48 ? 66 : 82,
            lineHeight: 1,
            letterSpacing: "-0.025em",
          }}
        >
          {title}
        </div>
        <div
          style={{
            display: "flex",
            alignSelf: "flex-end",
            maxWidth: 820,
            marginTop: 24,
            padding: "24px 34px",
            backgroundColor: ANSWER,
            borderRadius: "34px 34px 8px 34px",
            fontWeight: 500,
            fontSize: 27,
            lineHeight: 1.4,
          }}
        >
          {description}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          height: 104,
          padding: "0 64px",
          backgroundColor: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <Mark />
          <div
            style={{
              display: "flex",
              fontFamily: "Bricolage Grotesque",
              fontWeight: 700,
              fontSize: 40,
              letterSpacing: "-0.02em",
            }}
          >
            <span style={{ color: BLUE }}>Convo</span>
            <span>Form</span>
          </div>
        </div>
        <div style={{ display: "flex", fontWeight: 500, fontSize: 24 }}>
          Forms that talk back.
        </div>
      </div>
    </div>,
    {
      ...OG_IMAGE_SIZE,
      fonts: fonts.length > 0 ? fonts : undefined,
    },
  );
}
