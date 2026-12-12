// Thumbnail / Shorts-TikTok cover (9:16) made from the short itself: one frozen frame of the 3D scene
// (no captions) + a big 2-line title in the caption look (Baloo 2, plum ink, one yellow key word).
// Register in Root.tsx:
//   <Still id="<Name>Thumb" component={BridgeThumb} width={1080} height={1920}
//          defaultProps={{ frame: 1040, title: "JEMBATAN ROBOH|GARA-GARA BARIS", hot: ["ROBOH"] }} />
// Render: npx remotion still src/index.ts <Name>Thumb out/<name>/thumb.png --scale 1.3333 --props '{"frame":1040}'
import React from "react";
import { AbsoluteFill, Freeze } from "remotion";
import "@fontsource/baloo-2/800.css";
import { BridgeShort } from "./Bridge";

export type ThumbProps = {
  frame: number;          // frame of the short to freeze (pick the peak moment, see SKILL.md step 12)
  title: string;          // 3-6 words, "|" forces the line break; max 2 lines
  hot?: string[];         // word(s) painted yellow (usually one)
  top?: boolean;          // title at the top (default) or bottom third
};

export const THUMB = {
  size: 158,              // px at 1080 wide
  ink: "#241726",
  stroke: 26,
  fill: "#FFFFFF",
  hot: "#FFD84A",
  maxWidth: 980,
};

/** Title layer alone (also usable over any still). */
export const ThumbTitle: React.FC<{ title: string; hot?: string[]; top?: boolean }> = ({ title, hot = [], top = true }) => {
  const t = THUMB;
  const hotSet = new Set(hot.map((h) => h.toUpperCase()));
  const lines = title.toUpperCase().split("|").map((l) => l.trim().split(/\s+/));
  // auto-fit: lines may wrap (aim for max 3 visual lines), but the longest single WORD must fit the width
  // (Baloo 2 caps incl. the thick outline ~0.75 em per character)
  const longest = Math.max(...lines.flat().map((w) => w.length));
  const size = Math.round(Math.max(90, Math.min(t.size, t.maxWidth / (longest * 0.75))));
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* soft dark scrim behind the title so it reads over a bright sky */}
      <AbsoluteFill style={{
        background: top
          ? `linear-gradient(to bottom, rgba(20,12,24,.55) 0%, rgba(20,12,24,.25) 26%, rgba(20,12,24,0) 40%)`
          : `linear-gradient(to top, rgba(20,12,24,.55) 0%, rgba(20,12,24,.25) 26%, rgba(20,12,24,0) 40%)`,
      }} />
      <div style={{
        position: "absolute", left: "50%", width: t.maxWidth, transform: "translateX(-50%) rotate(-3deg)",
        ...(top ? { top: 150 } : { bottom: 380 }),   // bottom keeps clear of the Shorts/TikTok UI
        fontFamily: "'Baloo 2', 'Arial Black', sans-serif", fontWeight: 800, fontSize: size, lineHeight: 1.0,
        textAlign: "center",
      }}>
        {lines.map((ws, li) => (
          <div key={li} style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", columnGap: t.stroke + size * 0.28 }}>
            {ws.map((w, i) => (
              <span key={i} style={{
                color: hotSet.has(w.replace(/[^\p{L}\p{N}-]/gu, "")) ? t.hot : t.fill,
                WebkitTextStroke: `${t.stroke}px ${t.ink}`, paintOrder: "stroke fill",
                textShadow: `0 12px 0 ${t.ink}`,
              }}>{w}</span>
            ))}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

export const BridgeThumb: React.FC<ThumbProps> = ({ frame, title, hot, top = true }) => (
  <AbsoluteFill>
    <Freeze frame={frame}>
      <BridgeShort captions={false} />
    </Freeze>
    <ThumbTitle title={title} hot={hot} top={top} />
  </AbsoluteFill>
);
