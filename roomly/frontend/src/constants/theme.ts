
import { Platform } from 'react-native';

const beige_0 = '#fffdf9';
const beige_1 = '#fff5e2';
const beige_2 = '#fbebcd';
const torquoise_0 = '#3ec7b9';
const torquoise_1 = '#008080';
const torquoise_2 = '#004343';
const dim_torquoise_2 = '#00434380';
const green_0 = '#83d593'
const green_1 = '#2e8e43'
const green_2 = '#7c9408'
const brown_0 = '#d2b48c'
const brown_1 = '#5a4343'
const dim_brown_1 = '#5a434380';
const grey_1 = '#dcdcdc'
const red_0 = '#c73e3e'


export const Colors = {
  text: torquoise_2,
  background_dark: beige_2,
  background: beige_1,
  background_light: beige_0,
  tint: torquoise_0,
  tint_dark: torquoise_1,
  icon: grey_1,
  error: red_0,
  tabIconDefault: dim_brown_1,
  tabIconSelected: torquoise_0,
  success: green_1,
  success_light: green_0,
};

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    sifonn: 'Sifonn',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    sifonn: 'Sifonn',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    sifonn: "Sifonn, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
