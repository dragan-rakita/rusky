import { KEYBOARD_GAP } from './constants';

/**
 * Keeps the page where it is when a field takes focus: an iPhone centres a tapped field above
 * the keyboard even when it was in view. The page moves only as far as the keyboard covers it.
 */
export function focusInPlace(el: HTMLElement) {
  const view = window.visualViewport;

  const reveal = () => {
    if (!view) return;
    const covered = el.getBoundingClientRect().bottom + KEYBOARD_GAP - view.offsetTop - view.height;
    if (covered > 0) window.scrollBy({ top: covered, behavior: 'smooth' });
  };
  // Focus taken here, before the tap's own, is the only one that can ask not to scroll.
  const onDown = () => {
    if (document.activeElement !== el) el.focus({ preventScroll: true });
  };
  const onFocus = () => {
    reveal();
    view?.addEventListener('resize', reveal);
  };
  const onBlur = () => view?.removeEventListener('resize', reveal);

  el.addEventListener('mousedown', onDown);
  el.addEventListener('focus', onFocus);
  el.addEventListener('blur', onBlur);
  return () => {
    el.removeEventListener('mousedown', onDown);
    el.removeEventListener('focus', onFocus);
    el.removeEventListener('blur', onBlur);
    onBlur();
  };
}
