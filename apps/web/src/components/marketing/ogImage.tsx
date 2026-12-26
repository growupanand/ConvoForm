import { ImageResponse } from "next/og";

// Shared social-share card. Every public page owns an `opengraph-image.tsx`
// (and a matching `twitter-image.tsx`) that renders through this helper, so the
// card keeps the marketing design tokens while the title, description and
// eyebrow stay unique per page.

export const OG_IMAGE_SIZE = { width: 1200, height: 630 };
export const OG_IMAGE_CONTENT_TYPE = "image/png";

const INK = "#0b0d12";
const SLATE = "#94a3b8";
const BLUE = "#2563eb";

type OgImageProps = {
  /** The form's line, in the white bubble. */
  title: string;
  /** The reply, in the blue bubble. */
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
    loadGoogleFont("Geist", 600),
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
        backgroundColor: "#f7f8fa",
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
            maxWidth: 980,
            fontFamily: "Geist",
            fontWeight: 600,
            fontSize: title.length > 48 ? 64 : 80,
            lineHeight: 1,
            letterSpacing: "-0.045em",
          }}
        >
          {title}
        </div>
        <div
          style={{
            display: "flex",
            alignSelf: "flex-end",
            maxWidth: 820,
            marginTop: 44,
            padding: "22px 30px",
            backgroundColor: BLUE,
            color: "#ffffff",
            borderRadius: "22px 22px 6px 22px",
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
          borderTop: "1px solid #e4e7ec",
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
