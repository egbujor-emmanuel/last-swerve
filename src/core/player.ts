/** Who is at the booth now: the name they gave, and how far through the levels they have got. */
import { LEVELS, isLevel } from './levels';
import { cleanName, isFriendlyName } from './names';

export interface Player {
  /** Empty until they have put a name up once. */
  readonly name: string;
  /** The furthest level they may fly: 0, 1 or 2. */
  readonly reach: number;
}

export const LAST_LEVEL = LEVELS.length - 1;
export const NEW_PLAYER: Player = { name: '', reach: 0 };

export const isNewPlayer = ({ name, reach }: Player): boolean => !name && reach === 0;

/** Only a win opens the next level, and nothing closes one again. */
export const afterFlight = (player: Player, level: number, won: boolean): Player =>
  won ? { ...player, reach: Math.max(player.reach, Math.min(level + 1, LAST_LEVEL)) } : player;

/** Reads the player back after a reload. Anything damaged is somebody new. */
export function readPlayer(text: string | null): Player {
  try {
    const { name, reach } = JSON.parse(text ?? '{}') as Record<string, unknown>;
    const clean = typeof name === 'string' ? cleanName(name).trim() : '';
    return {
      name: isFriendlyName(clean) ? clean : '',
      reach: isLevel(reach) ? reach : 0,
    };
  } catch {
    return NEW_PLAYER;
  }
}
