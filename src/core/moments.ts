/**
 * Eight true moments from Cloud9's history. Each one is checked against Cloud9's own pages;
 * `source` is where a reader can check it again. The ninth moment belongs to the player.
 */
export interface Moment {
  readonly when: string;
  readonly text: string;
  readonly source: string;
}

const ABOUT = 'https://cloud9.gg/about/';
const HISTORY = 'https://cloud9.gg/achievements/';

export const MOMENTS: readonly Moment[] = [
  { when: '2013', text: 'Jack and Paullie Etienne start Cloud9', source: ABOUT },
  { when: '2013', text: 'First LCS title', source: ABOUT },
  { when: '2015', text: 'Heroes of the Storm world champions', source: ABOUT },
  { when: 'Boston, 2018', text: 'Down 15 to 11, won 22 to 19', source: HISTORY },
  { when: '2018', text: 'London Spitfire win the first Overwatch League', source: ABOUT },
  { when: '2018', text: 'Rocket League world champions', source: ABOUT },
  { when: '2020', text: 'LCS champions again', source: ABOUT },
  { when: '2023', text: 'LCS champions in their tenth year', source: ABOUT },
];
