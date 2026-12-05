import '@fontsource-variable/noto-sans-sc/wght.css';
import '@fontsource-variable/nunito-sans/wght.css';
import React from 'react';
import { Composition, continueRender, delayRender } from 'remotion';
import { Teaser } from './Teaser';
import { FPS, H, TOTAL, W } from './time';

// Every glyph on screen, so the font subsets load before a frame is taken.
const TEXT = '你好，海豚云。柜台办理快得漂亮你的账户随时在线不用登录抬手即用存进来的钱会自己生长守信有分借钱有数看得见的秩序看不见的守护还有一个功能即将揭晓12月21日冬季发布会·正式上线学段匿名排名当班面额轧账多角同机切换批量导入开户操作审计日志学期完整结转视频制作黄灏宇×?';
const fontsReady = delayRender('fonts');
Promise.all(['800', '700', '600'].flatMap((w) => [
  document.fonts.load(`${w} 100px "Noto Sans SC Variable"`, TEXT),
  document.fonts.load(`${w} 100px "Nunito Sans Variable"`, '0123456789?·'),
])).then(() => continueRender(fontsReady));

export const Root: React.FC = () => (
  <Composition id="Teaser" component={Teaser} durationInFrames={TOTAL} fps={FPS} width={W} height={H} />
);
