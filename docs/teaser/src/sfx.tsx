import React from 'react';
import {Audio, Sequence, staticFile} from 'remotion';
import {beat125} from './beat';

export type SfxName =
  | 'paper'
  | 'chime'
  | 'whoosh'
  | 'sub-drop'
  | 'tap'
  | 'tick'
  | 'success'
  | 'snare-cut';

const DEFAULT_VOL: Record<SfxName, number> = {
  paper: 0.55,
  chime: 0.5,
  whoosh: 0.45,
  'sub-drop': 0.75,
  tap: 0.48,
  tick: 0.32,
  success: 0.58,
  'snare-cut': 0.62,
};

export const Cue: React.FC<{
  sound: SfxName;
  atFrame: number;
  volume?: number;
}> = ({sound, atFrame, volume}) => (
  <Sequence from={Math.max(0, Math.round(atFrame))} layout="none">
    <Audio
      src={staticFile(`sfx/${sound}.wav`)}
      volume={volume ?? DEFAULT_VOL[sound]}
    />
  </Sequence>
);

/**
 * Frame-accurate sound cues for Bars 1–14 (0..672 frames @ 25fps, 125 BPM).
 * Every cue aligns strictly with the beat grid in SHOOTING-SCRIPT.md.
 */
export const Bars1To14Audio: React.FC<{musicSrc?: string}> = ({musicSrc}) => {
  const tickFramesBar6To7 = [252, 264, 276]; // Bar 6 Beats 2, 3, 4
  const rollFramesBar9 = [404, 406, 408]; // Bar 9 Beat 3 stock countdown
  const rollFramesBar11 = [492, 496, 500, 504, 508, 512, 516]; // Bar 11 Beats 2–4 balance roll -> 1,280 HTB

  return (
    <>
      {musicSrc ? (
        <Sequence from={0} durationInFrames={beat125(14, 4)} layout="none">
          <Audio src={staticFile(musicSrc)} volume={0.85} />
        </Sequence>
      ) : null}

      {/* 一 · 序幕 (Bars 1–4) */}
      <Cue sound="paper" atFrame={beat125(1, 1)} volume={0.5} />
      <Cue sound="chime" atFrame={beat125(3, 1)} />
      <Cue sound="whoosh" atFrame={beat125(3, 2)} volume={0.42} />
      <Cue sound="whoosh" atFrame={beat125(3, 3)} volume={0.48} />
      <Cue sound="whoosh" atFrame={beat125(3, 4)} volume={0.55} />
      <Cue sound="sub-drop" atFrame={beat125(4, 4)} />

      {/* 二 · 柜台与账户 (Bars 5–14) */}
      {/* Bar 5: 字卡 */}
      <Cue sound="whoosh" atFrame={beat125(5, 1)} />
      <Cue sound="tap" atFrame={beat125(5, 3)} volume={0.35} />

      {/* Bars 6–7: 存款微距演示 */}
      {tickFramesBar6To7.map((f) => (
        <Cue key={`dep-${f}`} sound="tap" atFrame={f} volume={0.44} />
      ))}
      <Cue sound="tap" atFrame={beat125(7, 1)} volume={0.58} />
      <Cue sound="success" atFrame={beat125(7, 2)} />

      {/* Bars 8–9: 取款配钞 + 文创兑换 */}
      <Cue sound="whoosh" atFrame={beat125(8, 1)} volume={0.38} />
      <Cue sound="tap" atFrame={beat125(8, 2)} volume={0.4} />
      <Cue sound="tap" atFrame={beat125(8, 3)} volume={0.4} />
      <Cue sound="tap" atFrame={beat125(9, 2)} volume={0.5} />
      {rollFramesBar9.map((f) => (
        <Cue key={`stk-${f}`} sound="tick" atFrame={f} volume={0.36} />
      ))}

      {/* Bar 10: 字卡 */}
      <Cue sound="whoosh" atFrame={beat125(10, 1)} />
      <Cue sound="tap" atFrame={beat125(10, 3)} volume={0.35} />

      {/* Bars 11–12: 多端同屏 + 四色标签一拍一色 */}
      <Cue sound="whoosh" atFrame={beat125(11, 1)} />
      {rollFramesBar11.map((f, idx) => (
        <Cue
          key={`bal-${f}`}
          sound="tick"
          atFrame={f}
          volume={idx === rollFramesBar11.length - 1 ? 0.5 : 0.28}
        />
      ))}
      <Cue sound="tap" atFrame={beat125(12, 1)} volume={0.44} />
      <Cue sound="tap" atFrame={beat125(12, 2)} volume={0.44} />
      <Cue sound="tap" atFrame={beat125(12, 3)} volume={0.44} />
      <Cue sound="tap" atFrame={beat125(12, 4)} volume={0.48} />

      {/* Bars 13–14: 存折版翻开 + 三行流水逐拍打印 + 第4拍军鼓收拍 */}
      <Cue sound="whoosh" atFrame={beat125(13, 1)} volume={0.4} />
      <Cue sound="paper" atFrame={beat125(13, 3)} volume={0.62} />
      <Cue sound="tap" atFrame={beat125(14, 1)} volume={0.4} />
      <Cue sound="tap" atFrame={beat125(14, 2)} volume={0.4} />
      <Cue sound="tap" atFrame={beat125(14, 3)} volume={0.44} />
      <Cue sound="snare-cut" atFrame={beat125(14, 4)} />
    </>
  );
};
