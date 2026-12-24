/**
 * The figures an answer states: those that nothing the turn read holds, and the files the others, and
 * its dates, came from.
 *
 * A small model asked for an amount its papers do not give answers with a likely one, in the same
 * words as one it read. A figure can be looked for in the results, whatever its writing: `£1,500.00`,
 * `1 500 kr` and a JSON `1500` are one. One worked out from what was read is held too: the sum or the
 * difference of two amounts there, or of the figures the answer itself names.
 *
 * Counts, days, times and years are left alone: an answer works those out all the time.
 */

import { datesIn } from '@assistant/dates';

/** A number as people write it: groups of three with a space, a comma, a point or an apostrophe between, and decimals. */
const NUMBER = /\d{1,3}(?:[ \u00a0\u202f.,'’]\d{3})+(?!\d)(?:[.,]\d{1,2}(?!\d))?|\d+(?:[.,]\d+)?/g;
const CURRENCY_BEFORE = /(?:[£$€¥]|\b(?:SEK|GBP|EUR|USD|NOK|DKK|kr))\s?$|"amount":\s?$/i;
const CURRENCY_AFTER = /^\s?(?:[£$€¥]|:-|(?:SEK|GBP|EUR|USD|NOK|DKK|kr|kronor|pounds|euros?|dollars)\b)/i;
/** Smaller numbers without a currency are counts and days. */
const LEAST = 100;
/** Amounts whose sums are tried in every combination, at most: past this many, anything is a sum of some. */
const MAX_ADDENDS = 10;

type Figure = {
  /** As it is written, with its currency. */
  text: string;
  /** What it may stand for, in hundredths: `2.148` is two and a bit or two thousand. */
  values: number[];
  money: boolean;
};

const hundredths = (value: number): number => Math.round(value * 100);

/** What a written number may stand for: a lone separator before three digits is a thousands' or a decimal one. */
const valuesOf = (written: string): number[] => {
  const digits = written.replace(/[\s\u00a0\u202f'’]/g, '');
  const decimals = /[.,](\d+)$/.exec(digits);
  const whole = Number(digits.replace(/[.,]/g, ''));
  if (!decimals) return [hundredths(whole)];
  const decimal = Number(`${digits.slice(0, decimals.index).replace(/[.,]/g, '')}.${decimals[1]}`);
  if (decimals[1].length !== 3) return [hundredths(decimal)];
  return /[.,].*[.,]/.test(digits) ? [hundredths(whole)] : [hundredths(whole), hundredths(decimal)];
};

/** A day in digits with points between, `31.10.2026`, whose first two parts read as an amount. */
const POINTED_DAY = /(?<![\d.,])\d{1,2}\.\d{1,2}\.\d{4}(?!\d)/g;

const figuresOf = (written: string): Figure[] => {
  const text = written.replace(POINTED_DAY, ' ');
  return [...text.matchAll(NUMBER)].map((match) => {
    const before = CURRENCY_BEFORE.exec(text.slice(Math.max(0, match.index - 10), match.index))?.[0] ?? '';
    const after = CURRENCY_AFTER.exec(text.slice(match.index + match[0].length, match.index + match[0].length + 10))?.[0] ?? '';
    return { text: `${before}${match[0]}${after}`.trim(), values: valuesOf(match[0]), money: before !== '' || after !== '' || /[.,]\d{2}$/.test(match[0]) };
  });
};

/** An amount said without its decimals, rounded or cut. */
const wholes = (value: number): number[] => [Math.round(value / 100) * 100, Math.floor(value / 100) * 100];

const isYear = (figure: Figure): boolean => !figure.money && /^(?:19|20)\d\d$/.test(figure.text);

/** Every sum of some of these. */
const sumsOf = (values: number[]): Set<number> => {
  const sums = new Set([0]);
  for (const value of values.slice(0, MAX_ADDENDS)) for (const sum of [...sums]) sums.add(sum + value);
  sums.delete(0);
  return sums;
};

/** An answer without what is not said in it: where its links lead. */
const spoken = (answer: string): string => answer.replace(/\]\((?:<[^>]*>|[^)\s]*)/g, ']').replace(/(?:^|\s)\/[^\s]+/g, ' ').replaceAll('**', '');

/** The figures an answer states: amounts of money, and other numbers large enough to be no count. */
const statedIn = (answer: string): Figure[] =>
  figuresOf(spoken(answer)).filter((figure) => figure.money || (!isYear(figure) && figure.values.some((value) => value >= hundredths(LEAST))));

/**
 * The figures of `answer` that no text of `read` holds, as the answer writes them, each once.
 * `amountsOnly` looks at sums of money alone: where no text was read, an answer's other numbers are
 * rounded from what a command printed, a size or a share.
 */
export const unheldFigures = (answer: string, read: string[], { amountsOnly = false }: { amountsOnly?: boolean } = {}): string[] => {
  const stated = statedIn(answer).filter((figure) => figure.money || !amountsOnly);
  if (!stated.length) return [];

  const held = new Set<number>();
  const amounts = new Set<number>();
  for (const text of read) {
    for (const figure of figuresOf(text)) {
      for (const value of figure.values) {
        held.add(value);
        // Said without its decimals, it is the same figure.
        for (const whole of wholes(value)) held.add(whole);
        if (figure.money) amounts.add(value);
      }
    }
    // Numbers side by side, a column beside the next, are read as one above: each counts alone too.
    for (const [digits] of text.matchAll(/\d+(?:[.,]\d{1,2}(?!\d))?/g)) held.add(hundredths(Number(digits.replace(',', '.'))));
  }
  const inRead = (figure: Figure): boolean => figure.values.some((value) => held.has(value));
  const list = [...amounts];
  const ofTwo = (value: number): boolean => list.some((amount) => amounts.has(value - amount) || amounts.has(value + amount));
  const sums = sumsOf([...new Set(stated.filter(inRead).map((figure) => figure.values[0]))]);
  return [
    ...new Set(
      stated.filter((figure) => !inRead(figure) && !figure.values.some((value) => sums.has(value) || (figure.money && ofTwo(value)))).map((figure) => figure.text),
    ),
  ];
};

/** A whole field that is a day; a time, when a file was added say, is none. */
const DAY_FIELD = /"(\d{4}-\d\d-\d\d)"/g;

/** The files with a day the answer gives, unless more have it than times the answer gives it. */
const filesOfDates = (answer: string, files: Map<string, string>): string[] => {
  const dated = [...files].map(([path, text]) => ({ path, days: [...text.matchAll(DAY_FIELD)].map((match) => match[1]) }));
  const stated = datesIn(spoken(answer));
  return stated.flatMap((date) => {
    // A date without a year is the end of the day it stands for.
    const holders = dated.filter((file) => file.days.some((day) => date.some((said) => day.endsWith(said))));
    const times = stated.filter((other) => other[0] === date[0]).length;
    return holders.length <= times ? holders.map((file) => file.path) : [];
  });
};

/**
 * The files the figures and the dates of `answer` came from, in the order of `files`: each with what
 * the turn's results said of it, as JSON, whose amounts of money and days are looked at.
 *
 * An amount or a day that more files have than the answer states it, a rent of every month, tells none
 * of them apart and names none. A total whose parts the answer leaves out names every file when it is
 * the sum of them all, or else the only two it is the sum or the difference of.
 */
export const filesOfFigures = (answer: string, files: Map<string, string>): string[] => {
  const amounts = [...files]
    .map(([path, text]) => ({ path, values: new Set(figuresOf(text).filter((figure) => figure.money).flatMap((figure) => figure.values)) }))
    .filter((file) => file.values.size);
  const stated = statedIn(answer);
  const found = new Set(filesOfDates(answer, files));
  const named = new Set<number>();
  const totals: Figure[] = [];
  for (const figure of stated) {
    const exact = amounts.filter((file) => figure.values.some((value) => file.values.has(value)));
    const holders = exact.length ? exact : amounts.filter((file) => [...file.values].flatMap(wholes).some((value) => figure.values.includes(value)));
    if (!holders.length) {
      totals.push(figure);
      continue;
    }
    named.add(figure.values[0]);
    const times = stated.filter((other) => other.values[0] === figure.values[0]).length;
    if (holders.length <= times) { for (const { path } of holders) found.add(path); }
  }

  const single = amounts.flatMap((file) => file.values.size === 1 ? [...file.values] : []);
  const whole = single.length === amounts.length ? single.reduce((sum, value) => sum + value, 0) : undefined;
  const sums = sumsOf([...named]);
  for (const { values } of totals.filter((figure) => figure.money && !figure.values.some((value) => sums.has(value)))) {
    if (whole !== undefined && values.includes(whole)) {
      for (const { path } of amounts) found.add(path);
    } else if (amounts.length <= MAX_ADDENDS) {
      const makes = (one: Set<number>, other: Set<number>): boolean =>
        [...one].some((a) => [...other].some((b) => values.includes(a + b) || values.includes(Math.abs(a - b))));
      const pairs = amounts.flatMap((one, i) => amounts.slice(i + 1).filter((other) => makes(one.values, other.values)).map((other) => [one.path, other.path]));
      if (pairs.length === 1) { for (const path of pairs[0]) found.add(path); }
    }
  }
  return [...files.keys()].filter((path) => found.has(path));
};
