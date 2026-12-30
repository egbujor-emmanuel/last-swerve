/** What a winner sees after scanning the code. The picture is made on their own phone. */
import '../ui/theme.css';
import './moment.css';
import { longDay, readKeepsake, type Keepsake } from '../core/keepsake';
import { LEVELS } from '../core/levels';
import { find, make } from '../ui/dom';
import { download, drawPicture, toBlob } from './picture';

function momentRow(when: string, text: string): HTMLLIElement {
  const row = make('li');
  row.append(make('b', when), make('span', text));
  return row;
}

async function show(keepsake: Keepsake): Promise<void> {
  const level = LEVELS[keepsake.level]!;
  const scene = new Image();
  scene.src = 'nine-jets.jpg';
  await scene.decode();
  const blob = await toBlob(await drawPicture(scene, keepsake));
  const file = new File([blob], `last-swerve-${keepsake.day}.jpg`, { type: blob.type });

  const picture = find<HTMLImageElement>('picture');
  picture.src = URL.createObjectURL(blob);
  picture.alt = `Nine jets above the clouds. ${keepsake.name}, ${keepsake.seconds.toFixed(2)} seconds.`;
  picture.hidden = false;
  find('heading').textContent = `${keepsake.name} made the ninth moment`;
  find('words').textContent =
    'This picture was made on your phone. Nothing about you was sent anywhere.';

  find('moments').append(
    ...level.moments.map(({ when, text }) => momentRow(when, text)),
    momentRow(longDay(keepsake.day), `${keepsake.name} ${level.deed}`),
  );
  find('story').hidden = false;

  find('save').hidden = false;
  find('save').addEventListener('click', () => download(blob, file.name));
  if (!navigator.canShare?.({ files: [file] })) return;
  find('share').hidden = false;
  find('share').addEventListener('click', () => {
    navigator.share({ files: [file] }).catch(() => {
      // Closing the share sheet lands here too, and needs no message.
    });
  });
}

const keepsake = readKeepsake(location.hash);
const failed = (text: string) => (find('words').textContent = text);
if (!keepsake) failed('This link is missing its details. Scan the code on the booth screen again.');
else
  show(keepsake).catch(() =>
    failed('The picture did not load. Check your connection and reload the page.'),
  );
