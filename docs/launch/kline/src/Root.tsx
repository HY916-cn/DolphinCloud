import {Composition} from 'remotion';
import {KLine} from './KLine';
import {defaultParams} from './scene';

export const FPS = 25;
export const SECONDS = 27;

// 样片 1920×1080；成片 3840×2160。两者画面完全相同，像素尺寸按高度等比放大。
export const Root = () => (
  <>
    <Composition
      id="KLine"
      component={KLine}
      durationInFrames={FPS * SECONDS}
      fps={FPS}
      width={1920}
      height={1080}
      defaultProps={defaultParams}
    />
    <Composition
      id="KLine4K"
      component={KLine}
      durationInFrames={FPS * SECONDS}
      fps={FPS}
      width={3840}
      height={2160}
      defaultProps={defaultParams}
    />
  </>
);
