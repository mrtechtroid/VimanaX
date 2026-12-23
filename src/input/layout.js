/** Key names as printed on the player's keyboard. Bindings use physical positions (event.code), so only labels change. */
const learned = new Map();
const printable = s => typeof s === 'string' && s.length === 1 && s.trim() !== '';
export function learnKey(code, key) { if (/^Key|^Backquote|^Bracket/.test(code) && printable(key)) learned.set(code, key.toUpperCase()); }
export function keyLabel(code) {
  return learned.get(code) ?? code.replace(/^Key|^Digit/, '').replace('BracketLeft', '[').replace('BracketRight', ']').replace('Backquote', '`').replace('Backspace', 'Bksp').replace('Arrow', 'Arrow ');
}
/** Chrome and Edge report the layout up front; other browsers learn each key the first time it is pressed. */
export async function loadLayout() {
  globalThis.addEventListener?.('keydown', e => learnKey(e.code, e.key));
  try { for (const [code, key] of await globalThis.navigator?.keyboard?.getLayoutMap?.() || []) learnKey(code, key); } catch { /* blocked inside some frames */ }
}
