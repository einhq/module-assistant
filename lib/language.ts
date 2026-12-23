/**
 * The language a message is written in, told by its small words. A model whose archive and system
 * are in one language answers in that one, whatever it is told of the user's; named beside the
 * message, the language is followed.
 */

/** Words that tell a language, and that the others here do not write alike. */
const WORDS: Record<string, string> = {
  English:
    'the is are was were what when where which who whose why how our my we you did does do of and have has had from with to show me any this that it not much many list find can am at there been run called',
  Swedish:
    'och är var vad när vilka vilken vilket vem vems varför hur vår vårt våra min mitt mina vi jag du på av som har hade det den ett en för till visa mig inte med från finns kan ska gick kostade att om',
};
/** Common words of other languages that share many of these: a message with one of them is in neither. */
const OTHERS = new Set('og er jeg ikke hvad hva hvor hvem ich ist und der das nicht wie les est dans pour el los las que het een niet van wir wo im ein eine sind'.split(' '));

const LISTS = Object.entries(WORDS).map(([name, words]) => ({ name, words: new Set(words.split(' ')) }));

/** The language of `message`, by its English name, when its words tell clearly; undefined for a short or a mixed one. */
export const languageOf = (message: string): string | undefined => {
  const words = message.toLocaleLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.some((word) => OTHERS.has(word))) return undefined;
  const [first, second] = LISTS.map(({ name, words: known }) => ({ name, hits: words.filter((word) => known.has(word)).length })).sort((a, b) => b.hits - a.hits);
  return first.hits >= 2 && first.hits > 2 * second.hits ? first.name : undefined;
};
