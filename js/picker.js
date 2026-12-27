/* Picks outfits from the closet for a temperature, the rain and an occasion, by the rules in the Guide tab.
   Pure functions: no page, no network, so tests/picker.test.js can check them. */
(function (root) {
  'use strict';
  const Colors = typeof module !== 'undefined' ? require('./colors.js') : root.Colors;

  const FORMALITY = { athletic: 0, utility: 1, casual: 2, 'smart casual': 3, 'formal-leaning': 4, formal: 5 };
  const OCCASIONS = {
    class: { label: 'Class', from: 2, to: 4, aim: 3, lanes: ['ivy', 'rugged'] },
    dinner: { label: 'Dinner out', from: 3, to: 5, aim: 3.6, lanes: ['ivy'] },
    interview: { label: 'Interview', from: 3, to: 5, aim: 4.8, lanes: ['ivy'], tailored: true },
    weekend: { label: 'Weekend', from: 1, to: 3, aim: 2.2, lanes: ['rugged', 'ivy'] },
    outdoors: { label: 'Outdoors', from: 1, to: 2, aim: 1, lanes: ['shared', 'rugged'] }
  };
  const WEARABLE = ['active', 'probation'];
  const LOUD = /graphic|logo|tie-dye|camo|acid|branded|colorblock/;
  const BOLD = /stripe|floral|foulard|plaid|check|chalk|flecked/;
  const FADED = /washed|faded|worn/;

  const has = (item, words) => words.test((item.name + ' ' + (item.pattern || '')).toLowerCase());
  const formality = item => FORMALITY[item.formality] ?? 2;
  const main = item => (item.colors || [])[0] || (/barbour|waxed/i.test(item.name) ? 'olive' : '');

  /** Where a piece goes on the body. Base layers and hats are never the outfit's main piece. */
  function slot(item) {
    if (has(item, /base layer|32 heat/)) return 'base';
    if (item.type === 'accessory') {
      return has(item, /\btie\b/) ? 'tie' : has(item, /belt/) ? 'belt' : has(item, /scarf/) ? 'scarf'
        : has(item, /gloves/) ? 'gloves' : has(item, /beanie|cap|hat/) ? 'hat' : 'extra';
    }
    if (item.type === 'outerwear' && has(item, /hoodie/)) return 'mid';
    return { 't-shirt': 'top', polo: 'top', shirt: 'top', knitwear: 'mid', tailoring: 'jacket', outerwear: 'coat',
      trousers: 'legs', chinos: 'legs', jeans: 'legs', shorts: 'legs', shoes: 'feet', boots: 'feet' }[item.type] || 'extra';
  }
  /** How much warmth a piece adds, on a scale where a tee is 1 and a wool overcoat 5. */
  function warmth(item) {
    switch (slot(item)) {
      case 'top': return has(item, /linen/) ? 0.6 : has(item, /waffle|flannel|henley/) ? 2 : /long sleeve|shirt|button/i.test(item.name) && item.type === 'shirt' ? 1.4 : 1;
      case 'mid': return has(item, /quarter|tech/) ? 2.2 : 3;
      case 'jacket': return 2;
      case 'coat': return has(item, /overcoat|parka|down/) ? 5 : has(item, /3-in-1/) ? 4 : has(item, /barbour|waxed/) ? 3 : 1.5;
      case 'base': return 1.2;
      case 'scarf': return 0.8;
      case 'hat': case 'gloves': return 0.4;
      default: return 0;
    }
  }
  const keepsRainOut = item => /rain|shell|barbour|waxed|3-in-1/i.test(item.name);
  /** The warmth wanted for a feels-like temperature in Celsius: a tee at 22, a coat and a knit near freezing. */
  const wanted = feels => Math.max(1, Math.min(10, 1 + (22 - feels) / 2.7));
  const seasonOf = feels => feels >= 19 ? 'summer' : feels >= 11 ? 'spring' : feels >= 5 ? 'fall' : 'winter';
  function inSeason(item, feels) {
    const list = item.seasons || [];
    if (!list.length || list.includes('all')) return true;
    const now = seasonOf(feels);
    return list.includes(now) || (now === 'spring' && list.includes('fall')) || (now === 'fall' && list.includes('spring'));
  }
  const leather = item => /black/.test(main(item)) ? 'black' : /brown|tan|burgundy/.test(main(item)) ? 'brown' : '';
  const daysSince = (day, today) => day ? Math.round((Date.parse(today) - Date.parse(day)) / 864e5) : Infinity;

  /** Score one outfit; higher is better. Each rule that mattered leaves a plain reason. */
  function score(pieces, want) {
    const { feels, rain, occasion, today } = want;
    const all = Object.values(pieces).filter(Boolean);
    const { top, mid, jacket, coat, legs, feet, belt } = pieces;
    const reasons = [], warnings = [];
    let points = 0;

    const warm = all.reduce((sum, item) => sum + warmth(item), 0), off = warm - wanted(feels);
    points -= off < 0 ? off * off * 2.2 : off * off * (coat ? 0.7 : 1.1); // a coat comes off indoors
    if (off < -2) warnings.push('Not quite warm enough for ' + Math.round(feels) + '°C');

    const core = [top, jacket || mid, legs, feet].filter(Boolean);
    const average = core.reduce((sum, item) => sum + formality(item), 0) / core.length;
    points -= Math.abs(average - occasion.aim) * 5;
    const spread = Math.max(...core.map(formality)) - Math.min(...core.map(formality));
    points -= Math.max(0, spread - 1) * 7;
    if (coat) points -= Math.abs(formality(coat) - average) * (jacket ? 4 : 1.5);

    const outside = jacket || mid || top;
    const gap = Math.abs(Colors.lightness(main(outside)) - Colors.lightness(main(legs)));
    points += Math.min(gap, 45) / 6;
    if (gap >= 28) reasons.push(contrast(outside, legs));
    else if (gap < 9) { points -= 6; if (main(outside) !== main(legs) || jacket) warnings.push('Top and trousers are close in tone'); }
    if (outside !== top) points += Math.min(Math.abs(Colors.lightness(main(outside)) - Colors.lightness(main(top))), 45) / 9;
    if (coat && gap < 9 && Math.abs(Colors.lightness(main(coat)) - Colors.lightness(main(legs))) < 9) points -= 4;

    const bold = all.filter(item => has(item, BOLD) && slot(item) !== 'tie').length;
    if (bold > 1) { points -= (bold - 1) * 6; warnings.push('Two patterns at once'); }
    else if (bold === 1) { points += 1; reasons.push('One pattern, the rest plain'); }
    const faded = all.filter(item => FADED.test((item.colors || []).join(' ') + ' ' + (item.pattern || ''))).length;
    if (faded > 1) { points -= (faded - 1) * 5; warnings.push('More than one faded piece'); }

    if (feet && belt) {
      if (leather(feet) && leather(feet) === leather(belt)) { points += 3; reasons.push('Belt matches the shoes, both ' + leather(feet)); }
      else if (leather(feet) && leather(belt)) { points -= 8; warnings.push('Black and brown leather together'); }
    }
    if (rain) {
      if (coat && keepsRainOut(coat)) { points += 8; reasons.push(short(coat) + ' keeps the rain out'); }
      else { points -= 9; warnings.push('Nothing here keeps the rain out'); }
    }
    if (occasion.tailored) {
      if (jacket) points += 10; else { points -= 14; warnings.push('An interview wants a jacket'); }
      if (pieces.tie) points += 4;
    }
    all.forEach(item => {
      if (!inSeason(item, feels)) points -= 4;
      if (item.status === 'probation') points -= 1.2;
      if (!(item.colors || []).length) points -= 4;   // it cannot be matched to anything until its colour is recorded
      const days = daysSince(item.lastWorn, today);
      if (['top', 'mid', 'jacket'].includes(slot(item)) && days < 7) points -= (7 - days) * 1.1;
    });
    if (all.every(item => daysSince(item.lastWorn, today) > 14) && all.some(item => item.wears)) reasons.push('None of it worn in the last two weeks');
    return { points, reasons, warnings, warmth: warm };
  }
  const short = item => item.name.replace(/\s*\(.*?\)/g, '');
  const contrast = (a, b) => 'Light against dark: ' + main(a) + ' over ' + main(b);

  /** The pieces that could be worn at all for this occasion, in one lane, by slot. */
  function candidates(closet, want, lane) {
    const { occasion, feels } = want, slots = {};
    const banned = new Set(want.not || []);
    closet.forEach(item => {
      if (!WEARABLE.includes(item.status) || banned.has(item.id)) return;
      const place = slot(item), level = formality(item);
      // The two lanes never mix in one outfit, but a belt or a pair of gloves belongs to both.
      if (item.lane !== lane && item.lane !== 'shared' && !['belt', 'scarf', 'gloves'].includes(place)) return;
      if (['gym', 'retired'].includes(item.lane)) return;
      const body = ['top', 'mid', 'jacket', 'legs'].includes(place);
      if (body && (level < occasion.from || level > occasion.to)) return;
      if (place === 'coat' && Math.abs(level - occasion.aim) > 2.6) return;
      if (has(item, LOUD) && occasion.aim > 1.5) return;
      if (item.type === 'shorts' && feels < 17) return;
      if (place === 'legs' && has(item, /linen/) && feels < 14) return;
      (slots[place] = slots[place] || []).push(item);
    });
    return slots;
  }
  const maybe = list => [null].concat(list || []);
  const best = (list, rate) => (list || []).slice().sort((a, b) => rate(b) - rate(a))[0] || null;

  /** What finishes an outfit once its main pieces are set: belt, tie, scarf, gloves and hat. */
  function finish(pieces, slots, want) {
    const { feels, occasion } = want, done = Object.assign({}, pieces);
    const looped = pieces.legs && !has(pieces.legs, /jogger|sweat|hiking|track/);
    if (looped) done.belt = best(slots.belt, belt => (pieces.feet && leather(belt) === leather(pieces.feet) ? 10 : 0)
      - Math.abs(formality(belt) - occasion.aim));
    if (occasion.tailored && pieces.jacket && pieces.top && formality(pieces.top) >= 3)
      done.tie = best(slots.tie, tie => (has(pieces.top, BOLD) && has(tie, /repp|stripe/) ? -5 : 0) + (has(tie, /repp/) ? 1 : 0));
    if (feels < 7 && pieces.coat) done.scarf = best(slots.scarf, scarf => -Math.abs(formality(scarf) - formality(pieces.coat)));
    if (feels < 4) {
      done.gloves = best(slots.gloves, () => 0);
      if (occasion.aim <= 3) done.hat = best(slots.hat, hat => (has(hat, LOUD) ? -5 : 0));
    }
    return done;
  }

  /** The best outfits, each different from the last in what you see first. pins: pieces that must be in it. */
  function pick(closet, wish, count) {
    const occasion = OCCASIONS[wish.occasion] || OCCASIONS.class;
    const want = Object.assign({ feels: 15, rain: false, today: new Date().toISOString().slice(0, 10) }, wish, { occasion });
    const pins = want.pins || [];
    const found = [];
    occasion.lanes.forEach((lane, order) => {
      const slots = candidates(closet, want, lane);
      pins.forEach(id => {
        const item = closet.find(piece => piece.id === id);
        if (item) slots[slot(item)] = [item];
      });
      const pinned = new Set(pins.map(id => { const item = closet.find(piece => piece.id === id); return item && slot(item); }));
      const choose = place => pinned.has(place) ? slots[place] : maybe(slots[place]);
      const cold = want.feels < 13 || want.rain;
      (slots.top || []).forEach(top => (slots.legs || []).forEach(legs => choose('mid').forEach(mid => choose('jacket').forEach(jacket => {
        if (mid && jacket && has(mid, /hoodie|tech|zip/)) return;
        if (jacket && !/shirt|polo/.test(top.type)) return;
        (cold || pinned.has('coat') ? choose('coat') : [null]).forEach(coat => (slots.feet || [null]).forEach(feet => {
          const pieces = finish({ top, mid, jacket, coat, legs, feet }, slots, want);
          const result = score(pieces, want);
          result.points -= order * 1.5;
          found.push(Object.assign(result, { pieces, lane }));
        }));
      }))));
    });
    found.sort((a, b) => b.points - a.points);
    const chosen = [];
    for (const outfit of found) {
      const seen = [outfit.pieces.top, outfit.pieces.legs, outfit.pieces.jacket || outfit.pieces.mid].map(item => item && item.id);
      const fresh = chosen.every(other => {
        const theirs = [other.pieces.top, other.pieces.legs, other.pieces.jacket || other.pieces.mid].map(item => item && item.id);
        return seen.filter((id, at) => id !== theirs[at]).length >= 2;
      });
      if (fresh) chosen.push(outfit);
      if (chosen.length === (count || 3)) break;
    }
    chosen.forEach(outfit => {
      if (!outfit.pieces.feet) outfit.warnings.push(outfit.lane === 'rugged' ? 'No boots in the closet yet' : 'No shoes in the closet for this');
    });
    return chosen;
  }

  const api = { pick, score, slot, warmth, wanted, OCCASIONS, formality };
  if (typeof module !== 'undefined') module.exports = api; else root.Picker = api;
})(typeof window === 'undefined' ? globalThis : window);
