// Blog home: one leather-bound book per category on a floating shelf.
// Book thickness follows the category's post count; hovering (or focusing the
// matching link) pulls a book out, clicking opens the category.
// The category links in the host are the source of truth and stay the
// keyboard and screen reader path; the canvas is decoration over them.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { fontStylesheetsReady } from '../../../shared/scripts/font-stylesheets';

type Book = {
  name: string;
  count: number;
  href: string;
  group: THREE.Group;
  x: number;
  z: number;
  y: number;
  vy: number;
  delay: number;
  landed: boolean;
  pull: number;
  tilt: number;
  wobble: number;
  wobbleSpeed: number;
};

// Deep leathers only: the gold stamping has to stand out on every one of them.
const LEATHER = ['#22314a', '#5e2422', '#26402f', '#4e3220', '#3d2a45', '#2e3b4a', '#1f4044', '#26262b'];
const GOLD = '#e8c878';
const PAGE = '#e8dfc8';
const SPINE_FONT = '"Cormorant Garamond", "Noto Serif KR", serif';
const SPINE_FRONT = 0.4;
const GRAVITY = 12;

function rng(seed: number) {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
}

function canvas(width: number, height: number) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return [element, element.getContext('2d')!] as const;
}

const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);

/**
 * Spine color map, a matching roughness (G) / metalness (B) map so the gold stamping shines,
 * and an emissive map that keeps the stamping readable whatever the light falls on.
 */
function spineMaterial(name: string, count: number, color: string, thickness: number, height: number, seed: number) {
  const H = 1024;
  const W = Math.max(96, Math.round((H * thickness) / height));
  const [albedoCanvas, albedo] = canvas(W, H);
  const [surfaceCanvas, surface] = canvas(W, H);
  const [glowCanvas, glow] = canvas(W, H);
  const random = rng(seed);

  albedo.fillStyle = color;
  albedo.fillRect(0, 0, W, H);
  for (let i = 0; i < (W * H) / 60; i += 1) {
    albedo.fillStyle = random() < 0.5 ? 'rgb(0 0 0 / 9%)' : 'rgb(255 255 255 / 4%)';
    albedo.fillRect(random() * W, random() * H, 1 + random() * 3, 1 + random() * 3);
  }
  const rounding = albedo.createLinearGradient(0, 0, W, 0);
  rounding.addColorStop(0, 'rgb(0 0 0 / 38%)');
  rounding.addColorStop(0.3, 'rgb(255 255 255 / 7%)');
  rounding.addColorStop(0.7, 'rgb(0 0 0 / 0%)');
  rounding.addColorStop(1, 'rgb(0 0 0 / 42%)');
  albedo.fillStyle = rounding;
  albedo.fillRect(0, 0, W, H);

  surface.fillStyle = 'rgb(0 190 0)';
  surface.fillRect(0, 0, W, H);
  glow.fillStyle = '#000000';
  glow.fillRect(0, 0, W, H);

  // The leather gets a dark pressed-in edge under each stamp, the other maps just the shape.
  const stamp = (draw: (context: CanvasRenderingContext2D) => void) => {
    for (const [context, fill] of [
      [albedo, GOLD],
      [surface, 'rgb(0 90 190)'],
      [glow, GOLD],
    ] as const) {
      context.save();
      context.fillStyle = fill;
      if (context === albedo) {
        context.shadowColor = 'rgb(0 0 0 / 70%)';
        context.shadowBlur = 4;
        context.shadowOffsetY = 2;
      }
      draw(context);
      context.restore();
    }
  };

  stamp((context) => {
    for (const y of [0.06, 0.09, 0.91, 0.94]) context.fillRect(W * 0.12, H * y, W * 0.76, H * 0.008);
  });
  stamp((context) => {
    context.translate(W / 2, H * 0.47);
    context.rotate(Math.PI / 2);
    let size = W * 0.62;
    context.font = `700 ${size}px ${SPINE_FONT}`;
    const room = H * 0.64;
    const width = context.measureText(name).width;
    if (width > room) {
      size *= room / width;
      context.font = `700 ${size}px ${SPINE_FONT}`;
    }
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(name, 0, 0);
  });
  stamp((context) => {
    context.font = `700 ${W * 0.38}px ${SPINE_FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(count), W / 2, H * 0.84);
  });

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const surfaceMap = new THREE.CanvasTexture(surfaceCanvas);
  const emissiveMap = new THREE.CanvasTexture(glowCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map,
    roughnessMap: surfaceMap,
    metalnessMap: surfaceMap,
    roughness: 1,
    metalness: 1,
    emissive: '#ffffff',
    emissiveMap,
    emissiveIntensity: 0.45,
  });
}

function woodTexture() {
  const [element, context] = canvas(512, 64);
  const random = rng(7);
  context.fillStyle = '#5a3d25';
  context.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 90; i += 1) {
    context.strokeStyle = random() < 0.5 ? 'rgb(30 18 10 / 22%)' : 'rgb(150 105 60 / 18%)';
    context.lineWidth = 0.5 + random() * 1.5;
    const y = random() * 64;
    context.beginPath();
    context.moveTo(0, y);
    context.bezierCurveTo(170, y + (random() - 0.5) * 6, 340, y + (random() - 0.5) * 6, 512, y + (random() - 0.5) * 4);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function glowTexture() {
  const [element, context] = canvas(128, 128);
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgb(255 255 255 / 100%)');
  gradient.addColorStop(0.3, 'rgb(255 255 255 / 40%)');
  gradient.addColorStop(1, 'rgb(255 255 255 / 0%)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(element);
}

function box(width: number, height: number, depth: number, material: THREE.Material | THREE.Material[]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildBook(thickness: number, height: number, depth: number, color: string, spine: THREE.Material) {
  const group = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.05 });
  const pages = new THREE.MeshStandardMaterial({ color: PAGE, roughness: 0.92 });
  const board = 0.018;
  const pageHeight = height - 0.035;

  const left = box(board, height, depth, leather);
  left.position.set(-thickness / 2 + board / 2, height / 2, 0);
  const right = box(board, height, depth, leather);
  right.position.set(thickness / 2 - board / 2, height / 2, 0);
  const back = box(thickness, height, 0.03, [leather, leather, leather, leather, spine, leather]);
  back.position.set(0, height / 2, depth / 2 - 0.015);
  const block = box(thickness - board * 2, pageHeight, depth - 0.05, pages);
  block.position.set(0, pageHeight / 2 + 0.006, -0.01);

  group.add(left, right, back, block);
  return group;
}

export async function mountHomeShelf(host: HTMLElement) {
  const entries = [...host.querySelectorAll<HTMLAnchorElement>('[data-shelf-book]')].map((link) => ({
    link,
    name: link.dataset.name ?? '',
    count: Number(link.dataset.count ?? 0),
    href: link.href,
  }));
  const caption = host.querySelector<HTMLElement>('[data-shelf-caption]');
  if (entries.length === 0) return;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    host.dataset.state = 'fallback';
    return;
  }

  // Spines are drawn once, so wait (briefly) for the page fonts they use.
  const fontTimeout = Promise.withResolvers<void>();
  window.setTimeout(fontTimeout.resolve, 3000);
  await Promise.race([
    fontStylesheetsReady().then(() =>
      Promise.all([
        document.fonts.load(`700 64px "Cormorant Garamond"`),
        document.fonts.load(`700 64px "Noto Serif KR"`, '일상'),
      ]),
    ),
    fontTimeout.promise,
  ]);

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.setClearColor(0x000000, 0);
  const view = renderer.domElement;
  view.className = 'home-shelf__canvas';
  view.setAttribute('aria-hidden', 'true');
  host.prepend(view);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
  const root = new THREE.Group();
  scene.add(root);

  const hemisphere = new THREE.HemisphereLight('#fff1d6', '#1b1410', 0.6);
  const key = new THREE.DirectionalLight('#ffe2b0', 2.2);
  key.position.set(-1.8, 3.4, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -2.5;
  key.shadow.camera.right = 2.5;
  key.shadow.camera.top = 2.5;
  key.shadow.camera.bottom = -1;
  key.shadow.bias = -0.0005;
  key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight('#79c0ff', 1.3);
  rim.position.set(2.2, 1.6, -2.4);
  scene.add(hemisphere, key, rim);

  const random = rng(23);
  const books: Book[] = [];
  let cursor = 0;
  const gap = 0.016;
  const sized = entries.map((entry) => ({
    ...entry,
    thickness: Math.min(0.42, 0.13 + entry.count * 0.02),
    height: 0.98 + random() * 0.2,
    depth: 0.72 + random() * 0.08,
  }));
  const rowWidth = sized.reduce((sum, entry) => sum + entry.thickness, 0) + gap * (sized.length - 1);

  sized.forEach((entry, index) => {
    const color = LEATHER[index % LEATHER.length];
    const spine = spineMaterial(entry.name, entry.count, color, entry.thickness, entry.height, 101 + index);
    const group = buildBook(entry.thickness, entry.height, entry.depth, color, spine);
    group.userData.index = index;
    const x = -rowWidth / 2 + cursor + entry.thickness / 2;
    cursor += entry.thickness + gap;
    const z = SPINE_FRONT - entry.depth / 2;
    const y = calm ? 0 : 2.4 + random() * 0.4;
    group.position.set(x, y, z);
    root.add(group);
    books.push({
      name: entry.name,
      count: entry.count,
      href: entry.href,
      group,
      x,
      z,
      y,
      vy: 0,
      delay: index * 0.09,
      landed: calm,
      pull: 0,
      tilt: 0,
      wobble: 0,
      wobbleSpeed: 0,
    });
  });

  const plankWidth = rowWidth + 0.5;
  const wood = woodTexture();
  const plank = box(plankWidth, 0.08, 1, new THREE.MeshStandardMaterial({ map: wood, roughness: 0.7 }));
  plank.position.set(0, -0.04, 0);
  root.add(plank);

  const glow = glowTexture();
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(plankWidth * 1.2, 1.4),
    new THREE.MeshBasicMaterial({ map: glow, color: '#000000', transparent: true, opacity: 0.45, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, -0.32, 0.05);
  root.add(shadow);

  const MOTES = 70;
  const motePositions = new Float32Array(MOTES * 3);
  const moteSpeed = new Float32Array(MOTES);
  for (let i = 0; i < MOTES; i += 1) {
    motePositions.set([(random() - 0.5) * plankWidth, random() * 1.8, -0.3 + random() * 1.2], i * 3);
    moteSpeed[i] = 0.03 + random() * 0.06;
  }
  const moteGeometry = new THREE.BufferGeometry();
  moteGeometry.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const motes = new THREE.Points(
    moteGeometry,
    new THREE.PointsMaterial({
      map: glow,
      color: GOLD,
      size: 0.035,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  motes.frustumCulled = false;
  root.add(motes);

  const applyTheme = () => {
    const light = document.documentElement.dataset.theme === 'light';
    hemisphere.intensity = light ? 1.15 : 0.6;
    key.intensity = light ? 2.6 : 2.2;
    rim.color.set(
      getComputedStyle(document.documentElement).getPropertyValue('--color-signature-blue').trim() || '#79c0ff',
    );
    rim.intensity = light ? 0.45 : 1.3;
    (motes.material as THREE.PointsMaterial).opacity = light ? 0.25 : 0.6;
    (shadow.material as THREE.MeshBasicMaterial).opacity = light ? 0.22 : 0.45;
  };
  applyTheme();
  new MutationObserver(applyTheme).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  let distance = 6;
  const target = new THREE.Vector3(0, 0.5, 0);
  const fit = () => {
    const width = host.clientWidth;
    const height = view.clientHeight || host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    distance = Math.max(2.1 / 2 / half, (plankWidth + 0.4) / 2 / (half * camera.aspect));
    camera.updateProjectionMatrix();
  };
  fit();
  new ResizeObserver(fit).observe(host);

  // Pointer: smoothed parallax plus hover picking.
  const pointer = new THREE.Vector2();
  const look = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  let active = -1;
  let opening = -1;

  const setActive = (index: number) => {
    if (index === active) return;
    active = index;
    view.style.cursor = index >= 0 ? 'pointer' : '';
    if (!caption) return;
    if (index >= 0) caption.textContent = `${books[index].name} · ${books[index].count}`;
    caption.classList.toggle('is-visible', index >= 0);
  };

  const pick = (clientX: number, clientY: number) => {
    const rect = view.getBoundingClientRect();
    raycaster.setFromCamera(
      new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1),
      camera,
    );
    const hit = raycaster.intersectObjects(
      books.map((book) => book.group),
      true,
    )[0];
    return hit ? (hit.object.parent?.userData.index as number) : -1;
  };

  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    const rect = view.getBoundingClientRect();
    pointer.set(
      THREE.MathUtils.clamp((event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2), -1, 1),
      THREE.MathUtils.clamp((event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2), -1, 1),
    );
  });
  view.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') setActive(pick(event.clientX, event.clientY));
  });
  view.addEventListener('pointerleave', () => setActive(-1));
  view.addEventListener('click', (event) => {
    const index = pick(event.clientX, event.clientY);
    if (index < 0) return;
    if (event.metaKey || event.ctrlKey) {
      window.open(books[index].href, '_blank', 'noopener');
      return;
    }
    setActive(index);
    opening = index;
    window.setTimeout(() => window.location.assign(books[index].href), 260);
  });
  entries.forEach(({ link }, index) => {
    link.addEventListener('focus', () => setActive(index));
    link.addEventListener('blur', () => setActive(-1));
  });

  let started = 0;
  let last = 0;
  const frame = (now: number) => {
    if (!started) started = last = now;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const elapsed = (now - started) / 1000;
    const time = now / 1000;

    look.x = damp(look.x, pointer.x, 4, dt);
    look.y = damp(look.y, pointer.y, 4, dt);
    root.rotation.y = look.x * 0.22 + (calm ? 0 : Math.sin(time * 0.35) * 0.05);
    root.rotation.x = look.y * 0.04;
    root.position.y = calm ? 0 : Math.sin(time * 0.8) * 0.02;

    books.forEach((book, index) => {
      if (!book.landed && elapsed > book.delay) {
        book.vy -= GRAVITY * dt;
        book.y += book.vy * dt;
        if (book.y <= 0) {
          book.y = 0;
          if (Math.abs(book.vy) < 0.8) {
            book.landed = true;
            book.vy = 0;
          } else {
            book.vy = -book.vy * 0.26;
            book.wobbleSpeed += (index % 2 ? 1 : -1) * Math.min(1.2, Math.abs(book.vy) * 0.4);
          }
        }
      }
      const isActive = index === active;
      book.pull = damp(book.pull, index === opening ? 0.6 : isActive ? 0.24 : 0, 10, dt);
      book.tilt = damp(book.tilt, isActive ? 0.07 : 0, 10, dt);
      book.wobbleSpeed += (-book.wobble * 140 - book.wobbleSpeed * 9) * dt;
      book.wobble += book.wobbleSpeed * dt;
      book.group.position.set(book.x, book.y + book.pull * 0.12, book.z + book.pull);
      book.group.rotation.set(book.tilt, 0, book.wobble);
    });

    if (!calm) {
      for (let i = 0; i < MOTES; i += 1) {
        const y = motePositions[i * 3 + 1] + moteSpeed[i] * dt;
        motePositions[i * 3 + 1] = y > 1.8 ? 0 : y;
        motePositions[i * 3] += Math.sin(time * 0.6 + i) * 0.0015;
      }
      moteGeometry.attributes.position.needsUpdate = true;
    }

    const elevation = 0.2;
    camera.position.set(look.x * 0.25, target.y + Math.sin(elevation) * distance, Math.cos(elevation) * distance);
    camera.lookAt(target);
    renderer.render(scene, camera);
  };

  // Render only while the shelf is on screen and the tab is visible.
  let onScreen = true;
  const sync = () => {
    const running = onScreen && document.visibilityState === 'visible';
    if (running) last = performance.now();
    renderer.setAnimationLoop(running ? frame : null);
  };
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    sync();
  }).observe(host);
  document.addEventListener('visibilitychange', sync);
  host.dataset.state = '3d';
  sync();
}
