import React from 'react';
import {Composition, Still} from 'remotion';
import {DURATION_FRAMES, FPS, SapiZebra} from './videos/sapi/Sapi';

export const Root: React.FC = () => (
  <>
    <Composition
      id="SapiZebra"
      component={SapiZebra}
      durationInFrames={DURATION_FRAMES}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{captions: true}}
    />
    <Still
      id="SapiZebraCover"
      component={SapiZebra}
      width={1080}
      height={1920}
      defaultProps={{captions: false, cover: true}}
    />
  </>
);
