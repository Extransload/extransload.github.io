// The About page's forest trail: a walker on a footpath past six signposts (걸어온 길) up to a
// hilltop clearing (나라는 사람). All text lives in the page's markup (data/about-trail.ts);
// the scene reads it back, so no-WebGL browsers simply keep the plain list.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fontStylesheetsReady } from '../../../shared/scripts/font-stylesheets';

type View = 'trail' | 'now';
/** What a click lands on: a stop's signpost/object, a clearing object, or a stretch of path. */
interface Picked {
  stop?: number;
  now?: number;
  path?: number;
}
interface SignFace {
  material: THREE.MeshLambertMaterial;
  stop?: number;
  now?: number;
  motto?: boolean;
}
interface PlantItem {
  x: number;
  y: number;
  z: number;
  ry: number;
  tx?: number;
  tz?: number;
  sx: number;
  sy: number;
  sz: number;
  tint: number[];
}
type Builder = (group: THREE.Group) => void;

const need = <T extends Element>(parent: ParentNode, selector: string) => {
  const element = parent.querySelector<T>(selector);
  if (!element) throw new Error(`About trail is missing ${selector}`);
  return element;
};

export async function startAboutTrail(stage: HTMLElement) {
  const root = document.documentElement;
  const host = need<HTMLElement>(stage, '.trail__canvas');
  const sheet = need<HTMLElement>(stage, '.trail-sheet');
  const hint = need<HTMLElement>(stage, '.trail-hint');
  const dock = need<HTMLElement>(stage, '.trail-dock');
  const rail = need<HTMLOListElement>(stage, '.trail-rail');
  const prevBtn = need<HTMLButtonElement>(stage, '[data-prev]');
  const nextBtn = need<HTMLButtonElement>(stage, '[data-next-stop]');
  const tabs = [...stage.querySelectorAll<HTMLButtonElement>('[data-view-tab]')];
  const nowList = need<HTMLElement>(stage, '.now-list');
  const nowItems = [...nowList.querySelectorAll<HTMLElement>('.now-item')];
  const labelLayer = need<HTMLElement>(stage, '.now-labels');
  const viewSwitch = need<HTMLElement>(stage, '.view-switch');
  const steps = [...stage.querySelectorAll<HTMLElement>('.trail-list__item')];
  const motto = need(stage, '.trail__motto').textContent!.trim();
  const COUNT = steps.length;
  const LAST = COUNT - 1;
  const params = new URLSearchParams(location.search);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const fallback = () => {
    stage.classList.remove('is-3d');
    stage.classList.add('is-fallback');
  };

  let renderer: THREE.WebGLRenderer | null = null;
  let software = false;
  try {
    if (params.has('nowebgl')) throw new Error('WebGL turned off by ?nowebgl');
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) throw new Error('No WebGL2');
    const info = probe.getExtension('WEBGL_debug_renderer_info');
    software = /swiftshader|llvmpipe|software/i.test(
      info ? String(probe.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '',
    );
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    renderer = new THREE.WebGLRenderer({ antialias: !software, powerPreference: 'high-performance' });
  } catch {
    fallback();
  }

  if (renderer) {
    try {
      await start(renderer);
    } catch (error) {
      fallback();
      throw error;
    }
  }

  async function start(renderer: THREE.WebGLRenderer) {
    const SANS = '"IBM Plex Sans KR", "Apple SD Gothic Neo", sans-serif';
    const SERIF = '"Noto Serif KR", "AppleMyungjo", serif';
    await Promise.race([
      fontStylesheetsReady().then(() =>
        Promise.all([
          document.fonts.load(`600 64px ${SANS}`, '2012 – 2015 2018 – 2020 2023.09 나 걸어온 길 일하는 방식'),
          document.fonts.load(`700 80px ${SERIF}`, motto),
        ]),
      ),
      new Promise((resolve) => setTimeout(resolve, 3000)),
    ]);

    const { clamp, lerp } = THREE.MathUtils;
    const smooth = (a: number, b: number, x: number) => {
      const t = clamp((x - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    };
    const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
    const angleDamp = (from: number, to: number, rate: number, dt: number) => {
      const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from));
      return from + diff * (1 - Math.exp(-rate * dt));
    };
    const rng = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const random = rng(23);
    const shadows = !software;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, software ? 1 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = shadows;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    host.append(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 1400);

    // ── Shared textures and material helpers ──
    function canvasTexture(canvas: HTMLCanvasElement) {
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      return texture;
    }
    const glow = (() => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const g = canvas.getContext('2d')!;
      const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, 'rgba(255,255,255,1)');
      gradient.addColorStop(0.22, 'rgba(255,255,255,0.55)');
      gradient.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gradient;
      g.fillRect(0, 0, 64, 64);
      return canvasTexture(canvas);
    })();
    const glowSprite = (color: THREE.ColorRepresentation, size: number, opacity = 1) => {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow,
          color,
          transparent: true,
          opacity,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      sprite.scale.setScalar(size);
      return sprite;
    };
    const materials = new Map<string, THREE.MeshLambertMaterial>();
    const lambert = (color: string) => {
      let material = materials.get(color);
      if (!material) {
        material = new THREE.MeshLambertMaterial({ color, flatShading: true });
        materials.set(color, material);
      }
      return material;
    };
    type Paint = string | THREE.Material;
    function part(geometry: THREE.BufferGeometry, color: Paint, x = 0, y = 0, z = 0, parent?: THREE.Object3D) {
      const mesh = new THREE.Mesh(geometry, typeof color === 'string' ? lambert(color) : color);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      parent?.add(mesh);
      return mesh;
    }
    const box = (
      w: number,
      h: number,
      d: number,
      color: Paint,
      x?: number,
      y?: number,
      z?: number,
      parent?: THREE.Object3D,
    ) => part(new THREE.BoxGeometry(w, h, d), color, x, y, z, parent);
    const cyl = (
      top: number,
      bottom: number,
      h: number,
      segments: number,
      color: Paint,
      x?: number,
      y?: number,
      z?: number,
      parent?: THREE.Object3D,
    ) => part(new THREE.CylinderGeometry(top, bottom, h, segments), color, x, y, z, parent);
    /** One geometry from several coloured pieces, so a whole tree is one instanced draw. */
    function merged(pieces: [THREE.BufferGeometry, string][]) {
      return mergeGeometries(
        pieces.map(([geometry, color]) => {
          const flat = geometry.index ? geometry.toNonIndexed() : geometry;
          flat.deleteAttribute('uv');
          const tint = new THREE.Color(color);
          const colors = new Float32Array(flat.attributes.position.count * 3);
          for (let i = 0; i < colors.length; i += 3) colors.set([tint.r, tint.g, tint.b], i);
          flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
          return flat;
        }),
      );
    }
    const vertexColored = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

    // ── Ground: gentle hills climbing to a round clearing on the hilltop, the land falling away beyond it ──
    function baseHeight(x: number, z: number) {
      const t = clamp((24 - z) / 34, 0, 1);
      let y = 8 * t * t * (3 - 2 * t);
      y += smooth(10, 40, Math.abs(x)) * 6;
      y +=
        0.8 * Math.sin(x * 0.15 + 0.7) * Math.cos(z * 0.13 - 0.4) +
        0.4 * Math.sin(x * 0.31 - z * 0.23 + 1.3) +
        0.2 * Math.sin(x * 0.67 + z * 0.49);
      if (z < -28) y -= Math.pow(-28 - z, 1.1) * 0.42;
      return y;
    }

    const CONTROL = [
      [0, 24],
      [-2.2, 18.5],
      [2, 12.5],
      [-2, 6.5],
      [2.2, 0.5],
      [-1.8, -5.5],
      [1, -11],
      [0, -17.5],
    ];
    const rough = new THREE.CatmullRomCurve3(
      CONTROL.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      'centripetal',
    ).getSpacedPoints(240);
    for (const p of rough) p.y = baseHeight(p.x, p.z);
    // Smooth the climb so the footpath has an even grade.
    for (let pass = 0; pass < 6; pass += 1) {
      const ys = rough.map((p) => p.y);
      rough.forEach((p, i) => {
        let sum = 0;
        let count = 0;
        for (let k = -6; k <= 6; k += 1) {
          if (ys[i + k] === undefined) continue;
          sum += ys[i + k];
          count += 1;
        }
        p.y = sum / count;
      });
    }
    const curve = new THREE.CatmullRomCurve3(
      rough.filter((_, i) => i % 3 === 0),
      false,
      'centripetal',
    );
    curve.arcLengthDivisions = 1200;
    const L = curve.getLength();
    const N = 480;
    const samples = curve.getSpacedPoints(N);
    const px = Float32Array.from(samples, (p) => p.x);
    const py = Float32Array.from(samples, (p) => p.y);
    const pz = Float32Array.from(samples, (p) => p.z);
    const E = samples[N].clone(); // the clearing's centre

    // Six signposts close together; the path then runs on into the clearing.
    const STOP_U = [0.12, 0.25, 0.38, 0.51, 0.64, 0.77];
    const stopS = STOP_U.map((u) => u * L);
    const START_S = 0.6;
    const sOf = (i: number) => (i < 0 ? START_S : stopS[i]);

    const NEAR = { i: 0, d: 0 };
    function nearest(x: number, z: number) {
      let best = Infinity;
      let index = 0;
      for (let i = 0; i <= N; i += 5) {
        const dx = px[i] - x;
        const dz = pz[i] - z;
        const d = dx * dx + dz * dz;
        if (d < best) {
          best = d;
          index = i;
        }
      }
      const lo = Math.max(0, index - 5);
      const hi = Math.min(N, index + 5);
      for (let i = lo; i <= hi; i += 1) {
        const dx = px[i] - x;
        const dz = pz[i] - z;
        const d = dx * dx + dz * dz;
        if (d < best) {
          best = d;
          index = i;
        }
      }
      NEAR.i = index;
      NEAR.d = Math.sqrt(best);
      return NEAR;
    }
    const toClearing = (x: number, z: number) => Math.hypot(x - E.x, z - E.z);
    function groundHeight(x: number, z: number) {
      let y = baseHeight(x, z);
      const near = nearest(x, z);
      y = lerp(y, py[near.i] - 0.05, 1 - smooth(2.6, 6, near.d));
      return lerp(y, E.y - 0.05, 1 - smooth(9, 13, toClearing(x, z)));
    }

    const _t = new THREE.Vector3();
    function tangentAtS(s: number, out: THREE.Vector3) {
      const i = clamp(Math.round((s / L) * N), 0, N);
      const a = Math.max(0, i - 3);
      const b = Math.min(N, i + 3);
      return out.set(px[b] - px[a], 0, pz[b] - pz[a]).normalize();
    }
    function pointAtS(s: number, out: THREE.Vector3) {
      if (s <= 0) return out.set(px[0], py[0], pz[0]).addScaledVector(tangentAtS(0, _t), s);
      if (s >= L) return out.set(px[N], py[N], pz[N]).addScaledVector(tangentAtS(L, _t), s - L);
      const f = (s / L) * N;
      const i = Math.floor(f);
      const j = Math.min(N, i + 1);
      const k = f - i;
      return out.set(lerp(px[i], px[j], k), lerp(py[i], py[j], k), lerp(pz[i], pz[j], k));
    }
    const rightOf = (tangent: THREE.Vector3, out: THREE.Vector3) => out.set(-tangent.z, 0, tangent.x);
    const T_END = tangentAtS(L, new THREE.Vector3());
    const R_END = rightOf(T_END, new THREE.Vector3());
    /** A point in the clearing: `r` to the right of the arriving path, `f` beyond its end. */
    const atClearing = (r: number, f: number, out = new THREE.Vector3()) =>
      out.copy(E).addScaledVector(R_END, r).addScaledVector(T_END, f);

    const terrainGeometry = (() => {
      const plane = new THREE.PlaneGeometry(92, 102, 60, 68);
      plane.rotateX(-Math.PI / 2);
      plane.translate(0, 0, -15);
      const position = plane.attributes.position;
      for (let i = 0; i < position.count; i += 1) position.setY(i, groundHeight(position.getX(i), position.getZ(i)));
      const geometry = plane.toNonIndexed();
      geometry.computeVertexNormals();
      const pos = geometry.attributes.position;
      const normal = geometry.attributes.normal;
      const colors = new Float32Array(pos.count * 3);
      const grass = ['#6e9a4a', '#679449', '#76a050', '#628e45', '#6b974b'].map((c) => new THREE.Color(c));
      const edge = new THREE.Color('#a08e58');
      const meadow = new THREE.Color('#9cc064');
      const moss = new THREE.Color('#4d7832');
      const rocky = new THREE.Color('#7f8a66');
      const c = new THREE.Color();
      for (let v = 0; v < pos.count; v += 3) {
        const cx = (pos.getX(v) + pos.getX(v + 1) + pos.getX(v + 2)) / 3;
        const cz = (pos.getZ(v) + pos.getZ(v + 1) + pos.getZ(v + 2)) / 3;
        const ny = normal.getY(v);
        c.copy(grass[Math.floor(random() * grass.length)]);
        const d = nearest(cx, cz).d;
        if (d < 2.4) c.lerp(edge, 0.5);
        else if (d < 3.6) c.lerp(edge, 0.18);
        if (toClearing(cx, cz) < 9.5) c.lerp(meadow, 0.4);
        if (ny < 0.86) c.lerp(moss, 0.4);
        if (ny < 0.7) c.lerp(rocky, 0.5);
        for (let k = 0; k < 3; k += 1) colors.set([c.r, c.g, c.b], (v + k) * 3);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      return geometry;
    })();
    const terrain = new THREE.Mesh(terrainGeometry, vertexColored);
    terrain.receiveShadow = shadows;
    scene.add(terrain);

    // The footpath: a dirt ribbon laid over the flattened ground, softer at its edges.
    const ribbon = (() => {
      const cross = [
        [-1.2, -0.05, 0],
        [-0.75, 0, 1],
        [0.75, 0, 1],
        [1.2, -0.05, 0],
      ];
      const positions = new Float32Array((N + 1) * 4 * 3);
      const colors = new Float32Array((N + 1) * 4 * 3);
      const tangent = new THREE.Vector3();
      const right = new THREE.Vector3();
      const dirtA = new THREE.Color('#b99a68');
      const dirtB = new THREE.Color('#a4835a');
      const rim = new THREE.Color('#8f8a55');
      const c = new THREE.Color();
      for (let i = 0; i <= N; i += 1) {
        tangentAtS((i / N) * L, tangent);
        rightOf(tangent, right);
        const mottle = 0.5 + 0.5 * Math.sin(i * 0.37) * Math.cos(i * 0.11);
        cross.forEach(([offset, dy, centre], k) => {
          const o = (i * 4 + k) * 3;
          positions.set([px[i] + right.x * offset, py[i] + 0.06 + dy, pz[i] + right.z * offset], o);
          c.copy(dirtA)
            .lerp(dirtB, mottle)
            .lerp(rim, 1 - centre);
          colors.set([c.r, c.g, c.b], o);
        });
      }
      const index = [];
      for (let i = 0; i < N; i += 1) {
        for (let k = 0; k < 3; k += 1) {
          const a = i * 4 + k;
          const b = a + 4;
          index.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geometry.setIndex(index);
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshLambertMaterial({
          vertexColors: true,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      mesh.receiveShadow = shadows;
      scene.add(mesh);
      return mesh;
    })();

    // A trodden circle of earth in the middle of the clearing.
    {
      const patch = new THREE.Mesh(
        new THREE.CircleGeometry(3.2, 16),
        new THREE.MeshLambertMaterial({
          color: '#b0946a',
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -3,
        }),
      );
      patch.position.set(E.x, E.y + 0.02, E.z);
      patch.rotation.x = -Math.PI / 2;
      patch.receiveShadow = shadows;
      scene.add(patch);
    }

    // The valley below the hilltop and far ridges, painted in haze (no fog so they stay as a silhouette).
    const valley = new THREE.Mesh(
      new THREE.PlaneGeometry(1400, 1400),
      new THREE.MeshLambertMaterial({ color: '#6f8d58' }),
    );
    valley.rotation.x = -Math.PI / 2;
    valley.position.y = -17;
    scene.add(valley);
    const ridgeMaterials = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: '#9fb6a6', fog: false }));
    {
      const cone = new THREE.ConeGeometry(1, 1, 6, 1);
      for (let k = 0; k < 18; k += 1) {
        const layer = k % 3;
        const r = 34 + random() * 38;
        const h = 18 + random() * 22 + layer * 7;
        const ridge = new THREE.Mesh(cone, ridgeMaterials[layer]);
        ridge.scale.set(r, h, r * (0.7 + random() * 0.5));
        ridge.rotation.y = random() * Math.PI;
        ridge.position.set(-220 + random() * 440, -18 + h / 2, -120 - layer * 45 - random() * 25);
        scene.add(ridge);
      }
    }

    // ── Sky dome, stars, sun and moon (follow the camera so they sit at infinity) ──
    const sky = new THREE.Group();
    scene.add(sky);
    const domeGeometry = new THREE.SphereGeometry(600, 32, 16);
    domeGeometry.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(domeGeometry.attributes.position.count * 3), 3),
    );
    const dome = new THREE.Mesh(
      domeGeometry,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
    );
    dome.renderOrder = -2;
    sky.add(dome);
    function paintSky(top: string, horizon: string, bottom: string) {
      const position = domeGeometry.attributes.position;
      const color = domeGeometry.attributes.color;
      const a = new THREE.Color(top);
      const b = new THREE.Color(horizon);
      const d = new THREE.Color(bottom);
      const c = new THREE.Color();
      for (let i = 0; i < position.count; i += 1) {
        const h = position.getY(i) / 600;
        if (h >= 0) c.copy(b).lerp(a, Math.pow(h, 0.4));
        else c.copy(b).lerp(d, Math.min(1, -h * 4));
        color.setXYZ(i, c.r, c.g, c.b);
      }
      color.needsUpdate = true;
    }
    const stars = (() => {
      const count = 320;
      const positions = new Float32Array(count * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < count; i += 1) {
        v.set(random() * 2 - 1, 0.08 + random() * 0.92, random() * 2 - 1)
          .normalize()
          .multiplyScalar(560);
        positions.set([v.x, v.y, v.z], i * 3);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const points = new THREE.Points(
        geometry,
        new THREE.PointsMaterial({
          color: '#dfe8ff',
          size: 1.6,
          sizeAttenuation: false,
          fog: false,
          transparent: true,
          opacity: 0.8,
          depthWrite: false,
        }),
      );
      sky.add(points);
      return points;
    })();
    const moon = new THREE.Group();
    {
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(9, 24),
        new THREE.MeshBasicMaterial({ color: '#f4f0dc', fog: false }),
      );
      const halo = glowSprite('#9fb4e8', 90, 0.55);
      halo.material.fog = false;
      moon.add(halo, disc);
    }
    sky.add(moon);
    const sunGlow = glowSprite('#fff1c8', 170, 0.85);
    sunGlow.material.fog = false;
    sky.add(sunGlow);

    // ── Lights ──
    const hemi = new THREE.HemisphereLight('#fff4d6', '#53633a', 1.3);
    const sun = new THREE.DirectionalLight('#ffe0a8', 2.8);
    sun.castShadow = shadows;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 130 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    scene.add(hemi, sun, sun.target);
    const sunDirection = new THREE.Vector3();
    const fog = new THREE.Fog('#d4e2c6', 26, 120);
    scene.fog = fog;

    // ── Vegetation helpers ──
    const zones: { x: number; z: number; r: number }[] = [];
    const clearOf = (x: number, z: number) => zones.every((zone) => Math.hypot(x - zone.x, z - zone.z) > zone.r);

    const conifer = merged([
      [new THREE.CylinderGeometry(0.12, 0.18, 1.2, 6).translate(0, 0.6, 0), '#6b4a2f'],
      [new THREE.ConeGeometry(1.25, 2.2, 7).translate(0, 1.9, 0), '#3d7738'],
      [new THREE.ConeGeometry(1.0, 1.9, 7).translate(0, 2.9, 0), '#46833f'],
      [new THREE.ConeGeometry(0.7, 1.6, 7).translate(0, 3.8, 0), '#51904a'],
    ]);
    const broadleaf = merged([
      [new THREE.CylinderGeometry(0.13, 0.2, 1.9, 6).translate(0, 0.95, 0), '#7a5638'],
      [new THREE.IcosahedronGeometry(1.2, 0).translate(0, 2.6, 0), '#6c9f44'],
      [new THREE.IcosahedronGeometry(0.85, 0).translate(0.75, 2.2, 0.2), '#79ab4d'],
      [new THREE.IcosahedronGeometry(0.9, 0).translate(-0.62, 2.35, -0.3), '#5c903c'],
      [new THREE.IcosahedronGeometry(0.75, 0).translate(0.1, 3.35, 0.1), '#80b356'],
    ]);
    const fern = merged(
      Array.from({ length: 7 }, (_, k) => [
        new THREE.ConeGeometry(0.16, 1.0, 3)
          .scale(1, 1, 0.3)
          .translate(0, 0.5, 0)
          .rotateX(0.95 + (k % 2) * 0.2)
          .rotateY((k / 7) * Math.PI * 2),
        k % 2 ? '#4b8a3a' : '#58974a',
      ]),
    );
    const bush = merged([
      [new THREE.IcosahedronGeometry(0.55, 0).translate(0, 0.38, 0), '#5c8f3c'],
      [new THREE.IcosahedronGeometry(0.42, 0).translate(0.45, 0.28, 0.1), '#679a43'],
      [new THREE.IcosahedronGeometry(0.38, 0).translate(-0.36, 0.24, -0.15), '#548535'],
    ]);
    const stone = merged([[new THREE.DodecahedronGeometry(0.35, 0), '#9b998c']]);
    const flower = merged([
      [new THREE.CylinderGeometry(0.008, 0.008, 0.16, 3).translate(0, 0.08, 0), '#4f7f36'],
      [new THREE.OctahedronGeometry(0.06, 0).scale(1, 0.55, 1).translate(0, 0.17, 0), '#ffffff'],
    ]);

    function plant(geometry: THREE.BufferGeometry, items: PlantItem[], castShadow: boolean) {
      const mesh = new THREE.InstancedMesh(geometry, vertexColored, items.length);
      const matrix = new THREE.Matrix4();
      const quaternion = new THREE.Quaternion();
      const euler = new THREE.Euler();
      const position = new THREE.Vector3();
      const scale = new THREE.Vector3();
      const tint = new THREE.Color();
      items.forEach((item, k) => {
        euler.set(item.tx ?? 0, item.ry, item.tz ?? 0);
        quaternion.setFromEuler(euler);
        position.set(item.x, item.y, item.z);
        scale.set(item.sx, item.sy, item.sz);
        matrix.compose(position, quaternion, scale);
        mesh.setMatrixAt(k, matrix);
        mesh.setColorAt(k, tint.setRGB(item.tint[0], item.tint[1], item.tint[2]));
      });
      mesh.castShadow = castShadow && shadows;
      mesh.receiveShadow = shadows;
      mesh.computeBoundingSphere();
      scene.add(mesh);
      return mesh;
    }
    function scatter(count: number, accept: (x: number, z: number, d: number, clearing: number) => PlantItem | null) {
      const items: PlantItem[] = [];
      for (let tries = 0; items.length < count && tries < count * 40; tries += 1) {
        const x = -45 + random() * 90;
        const z = -64 + random() * 98;
        if (z > 18 && Math.abs(x) < 6) continue; // keep the view behind the trailhead open
        const item = accept(x, z, nearest(x, z).d, toClearing(x, z));
        if (item) items.push(item);
      }
      return items;
    }

    // ── Signposts and the objects at each stop ──
    function woodCanvas(width: number, height: number, seed: number, base = '#caa06a') {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const g = canvas.getContext('2d')!;
      const r = rng(seed);
      g.fillStyle = base;
      g.fillRect(0, 0, width, height);
      for (let i = 0; i < 30; i += 1) {
        g.strokeStyle = `rgba(110,70,35,${0.07 + r() * 0.12})`;
        g.lineWidth = 1 + r() * 3;
        const y = r() * height;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(
          width * 0.3,
          y + (r() - 0.5) * 20,
          width * 0.7,
          y + (r() - 0.5) * 20,
          width,
          y + (r() - 0.5) * 12,
        );
        g.stroke();
      }
      g.strokeStyle = 'rgba(90,55,28,0.55)';
      g.lineWidth = 12;
      g.strokeRect(6, 6, width - 12, height - 12);
      return { canvas, g, r };
    }
    function fitFont(
      g: CanvasRenderingContext2D,
      text: string,
      weight: number,
      size: number,
      family: string,
      maxWidth: number,
    ) {
      let s = size;
      g.font = `${weight} ${s}px ${family}`;
      while (g.measureText(text).width > maxWidth && s > 18) {
        s -= 2;
        g.font = `${weight} ${s}px ${family}`;
      }
    }
    function signTexture(label: string, number: number) {
      const { canvas, g } = woodCanvas(512, 184, 31 + number * 17);
      g.textBaseline = 'middle';
      if (number) {
        g.fillStyle = '#4a2f18';
        g.beginPath();
        g.arc(92, 92, 50, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#f6e6c8';
        g.textAlign = 'center';
        g.font = `600 58px ${SANS}`;
        g.fillText(String(number), 92, 96);
        g.textAlign = 'left';
        g.fillStyle = '#3a2412';
        fitFont(g, label, 600, 74, SANS, 512 - 170 - 34);
        g.fillText(label, 170, 96);
      } else {
        g.textAlign = 'center';
        g.fillStyle = '#3a2412';
        fitFont(g, label, 600, 70, SANS, 440);
        g.fillText(label, 256, 96);
      }
      return canvasTexture(canvas);
    }

    const signFaces: SignFace[] = [];
    const signLamps: THREE.Sprite[] = []; // glow sprites only lit at night
    const lampBodies = new THREE.MeshBasicMaterial({ color: '#ffd48a' });
    const signs: THREE.Group[] = [];
    const litFace = (texture: THREE.Texture) =>
      new THREE.MeshLambertMaterial({ map: texture, emissive: '#ffffff', emissiveMap: texture, emissiveIntensity: 0 });
    function signpost(label: string, number: number, stop: number) {
      const group = new THREE.Group();
      box(0.15, 1.7, 0.15, '#6e4a2c', 0, 0.85, 0, group);
      box(1.34, 0.5, 0.09, '#a87a4b', 0, 1.42, 0.12, group);
      part(new THREE.ConeGeometry(0.15, 0.16, 4), '#6e4a2c', 0, 1.78, 0, group).rotation.y = Math.PI / 4;
      const material = litFace(signTexture(label, number));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.46), material);
      face.position.set(0, 1.42, 0.167);
      group.add(face);
      signFaces.push({ material, stop });
      // a little lantern hanging from the board's end
      box(0.03, 0.12, 0.03, '#2a2420', 0.6, 1.11, 0.14, group);
      const lamp = part(new THREE.BoxGeometry(0.12, 0.15, 0.12), lampBodies, 0.6, 0.98, 0.14, group);
      lamp.castShadow = false;
      const lampGlow = glowSprite('#ffb35c', 1.4, 0.9);
      lampGlow.position.set(0.6, 0.98, 0.14);
      group.add(lampGlow);
      signLamps.push(lampGlow);
      return group;
    }

    function codeTexture() {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 84;
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#1d2a38';
      g.fillRect(0, 0, 128, 84);
      const r = rng(5);
      const palette = ['#7fd1ae', '#ffcf6a', '#8ab4ff', '#e7eef6'];
      for (let row = 0; row < 8; row += 1) {
        let x = 8 + (row % 3) * 8;
        while (x < 110) {
          const w = 6 + r() * 22;
          g.fillStyle = palette[Math.floor(r() * palette.length)];
          g.fillRect(x, 7 + row * 9.5, Math.min(w, 120 - x), 4);
          x += w + 4;
          if (r() < 0.3) break;
        }
      }
      return canvasTexture(canvas);
    }
    function boardTexture() {
      const { canvas, g, r } = woodCanvas(512, 340, 77, '#c39461');
      for (let i = 0; i < 260; i += 1) {
        g.fillStyle = `rgba(90,55,28,${0.08 + r() * 0.12})`;
        g.fillRect(14 + r() * 484, 14 + r() * 312, 2, 2);
      }
      g.fillStyle = '#3a2412';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `600 50px ${SANS}`;
      g.fillText('일하는 방식', 256, 66);
      // pinned paper notes (decoration)
      for (const [x, y, w, h, a] of [
        [40, 116, 140, 170, -0.06],
        [196, 120, 130, 150, 0.04],
        [342, 112, 130, 176, -0.03],
      ]) {
        g.save();
        g.translate(x + w / 2, y + h / 2);
        g.rotate(a);
        g.fillStyle = '#f6f0df';
        g.fillRect(-w / 2, -h / 2, w, h);
        g.fillStyle = 'rgba(70,80,70,0.35)';
        for (let row = 0; row < 5; row += 1)
          g.fillRect(-w / 2 + 14, -h / 2 + 34 + row * 24, (w - 28) * (row === 4 ? 0.55 : 1), 6);
        g.fillStyle = '#c4472e';
        g.beginPath();
        g.arc(0, -h / 2 + 12, 8, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      return canvasTexture(canvas);
    }
    const lampGlows: THREE.Sprite[] = [];
    function stump(group: THREE.Group) {
      cyl(0.3, 0.38, 0.36, 8, '#73502f', 0, 0.18, 0, group);
      cyl(0.29, 0.29, 0.02, 8, '#dcbc8c', 0, 0.37, 0, group);
    }
    function laptop(group: THREE.Group, scale = 1) {
      const l = new THREE.Group();
      l.scale.setScalar(scale);
      group.add(l);
      box(0.5, 0.03, 0.34, '#a3abb4', 0, 0.015, 0.02, l);
      const lid = new THREE.Group();
      lid.position.set(0, 0.03, -0.15);
      lid.rotation.x = -0.22;
      l.add(lid);
      box(0.5, 0.34, 0.02, '#7d858f', 0, 0.17, 0, lid);
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(0.44, 0.28),
        new THREE.MeshBasicMaterial({ map: codeTexture() }),
      );
      screen.position.set(0, 0.17, 0.011);
      lid.add(screen);
      return l;
    }
    function toolbox(g: THREE.Group) {
      box(0.64, 0.26, 0.32, '#c4472e', 0, 0.13, 0, g);
      box(0.66, 0.05, 0.34, '#a63a25', 0, 0.285, 0, g);
      box(0.03, 0.13, 0.03, '#3a3a3a', -0.16, 0.37, 0, g);
      box(0.03, 0.13, 0.03, '#3a3a3a', 0.16, 0.37, 0, g);
      box(0.35, 0.035, 0.045, '#3a3a3a', 0, 0.435, 0, g);
    }
    const HINTS: Builder[] = [
      // 고등학교: books on a stump and a little school bell
      (g) => {
        stump(g);
        box(0.46, 0.07, 0.32, '#b8452f', 0, 0.415, 0, g).rotation.y = 0.1;
        box(0.42, 0.07, 0.3, '#2f5f8f', 0.02, 0.485, 0, g).rotation.y = -0.2;
        box(0.38, 0.06, 0.28, '#e3c35a', -0.01, 0.55, 0, g).rotation.y = 0.25;
        box(0.05, 0.95, 0.05, '#6b4a2f', 0.5, 0.475, -0.2, g);
        box(0.05, 0.95, 0.05, '#6b4a2f', 0.5, 0.475, 0.2, g);
        box(0.05, 0.05, 0.5, '#6b4a2f', 0.5, 0.96, 0, g);
        cyl(0.035, 0.12, 0.17, 8, '#d9a93a', 0.5, 0.85, 0, g);
        part(new THREE.SphereGeometry(0.03, 6, 4), '#8a6a2a', 0.5, 0.755, 0, g);
      },
      // 대학교: a laptop on a stump
      (g) => {
        stump(g);
        laptop(g).position.y = 0.38;
        cyl(0.055, 0.05, 0.1, 8, '#efe9dc', 0.36, 0.42, 0.12, g);
      },
      // 군 복무: a helmet on a crate and a clipboard
      (g) => {
        box(0.64, 0.5, 0.5, '#a07444', 0, 0.25, 0, g);
        box(0.66, 0.06, 0.52, '#7a522e', 0, 0.08, 0, g);
        box(0.66, 0.06, 0.52, '#7a522e', 0, 0.42, 0, g);
        part(new THREE.SphereGeometry(0.22, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#5f6d3d', 0.04, 0.5, 0, g);
        cyl(0.28, 0.28, 0.025, 10, '#56633a', 0.04, 0.51, 0, g);
        const clip = new THREE.Group();
        clip.position.set(-0.05, 0.02, 0.29);
        clip.rotation.x = -0.22;
        g.add(clip);
        box(0.3, 0.42, 0.02, '#8a6a40', 0, 0.21, 0, clip);
        box(0.25, 0.32, 0.006, '#f1ecdf', 0, 0.19, 0.013, clip);
        box(0.1, 0.04, 0.02, '#5a5f66', 0, 0.4, 0.015, clip);
      },
      // SSAFY: a team table with stools, laptops and sticky notes
      (g) => {
        cyl(0.62, 0.62, 0.05, 12, '#c49a64', 0, 0.64, 0, g);
        cyl(0.05, 0.06, 0.62, 6, '#6b4a2f', 0, 0.31, 0, g);
        cyl(0.28, 0.3, 0.03, 8, '#6b4a2f', 0, 0.015, 0, g);
        for (let k = 0; k < 4; k += 1) {
          const a = (k * Math.PI) / 2 + 0.4;
          const x = Math.cos(a) * 0.92;
          const z = Math.sin(a) * 0.92;
          cyl(0.16, 0.16, 0.05, 8, '#d8b27c', x, 0.4, z, g);
          cyl(0.035, 0.035, 0.38, 5, '#6b4a2f', x, 0.19, z, g);
        }
        for (const [x, z, ry] of [
          [-0.22, 0.12, 0.5],
          [0.24, -0.1, -2.4],
        ]) {
          const l = new THREE.Group();
          l.position.set(x, 0.665, z);
          l.rotation.y = ry;
          g.add(l);
          box(0.24, 0.015, 0.16, '#a3abb4', 0, 0.008, 0, l);
          box(0.24, 0.15, 0.01, '#7d858f', 0, 0.08, -0.08, l).rotation.x = -0.25;
        }
        for (const [x, z, c] of [
          [0.05, 0.32, '#f2d14b'],
          [0.17, 0.24, '#ef8f7a'],
          [-0.12, -0.3, '#9fd38a'],
        ] as const)
          box(0.09, 0.006, 0.09, c, x, 0.668, z, g);
      },
      // 친구 결혼식 사회: a microphone on a little stage, with a white ribbon
      (g) => {
        box(1.3, 0.14, 0.9, '#a87a4b', 0, 0.07, 0, g);
        cyl(0.16, 0.18, 0.03, 10, '#2e2e30', 0, 0.155, 0, g);
        cyl(0.015, 0.015, 1.25, 6, '#3a3a3c', 0, 0.78, 0, g);
        const head = new THREE.Group();
        head.position.set(0, 1.42, 0.03);
        head.rotation.x = 0.5;
        g.add(head);
        cyl(0.028, 0.022, 0.16, 8, '#2e2e30', 0, 0, 0, head);
        part(new THREE.SphereGeometry(0.055, 8, 6), '#b8bcc2', 0, 0.1, 0, head);
        for (const side of [-1, 1]) {
          const loop = part(new THREE.ConeGeometry(0.06, 0.13, 4), '#f4f1e8', side * 0.07, 1.12, 0.02, g);
          loop.rotation.z = (side * Math.PI) / 2;
        }
      },
      // 리서치팩토리: a desk with a lamp and papers
      (g) => {
        box(1.0, 0.05, 0.52, '#d2b48a', 0, 0.72, 0, g);
        for (const [x, z] of [
          [-0.45, -0.21],
          [0.45, -0.21],
          [-0.45, 0.21],
          [0.45, 0.21],
        ])
          box(0.05, 0.7, 0.05, '#6b4a2f', x, 0.35, z, g);
        box(0.32, 0.07, 0.24, '#f3efe4', -0.22, 0.78, 0.02, g);
        cyl(0.08, 0.1, 0.03, 10, '#2f4a3c', 0.3, 0.76, -0.12, g);
        box(0.025, 0.36, 0.025, '#2f4a3c', 0.3, 0.93, -0.16, g).rotation.x = -0.3;
        box(0.025, 0.26, 0.025, '#2f4a3c', 0.3, 1.1, -0.07, g).rotation.x = 1.1;
        const shadeMaterial = new THREE.MeshLambertMaterial({
          color: '#2f5a46',
          flatShading: true,
          side: THREE.DoubleSide,
        });
        part(new THREE.ConeGeometry(0.12, 0.16, 10, 1, true), shadeMaterial, 0.3, 1.1, 0.06, g).rotation.x = 0.45;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), lampBodies);
        bulb.position.set(0.3, 1.04, 0.09);
        g.add(bulb);
        const lampGlow = glowSprite('#ffc46b', 1.3, 0.75);
        lampGlow.position.copy(bulb.position);
        g.add(lampGlow);
        lampGlows.push(lampGlow);
      },
    ];

    // 나라는 사람: the clearing's objects, in the order of the panel (작업대, 게시판, 텐트, 우체통).
    const fireLight = new THREE.PointLight('#ff9a4a', 0, 14, 1.5);
    const fireGlow = glowSprite('#ff9a4a', 2.6, 0.9);
    const flames: THREE.Mesh[] = [];
    const NOW_BUILDERS: Builder[] = [
      (g) => {
        box(1.4, 0.08, 0.66, '#b88a56', 0, 0.82, 0, g);
        for (const [x, z] of [
          [-0.62, -0.27],
          [0.62, -0.27],
          [-0.62, 0.27],
          [0.62, 0.27],
        ])
          box(0.08, 0.8, 0.08, '#6b4a2f', x, 0.4, z, g);
        box(1.28, 0.05, 0.54, '#8a6440', 0, 0.24, 0, g);
        const tools = new THREE.Group();
        tools.position.set(-0.32, 0.86, 0.02);
        tools.scale.setScalar(0.85);
        toolbox(tools);
        g.add(tools);
        const l = laptop(g, 0.9);
        l.position.set(0.36, 0.86, 0.02);
        l.rotation.y = -0.25;
        box(0.3, 0.05, 0.05, '#aab1b8', 0.1, 0.27, 0.12, g).rotation.y = 0.4;
      },
      (g) => {
        box(0.1, 2.0, 0.1, '#6e4a2c', -0.78, 1.0, 0, g);
        box(0.1, 2.0, 0.1, '#6e4a2c', 0.78, 1.0, 0, g);
        box(1.66, 1.1, 0.08, '#8a5f3a', 0, 1.45, 0.08, g);
        box(1.86, 0.08, 0.34, '#6e4a2c', 0, 2.04, 0.06, g);
        const material = litFace(boardTexture());
        const face = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 1.02), material);
        face.position.set(0, 1.45, 0.125);
        g.add(face);
        signFaces.push({ material, now: 1 });
      },
      (g) => {
        const shell = part(new THREE.SphereGeometry(1.0, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2), '#d9824a', 0, 0, 0, g);
        shell.scale.set(1.2, 1, 1);
        const door = part(new THREE.CircleGeometry(0.38, 3), '#3b2a1e', 0, 0.28, 0.96, g);
        door.rotation.z = Math.PI / 2;
        door.castShadow = false;
        const fire = new THREE.Group();
        fire.position.set(1.5, 0, 1.1);
        g.add(fire);
        for (let k = 0; k < 8; k += 1) {
          const a = (k / 8) * Math.PI * 2;
          part(new THREE.DodecahedronGeometry(0.15, 0), '#8d8a80', Math.cos(a) * 0.46, 0.08, Math.sin(a) * 0.46, fire);
        }
        for (let k = 0; k < 3; k += 1)
          cyl(0.055, 0.055, 0.75, 6, '#6b4a2f', 0, 0.12, 0, fire).rotation.set(
            Math.PI / 2 - 0.25,
            (k / 3) * Math.PI,
            0,
          );
        for (const [r, h, c, y] of [
          [0.2, 0.56, '#ff9a3c', 0.4],
          [0.12, 0.4, '#ffd36a', 0.36],
        ] as const) {
          const flame = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), new THREE.MeshBasicMaterial({ color: c }));
          flame.position.y = y;
          fire.add(flame);
          flames.push(flame);
        }
        fireGlow.position.y = 0.5;
        fireLight.position.y = 0.8;
        fire.add(fireGlow, fireLight);
      },
      (g) => {
        box(0.1, 1.0, 0.1, '#6e4a2c', 0, 0.5, 0, g);
        box(0.36, 0.26, 0.5, '#c4472e', 0, 1.1, 0, g);
        cyl(0.18, 0.18, 0.5, 12, '#c4472e', 0, 1.22, 0, g).rotation.x = Math.PI / 2;
        box(0.24, 0.02, 0.01, '#3a2412', 0, 1.16, 0.252, g);
        box(0.18, 0.12, 0.012, '#f4efe2', 0, 1.2, 0.262, g).rotation.x = -0.35;
        box(0.02, 0.22, 0.02, '#3a3a3a', 0.2, 1.2, -0.1, g);
        box(0.02, 0.09, 0.13, '#f2c94c', 0.2, 1.29, -0.04, g);
      },
    ];
    // Where each sits in the clearing: [right of the path, beyond its end].
    const NOW_LAYOUT = [
      [2.4, -1.4],
      [-2.0, 2.5],
      [-4.2, 0.2],
      [4.3, 1.0],
    ];

    const invisible = new THREE.MeshBasicMaterial({ visible: false });
    const hitboxes: THREE.Mesh[] = [];
    const stopFocus: THREE.Vector3[] = [];
    const stopMarker: number[] = [];
    const nowFocus: THREE.Vector3[] = [];
    const nowAnchor: THREE.Vector3[] = [];
    const tangent = new THREE.Vector3();
    const right = new THREE.Vector3();
    const p = new THREE.Vector3();
    const bounds = new THREE.Box3();
    const all = new THREE.Box3();
    const size = new THREE.Vector3();
    /** Invisible boxes around each object for clicks; returns the union of their bounds. */
    function addHitboxes(objects: THREE.Object3D[], data: Picked) {
      scene.updateMatrixWorld(true);
      all.makeEmpty();
      for (const object of objects) {
        bounds.setFromObject(object);
        all.union(bounds);
        bounds.getSize(size);
        const hit = new THREE.Mesh(new THREE.BoxGeometry(size.x + 0.3, size.y + 0.3, size.z + 0.3), invisible);
        bounds.getCenter(hit.position);
        hit.userData = { ...data };
        scene.add(hit);
        hitboxes.push(hit);
      }
      return all;
    }
    const place = (object: THREE.Object3D, x: number, z: number) => object.position.set(x, groundHeight(x, z), z);

    steps.forEach((step, i) => {
      pointAtS(stopS[i], p);
      tangentAtS(stopS[i], tangent);
      rightOf(tangent, right);
      const side = i % 2 === 0 ? 1 : -1;
      const when = need(step, '.trail-list__when').textContent!.trim();
      const sx = p.x + right.x * side * 1.8 + tangent.x * 0.4;
      const sz = p.z + right.z * side * 1.8 + tangent.z * 0.4;
      const sign = signpost(when, i + 1, i);
      place(sign, sx, sz);
      // The board faces back down the path, turned a little toward it.
      sign.rotation.y = Math.atan2(-tangent.x - right.x * side * 0.55, -tangent.z - right.z * side * 0.55);
      scene.add(sign);
      signs.push(sign);
      const hx = p.x + right.x * side * 3.0 - tangent.x * 0.5;
      const hz = p.z + right.z * side * 3.0 - tangent.z * 0.5;
      const object = new THREE.Group();
      HINTS[i](object);
      object.scale.setScalar(1.2);
      place(object, hx, hz);
      object.rotation.y = Math.atan2(-right.x * side, -right.z * side) + 0.4;
      scene.add(object);
      const box3 = addHitboxes([sign, object], { stop: i });
      stopFocus[i] = box3.getCenter(new THREE.Vector3());
      stopMarker[i] = box3.max.y + 0.45;
      zones.push({ x: sx, z: sz, r: 2.4 }, { x: hx, z: hz, r: 2.2 });
    });

    // Trailhead post (decoration).
    {
      pointAtS(START_S + 1.4, p);
      tangentAtS(START_S, tangent);
      rightOf(tangent, right);
      const x = p.x - right.x * 1.9;
      const z = p.z - right.z * 1.9;
      const post = signpost('걸어온 길', 0, -1);
      place(post, x, z);
      post.rotation.y = Math.atan2(-tangent.x + right.x * 0.6, -tangent.z + right.z * 0.6);
      scene.add(post);
      zones.push({ x, z, r: 2 });
    }

    // The camera for 나라는 사람 looks at the clearing from just down the path; objects face it.
    const nowCam = new THREE.Vector3();
    const nowLook = new THREE.Vector3();
    const nowCamFor = (phone: boolean) => {
      atClearing(phone ? 0.3 : 0.4, phone ? -15.5 : -13.6, nowCam);
      nowCam.y += phone ? 8.6 : 7.2;
      atClearing(0, phone ? 0.6 : 1.0, nowLook);
      nowLook.y += phone ? 0.3 : 0.5;
    };
    nowCamFor(false);
    const faceCamera = (object: THREE.Object3D) =>
      (object.rotation.y = Math.atan2(nowCam.x - object.position.x, nowCam.z - object.position.z));

    const nowObjects = NOW_BUILDERS.map((build, k) => {
      const object = new THREE.Group();
      build(object);
      const at = atClearing(NOW_LAYOUT[k][0], NOW_LAYOUT[k][1]);
      place(object, at.x, at.z);
      faceCamera(object);
      if (k === 2) object.rotation.y += 0.5;
      scene.add(object);
      const box3 = addHitboxes([object], { now: k });
      nowFocus[k] = box3.getCenter(new THREE.Vector3());
      nowAnchor[k] = new THREE.Vector3(nowFocus[k].x, box3.max.y + 0.25, nowFocus[k].z);
      zones.push({ x: at.x, z: at.z, r: k === 2 ? 3 : 1.8 });
      return object;
    });

    // The motto board at the back of the clearing, with the valley behind it.
    {
      const endSign = new THREE.Group();
      box(0.18, 2.5, 0.18, '#6e4a2c', -1.65, 1.25, 0, endSign);
      box(0.18, 2.5, 0.18, '#6e4a2c', 1.65, 1.25, 0, endSign);
      box(3.7, 1.22, 0.12, '#a87a4b', 0, 1.95, 0.15, endSign);
      box(3.9, 0.12, 0.42, '#6e4a2c', 0, 2.62, 0.08, endSign);
      const { canvas, g } = woodCanvas(1024, 336, 99);
      g.fillStyle = '#3a2412';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      fitFont(g, motto, 700, 96, SERIF, 900);
      g.fillText(motto, 512, 176);
      const material = litFace(canvasTexture(canvas));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.14), material);
      face.position.set(0, 1.95, 0.215);
      endSign.add(face);
      signFaces.push({ material, motto: true });
      const at = atClearing(2.1, 5.4);
      place(endSign, at.x, at.z);
      endSign.scale.setScalar(1.15);
      faceCamera(endSign);
      scene.add(endSign);
      zones.push({ x: at.x, z: at.z, r: 2.8 });
    }

    // ── Vegetation around the path ──
    const tint = (base: number[], spread: number) => [
      base[0] + random() * spread,
      base[1] + random() * spread,
      base[2] + random() * spread,
    ];
    plant(
      conifer,
      scatter(210, (x, z, d, clearing) => {
        if (d < 3.6 + random() * 1.4 || clearing < 11 || !clearOf(x, z)) return null;
        if (d > 18 && random() < 0.45) return null;
        if (z < -30 && random() < 0.5) return null;
        const s = 0.9 + random() * 0.8;
        return {
          x,
          y: groundHeight(x, z) - 0.1,
          z,
          ry: random() * Math.PI,
          sx: s,
          sy: s * (0.9 + random() * 0.3),
          sz: s,
          tint: tint([0.8, 0.85, 0.8], 0.28),
        };
      }),
      true,
    );
    plant(
      broadleaf,
      scatter(120, (x, z, d, clearing) => {
        if (d < 3.8 + random() * 1.4 || clearing < 10.5 || !clearOf(x, z)) return null;
        if (d > 20 && random() < 0.5) return null;
        const s = 0.85 + random() * 0.55;
        return {
          x,
          y: groundHeight(x, z) - 0.1,
          z,
          ry: random() * Math.PI,
          sx: s,
          sy: s * (0.9 + random() * 0.25),
          sz: s,
          tint: tint([0.82, 0.85, 0.75], 0.3),
        };
      }),
      true,
    );
    plant(
      bush,
      scatter(110, (x, z, d, clearing) => {
        if (d < 2.6 || d > 12 || clearing < 8.5 || !clearOf(x, z)) return null;
        const s = 0.7 + random() * 0.7;
        return {
          x,
          y: groundHeight(x, z) - 0.05,
          z,
          ry: random() * Math.PI,
          sx: s,
          sy: s * 0.9,
          sz: s,
          tint: tint([0.85, 0.85, 0.8], 0.25),
        };
      }),
      true,
    );
    plant(
      fern,
      scatter(280, (x, z, d, clearing) => {
        if (d < 1.4 || d > (random() < 0.7 ? 6 : 12) || clearing < 7 || !clearOf(x, z)) return null;
        const s = 0.5 + random() * 0.55;
        return {
          x,
          y: groundHeight(x, z) - 0.02,
          z,
          ry: random() * Math.PI,
          sx: s,
          sy: s,
          sz: s,
          tint: tint([0.85, 0.85, 0.8], 0.3),
        };
      }),
      false,
    );
    plant(
      stone,
      scatter(140, (x, z, d, clearing) => {
        const edge = d >= 1.35 && d < 2.5;
        if (!edge && (d < 2.5 || d > 16 || random() < 0.4)) return null;
        if (!clearOf(x, z) || (clearing < 7 && !edge)) return null;
        const s = edge ? 0.3 + random() * 0.45 : 0.6 + random() * 1.4;
        return {
          x,
          y: groundHeight(x, z) - 0.06 * s,
          z,
          ry: random() * Math.PI,
          tx: random(),
          sx: s * (0.8 + random() * 0.6),
          sy: s * (0.45 + random() * 0.4),
          sz: s * (0.8 + random() * 0.5),
          tint: tint([0.85, 0.85, 0.85], 0.2),
        };
      }),
      true,
    );
    const FLOWER_TINTS = [
      [1, 1, 0.95],
      [1, 0.82, 0.25],
      [1, 0.55, 0.42],
    ];
    plant(
      flower,
      scatter(260, (x, z, d, clearing) => {
        const meadow = clearing < 9 && clearing > 3.4;
        if (!meadow && (d < 1.35 || d > 5)) return null;
        if (!clearOf(x, z)) return null;
        const s = 0.9 + random() * 0.6;
        return {
          x,
          y: groundHeight(x, z),
          z,
          ry: random() * Math.PI,
          sx: s,
          sy: s,
          sz: s,
          tint: FLOWER_TINTS[Math.floor(random() * 3)],
        };
      }),
      false,
    );

    // Light shafts between the trees (afternoon only).
    const shafts: THREE.Mesh[] = [];
    {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 256;
      const g = canvas.getContext('2d')!;
      const across = g.createLinearGradient(0, 0, 64, 0);
      across.addColorStop(0, 'rgba(255,255,255,0)');
      across.addColorStop(0.5, 'rgba(255,255,255,1)');
      across.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = across;
      g.fillRect(0, 0, 64, 256);
      g.globalCompositeOperation = 'destination-in';
      const down = g.createLinearGradient(0, 0, 0, 256);
      down.addColorStop(0, 'rgba(0,0,0,0)');
      down.addColorStop(0.3, 'rgba(0,0,0,1)');
      down.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = down;
      g.fillRect(0, 0, 64, 256);
      const material = new THREE.MeshBasicMaterial({
        map: canvasTexture(canvas),
        color: '#fff0c4',
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const geometry = new THREE.PlaneGeometry(2.4, 15);
      for (let k = 0; k < 10; k += 1) {
        const s = (0.05 + random() * 0.65) * L;
        pointAtS(s, p);
        tangentAtS(s, tangent);
        rightOf(tangent, right);
        const lateral = (random() < 0.5 ? -1 : 1) * (2.5 + random() * 5);
        const shaft = new THREE.Mesh(geometry, material);
        shaft.position.set(p.x + right.x * lateral, 0, p.z + right.z * lateral);
        shaft.position.y = groundHeight(shaft.position.x, shaft.position.z) + 6.5;
        shaft.rotation.order = 'YZX';
        shaft.userData.tilt = -0.42 + (random() - 0.5) * 0.1;
        shaft.scale.x = 0.7 + random() * 0.8;
        shaft.renderOrder = 2;
        scene.add(shaft);
        shafts.push(shaft);
      }
    }

    // Fireflies at dusk; slow pollen motes in the afternoon.
    const motes = (() => {
      const count = 160;
      const base = new Float32Array(count * 3);
      const seed = new Float32Array(count * 2);
      for (let k = 0; k < count; k += 1) {
        let x;
        let z;
        if (k < 30) {
          const a = random() * Math.PI * 2;
          const r = 2 + random() * 7;
          x = E.x + Math.cos(a) * r;
          z = E.z + Math.sin(a) * r;
        } else {
          const s = random() * L;
          pointAtS(s, p);
          tangentAtS(s, tangent);
          rightOf(tangent, right);
          const lateral = (random() < 0.5 ? -1 : 1) * (1.2 + random() * 6.5);
          x = p.x + right.x * lateral;
          z = p.z + right.z * lateral;
        }
        base.set([x, groundHeight(x, z) + 0.4 + random() * 2.4, z], k * 3);
        seed.set([random() * Math.PI * 2, 0.6 + random() * 0.8], k * 2);
      }
      const positions = new Float32Array(base);
      const colors = new Float32Array(count * 3);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const material = new THREE.PointsMaterial({
        map: glow,
        size: 0.32,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const points = new THREE.Points(geometry, material);
      points.frustumCulled = false;
      scene.add(points);
      const firefly = new THREE.Color('#f6e07a');
      const pollen = new THREE.Color('#fff4cf');
      return {
        material,
        update(time: number, night: boolean) {
          const c = night ? firefly : pollen;
          for (let k = 0; k < count; k += 1) {
            const phase = seed[k * 2];
            const speed = seed[k * 2 + 1];
            const t = time * (night ? 0.5 : 0.25) * speed + phase;
            positions[k * 3] = base[k * 3] + Math.sin(t) * 0.5;
            positions[k * 3 + 1] = base[k * 3 + 1] + Math.sin(t * 1.3 + phase) * 0.35;
            positions[k * 3 + 2] = base[k * 3 + 2] + Math.cos(t * 0.8) * 0.5;
            const strength = night
              ? Math.pow(0.5 + 0.5 * Math.sin(time * 2.2 * speed + phase * 7), 3) * 1.3
              : 0.22 + 0.12 * Math.sin(time * 1.4 * speed + phase);
            colors[k * 3] = c.r * strength;
            colors[k * 3 + 1] = c.g * strength;
            colors[k * 3 + 2] = c.b * strength;
          }
          geometry.attributes.position.needsUpdate = true;
          geometry.attributes.color.needsUpdate = true;
        },
      };
    })();

    // ── The walker, "나" ──
    const walker = new THREE.Group();
    const body = new THREE.Group();
    walker.add(body);
    const legs: THREE.Group[] = [];
    const arms: THREE.Group[] = [];
    {
      for (const side of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(side * 0.085, 0.5, 0);
        box(0.11, 0.42, 0.12, '#3b4a5a', 0, -0.21, 0, hip);
        box(0.12, 0.08, 0.18, '#3a2a20', 0, -0.44, 0.03, hip);
        body.add(hip);
        legs.push(hip);
      }
      cyl(0.17, 0.2, 0.44, 7, '#d08a2e', 0, 0.72, 0, body);
      cyl(0.19, 0.19, 0.06, 7, '#3b4a5a', 0, 0.52, 0, body);
      part(new THREE.IcosahedronGeometry(0.16, 1), '#f0c8a0', 0, 1.08, 0, body);
      part(
        new THREE.SphereGeometry(0.17, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5),
        '#2b2018',
        0,
        1.1,
        -0.015,
        body,
      ).rotation.x = -0.25;
      box(0.26, 0.32, 0.14, '#8a4b2a', 0, 0.76, -0.17, body);
      box(0.28, 0.06, 0.16, '#6e3a20', 0, 0.94, -0.17, body);
      for (const side of [-1, 1]) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.215, 0.89, 0);
        box(0.08, 0.36, 0.09, '#c27e26', 0, -0.17, 0, shoulder);
        part(new THREE.IcosahedronGeometry(0.045, 0), '#f0c8a0', 0, -0.37, 0, shoulder);
        body.add(shoulder);
        arms.push(shoulder);
      }
    }
    const lantern = new THREE.Group();
    const lanternLight = new THREE.PointLight('#ffb35c', 0, 12, 1.4);
    {
      box(0.012, 0.12, 0.012, '#2a2420', 0, -0.06, 0, lantern);
      box(0.11, 0.025, 0.11, '#2a2420', 0, -0.13, 0, lantern);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.09), lampBodies);
      core.position.y = -0.2;
      lantern.add(core);
      box(0.11, 0.025, 0.11, '#2a2420', 0, -0.27, 0, lantern);
      const halo = glowSprite('#ffb35c', 1.6, 0.9);
      halo.position.y = -0.2;
      lantern.add(halo);
      lanternLight.position.y = -0.2;
      lantern.add(lanternLight);
      lantern.position.set(0, -0.38, 0.02);
      arms[1].add(lantern);
    }
    const tag = (() => {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 76;
      const g = canvas.getContext('2d')!;
      g.fillStyle = 'rgba(255,250,238,0.94)';
      g.beginPath();
      g.roundRect(8, 6, 112, 52, 26);
      g.fill();
      g.beginPath();
      g.moveTo(54, 56);
      g.lineTo(64, 70);
      g.lineTo(74, 56);
      g.fill();
      g.fillStyle = '#2c3a26';
      g.font = `600 34px ${SANS}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('나', 64, 34);
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: canvasTexture(canvas), depthTest: false, fog: false }),
      );
      sprite.scale.set(0.5, 0.3, 1);
      sprite.position.y = 1.55;
      sprite.renderOrder = 10;
      return sprite;
    })();
    walker.add(tag);
    const footShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.36, 16),
      new THREE.MeshBasicMaterial({ map: glow, color: '#000000', transparent: true, opacity: 0.35, depthWrite: false }),
    );
    footShadow.rotation.x = -Math.PI / 2;
    footShadow.position.y = 0.02;
    walker.add(footShadow);
    walker.traverse((o) => {
      if (o instanceof THREE.Mesh && o !== footShadow) o.castShadow = shadows;
    });
    walker.scale.setScalar(1.15);
    scene.add(walker);

    // A small floating marker over the next stop invites a click.
    const marker = new THREE.Group();
    {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshBasicMaterial({ color: '#ffc46b' }),
      );
      gem.scale.y = 1.5;
      marker.add(gem, glowSprite('#ffc46b', 0.9, 0.6));
      scene.add(marker);
    }

    // ── Themes ──
    interface SceneTheme {
      sky: [string, string, string];
      fog: [string, number, number];
      hemi: [string, string, number];
      sun: [string, number];
      dir: [number, number, number];
      moon?: [number, number, number];
      ridges: string[];
      valley: string;
      exposure: number;
      night: boolean;
      stage: string;
    }
    const THEMES: Record<'light' | 'midnight', SceneTheme> = {
      light: {
        sky: ['#3a8ad6', '#f1eed2', '#cddbc0'],
        fog: ['#d3e1c5', 26, 120],
        hemi: ['#fff4d6', '#53633a', 1.35],
        sun: ['#ffe0a8', 2.9],
        dir: [-0.7, 0.62, -0.35],
        ridges: ['#8fb0a4', '#a7c1bb', '#bccfcf'],
        valley: '#7b9a62',
        exposure: 1,
        night: false,
        stage: '#d4e2c6',
      },
      midnight: {
        sky: ['#060c18', '#1d2d43', '#0e1722'],
        fog: ['#132030', 16, 85],
        hemi: ['#6079b0', '#0c140e', 0.8],
        sun: ['#a8bcff', 1.15],
        dir: [0.4, 0.75, 0.5],
        moon: [0.3, 0.2, -1],
        ridges: ['#1a2738', '#1e2c3f', '#233348'],
        valley: '#14211c',
        exposure: 1.3,
        night: true,
        stage: '#132030',
      },
    };
    let theme = THEMES.midnight;
    function applyTheme() {
      theme = root.dataset.theme === 'light' ? THEMES.light : THEMES.midnight;
      paintSky(...theme.sky);
      fog.color.set(theme.fog[0]);
      fog.near = theme.fog[1];
      fog.far = theme.fog[2];
      hemi.color.set(theme.hemi[0]);
      hemi.groundColor.set(theme.hemi[1]);
      hemi.intensity = theme.hemi[2];
      sun.color.set(theme.sun[0]);
      sun.intensity = theme.sun[1];
      sunDirection.set(...theme.dir).normalize();
      ridgeMaterials.forEach((material, k) => material.color.set(theme.ridges[k]));
      valley.material.color.set(theme.valley);
      renderer.toneMappingExposure = theme.exposure;
      const night = theme.night;
      stars.visible = night;
      moon.visible = night;
      if (theme.moon)
        moon.position
          .set(...theme.moon)
          .normalize()
          .multiplyScalar(520);
      moon.lookAt(0, 0, 0);
      sunGlow.visible = !night;
      sunGlow.position.copy(sunDirection).multiplyScalar(520);
      lantern.visible = night;
      fireGlow.visible = night;
      for (const lamp of signLamps) lamp.visible = night;
      for (const lamp of lampGlows) lamp.visible = night;
      lampBodies.color.set(night ? '#ffd48a' : '#e9dcc0');
      for (const shaft of shafts) shaft.visible = !night;
      motes.material.size = night ? 0.34 : 0.12;
      stage.style.setProperty('--stage-bg', theme.stage);
    }
    applyTheme();
    // The chapter island's sun/moon switch flips data-theme on <html>.
    new MutationObserver(applyTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

    // ── State: which view, where the walker is going, which stop or clearing item is open ──
    let view: View = location.hash === '#now' ? 'now' : 'trail';
    let target = -1; // the rail stop (-1 = trailhead)
    let active: number | null = null; // the highlighted item in 나라는 사람
    let s = view === 'now' ? L : START_S;
    let v = 0;
    let arrived = true;
    let modeBlend = view === 'now' ? 1 : 0;
    let sheetBlend = 0;
    let hoverStop: number | null = null;
    let hoverNow: number | null = null;
    let focusStop: number | null = null;
    const goalS = () => (view === 'now' ? L : sOf(target));
    const bumps = new Float32Array(signs.length);

    // The rail: every stop of the path at once; clicking one walks there and opens its full text right away.
    const railItems = steps.map((step, i) => {
      const label = need(step, '.trail-list__when').textContent!.trim();
      const title = need(step, '.trail-list__where').textContent!.trim();
      const line = need(step, '.trail-list__story p').textContent!.trim();
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rail-item';
      button.title = `${label} · ${title}`;
      for (const [cls, text] of [
        ['rail-item__label', step.dataset.tag ? `${step.dataset.tag} · ${label}` : label],
        ['rail-item__title', title],
        ['rail-item__line', line],
      ]) {
        const span = document.createElement('span');
        span.className = cls;
        span.textContent = text;
        button.append(span);
      }
      button.addEventListener('click', () => go(i));
      button.addEventListener('focus', () => (focusStop = i));
      button.addEventListener('blur', () => (focusStop = null));
      button.addEventListener('pointerenter', () => (focusStop = i));
      button.addEventListener('pointerleave', () => (focusStop = document.activeElement === button ? i : null));
      item.append(button);
      rail.append(item);
      return button;
    });

    // Labels floating over the clearing's objects; clicking one highlights its card.
    const labels = nowItems.map((item, k) => {
      const label = document.createElement('button');
      label.type = 'button';
      label.className = 'now-label';
      label.textContent = item.dataset.chip ?? '';
      label.tabIndex = -1;
      label.addEventListener('click', () => select(k));
      label.addEventListener('pointerenter', () => (hoverNow = k));
      label.addEventListener('pointerleave', () => (hoverNow = null));
      labelLayer.append(label);
      return label;
    });
    nowItems.forEach((item, k) => {
      item.addEventListener('click', (event) => {
        if (!(event.target instanceof Element && event.target.closest('a'))) select(k, false);
      });
      item.addEventListener('pointerenter', () => (hoverNow = k));
      item.addEventListener('pointerleave', () => (hoverNow = null));
    });

    let hintSeen = false;
    try {
      hintSeen = localStorage.getItem('trail-hint-seen') === '1';
    } catch {}
    hint.dataset.show = String(!hintSeen && view === 'trail');
    function dismissHint() {
      if (hint.dataset.show === 'false') return;
      hint.dataset.show = 'false';
      try {
        localStorage.setItem('trail-hint-seen', '1');
      } catch {}
    }

    function updateControls() {
      prevBtn.disabled = target <= -1;
      railItems.forEach((item, i) => {
        if (target === i) item.setAttribute('aria-current', 'step');
        else item.removeAttribute('aria-current');
      });
      const current = railItems[target];
      if (current) {
        const left = current.parentElement!.offsetLeft - (rail.clientWidth - current.offsetWidth) / 2;
        rail.scrollTo({ left: Math.max(0, left), behavior: reduceMotion ? 'auto' : 'smooth' });
      }
      tabs.forEach((tab) => {
        tab.setAttribute('aria-selected', String(tab.dataset.viewTab === view));
        tab.tabIndex = tab.dataset.viewTab === view ? 0 : -1;
      });
      // At the last stop the other view is where the path goes next.
      tabs[1].dataset.nudge = String(view === 'trail' && target === LAST);
    }
    function updateProgress() {
      railItems.forEach((item, i) => (item.dataset.passed = String(view === 'now' || s >= sOf(i) - 0.05)));
    }

    // The detail sheet: a freely licensed photo, the place's facts with sources and map links, and the text verbatim.
    const sheetStep = need<HTMLElement>(sheet, '.trail-sheet__step');
    const sheetWhen = need<HTMLElement>(sheet, '.trail-sheet__when');
    const sheetTitle = need<HTMLElement>(sheet, '.trail-sheet__title');
    const sheetVisual = need<HTMLElement>(sheet, '.trail-sheet__visual');
    const sheetStory = need<HTMLElement>(sheet, '.trail-sheet__story');
    const sheetPlace = need<HTMLElement>(sheet, '.trail-sheet__place');
    const sheetInfo = need<HTMLElement>(sheet, '.trail-sheet__info');
    const sheetBody = need<HTMLElement>(sheet, '.trail-sheet__body');
    const sheetToggle = need<HTMLButtonElement>(sheet, '[data-sheet-toggle]');
    const cardNext = need<HTMLButtonElement>(sheet, '[data-card-next]');
    let sheetFor: number | null = null;
    const clone = (node: Element) => node.cloneNode(true);
    function fillSheet(i: number) {
      const step = steps[i];
      const place = step.querySelector('.place');
      sheetStep.textContent = step.dataset.tag ? `${i + 1} / ${COUNT} · ${step.dataset.tag}` : `${i + 1} / ${COUNT}`;
      const when = need<HTMLElement>(step, '.trail-list__when');
      sheetWhen.textContent = when.dataset.full ?? when.textContent!.trim();
      sheetTitle.textContent = need(step, '.trail-list__where').textContent!.trim();
      // A building photo belongs to "이곳은"; a photo of people belongs to the story it illustrates.
      const photo = place?.querySelector<HTMLElement>('.place__photo');
      const people = photo?.dataset.kind === 'people';
      sheetStory.replaceChildren(
        ...[...need(step, '.trail-list__story').children].map(clone),
        ...(photo && people ? [clone(photo)] : []),
      );
      sheetPlace.replaceChildren(
        ...(photo && !people ? [clone(photo)] : []),
        ...[...(place?.querySelectorAll('.place__about > *') ?? [])].map(clone),
      );
      sheetVisual.replaceChildren();
      sheet.dataset.visual = 'none';
      cardNext.firstChild!.textContent = i === LAST ? '나라는 사람 보기 ' : '다음 길로 ';
      sheetInfo.scrollTop = 0;
      sheetBody.scrollTop = 0;
      sheetFor = i;
    }
    function setCollapsed(collapsed: boolean) {
      sheet.dataset.collapsed = String(collapsed);
      sheetToggle.textContent = collapsed ? '펼치기' : '접기';
      sheetToggle.setAttribute('aria-expanded', String(!collapsed));
    }
    function openSheet(i: number) {
      if (sheetFor !== i) fillSheet(i);
      setCollapsed(false);
      sheet.inert = false;
      sheet.dataset.open = 'true';
      stage.dataset.sheet = 'open';
    }
    function closeSheet() {
      if (sheet.contains(document.activeElement)) nextBtn.focus({ preventScroll: true });
      sheet.dataset.open = 'false';
      sheet.inert = true;
      stage.dataset.sheet = 'closed';
    }
    sheetToggle.addEventListener('click', () => {
      setCollapsed(sheet.dataset.collapsed !== 'true');
      stage.dataset.sheet = sheet.dataset.collapsed === 'true' ? 'collapsed' : 'open';
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && sheet.dataset.open === 'true' && sheet.dataset.collapsed !== 'true') {
        setCollapsed(true);
        stage.dataset.sheet = 'collapsed';
      }
    });
    function go(i: number) {
      i = clamp(i, -1, LAST);
      dismissHint();
      target = i;
      if (i >= 0) openSheet(i);
      else closeSheet();
      if (Math.abs(goalS() - s) > 0.01) arrived = false;
      updateControls();
    }
    function select(k: number, scrollPanel = true) {
      active = k;
      nowItems.forEach((item, j) => (item.dataset.active = String(j === k)));
      labels.forEach((label, j) => (label.dataset.active = String(j === k)));
      const item = nowItems[k];
      if (scrollPanel && nowList.scrollHeight > nowList.clientHeight + 2) {
        nowList.scrollTo({ top: Math.max(0, item.offsetTop - 8), behavior: reduceMotion ? 'auto' : 'smooth' });
      }
    }
    function setView(next: View, { instant = false } = {}) {
      if (next === view) return;
      dismissHint();
      view = next;
      stage.dataset.view = view;
      nowList.inert = view !== 'now';
      if (view === 'now') {
        if (sheet.contains(document.activeElement)) tabs[1].focus({ preventScroll: true });
        sheet.dataset.open = 'false';
        sheet.inert = true;
        stage.dataset.sheet = 'closed';
      } else if (target >= 0) openSheet(target);
      arrived = false;
      if (instant) {
        s = goalS();
        modeBlend = view === 'now' ? 1 : 0;
        snapCamera();
      }
      history.replaceState(null, '', view === 'now' ? '#now' : location.pathname + location.search);
      updateControls();
      updateProgress();
    }
    const next = () => {
      if (view === 'now') return select(active === null ? 0 : (active + 1) % nowItems.length);
      if (target < LAST) go(target + 1);
      else setView('now');
    };
    const prev = () => {
      if (view === 'now')
        return select(active === null ? nowItems.length - 1 : (active + nowItems.length - 1) % nowItems.length);
      if (target > -1) go(target - 1);
    };

    prevBtn.addEventListener('click', prev);
    nextBtn.addEventListener('click', next);
    cardNext.addEventListener('click', next);
    tabs.forEach((tab) => tab.addEventListener('click', () => setView(tab.dataset.viewTab as View)));

    // Keyboard: ←/→ and A/D walk the path (or step through 나라는 사람's items).
    let keysLive = false;
    document.addEventListener('keydown', (event) => {
      if (!keysLive || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable="true"]'))
        return;
      const forward = event.key === 'ArrowRight' || event.code === 'KeyD';
      const back = event.key === 'ArrowLeft' || event.code === 'KeyA';
      if (!forward && !back) return;
      event.preventDefault();
      if (forward) next();
      else prev();
    });

    // Pointer: click a signpost, an object or the path; drag to look around; swipe on touch.
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const toNdc = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      return ndc.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1,
      );
    };
    function nearestStopTo(sClick: number) {
      let best = 0;
      for (let i = 1; i <= LAST; i += 1) if (Math.abs(sOf(i) - sClick) < Math.abs(sOf(best) - sClick)) best = i;
      return best;
    }
    function pick(point: THREE.Vector2, withGround: boolean): Picked | null {
      raycaster.setFromCamera(point, camera);
      const hit = raycaster.intersectObjects(hitboxes, false)[0];
      if (hit) return hit.object.userData as Picked;
      if (view === 'now') return null;
      const ground = raycaster.intersectObjects(withGround ? [ribbon, terrain] : [ribbon], false)[0];
      if (!ground || ground.distance > 70) return null;
      const near = nearest(ground.point.x, ground.point.z);
      if (near.d > 3.2 || near.i / N > STOP_U[LAST] + 0.08) return null;
      return { path: nearestStopTo((near.i / N) * L) };
    }
    function act(picked: Picked | null) {
      if (!picked) return;
      if (picked.now !== undefined) {
        setView('now');
        select(picked.now);
      } else {
        if (view === 'now') setView('trail');
        go(picked.stop ?? picked.path ?? -1);
      }
    }
    const look = { yaw: 0, pitch: 0, yawTarget: 0, pitchTarget: 0, released: 0 };
    let press: {
      id: number;
      type: string;
      x: number;
      y: number;
      lastX: number;
      lastY: number;
      t: number;
      moved: boolean;
    } | null = null;
    let hoverPoint: THREE.Vector2 | null = null;
    let hoverAt = 0;
    host.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      press = {
        id: event.pointerId,
        type: event.pointerType,
        x: event.clientX,
        y: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        t: performance.now(),
        moved: false,
      };
      if (event.pointerType !== 'touch') host.setPointerCapture(event.pointerId);
    });
    host.addEventListener('pointermove', (event) => {
      if (!press) {
        if (event.pointerType === 'mouse') hoverPoint = toNdc(event).clone();
        return;
      }
      if (event.pointerId !== press.id) return;
      if (!press.moved && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) press.moved = true;
      if (press.moved && press.type !== 'touch') {
        look.yawTarget = clamp(look.yawTarget - (event.clientX - press.lastX) * 0.005, -0.6, 0.6);
        look.pitchTarget = clamp(look.pitchTarget + (event.clientY - press.lastY) * 0.004, -0.22, 0.25);
        host.dataset.cursor = 'grabbing';
      }
      press.lastX = event.clientX;
      press.lastY = event.clientY;
    });
    const release = (event: PointerEvent, cancelled: boolean) => {
      if (!press || event.pointerId !== press.id) return;
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      const quick = performance.now() - press.t < 900;
      if (!cancelled) {
        if (press.type === 'touch' && quick && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          if (dx < 0) next();
          else prev();
        } else if (!press.moved) {
          act(pick(toNdc(event), true));
        }
      }
      if (press.moved && press.type !== 'touch') look.released = performance.now();
      press = null;
      host.dataset.cursor = '';
    };
    host.addEventListener('pointerup', (event) => release(event, false));
    host.addEventListener('pointercancel', (event) => release(event, true));
    host.addEventListener('pointerleave', () => {
      hoverPoint = null;
      hoverStop = null;
      if (!press) host.dataset.cursor = '';
    });

    // ── Camera ──
    let W = 1;
    let H = 1;
    let mobile = false;
    let offX = 0;
    let offY = 0;
    const camPos = new THREE.Vector3();
    const camLook = new THREE.Vector3();
    const wantPos = new THREE.Vector3();
    const wantLook = new THREE.Vector3();
    const walkerPos = new THREE.Vector3();
    const v3 = new THREE.Vector3();
    function desiredCamera() {
      // 걸어온 길: behind the walker, framing the stop it heads for and leaning toward the next one.
      const behind = mobile ? 8 + sheetBlend * 2.2 : 7.4 + sheetBlend * 0.8;
      const rise = mobile ? 3.9 + sheetBlend * 1.1 : 3.3 + sheetBlend * 0.3;
      pointAtS(s - behind, wantPos);
      wantPos.y += rise;
      tangentAtS(s, tangent);
      pointAtS(s, walkerPos);
      wantLook.copy(walkerPos).addScaledVector(tangent, 3.5);
      wantLook.y += 1.3;
      if (target >= 0) wantLook.lerp(stopFocus[target], arrived && view === 'trail' ? (mobile ? 0.62 : 0.24) : 0.12);
      if (target < LAST) wantLook.lerp(stopFocus[target + 1], mobile ? 0.12 : 0.18);
      else wantLook.lerp(nowFocus[1], 0.15);
      // 나라는 사람: settle on the clearing.
      nowCamFor(mobile);
      const m = modeBlend * modeBlend * (3 - 2 * modeBlend);
      wantPos.lerp(nowCam, m);
      wantLook.lerp(nowLook, m);
      // Drag-to-look: swing the camera around what it looks at.
      v3.copy(wantPos).sub(wantLook);
      v3.applyAxisAngle(THREE.Object3D.DEFAULT_UP, look.yaw);
      v3.y += look.pitch * v3.length();
      wantPos.copy(wantLook).add(v3);
    }
    function snapCamera() {
      desiredCamera();
      camPos.copy(wantPos);
      camLook.copy(wantLook);
    }
    function resize() {
      const rect = stage.getBoundingClientRect();
      W = Math.max(1, rect.width);
      H = Math.max(1, rect.height);
      mobile = W < 820;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.fov = mobile ? 60 : 46;
      stage.style.setProperty('--dock', `${H - dock.offsetTop}px`);
      sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    resize();
    new ResizeObserver(resize).observe(stage);

    let heading = 0;
    const currentHeading = () => {
      tangentAtS(s, tangent);
      return Math.atan2(tangent.x, tangent.z);
    };
    heading = currentHeading();
    let phase = 0;
    let gait = 0;

    function step(dt: number, time: number) {
      // Walk toward the goal: neighbouring stops take about a second, far ones a little longer.
      const before = s;
      const targetS = goalS();
      const rem = targetS - s;
      const far = Math.abs(rem);
      if (far > 0.002 || Math.abs(v) > 0.02) {
        const boost = reduceMotion ? 4 : 1;
        const vmax = Math.min(26, 7 + far * 0.35) * boost;
        const accel = (16 + far * 0.5) * boost;
        const desired = Math.sign(rem) * Math.min(vmax, Math.sqrt(2 * accel * far));
        v += clamp(desired - v, -accel * 1.6 * dt, accel * 1.6 * dt);
        s += v * dt;
        if (Math.sign(targetS - s) !== Math.sign(rem) || (Math.abs(targetS - s) < 0.01 && Math.abs(v) < 0.5)) {
          s = targetS;
          v = 0;
        }
        for (let j = 0; j < signs.length; j += 1) if ((before - stopS[j]) * (s - stopS[j]) < 0) bumps[j] = 1;
        updateProgress();
      }
      if (s === targetS && v === 0) arrived = true;
      modeBlend = damp(modeBlend, view === 'now' ? 1 : 0, reduceMotion ? 20 : 2.4, dt);
      sheetBlend = damp(sheetBlend, stage.dataset.sheet === 'open' ? 1 : 0, 3, dt);

      // Walker pose.
      pointAtS(s, walkerPos);
      walker.position.set(walkerPos.x, walkerPos.y + 0.06, walkerPos.z);
      const moving = Math.abs(v) > 0.05;
      let face;
      if (moving) face = currentHeading() + (v < 0 ? Math.PI : 0);
      else if (view === 'now') {
        const at = active === null ? nowCam : nowFocus[active];
        face = Math.atan2(at.x - walkerPos.x, at.z - walkerPos.z);
      } else if (target >= 0) face = Math.atan2(stopFocus[target].x - walkerPos.x, stopFocus[target].z - walkerPos.z);
      else face = currentHeading();
      heading = angleDamp(heading, face, moving ? 9 : 4, dt);
      walker.rotation.y = heading;
      gait = damp(gait, Math.min(1, Math.abs(v) / 1.5), 8, dt);
      phase += Math.min(Math.abs(v), 7) * dt * 3.4;
      const swing = reduceMotion ? 0 : Math.sin(phase) * 0.75 * gait;
      legs[0].rotation.x = swing;
      legs[1].rotation.x = -swing;
      arms[0].rotation.x = -swing * 0.8;
      arms[1].rotation.x = swing * 0.5 - 0.15 * (lantern.visible ? 1 : 0);
      lantern.rotation.x = -arms[1].rotation.x + Math.sin(phase * 2) * 0.08 * gait;
      body.position.y = reduceMotion ? 0 : Math.abs(Math.sin(phase)) * 0.07 * gait + Math.sin(time * 2) * 0.006;
      body.rotation.x = 0.12 * gait;
      tag.position.y = 1.55 + body.position.y;

      // Signposts wobble when passed; hovered or selected things glow; the next stop gets a marker.
      const night = theme.night;
      for (let j = 0; j < signs.length; j += 1) {
        bumps[j] = damp(bumps[j], 0, 3, dt);
        signs[j].rotation.z = Math.sin(time * 18) * 0.06 * bumps[j];
      }
      for (const face of signFaces) {
        const lit =
          face.stop !== undefined
            ? face.stop === hoverStop || face.stop === focusStop
            : face.now !== undefined && (face.now === hoverNow || face.now === active);
        face.material.emissiveIntensity = damp(
          face.material.emissiveIntensity,
          (night ? 0.32 : 0) + (lit ? 0.45 : 0),
          10,
          dt,
        );
      }
      nowObjects.forEach((object, k) => {
        const lift = view === 'now' && (k === active || k === hoverNow) ? 1 : 0;
        object.userData.lift = damp(object.userData.lift ?? 0, lift, 8, dt);
        object.position.y = groundHeight(object.position.x, object.position.z) + object.userData.lift * 0.12;
      });
      const upcoming = view === 'trail' ? (arrived ? target + 1 : target) : null;
      if (upcoming !== null && upcoming >= 0 && upcoming <= LAST) {
        marker.visible = true;
        marker.position.copy(stopFocus[upcoming]);
        marker.position.y = stopMarker[upcoming] + Math.sin(time * 2.4) * 0.08;
        marker.rotation.y = time * 1.6;
      } else marker.visible = false;

      // Campfire flicker.
      flames.forEach((flame, k) => flame.scale.set(1, 0.85 + 0.25 * Math.sin(time * (9 + k * 4) + k), 1));
      fireLight.intensity = night ? 11 + Math.sin(time * 13) * 1.5 : 0;
      lanternLight.intensity = night ? 9 + Math.sin(time * 7) * 0.6 : 0;
      motes.update(time, night);

      // Camera.
      if (!press && performance.now() - look.released > 1600) {
        look.yawTarget = damp(look.yawTarget, 0, 0.9, dt);
        look.pitchTarget = damp(look.pitchTarget, 0, 0.9, dt);
      }
      look.yaw = damp(look.yaw, look.yawTarget, 6, dt);
      look.pitch = damp(look.pitch, look.pitchTarget, 6, dt);
      desiredCamera();
      const follow = 3.4 + modeBlend * (1 - modeBlend) * 2;
      camPos.x = damp(camPos.x, wantPos.x, follow, dt);
      camPos.y = damp(camPos.y, wantPos.y, follow, dt);
      camPos.z = damp(camPos.z, wantPos.z, follow, dt);
      camLook.x = damp(camLook.x, wantLook.x, 4.5, dt);
      camLook.y = damp(camLook.y, wantLook.y, 4.5, dt);
      camLook.z = damp(camLook.z, wantLook.z, 4.5, dt);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      // Keep the walker in the open part of the screen: above the detail sheet and rail, or left of the panel.
      const dockH = H - dock.offsetTop;
      let wantX = 0;
      let wantY = 0;
      if (view === 'now') {
        if (mobile) wantY = (H - nowList.offsetTop) * 0.5 - 40;
        else wantX = (nowList.offsetWidth + 32) / 2;
      } else {
        const sheetOpen = sheet.dataset.open === 'true';
        if (mobile) wantY = ((sheetOpen ? sheet.offsetHeight + 10 : 0) + dockH) * 0.5 - 30;
        else {
          if (sheetOpen && sheet.dataset.collapsed !== 'true') wantX = (sheet.offsetWidth + 32) / 2;
          wantY = dockH * 0.5 - 20;
        }
      }
      offX = damp(offX, wantX, 3.5, dt);
      offY = damp(offY, wantY, 3.5, dt);
      camera.setViewOffset(W, H, offX, offY, W, H);
      camera.updateProjectionMatrix();
      sky.position.copy(camera.position);

      // Sun/moon shadows follow the walker.
      sun.target.position.copy(walkerPos);
      sun.position.copy(walkerPos).addScaledVector(sunDirection, 60);

      for (const shaft of shafts) {
        if (!shaft.visible) break;
        shaft.rotation.set(
          0,
          Math.atan2(camera.position.x - shaft.position.x, camera.position.z - shaft.position.z),
          shaft.userData.tilt,
        );
      }

      // Labels over the clearing's objects, once the camera is there.
      if (modeBlend > 0.02) {
        camera.updateMatrixWorld();
        // Keep every label inside the stage and below the view switch (read sizes before writing).
        const sizes = labels.map((label) => [label.offsetWidth, label.offsetHeight]);
        const topSafe = viewSwitch.getBoundingClientRect().bottom - stage.getBoundingClientRect().top + 6;
        labels.forEach((label, k) => {
          const at = v3.copy(nowAnchor[k]);
          at.y += nowObjects[k].userData.lift * 0.12;
          at.project(camera);
          const visible = at.z < 1 && Math.abs(at.x) < 1.05 && Math.abs(at.y) < 1.05;
          const [lw, lh] = sizes[k];
          const x = clamp(((at.x + 1) / 2) * W, lw / 2 + 6, W - lw / 2 - 6);
          const y = Math.max(((1 - at.y) / 2) * H, topSafe + lh);
          label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
          label.style.opacity = visible ? String(clamp((modeBlend - 0.5) * 2, 0, 1)) : '0';
        });
      }

      // Hover: signposts, objects and the path show a pointer.
      if (hoverPoint && !press && time - hoverAt > 0.08) {
        hoverAt = time;
        const picked = pick(hoverPoint, false);
        hoverStop = picked?.stop ?? null;
        if (view === 'now') hoverNow = picked?.now ?? null;
        host.dataset.cursor = picked ? 'pointer' : '';
      }
    }

    // ── Loop: paused while the stage is off screen or the tab is hidden ──
    let last = performance.now();
    let skip = false;
    let frames = 0;
    function frame(now = performance.now()) {
      if (software && (skip = !skip)) return;
      frames += 1;
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      step(dt, now / 1000);
      renderer.render(scene, camera);
    }
    let onScreen = true;
    const sync = () => {
      const running = onScreen && document.visibilityState === 'visible';
      if (running) last = performance.now();
      renderer.setAnimationLoop(running ? frame : null);
    };
    new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        keysLive = entry.intersectionRatio >= 0.3;
        sync();
      },
      { threshold: [0, 0.3, 0.6] },
    ).observe(stage);
    document.addEventListener('visibilitychange', sync);

    stage.dataset.view = view;
    nowList.inert = view !== 'now';
    stage.classList.add('is-3d');
    resize();
    snapCamera();
    updateControls();
    updateProgress();
    step(0, performance.now() / 1000);
    renderer.render(scene, camera);
    sync();
  }
}
