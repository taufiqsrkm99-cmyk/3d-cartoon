import React from "react";
import { AbsoluteFill, Composition, Sequence, Still } from "remotion";
import { Pass, Effect } from "postprocessing";
import { InkPass } from "./videos/victor/ink";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/victor/Bridge";
import { BridgeThumb, ThumbTitle } from "./videos/victor/Thumbnail";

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

/** cover: Victor menerima koper uang di hotel, Eiffel di jendela (frame ~70) */
const VictorCover: React.FC = () => (
  <AbsoluteFill>
    <div style={{ position: "absolute", inset: 0, transform: "scale(1.3)", transformOrigin: "42% 68%" }}>
      <Sequence from={-70}>
        <BridgeShort captions={false} />
      </Sequence>
    </div>
    <ThumbTitle title="EIFFEL|DIJUAL?!" hot={["EIFFEL"]} top />
  </AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    <Composition id="VictorLustig" component={BridgeShort} durationInFrames={BRIDGE_FRAMES}
      fps={30} width={1080} height={1920} defaultProps={{ captions: true }} />
    <Still id="VictorThumb" component={BridgeThumb} width={1080} height={1920}
      defaultProps={{ frame: 70, title: "EIFFEL|DIJUAL?!", hot: ["EIFFEL"], top: true }} />
    <Still id="VictorCover" component={VictorCover} width={1080} height={1920} />
  </>
);
