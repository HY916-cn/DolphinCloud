import React from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {beat125, beatPulse, beatSpring, CLAMP} from './beat';
import {Icon, PassbookSeal, type IconName} from './dc-ui';
import {SplitTitleCard} from './SplitTitleCard';
import {COLORS} from './tokens';

const STUDENT_NAV: [IconName, string][] = [
  ['home', '首页'],
  ['passbook', '明细'],
  ['gauge', '信用'],
  ['ranking', '排名'],
  ['me', '我的'],
];

/**
 * Genuine StudentHomePage DOM (`dc-app`) extracted from `StudentHomePage/preview.html` & `student/index.tsx`.
 * Because `bundle.css` uses `@container app (min-width: 600px)` and `(min-width: 1024px)`,
 * mounting this exact same component inside 390px, 820px, and 1280px containers renders
 * the authentic Phone, Tablet, and Desktop layouts automatically!
 */
const GenuineStudentHomeApp: React.FC<{amountFormatted: string}> = ({
  amountFormatted,
}) => (
  <div className="dc-app" style={{minHeight: '100%', height: '100%'}}>
    <div className="dc-shell" style={{minHeight: '100%'}}>
      <aside className="dc-nav">
        <div className="dc-nav-inner">
          <div className="dc-nav-brand">
            <Img src={staticFile('logo.png')} alt="" />
            <span>海豚云</span>
          </div>
          <nav aria-label="主导航">
            {STUDENT_NAV.map(([icon, label], idx) => (
              <a
                key={label}
                className="dc-nav-item"
                href="#"
                aria-current={idx === 0 ? 'page' : undefined}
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
          <h1 className="dc-top-title title">
            下午好，林小雨
            <span className="dc-top-sub">四年级(2)班 · 学号 20230415</span>
          </h1>
        </header>

        <main className="dc-content">
          <div className="dc-split">
            <div className="dc-stack">
              {/* Verbatim BalanceCard */}
              <div className="dc-balance">
                <div className="dc-balance-label">
                  <Icon name="coin" />
                  我的海豚币
                </div>
                <div className="dc-balance-amount">
                  {amountFormatted}
                  <span>HTB</span>
                </div>
                <div className="dc-balance-split">
                  <span>
                    本学期存入 <b>+270</b>
                  </span>
                  <span>
                    本学期支出 <b>−45</b>
                  </span>
                </div>
                <div className="dc-waves" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </div>
              </div>

              {/* Verbatim CreditSummary Card */}
              <section className="dc-card dc-credit-summary">
                <dl className="dc-kv">
                  <div className="is-link">
                    <dt>
                      <a href="#">攒着的利息</a>
                    </dt>
                    <dd>
                      0.85 HTB
                      <small>满 1 HTB 再存进余额</small>
                      <Icon name="next" />
                    </dd>
                  </div>
                  <div>
                    <dt>定期合计</dt>
                    <dd>800 HTB</dd>
                  </div>
                  <div>
                    <dt>贷款</dt>
                    <dd>没有</dd>
                  </div>
                </dl>
                <a className="dc-credit-summary-gauge" href="#">
                  <div className="dc-gauge is-md">
                    <div
                      className="dc-gauge-dial"
                      role="meter"
                      style={{'--score': 680, '--min': 400} as React.CSSProperties}
                    >
                      <span className="dc-gauge-arc" />
                      <span className="dc-gauge-tick" />
                      <span className="dc-gauge-mark">可贷款</span>
                      <span className="dc-gauge-pointer" />
                      <b className="dc-gauge-score">
                        680<small>分</small>
                      </b>
                    </div>
                    <p className="dc-gauge-ends" aria-hidden="true">
                      <span>0</span>
                      <span>1000</span>
                    </p>
                    <p className="dc-gauge-foot">
                      贷款额度 <b>85 HTB</b>
                    </p>
                  </div>
                </a>
              </section>

              {/* Verbatim Ranking Card */}
              <section className="dc-card dc-rank-card">
                <div className="dc-rank-head">
                  <h2 className="heading">
                    <Icon name="ranking" />
                    存款排名
                  </h2>
                  <a className="dc-btn dc-btn-ghost dc-btn-sm" href="#">
                    查看排名
                  </a>
                </div>
                <p className="dc-rank-place">
                  第 12 名<small>小学部 486 人</small>
                </p>
                <p className="dc-rank-next">
                  <Icon name="star" />
                  <span>
                    再存 <b>14 HTB</b> 超过第 11 名
                  </span>
                </p>
              </section>
            </div>

            {/* Verbatim Recent Transactions */}
            <section className="dc-stack">
              <div className="dc-section-head">
                <h2 className="heading">最近交易</h2>
                <a className="dc-btn dc-btn-ghost dc-btn-sm" href="#">
                  查看全部
                </a>
              </div>
              <ul className="dc-txns">
                <li className="dc-txn dc-kind-save">
                  <span className="dc-txn-icon">
                    <Icon name="deposit" />
                  </span>
                  <div className="dc-txn-main">
                    <div className="dc-txn-title">存款</div>
                    <div className="dc-txn-time">12月18日 12:20</div>
                  </div>
                  <div className="dc-txn-amount is-in">
                    +50<small>存入</small>
                  </div>
                </li>
                <li className="dc-txn dc-kind-withdraw">
                  <span className="dc-txn-icon">
                    <Icon name="withdraw" />
                  </span>
                  <div className="dc-txn-main">
                    <div className="dc-txn-title">取款</div>
                    <div className="dc-txn-time">12月16日 12:15</div>
                  </div>
                  <div className="dc-txn-amount is-out">
                    −20<small>支出</small>
                  </div>
                </li>
                <li className="dc-txn dc-kind-exchange">
                  <span className="dc-txn-icon">
                    <Icon name="exchange" />
                  </span>
                  <div className="dc-txn-main">
                    <div className="dc-txn-title">兑换 · 海豚玩偶</div>
                    <div className="dc-txn-time">12月15日 12:10</div>
                  </div>
                  <div className="dc-txn-amount is-out">
                    −50<small>支出</small>
                  </div>
                </li>
                <li className="dc-txn dc-kind-reward">
                  <span className="dc-txn-icon">
                    <Icon name="star" />
                  </span>
                  <div className="dc-txn-main">
                    <div className="dc-txn-title">课堂奖励！</div>
                    <div className="dc-txn-time">12月12日 10:05</div>
                  </div>
                  <div className="dc-txn-amount is-in">
                    +10<small>奖励</small>
                  </div>
                </li>
              </ul>
            </section>
          </div>
        </main>
      </div>

      {/* Verbatim Phone Bottom TabBar */}
      <nav className="dc-tabbar" aria-label="主导航">
        {STUDENT_NAV.map(([icon, label], idx) => (
          <a
            key={label}
            className="dc-tab"
            href="#"
            aria-current={idx === 0 ? 'page' : undefined}
          >
            <Icon name={icon} />
            {label}
          </a>
        ))}
      </nav>
    </div>
  </div>
);

/**
 * Genuine Phone TxnHistoryPage (`明细` `dc-app`) for Bar 12's 4-color 1-beat-per-color showcase.
 */
const GenuinePhoneTxnsApp: React.FC<{frame: number}> = ({frame}) => {
  const rows: {
    kind: string;
    icon: IconName;
    title: string;
    time: string;
    amt: string;
    cls: string;
    note: string;
    hit: number;
  }[] = [
    {
      kind: 'dc-kind-save',
      icon: 'deposit',
      title: '存款',
      time: '12月18日 12:20',
      amt: '+50',
      cls: 'is-in',
      note: '存入',
      hit: beat125(12, 1), // 528
    },
    {
      kind: 'dc-kind-withdraw',
      icon: 'withdraw',
      title: '取款',
      time: '12月16日 12:15',
      amt: '−20',
      cls: 'is-out',
      note: '支出',
      hit: beat125(12, 2), // 540
    },
    {
      kind: 'dc-kind-exchange',
      icon: 'exchange',
      title: '兑换 · 海豚玩偶',
      time: '12月15日 12:10',
      amt: '−50',
      cls: 'is-out',
      note: '支出',
      hit: beat125(12, 3), // 552
    },
    {
      kind: 'dc-kind-reward',
      icon: 'star',
      title: '课堂闪光点奖励！',
      time: '12月12日 10:05',
      amt: '+10',
      cls: 'is-in',
      note: '奖励',
      hit: beat125(12, 4), // 564
    },
  ];

  return (
    <div className="dc-app" style={{minHeight: '100%', height: '100%'}}>
      <div className="dc-shell" style={{minHeight: '100%'}}>
        <div className="dc-main">
          <header className="dc-top">
            <h1 className="dc-top-title title">
              明细<span className="dc-top-sub">林小雨 · 1,280 HTB</span>
            </h1>
          </header>
          <main className="dc-content">
            <div className="dc-stack">
              <div className="dc-tabs" role="tablist" aria-label="交易类型">
                {['全部', '存款', '取款', '兑换', '奖励'].map((tab, i) => (
                  <button
                    key={tab}
                    className="dc-tabs-item"
                    role="tab"
                    type="button"
                    aria-selected={i === 0}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <ul className="dc-txns">
                {rows.map((r) => {
                  const shown = frame >= r.hit - 2;
                  const sp = beatSpring(frame, r.hit, {
                    leadFrames: 2,
                    stiffness: 250,
                    damping: 16,
                  });
                  const pulse = beatPulse(frame, r.hit, 1, 7);
                  if (!shown) return null;
                  return (
                    <li
                      key={r.kind}
                      className={`dc-txn ${r.kind}`}
                      style={{
                        transform: `translateX(${interpolate(sp, [0, 1], [48, 0])}px) scale(${
                          1 + pulse * 0.03
                        })`,
                        opacity: interpolate(sp, [0, 0.4, 1], [0, 1, 1], CLAMP),
                      }}
                    >
                      <span className="dc-txn-icon">
                        <Icon name={r.icon} />
                      </span>
                      <div className="dc-txn-main">
                        <div className="dc-txn-title">{r.title}</div>
                        <div className="dc-txn-time">{r.time}</div>
                      </div>
                      <div className={`dc-txn-amount ${r.cls}`}>
                        {r.amt}
                        <small>{r.note}</small>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          </main>
        </div>

        <nav className="dc-tabbar" aria-label="主导航">
          {STUDENT_NAV.map(([icon, label], idx) => (
            <a
              key={label}
              className="dc-tab"
              href="#"
              aria-current={idx === 1 ? 'page' : undefined}
            >
              <Icon name={icon} />
              {label}
            </a>
          ))}
        </nav>
      </div>
    </div>
  );
};

export const Act2Account: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame < beat125(10, 1) || frame >= beat125(15, 1)) return null;

  // Bar 10 (432..480): Split Title Card
  if (frame < beat125(11, 1)) {
    return (
      <SplitTitleCard
        first="你的账户，"
        second="随时在线。"
        startFrame={beat125(10, 1)}
        accentFrame={beat125(10, 3)}
        endFrame={beat125(11, 1)}
      />
    );
  }

  // --- BARS 11–12 (480..576): 3 Genuine Responsive Viewports -> Phone 4-Color Txns ---
  if (frame < beat125(13, 1)) {
    const fMultiEnter = beat125(11, 1); // 480
    const fRollStart = beat125(11, 2); // 492
    const fRollEnd = beat125(11, 4); // 516
    const fZoomPhone = beat125(12, 1); // 528

    const enterP = beatSpring(frame, fMultiEnter, {
      leadFrames: 2,
      stiffness: 185,
      damping: 18,
    });
    const zoomP =
      frame >= fZoomPhone - 3
        ? beatSpring(frame, fZoomPhone, {leadFrames: 3, stiffness: 175, damping: 19})
        : 0;

    const rawBal = Math.round(
      interpolate(frame, [fRollStart, fRollEnd], [860, 1280], CLAMP),
    );
    const amountFormatted = rawBal.toLocaleString('en-US');
    const lockPulse = beatPulse(frame, fRollEnd, 1, 7);
    const sideOp = interpolate(zoomP, [0, 0.65, 1], [1, 0.14, 0.06], CLAMP);
    const showTxnsPage = zoomP > 0.45;

    return (
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at 50% 38%, #ffffff 0%, ${COLORS.surface} 78%)`,
          perspective: 1700,
        }}
      >
        {/* CENTER: Genuine 820×1060 Tablet Viewport (scaled 0.68x -> 558×721) */}
        <div
          style={{
            position: 'absolute',
            left: 448,
            top: 162,
            padding: 12,
            borderRadius: 30,
            background: '#171d2b',
            boxShadow: '0 32px 76px rgba(19,40,92,0.18), 0 6px 0 #c6d2ee',
            opacity: sideOp * interpolate(enterP, [0, 0.4, 1], [0, 1, 1], CLAMP),
            transform: `translateY(${interpolate(enterP, [0, 1], [72, 0])}px) scale(${
              interpolate(zoomP, [0, 1], [1, 0.9]) + lockPulse * 0.015
            })`,
          }}
        >
          <div
            style={{
              width: 558,
              height: 721,
              borderRadius: 20,
              overflow: 'hidden',
              background: 'var(--surface)',
            }}
          >
            <div
              style={{
                width: 820,
                height: 1060,
                transform: 'scale(0.68)',
                transformOrigin: '0 0',
                overflow: 'hidden',
              }}
            >
              <GenuineStudentHomeApp amountFormatted={amountFormatted} />
            </div>
          </div>
        </div>

        {/* RIGHT: Genuine 1280×860 Desktop Viewport (scaled 0.60x -> 768×516) */}
        <div
          style={{
            position: 'absolute',
            left: 1055,
            top: 245,
            padding: 12,
            borderRadius: 24,
            background: '#171d2b',
            boxShadow: '0 32px 76px rgba(19,40,92,0.18), 0 6px 0 #c6d2ee',
            opacity: sideOp * interpolate(enterP, [0, 0.4, 1], [0, 1, 1], CLAMP),
            transform: `translateX(${
              interpolate(enterP, [0, 1], [130, 0]) + interpolate(zoomP, [0, 1], [0, 220])
            }px) rotateY(-8deg) scale(${1 + lockPulse * 0.015})`,
          }}
        >
          <div
            style={{
              width: 768,
              height: 516,
              borderRadius: 14,
              overflow: 'hidden',
              background: 'var(--surface)',
            }}
          >
            <div
              style={{
                width: 1280,
                height: 860,
                transform: 'scale(0.6)',
                transformOrigin: '0 0',
                overflow: 'hidden',
              }}
            >
              <GenuineStudentHomeApp amountFormatted={amountFormatted} />
            </div>
          </div>
        </div>

        {/* LEFT -> HERO CENTER: Genuine 390×780 Phone Viewport */}
        {(() => {
          const phoneScale = interpolate(zoomP, [0, 1], [0.86, 1.18]);
          const boxW = 390 * phoneScale;
          const boxH = 760 * phoneScale;
          const left = interpolate(zoomP, [0, 1], [76, (1920 - boxW - 24) / 2]);
          const top = interpolate(zoomP, [0, 1], [190, (1080 - boxH - 24) / 2]);

          return (
            <div
              style={{
                position: 'absolute',
                left,
                top,
                padding: 12,
                borderRadius: 42,
                background: '#161c2a',
                boxShadow:
                  '0 38px 90px rgba(19, 40, 92, 0.24), 0 8px 0 #c6d2ee',
                opacity: interpolate(enterP, [0, 0.4, 1], [0, 1, 1], CLAMP),
                transform: `translateX(${interpolate(
                  enterP,
                  [0, 1],
                  [-110, 0],
                )}px) rotateY(${interpolate(zoomP, [0, 1], [9, 0])}deg) scale(${
                  1 + lockPulse * 0.018
                })`,
                zIndex: 30,
              }}
            >
              <div
                style={{
                  width: boxW,
                  height: boxH,
                  borderRadius: 32,
                  overflow: 'hidden',
                  background: 'var(--surface)',
                }}
              >
                <div
                  style={{
                    width: 390,
                    height: 760,
                    transform: `scale(${phoneScale})`,
                    transformOrigin: '0 0',
                    overflow: 'hidden',
                  }}
                >
                  {showTxnsPage ? (
                    <GenuinePhoneTxnsApp frame={frame} />
                  ) : (
                    <GenuineStudentHomeApp amountFormatted={amountFormatted} />
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </AbsoluteFill>
    );
  }

  // --- BARS 13–14 (576..672): Verbatim Passbook Cover & Spread (`Passbook/preview.html`) ---
  // Freeze display frame at 664 so frames 664..671 hold completely rock-steady
  const f = Math.min(frame, 664);
  const fBookEnter = beat125(13, 1); // 576
  const fBookOpen = beat125(13, 3); // 600
  const fRow1 = beat125(14, 1); // 624
  const fRow2 = beat125(14, 2); // 636
  const fRow3 = beat125(14, 3); // 648
  const fSnareCut = beat125(14, 4); // 660

  const bookEnter = beatSpring(f, fBookEnter, {
    leadFrames: 2,
    stiffness: 190,
    damping: 18,
  });
  const openP =
    f >= fBookOpen - 3
      ? beatSpring(f, fBookOpen, {leadFrames: 3, stiffness: 150, damping: 18})
      : 0;
  const snarePulse = beatPulse(f, fSnareCut, 1, 4);

  const txns = [
    {
      date: '12-18',
      time: '12:20',
      title: '存款',
      outAmt: '',
      inAmt: '50',
      bal: '1,280',
      hit: fRow1,
    },
    {
      date: '12-15',
      time: '12:10',
      title: '兑换 · 海豚玩偶',
      outAmt: '50',
      inAmt: '',
      bal: '1,230',
      hit: fRow2,
    },
    {
      date: '12-12',
      time: '10:05',
      title: '课堂闪光点奖励',
      outAmt: '',
      inAmt: '10',
      bal: '1,280',
      hit: fRow3,
    },
  ];

  const spreadProgress = interpolate(openP, [0.15, 1], [0, 1], CLAMP);

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 42%, #ffffff 0%, ${COLORS.surface} 80%)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        perspective: 1800,
      }}
    >
      {/* Verbatim Passbook Cover (`dc-pb-cover dc-book-cover` from Passbook/preview.html) */}
      {openP < 0.55 && (
        <div
          className="dc-app dc-book"
          style={{
            minHeight: 0,
            background: 'transparent',
            width: 1400,
            display: 'flex',
            justifyContent: 'center',
            transformOrigin: 'center center',
            transform: `translateY(${interpolate(
              bookEnter,
              [0, 1],
              [64, 0],
            )}px) scale(1.22) rotateY(${interpolate(
              openP,
              [0, 0.55],
              [0, -88],
              CLAMP,
            )}deg)`,
            opacity: interpolate(bookEnter, [0, 0.4, 1], [0, 1, 1], CLAMP),
          }}
        >
          <div
            className="dc-book-desk"
            style={{minHeight: 0, '--book-h': '680px', background: 'transparent'} as React.CSSProperties}
          >
            <form className="dc-pb-cover dc-book-cover" aria-label="打开存折">
              <p className="dc-pb-foil">海豚银行</p>
              <Img src={staticFile('logo.png')} alt="" />
              <h1 className="dc-pb-foil is-title">储蓄存折</h1>
              <div className="dc-pb-label">
                <label>
                  <span>账号</span>
                  <input readOnly value="20230415" />
                </label>
                <label>
                  <span>密码</span>
                  <input type="password" readOnly value="••••••••" />
                </label>
              </div>
              <button className="dc-btn dc-book-unlock" type="button">
                <Icon name="lock" />
                打开存折
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Verbatim Open Passbook Spread (`dc-passbook is-spread` + `dc-book-marks` from Passbook/preview.html) */}
      {openP >= 0.45 && (
        <div
          className="dc-app dc-book"
          style={{
            minHeight: 0,
            width: 1520,
            background: 'transparent',
            display: 'flex',
            justifyContent: 'center',
            transform: `scale(${
              interpolate(spreadProgress, [0, 1], [0.96, 1.18]) + snarePulse * 0.02
            }) rotateX(${interpolate(spreadProgress, [0, 1], [10, 3])}deg)`,
            opacity: interpolate(openP, [0.45, 0.7, 1], [0, 1, 1], CLAMP),
          }}
        >
          <div
            className="dc-book-desk"
            style={
              {
                minHeight: 0,
                '--book-h': '680px',
                background: 'transparent',
              } as React.CSSProperties
            }
          >
            <div className="dc-book-open">
              <div className="dc-book-turn">
                <div className="dc-book-pages">
                  <div className="dc-passbook is-spread">
                    {/* Left Page: Account Holder & Authentic SVG Ink Seal */}
                    <section
                      className="dc-pb-page"
                      data-side="left"
                      aria-label="储蓄存折"
                    >
                      <h2 className="dc-pb-head">
                        储蓄存折<small>下午好，林小雨</small>
                      </h2>
                      <dl className="dc-pb-fields">
                        <dt>户名</dt>
                        <dd>林小雨</dd>
                        <dt>账号</dt>
                        <dd>20230415</dd>
                        <dt>班级</dt>
                        <dd>四年级(2)班</dd>
                        <dt>学部</dt>
                        <dd>小学部</dd>
                        <dt>储种</dt>
                        <dd>活期储蓄 · 海豚币（HTB）</dd>
                      </dl>
                      <div className="dc-pb-balance">
                        <dl>
                          <dt>当前余额</dt>
                          <dd>
                            1,280<small>HTB</small>
                          </dd>
                        </dl>
                        <PassbookSeal />
                      </div>
                      <dl className="dc-pb-fields dc-pb-sums">
                        <dt>本学期存入</dt>
                        <dd className="is-in">+270</dd>
                        <dt>本学期支出</dt>
                        <dd className="is-out">−45</dd>
                        <dt>存款排名</dt>
                        <dd>
                          第 12 名<small>小学部 486 人</small>
                        </dd>
                      </dl>
                      <ol className="dc-pb-rules" aria-label="存折须知">
                        <li>本存折只限本人使用，密码不要告诉别人。</li>
                        <li>每一笔存取和兑换都印在交易记录里，可随时到柜台核对。</li>
                      </ol>
                      <div className="dc-pb-foot">
                        <span />
                        <span>第 1 页</span>
                        <span />
                      </div>
                    </section>

                    {/* Right Page: 10-Row Printed Ledger (3 rows print on Bar 14 Beats 1, 2, 3) */}
                    <section
                      className="dc-pb-page"
                      data-side="right"
                      aria-label="交易记录"
                    >
                      <h2 className="dc-pb-head">
                        交易记录<a href="#">翻看全部</a>
                      </h2>
                      <table className="dc-pb-table">
                        <colgroup>
                          <col className="is-line" />
                          <col className="is-date" />
                          <col />
                          <col className="is-num" />
                          <col className="is-num" />
                          <col className="is-num" />
                        </colgroup>
                        <thead>
                          <tr>
                            <th scope="col" className="is-line">
                              行
                            </th>
                            <th scope="col">日期</th>
                            <th scope="col">摘要</th>
                            <th scope="col">支取</th>
                            <th scope="col">存入</th>
                            <th scope="col">余额</th>
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from({length: 10}, (_, i) => {
                            const row = txns[i];
                            const printed = row && f >= row.hit - 1;
                            const pulse = row ? beatPulse(f, row.hit, 1, 6) : 0;
                            if (!printed) {
                              return (
                                <tr key={i} aria-hidden="true">
                                  <td className="is-line">{i + 1}</td>
                                  <td />
                                  <td />
                                  <td />
                                  <td />
                                  <td />
                                </tr>
                              );
                            }
                            return (
                              <tr
                                key={i}
                                className="dc-txn"
                                style={{
                                  backgroundColor:
                                    pulse > 0.05
                                      ? `rgba(31, 95, 245, ${pulse * 0.12})`
                                      : undefined,
                                }}
                              >
                                <td className="is-line">{i + 1}</td>
                                <td className="is-date">
                                  {row.date}
                                  <small>{row.time}</small>
                                </td>
                                <td className="is-text" title={row.title}>
                                  <span className="dc-pb-clamp">{row.title}</span>
                                </td>
                                <td className="is-num is-out">{row.outAmt}</td>
                                <td className="is-num is-in">{row.inAmt}</td>
                                <td className="is-num">{row.bal}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      <div className="dc-pb-foot">
                        <span />
                        <span>第 2 页</span>
                        <span />
                      </div>
                    </section>
                  </div>
                </div>
              </div>
              <nav className="dc-book-marks" aria-label="存折栏目">
                <a className="dc-book-mark" href="#" aria-current="page">
                  账户
                </a>
                <a className="dc-book-mark" href="#">
                  明细
                </a>
                <a className="dc-book-mark" href="#">
                  排名
                </a>
                <a className="dc-book-mark" href="#">
                  我的
                </a>
              </nav>
            </div>
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};
