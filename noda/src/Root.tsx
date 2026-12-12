import React from "react";
import { AbsoluteFill, Composition, Sequence, Still, useCurrentFrame } from "remotion";
import { Pass, Effect } from "postprocessing";
import "@fontsource/baloo-2/800.css";
import { InkPass } from "./videos/noda/ink";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/noda/Bridge";
import { ThumbTitle } from "./videos/noda/Thumbnail";
import { CHIPS } from "./videos/noda/story";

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
        <div style={{ position: "absolute", inset: 0, opacity: fade(f, ha, hb + 4),
          transform: "scale(0.72)", transformOrigin: "50% 0" }}>
          <ThumbTitle title="NODA DATANG PAS|BAJU BERSIH?!" hot={["BERSIH"]} top />
        </div>
      )}
      <Chip text="RENDAM SESUAI PETUNJUK KEMASAN" window={CHIPS.rendam} left={60} top={252} width={960} fontSize={54}
        arrow={{ x1: 660, y1: 382, x2: 712, y2: 895 }} bg="#7FE3D4" />
      <Chip text="TES DULU DI BAGIAN DALAM BAJU" window={CHIPS.tes} left={60} top={252} width={960} fontSize={54}
        arrow={{ x1: 540, y1: 382, x2: 640, y2: 960 }} />
    </AbsoluteFill>
  );
};

const NodaShort: React.FC<{ captions?: boolean }> = ({ captions = true }) => (
  <AbsoluteFill>
    <BridgeShort captions={captions} />
    <Overlay />
  </AbsoluteFill>
);

/** cover: frame 1242 (pertanyaan close-up: kemeja bersih + botol LOXUS besar terbaca) + judul kecil di atas kepala. */
const NodaCover: React.FC = () => (
  <AbsoluteFill>
    <Sequence from={-1242}>
      <BridgeShort captions={false} />
    </Sequence>
    <div style={{ position: "absolute", inset: 0, transform: "scale(0.7)", transformOrigin: "50% 0" }}>
      <ThumbTitle title="KEMEJA|BERSIH!" hot={["BERSIH"]} top />
    </div>
  </AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    <Composition id="Noda" component={NodaShort} durationInFrames={BRIDGE_FRAMES}
      fps={30} width={1080} height={1920} defaultProps={{ captions: true }} />
    <Still id="NodaCover" component={NodaCover} width={1080} height={1920} />
  </>
);
