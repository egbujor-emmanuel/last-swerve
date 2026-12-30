/** Names go on a big public screen, so they are cleaned and checked before anyone sees them. */
import { DataSet, RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';

export const NAME_LENGTH = 12;
export const NO_NAME = 'Pilot';

/** Real surnames that contain a blocked word. */
const SURNAMES = ['dickson', 'dickinson', 'dickens', 'dickerson', 'dickie', 'cockburn', 'cocker'];

const words = new DataSet<{ originalWord: string }>().addAll(englishDataset).addPhrase((phrase) => {
  const allowed = phrase.setMetadata({ originalWord: 'surname' });
  return SURNAMES.reduce((built, name) => built.addWhitelistedTerm(name), allowed);
});

const matcher = new RegExpMatcher({
  ...words.build(),
  ...englishRecommendedTransformers,
});

/** Keeps letters, digits, spaces and a few joiners from any language, up to the length that fits. */
export function cleanName(typed: string): string {
  const kept = typed
    .normalize('NFKC')
    .replace(/[^\p{L}\p{M}\p{N} ._'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trimStart();
  return Array.from(kept).slice(0, NAME_LENGTH).join('');
}

/** True when the name can go on the screen. Spacing a word out does not hide it. */
export function isFriendlyName(name: string): boolean {
  const joined = name.replace(/[ ._'-]/g, '');
  return !matcher.hasMatch(name) && !matcher.hasMatch(joined);
}
