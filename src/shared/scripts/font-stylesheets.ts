// GoogleFonts.astro loads its CSS without blocking the page, so @font-face rules
// may not exist yet when a script starts. document.fonts.load() resolves
// instantly for an undeclared family, so canvas text would fall back to the
// system font. Await this before loading fonts that canvas text needs.
export function fontStylesheetsReady(timeoutMs = 3000): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, timeoutMs);
  const pending = [...document.querySelectorAll<HTMLLinkElement>('link[data-font-stylesheet]')].filter(
    (link) => !(link.rel === 'stylesheet' && link.sheet),
  );
  let left = pending.length;
  if (left === 0) resolve();
  for (const link of pending) {
    // The preload's load event flips rel to stylesheet; the stylesheet itself fires a second load once applied.
    const settle = () => {
      if (link.rel !== 'stylesheet' || !link.sheet) return;
      link.removeEventListener('load', settle);
      if (--left === 0) resolve();
    };
    link.addEventListener('load', settle);
    link.addEventListener('error', () => --left === 0 && resolve(), { once: true });
  }
  return promise;
}
