const test = require('node:test'), assert = require('node:assert');
const { merge } = require('../js/merge.js');
const db = (...closet) => ({ rev: 'r', closet, wishlist: [], outfits: [], lookbook: [], guide: [] });
const a = { id: 'a', name: 'Polo', wears: 0, colors: ['navy'] }, b = { id: 'b', name: 'Tee', wears: 0 };
const ids = result => result.db.closet.map(item => item.id);

test('edits to different fields of one piece are both kept', () => {
  const { db: out, clashes } = merge(db(a), db({ ...a, wears: 1 }), db({ ...a, name: 'Navy Polo' }));
  assert.deepEqual(out.closet[0], { ...a, wears: 1, name: 'Navy Polo' });
  assert.equal(clashes.length, 0);
});
test('a piece Claude filed is not lost when an old phone saves', () => {
  assert.deepEqual(ids(merge(db(a), db({ ...a, wears: 1 }), db(a, b))), ['a', 'b']);
});
test('a piece added on the phone joins what changed elsewhere', () => {
  assert.deepEqual(ids(merge(db(a), db(a, b), db({ ...a, name: 'X' }))), ['a', 'b']);
});
test('a deletion stands, on either side', () => {
  assert.deepEqual(ids(merge(db(a, b), db(a), db(a, b))), ['a']);
  assert.deepEqual(ids(merge(db(a, b), db(a, b), db(a))), ['a']);
});
test('a piece deleted on one side and edited on the other is kept', () => {
  assert.deepEqual(ids(merge(db(a, b), db(a), db(a, { ...b, wears: 4 }))), ['a', 'b']);
  assert.deepEqual(ids(merge(db(a, b), db(a, { ...b, wears: 4 }), db(a))), ['a', 'b']);
});
test('the same field changed twice keeps the page\'s own edit and says so', () => {
  const { db: out, clashes } = merge(db(a), db({ ...a, name: 'Mine' }), db({ ...a, name: 'Theirs' }));
  assert.equal(out.closet[0].name, 'Mine');
  assert.deepEqual(clashes, [{ id: 'a', field: 'name', mine: 'Mine', theirs: 'Theirs' }]);
});
test('a guide only Claude edits comes through', () => {
  assert.deepEqual(merge(db(), db(), { ...db(), guide: [{ title: 'New' }] }).db.guide, [{ title: 'New' }]);
});
