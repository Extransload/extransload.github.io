// The five splash worlds. Each is a small scene built around its chapter's
// centrepiece (splash-pieces.ts) with an environment wide enough to fill its
// region of the screen; splash-backdrop.ts blends them into one picture.
import * as THREE from 'three';
import type { ChapterId } from '../data/splash-chapters';
import { about, gold, guestbook, journal, mesh, playroom, works, type Kit, type Piece } from './splash-pieces';

export interface World {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** The region's backdrop behind the scene, top and bottom of the screen. */
  bg: { top: THREE.Color; bottom: THREE.Color };
  /** `hover` eases 0..1; `look` is the smoothed pointer in -1..1 for parallax. */
  update(time: number, dt: number, hover: number, look: THREE.Vector2): void;
}

/** Width of every world's centrepiece in world units; the backdrop sizes it to its art box. */
export const SUBJECT_WIDTH = 3.4;

type Random = () => number;

export function rng(seed: number): Random {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
}

/** Glowing points whose colors are rewritten each frame (black = invisible, they add light). */
function sparkles(kit: Kit, count: number, size: number) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      map: kit.glow,
      size,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  points.frustumCulled = false;
  const tint = new THREE.Color();
  return {
    points,
    positions,
    set(index: number, color: THREE.ColorRepresentation, strength: number) {
      tint.set(color).multiplyScalar(Math.max(0, strength));
      colors.set([tint.r, tint.g, tint.b], index * 3);
    },
    flush() {
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
  };
}

function stage(kit: Kit, environment: THREE.Texture, top: string, bottom: string, key: string, rim: string) {
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.4;
  const keyLight = new THREE.DirectionalLight(key, 2);
  keyLight.position.set(-3, 6, 5);
  const rimLight = new THREE.DirectionalLight(rim, 1.4);
  rimLight.position.set(4, 2, -5);
  scene.add(new THREE.HemisphereLight('#fff4dc', bottom, 0.6), keyLight, rimLight);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120);
  return {
    scene,
    camera,
    bg: { top: new THREE.Color(top), bottom: new THREE.Color(bottom) },
    kit,
  };
}

function aim(camera: THREE.PerspectiveCamera, look: THREE.Vector2) {
  camera.position.set(look.x * 0.9, 3.2 - look.y * 0.5, 16);
  camera.lookAt(0, 0.45, 0);
}

/** Puts a centrepiece in the middle of its world at the shared subject size. */
function centre(piece: Piece, naturalWidth: number, y = 0) {
  piece.root.scale.setScalar(SUBJECT_WIDTH / naturalWidth);
  piece.root.position.y = y;
  return piece;
}

/** Dim gold dust spread across the whole region, slowly twinkling. */
function dust(kit: Kit, random: Random, count: number, color: string) {
  const field = sparkles(kit, count, 0.12);
  const phase = Float32Array.from({ length: count }, () => random() * 10);
  for (let i = 0; i < count; i += 1) {
    field.positions.set([(random() - 0.5) * 34, -6 + random() * 16, -14 + random() * 12], i * 3);
  }
  return {
    points: field.points,
    update(time: number, gain = 1) {
      for (let i = 0; i < count; i += 1) {
        field.positions[i * 3 + 1] += Math.sin(time * 0.3 + phase[i]) * 0.002;
        field.set(i, color, (0.25 + 0.25 * Math.sin(time * 1.3 + phase[i] * 3)) * gain);
      }
      field.flush();
    },
  };
}

// ── Journal: a floating open book; golden letters rise off its pages by candlelight ──
function journalWorld(kit: Kit, environment: THREE.Texture, random: Random): World {
  const { scene, camera, bg } = stage(kit, environment, '#22365a', '#0c1628', '#ffd9a0', '#7fa7d9');
  const piece = centre(journal(kit), 2.1, -0.2);
  piece.root.getObjectByName('contact-shadow')!.visible = false;
  piece.root.rotation.x = 0.35;
  scene.add(piece.root);

  const candle = new THREE.Group();
  candle.add(
    mesh(
      new THREE.CylinderGeometry(0.16, 0.18, 0.9, 20),
      new THREE.MeshStandardMaterial({ color: '#eadfc4', roughness: 0.7 }),
      0,
      0.45,
      0,
    ),
  );
  candle.add(mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.06, 24), gold, 0, 0.03, 0));
  const flame = mesh(
    new THREE.SphereGeometry(0.07, 12, 10),
    new THREE.MeshBasicMaterial({ color: '#ffd38a' }),
    0,
    1.02,
    0,
  );
  flame.scale.set(1, 1.9, 1);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: kit.glow,
      color: '#ffb760',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glow.position.y = 1.05;
  const light = new THREE.PointLight('#ffb15e', 6, 8, 1.6);
  light.position.y = 1.2;
  candle.add(flame, glow, light);
  candle.position.set(-2.3, -0.8, 0.4);
  scene.add(candle);

  const LETTERS = 90;
  const letters = sparkles(kit, LETTERS, 0.16);
  const life = Float32Array.from({ length: LETTERS }, () => random());
  const drift = Float32Array.from({ length: LETTERS * 2 }, () => (random() - 0.5) * 2.6);
  scene.add(letters.points);

  const field = dust(kit, random, 160, '#e7c879');
  scene.add(field.points);

  return {
    scene,
    camera,
    bg,
    update(time, dt, hover, look) {
      piece.update(time, dt, hover);
      piece.root.position.y = -0.2 + Math.sin(time * 0.9) * 0.12;
      piece.root.rotation.y = Math.sin(time * 0.25) * 0.12 - 0.15;
      const flicker = 0.85 + Math.sin(time * 13) * 0.06 + Math.sin(time * 7.3) * 0.05;
      flame.scale.set(1, 1.9 * flicker, 1);
      glow.scale.setScalar(1.3 * flicker + hover * 0.4);
      light.intensity = 6 * flicker;
      for (let i = 0; i < LETTERS; i += 1) {
        life[i] = (life[i] + dt * (0.12 + 0.25 * hover)) % 1;
        const t = life[i];
        letters.positions.set(
          [
            drift[i * 2] * (0.4 + t),
            piece.root.position.y + 0.3 + t * 4.2,
            drift[i * 2 + 1] * 0.6 + Math.sin(time + i) * 0.1,
          ],
          i * 3,
        );
        letters.set(i, '#f3d58a', Math.sin(t * Math.PI) * (0.55 + 0.6 * hover));
      }
      letters.flush();
      field.update(time);
      aim(camera, look);
    },
  };
}

// ── Works: a blueprint whose wireframe house rises above it, gears turning behind ──
function gearGeometry(teeth: number, radius: number, depth: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth * 2; i += 1) {
    const a0 = (i / (teeth * 2)) * Math.PI * 2;
    const a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
    const r = i % 2 ? radius * 0.84 : radius;
    if (i === 0) shape.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
    else shape.lineTo(Math.cos(a0) * r, Math.sin(a0) * r);
    shape.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, radius * 0.3, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geometry.center();
  return geometry;
}

function worksWorld(kit: Kit, environment: THREE.Texture, random: Random): World {
  const { scene, camera, bg } = stage(kit, environment, '#17466b', '#0a2035', '#dcecff', '#ffd38a');
  const piece = centre(works(kit), 2.1, -0.7);
  scene.add(piece.root);

  const grid = new THREE.GridHelper(44, 44, '#4f86b6', '#2a5679');
  const gridMaterial = grid.material as THREE.LineBasicMaterial;
  gridMaterial.transparent = true;
  gridMaterial.opacity = 0.32;
  grid.position.y = -0.72;
  scene.add(grid);

  // A house in gold lines, drawn edge by edge above the drawing.
  const house = new THREE.BufferGeometry();
  const walls = new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 1.2, 1.4));
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.1, 0);
  roofShape.lineTo(1.1, 0);
  roofShape.lineTo(0, 0.8);
  roofShape.closePath();
  const roofGeometry = new THREE.ExtrudeGeometry(roofShape, { depth: 1.5, bevelEnabled: false });
  roofGeometry.translate(0, 0.6, -0.75);
  const roof = new THREE.EdgesGeometry(roofGeometry);
  const door = new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.36, 0.6));
  door.translate(0, -0.3, 0.701);
  const parts = [walls, roof, door].map((g) => g.attributes.position.array as Float32Array);
  const all = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    all.set(part, offset);
    offset += part.length;
  }
  house.setAttribute('position', new THREE.BufferAttribute(all, 3));
  const vertices = all.length / 3;
  const frame = new THREE.LineSegments(house, new THREE.LineBasicMaterial({ color: '#f0cf7a' }));
  frame.position.set(0, 0.95, -0.2);
  frame.scale.setScalar(0.75);
  scene.add(frame);

  const steel = new THREE.MeshStandardMaterial({ color: '#9fb4c8', metalness: 1, roughness: 0.32 });
  const big = mesh(gearGeometry(14, 0.8, 0.18), gold, 2.5, 0.2, -2.4);
  const small = mesh(gearGeometry(9, 0.52, 0.18), steel, 3.62, -0.42, -2.4);
  scene.add(big, small);

  const field = dust(kit, random, 140, '#bfe0ff');
  scene.add(field.points);

  let build = 0;
  let spin = 0;
  return {
    scene,
    camera,
    bg,
    update(time, dt, hover, look) {
      piece.update(time, dt, hover);
      build = (build + dt * (0.12 + 0.35 * hover)) % 1.35;
      const segments = Math.floor(Math.min(1, build) * (vertices / 2));
      house.setDrawRange(0, segments * 2);
      frame.rotation.y = Math.sin(time * 0.3) * 0.25 - 0.3;
      frame.position.y = 0.95 + Math.sin(time * 0.8) * 0.06;
      spin += dt * (0.25 + 1.2 * hover);
      big.rotation.z = spin;
      small.rotation.z = -spin * (14 / 9) + 0.18;
      field.update(time);
      aim(camera, look);
    },
  };
}

// ── Playroom: a gomoku board where stones keep landing, the die orbiting above ──
function playroomWorld(kit: Kit, environment: THREE.Texture, random: Random): World {
  const { scene, camera, bg } = stage(kit, environment, '#36285c', '#140f2a', '#ffe7c4', '#a98bff');
  const piece = centre(playroom(kit), 1.8);
  piece.root.scale.multiplyScalar(0.7);
  piece.root.position.set(-0.1, 0.65, -0.3);
  piece.root.getObjectByName('contact-shadow')!.visible = false;
  scene.add(piece.root);

  const LINES = 9;
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = boardCanvas.height = 512;
  const board2d = boardCanvas.getContext('2d')!;
  board2d.fillStyle = '#c99a55';
  board2d.fillRect(0, 0, 512, 512);
  board2d.strokeStyle = 'rgb(60 35 15 / 75%)';
  board2d.lineWidth = 3;
  for (let i = 0; i < LINES; i += 1) {
    const p = 40 + (i * 432) / (LINES - 1);
    board2d.beginPath();
    board2d.moveTo(40, p);
    board2d.lineTo(472, p);
    board2d.moveTo(p, 40);
    board2d.lineTo(p, 472);
    board2d.stroke();
  }
  const boardTexture = new THREE.CanvasTexture(boardCanvas);
  boardTexture.colorSpace = THREE.SRGBColorSpace;
  const wood = new THREE.MeshStandardMaterial({ color: '#9b6c35', roughness: 0.6 });
  const SIZE = 2.3;
  const board = new THREE.Group();
  board.add(
    mesh(new THREE.BoxGeometry(SIZE, 0.16, SIZE), [
      wood,
      wood,
      new THREE.MeshStandardMaterial({ map: boardTexture, roughness: 0.55 }),
      wood,
      wood,
      wood,
    ]),
  );
  board.position.set(0, -0.35, 0.2);
  board.rotation.set(0.1, 0.55, 0);
  scene.add(board);

  const stoneGeometry = new THREE.SphereGeometry(0.13, 20, 12);
  const black = new THREE.MeshPhysicalMaterial({ color: '#15151a', roughness: 0.25, clearcoat: 1 });
  const white = new THREE.MeshPhysicalMaterial({ color: '#f2efe6', roughness: 0.3, clearcoat: 1 });
  const step = (SIZE - 0.31) / (LINES - 1);
  const used = new Set<number>();
  const stones = Array.from({ length: 16 }, (_, index) => {
    let cell = 0;
    do cell = Math.floor(random() * LINES * LINES);
    while (used.has(cell));
    used.add(cell);
    const stone = mesh(
      stoneGeometry,
      index % 2 ? white : black,
      -SIZE / 2 + 0.155 + (cell % LINES) * step,
      0.1,
      -SIZE / 2 + 0.155 + Math.floor(cell / LINES) * step,
    );
    stone.scale.set(1, 0.42, 1);
    board.add(stone);
    return stone;
  });

  const stars = sparkles(kit, 260, 0.14);
  const starPhase = Float32Array.from({ length: 260 }, () => random() * 10);
  for (let i = 0; i < 260; i += 1)
    stars.positions.set([(random() - 0.5) * 36, -5 + random() * 16, -18 + random() * 12], i * 3);
  stars.flush();
  scene.add(stars.points);

  let placed = 0;
  return {
    scene,
    camera,
    bg,
    update(time, dt, hover, look) {
      piece.update(time, dt, hover);
      placed = (placed + dt * (0.9 + 2.5 * hover)) % (stones.length + 4);
      stones.forEach((stone, index) => {
        const age = placed - index;
        const drop = age < 0 ? 0 : Math.min(1, age * 3);
        stone.visible = age >= 0;
        stone.position.y = 0.1 + (1 - drop) * 1.2;
      });
      board.position.y = -0.35 + Math.sin(time * 0.7) * 0.06;
      for (let i = 0; i < 260; i += 1)
        stars.set(i, i % 7 ? '#d9ccff' : '#ffe3a0', 0.3 + 0.3 * Math.sin(time * 1.7 + starPhase[i] * 4));
      stars.flush();
      aim(camera, look);
    },
  };
}

// ── About: a floating island with a golden tree, a lantern and the keeper's book ──
function aboutWorld(kit: Kit, environment: THREE.Texture, random: Random): World {
  const { scene, camera, bg } = stage(kit, environment, '#4a3422', '#1a110a', '#ffd7a0', '#8fb0d6');
  const island = new THREE.Group();
  const rock = mesh(
    new THREE.ConeGeometry(2.4, 2.6, 8),
    new THREE.MeshStandardMaterial({ color: '#5a4636', roughness: 0.9, flatShading: true }),
    0,
    -2.05,
    0,
  );
  rock.rotation.x = Math.PI;
  const grass = mesh(
    new THREE.CylinderGeometry(2.45, 2.4, 0.3, 8),
    new THREE.MeshStandardMaterial({ color: '#5f6b34', roughness: 0.85, flatShading: true }),
    0,
    -0.6,
    0,
  );
  island.add(rock, grass);

  const trunk = mesh(
    new THREE.CylinderGeometry(0.1, 0.18, 1.6, 8),
    new THREE.MeshStandardMaterial({ color: '#4a3324', roughness: 0.9 }),
    -1.1,
    0.35,
    -0.4,
  );
  island.add(trunk);
  const foliage = new THREE.MeshStandardMaterial({ color: '#b39645', roughness: 0.6, flatShading: true });
  const foliageDark = new THREE.MeshStandardMaterial({ color: '#7d8240', roughness: 0.7, flatShading: true });
  const crown = new THREE.Group();
  for (const [x, y, z, r] of [
    [0, 0, 0, 0.62],
    [0.45, -0.15, 0.1, 0.45],
    [-0.42, -0.1, 0.05, 0.48],
    [0.1, 0.38, -0.1, 0.48],
    [-0.15, -0.05, 0.45, 0.4],
  ]) {
    crown.add(mesh(new THREE.IcosahedronGeometry(r, 0), random() < 0.5 ? foliage : foliageDark, x, y, z));
  }
  crown.position.set(-1.1, 1.45, -0.4);
  island.add(crown);

  const book = about(kit);
  book.root.scale.setScalar(0.95);
  book.root.position.set(0.55, -0.45, 0.4);
  book.root.getObjectByName('contact-shadow')!.visible = false;
  island.add(book.root);

  const lantern = new THREE.Group();
  lantern.add(
    mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.3, 8),
      new THREE.MeshStandardMaterial({ color: '#2a2420', metalness: 0.6, roughness: 0.5 }),
      0,
      0.65,
      0,
    ),
  );
  const lamp = mesh(
    new THREE.BoxGeometry(0.2, 0.26, 0.2),
    new THREE.MeshBasicMaterial({ color: '#ffd48a' }),
    0,
    1.4,
    0,
  );
  const lampGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: kit.glow,
      color: '#ffb35c',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  lampGlow.position.y = 1.4;
  const lampLight = new THREE.PointLight('#ffb35c', 4, 7, 1.6);
  lampLight.position.y = 1.4;
  lantern.add(lamp, lampGlow, lampLight, mesh(new THREE.ConeGeometry(0.17, 0.14, 4), gold, 0, 1.6, 0));
  lantern.position.set(1.7, -0.45, -0.6);
  island.add(lantern);
  island.scale.setScalar(0.78);
  scene.add(island);

  const LEAVES = 50;
  const leaves = sparkles(kit, LEAVES, 0.13);
  const leafLife = Float32Array.from({ length: LEAVES }, () => random());
  const leafSeed = Float32Array.from({ length: LEAVES }, () => random());
  scene.add(leaves.points);
  const fireflies = dust(kit, random, 90, '#f6e07a');
  scene.add(fireflies.points);

  return {
    scene,
    camera,
    bg,
    update(time, dt, hover, look) {
      book.update(time, dt, hover);
      island.position.y = 0.55 + Math.sin(time * 0.6) * 0.12;
      island.rotation.y = Math.sin(time * 0.2) * 0.15 + 0.2;
      crown.rotation.z = Math.sin(time * 0.9) * 0.03;
      const glowLevel = 1 + hover * 0.6 + Math.sin(time * 3) * 0.05;
      lampGlow.scale.setScalar(1.2 * glowLevel);
      lampLight.intensity = 4 * glowLevel;
      for (let i = 0; i < LEAVES; i += 1) {
        leafLife[i] = (leafLife[i] + dt * (0.08 + 0.2 * hover)) % 1;
        const t = leafLife[i];
        const swirl = time * 0.6 + leafSeed[i] * 6;
        leaves.positions.set(
          [
            -1.1 + Math.sin(swirl) * (0.6 + t * 2.5),
            island.position.y + 1.6 - t * 3.2,
            -0.4 + Math.cos(swirl) * (0.4 + t * 1.6),
          ],
          i * 3,
        );
        leaves.set(i, leafSeed[i] < 0.5 ? '#e0b85a' : '#c9783c', Math.sin(t * Math.PI) * 0.9);
      }
      leaves.flush();
      fireflies.update(time, 1 + hover);
      aim(camera, look);
    },
  };
}

// ── Guestbook: a lit window on a winter night, snow drifting down past it ──
/** Flakes falling through a slab of the region, swaying as they go and warmed by the window's light. */
function snowfall(kit: Kit, random: Random, count: number, size: number, near: number, far: number) {
  const TOP = 9;
  const FALL = 15;
  const field = sparkles(kit, count, size);
  const baseX = Float32Array.from({ length: count }, () => (random() - 0.5) * 34);
  const speed = Float32Array.from({ length: count }, () => 0.35 + random() * 0.45);
  const phase = Float32Array.from({ length: count }, () => random() * Math.PI * 2);
  const brightness = Float32Array.from({ length: count }, () => 0.45 + random() * 0.45);
  for (let i = 0; i < count; i += 1)
    field.positions.set([baseX[i], TOP - random() * FALL, far + random() * (near - far)], i * 3);
  const white = new THREE.Color('#eef4ff');
  const amber = new THREE.Color('#ffc27a');
  const tint = new THREE.Color();
  return {
    points: field.points,
    update(time: number, dt: number, hover: number) {
      for (let i = 0; i < count; i += 1) {
        let y = field.positions[i * 3 + 1] - speed[i] * dt;
        if (y < TOP - FALL) y += FALL;
        const x = baseX[i] + Math.sin(time * (0.4 + speed[i] * 0.5) + phase[i]) * 0.35;
        field.positions[i * 3] = x;
        field.positions[i * 3 + 1] = y;
        const warmth = Math.max(0, 1 - Math.hypot(x, y - 0.45) / 3.4) * (0.65 + 0.35 * hover);
        field.set(i, tint.copy(white).lerp(amber, warmth), brightness[i] * (1 + warmth * 0.6));
      }
      field.flush();
    },
  };
}

function guestbookWorld(kit: Kit, environment: THREE.Texture, random: Random): World {
  const { scene, camera, bg } = stage(kit, environment, '#3a4b5e', '#141d28', '#dfe8f5', '#8fa8c8');
  const piece = centre(guestbook(kit), 2.3, -0.6);
  scene.add(piece.root);

  const farSnow = snowfall(kit, random, 260, 0.15, -4, -14);
  const nearSnow = snowfall(kit, random, 80, 0.3, 3, -3);
  scene.add(farSnow.points, nearSnow.points);

  return {
    scene,
    camera,
    bg,
    update(time, dt, hover, look) {
      piece.update(time, dt, hover);
      farSnow.update(time, dt, hover);
      nearSnow.update(time, dt, hover);
      aim(camera, look);
    },
  };
}

export const WORLDS: Record<ChapterId, (kit: Kit, environment: THREE.Texture, random: Random) => World> = {
  journal: journalWorld,
  works: worksWorld,
  playroom: playroomWorld,
  about: aboutWorld,
  guestbook: guestbookWorld,
};
