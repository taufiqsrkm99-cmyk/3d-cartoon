import React from "react";
import { Composition, Still } from "remotion";
import { KalapShort, KalapCover } from "./videos/kalap/Kalap";
import { TOTAL, FPS } from "./videos/kalap/scene";

export const Root: React.FC = () => (
  <>
    <Composition id="Kalap1212" component={KalapShort} durationInFrames={TOTAL}
      fps={FPS} width={1080} height={1920} defaultProps={{ captions: true }} />
    <Still id="KalapCover" component={KalapCover} width={1080} height={1920}
      defaultProps={{ frame: 645 }} />
  </>
);
