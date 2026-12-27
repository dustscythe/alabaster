/* Run: node --test tests/ */
const test = require('node:test'), assert = require('node:assert');
const Picker = require('../js/picker.js');

let n = 0;
const piece = (name, type, colors, more) => Object.assign({ id: 'c' + ++n, name, type, colors: [].concat(colors), pattern: 'solid',
  formality: 'smart casual', lane: 'ivy', seasons: ['all'], status: 'active' }, more);
const shirt = piece('Blue Shirt', 'shirt', 'light blue'), tee = piece('White Tee', 't-shirt', 'white', { formality: 'casual' });
const greys = piece('Grey Trousers', 'trousers', 'grey', { formality: 'formal-leaning' }), navyChinos = piece('Navy Chinos', 'chinos', 'navy');
const knit = piece('Navy Knit', 'knitwear', 'navy'), blazer = piece('Navy Blazer', 'tailoring', 'navy', { formality: 'formal' });
const overcoat = piece('Dark Navy Overcoat', 'outerwear', 'dark navy', { formality: 'formal-leaning' });
const shell = piece('Grey Rain Shell', 'outerwear', 'grey', { formality: 'utility', lane: 'shared' });
const loafers = piece('Black Loafers', 'shoes', 'black'), longwings = piece('Brown Longwings', 'shoes', 'dark brown');
const blackBelt = piece('Black Belt', 'accessory', 'black'), brownBelt = piece('Brown Belt', 'accessory', 'brown', { lane: 'rugged' });
const tie = piece('Repp Stripe Tie', 'accessory', ['navy', 'cream'], { formality: 'formal', pattern: 'repp stripe' });
const shorts = piece('Khaki Shorts', 'shorts', 'khaki');
const closet = [shirt, tee, greys, navyChinos, knit, blazer, overcoat, shell, loafers, longwings, blackBelt, brownBelt, tie, shorts];
const first = (wish, list) => Picker.pick(list || closet, Object.assign({ today: '2026-12-26' }, wish), 3)[0];
const names = outfit => Object.values(outfit.pieces).filter(Boolean).map(item => item.name);

test('a freezing day gets a coat, a mild one does not', () => {
  assert.equal(first({ occasion: 'class', feels: 0 }).pieces.coat, overcoat);
  assert.equal(first({ occasion: 'class', feels: 20 }).pieces.coat, null);
});
test('rain brings out the shell, and says so', () => {
  const outfit = first({ occasion: 'class', feels: 12, rain: true });
  assert.equal(outfit.pieces.coat, shell);
  assert.ok(outfit.reasons.some(reason => reason.includes('keeps the rain out')));
});
test('rain with nothing for it is a warning', () => {
  const outfit = first({ occasion: 'class', feels: 12, rain: true }, closet.filter(item => item !== shell));
  assert.ok(outfit.warnings.includes('Nothing here keeps the rain out'));
});
test('the belt always matches the leather on your feet', () => {
  for (const feels of [2, 10, 18, 25]) for (const outfit of Picker.pick(closet, { occasion: 'class', feels }, 3)) {
    const { feet, belt } = outfit.pieces;
    assert.equal(belt, feet === loafers ? blackBelt : brownBelt);
  }
});
test('navy on navy loses to navy on grey', () => {
  assert.equal(first({ occasion: 'dinner', feels: 12, pins: [knit.id] }).pieces.legs, greys);
});
test('an interview has a jacket and a tie', () => {
  const { pieces } = first({ occasion: 'interview', feels: 12 });
  assert.ok(pieces.jacket === blazer && pieces.tie === tie);
});
test('shorts wait for warm weather', () => {
  for (const outfit of Picker.pick(closet, { occasion: 'weekend', feels: 10 }, 5)) assert.notEqual(outfit.pieces.legs, shorts);
});
test('demoted, gone and gym pieces are never picked', () => {
  const out = ['demoted', 'gone', 'retired'].map(status => piece('Out ' + status, 'shirt', 'white', { status }));
  const gym = piece('Gym Shirt', 'shirt', 'white', { lane: 'gym' });
  const all = Picker.pick([...closet, ...out, gym], { occasion: 'class', feels: 15 }, 10).flatMap(names);
  assert.ok(!all.some(name => name.startsWith('Out ') || name === 'Gym Shirt'));
});
test('the two lanes never share an outfit', () => {
  const jeans = piece('Work Jeans', 'jeans', 'indigo', { lane: 'rugged', formality: 'casual' });
  const henley = piece('Henley', 'shirt', 'cream', { lane: 'rugged', formality: 'casual' });
  for (const outfit of Picker.pick([...closet, jeans, henley], { occasion: 'weekend', feels: 12 }, 10)) {
    const lanes = new Set(['top', 'mid', 'jacket', 'legs', 'feet'].map(place => outfit.pieces[place]).filter(Boolean).map(item => item.lane));
    lanes.delete('shared');
    assert.ok(lanes.size <= 1, names(outfit).join(', '));
  }
});
test('what you wore yesterday gives way to something else', () => {
  const twin = piece('White Shirt', 'shirt', 'white'), worn = Object.assign({}, twin, { id: 'worn', name: 'Worn Shirt', lastWorn: '2026-12-25', wears: 9 });
  assert.equal(first({ occasion: 'class', feels: 15 }, [twin, worn, greys, loafers, blackBelt]).pieces.top, twin);
});
test('a pinned piece is in every outfit, and a refused one in none', () => {
  for (const outfit of Picker.pick(closet, { occasion: 'class', feels: 12, pins: [navyChinos.id], not: [shirt.id] }, 3)) {
    assert.equal(outfit.pieces.legs, navyChinos);
    assert.notEqual(outfit.pieces.top, shirt);
  }
});
test('an empty closet gives nothing and does not fail', () => assert.deepEqual(Picker.pick([], { occasion: 'class', feels: 10 }, 3), []));
test('the real closet dresses every occasion in every weather', () => {
  global.window = {};
  require('node:vm').runInThisContext(require('node:fs').readFileSync(require('node:path').join(__dirname, '../data.js'), 'utf8'));
  const real = window.ALABASTER.closet; delete global.window;
  for (const occasion of Object.keys(Picker.OCCASIONS)) for (const feels of [-5, 5, 15, 25]) for (const rain of [false, true])
    assert.ok(Picker.pick(real, { occasion, feels, rain, today: '2026-12-26' }, 3).length, occasion + ' at ' + feels);
});
