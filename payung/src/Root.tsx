import React from "react";
import { AbsoluteFill, Composition, Sequence, Still, useCurrentFrame } from "remotion";
import { Pass, Effect } from "postprocessing";
import "@fontsource/baloo-2/800.css";
import { InkPass } from "./videos/payung/ink";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/payung/Bridge";
import { ThumbTitle } from "./videos/payung/Thumbnail";
import { CHIPS } from "./videos/payung/story";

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
        // hook title at FULL opacity from frame 0 (no fade-in: the first frame must already
        // carry the hook); only the last 8 frames fade out into the next beat
        <div style={{ position: "absolute", inset: 0, opacity: Math.max(0, Math.min(1, (hb - f) / 8)) }}>
          <ThumbTitle title="PAYUNG SELALU|KETINGGALAN?!" hot={["KETINGGALAN"]} top />
        </div>
      )}
      {/* shot 3: capsule in the raised hand (screen ~x640 y820 after the lower-look reframe);
          chip upper-left, clear of her face */}
      <Chip text="SEGENGAMMAN" window={CHIPS.segenggaman} left={48} top={520} width={452} fontSize={58}
        arrow={{ x1: 462, y1: 640, x2: 640, y2: 815 }} />
      {/* shot 3 click + into shot 4: arrow to the canopy apex (screen ~x650 y445) */}
      <Chip text="KLIK, LANGSUNG KEBUKA" window={CHIPS.klik} left={140} top={210} width={800} fontSize={64}
        arrow={{ x1: 545, y1: 340, x2: 650, y2: 445 }} bg="#7FE3D4" />
      {/* shot 6 hero: arrow to the canopy apex (screen ~x650 y685) */}
      <Chip text="PILIH VARIAN OTOMATIS YA" window={CHIPS.varian} left={110} top={252} width={860} fontSize={62}
        arrow={{ x1: 540, y1: 382, x2: 650, y2: 668 }} />
    </AbsoluteFill>
  );
};

const PayungShort: React.FC<{ captions?: boolean }> = ({ captions = true }) => (
  <AbsoluteFill>
    <BridgeShort captions={captions} />
    <Overlay />
  </AbsoluteFill>
);

/** cover: frame 1355 (shot 6 frontal question beat, laugh under the open umbrella, canopy apex
 *  clear of the title) shifted to frame 0 + ThumbTitle.
 *  hot is ["KEBUKA"] without "!": Thumbnail.tsx strips punctuation before matching the hot set. */
const PayungCover: React.FC = () => (
  <AbsoluteFill>
    <Sequence from={-1355}>
      <BridgeShort captions={false} />
    </Sequence>
    <ThumbTitle title="KLIK LANGSUNG|KEBUKA!" hot={["KEBUKA"]} top />
  </AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    <Composition id="Payung" component={PayungShort} durationInFrames={BRIDGE_FRAMES}
      fps={30} width={1080} height={1920} defaultProps={{ captions: true }} />
    <Still id="PayungCover" component={PayungCover} width={1080} height={1920} />
  </>
);
