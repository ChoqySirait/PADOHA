/** Ornamen garis geometris rancangan sendiri (tidak menamai motif adat asli). */
export function createOrnamentRule(): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.className = 'ornament-rule';
  wrap.innerHTML =
    '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">'
    + '<path d="M8 1L14 8L8 15L2 8Z" stroke="currentColor" stroke-width="1.2"/>'
    + '<path d="M8 5L10.5 8L8 11L5.5 8Z" fill="currentColor"/>'
    + '</svg>';
  return wrap;
}
