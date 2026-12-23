/** Host rules in one place. "Portal" = embedded in another site's frame (or ?portal), where the host owns fullscreen. */
const query = () => new URLSearchParams(globalThis.location?.search || '');
export function isPortal() {
  if (query().has('portal')) return true;
  return typeof window !== 'undefined' && !!window.top && window.self !== window.top;
}
export const forceTouch = () => query().has('touch');
export function toggleFullscreen(doc = document) {
  if (isPortal()) return;
  if (doc.fullscreenElement) doc.exitFullscreen?.(); else doc.documentElement.requestFullscreen?.();
}
