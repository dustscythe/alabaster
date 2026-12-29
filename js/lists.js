/* The closet, wishlist, outfits, lookbook and guide. */
(function (root) {
  'use strict';
  const { h, photo, lane, swatches, select, cap, link } = root.UI, store = root.Store;
  const BUNDLES = [['Tees and polos', ['t-shirt', 'polo']], ['Shirts', ['shirt']], ['Knitwear', ['knitwear']],
    ['Trousers and denim', ['trousers', 'chinos', 'jeans', 'shorts']], ['Footwear', ['shoes', 'boots']],
    ['Outerwear and tailoring', ['outerwear', 'tailoring']], ['Accessories', ['accessory']]];
  const filters = { lane: 'all', type: 'all', query: '', show: 'wear', sort: 'priority' };
  const inUse = item => ['active', 'probation'].includes(item.status);

  const matches = item => (filters.lane === 'all' || item.lane === filters.lane) && (filters.type === 'all' || item.type === filters.type)
    && filters.query.toLowerCase().split(/\s+/).every(word => JSON.stringify(item).toLowerCase().includes(word));
  const open = item => () => root.Detail.open(item.id);
  const openable = (item, name, content, className) => h('article.card' + (className || ''), null, content,
    h('button.cover', { type: 'button', 'aria-label': name, onclick: open(item) }));

  function pieceCard(item) {
    const status = inUse(item) ? (item.status === 'probation' ? 'On probation' : '') : cap(item.status);
    return openable(item, item.name, [photo(item), h('div.card-text', null, h('h3', null, item.name),
      h('p.meta', null, swatches(item.colors), lane(item.lane), status ? h('span.status', null, status) : null,
        item.wears ? h('span', null, item.wears + (item.wears === 1 ? ' wear' : ' wears')) : null))]);
  }
  function slotCard(item, place) {
    return openable(item, item.slot, h('div.card-text', null,
      h('p.meta', null, h('span.rank', null, 'No. ' + place), lane(item.lane), swatches(item.colors), item.keystone ? h('span.status', null, 'Keystone') : null),
      h('h3', null, item.slot),
      h('ul.tiers', null, (item.tiers || []).map(tier => h('li', null, h('span', null, cap(tier.tier)),
        link(tier.url) ? h('a', { href: tier.url, target: '_blank', rel: 'noopener' }, tier.brand) : h('span', null, tier.brand), h('b', null, tier.price))))), '.slot');
  }
  function outfitCard(item) {
    const pieces = (item.pieces || []).map(id => store.db.closet.find(piece => piece.id === id)).filter(Boolean), missing = item.missing || [];
    return openable(item, item.name, [
      pieces.length ? h('div.strip', null, pieces.slice(0, 5).map(piece => photo(piece))) : null,
      h('div.card-text', null, h('p.meta', null, lane(item.lane), h('span.status' + (missing.length || !pieces.length ? '' : '.good'), null,
        missing.length ? 'Needs ' + missing.join(', ') : pieces.length ? 'You own it all' : 'No pieces linked yet')),
      h('h3', null, item.name), h('p', null, item.formula || ''))], '.wide');
  }
  function lookCard(item) {
    return openable(item, item.title, [item.image ? photo(item) : null, h('div.card-text', null, h('p.meta', null, lane(item.lane), h('span', null, item.source || '')),
      h('h3', null, item.title), h('p', null, item.note || ''))], '.wide');
  }

  /** Filters stay put while the list under them is redrawn, so typing in the search box never loses its place. */
  function page(main, title, list, controls, body) {
    const results = h('div'), count = h('p.count', { role: 'status' });
    const redraw = () => { const [text, ...content] = body(); count.textContent = text; results.replaceChildren(...content); };
    const lanes = root.UI.LANES.filter(name => list.some(item => item.lane === name));
    const bar = h('div.filters', null,
      h('input', { type: 'search', placeholder: 'Search', value: filters.query, 'aria-label': 'Search ' + title.toLowerCase(), oninput: event => { filters.query = event.target.value; redraw(); } }),
      select([['all', 'Both lanes'], ...lanes], filters.lane, value => { filters.lane = value; redraw(); }), ...controls(redraw));
    main.replaceChildren(h('div.page-head', null, h('h1', null, title), h('button.btn', { type: 'button', onclick: () => root.Detail.add(root.App.view) }, 'Add')), bar, count, results);
    redraw();
  }
  const types = (list, redraw) => select([['all', 'Every type'], ...new Set(list.map(item => item.type).filter(Boolean))].sort((a, b) => a[0] === 'all' ? -1 : b[0] === 'all' ? 1 : String(a).localeCompare(b)),
    filters.type, value => { filters.type = value; redraw(); });

  const views = {
    closet(main) {
      const list = store.db.closet;
      page(main, 'Closet', list, redraw => [types(list, redraw), select([['wear', 'In use'], ['out', 'Demoted or gone'], ['all', 'Everything']], filters.show, value => { filters.show = value; redraw(); })], () => {
        const found = list.filter(matches).filter(item => filters.show === 'all' || inUse(item) === (filters.show === 'wear'));
        const groups = BUNDLES.map(([name, kinds]) => [name, found.filter(item => kinds.includes(item.type))]);
        groups.push(['Other', found.filter(item => !BUNDLES.some(([, kinds]) => kinds.includes(item.type)))]);
        return [found.length + ' of ' + list.length + ' pieces', ...groups.filter(([, items]) => items.length).map(([name, items]) =>
          h('section', null, h('h2.bundle', null, name, h('span', null, String(items.length))), h('div.grid', null, items.map(pieceCard)))),
        ...(found.length ? [] : [h('p.empty', null, 'Nothing matches. Loosen the filters.')])];
      });
    },
    wishlist(main) {
      const list = store.db.wishlist, order = [...list].sort((a, b) => a.priority - b.priority);
      page(main, 'Wishlist', list, redraw => [types(list, redraw), select([['priority', 'Buy order'], ['slot', 'A to Z']], filters.sort, value => { filters.sort = value; redraw(); })], () => {
        const found = list.filter(matches).sort((a, b) => filters.sort === 'slot' ? a.slot.localeCompare(b.slot) : a.priority - b.priority);
        return [found.length + ' open slots', h('div.grid.roomy', null, found.map(item => slotCard(item, order.indexOf(item) + 1)))];
      });
    },
    outfits(main) {
      const list = store.db.outfits;
      page(main, 'Outfits', list, () => [], () => { const found = list.filter(matches); return [found.length + ' outfits', h('div.grid.roomy', null, found.map(outfitCard))]; });
    },
    lookbook(main) {
      const list = store.db.lookbook;
      page(main, 'Lookbook', list, () => [], () => { const found = list.filter(matches); return [found.length + ' references', h('div.grid.roomy', null, found.map(lookCard))]; });
    },
    guide(main) {
      main.replaceChildren(h('h1', null, 'Guide'), h('div.guide', null, (store.db.guide || []).map(part => h('section', null, h('h2', null, part.title), h('p', null, part.body)))));
    }
  };
  root.Lists = { views, reset() { Object.assign(filters, { lane: 'all', type: 'all', query: '' }); } };
})(window);
