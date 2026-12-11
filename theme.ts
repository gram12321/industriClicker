import { MD3LightTheme } from 'react-native-paper';

export const colors = {
  charcoal: '#172C35',
  error: '#B3261E',
  muted: '#596963',
  marketAutomation: '#6C7B75',
  marketAutomationActive: '#4F46E5',
  marketBuy: '#008A62',
  marketGreen: '#008A62',
  marketGold: '#A87500',
  marketSell: '#24584B',
  onDark: '#FFFFFF',
  paleGreen: '#EEE3D2',
  primary: '#172C35',
  accent: '#B64D2B',
  softBackground: '#F5F0E5',
  surface: '#FFFCF5',
} as const;

export const paperTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    background: colors.softBackground,
    onSurface: colors.charcoal,
    primary: colors.primary,
    surface: colors.surface,
    secondary: colors.accent,
    secondaryContainer: '#F3D5C6',
    onSecondaryContainer: '#542514',
    surfaceVariant: '#EEE3D2',
    surfaceContainerLowest: '#FFFFFF',
    surfaceContainerLow: '#FFFCF5',
    surfaceContainer: '#F7F0E4',
    surfaceContainerHigh: '#EEE3D2',
    surfaceContainerHighest: '#E6D8C4',
  },
};
