// NotePane site: the language menu, the newest release from GitHub, the visitor's system, copy
// buttons, and sections that fade in. Every page reads without this file.
(() => {
  // Every language the site is written in. A new language is one entry here, its words in TEXT,
  // and its pages under /notepane/<prefix>; English lives at the site root.
  const SITE_ROOT = '/notepane/';
  const LANGUAGES = [
    { code: 'en', name: 'English', prefix: '', locale: 'en-US' },
    { code: 'ko', name: '한국어', prefix: 'ko/', locale: 'ko-KR' },
  ];
  const TEXT = {
    en: {
      mac: 'Download for macOS',
      win: 'Download for Windows',
      other: 'Download',
      copied: 'Copied',
      language: 'Language',
    },
    ko: { mac: 'macOS용 다운로드', win: 'Windows용 다운로드', other: '다운로드', copied: '복사됨', language: '언어' },
  };
  const current = LANGUAGES.find((language) => language.code === document.documentElement.lang) ?? LANGUAGES[0];
  const text = TEXT[current.code] ?? TEXT.en;
  const REPO = 'Extransload/NotePane';
  const CACHE_KEY = 'notepane-latest-release';

  // The language menu: the same page in every language.
  function pageInLanguage(language) {
    const path = location.pathname;
    const rootAt = path.indexOf(SITE_ROOT);
    if (rootAt < 0) return SITE_ROOT + language.prefix;
    const page = path.slice(rootAt + SITE_ROOT.length).replace(/index\.html$/, '');
    const rest = current.prefix && page.startsWith(current.prefix) ? page.slice(current.prefix.length) : page;
    return path.slice(0, rootAt) + SITE_ROOT + language.prefix + rest + location.hash;
  }
  const ICON_GLOBE =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9M12 3C9.5 5.7 8.2 8.7 8.2 12s1.3 6.3 3.8 9"/></g></svg>';
  const ICON_CHEVRON =
    '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICON_CHECK =
    '<svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  for (const slot of document.querySelectorAll('[data-lang-menu]')) {
    const menu = document.createElement('details');
    menu.className = 'lang-menu';
    const summary = document.createElement('summary');
    summary.setAttribute('aria-label', `${text.language}: ${current.name}`);
    summary.innerHTML = `${ICON_GLOBE}<span>${current.name}</span>${ICON_CHEVRON}`;
    const list = document.createElement('div');
    list.className = 'lang-list';
    for (const language of LANGUAGES) {
      const link = document.createElement('a');
      link.href = pageInLanguage(language);
      link.lang = language.code;
      link.hreflang = language.code;
      if (language === current) link.setAttribute('aria-current', 'true');
      link.innerHTML = `<span>${language.name}</span>${language === current ? ICON_CHECK : ''}`;
      list.append(link);
    }
    menu.append(summary, list);
    slot.replaceWith(menu);
  }
  document.addEventListener('click', (event) => {
    for (const menu of document.querySelectorAll('.lang-menu[open]'))
      if (!menu.contains(event.target)) menu.open = false;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    for (const menu of document.querySelectorAll('.lang-menu[open]')) {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });

  // Which download fits this visitor.
  const platform = (navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '').toLowerCase();
  const isMobile =
    /iphone|ipad|android/.test(navigator.userAgent.toLowerCase()) ||
    (navigator.maxTouchPoints > 1 && /mac/.test(platform));
  const os = isMobile ? 'other' : /mac/.test(platform) ? 'mac' : /win/.test(platform) ? 'win' : 'other';
  document.documentElement.dataset.os = os;

  for (const button of document.querySelectorAll("[data-dl='auto']")) {
    const labelNode = button.querySelector('[data-dl-label]');
    if (labelNode) labelNode.textContent = text[os];
    if (os !== 'other') button.dataset.asset = os;
    for (const icon of button.querySelectorAll('[data-os-icon]'))
      icon.toggleAttribute('hidden', icon.dataset.osIcon !== os);
  }
  document.querySelector(`.dl[data-for='${os}']`)?.classList.add('is-yours');

  // The newest release: version, date, and the two installers.
  function formatSize(bytes) {
    return `${Math.round(bytes / 1048576)} MB`;
  }
  function formatDate(iso) {
    return new Date(iso).toLocaleDateString(current.locale, { year: 'numeric', month: 'long', day: 'numeric' });
  }
  function apply(release) {
    const version = release.tag_name.replace(/^v/, '');
    const assets = {
      mac: release.assets.find((asset) => /arm64\.dmg$/.test(asset.name)),
      win: release.assets.find((asset) => /Setup-.*\.exe$/.test(asset.name)),
    };
    for (const node of document.querySelectorAll('[data-version]')) node.textContent = version;
    for (const node of document.querySelectorAll('[data-released]'))
      node.textContent = formatDate(release.published_at);
    for (const [key, asset] of Object.entries(assets)) {
      if (!asset) continue;
      for (const link of document.querySelectorAll(`[data-asset='${key}']`)) link.href = asset.browser_download_url;
      for (const node of document.querySelectorAll(`[data-size='${key}']`)) node.textContent = formatSize(asset.size);
    }
  }
  async function loadRelease() {
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.release;
    } catch {}
    const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) throw new Error(String(response.status));
    const body = await response.json();
    const release = {
      tag_name: body.tag_name,
      published_at: body.published_at,
      assets: body.assets.map(({ name, size, browser_download_url }) => ({ name, size, browser_download_url })),
    };
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), release }));
    } catch {}
    return release;
  }
  if (document.querySelector('[data-version], [data-asset]')) {
    loadRelease()
      .then(apply)
      .catch(() => {
        /* the version written in the page stays */
      });
  }

  // Copy buttons.
  for (const button of document.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
      const command = document.getElementById(button.dataset.copy)?.textContent ?? '';
      try {
        await navigator.clipboard.writeText(command.trim());
        const before = button.textContent;
        button.textContent = text.copied;
        setTimeout(() => {
          button.textContent = before;
        }, 1600);
      } catch {}
    });
  }

  // Sections fade in once as they come into view.
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    reveals.forEach((node) => observer.observe(node));
  } else {
    reveals.forEach((node) => node.classList.add('in'));
  }
})();
