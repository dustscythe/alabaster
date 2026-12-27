/* Colour names as the closet writes them, their hex values, and how light each one is. */
(function (root) {
  'use strict';
  const HEX = {
    black: '#1c1c1c', charcoal: '#3a3a38', grey: '#8b8b86', gray: '#8b8b86', slate: '#5b6672', navy: '#23304a',
    indigo: '#2b3a5e', blue: '#3c5a82', white: '#f4f3ef', 'off-white': '#eeeadf', cream: '#ece5d3', ecru: '#e6dcc3',
    oatmeal: '#d9cfba', khaki: '#b9a77f', stone: '#cfc6b2', sand: '#d2c19c', tan: '#c2a474', olive: '#6b6a45',
    sage: '#98a284', forest: '#2f4636', green: '#3e5a40', mint: '#b9d8c4', teal: '#2f6b70', burgundy: '#5d2430',
    maroon: '#5a2028', brown: '#6d4f37', rust: '#a05433', red: '#9c2b25', gold: '#b8923e', lilac: '#b3a6c4',
    lavender: '#aeb2d2', aqua: '#8fbfc2'
  };
  const EXACT = {
    'oxford blue': '#a9c2dd', 'light chambray': '#b3c6d9', 'chambray blue': '#7f9cbb', 'light blue': '#a9c4de',
    'cornflower blue': '#6f8fc4', 'bright blue': '#2f6fc4', 'light wash blue': '#9db4cd', 'mid wash blue': '#5f7fa4',
    'raw indigo': '#1f2c4d', 'dark navy': '#182136', 'dark brown': '#4a3326', 'duck brown': '#8a6a42',
    'brick red': '#8f3d30', 'volt green': '#c5e34a', 'neon green': '#86d94f', 'sea green': '#5f9a86',
    'faded black': '#4d4c49', 'washed black': '#454442', 'mid-grey': '#7d7d78', 'pale blue-lavender': '#b9c0dc',
    'light grey-blue': '#b4c0cc', 'forest green': '#2f4636', 'green camo': '#5e6645'
  };
  const UNKNOWN = '#cfcabd';

  /** The hex for a colour name: exact first, then the last word it knows ("dark olive heather" is olive). */
  function hex(name) {
    const text = String(name || '').toLowerCase().trim();
    if (EXACT[text]) return EXACT[text];
    if (HEX[text]) return HEX[text];
    const plain = text.replace(/ (heather|marl)$/, '');
    if (EXACT[plain]) return EXACT[plain];
    const known = plain.split(/[\s-]+/).filter(word => HEX[word]);
    return known.length ? HEX[known[known.length - 1]] : UNKNOWN;
  }
  /** Perceived lightness, 0 for black to 100 for white (CIE L*). */
  function lightness(name) {
    const value = hex(name);
    const [r, g, b] = [1, 3, 5].map(at => {
      const c = parseInt(value.slice(at, at + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
  }
  const isKnown = name => hex(name) !== UNKNOWN;

  const api = { hex, lightness, isKnown };
  if (typeof module !== 'undefined') module.exports = api; else root.Colors = api;
})(typeof window === 'undefined' ? globalThis : window);
