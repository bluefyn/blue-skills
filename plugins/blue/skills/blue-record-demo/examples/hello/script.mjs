// Direction for the hello example: every kind of card, one scene, a click, typing and a zoom.
// Usage: node script.mjs <frames-dir>   (make-video.sh runs it; Vite must serve apps/web on :4410)
import { direct } from './record-lib.mjs';

await direct(import.meta.url, async ({ page, card, logo, section, caption, click, type, spotlight, hold, dialog, poster }) => {
  await logo('Kit example');
  await card({
    kind: 'intro',
    label: 'Example',
    title: 'Add a note in two steps',
    body: 'A stand-in screen that shows what the kit records.',
    sheet: {
      title: 'Call the bank',
      rows: [
        ['Author', 'ADA LOVELACE'],
        ['Added', '11 NOV 2026'],
      ],
    },
  });
  await hold(4200);

  await section('notes', {
    path: 'Example / Notes',
    title: 'Notes',
    detail: 'Reminders the finance team shares',
    plate: { ground: 'blue', records: [{ cells: ['NOTE 003', 'CALL THE BANK', 'ADA'] }] },
  });

  await caption('Add note opens a short form');
  await click(page.getByRole('button', { name: 'Add note' }));
  await caption('Type the reminder');
  await type('Call the bank');
  await hold(600);
  await click(dialog().getByRole('button', { name: 'Save note' }), { after: 700 });
  await caption('The new note is first in the list');

  await spotlight(page.getByText('Call the bank', { exact: true }));
  await caption(null);

  await card({
    kind: 'stack',
    label: 'How it works',
    title: 'Three layers make a note',
    body: 'A stack card sums up what the parts add up to. Its layers land from the bottom up.',
    layers: [
      { name: 'Form', detail: 'One field', face: { type: 'text', lines: ['Call the bank', '•••••'] } },
      { name: 'Saved', detail: 'Stored with its author', face: { type: 'lines' } },
      { name: 'Listed', detail: 'Newest first', face: { type: 'bars', label: 'NEW', tone: 'blue', count: 3 } },
    ],
  });
  await hold(3600);
  poster();
  await hold(2400);

  await card({ kind: 'outro', title: 'Where to find it', rows: [['Notes', 'Example / Notes']] });
  await hold(4200);
  await logo();
});
