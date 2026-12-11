import React from "react";
import { AbsoluteFill, Composition, Sequence, Still } from "remotion";
import { Pass, Effect } from "postprocessing";
import { InkPass } from "./videos/oyen/ink";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/oyen/Bridge";
import { BridgeThumb, ThumbTitle } from "./videos/oyen/Thumbnail";

// Guard from Ombak Bono lesson: R3F applies `dispose={null}` as plain assignment,
// shadowing prototype dispose; Bridge cleanup then dies at first crossfade end.
for (const proto of [InkPass.prototype, Pass.prototype, Effect.prototype]) {
  let impl = proto.dispose;
  Object.defineProperty(proto, "dispose", {
    configurable: true,
    get() { return impl; },
    set(v: unknown) { if (typeof v === "function") impl = v as typeof impl; },
  });
}

/** cover: Oyen caught by the fallen pot (frame ~1930) + template ThumbTitle */
const OyenCover: React.FC = () => (
  <AbsoluteFill>
    <div style={{ position: "absolute", inset: 0, transform: "scale(1.38)", transformOrigin: "38% 72%" }}>
      <Sequence from={-1960}>
        <BridgeShort captions={false} />
      </Sequence>
    </div>
    <ThumbTitle title="OREN|LAGI?!" hot={["OREN"]} top />
  </AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    <Composition id="KucingOren" component={BridgeShort} durationInFrames={BRIDGE_FRAMES}
      fps={30} width={1080} height={1920} defaultProps={{ captions: true }} />
    <Still id="OyenThumb" component={BridgeThumb} width={1080} height={1920}
      defaultProps={{ frame: 1960, title: "OREN|LAGI?!", hot: ["OREN"], top: true }} />
    <Still id="OyenCover" component={OyenCover} width={1080} height={1920} />
  </>
);
