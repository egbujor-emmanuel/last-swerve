/** Draws the picture a winner keeps: nine jets above the clouds, their name, and their time. */
import { LEVELS } from '../core/levels';
import { longDay, type Keepsake } from '../core/keepsake';

export const PICTURE = { width: 1600, height: 900 } as const;

const FONT = '"B612", sans-serif';

export async function drawPicture(
  scene: CanvasImageSource,
  keepsake: Keepsake,
): Promise<HTMLCanvasElement> {
  await Promise.all([
    document.fonts.load(`700 132px ${FONT}`),
    document.fonts.load(`400 44px ${FONT}`),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = PICTURE.width;
  canvas.height = PICTURE.height;
  const ink = canvas.getContext('2d')!;
  ink.drawImage(scene, 0, 0, PICTURE.width, PICTURE.height);
  const shade = ink.createLinearGradient(0, PICTURE.height, 0, PICTURE.height * 0.45);
  shade.addColorStop(0, 'rgb(22 33 43 / 92%)');
  shade.addColorStop(1, 'rgb(22 33 43 / 0%)');
  ink.fillStyle = shade;
  ink.fillRect(0, 0, PICTURE.width, PICTURE.height);

  ink.textBaseline = 'alphabetic';
  ink.fillStyle = '#7fd6ff';
  ink.font = `400 44px ${FONT}`;
  const { line, feat } = LEVELS[keepsake.level]!.picture;
  ink.fillText(line, 70, 634);
  ink.fillStyle = '#f3efe9';
  ink.font = `700 132px ${FONT}`;
  ink.fillText(keepsake.name, 64, 762);
  ink.font = `400 44px ${FONT}`;
  ink.fillText(`${feat}, in ${keepsake.seconds.toFixed(2)} seconds`, 70, 842);
  ink.textAlign = 'right';
  ink.fillText(longDay(keepsake.day), PICTURE.width - 70, 842);
  ink.font = `700 44px ${FONT}`;
  ink.fillText('Last Swerve', PICTURE.width - 70, 776);
  return canvas;
}

export const toBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be made'))),
      'image/jpeg',
      0.92,
    ),
  );

export function download(blob: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
