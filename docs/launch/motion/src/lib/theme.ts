// 设计系统 tokens.json 的颜色（design-system/project/tokens.json）
export const C = {
  surface: '#f4f7ff',
  raised: '#ffffff',
  cloud100: '#e2e9fc',
  cloud200: '#c9d6f8',
  cloud300: '#a9bdf0',
  dolphin: '#1f5ff5',
  dolphinDeep: '#1546c4',
  ink: '#13285c',
  inkMuted: '#4a5b85',
  line: '#d6e0fa',
  lineStrong: '#6b88d6',
  coin: '#ffc233',
  coinSoft: '#fdefcf',
  coinInk: '#895700',
  sea: '#2abfd4',
  seaSoft: '#d7f5fa',
  seaInk: '#006e83',
  grapeSoft: '#f3eaff',
  grapeInk: '#6e4993',
  success: '#0b6e4c',
  successSoft: '#dcf5ea',
  danger: '#b23c0a',
  dangerSoft: '#ffe8dc',
  rise: '#c62828',
  fall: '#0b6e4c',
};

// 数字用 Nunito Sans，中文落到 Noto Sans SC
export const FONT = '"Nunito Sans Launch", "Noto Sans SC Launch", sans-serif';

export const shadow = '0 18px 48px rgba(19, 40, 92, 0.12), 0 4px 12px rgba(19, 40, 92, 0.08)';

/** 金额：千分位，负号用 − */
export const htb = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('en-US')}`;
