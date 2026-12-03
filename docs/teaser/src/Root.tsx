import React from 'react';
import {Composition} from 'remotion';
import {BARS_1_TO_14_FRAMES, FPS} from './beat';
import {Bars1To14, Bars1To14Props} from './Bars1To14';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Bars1To14"
        component={Bars1To14}
        durationInFrames={BARS_1_TO_14_FRAMES}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{} satisfies Bars1To14Props}
      />
      <Composition
        id="Bars1To14-4K"
        component={Bars1To14}
        durationInFrames={BARS_1_TO_14_FRAMES}
        fps={FPS}
        width={3840}
        height={2160}
        defaultProps={{} satisfies Bars1To14Props}
      />
    </>
  );
};
