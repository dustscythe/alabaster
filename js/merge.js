/* Joins two sets of edits to the same database, so a phone that has been open since yesterday cannot undo what
   Claude filed this morning. Both sides are compared with the copy they started from. */
(function (root) {
  'use strict';
  const LISTS = ['closet', 'wishlist', 'outfits', 'lookbook'];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const byId = list => new Map((list || []).map(item => [item.id, item]));

  /** One field, three ways. Only a field both sides changed, differently, is a clash; the page's own edit wins it. */
  function field(base, mine, theirs, clash) {
    if (same(mine, theirs) || same(theirs, base)) return mine;
    if (same(mine, base)) return theirs;
    clash();
    return mine;
  }
  function item(base, mine, theirs, clashes) {
    const out = {};
    new Set([...Object.keys(mine), ...Object.keys(theirs)]).forEach(key => {
      const value = field((base || {})[key], mine[key], theirs[key], () => clashes.push({ id: mine.id, field: key, mine: mine[key], theirs: theirs[key] }));
      if (value !== undefined) out[key] = value;
    });
    return out;
  }
  /** Returns { db, clashes }. A piece one side deleted stays deleted, unless the other side edited it since. */
  function merge(base, mine, theirs) {
    const clashes = [], db = Object.assign({}, theirs);
    LISTS.forEach(name => {
      const was = byId(base[name]), ours = byId(mine[name]), remote = byId(theirs[name]), out = [];
      (theirs[name] || []).forEach(other => {
        const own = ours.get(other.id), first = was.get(other.id);
        if (own) out.push(item(first, own, other, clashes));
        else if (!first || !same(first, other)) out.push(other);
      });
      (mine[name] || []).forEach((own, at) => {
        if (remote.has(own.id)) return;
        const first = was.get(own.id);
        if (!first || !same(first, own)) out.splice(Math.min(at, out.length), 0, own);
      });
      db[name] = out;
    });
    Object.keys(mine).forEach(key => {
      if (!LISTS.includes(key) && key !== 'rev') db[key] = field(base[key], mine[key], theirs[key], () => clashes.push({ field: key }));
    });
    return { db, clashes };
  }
  const api = { merge };
  if (typeof module !== 'undefined') module.exports = api; else root.Merge = api;
})(typeof window === 'undefined' ? globalThis : window);
