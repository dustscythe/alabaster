# CLAUDE.md: Alabaster

Alabaster is Ben's wardrobe app: one page (`index.html`) over one database (`data.js`), with a photo per closet piece in `photos/`. Ben edits it from his phone and laptop, and Claude edits it when he asks.

## What the code won't tell you

- **The app writes straight to `main`.** Opened over the web, every in-app save, inbox photo upload and processing request is committed to `main` through GitHub's Contents API with Ben's token. So pull right before you edit, and never rewrite `main`'s history: a force push or reset would throw away his saves. History-destroying git commands are denied in `.claude/settings.json`, and force pushes to `main` are blocked on GitHub.
- **Data edits also go straight to `main`**, like the app's own saves; there is no review step. That is why `scripts/check.py` runs before you finish and on every push.
- **When you change `data.js`, set `rev` to the current UTC time** (`2026-12-18T14:00:00.000Z` form). The app compares `rev` to spot that "Claude updated the file" and asks Ben which copy to keep; an unchanged `rev` lets an older copy on his phone overwrite your edit.
- **Keep `data.js` in the app's exact format**: the two comment lines, `window.ALABASTER = `, the JSON with 2-space indents, `;`. The app rewrites the whole file on every save, so anything outside that shape is lost.
- **Ids are never reused**, because outfits and notes refer to them. A piece Ben gets rid of keeps its entry with status `gone` or `retired`; a duplicate entry is merged into the one it duplicates (as c007 went into c030), and its id stays unused.
- **`inbox/`** is where Ben's phone uploads new photos, with his instructions in `inbox/_request.txt`. Processing a photo means filing it as the next free `photos/cNNN.jpg`, adding its closet entry, and removing it from the inbox.
- **`sync-token.txt`** holds a GitHub token. It is gitignored and reading it is denied.

## Done means

`python scripts/check.py` prints "Alabaster check passed." A Stop hook runs it for you. For a change to `index.html`, also follow the `verify` skill. The guardrail files (`.claude/`, `scripts/check.py`, `.github/workflows/`) are Ben's to change.
