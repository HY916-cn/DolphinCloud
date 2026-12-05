import '@fontsource-variable/noto-sans-sc/wght.css';
import '@fontsource-variable/nunito-sans/wght.css';
import React from 'react';
import { AbsoluteFill, Composition, continueRender, delayRender, Sequence } from 'remotion';
import { Credits } from './concepts';
import { Teaser } from './Teaser';
import { END, FPS, H, TOTAL, W } from './time';

// Every glyph on screen, so the font subsets load before a frame is taken.
const TEXT = '—↑→↓−✓✗。一上不业个乐云亮件仿会传余作你信借兑入全冬冲准凭出分切创利制办功务动匿即发取只可台同名后员周在多大好姓子存季学孩宇守定实对将就屏工己已币布师常平序库度异式张当录得德快总息户手扣折护抬换排控推揭操攒支改数文日时明晓智月有期李来板柜查校核格榜款正步段每水永汇活流海涂源漂灏点率王班理生用由留痕登的目看真着秒秩笔算管纸线经结翻老能脚自营藏行表见视角警豚财账贴贷跟轧输还进远透都配钞钱银锁错长间队防陈随难靠面预频额风黄，～';
const fontsReady = delayRender('fonts');
Promise.all(['800', '700', '600'].flatMap((w) => [
  document.fonts.load(`${w} 100px "Noto Sans SC Variable"`, TEXT),
  document.fonts.load(`${w} 100px "Nunito Sans Variable"`, '0123456789?·%.,HTB'),
])).then(() => continueRender(fontsReady));

// The closing credits on their own, silent, for reuse after other films: the teaser's frames END → TOTAL on a solid ground.
const Outro: React.FC = () => (
  <AbsoluteFill style={{ background: '#f5f2eb' }}><Sequence from={-END}><Credits /></Sequence></AbsoluteFill>
);

export const Root: React.FC = () => (
  <>
    <Composition id="Teaser" component={Teaser} durationInFrames={TOTAL} fps={FPS} width={W} height={H} />
    <Composition id="Outro" component={Outro} durationInFrames={TOTAL - Math.round(END)} fps={FPS} width={W} height={H} />
  </>
);
