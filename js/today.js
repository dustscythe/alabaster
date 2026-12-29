/* What to wear today: the weather, the occasion, and three outfits from the closet with the reasons for each. */
(function (root) {
  'use strict';
  const { h, photo, toast, cap, today } = root.UI, { remember, recall } = root.Alabaster;
  const state = { occasion: recall('alabaster_occasion') || 'class', feels: null, rain: null, weather: null, trouble: '',
    pins: [], not: [], at: 0, asked: false };
  const ORDER = ['coat', 'jacket', 'mid', 'top', 'legs', 'feet', 'belt', 'tie', 'scarf', 'hat', 'gloves'];
  const MAIN = ['coat', 'jacket', 'mid', 'top', 'legs', 'feet'];
  let place = null;

  const degrees = c => Math.round(recall('alabaster_units') === 'f' ? c * 9 / 5 + 32 : c) + '°';
  const conditions = () => ({ feels: state.feels ?? (state.weather ? state.weather.feels : 12), rain: state.rain ?? !!(state.weather && state.weather.rain) });

  async function load(refresh) {
    if (state.asked && !refresh) return;
    state.asked = true;
    try { state.weather = await root.Weather.today(); state.trouble = ''; } catch (problem) { state.trouble = problem.message; }
    draw();
  }
  function change(values) { Object.assign(state, { at: 0 }, values); draw(); }

  function weatherBar() {
    const { feels, rain } = conditions(), now = state.weather;
    const line = now ? now.name + ': feels ' + degrees(now.low) + ' to ' + degrees(now.high) + (now.snow ? ', snow' : now.rain ? ', rain' : ', dry')
      : state.trouble || 'No place set, so this is a guess. Set yours, or slide to what it feels like';
    return h('section.weather', null,
      h('p', null, line, ' ', h('button.link', { type: 'button', onclick: askPlace }, now ? 'Change place' : 'Set place')),
      h('div.dial', null,
        h('label', null, 'Dress for ', h('output', null, degrees(feels)),
          h('input', { type: 'range', min: -10, max: 32, step: 1, value: Math.round(feels), 'aria-label': 'Temperature to dress for',
            oninput: event => { event.target.previousSibling.textContent = degrees(+event.target.value); },
            onchange: event => change({ feels: +event.target.value }) })),
        h('button.chip', { type: 'button', 'aria-pressed': String(rain), onclick: () => change({ rain: !rain }) }, 'Rain')));
  }
  function askPlace() {
    const name = h('input', { type: 'text', placeholder: 'St Andrews', autofocus: true });
    const done = async work => {
      try { await work(); Object.assign(state, { feels: null, rain: null, at: 0 }); root.UI.sheet.close(); load(true); } catch (problem) { toast(problem.message); }
    };
    root.UI.sheet.open(h('form.stack', { onsubmit: event => { event.preventDefault(); if (name.value.trim()) done(() => root.Weather.find(name.value.trim())); } },
      h('h2', null, 'Where are you?'), root.UI.field('Town or city', name),
      h('div.actions', null, h('button.btn.solid', { type: 'submit' }, 'Use this place'),
        h('button.btn', { type: 'button', onclick: () => done(() => root.Weather.here()) }, 'Use where I am now')),
      h('p.soft', null, 'It stays on this device. Only the coordinates go to Open-Meteo, for the forecast.')));
  }

  function pieceCard(slot, item, big) {
    const pinned = state.pins.includes(item.id);
    return h('div.worn' + (big ? '.big' : ''), null,
      h('button.shot', { type: 'button', 'aria-label': 'Open ' + item.name, onclick: () => root.Detail.open(item.id) }, photo(item, true)),
      h('div.worn-text', null, h('span', null, item.name),
        h('span.worn-actions', null,
          h('button.link', { type: 'button', 'aria-pressed': String(pinned), onclick: () => change({ pins: pinned ? state.pins.filter(id => id !== item.id)
            : [...state.pins.filter(id => root.Picker.slot(root.Store.find(id)) !== slot), item.id] }) }, pinned ? 'Kept' : 'Keep'),
          h('button.link', { type: 'button', onclick: () => change({ not: [...state.not, item.id], pins: state.pins.filter(id => id !== item.id) }) }, 'Not this'))));
  }
  function wear(outfit) {
    const items = Object.values(outfit.pieces).filter(Boolean), before = items.map(item => [item, item.wears, item.lastWorn]);
    items.forEach(item => { item.wears = (item.wears || 0) + 1; item.lastWorn = today(); });
    root.Store.touch();
    toast('Logged. These rest for a week', () => {
      before.forEach(([item, wears, last]) => { item.wears = wears; if (last === undefined) delete item.lastWorn; else item.lastWorn = last; });
      root.Store.touch();
    });
  }
  function keepOutfit(outfit) {
    const items = MAIN.concat('belt', 'tie').map(slot => outfit.pieces[slot]).filter(Boolean);
    const made = { id: 'o' + Math.random().toString(36).slice(2, 8), name: root.Picker.OCCASIONS[state.occasion].label + ', ' + degrees(conditions().feels),
      lane: outfit.lane, pieces: items.map(item => item.id), formula: items.map(item => item.name.replace(/\s*\(.*?\)/g, '')).join(' + '),
      notes: outfit.reasons.join('. ') };
    root.Store.db.outfits.push(made); root.Store.touch();
    toast('Kept in Outfits', () => root.Store.remove('outfits', made.id));
  }
  function outfitView(outfit) {
    const shown = ORDER.filter(slot => outfit.pieces[slot]);
    const mains = shown.filter(slot => MAIN.includes(slot)), rest = shown.filter(slot => !MAIN.includes(slot));
    return h('article.outfit', null,
      h('div.worn-main', null, mains.map(slot => pieceCard(slot, outfit.pieces[slot], true))),
      rest.length ? h('div.worn-rest', null, rest.map(slot => pieceCard(slot, outfit.pieces[slot]))) : null,
      h('div.why', null,
        h('ul', null, outfit.reasons.map(reason => h('li', null, reason)), outfit.warnings.map(warning => h('li.warn', null, warning))),
        h('div.actions', null, h('button.btn.solid', { type: 'button', onclick: () => wear(outfit) }, 'Wearing this'),
          h('button.btn', { type: 'button', onclick: () => keepOutfit(outfit) }, 'Keep as an outfit'))));
  }

  function draw() {
    if (!place || !place.isConnected) return;
    const { feels, rain } = conditions();
    const outfits = root.Picker.pick(root.Store.db.closet, { occasion: state.occasion, feels, rain, pins: state.pins, not: state.not, today: today() }, 3);
    const at = Math.min(state.at, Math.max(0, outfits.length - 1));
    place.replaceChildren(
      h('h1', null, new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
      weatherBar(),
      h('div.chips', { role: 'group', 'aria-label': 'Occasion' }, Object.entries(root.Picker.OCCASIONS).map(([key, occasion]) =>
        h('button.chip', { type: 'button', 'aria-pressed': String(key === state.occasion), onclick: () => { remember('alabaster_occasion', key); change({ occasion: key }); } }, occasion.label))),
      ...(outfits.length ? [
        h('div.choices', { role: 'group', 'aria-label': 'Options' }, outfits.map((outfit, number) =>
          h('button.choice', { type: 'button', 'aria-pressed': String(number === at), onclick: () => { state.at = number; draw(); } },
            root.UI.swatches(MAIN.slice(0).map(slot => outfit.pieces[slot]).filter(Boolean).map(item => (item.colors || ['olive'])[0])),
            cap(outfit.lane) + ' ' + (number + 1)))),
        outfitView(outfits[at])
      ] : [h('p.empty', null, 'Nothing in the closet fits that. Try another occasion, or let the refused pieces back in.')]),
      state.pins.length || state.not.length ? h('p.soft', null, state.pins.length + ' kept, ' + state.not.length + ' refused. ',
        h('button.link', { type: 'button', onclick: () => change({ pins: [], not: [] }) }, 'Start again')) : '');
  }
  root.Today = { show(main) { place = h('div.today'); main.replaceChildren(place); draw(); load(); }, draw };
})(window);
