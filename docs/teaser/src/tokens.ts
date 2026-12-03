export const COLORS = {
  surface: '#f4f7ff',
  surfaceRaised: '#ffffff',
  cloud100: '#e2e9fc',
  cloud200: '#c9d6f8',
  cloud300: '#a9bdf0',
  cloud400: '#88a3e5',
  dolphin: '#1f5ff5',
  dolphinDeep: '#1546c4',
  onDolphin: '#ffffff',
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
  roseSoft: '#ffe6ef',
  roseInk: '#903c61',
  success: '#0b6e4c',
  successSoft: '#dcf5ea',
  // Passbook physical tokens
  pbCoverStart: '#2152d0',
  pbCoverEnd: '#163a9e',
  pbPage: '#f7faff',
  pbInk: '#1d2438',
  pbSeal: '#c62828',
  pbFoil: '#f3cf7a',
} as const;

export const FONT_SANS =
  '"Nunito Sans Variable", "Nunito Sans", "Noto Sans SC", "PingFang SC", sans-serif';
export const FONT_MONO =
  '"Nunito Sans Variable", "Nunito Sans", ui-monospace, SFMono-Regular, Menlo, monospace';

export const SHADOWS = {
  card: `0 6px 0 ${COLORS.line}`,
  button: `0 5px 0 ${COLORS.dolphinDeep}`,
  float: '0 24px 60px rgba(19, 40, 92, 0.14), 0 6px 20px rgba(31, 95, 245, 0.10)',
  device:
    '0 34px 80px rgba(19, 40, 92, 0.18), 0 10px 26px rgba(31, 95, 245, 0.10)',
} as const;
