import React from "react";
import { AbsoluteFill, Composition, Sequence, Still, useCurrentFrame } from "remotion";
import { Pass, Effect } from "postprocessing";
import "@fontsource/baloo-2/800.css";
import { InkPass } from "./videos/chopper/ink";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/chopper/Bridge";
import { CHIPS } from "./videos/chopper/story";

// R3F applies the `dispose={null}` prop of <primitive> as a plain assignment
// (instance.dispose = null), shadowing the prototype method. Bridge's unmount
// cleanup then dies with "fx.ink.dispose is not a function" at the first
// crossfade end. Guard Pass/Effect dispose against null assignment so the
// template engine (verbatim) keeps working unchanged.
for (const proto of [InkPass.prototype, Pass.prototype, Effect.prototype]) {
  let impl = proto.dispose;
  Object.defineProperty(proto, "dispose", {
    configurable: true,
    get() { return impl; },
    set(v: unknown) { if (typeof v === "function") impl = v as typeof impl; },
  });
}

// ---- label overlay (Root only, engine untouched): hook title + product chips with arrows ----
// All chips sit in the top third / upper-left, inside a 48 px safe margin, clear of Sinta's face
// (screen ~55-58% height in shots 3/6) and of the word captions (centre 66%).
const INK = "#241726";
const fade = (f: number, a: number, b: number) =>
  Math.max(0, Math.min(1, (f - a) / 8, (b - f) / 8));

type ChipProps = {
  text: string; window: readonly [number, number];
  left: number; top: number; width: number; fontSize: number;
  /** arrow from chip edge to the product, in 1080x1920 screen px */
  arrow: { x1: number; y1: number; x2: number; y2: number };
  bg?: string;
};
const Chip: React.FC<ChipProps> = ({ text, window: [a, b], left, top, width, fontSize, arrow, bg = "#FFD84A" }) => {
  const f = useCurrentFrame();
  if (f < a || f >= b) return null;
  const o = fade(f, a, b);
  const pop = 0.92 + 0.08 * Math.min(1, (f - a) / 7);
  const ang = Math.atan2(arrow.y2 - arrow.y1, arrow.x2 - arrow.x1);
  const head = 34;
  const hx = arrow.x2 - Math.cos(ang) * 6, hy = arrow.y2 - Math.sin(ang) * 6;
  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity: o }}>
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <line x1={arrow.x1} y1={arrow.y1} x2={hx} y2={hy} stroke={INK} strokeWidth={17} strokeLinecap="round" />
        <line x1={arrow.x1} y1={arrow.y1} x2={hx} y2={hy} stroke="#FFFFFF" strokeWidth={8} strokeLinecap="round" />
        <polygon
          points={`${arrow.x2},${arrow.y2} ${hx - Math.cos(ang - 0.42) * head},${hy - Math.sin(ang - 0.42) * head} ${hx - Math.cos(ang + 0.42) * head},${hy - Math.sin(ang + 0.42) * head}`}
          fill="#FFD84A" stroke={INK} strokeWidth={7} strokeLinejoin="round" />
      </svg>
      <div style={{
        position: "absolute", left, top, width, transform: `rotate(-2deg) scale(${pop})`, transformOrigin: "center",
        background: bg, border: `7px solid ${INK}`, borderRadius: 999, padding: "14px 10px 18px",
        boxShadow: `0 10px 0 ${INK}`, textAlign: "center",
        fontFamily: "'Baloo 2', 'Arial Black', sans-serif", fontWeight: 800, fontSize, lineHeight: 1.02, color: INK,
      }}>{text}</div>
    </AbsoluteFill>
  );
};

/** v5 judul 2 baris ringkas di Root: ThumbTitle bawaan (158px) membungkus jadi 4 baris dan
 *  menutupi wajah Raka di frame awal; versi ini font 112, atas y80, bawah ~330 — wajah bebas. */
const Title2: React.FC<{ lines: [string, string]; hot: string }> = ({ lines, hot }) => (
  <AbsoluteFill style={{ pointerEvents: "none" }}>
    <AbsoluteFill style={{ background: "linear-gradient(to bottom, rgba(20,12,24,.5) 0%, rgba(20,12,24,.22) 22%, rgba(20,12,24,0) 36%)" }} />
    <div style={{
      position: "absolute", left: "50%", top: 80, width: 1000, transform: "translateX(-50%) rotate(-3deg)",
      fontFamily: "'Baloo 2', 'Arial Black', sans-serif", fontWeight: 800, fontSize: 112, lineHeight: 1.04,
      textAlign: "center", whiteSpace: "nowrap",
    }}>
      {lines.map((line, li) => (
        <div key={li}>
          {line.split(" ").map((w, i) => (
            <span key={i} style={{
              color: w.replace(/[^\p{L}\p{N}-]/gu, "") === hot ? "#FFD84A" : "#FFFFFF",
              WebkitTextStroke: `20px ${INK}`, paintOrder: "stroke fill", textShadow: `0 10px 0 ${INK}`,
              marginRight: i < line.split(" ").length - 1 ? 34 : 0,
            }}>{w}</span>
          ))}
        </div>
      ))}
    </div>
  </AbsoluteFill>
);

const Overlay: React.FC = () => {
  const f = useCurrentFrame();
  const [ha, hb] = CHIPS.hook;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {f >= ha && f < hb && (
        <div style={{ position: "absolute", inset: 0, opacity: fade(f, ha, hb + 4) }}>
          <Title2 lines={["MOTONG BAWANG =", "PUTUS CINTA?!"]} hot="PUTUS" />
        </div>
      )}
      <Chip text="WADAH 700 ML" window={CHIPS.wadah} left={90} top={150} width={520} fontSize={60}
        arrow={{ x1: 430, y1: 262, x2: 500, y2: 855 }} />
      <Chip text="PENCET, LANGSUNG HALUS" window={CHIPS.pencet} left={110} top={140} width={860} fontSize={60}
        arrow={{ x1: 545, y1: 242, x2: 602, y2: 828 }} bg="#7FE3D4" />
      <Chip text="BAHAN KERAS? POTONG KECIL DULU" window={CHIPS.tips} left={70} top={140} width={940} fontSize={54}
        arrow={{ x1: 420, y1: 238, x2: 345, y2: 1115 }} />
    </AbsoluteFill>
  );
};

const ChopperShort: React.FC<{ captions?: boolean }> = ({ captions = true }) => (
  <AbsoluteFill>
    <BridgeShort captions={captions} />
    <Overlay />
  </AbsoluteFill>
);

/** cover: frame 900 (shot 4, lengan kartu menekan tombol, bumbu mulai halus) digeser ke frame 0
 *  + ThumbTitle. Putaran 2: tanpa lengan 3D, Raka dan chopper utuh di bawah judul. */
const ChopperCover: React.FC = () => (
  <AbsoluteFill>
    <Sequence from={-900}>
      <BridgeShort captions={false} />
    </Sequence>
    <Title2 lines={["PENCET LANGSUNG", "HALUS!"]} hot="HALUS" />
  </AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    <Composition id="Chopper" component={ChopperShort} durationInFrames={BRIDGE_FRAMES}
      fps={30} width={1080} height={1920} defaultProps={{ captions: true }} />
    <Still id="ChopperCover" component={ChopperCover} width={1080} height={1920} />
  </>
);
