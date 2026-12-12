// Dynamic word-by-word captions (karaoke / "auto caption" style) timed to the voice's words.json.
// Groups of 2-3 words pop in; the word being spoken turns yellow and grows a little, exactly on its timestamp.
// Everything is laid out in the 1080x1920 design space; --scale 1.3333 scales it to 1440x2560 with the video.
//
// words.json: [{ "w": "Tujuh", "s": 0.12, "e": 0.41 }, ...]  (seconds; "word"/"text" and "start"/"end" also accepted).
// Put the hand-fixed copy next to this file (src/videos/<name>/words.json) so it is bundled with the composition.
// Turn captions off for a clean render with inputProps: --props '{"captions":false}'
import React from "react";
import { AbsoluteFill, continueRender, delayRender, getInputProps, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
// Font ships inside the bundle (no internet needed at render time): npm i @fontsource/baloo-2 (once per project)
import "@fontsource/baloo-2/800.css";

// hold the render until the font is really loaded, so no frame is drawn in a fallback font
const fontWait = delayRender("caption font");
document.fonts.load("800 96px 'Baloo 2'").then(() => continueRender(fontWait), () => continueRender(fontWait));

export type Word = { w: string; s: number; e: number };
type RawWord = { w?: string; word?: string; text?: string; s?: number; e?: number; start?: number; end?: number };

// ---- look (tuned to the toon style: plum ink like the characters, warm yellow active word) ----
export const CAPTION = {
  font: "'Baloo 2', 'Fredoka', 'Arial Rounded MT Bold', 'Arial Black', sans-serif",
  size: 96,                 // px at 1080 wide
  weight: 800,
  upper: true,
  fill: "#FFFFFF",
  active: "#FFD84A",        // spoken word
  ink: "#241726",           // plum outline, same as character ink
  stroke: 18,               // outline width (painted under the fill, so the letters stay fat)
  centerY: 0.695,            // vertical centre as a fraction of height: above the Shorts/TikTok bottom UI
  maxWidth: 860,            // keeps clear of the right-side buttons
  maxWords: 3,
  maxChars: 18,
  gapBreak: 0.35,           // a pause longer than this (s) starts a new group
  lead: 2,                  // frames a group appears before its first word
  hold: 6,                  // frames a group stays after its last word (cut short by the next group)
  popFrames: 4,             // group pop-in length
};

/** on screen, drop trailing , . ; : (keep ? and !): punctuation only decides where groups break */
const shown = (w: string) => w.replace(/[.,;:…]+$/, "");

export const normWords = (raw: RawWord[]): Word[] =>
  raw.map((r) => ({ w: String(r.w ?? r.word ?? r.text ?? "").trim(), s: Number(r.s ?? r.start), e: Number(r.e ?? r.end) }))
    .filter((x) => x.w && isFinite(x.s) && isFinite(x.e));

/** Split words into on-screen groups. Same rules as scripts/words_to_srt.py, keep them in step. */
export const groupWords = (words: Word[], c = CAPTION): Word[][] => {
  const out: Word[][] = [];
  let cur: Word[] = [];
  const len = (g: Word[]) => g.map((x) => x.w).join(" ").length;
  for (const w of words) {
    const prev = cur[cur.length - 1];
    const brk = cur.length > 0 && (
      cur.length >= c.maxWords ||
      len([...cur, w]) > c.maxChars ||
      w.s - prev.e > c.gapBreak ||
      /[.!?…,;:]$/.test(prev.w));
    if (brk) { out.push(cur); cur = []; }
    cur.push(w);
  }
  if (cur.length) out.push(cur);
  return out;
};

export const Captions: React.FC<{ words: RawWord[] }> = ({ words }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const c = CAPTION;
  const groups = React.useMemo(() => groupWords(normWords(words), c), [words]);
  if ((getInputProps() as { captions?: boolean }).captions === false) return null;
  const t = f / fps;

  // the group on screen: from (first word - lead) to min(last word + hold, next group's start)
  let gi = -1;
  for (let i = 0; i < groups.length; i++) {
    const a = groups[i][0].s * fps - c.lead;
    const nextA = i + 1 < groups.length ? groups[i + 1][0].s * fps - c.lead : Infinity;
    const b = Math.min(groups[i][groups[i].length - 1].e * fps + c.hold, nextA);
    if (f >= a && f < b) { gi = i; break; }
  }
  if (gi < 0) return null;
  const g = groups[gi];
  const a = g[0].s * fps - c.lead;
  const pop = interpolate(f - a, [0, c.popFrames], [0.82, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const fade = interpolate(f - a, [0, 2], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{
        position: "absolute", left: "50%", top: `${c.centerY * 100}%`, width: c.maxWidth,
        transform: `translate(-50%, -50%) scale(${pop})`, opacity: fade,
        display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "baseline", columnGap: c.stroke + c.size * 0.3, rowGap: 0, // gap must clear the outline + the active word's bump
        fontFamily: c.font, fontSize: c.size, fontWeight: c.weight, lineHeight: 1.05, textAlign: "center",
        textTransform: c.upper ? "uppercase" : "none", letterSpacing: "0.01em",
      }}>
        {g.map((w, i) => {
          // exactly one word lit: the last one whose start (1 frame early) has passed
          const lit = g.reduce((k, x, j) => (t >= x.s - 1 / fps ? j : k), -1);
          const on = i === lit;
          // the active word bumps to 1.12 over 3 frames from its start
          const bump = on ? interpolate((t - w.s) * fps, [0, 3], [1, 1.12], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
          return (
            <span key={i} style={{
              display: "inline-block", transform: `scale(${bump})`, transformOrigin: "50% 70%",
              color: on ? c.active : c.fill,
              WebkitTextStroke: `${c.stroke}px ${c.ink}`, paintOrder: "stroke fill",
              textShadow: `0 7px 0 ${c.ink}`, // chunky drop like the toon cards' contact shadow
            }}>{shown(w.w)}</span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
