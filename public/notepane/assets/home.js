// NotePane home: the scenes. Each scene has its copy in the page (.scene-copy[data-scene]) and a
// loop that a small, drawn NotePane plays on the stage. Scroll, arrow keys, number keys, a swipe or
// the rail move between scenes; the URL hash names the current one.
(() => {
  const body = document.body;
  const stage = document.querySelector('.stage');
  const copies = [...document.querySelectorAll('.scene-copy')];
  if (!stage || copies.length === 0) return;
  const scenes = copies.map((copy) => copy.dataset.scene);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  stage.innerHTML = `
    <div class="o-app" aria-hidden="true">
      <div class="o-bar"><div class="lights"><i></i><i></i><i></i></div>zsh — ~/notepane</div>
      <div class="o-term">
        <div data-term="c1"><span class="t-p">~/notepane ❯</span> <span class="t-cmd"></span></div>
        <div data-term="c2" hidden><span class="t-p">~/notepane ❯</span> <span class="t-cmd"></span></div>
        <div class="t-out" data-term="o1" hidden>› building NotePane 0.6.0 for macOS and Windows</div>
        <div class="t-ok" data-term="o2" hidden>✓ NotePane-0.6.0-arm64.dmg</div>
        <div class="t-ok" data-term="o3" hidden>✓ NotePane-Setup-0.6.0.exe</div>
        <div class="t-ok t-strong" data-term="o4" hidden>✓ published v0.6.0</div>
        <div data-term="c3" hidden><span class="t-p">~/notepane ❯</span> </div>
      </div>
    </div>
    <div class="m-win" aria-hidden="true">
      <div class="m-title"><div class="lights"><i></i><i></i><i></i></div>Launch plan<span class="glyph is-done"></span></div>
      <div class="m-side">
        <div class="wordmark">Note<b>Pane</b></div>
        <div class="tab is-on">Launch plan<em>⌘1</em></div>
        <div class="tab" style="--dot:#9ad48a"><i></i>Ideas<em>⌘2</em></div>
        <div class="tab" style="--dot:#f59cc0"><i></i>Standup<em>⌘3</em></div>
        <div class="tab" style="--dot:#f2cf5b"><i></i>Reading list<em>⌘4</em></div>
      </div>
      <div class="m-editor">
        <div class="chips-row"><span>#launch</span><span>#q4</span></div>
        <h4>Launch plan</h4>
        <div class="line is-done"><span class="box"></span><span class="txt">Record the tour</span></div>
        <div class="line" data-hero="tick"><span class="box"></span><span class="txt">Write the release notes</span></div>
        <div class="line"><span class="box"></span><span class="txt" data-hero="type"></span><span class="caret"></span></div>
      </div>
    </div>
    <div class="dev dev-a" aria-hidden="true">
      <div class="m-title"><div class="lights"><i></i><i></i><i></i></div>Launch plan<span class="glyph is-done" data-sync="a"></span></div>
      <div class="m-editor">
        <h4>Launch plan</h4>
        <div class="line is-done"><span class="box"></span><span class="txt">Record the tour</span></div>
        <div class="line"><span class="box"></span><span class="txt">Write the release notes</span></div>
        <div class="line"><span class="box"></span><span class="txt" data-sync="type"></span><span class="caret" data-sync="caret"></span></div>
      </div>
    </div>
    <div class="dev dev-b" aria-hidden="true">
      <div class="m-title"><div class="lights"><i></i><i></i><i></i></div>Launch plan<span class="glyph is-done" data-sync="b"></span></div>
      <div class="m-editor">
        <h4>Launch plan</h4>
        <div class="line is-done"><span class="box"></span><span class="txt">Record the tour</span></div>
        <div class="line"><span class="box"></span><span class="txt">Write the release notes</span></div>
        <div class="line" data-sync="arrive" hidden><span class="box"></span><span class="txt">Book the venue</span></div>
      </div>
    </div>
    <div class="dev-name" style="left:20px" aria-hidden="true">LAPTOP</div>
    <div class="dev-name" style="left:580px" aria-hidden="true">DESKTOP</div>
    <svg class="wire" viewBox="0 0 160 120" aria-hidden="true">
      <path d="M0 60 C40 60 50 30 80 30 C110 30 120 60 160 60"/>
      <circle class="vault" cx="80" cy="30" r="20"/>
      <rect class="lock" x="72.5" y="28" width="15" height="11" rx="2.5"/>
      <path class="lock" d="M75.5 28v-3a4.5 4.5 0 0 1 9 0v3"/>
    </svg>
    <span class="packet" aria-hidden="true"></span>
    <div class="st st-ideas" aria-hidden="true"><h5>Ideas</h5><div class="line"><span class="box"></span>Per-note accent colours</div><div class="line"><span class="box"></span>Folder export</div></div>
    <div class="st st-standup" aria-hidden="true">
      <svg class="pin" viewBox="0 0 24 24"><path fill="currentColor" d="M15 3l6 6-3 1-4 4 1 5-2 2-4-4-5 5-1-1 5-5-4-4 2-2 5 1 4-4z"/></svg>
      <h5>Standup</h5><div class="line is-done"><span class="box"></span><span class="txt">Ship the palette</span></div><div class="line" data-pin="tick"><span class="box"></span><span class="txt">Cut 0.6</span></div><div class="line"><span class="box"></span><span class="txt">Demo sync</span></div>
    </div>
    <div class="st st-reading" aria-hidden="true"><h5>Reading list</h5><div class="line"><span class="box"></span>Local-first software</div><div class="line"><span class="box"></span>Block editors</div></div>
    <div class="pin-badge" aria-hidden="true">Pinned</div>
    <div class="keys-pop" aria-hidden="true"><span>⌘</span><span>⇧</span><span>T</span></div>
    <svg class="cursor" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l14 8-6 1.6L9.8 19z" fill="#1d1d21" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>`;

  const $ = (selector) => stage.querySelector(selector);
  const cursor = $('.cursor');
  const packet = $('.packet');

  const wrap = stage.parentElement;
  // Fit the 1000 x 520 stage into the space under the current scene's copy.
  const scenesBox = document.querySelector('.scenes');
  function fit() {
    const copy = copies[Math.max(current, 0)];
    const copyHeight = copy.offsetHeight + 28;
    scenesBox.style.height = `${copyHeight}px`;
    const top = scenesBox.getBoundingClientRect().top + copyHeight;
    const scale = Math.min(wrap.getBoundingClientRect().width / 1000, (innerHeight - top - 28) / 520, 1.1);
    stage.style.setProperty('--s', String(Math.max(scale, 0.3)));
  }
  addEventListener('resize', fit);

  // A scene's loop: steps of [delay ms, action]; leaving the scene cancels what is pending.
  let timers = [];
  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }
  function run(steps, loopAfter) {
    let at = 0;
    for (const [delay, action] of steps) {
      at += delay;
      timers.push(setTimeout(action, at));
    }
    if (loopAfter) timers.push(setTimeout(() => run(steps, loopAfter), at + loopAfter));
  }
  function typeInto(node, text, startAt, speed = 70) {
    return [...text].map((_, index) => [
      index === 0 ? startAt : speed,
      () => (node.textContent = text.slice(0, index + 1)),
    ]);
  }
  function moveCursor(x, y) {
    cursor.style.left = `${x}px`;
    cursor.style.top = `${y}px`;
  }
  function click() {
    cursor.classList.add('is-down');
    setTimeout(() => cursor.classList.remove('is-down'), 140);
  }

  // The terminal in the pin scene: its lines, and one caret that sits on the line being typed.
  const termCaret = document.createElement('span');
  termCaret.className = 'caret t-caret';
  const term = (key) => $(`[data-term=${key}]`);
  function termLine(key) {
    const line = term(key);
    line.hidden = false;
    line.append(termCaret);
  }
  function resetTerm() {
    for (const key of ['c2', 'o1', 'o2', 'o3', 'o4', 'c3']) term(key).hidden = true;
    for (const command of stage.querySelectorAll('.t-cmd')) command.textContent = '';
    termCaret.remove();
  }

  function reset() {
    stage.classList.remove('is-spread', 'show-keys', 'app-focused');
    resetTerm();
    $('[data-hero=type]').textContent = '';
    $('[data-hero=tick]').classList.remove('is-done');
    $('[data-pin=tick]').classList.remove('is-done');
    $('[data-sync=type]').textContent = '';
    $('[data-sync=caret]').hidden = false;
    const arrive = $('[data-sync=arrive]');
    arrive.hidden = true;
    arrive.classList.remove('is-arriving');
    $('[data-sync=a]').className = 'glyph is-done';
    $('[data-sync=b]').className = 'glyph is-done';
    packet.className = 'packet';
    moveCursor(520, 560);
  }

  const loops = {
    hero() {
      const typed = $('[data-hero=type]');
      const tick = $('[data-hero=tick]');
      run(
        [
          [0, () => ((typed.textContent = ''), tick.classList.remove('is-done'))],
          ...typeInto(typed, 'Ship the website', 700),
          [700, () => tick.classList.add('is-done')],
        ],
        3200,
      );
    },
    spread() {
      run(
        [
          [0, () => stage.classList.remove('is-spread', 'show-keys')],
          [900, () => stage.classList.add('show-keys')],
          [700, () => stage.classList.add('is-spread')],
          [600, () => stage.classList.remove('show-keys')],
          [3400, () => stage.classList.add('show-keys')],
          [600, () => stage.classList.remove('is-spread')],
          [700, () => stage.classList.remove('show-keys')],
        ],
        1600,
      );
    },
    pin() {
      const tick = $('[data-pin=tick]');
      run(
        [
          [
            0,
            () => (
              resetTerm(),
              tick.classList.remove('is-done'),
              stage.classList.remove('app-focused'),
              moveCursor(520, 560)
            ),
          ],
          [400, () => moveCursor(300, 300)],
          [900, () => (click(), stage.classList.add('app-focused'), termLine('c1'))],
          ...typeInto(term('c1').querySelector('.t-cmd'), 'git tag v0.6.0', 300, 55),
          [450, () => termLine('c2')],
          ...typeInto(term('c2').querySelector('.t-cmd'), 'npm run release', 250, 55),
          [500, () => (term('o1').hidden = false)],
          [800, () => (term('o2').hidden = false)],
          [350, () => (term('o3').hidden = false)],
          [450, () => (term('o4').hidden = false)],
          [300, () => termLine('c3')],
          [500, () => moveCursor(712, 152)],
          [1000, () => (click(), tick.classList.add('is-done'))],
          [1400, () => moveCursor(560, 360)],
        ],
        2200,
      );
    },
    sync() {
      const typed = $('[data-sync=type]');
      const caret = $('[data-sync=caret]');
      const glyphA = $('[data-sync=a]');
      const glyphB = $('[data-sync=b]');
      const arrive = $('[data-sync=arrive]');
      run(
        [
          [0, () => reset()],
          ...typeInto(typed, 'Book the venue', 700),
          [700, () => ((caret.hidden = true), (glyphA.className = 'glyph is-up'), (packet.className = 'packet go-up'))],
          [900, () => ((glyphA.className = 'glyph is-done'), (packet.className = 'packet'))],
          [60, () => ((glyphB.className = 'glyph is-down'), (packet.className = 'packet go-down'))],
          [850, () => ((packet.className = 'packet'), (arrive.hidden = false), arrive.classList.add('is-arriving'))],
          [500, () => (glyphB.className = 'glyph is-done')],
        ],
        3400,
      );
    },
    get() {},
  };

  // Moving between scenes
  let current = -1;
  const rail = document.querySelector('.rail');
  const progress = document.querySelector('.deck-progress');
  function go(index, { fromHash = false } = {}) {
    index = Math.max(0, Math.min(scenes.length - 1, index));
    if (index === current) return;
    const name = scenes[index];
    copies.forEach((copy, i) => {
      copy.classList.toggle('is-current', i === index);
      copy.classList.toggle('is-before', i < index);
      copy.setAttribute('aria-hidden', String(i !== index));
      copy.inert = i !== index;
    });
    rail
      ?.querySelectorAll('button')
      .forEach((button) => button.toggleAttribute('aria-current', button.dataset.go === name));
    if (progress) progress.style.width = `${(index / (scenes.length - 1)) * 100}%`;
    body.dataset.scene = name;
    scrollTo(0, 0);
    clearTimers();
    reset();
    stage.dataset.scene = name;
    current = index;
    fit();
    if (!reduceMotion) loops[name]?.();
    else if (name === 'spread') stage.classList.add('is-spread');
    if (!fromHash) history.replaceState(null, '', index === 0 ? location.pathname : `#${name}`);
  }

  let lockedUntil = 0;
  function step(direction) {
    const now = Date.now();
    if (now < lockedUntil) return;
    lockedUntil = now + 850;
    go(current + direction);
  }
  addEventListener(
    'wheel',
    (event) => {
      if (event.target.closest?.('.lang-menu')) return;
      if (Math.abs(event.deltaY) < 12) return;
      event.preventDefault();
      step(event.deltaY > 0 ? 1 : -1);
    },
    { passive: false },
  );
  addEventListener('keydown', (event) => {
    if (event.target.closest?.('input, textarea, select, summary') || event.metaKey || event.ctrlKey || event.altKey)
      return;
    if (['ArrowDown', 'PageDown', ' ', 'j'].includes(event.key)) step(1);
    else if (['ArrowUp', 'PageUp', 'k'].includes(event.key)) step(-1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(scenes.length - 1);
    else if (/^[1-9]$/.test(event.key) && Number(event.key) < scenes.length) go(Number(event.key));
    else return;
    event.preventDefault();
  });
  let touchY = null;
  addEventListener('touchstart', (event) => (touchY = event.touches[0].clientY), { passive: true });
  addEventListener('touchend', (event) => {
    if (touchY === null) return;
    const delta = touchY - event.changedTouches[0].clientY;
    if (Math.abs(delta) > 40) step(delta > 0 ? 1 : -1);
    touchY = null;
  });
  document.querySelectorAll('[data-go]').forEach((control) =>
    control.addEventListener('click', (event) => {
      event.preventDefault();
      go(scenes.indexOf(control.dataset.go));
    }),
  );
  addEventListener('hashchange', () => go(Math.max(0, scenes.indexOf(location.hash.slice(1))), { fromHash: true }));
  // Leaving the tab pauses the loop; coming back starts the scene over.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimers();
    else {
      const index = current;
      current = -1;
      go(index, { fromHash: true });
    }
  });

  document.fonts?.ready.then(fit);
  go(Math.max(0, scenes.indexOf(location.hash.slice(1))), { fromHash: true });
})();
