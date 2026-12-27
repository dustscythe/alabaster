const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const Colors = require('../js/colors.js');
const root = path.join(__dirname, '..'), text = fs.readFileSync(path.join(root, 'data.js'), 'utf8');
const db = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));

test('data.js is what the app would write, so a save changes only what was edited', () => {
  const start = text.indexOf('window.ALABASTER = ');
  assert.equal(text.slice(start).trimEnd(), 'window.ALABASTER = ' + JSON.stringify(db, null, 2) + ';');
});
test('ids are unique, and outfits only name pieces that exist', () => {
  const ids = ['closet', 'wishlist', 'outfits', 'lookbook'].flatMap(list => db[list].map(item => item.id));
  assert.equal(new Set(ids).size, ids.length);
  const closet = new Set(db.closet.map(item => item.id));
  db.outfits.forEach(outfit => outfit.pieces.forEach(id => assert.ok(closet.has(id), outfit.name + ' names ' + id)));
});
test('every photo is there', () => db.closet.filter(item => item.image && !item.image.startsWith('http')).forEach(item =>
  assert.ok(fs.existsSync(path.join(root, item.image)), item.image)));
test('every colour in the closet is one the app knows', () => db.closet.concat(db.wishlist).flatMap(item => item.colors || []).forEach(color =>
  assert.ok(Colors.isKnown(color), color)));
test('light and pale colours read as light', () => {
  assert.ok(Colors.lightness('light blue heather') > 70);
  assert.ok(Colors.lightness('navy heather') < 30);
  assert.equal(Colors.hex('off-white'), '#eeeadf');
});
