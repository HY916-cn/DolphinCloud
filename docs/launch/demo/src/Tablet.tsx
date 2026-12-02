import {AbsoluteFill, Audio, interpolate, Sequence, OffthreadVideo, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

export type Tap = {t: number; x: number; y: number};
export type Swipe = {t: number; seconds: number; x: number; y0: number; y1: number};
export type Cue = {t: number; sound: 'key' | 'success' | 'error'};
export type Clip = {width: number; height: number; seconds: number; taps: Tap[]; swipes?: Swipe[]; cues?: Cue[]};
export type Props = {name: string; clip?: Clip};



// 平板：屏幕宽 1300（画布 1920×1080 下），黑色边框 26，铝制侧边由多层叠出厚度。
const SCREEN_W = 1300;
const BEZEL = 26;
const RADIUS = 58;
const DEPTH = 14;

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// 触点：像 iOS 录屏的触点，一个灰色半透明圆点。点击时轻轻出现、停留片刻后淡出；滑动时随手指移动。
function Touch({x, y, opacity, size, scale}: {x: number; y: number; opacity: number; size: number; scale: number}) {
  const d = 46 * scale;
  return (
    <div
      style={{
        position: 'absolute',
        left: x * scale - d / 2,
        top: y * scale - d / 2,
        width: d,
        height: d,
        borderRadius: '50%',
        background: 'rgba(60, 66, 80, 0.32)',
        border: `${1.5 * scale}px solid rgba(255, 255, 255, 0.75)`,
        transform: `scale(${size})`,
        opacity,
      }}
    />
  );
}

function TapMark({tap, t, scale}: {tap: Tap; t: number; scale: number}) {
  const age = t - tap.t;
  if (age < -0.08 || age > 0.5) return null;
  const opacity = interpolate(age, [-0.08, 0, 0.22, 0.5], [0, 1, 1, 0], clamp);
  const size = interpolate(age, [-0.08, 0, 0.5], [0.85, 1, 1.08], clamp);
  return <Touch x={tap.x} y={tap.y} opacity={opacity} size={size} scale={scale} />;
}

// 滑动：手指先按下 0.12 秒，跟随页面滚动的缓动移动，抬起后淡出。
function SwipeMark({swipe, t, scale}: {swipe: Swipe; t: number; scale: number}) {
  const age = t - swipe.t;
  if (age < -0.2 || age > swipe.seconds + 0.3) return null;
  const k = interpolate(age, [0, swipe.seconds], [0, 1], clamp);
  const eased = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
  const opacity = interpolate(age, [-0.2, -0.08, swipe.seconds, swipe.seconds + 0.3], [0, 1, 1, 0], clamp);
  return <Touch x={swipe.x} y={swipe.y0 + (swipe.y1 - swipe.y0) * eased} opacity={opacity} size={1} scale={scale} />;
}

// 音效（docs/launch/sfx，CC0）：点击“嗒”、按键、办理成功提示音、不能办理的低提示音。音量压低，留给音乐和台词。
const VOLUME = {tap: 0.8, key: 0.9, success: 0.7, error: 0.6} as const;
function Sfx({t, sound, fps}: {t: number; sound: keyof typeof VOLUME; fps: number}) {
  return (
    <Sequence from={Math.max(0, Math.round(t * fps))} layout="none">
      <Audio src={staticFile(`sfx/${sound}.wav`)} volume={VOLUME[sound]} />
    </Sequence>
  );
}

export const Tablet = ({name, clip}: Props) => {
  const frame = useCurrentFrame();
  const {fps, height} = useVideoConfig();
  if (!clip) return null;
  const t = frame / fps;
  const k = height / 1080; // 4K 时整体放大
  const s = SCREEN_W / clip.width; // 页面 CSS 像素 → 屏幕像素
  const screenH = clip.height * s;
  const bodyW = SCREEN_W + BEZEL * 2;
  const bodyH = screenH + BEZEL * 2;

  // 入场：从斜下方翻转浮起，随后静止，保持略微倾斜的立体角度。
  const enter = spring({frame, fps, config: {damping: 18, mass: 1.1, stiffness: 70}});
  const rx = interpolate(enter, [0, 1], [34, 7]);
  const ry = interpolate(enter, [0, 1], [-38, -9]);
  const rz = interpolate(enter, [0, 1], [6, 0]);
  const zoom = interpolate(enter, [0, 1], [0.62, 0.9]);
  const lift = interpolate(enter, [0, 1], [260, 0]);

  // 屏幕反光随转角移动。
  const glare = 30 + ry * 1.6;

  return (
    <AbsoluteFill style={{background: `radial-gradient(120% 90% at 50% 35%, #f6f9ff 0%, #e4ecff 55%, #cfdcfb 100%)`, overflow: 'hidden'}}>
      {clip.taps.map((tap, i) => (
        <Sfx key={`tap${i}`} t={tap.t} sound="tap" fps={fps} />
      ))}
      {(clip.cues ?? []).map((cue, i) => (
        <Sfx key={`cue${i}`} t={cue.t} sound={cue.sound} fps={fps} />
      ))}
      <AbsoluteFill style={{transform: `scale(${k})`, transformOrigin: '0 0', width: 1920, height: 1080}}>
        <div style={{position: 'absolute', inset: 0, perspective: 2200, perspectiveOrigin: '50% 40%'}}>
          <div
            style={{
              position: 'absolute',
              left: 960 - bodyW / 2,
              top: 540 - bodyH / 2,
              width: bodyW,
              height: bodyH,
              transformStyle: 'preserve-3d',
              transform: `translate3d(0, ${lift}px, 0) scale(${zoom}) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`,
              opacity: interpolate(frame, [0, 8], [0, 1], clamp),
            }}
          >
            {/* 投影 */}
            <div
              style={{
                position: 'absolute',
                inset: 40,
                borderRadius: RADIUS,
                background: 'rgba(19, 40, 92, 0.45)',
                filter: 'blur(46px)',
                transform: `translateZ(${-DEPTH - 90}px) translateY(40px)`,
              }}
            />
            {/* 侧边厚度 */}
            {Array.from({length: DEPTH}, (_, i) => (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: RADIUS,
                  background: i === DEPTH - 1 ? '#8e96a6' : `hsl(222, 10%, ${78 - i * 1.6}%)`,
                  transform: `translateZ(${-(i + 1)}px)`,
                }}
              />
            ))}
            {/* 机身正面与边框 */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: RADIUS,
                background: '#0c0f16',
                boxShadow: 'inset 0 0 0 2px #3a4152, inset 0 0 0 4px #10131b',
              }}
            />
            {/* 前置摄像头 */}
            <div style={{position: 'absolute', left: bodyW / 2 - 5, top: BEZEL / 2 - 5, width: 10, height: 10, borderRadius: 5, background: '#1d2433', boxShadow: 'inset 0 0 0 2px #2c3547'}} />
            {/* 屏幕 */}
            <div
              style={{
                position: 'absolute',
                left: BEZEL,
                top: BEZEL,
                width: SCREEN_W,
                height: screenH,
                borderRadius: RADIUS - BEZEL + 6,
                overflow: 'hidden',
                transform: 'translateZ(0.5px)',
                background: '#fff',
              }}
            >
              <OffthreadVideo src={staticFile(`${name}.mp4`)} muted style={{width: '100%', height: '100%', display: 'block'}} />
              {clip.taps.map((tap, i) => (
                <TapMark key={i} tap={tap} t={t} scale={s} />
              ))}
              {(clip.swipes ?? []).map((swipe, i) => (
                <SwipeMark key={i} swipe={swipe} t={t} scale={s} />
              ))}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: `linear-gradient(115deg, rgba(255,255,255,0) ${glare}%, rgba(255,255,255,0.10) ${glare + 8}%, rgba(255,255,255,0) ${glare + 22}%)`,
                }}
              />
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
