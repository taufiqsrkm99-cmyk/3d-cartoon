import React from 'react';
import {Composition, Still} from 'remotion';
import {DURATION_FRAMES, FPS, Hajatan} from './videos/hajatan/Hajatan';

export const Root: React.FC = () => (
  <>
    <Composition
      id="HajatanSarolangun"
      component={Hajatan}
      durationInFrames={DURATION_FRAMES}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{captions: true}}
    />
    <Still
      id="HajatanCover"
      component={Hajatan}
      width={1080}
      height={1920}
      defaultProps={{captions: false, cover: true}}
    />
  </>
);
