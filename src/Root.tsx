import React from "react";
import { AbsoluteFill, Composition, Sequence, Still } from "remotion";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/ombak/Bridge";
import { BridgeThumb, ThumbTitle } from "./videos/ombak/Thumbnail";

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
