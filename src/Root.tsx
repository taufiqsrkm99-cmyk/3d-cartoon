import React from "react";
import { AbsoluteFill, Composition, Sequence, Still } from "remotion";
import { Pass, Effect } from "postprocessing";
import { InkPass } from "./videos/ombak/ink";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/ombak/Bridge";
import { BridgeThumb, ThumbTitle } from "./videos/ombak/Thumbnail";

// R3F applies the `dispose={null}` prop of <primitive> as a plain assignment
// (instance.dispose = null), shadowing the prototype method. Bridge's unmount
// cleanup then dies with "fx.ink.dispose is not a function" at the first
// crossfade end (frame 318, shot 2 -> 3). Guard Pass/Effect dispose against
// null assignment so the template engine (verbatim) keeps working unchanged.
for (const proto of [InkPass.prototype, Pass.prototype, Effect.prototype]) {
  let impl = proto.dispose;
  Object.defineProperty(proto, "dispose", {
    configurable: true,
    get() { return impl; },
    set(v: unknown) { if (typeof v === "function") impl = v as typeof impl; },
  });
}

/** cover: surfer peak frame (2180) shifted to frame 0 + template ThumbTitle (Thumbnail.tsx verbatim) */
const OmbakCover: React.FC = () => (
  <AbsoluteFill>
    <Sequence from={-2180}>
      <BridgeShort captions={false} />
    </Sequence>
    <ThumbTitle title="OMBAK LARI|KE SUNGAI" hot={["SUNGAI"]} top />
  </AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    <Composition id="OmbakBono" component={BridgeShort} durationInFrames={BRIDGE_FRAMES}
      fps={30} width={1080} height={1920} defaultProps={{ captions: true }} />
    <Still id="OmbakThumb" component={BridgeThumb} width={1080} height={1920}
      defaultProps={{ frame: 2180, title: "OMBAK LARI|KE SUNGAI", hot: ["SUNGAI"], top: true }} />
    <Still id="OmbakCover" component={OmbakCover} width={1080} height={1920} />
  </>
);
