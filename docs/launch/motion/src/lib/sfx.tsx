// 音效：只在动作发生的那一帧响。文件来自 docs/launch/sfx（CC0，来源见那里的 README），复制在 public/sfx。
// 默认音量让成片峰值约 −8～−12 dBFS（单声道文件放进立体声成片，每声道约低 3 dB），压在音乐和台词下面。

import {Html5Audio, Sequence, staticFile, useVideoConfig} from 'remotion';

const VOLUME = {
  coin: 0.9,
  'coin-slot': 0.85,
  tick: 0.9,
  unlock: 0.9,
  tear: 0.8,
  error: 0.9,
  success: 0.9,
  swish: 0.9,
} as const;

export type SfxName = keyof typeof VOLUME;

/** 在第 at 秒播放一个音效 */
export const Sfx = ({name, at, volume}: {name: SfxName; at: number; volume?: number}) => {
  const {fps} = useVideoConfig();
  return (
    <Sequence from={Math.round(at * fps)} layout="none" name={`sfx ${name}`}>
      <Html5Audio src={staticFile(`sfx/${name}.wav`)} volume={volume ?? VOLUME[name]} />
    </Sequence>
  );
};
