// Splash backdrop: five small worlds, one per chapter, fill the screen behind
// the contents and fade into each other through soft, slowly drifting, misty
// borders (after GyuShare's hub backdrop). Each world renders into its own
// target with its camera shifted so its centrepiece lands on its chapter's art
// box; one shader blends them along a domain-warped Voronoi split seeded at
// those boxes. The region under the pointer swells and lights its chapter;
// clicking a region opens it. The chapter links stay plain HTML, and the
// paper illustrations remain the picture without JavaScript or WebGL.
// Like the rest of the splash, motion ignores the OS reduced-motion setting.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { ChapterId } from '../data/splash-chapters';
import { damp, glowTexture, loadImage, medallion } from './splash-pieces';
import { SUBJECT_WIDTH, WORLDS, rng } from './splash-worlds';
import { fontStylesheetsReady } from '../../../shared/scripts/font-stylesheets';

const COUNT = 5;
/** How much of each region's own backdrop covers the leather (the rest shows through). */
const BACKDROP = 0.86;

const composeVertex = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const composeFragment = /* glsl */ `
  uniform sampler2D uT0, uT1, uT2, uT3, uT4;
  uniform vec2 uRes;
  uniform float uTime;
  uniform vec2 uSeed[5];
  uniform float uBias[5];
  uniform vec3 uTop[5], uBot[5];
  uniform float uBackdrop;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 3.7) * 0.3 + noise(p * 4.3 + 7.1) * 0.15; }

  void main() {
    vec2 uv = vUv;
    float asp = uRes.x / uRes.y;
    // wavy, slowly drifting borders
    vec2 q = uv + (vec2(fbm(uv * 2.2 + vec2(0.0, uTime * 0.035)), fbm(uv * 2.2 + vec2(5.2, -uTime * 0.03))) - 0.5) * 0.16;
    float d[5];
    float nearest = 1e9;
    for (int i = 0; i < 5; i++) {
      // finer noise per region makes the hand-over misty rather than a clean gradient
      float mist = fbm(uv * vec2(asp, 1.0) * 5.0 + float(i) * 3.1 + uTime * 0.04) - 0.5;
      d[i] = length((q - uSeed[i]) * vec2(asp, 1.0)) - uBias[i] + mist * 0.07;
      nearest = min(nearest, d[i]);
    }
    vec4 c[5];
    c[0] = texture2D(uT0, uv);
    c[1] = texture2D(uT1, uv);
    c[2] = texture2D(uT2, uv);
    c[3] = texture2D(uT3, uv);
    c[4] = texture2D(uT4, uv);
    float total = 0.0;
    vec3 rgb = vec3(0.0);
    float alpha = 0.0;
    for (int i = 0; i < 5; i++) {
      // wide soft blend: neighbouring worlds fade into each other over about a tenth of the screen
      float w = exp(-(d[i] - nearest) * 22.0);
      vec3 back = mix(uBot[i], uTop[i], uv.y) * uBackdrop;
      rgb += (c[i].rgb + back * (1.0 - c[i].a)) * w;
      alpha += (c[i].a + uBackdrop * (1.0 - c[i].a)) * w;
      total += w;
    }
    gl_FragColor = vec4(rgb / total, alpha / total);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export async function mountSplashBackdrop(trail: HTMLElement) {
  const stops = [...trail.querySelectorAll<HTMLAnchorElement>('a.splash-stop')];
  const face = document.querySelector<HTMLElement>('.book-splash__face');
  if (stops.length !== COUNT) return;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
  } catch {
    return;
  }
  const [paper, crest] = await Promise.all([
    loadImage('/article-manuscript-paper-texture.webp'),
    loadImage('/images/splash-crest-embroidered.webp'),
    fontStylesheetsReady().then(() => document.fonts.load(`italic 500 38px "Cormorant Garamond"`)),
  ]);
  const kit = { paper, crest, glow: glowTexture() };

  // Phones and software WebGL (no GPU) get fewer pixels, no multisampling and half the frame rate.
  const gl = renderer.getContext();
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|software/i.test(
    debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : '',
  );
  const small = software || Math.min(window.innerWidth, window.innerHeight) < 640;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1 : 1.25));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.autoClear = false;
  const view = renderer.domElement;
  view.className = 'splash-backdrop';
  view.setAttribute('aria-hidden', 'true');
  trail.append(view);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const random = rng(11);
  const worlds = stops.map((stop) => WORLDS[stop.id as ChapterId](kit, environment, random));
  const targets = worlds.map(
    () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: small ? 0 : 4 }),
  );
  const arts = stops.map((stop) => stop.querySelector<HTMLElement>('.splash-stop__art')!);
  const seeds = worlds.map(() => new THREE.Vector2());
  const bias = worlds.map(() => 0);
  const hover = worlds.map(() => 0);
  const focused = worlds.map(() => false);

  // The crest above the title, drawn as a medallion over its (hidden) image.
  const crestBox = face?.querySelector<HTMLElement>('.book-splash__crest');
  const coin = medallion(kit);
  const crestScene = new THREE.Scene();
  crestScene.environment = environment;
  crestScene.environmentIntensity = 0.6;
  const crestLight = new THREE.DirectionalLight('#ffe6bf', 2);
  crestLight.position.set(-2, 3, 4);
  crestScene.add(coin.root, crestLight, new THREE.HemisphereLight('#fff4dc', '#0b1420', 0.5));
  const crestCamera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  crestCamera.position.z = 6.7;

  const quad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: composeVertex,
      fragmentShader: composeFragment,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uT0: { value: targets[0].texture },
        uT1: { value: targets[1].texture },
        uT2: { value: targets[2].texture },
        uT3: { value: targets[3].texture },
        uT4: { value: targets[4].texture },
        uRes: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uSeed: { value: seeds },
        uBias: { value: bias },
        uTop: { value: worlds.map((world) => world.bg.top) },
        uBot: { value: worlds.map((world) => world.bg.bottom) },
        uBackdrop: { value: BACKDROP },
      },
    }),
  );
  quad.frustumCulled = false;
  const composite = new THREE.Scene();
  composite.add(quad);
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let W = 1;
  let H = 1;
  const buffer = new THREE.Vector2();
  const resize = () => {
    W = window.innerWidth;
    H = window.innerHeight;
    renderer.setSize(W, H, false);
    renderer.getDrawingBufferSize(buffer);
    quad.material.uniforms.uRes.value.copy(buffer);
    for (const target of targets) {
      target.setSize(buffer.x, buffer.y);
      target.scissorTest = true;
    }
  };
  resize();
  window.addEventListener('resize', resize);

  // Where each chapter's art box sits on screen right now (ignoring its CSS hover lift).
  const centres = stops.map(() => ({ x: 0, y: 0, width: 0, height: 0 }));
  const measure = () => {
    stops.forEach((stop, index) => {
      const box = stop.getBoundingClientRect();
      const art = arts[index];
      centres[index] = {
        x: box.left + art.offsetLeft + art.offsetWidth / 2,
        y: box.top + art.offsetTop + art.offsetHeight / 2,
        width: art.offsetWidth,
        height: art.offsetHeight,
      };
    });
  };

  // Which region a screen point belongs to: the shader's split without the waviness.
  const regionAt = (x: number, y: number) => {
    const aspect = W / H;
    let best = 0;
    let bestDistance = Infinity;
    seeds.forEach((seed, index) => {
      const distance = Math.hypot((x / W - seed.x) * aspect, 1 - y / H - seed.y) - bias[index];
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  };

  // Each world only needs to be drawn where its region (plus the misty hand-over) can show:
  // sample the split on a coarse grid and scissor each world to the box of its cell.
  const GRID_X = 24;
  const GRID_Y = 16;
  const REACH = 0.3;
  const updateScissors = () => {
    const aspect = W / H;
    const boxes = worlds.map(() => ({ left: GRID_X, right: -1, bottom: GRID_Y, top: -1 }));
    const distances = new Float64Array(COUNT);
    for (let gy = 0; gy <= GRID_Y; gy += 1) {
      for (let gx = 0; gx <= GRID_X; gx += 1) {
        const u = gx / GRID_X;
        const v = gy / GRID_Y;
        let nearest = Infinity;
        seeds.forEach((seed, index) => {
          distances[index] = Math.hypot((u - seed.x) * aspect, v - seed.y) - bias[index];
          nearest = Math.min(nearest, distances[index]);
        });
        boxes.forEach((box, index) => {
          if (distances[index] - nearest > REACH) return;
          box.left = Math.min(box.left, gx);
          box.right = Math.max(box.right, gx);
          box.bottom = Math.min(box.bottom, gy);
          box.top = Math.max(box.top, gy);
        });
      }
    }
    boxes.forEach((box, index) => {
      const cellX = buffer.x / GRID_X;
      const cellY = buffer.y / GRID_Y;
      const x = Math.max(0, (box.left - 1) * cellX);
      const y = Math.max(0, (box.bottom - 1) * cellY);
      targets[index].scissor.set(
        x,
        y,
        Math.min(buffer.x, (box.right + 1) * cellX) - x,
        Math.min(buffer.y, (box.top + 1) * cellY) - y,
      );
    });
  };

  // In the narrow single-column layout the links themselves are the targets.
  const wide = matchMedia('(min-width: 861px)');
  const belowHeader = (y: number) => !face || y > face.getBoundingClientRect().bottom;
  const look = new THREE.Vector2();
  const pointer = new THREE.Vector2();
  let pointed = -1;
  window.addEventListener(
    'pointermove',
    (event) => {
      pointer.set((event.clientX / W - 0.5) * 2, (event.clientY / H - 0.5) * 2);
      pointed =
        event.pointerType === 'mouse' && wide.matches && belowHeader(event.clientY)
          ? regionAt(event.clientX, event.clientY)
          : -1;
      document.body.toggleAttribute('data-pointing', pointed >= 0);
    },
    { passive: true },
  );
  document.addEventListener('pointerleave', () => {
    pointed = -1;
    document.body.removeAttribute('data-pointing');
  });
  window.addEventListener('click', (event) => {
    if (event.button !== 0 || !wide.matches || !belowHeader(event.clientY)) return;
    if ((event.target as Element).closest('a, button')) return;
    const href = stops[regionAt(event.clientX, event.clientY)].href;
    if (event.metaKey || event.ctrlKey) window.open(href, '_blank', 'noopener');
    else window.location.assign(href);
  });
  stops.forEach((stop, index) => {
    stop.addEventListener('focus', () => (focused[index] = true));
    stop.addEventListener('blur', () => (focused[index] = false));
  });

  const tanHalf = Math.tan(THREE.MathUtils.degToRad(35) / 2);
  const subjectCentre = new THREE.Vector3(0, 0.45, 0);
  let last = performance.now();
  let skip = false;
  const frame = (now = performance.now()) => {
    if (software && (skip = !skip)) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const time = now / 1000;
    measure();
    look.x = damp(look.x, pointer.x, 2.5, dt);
    look.y = damp(look.y, pointer.y, 2.5, dt);
    const focusedIndex = focused.indexOf(true);
    const active = focusedIndex >= 0 ? focusedIndex : pointed;

    worlds.forEach((_, index) => {
      const { x, y } = centres[index];
      seeds[index].set(
        x / W + Math.sin(time * 0.13 + index * 2.1) * 0.012,
        1 - y / H + Math.cos(time * 0.11 + index * 1.7) * 0.01,
      );
      bias[index] = damp(bias[index], index === active ? 0.05 : 0, 3, dt);
      hover[index] = damp(hover[index], index === active ? 1 : 0, 5, dt);
      stops[index].toggleAttribute('data-active', index === active);
    });
    updateScissors();

    renderer.setClearColor(0x000000, 0);
    worlds.forEach((world, index) => {
      const { x, y, width, height } = centres[index];
      const scissor = targets[index].scissor;
      // Its region is off screen (scrolled away on a phone): nothing of it can show.
      if (scissor.z <= 0 || scissor.w <= 0) return;

      world.update(time, dt, hover[index], look);
      const camera = world.camera;
      const distance = camera.position.distanceTo(subjectCentre);
      const natural = (SUBJECT_WIDTH / (2 * distance * tanHalf)) * H;
      camera.aspect = W / H;
      // The centrepiece sits a little above the art box's middle, clear of the wordmark below it.
      camera.zoom = (width * 1.3) / natural;
      camera.setViewOffset(W, H, -(x - W / 2), -(y - height * 0.12 - H / 2), W, H);
      camera.updateProjectionMatrix();
      renderer.setRenderTarget(targets[index]);
      renderer.clear();
      renderer.render(world.scene, camera);
    });
    quad.material.uniforms.uTime.value = time;
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(composite, flat);

    const crestRect = crestBox?.getBoundingClientRect();
    if (crestRect && crestRect.bottom > -crestRect.height) {
      // The medallion fills the crest box; the viewport leaves room for its glow.
      const pad = crestRect.width * 0.35;
      const size = crestRect.width + pad * 2;
      coin.update(time, dt, 0);
      const left = crestRect.left - pad;
      const bottom = H - crestRect.bottom - pad;
      renderer.setViewport(left, bottom, size, size);
      renderer.setScissor(left, bottom, size, size);
      renderer.setScissorTest(true);
      renderer.render(crestScene, crestCamera);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, W, H);
    }
  };

  const sync = () => {
    const running = document.visibilityState === 'visible';
    if (running) last = performance.now();
    renderer.setAnimationLoop(running ? frame : null);
  };
  document.addEventListener('visibilitychange', sync);
  frame();
  trail.dataset.art = '3d';
  sync();
}
