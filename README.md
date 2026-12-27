# Alabaster

A wardrobe app: what to wear today, what is in the closet, and what to buy next. It is a static page on GitHub Pages with no build step, and `index.html` also opens by double-click from a folder.

## Files

| File | What it does |
| --- | --- |
| `data.js` | The database: `window.ALABASTER = {rev, closet, wishlist, outfits, lookbook, guide}`. The app and Claude both edit it. |
| `js/picker.js` | Suggests outfits for a temperature, rain and an occasion, and says why. No screen code. |
| `js/colors.js` | Colour names, their hex values and how light they are. |
| `js/merge.js` | Joins two sets of edits to the database. |
| `js/store.js` | Holds the database, keeps unsaved edits, saves to GitHub or to `data.js` on this computer. |
| `js/weather.js` | Today's forecast from Open-Meteo. |
| `js/ui.js`, `today.js`, `lists.js`, `detail.js`, `inbox.js`, `app.js` | The screens. |
| `css/app.css` | The look. |

## Rules for editing `data.js`

- Change `rev` to the current time (`2026-12-26T21:00:00.000Z`) on every edit. The app uses it to see that the file is newer.
- Never reuse an id. Set a piece's `status` to `gone` rather than deleting it if outfits still name it.
- Keep the format: the comment lines, then JSON indented by 2, then `;`. A test checks it.
- A new colour name must be one `js/colors.js` knows; a test checks that too.

## How saving works

Each save reads the file on GitHub first. If it changed since this page loaded, both sets of edits are joined field by field, and only then sent. If the same field changed on both sides, the edit made on this device wins. If the file changes again while the save is on its way, GitHub refuses it and the app tries again.

## Tests

```bash
node --test tests/*.test.js           # the picker, the joining of edits and the data file
python3 tests/browser/check.py        # the real page in Chrome, against a pretend GitHub (needs Playwright)
```
