import { Platform } from 'react-native'

export const colors = {
  primary:      '#4f46e5',
  primaryLight: '#eff6ff',
  success:      '#10b981',
  successLight: '#f0fdf4',
  danger:       '#ef4444',
  dangerLight:  '#fef2f2',
  warning:      '#f59e0b',
  warningLight: '#fffbeb',
  bg:           '#f1f5f9',
  card:         '#ffffff',
  text:         '#0f172a',
  textSub:      '#475569',
  textMuted:    '#94a3b8',
  border:       '#e2e8f0',
  divider:      '#f1f5f9',
  dark:         '#1e293b',
}

export const radii = {
  sm:   8,
  md:   12,
  lg:   16,
  xl:   20,
  full: 999,
}

export const shadows = {
  sm: Platform.select({
    ios:     { shadowColor: '#0f172a', shadowOpacity: 0.07, shadowRadius: 8,  shadowOffset: { width: 0, height: 2 } },
    android: { elevation: 2 },
    default: {},
  }),
  md: Platform.select({
    ios:     { shadowColor: '#0f172a', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 4 } },
    android: { elevation: 4 },
    default: {},
  }),
  lg: Platform.select({
    ios:     { shadowColor: '#0f172a', shadowOpacity: 0.20, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
    android: { elevation: 8 },
    default: {},
  }),
}

export const font = {
  xs:   10,
  sm:   12,
  base: 14,
  md:   15,
  lg:   17,
  xl:   20,
  xxl:  24,
}
