export type PadKey =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '.'
  | 'negate'
  | 'delete'
  | 'done'
  | 'cancel';

export interface PadText {
  text: string;
  /** The first typed key replaces a value that the user has not touched. */
  isFresh: boolean;
}

const MAX_DIGIT_COUNT = 4;

function typeDigit(
  { text, isFresh }: PadText,
  digit: string,
  decimalCount: number,
  canBeNegative: boolean,
): PadText | null {
  let base = text;
  if (isFresh) base = text.startsWith('-') && canBeNegative ? '-' : '';
  const decimals = base.split('.')[1];
  const isFull =
    (decimals !== undefined && decimals.length >= decimalCount) ||
    base.replace(/[-.]/g, '').length >= MAX_DIGIT_COUNT;
  if (isFull) return null;
  // A first 0 gives way to the next digit.
  if (base === '0') base = '';
  else if (base === '-0') base = '-';
  return { text: base + digit, isFresh: false };
}

function typePoint({ text, isFresh }: PadText): PadText {
  let base = isFresh ? '0' : text;
  if (!base.includes('.')) base += base === '' || base === '-' ? '0.' : '.';
  return { text: base, isFresh: false };
}

/** null when the key changes nothing. */
export function typeKey(
  padText: PadText,
  key: Exclude<PadKey, 'done' | 'cancel'>,
  options: { decimalCount: number; canBeNegative: boolean },
): PadText | null {
  const { text, isFresh } = padText;
  if (key === 'delete')
    return { text: isFresh ? '' : text.slice(0, -1), isFresh: false };
  if (key === 'negate') {
    const negated = text.startsWith('-') ? text.slice(1) : `-${text}`;
    return { text: negated, isFresh: false };
  }
  if (key === '.') return typePoint(padText);
  return typeDigit(padText, key, options.decimalCount, options.canBeNegative);
}
