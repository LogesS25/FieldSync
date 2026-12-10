import { Platform } from 'react-native';

export const colors = {
  pine: '#193c30',
  forest: '#102d24',
  fern: '#2d604a',
  mint: '#dbe9d7',
  leaf: '#c3d9a8',
  ink: '#252f27',
  muted: '#586458',
  canvas: '#f6f5ee',
  paper: '#fffef9',
  line: '#e2e5d9',
  clay: '#a45137',
} as const;

export const displayStyle = {
  fontFamily: Platform.select({
    android: 'serif',
    ios: 'Georgia',
    web: 'Georgia, "Times New Roman", serif',
    default: 'serif',
  }),
} as const;
