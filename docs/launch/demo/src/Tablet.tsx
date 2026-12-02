import {AbsoluteFill, Easing, interpolate, OffthreadVideo, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

export type Tap = {t: number; x: number; y: number};
export type Clip = {width: number; height: number; seconds: number; taps: Tap[]};
export type Props = {name: string; clip?: Clip};

// 设计系统的海豚蓝
const DOLPHIN = '#1f5ff5';


// 平板：屏幕宽 1300（画布 1920×1080 下），黑色边框 26，铝制侧边由多层叠出厚度。
const SCREEN_W = 1300;
const BEZEL = 26;
const RADIUS = 58;
const DEPTH = 14;

const ease = Easing.bezier(0.45, 0, 0.25, 1);
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// 镜头跟随点击：每次点击前 0.9 秒起，焦点平滑移到点击处；第一次点击前停在画面中央。
function focusAt(t: number, taps: Tap[], w: number, h: number) {
  let x = w / 2;
  let y = h / 2;
  for (const tap of taps) {
    const k = interpolate(t, [tap.t - 0.9, tap.t - 0.1], [0, 1], {...clamp, easing: ease});
    x += (tap.x - x) * k;
    y += (tap.y - y) * k;
  }
  return {x, y};
}

function TapMark({tap, t, scale}: {tap: Tap; t: number; scale: number}) {
  const age = t - tap.t;
  if (age < -0.15 || age > 0.75) return null;
  // 手指落下：圆点从稍大压到原大；随后一圈波纹扩散淡出。
  const press = interpolate(age, [-0.15, 0], [1.35, 1], {...clamp, easing: Easing.out(Easing.cubic)});
  const dotOpacity = interpolate(age, [-0.15, -0.05, 0.3, 0.55], [0, 1, 1, 0], clamp);
  const ring = interpolate(age, [0, 0.6], [1, 2.6], {...clamp, easing: Easing.out(Easing.cubic)});
  const ringOpacity = interpolate(age, [0, 0.08, 0.6], [0, 0.85, 0], clamp);
  const d = 56 * scale;
  const base = {position: 'absolute', left: tap.x * scale - d / 2, top: tap.y * scale - d / 2, width: d, height: d, borderRadius: '50%'} as const;
  return (
    <>
      <div style={{...base, border: `${3 * scale}px solid ${DOLPHIN}`, transform: `scale(${ring})`, opacity: ringOpacity}} />
      <div
        style={{
          ...base,
          background: 'rgba(31, 95, 245, 0.28)',
          border: `${3 * scale}px solid rgba(255, 255, 255, 0.95)`,
          boxShadow: `0 ${4 * scale}px ${14 * scale}px rgba(19, 40, 92, 0.35)`,
          transform: `scale(${press})`,
          opacity: dotOpacity,
        }}
      />
    </>
  );
}

export const Tablet = ({name, clip}: Props) => {
  const frame = useCurrentFrame();
  const {fps, height, durationInFrames} = useVideoConfig();
  if (!clip) return null;
  const t = frame / fps;
  const end = durationInFrames / fps;
  const k = height / 1080; // 4K 时整体放大
  const s = SCREEN_W / clip.width; // 页面 CSS 像素 → 屏幕像素
  const screenH = clip.height * s;
  const bodyW = SCREEN_W + BEZEL * 2;
  const bodyH = screenH + BEZEL * 2;

  // 入场：从斜下方翻转浮起；结束前 1.2 秒退回全景。
  const enter = spring({frame, fps, config: {damping: 16, mass: 1.1, stiffness: 70}});
  const outro = interpolate(t, [end - 1.4, end - 0.2], [0, 1], {...clamp, easing: ease});
  // 全程缓慢转动，保持立体感。
  const drift = interpolate(t, [0, end], [0, 1], {easing: ease});
  const rx = interpolate(enter, [0, 1], [34, 9]) - 3 * drift;
  const ry = interpolate(enter, [0, 1], [-38, -13]) + 20 * drift;
  const rz = interpolate(enter, [0, 1], [6, 0]);

  // 推近：开始操作后放大并让点击处靠近画面中央，结尾回到全景。
  const firstTap = clip.taps[0]?.t ?? end;
  const zoomIn = interpolate(t, [firstTap - 1.2, firstTap - 0.2], [0, 1], {...clamp, easing: ease}) * (1 - outro);
  const focus = focusAt(t, clip.taps, clip.width, clip.height);
  const zoom = interpolate(enter, [0, 1], [0.62, 0.86]) + 0.2 * zoomIn;
  const fx = (focus.x - clip.width / 2) * s * 0.55 * zoomIn;
  const fy = (focus.y - clip.height / 2) * s * 0.55 * zoomIn;
  const lift = interpolate(enter, [0, 1], [260, 0]);

  // 屏幕反光随转角移动。
  const glare = 30 + ry * 1.6;

  return (
    <AbsoluteFill style={{background: `radial-gradient(120% 90% at 50% 35%, #f6f9ff 0%, #e4ecff 55%, #cfdcfb 100%)`, overflow: 'hidden'}}>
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
              transform: `translate3d(${-fx * zoom}px, ${lift - fy * zoom}px, 0) scale(${zoom}) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`,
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
