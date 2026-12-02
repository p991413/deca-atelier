import type { Palette } from '../data';
import { Screen1 } from './s1';
import { Screen2 } from './s2';
import { Screen3 } from './s3';
import { Screen4 } from './s4';
import { Screen5 } from './s5';
import { Screen6 } from './s6';
import { Screen7 } from './s7';
import { Screen8 } from './s8';
import { Screen9 } from './s9';
import { Screen10 } from './s10';

export const screens: Record<number, (props: { p: Palette }) => React.ReactElement> = {
  1: Screen1, 2: Screen2, 3: Screen3, 4: Screen4, 5: Screen5,
  6: Screen6, 7: Screen7, 8: Screen8, 9: Screen9, 10: Screen10,
};
