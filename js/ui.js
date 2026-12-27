/* Small pieces every view uses: building elements, photos and swatches, the sheet, and messages with an undo. */
(function (root) {
  'use strict';
  /** h('button.btn', { onclick }, 'Save'): text is always set as text, so nothing in the data can run as HTML. */
  function h(spec, props, ...children) {
    const [tag, ...classes] = spec.split('.'), node = document.createElement(tag || 'div');
    if (classes.length) node.className = classes.join(' ');
    Object.entries(props || {}).forEach(([key, value]) => {
      if (value == null || value === false) return;
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key in node && key !== 'list' && key !== 'form') node[key] = value;
      else node.setAttribute(key, value === true ? '' : value);
    });
    node.append(...children.flat(Infinity).filter(child => child != null && child !== false));
    return node;
  }
  const $ = id => document.getElementById(id);
  const link = url => /^https?:\/\//i.test(url || '') ? url : null;

  const LANES = ['ivy', 'rugged', 'bridge', 'shared', 'gym', 'retired'];
  const cap = text => text ? text[0].toUpperCase() + text.slice(1) : '';
  const lane = name => h('span.lane.lane-' + (LANES.includes(name) ? name : 'shared'), null, cap(name));
  const swatches = colors => h('span.swatches', null, (colors || []).map(color =>
    h('i', { style: 'background:' + root.Colors.hex(color), title: color })));

  /** A piece's photo, or its colours when it has none yet. */
  function photo(item, eager) {
    if (item.image) return h('img.photo', { src: item.image, alt: '', loading: eager ? 'eager' : 'lazy', decoding: 'async',
      onerror: event => event.target.replaceWith(blank(item)) });
    return blank(item);
  }
  function blank(item) {
    const [first, second] = (item.colors || []).map(color => root.Colors.hex(color));
    return h('div.photo.blank', { style: first ? 'background:linear-gradient(155deg,' + first + ' 0 62%,' + (second || first) + ' 62%)' : '' },
      h('span', null, item.type || 'piece'));
  }

  let undo = null, timer = null;
  function toast(message, back) {
    const box = $('toast');
    undo = back || null;
    box.replaceChildren(message, ...(back ? [h('button', { type: 'button', onclick: () => { const go = undo; undo = null; hide(); if (go) go(); } }, 'Undo')] : []));
    if (box.showPopover) { if (box.matches(':popover-open')) box.hidePopover(); box.showPopover(); }   // above an open sheet
    box.classList.add('show');
    clearTimeout(timer); timer = setTimeout(hide, back ? 7000 : 3200);
  }
  const hide = () => { const box = $('toast'); box.classList.remove('show'); if (box.hidePopover && box.matches(':popover-open')) box.hidePopover(); };

  const sheet = {
    open(...content) {
      const box = $('sheet');
      box.replaceChildren(h('button.icon-btn.close', { type: 'button', 'aria-label': 'Close', onclick: () => box.close() },
        h('span', { 'aria-hidden': 'true' }, '\u00d7')), ...content.flat());
      if (!box.open) box.showModal();
      box.scrollTop = 0;
    },
    close() { $('sheet').close(); }
  };
  const field = (label, control) => h('label.field', null, h('span', null, label), control);
  const select = (options, value, change) => h('select', { onchange: event => change(event.target.value) },
    options.map(option => { const [key, text] = Array.isArray(option) ? option : [option, cap(option)]; return h('option', { value: key, selected: key === value }, text); }));
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

  root.UI = { h, $, link, lane, swatches, photo, toast, sheet, field, select, cap, today, LANES };
})(window);
