/* Starts the app: which view is showing, the save button, and this device's settings. */
(function (root) {
  'use strict';
  const { h, $, field, select, sheet, toast } = root.UI, store = root.Store, github = root.GitHub;
  const VIEWS = { today: ['Today', 'M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7'],
    closet: ['Closet', 'M12 9V7.5a2 2 0 1 0-2-2M12 9l9 6.5a1 1 0 0 1-.6 1.8H3.6a1 1 0 0 1-.6-1.8z'],
    outfits: ['Outfits', 'M8 4l-5 3 1.5 4L7 10v10h10V10l2.500 1L21 7l-5-3a4 4 0 0 1-8 0'],
    wishlist: ['Wishlist', 'M6 8h12l1 12H5zM9 8a3 3 0 0 1 6 0'],
    lookbook: ['Lookbook', 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9h.01'],
    inbox: ['Inbox', 'M4 13l3-8h10l3 8v6H4zM4 13h5l1 2h4l1-2h5'],
    guide: ['Guide', 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11'] };
  const app = { view: 'today', settings, go };
  root.App = app;

  function go() {
    const wanted = location.hash.slice(1);
    app.view = VIEWS[wanted] ? wanted : 'today';
    root.Lists.reset();
    document.title = VIEWS[app.view][0] + ' · Alabaster';
    draw(); drawNav();
    root.scrollTo(0, 0);
  }
  function draw() {
    const main = $('main');
    if (app.view === 'today') root.Today.show(main);
    else if (app.view === 'inbox') root.Inbox.show(main);
    else root.Lists.views[app.view](main);
  }
  function drawNav() {
    $('nav').replaceChildren(...Object.entries(VIEWS).map(([key, [name, path]]) => {
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      icon.setAttribute('viewBox', '0 0 24 24'); icon.setAttribute('aria-hidden', 'true'); line.setAttribute('d', path); icon.append(line);
      return h('a', { href: '#' + key, 'aria-current': key === app.view ? 'page' : null }, icon, h('span', null, name));
    }));
  }
  function drawSave() {
    const button = $('save');
    button.textContent = store.dirty ? 'Save' : 'Saved';
    button.classList.toggle('solid', store.dirty);
  }

  let saving = false;
  async function save() {
    if (saving) return;
    if (!store.dirty) { toast('Nothing to save'); return; }
    saving = true; $('save').textContent = 'Saving...';
    try {
      const done = github.ready() ? await store.push() : await store.writeFile();
      toast(done === 'joined' ? 'Saved, together with changes made elsewhere' : done === 'downloaded' ? 'data.js downloaded. Put it over the old one in the Alabaster folder' : 'Saved');
    } catch (problem) {
      if (problem.name !== 'AbortError') toast(problem instanceof TypeError ? 'No connection. Your edits are kept on this device' : problem.message + '. Your edits are kept on this device');
    } finally { saving = false; drawSave(); }
  }

  function settings() {
    const held = github.config() || {}, part = (label, key, props) => field(label, h('input', Object.assign({ name: key, type: 'text', value: held[key] || '', autocomplete: 'off', spellcheck: false }, props)));
    sheet.open(h('form.stack', { onsubmit: event => {
      event.preventDefault();
      const value = Object.fromEntries([...new FormData(event.target)].map(([key, text]) => [key, text.trim()]));
      value.token = value.token || held.token;
      if (!value.token) { toast('It needs a token to save'); return; }
      if (!github.setConfig(Object.assign({}, held, value))) { toast('This browser will not keep settings'); return; }
      sheet.close(); toast('This device is set up'); refresh(true); if (app.view === 'inbox') draw();
    } },
    h('h2', null, 'Saving from this device'),
    h('p.soft', null, 'Edits save to your GitHub repository. Use a fine-grained token that can reach only this repository, with Contents set to read and write. It is kept in this browser and sent only to GitHub.'),
    h('div.fields', null, part('Owner', 'owner', { value: held.owner || 'dustscythe' }), part('Repository', 'repo', { value: held.repo || 'alabaster' }), part('Branch', 'branch', { value: held.branch || 'main' }),
      part('Token', 'token', { type: 'password', value: '', placeholder: held.token ? 'Saved. Leave blank to keep it' : 'github_pat_...' })),
    h('div.actions', null, h('button.btn.solid', { type: 'submit' }, 'Use these'), held.token ? h('button.btn.danger', { type: 'button', onclick: () => {
      github.setConfig(Object.assign({}, held, { token: '' })); sheet.close(); toast('Token removed from this device');
    } }, 'Remove the token') : null),
    h('h2', null, 'Temperature'),
    select([['c', 'Celsius'], ['f', 'Fahrenheit']], root.Alabaster.recall('alabaster_units') || 'c', value => { root.Alabaster.remember('alabaster_units', value); draw(); })));
  }

  /** The page can be a cached copy, so look for anything filed since. Quiet when there is no connection. */
  async function refresh(loud) {
    if (!github.ready()) return;
    try {
      const news = await store.pull();
      if (news === 'updated') toast('Brought up to date'); else if (news === 'joined') toast('Joined your unsaved edits with newer changes');
    } catch (problem) { if (loud) toast(problem.message || 'GitHub did not answer'); }
  }

  store.onChange(() => { drawSave(); if (app.view === 'today') root.Today.draw(); else if (app.view !== 'inbox') { const at = root.scrollY; draw(); root.scrollTo(0, at); } });
  root.addEventListener('hashchange', () => { if ($('sheet').open) sheet.close(); go(); });
  root.addEventListener('beforeunload', event => { if (store.dirty) event.preventDefault(); });
  root.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key === 's') { event.preventDefault(); save(); } });
  $('save').addEventListener('click', save);
  $('settings').addEventListener('click', settings);
  $('photos').addEventListener('change', event => { root.Inbox.upload(event.target.files); event.target.value = ''; });
  $('sheet').addEventListener('click', event => { if (event.target === $('sheet')) sheet.close(); });

  const restored = store.restore();
  go(); drawSave();
  if (restored) toast('Your unsaved edits are back');
  store.recallHandle(); refresh(false);
})(window);
