import React from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {beat125, beatPulse, beatSpring, buttonPressDepth, CLAMP} from './beat';
import {Icon, Notice, type IconName} from './dc-ui';
import {SplitTitleCard} from './SplitTitleCard';
import {COLORS} from './tokens';

const TouchDot: React.FC<{x: number; y: number; hitFrame: number}> = ({
  x,
  y,
  hitFrame,
}) => {
  const frame = useCurrentFrame();
  const dt = frame - hitFrame;
  if (dt < -2 || dt > 10) return null;
  const opacity = interpolate(dt, [-2, 0, 4, 10], [0, 0.95, 0.78, 0], CLAMP);
  const scale = interpolate(dt, [-2, 0, 10], [0.78, 1, 1.4], CLAMP);
  return (
    <div
      style={{
        position: 'absolute',
        left: x - 24,
        top: y - 24,
        width: 48,
        height: 48,
        borderRadius: '50%',
        background: 'rgba(60, 66, 80, 0.30)',
        border: '2px solid rgba(255, 255, 255, 0.88)',
        transform: `scale(${scale})`,
        opacity,
        pointerEvents: 'none',
        zIndex: 50,
      }}
    />
  );
};

const BUSINESSES: [string, IconName, string][] = [
  ['deposit', 'deposit', '存款'],
  ['withdraw', 'withdraw', '取款'],
  ['shop', 'exchange', '兑换'],
  ['loan', 'loan', '贷款'],
  ['term', 'savings', '定期'],
  ['query', 'query', '查询'],
];

const NAV_ITEMS: [IconName, string, boolean][] = [
  ['coin', '办理', true],
  ['passbook', '今日业务', false],
  ['calendar', '考勤', false],
  ['me', '我的', false],
];

/**
 * Bars 5–9 (frames 192..432):
 * Renders the genuine CounterServicePage (`dc-app` / `dc-shell` / `dc-person` / `dc-seg` /
 * `dc-split` / `dc-denoms` / `dc-tiles` / `dc-actions`) extracted straight from
 * `client/src/app/counter/index.tsx` & `client/src/components/Business.tsx`, styled by `bundle.css`.
 */
export const Act2Counter: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame < beat125(5, 1) || frame >= beat125(10, 1)) return null;

  // Bar 5 (192..240): Split Title Card
  if (frame < beat125(6, 1)) {
    return (
      <SplitTitleCard
        first="柜台办理，"
        second="快得漂亮。"
        startFrame={beat125(5, 1)}
        accentFrame={beat125(5, 3)}
        endFrame={beat125(6, 1)}
      />
    );
  }

  const fBar6 = beat125(6, 1); // 240
  const fDep10 = beat125(6, 2); // 252
  const fDep5 = beat125(6, 3); // 264
  const fDep2 = beat125(6, 4); // 276
  const fConfirmPress = beat125(7, 1); // 288
  const fSuccessPop = beat125(7, 2); // 300
  const fWithdraw = beat125(8, 1); // 336
  const fPlanA = beat125(8, 2); // 348
  const fPlanB = beat125(8, 3); // 360
  const fExchange = beat125(9, 1); // 384
  const fPickDoll = beat125(9, 2); // 396
  const fStockDec = beat125(9, 3); // 408

  const current: 'deposit' | 'withdraw' | 'shop' =
    frame < fWithdraw ? 'deposit' : frame < fExchange ? 'withdraw' : 'shop';

  // Camera & 3D device posture
  const enterP = beatSpring(frame, fBar6, {leadFrames: 2, stiffness: 175, damping: 18});
  const panW = beatSpring(frame, fWithdraw, {leadFrames: 3, stiffness: 180, damping: 19});
  const exchP =
    frame >= fExchange - 2
      ? beatSpring(frame, fExchange, {leadFrames: 2, stiffness: 230, damping: 18})
      : 0;

  const rotX = frame >= fExchange ? interpolate(exchP, [0, 1], [11, 7]) : interpolate(panW, [0, 1], [9, 7]);
  const rotY = frame >= fExchange ? interpolate(exchP, [0, 1], [10, 5]) : interpolate(panW, [0, 1], [-8, 6]);
  const devScale = interpolate(enterP, [0, 1], [0.92, 1.12]);
  const devY = interpolate(enterP, [0, 1], [72, 0]);

  // --- Deposit state (Bars 6–7) ---
  const deposited = frame >= fSuccessPop && current === 'deposit';
  const c10 = !deposited && frame >= fDep10 ? 2 : 0;
  const c5 = !deposited && frame >= fDep5 ? 1 : 0;
  const c2 = !deposited && frame >= fDep2 ? 1 : 0;
  const depCounts: Record<number, number> = {1: 0, 2: c2, 5: c5, 10: c10};
  const depAmount = c10 * 10 + c5 * 5 + c2 * 2; // 0 -> 20 -> 25 -> 27
  const depDetail = [
    c10 ? `10 元 × ${c10} 张` : '',
    c5 ? `5 元 × ${c5} 张` : '',
    c2 ? `2 元 × ${c2} 张` : '',
  ]
    .filter(Boolean)
    .join('、');
  const pressDepth = buttonPressDepth(frame, fConfirmPress);
  const studentBalance = frame >= fSuccessPop ? 125 : 98;

  // --- Withdraw state (Bar 8) ---
  const withdrawAmt = 28;
  const payoutCounts: Record<number, {n: number; box: number; ready: boolean}> = {
    1: {n: 1, box: 20, ready: frame >= fPlanB},
    2: {n: 1, box: 15, ready: frame >= fPlanB},
    5: {n: 1, box: 8, ready: frame >= fPlanA},
    10: {n: 2, box: 12, ready: frame >= fPlanA},
  };

  // --- Shop/Exchange state (Bar 9) ---
  const pickedDoll = frame >= fPickDoll;
  const exchangedDoll = frame >= fStockDec;
  const products = [
    {
      id: 'doll',
      name: '海豚玩偶',
      price: 50,
      stock: exchangedDoll ? 15 : 16,
      useLogo: true,
    },
    {id: 'bookmark', name: '海豚书签', price: 8, stock: 24, useLogo: false},
    {id: 'sticker', name: '海豚贴纸', price: 12, stock: 38, useLogo: false},
  ];

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 35%, #ffffff 0%, ${COLORS.surface} 78%)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        perspective: 1700,
      }}
    >
      {/* Floating Device Bezel housing genuine 1240×800 `.dc-app` container */}
      <div
        style={{
          padding: 18,
          borderRadius: 38,
          background: '#171d2b',
          boxShadow:
            '0 42px 95px rgba(19, 40, 92, 0.20), 0 10px 0 #c6d2ee, inset 0 0 0 2px rgba(255,255,255,0.2)',
          transform: `translateY(${devY}px) scale(${devScale}) rotateX(${rotX}deg) rotateY(${rotY}deg)`,
          transformStyle: 'preserve-3d',
        }}
      >
        <div
          style={{
            width: 1152,
            height: 828,
            borderRadius: 24,
            overflow: 'hidden',
            background: 'var(--surface)',
            position: 'relative',
          }}
        >
          {/* Verbatim CounterServicePage DOM structure at roomy 1280×920 native container */}
          <div
            style={{
              width: 1280,
              height: 920,
              transform: 'scale(0.9)',
              transformOrigin: '0 0',
              position: 'relative',
            }}
          >
          <div className="dc-app" style={{minHeight: '100%', height: '100%'}}>
            <div className="dc-shell" style={{minHeight: '100%'}}>
              <aside className="dc-nav">
                <div className="dc-nav-inner">
                  <div className="dc-nav-brand">
                    <Img src={staticFile('logo.png')} alt="" />
                    <span>海豚云</span>
                  </div>
                  <nav aria-label="主导航">
                    {NAV_ITEMS.map(([icon, label, active]) => (
                      <a
                        key={label}
                        className="dc-nav-item"
                        href="#"
                        aria-current={active ? 'page' : undefined}
                      >
                        <Icon name={icon} />
                        {label}
                      </a>
                    ))}
                  </nav>
                </div>
              </aside>

              <div className="dc-main">
                <header className="dc-top">
                  <button className="dc-icon-btn" type="button" aria-label="结束办理">
                    <Icon name="back" />
                  </button>
                  <h1 className="dc-top-title title">
                    办理<span className="dc-top-sub">柜员小林</span>
                  </h1>
                  <a className="dc-icon-btn" href="#" aria-label="切换账号">
                    <Icon name="me" />
                  </a>
                </header>

                <main className="dc-content">
                  {deposited && (
                    <Notice tone="success" title="存款成功">
                      存款 +27 HTB（10 元 × 2 张、5 元 × 1 张、2 元 × 1 张）。当前余额 125 HTB
                    </Notice>
                  )}

                  {/* Verbatim PersonCard */}
                  <div className="dc-person">
                    <span className="dc-avatar is-lg dc-person-avatar" aria-hidden="true">
                      <Icon name="student" />
                    </span>
                    <div className="dc-person-main">
                      <div className="dc-person-name">张小明</div>
                      <div className="dc-person-meta">四年级(1)班 · 学号 20260001</div>
                      <div className="dc-person-meta">
                        今日还可取 50 HTB ·{' '}
                        <span className="dc-gauge is-sm">
                          <span
                            className="dc-gauge-dial"
                            role="meter"
                            style={{'--score': 680, '--min': 400} as React.CSSProperties}
                          >
                            <span className="dc-gauge-arc" />
                            <span className="dc-gauge-pointer" />
                          </span>
                          <b className="dc-gauge-score">680</b>
                        </span>
                      </div>
                    </div>
                    <div className="dc-person-side">
                      {studentBalance}
                      <small>当前余额 HTB</small>
                    </div>
                    <button
                      className="dc-btn dc-btn-secondary dc-btn-sm dc-hide-phone"
                      type="button"
                    >
                      {frame >= fSuccessPop ? '结束办理' : '换一位'}
                    </button>
                  </div>

                  {/* Verbatim Segmented Control */}
                  <fieldset className="dc-seg" aria-label="业务">
                    {BUSINESSES.map(([key, icon, label]) => (
                      <label key={key}>
                        <input
                          type="radio"
                          name="business"
                          checked={current === key}
                          readOnly
                        />
                        <span>
                          <Icon name={icon} />
                          {label}
                        </span>
                      </label>
                    ))}
                  </fieldset>

                  {/* --- PANEL 1: DEPOSIT (`DepositPanel` verbatim) --- */}
                  {current === 'deposit' && (
                    <>
                      <div className="dc-split">
                        <section className="dc-stack">
                          <h2 className="heading">按面额录入张数</h2>
                          <div className="dc-denoms dc-kind-save">
                            {[1, 2, 5, 10].map((face) => {
                              const n = depCounts[face] ?? 0;
                              const hit =
                                face === 10
                                  ? fDep10
                                  : face === 5
                                    ? fDep5
                                    : face === 2
                                      ? fDep2
                                      : -99;
                              const bump = beatPulse(frame, hit, 1, 6);
                              return (
                                <div
                                  key={face}
                                  className={`dc-qty ${n ? 'is-filled' : ''}`}
                                  style={{transform: `scale(${1 + bump * 0.035})`}}
                                >
                                  <div className="dc-qty-head">
                                    <span className="dc-qty-face">
                                      {face}
                                      <small>元</small>
                                    </span>
                                    <span className="dc-qty-sum">
                                      小计<b>{face * n}</b>
                                    </span>
                                  </div>
                                  <div className="dc-qty-ctrl">
                                    <button
                                      className="dc-qty-btn"
                                      type="button"
                                      disabled={n <= 0}
                                    >
                                      <Icon name="minus" />
                                    </button>
                                    <input
                                      className="dc-qty-input"
                                      readOnly
                                      value={String(n)}
                                    />
                                    <button className="dc-qty-btn" type="button">
                                      <Icon name="plus" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </section>

                        <aside className="dc-card is-sticky" aria-label="办理单">
                          <h2 className="heading has-gap">办理单</h2>
                          <dl className="dc-kv">
                            {deposited && (
                              <div>
                                <dt>
                                  存款
                                  <small className="dc-top-sub">
                                    10 元 × 2 张、5 元 × 1 张、2 元 × 1 张 · HT2612180001
                                  </small>
                                </dt>
                                <dd>+27</dd>
                              </div>
                            )}
                            {depAmount > 0 && (
                              <>
                                <div>
                                  <dt>
                                    存款（正在办理）
                                    <small className="dc-top-sub">{depDetail}</small>
                                  </dt>
                                  <dd>+{depAmount}</dd>
                                </div>
                                <div>
                                  <dt>办理后余额</dt>
                                  <dd>{98 + depAmount} HTB</dd>
                                </div>
                              </>
                            )}
                            {!deposited && depAmount === 0 && (
                              <div>
                                <dt>还没有办理业务</dt>
                                <dd />
                              </div>
                            )}
                          </dl>
                          {deposited && (
                            <button
                              className="dc-btn dc-btn-secondary dc-btn-block"
                              type="button"
                              style={{marginTop: 'var(--space-4)'}}
                            >
                              结束办理 1 笔
                            </button>
                          )}
                        </aside>
                      </div>

                      {!deposited && (
                        <div className="dc-actions">
                          <button
                            className="dc-btn dc-btn-primary"
                            type="button"
                            disabled={depAmount === 0}
                            style={{
                              transform: `translateY(${pressDepth * 4}px)`,
                              boxShadow:
                                pressDepth > 0.2
                                  ? '0 1px 0 var(--dolphin-deep)'
                                  : undefined,
                            }}
                          >
                            {depAmount > 0 ? `确认存款 ${depAmount} HTB` : '请录入张数'}
                          </button>
                          <div className="dc-actions-total">
                            <span>
                              合计存入
                              <small>存入后余额 {98 + depAmount} HTB</small>
                            </span>
                            <b>
                              {depAmount}
                              <small>HTB</small>
                            </b>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* --- PANEL 2: WITHDRAW (`WithdrawPanel` + `PayoutPreview` verbatim) --- */}
                  {current === 'withdraw' && (
                    <>
                      <div className="dc-split">
                        <section className="dc-stack">
                          <label className="dc-field">
                            <span className="dc-field-label">
                              <Icon name="withdraw" />
                              取款金额
                            </span>
                            <span className="dc-input-wrap">
                              <input
                                className="dc-input"
                                readOnly
                                value={String(withdrawAmt)}
                              />
                              <span className="dc-input-unit">HTB</span>
                            </span>
                            <span className="dc-field-hint">单笔最多 50 HTB</span>
                          </label>

                          <p className="dc-list-title">配钞</p>
                          <div
                            className="dc-denoms dc-kind-withdraw"
                            role="group"
                            aria-label="配钞"
                          >
                            {[1, 2, 5, 10].map((face) => {
                              const item = payoutCounts[face];
                              const shownN = item.ready ? item.n : 0;
                              const hit = face >= 5 ? fPlanA : fPlanB;
                              const bump = beatPulse(frame, hit, 1, 6);
                              return (
                                <div
                                  key={face}
                                  className={`dc-qty ${shownN ? 'is-filled' : ''}`}
                                  style={{transform: `scale(${1 + bump * 0.035})`}}
                                >
                                  <div className="dc-qty-head">
                                    <span className="dc-qty-face">
                                      {face}
                                      <small>元</small>
                                    </span>
                                    <span className="dc-qty-sum">
                                      盒里<b>{item.box}</b>
                                    </span>
                                  </div>
                                  <div className="dc-qty-ctrl is-readonly">
                                    <output className="dc-qty-value">
                                      {shownN}
                                      <small>张</small>
                                    </output>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </section>

                        <aside className="dc-card is-sticky" aria-label="办理单">
                          <h2 className="heading has-gap">办理单</h2>
                          <dl className="dc-kv">
                            <div>
                              <dt>
                                存款
                                <small className="dc-top-sub">
                                  10 元 × 2 张、5 元 × 1 张、2 元 × 1 张 · HT2612180001
                                </small>
                              </dt>
                              <dd>+27</dd>
                            </div>
                            <div>
                              <dt>
                                取款（正在办理）
                                <small className="dc-top-sub">
                                  配钞 10 元 × 2 张、5 元 × 1 张、2 元 × 1 张、1 元 × 1 张
                                </small>
                              </dt>
                              <dd>−28</dd>
                            </div>
                            <div>
                              <dt>办理后余额</dt>
                              <dd>97 HTB</dd>
                            </div>
                          </dl>
                        </aside>
                      </div>

                      <div className="dc-actions">
                        <button className="dc-btn dc-btn-primary" type="button">
                          确认取款 28 HTB
                        </button>
                        <div className="dc-actions-total">
                          <span>
                            合计取款<small>取款后余额 97 HTB</small>
                          </span>
                          <b>
                            28<small>HTB</small>
                          </b>
                        </div>
                      </div>
                    </>
                  )}

                  {/* --- PANEL 3: EXCHANGE (`ShopPanel` + `ProductPicker` verbatim) --- */}
                  {current === 'shop' && (
                    <>
                      <div className="dc-split">
                        <section className="dc-stack">
                          <h2 className="heading">选择商品</h2>
                          <div className="dc-tiles">
                            {products.map((p) => {
                              const isDoll = p.id === 'doll';
                              const pickBump = isDoll
                                ? beatPulse(frame, fPickDoll, 1, 6)
                                : 0;
                              const stockBump = isDoll
                                ? beatPulse(frame, fStockDec, 1, 7)
                                : 0;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  className="dc-tile dc-kind-exchange"
                                  style={{
                                    transform: `scale(${
                                      1 + pickBump * 0.04 + stockBump * 0.03
                                    })`,
                                    boxShadow:
                                      isDoll && pickedDoll
                                        ? 'var(--focus-ring), var(--shadow-card)'
                                        : undefined,
                                  }}
                                >
                                  <span className="dc-tile-icon">
                                    {p.useLogo ? (
                                      <Img
                                        src={staticFile('logo.png')}
                                        alt=""
                                        style={{
                                          width: '82%',
                                          height: '82%',
                                          objectFit: 'contain',
                                        }}
                                      />
                                    ) : (
                                      <Icon name="exchange" />
                                    )}
                                  </span>
                                  {p.name}
                                  <small>
                                    {p.price} HTB · 库存 {p.stock}
                                  </small>
                                </button>
                              );
                            })}
                          </div>

                          {pickedDoll && !exchangedDoll && (
                            <>
                              <h2 className="heading is-section">已选商品</h2>
                              <div className="dc-denoms dc-kind-exchange">
                                <div className="dc-qty is-product is-filled">
                                  <div className="dc-qty-head">
                                    <span className="dc-qty-name">海豚玩偶</span>
                                    <span className="dc-qty-sum">
                                      小计<b>50</b>
                                    </span>
                                  </div>
                                  <div className="dc-qty-ctrl">
                                    <button className="dc-qty-btn" type="button">
                                      <Icon name="minus" />
                                    </button>
                                    <input
                                      className="dc-qty-input"
                                      readOnly
                                      value="1"
                                    />
                                    <button className="dc-qty-btn" type="button">
                                      <Icon name="plus" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </>
                          )}

                          {exchangedDoll && (
                            <Notice tone="success" title="兑换成功">
                              海豚玩偶 × 1（账户支付 −50 HTB），库存已更新为 15 件。
                            </Notice>
                          )}
                        </section>

                        <aside className="dc-card is-sticky" aria-label="办理单">
                          <h2 className="heading has-gap">办理单</h2>
                          <dl className="dc-kv">
                            <div>
                              <dt>
                                存款
                                <small className="dc-top-sub">
                                  10 元 × 2 张、5 元 × 1 张、2 元 × 1 张 · HT2612180001
                                </small>
                              </dt>
                              <dd>+27</dd>
                            </div>
                            {(pickedDoll || exchangedDoll) && (
                              <div>
                                <dt>
                                  兑换 海豚玩偶 × 1{!exchangedDoll ? '（正在办理）' : ''}
                                  <small className="dc-top-sub">
                                    账户支付{exchangedDoll ? ' · HT2612180002' : ''}
                                  </small>
                                </dt>
                                <dd>−50</dd>
                              </div>
                            )}
                            <div>
                              <dt>办理后余额</dt>
                              <dd>{pickedDoll || exchangedDoll ? '75 HTB' : '125 HTB'}</dd>
                            </div>
                          </dl>
                        </aside>
                      </div>
                    </>
                  )}
                </main>
              </div>
            </div>
          </div>

          {/* Synced Touch Ripples */}
          {current === 'deposit' && (
            <>
              <TouchDot x={820} y={562} hitFrame={fDep10} />
              <TouchDot x={538} y={562} hitFrame={fDep5} />
              <TouchDot x={820} y={428} hitFrame={fDep2} />
              <TouchDot x={975} y={732} hitFrame={fConfirmPress} />
            </>
          )}
          {current === 'shop' && <TouchDot x={392} y={404} hitFrame={fPickDoll} />}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
