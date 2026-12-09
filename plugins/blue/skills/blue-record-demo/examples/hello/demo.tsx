// Demo: hello. A stand-in screen, so the kit can be tried on any branch in about a minute.
// It shows the three parts of every demo.tsx: fixtures, the fake API, and the scenes handed to mountDemo().
// A real demo renders the feature's own components instead of a screen written here: see ../key-issuance.
import { useEffect, useState } from 'react';

import { Button, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, Input, Label } from '@/components/ui';

import { API_BASE, mountDemo, stubApi } from './stage';

// ── Fixtures ────────────────────────────────────────────────────────────────

type Note = { id: string; title: string; author: string };

const notes: Note[] = [
  { id: 'n-2', title: 'Check the September payout', author: 'Ada Lovelace' },
  { id: 'n-1', title: 'Ask the bank about the scheme fee', author: 'Grace Hopper' },
];

// ── The fake API ────────────────────────────────────────────────────────────

stubApi(({ method, path, body, json }) => {
  if (method === 'GET' && path === '/demo/notes') return json(notes);

  if (method === 'POST' && path === '/demo/notes') {
    const note = { id: `n-${notes.length + 1}`, title: String(body.title), author: 'Ada Lovelace' };

    // What a script creates stays in the fixtures, so later scenes show it too.
    notes.unshift(note);

    return json(note, 201);
  }

  return undefined;
});

// ── Scenes ──────────────────────────────────────────────────────────────────

function NotesScene() {
  const [list, setList] = useState<Note[] | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');

  const load = async () => {
    // A real screen calls the app's API client, which adds the base itself.
    const response = await fetch(`${API_BASE}/demo/notes`);

    setList((await response.json()) as Note[]);
  };

  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    await fetch(`${API_BASE}/demo/notes`, { method: 'POST', body: JSON.stringify({ title }) });
    setOpen(false);
    setTitle('');
    await load();
  };

  return (
    <section className="rounded-lg border">
      <div className="flex items-center justify-between gap-6 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold">Notes</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Reminders the finance team shares.</p>
        </div>
        <Button size="sm" onClick={() => setOpen(true)}>
          Add note
        </Button>
      </div>
      <ul aria-label="Notes" className="divide-y border-t text-sm">
        {(list ?? []).map((note) => (
          <li key={note.id} className="flex items-baseline justify-between gap-6 px-5 py-3">
            <span className="font-medium">{note.title}</span>
            <span className="text-xs text-muted-foreground">{note.author}</span>
          </li>
        ))}
      </ul>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a note</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="note-title">Note</Label>
            <Input id="note-title" value={title} onChange={(event) => setTitle(event.target.value)} autoComplete="off" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={!title.trim()}>
              Save note
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

mountDemo({
  head: 'Kit example',
  scenes: {
    notes: { path: 'Example / Notes', render: () => <NotesScene /> },
  },
});
