import React from 'react';
import {Composition, Still} from 'remotion';
import {DURATION_FRAMES, FPS, HujanEs} from './videos/hujan/Hujan';

export const Root: React.FC = () => (
  <>
    <Composition
      id="HujanEsMalang"
      component={HujanEs}
      durationInFrames={DURATION_FRAMES}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{captions: true}}
    />
    <Still
      id="HujanEsCover"
      component={HujanEs}
      width={1080}
      height={1920}
      defaultProps={{captions: false, cover: true}}
    />
  </>
);
