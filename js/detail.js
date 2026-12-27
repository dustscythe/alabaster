/* The sheet for one record: read it, change it, log a wear, buy it or delete it. A new record is only kept once you press Add. */
(function (root) {
  'use strict';
  const { h, field, select, swatches, photo, toast, sheet, cap, link, today, LANES } = root.UI, store = root.Store;
  const TYPES = ['t-shirt', 'polo', 'shirt', 'knitwear', 'tailoring', 'outerwear', 'trousers', 'chinos', 'jeans', 'shorts', 'shoes', 'boots', 'accessory'];
  const FORMALITY = ['utility', 'athletic', 'casual', 'smart casual', 'formal-leaning', 'formal'];
  const STATUS = { closet: ['active', 'probation', 'demoted', 'retired', 'gone'], wishlist: ['wishlist', 'ordered', 'paused'] };
  const TITLE = { closet: 'name', wishlist: 'slot', outfits: 'name', lookbook: 'title' }, NOTE = { closet: 'statusNote', wishlist: 'notes', outfits: 'notes', lookbook: 'note' };
  const KIND = { closet: 'piece', wishlist: 'slot', outfits: 'outfit', lookbook: 'reference' };
  const uid = letter => letter + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 5);
  const listOf = id => Object.keys(TITLE).find(list => store.db[list].some(item => item.id === id));
  /** The options offered, with whatever the record already says always among them. */
  const withOwn = (options, value) => options.includes(value) ? options : [value || '', ...options];

  function open(id) {
    const list = listOf(id);
    if (list) show(list, store.find(id), false);
  }
  function add(list) {
    const blank = {
      closet: () => ({ id: uid('c'), name: '', lane: 'ivy', type: 'shirt', colors: [], pattern: 'solid', formality: 'smart casual', seasons: ['all'], aesthetic: [],
        status: 'active', statusNote: '', image: null, wears: 0, dateAdded: today() }),
      wishlist: () => ({ id: uid('w'), priority: Math.floor(Math.max(0, ...store.db.wishlist.map(item => item.priority || 0))) + 1, lane: 'ivy', slot: '', type: 'shirt', colors: [],
        aesthetic: [], formality: 'smart casual', seasons: ['all'], notes: '', status: 'wishlist', tiers: [], image: null }),
      outfits: () => ({ id: uid('o'), name: '', lane: 'ivy', pieces: [], formula: '', notes: '', missing: [] }),
      lookbook: () => ({ id: uid('l'), title: '', source: '', lane: 'ivy', aesthetic: [], url: '', note: '', image: null })
    }[list];
    if (blank) show(list, blank(), true);
  }

  function show(list, item, draft) {
    const again = () => show(list, item, draft);
    const set = key => value => { item[key] = value; if (!draft) store.touch(); };
    const text = (label, key, props) => field(label, h('input', Object.assign({ type: 'text', value: item[key] ?? '', onchange: event => set(key)(event.target.value.trim()) }, props)));
    const pick = (label, key, options) => field(label, select(withOwn(options, item[key]), item[key], set(key)));
    const tags = (label, key, hint) => field(label, h('input', { type: 'text', value: (item[key] || []).join(', '), placeholder: hint,
      onchange: event => { set(key)(event.target.value.split(',').map(word => word.trim().toLowerCase()).filter(Boolean)); if (key === 'colors') again(); } }));
    const name = h('input.title', { type: 'text', value: item[TITLE[list]] || '', placeholder: 'Name this ' + KIND[list], 'aria-label': 'Name', autofocus: draft,
      onchange: event => { if (event.target.value.trim()) set(TITLE[list])(event.target.value.trim()); else event.target.value = item[TITLE[list]]; } });
    const note = field('Notes', h('textarea', { rows: 4, value: item[NOTE[list]] || '', onchange: event => set(NOTE[list])(event.target.value) }));
    const garment = () => [pick('Lane', 'lane', LANES), pick('Type', 'type', TYPES), pick('Status', 'status', STATUS[list]), pick('Formality', 'formality', FORMALITY),
      tags('Colours', 'colors', 'navy, cream'), list === 'closet' ? text('Pattern', 'pattern') : text('Buy order', 'priority', { inputMode: 'decimal',
        onchange: event => { const value = parseFloat(event.target.value); if (Number.isFinite(value)) set('priority')(value); else event.target.value = item.priority; } }),
      tags('Seasons', 'seasons', 'all'), tags('Style', 'aesthetic', 'ivy, trad')];

    const body = {
      closet: () => [item.image || item.colors.length ? photo(item, true) : null, name, swatches(item.colors), draft ? null : wears(item, again), h('div.fields', null, garment()), note,
        text('Photo', 'image', { placeholder: 'photos/name.jpg', onchange: event => { set('image')(event.target.value.trim() || null); again(); } }), culture(item)],
      wishlist: () => [name, swatches(item.colors), tiers(item), draft ? null : bought(item), h('div.fields', null, garment()), note, culture(item)],
      outfits: () => [name, h('div.fields', null, pick('Lane', 'lane', LANES), tags('Still needs', 'missing', 'brown belt')), text('Formula', 'formula'), pieces(item, draft, again), note],
      lookbook: () => [item.image ? photo(item, true) : null, name, h('div.fields', null, pick('Lane', 'lane', LANES), text('Source', 'source'), tags('Style', 'aesthetic', 'western')),
        note, text('Link', 'url', { type: 'url', inputMode: 'url' }), text('Picture', 'image', { onchange: event => { set('image')(event.target.value.trim() || null); again(); } }),
        link(item.url) ? h('p', null, h('a', { href: item.url, target: '_blank', rel: 'noopener' }, 'See the original')) : null]
    }[list]();

    const actions = draft
      ? h('div.actions', null, h('button.btn.solid', { type: 'button', onclick: () => {
        if (!item[TITLE[list]]) { name.focus(); toast('Give it a name first'); return; }
        store.db[list].push(item); store.touch(); sheet.close(); toast('Added', () => store.remove(list, item.id));
      } }, 'Add ' + KIND[list]))
      : h('div.actions', null, h('button.btn.danger', { type: 'button', onclick: () => {
        const back = store.remove(list, item.id); sheet.close(); toast('Deleted ' + (item[TITLE[list]] || KIND[list]), back);
      } }, 'Delete ' + KIND[list]));
    sheet.open(h('div.detail', null, body, actions));
  }

  function wears(item, again) {
    return h('p.wear', null, (item.wears || 0) + (item.wears === 1 ? ' wear' : ' wears') + (item.lastWorn ? ', last on ' + item.lastWorn : ''),
      h('button.btn', { type: 'button', onclick: () => {
        const before = [item.wears, item.lastWorn];
        item.wears = (item.wears || 0) + 1; item.lastWorn = today(); store.touch(); again();
        toast('Logged', () => { item.wears = before[0]; if (before[1]) item.lastWorn = before[1]; else delete item.lastWorn; store.touch(); if (root.UI.$('sheet').open) again(); });
      } }, 'Wore it today'));
  }
  const culture = item => item.culture ? h('p.culture', null, item.culture) : null;
  const tiers = item => (item.tiers || []).length ? h('ul.tiers', null, item.tiers.map(tier => h('li', null, h('span', null, cap(tier.tier)),
    link(tier.url) ? h('a', { href: tier.url, target: '_blank', rel: 'noopener' }, tier.brand) : h('span', null, tier.brand), h('b', null, tier.price)))) : null;

  /** Buying a slot files it in the closet, with which one you bought in its note. */
  function bought(item) {
    const file = tier => {
      const piece = { id: uid('c'), name: item.slot + (tier ? ' (' + tier.brand + ')' : ''), lane: item.lane === 'bridge' ? 'shared' : item.lane, type: item.type,
        colors: item.colors || [], pattern: '', formality: item.formality || '', seasons: item.seasons || [], aesthetic: item.aesthetic || [], status: 'active',
        statusNote: 'Purchased ' + today() + (tier ? ' at ' + tier.tier + ' tier: ' + tier.brand + ', ' + tier.price : '') + '. Photo pending.', image: null, wears: 0, dateAdded: today() };
      store.db.closet.push(piece);
      const back = store.remove('wishlist', item.id);
      sheet.close();
      toast('Moved to the closet', () => { store.db.closet = store.db.closet.filter(one => one !== piece); back(); });
    };
    return h('details.bought', null, h('summary', null, 'I bought this'), h('div.actions', null, (item.tiers || []).map(tier =>
      h('button.btn', { type: 'button', onclick: () => file(tier) }, tier.brand)), h('button.btn', { type: 'button', onclick: () => file(null) }, 'Something else')));
  }

  function pieces(outfit, draft, again) {
    const owned = store.db.closet.filter(item => !['gone', 'retired'].includes(item.status) || outfit.pieces.includes(item.id));
    const rows = owned.map(item => h('label', null, h('input', { type: 'checkbox', checked: outfit.pieces.includes(item.id), onchange: event => {
      outfit.pieces = event.target.checked ? [...outfit.pieces, item.id] : outfit.pieces.filter(id => id !== item.id);
      if (!draft) store.touch();
      summary.textContent = count();
    } }), h('span', null, item.name), swatches(item.colors)));
    const count = () => outfit.pieces.length + (outfit.pieces.length === 1 ? ' piece from the closet' : ' pieces from the closet');
    const summary = h('summary', null, count());
    const find = h('input', { type: 'search', placeholder: 'Find a piece', 'aria-label': 'Find a piece', oninput: event => {
      const query = event.target.value.toLowerCase();
      rows.forEach((row, at) => { row.hidden = !(owned[at].name + ' ' + owned[at].type + ' ' + owned[at].colors).toLowerCase().includes(query); });
    } });
    return h('details.pieces', { open: draft }, summary, find, h('div.rows', null, rows));
  }

  root.Detail = { open, add };
})(window);
