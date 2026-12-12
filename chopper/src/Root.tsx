import React from "react";
import { AbsoluteFill, Composition, Sequence, Still, useCurrentFrame } from "remotion";
import { Pass, Effect } from "postprocessing";
import "@fontsource/baloo-2/800.css";
import { InkPass } from "./videos/chopper/ink";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/chopper/Bridge";
import { ThumbTitle } from "./videos/chopper/Thumbnail";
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

const Overlay: React.FC = () => {
  const f = useCurrentFrame();
  const [ha, hb] = CHIPS.hook;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {f >= ha && f < hb && (
        <div style={{ position: "absolute", inset: 0, opacity: fade(f, ha, hb + 4) }}>
          <ThumbTitle title="MOTONG BAWANG =|PUTUS CINTA?!" hot={["PUTUS"]} top />
        </div>
      )}
      <Chip text="WADAH 700 ML" window={CHIPS.wadah} left={64} top={300} width={560} fontSize={64}
        arrow={{ x1: 470, y1: 430, x2: 545, y2: 880 }} />
      <Chip text="PENCET, LANGSUNG HALUS" window={CHIPS.pencet} left={110} top={252} width={860} fontSize={62}
        arrow={{ x1: 540, y1: 382, x2: 560, y2: 760 }} bg="#7FE3D4" />
      <Chip text="BAHAN KERAS? POTONG KECIL DULU" window={CHIPS.tips} left={70} top={252} width={940} fontSize={56}
        arrow={{ x1: 540, y1: 382, x2: 575, y2: 820 }} />
    </AbsoluteFill>
  );
};

const ChopperShort: React.FC<{ captions?: boolean }> = ({ captions = true }) => (
  <AbsoluteFill>
    <BridgeShort captions={captions} />
    <Overlay />
  </AbsoluteFill>
);

/** cover: hero frame 1345 (shot 6 grin under the open umbrella) shifted to frame 0 + ThumbTitle.
 *  hot is ["KEBUKA"] without "!": Thumbnail.tsx strips punctuation before matching the hot set. */
const ChopperCover: React.FC = () => (
  <AbsoluteFill>
    <Sequence from={-900}>
      <BridgeShort captions={false} />
    </Sequence>
    <ThumbTitle title="PENCET LANGSUNG|HALUS!" hot={["HALUS"]} top />
  </AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    <Composition id="Chopper" component={ChopperShort} durationInFrames={BRIDGE_FRAMES}
      fps={30} width={1080} height={1920} defaultProps={{ captions: true }} />
    <Still id="ChopperCover" component={ChopperCover} width={1080} height={1920} />
  </>
);
