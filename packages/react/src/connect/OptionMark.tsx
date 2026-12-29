// The mark of an AI on a light chip, in its own colours in a light and a dark theme alike.

import { BrandMark } from '../BrandMark.tsx';
import type { ConnectOption } from './connectOptions.ts';

export function OptionMark({ option }: { option: ConnectOption }) {
  return (
    <span className="aic-choice-mark" aria-hidden="true">
      {option.icon ? <img src={option.icon} alt="" /> : <BrandMark />}
    </span>
  );
}
