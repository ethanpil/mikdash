// The logo on its blue tile, as index.html draws it over the loading bar (public/brand/logo.svg).
export function logo(cls = '') {
  const s = document.querySelector('#boot .mk-logo')?.cloneNode(true) || null;
  if (s && cls) s.classList.add(cls);
  return s;
}
