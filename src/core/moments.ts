/**
 * Eight true moments for each level, one for every target but the last: the ninth belongs to the
 * player. `source` is the page of Cloud9 or JetBrains where a reader can check it again.
 */
export interface Moment {
  readonly when: string;
  readonly text: string;
  readonly source: string;
}

const ABOUT = 'https://cloud9.gg/about/';
const HISTORY = 'https://cloud9.gg/achievements/';

/** Level 1: how Cloud9 became Cloud9. */
export const CLOUD9_STORY: readonly Moment[] = [
  { when: '2013', text: 'Jack and Paullie Etienne start Cloud9', source: ABOUT },
  { when: '2013', text: 'First LCS title', source: ABOUT },
  { when: '2015', text: 'Heroes of the Storm world champions', source: ABOUT },
  { when: 'Boston, 2018', text: 'Down 15 to 11, won 22 to 19', source: HISTORY },
  { when: '2018', text: 'London Spitfire win the first Overwatch League', source: ABOUT },
  { when: '2018', text: 'Rocket League world champions', source: ABOUT },
  { when: '2020', text: 'LCS champions again', source: ABOUT },
  { when: '2023', text: 'LCS champions in their tenth year', source: ABOUT },
];

/** Level 2: eight more games that Cloud9 has won a title in. */
export const CLOUD9_GAMES: readonly Moment[] = [
  { when: '2014', text: 'Hearthstone: the DreamHack Championship', source: HISTORY },
  { when: '2015', text: 'SMITE: the North American Super Regional', source: HISTORY },
  { when: '2018', text: 'PUBG: the PGL Fall Invitational', source: HISTORY },
  { when: '2019', text: 'World of Warcraft: the Summer Finals', source: HISTORY },
  { when: '2019', text: 'Super Smash Bros. Melee: The Big House 9', source: HISTORY },
  { when: '2021', text: 'VALORANT: the Last Chance Qualifier', source: HISTORY },
  { when: '2021', text: 'Halo: the Kickoff Major', source: HISTORY },
  { when: '2022', text: 'Fortnite: the FNCS Grand Finals, East', source: HISTORY },
];

const JB = 'https://www.jetbrains.com/company/';
const JB_YEARS = 'https://www.jetbrains.com/company/annualreport/2019/';
const JB_BLOG = 'https://blog.jetbrains.com/blog/';

/** Level 3: the people who build the tools that games, and this one, are built with. */
export const JETBRAINS_STORY: readonly Moment[] = [
  { when: '2000', text: 'JetBrains begins', source: JB },
  { when: '2001', text: 'The first IntelliJ IDEA', source: JB_YEARS },
  { when: '2006', text: 'TeamCity, their first tool for whole teams', source: JB_YEARS },
  { when: '2009', text: 'IntelliJ IDEA goes open source', source: JB_YEARS },
  {
    when: '2013',
    text: 'Google builds Android Studio on it',
    source: `${JB_BLOG}2013/05/15/intellij-idea-is-the-base-for-android-studio-the-new-ide-for-android-developers/`,
  },
  { when: '2016', text: 'Kotlin 1.0', source: `${JB_BLOG}2016/02/15/pr_160216/` },
  {
    when: '2017',
    text: 'Kotlin becomes a language of Android',
    source:
      'https://resources.jetbrains.com/storage/products/jetbrains/docs/jetbrains_corporate_overview_compact.pdf',
  },
  { when: '2026', text: 'More than 4 million customers', source: JB },
];
