// The centrepiece object of each splash world (splash-worlds.ts): the chapter's
// paper illustration rebuilt in 3D, with its own hover motion.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export interface Piece {
  root: THREE.Group;
  /** `hover` eases between 0 (resting) and 1 (hovered or focused). */
  update(time: number, dt: number, hover: number): void;
}

export interface Kit {
  paper: HTMLImageElement;
  crest: HTMLImageElement;
  glow: THREE.Texture;
}

const GOLD = '#c9a85a';
const NAVY = '#1f3552';
const INK = '#28466b';
const SCRIPT_FONT = '"Cormorant Garamond", Georgia, serif';

export const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);
export const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export async function loadImage(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** A canvas texture on the site's manuscript paper; `draw` adds ink on top. */
export function paperTexture(
  kit: Kit,
  width: number,
  height: number,
  draw?: (context: CanvasRenderingContext2D) => void,
) {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d')!;
  context.drawImage(kit.paper, 0, 0, width, height);
  context.fillStyle = 'rgb(214 192 148 / 42%)';
  context.fillRect(0, 0, width, height);
  draw?.(context);
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function glowTexture() {
  const element = document.createElement('canvas');
  element.width = element.height = 128;
  const context = element.getContext('2d')!;
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgb(255 255 255 / 100%)');
  gradient.addColorStop(0.35, 'rgb(255 255 255 / 45%)');
  gradient.addColorStop(1, 'rgb(255 255 255 / 0%)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(element);
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const result = new THREE.Mesh(geometry, material);
  result.position.set(x, y, z);
  return result;
}

const paperMaterial = (map: THREE.Texture) =>
  new THREE.MeshStandardMaterial({ map, roughness: 0.92, side: THREE.DoubleSide });
export const gold = new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.28 });
const pageEdge = new THREE.MeshStandardMaterial({ color: '#e6dabb', roughness: 0.95 });

/** A soft dark spot under an object, standing in for a contact shadow. */
function contactShadow(kit: Kit, width: number, depth: number, opacity = 0.55) {
  const shadow = mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: kit.glow, color: '#000000', transparent: true, opacity, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  shadow.name = 'contact-shadow';
  return shadow;
}

function ruledLines(context: CanvasRenderingContext2D, width: number, height: number, from: number) {
  context.strokeStyle = 'rgb(70 60 45 / 35%)';
  context.lineWidth = 2;
  for (let y = from; y < height - 30; y += 26) {
    context.beginPath();
    context.moveTo(34, y);
    context.lineTo(width - 34 - ((y * 7) % 60), y);
    context.stroke();
  }
}

// ── Journal: an open book whose pages turn while hovered, a quill above it ──
export function journal(kit: Kit): Piece {
  const root = new THREE.Group();
  const W = 0.86;
  const D = 1.22;
  const lift = 0.1;
  const cover = new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.6 });
  const pageTop = paperMaterial(
    paperTexture(kit, 360, 512, (context) => {
      ruledLines(context, 360, 512, 70);
      context.fillStyle = INK;
      context.font = `italic 600 44px ${SCRIPT_FONT}`;
      context.fillText('J', 34, 54);
    }),
  );

  for (const side of [-1, 1]) {
    const half = new THREE.Group();
    half.add(mesh(new THREE.BoxGeometry(W + 0.05, 0.03, D + 0.06), cover, (side * (W + 0.05)) / 2, 0.015, 0));
    half.add(
      mesh(
        new THREE.BoxGeometry(W, 0.07, D),
        [pageEdge, pageEdge, pageTop, pageEdge, pageEdge, pageEdge],
        (side * W) / 2,
        0.03 + 0.035,
        0,
      ),
    );
    half.rotation.z = side * 0.05;
    root.add(half);
  }

  const ribbon = mesh(
    new THREE.BoxGeometry(0.05, 0.004, D * 0.95),
    new THREE.MeshStandardMaterial({ color: '#2c5482', roughness: 0.5 }),
    0.16,
    lift + 0.012,
    0.16,
  );
  ribbon.rotation.y = -0.12;
  root.add(ribbon);

  // The turning page: a strip of segments bent a little more toward its free edge.
  const SEGMENTS = 18;
  const positions = new Float32Array((SEGMENTS + 1) * 2 * 3);
  const uvs = new Float32Array((SEGMENTS + 1) * 2 * 2);
  const indices: number[] = [];
  for (let i = 0; i <= SEGMENTS; i += 1) {
    uvs.set([i / SEGMENTS, 0, i / SEGMENTS, 1], i * 4);
    if (i < SEGMENTS) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const pageGeometry = new THREE.BufferGeometry();
  pageGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  pageGeometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  pageGeometry.setIndex(indices);
  const page = mesh(pageGeometry, pageTop);
  page.position.y = lift + 0.006;
  page.frustumCulled = false;
  root.add(page);

  const bendPage = (angle: number) => {
    let x = 0;
    let y = 0;
    const step = (W - 0.02) / SEGMENTS;
    for (let i = 0; i <= SEGMENTS; i += 1) {
      positions.set([x, y, -D / 2 + 0.01, x, y, D / 2 - 0.01], i * 6);
      const a = angle - 0.55 * Math.sin(angle) * (i / SEGMENTS);
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
    }
    pageGeometry.attributes.position.needsUpdate = true;
    pageGeometry.computeVertexNormals();
  };

  // Quill: shaft, a feather vane and a gold nib.
  const quill = new THREE.Group();
  const vaneShape = new THREE.Shape();
  vaneShape.moveTo(0, 0.12);
  vaneShape.quadraticCurveTo(0.11, 0.45, 0.02, 0.95);
  vaneShape.quadraticCurveTo(-0.06, 0.55, 0, 0.12);
  const vane = mesh(
    new THREE.ShapeGeometry(vaneShape, 16),
    new THREE.MeshStandardMaterial({ color: '#f1ead8', roughness: 0.8, side: THREE.DoubleSide }),
  );
  const shaft = mesh(
    new THREE.CylinderGeometry(0.006, 0.01, 1, 8),
    new THREE.MeshStandardMaterial({ color: '#d9cba7' }),
    0,
    0.5,
    0,
  );
  const nib = mesh(new THREE.ConeGeometry(0.014, 0.09, 10), gold, 0, -0.03, 0);
  nib.rotation.z = Math.PI;
  quill.add(vane, shaft, nib);
  quill.scale.setScalar(0.85);
  root.add(quill);

  root.add(contactShadow(kit, 2.6, 1.9));

  return {
    root,
    update(time, _dt, hover) {
      const cycle = (time / 1.5) % 1;
      const turning = (Math.PI - 0.1) * ease(0.1, 0.9, cycle);
      const resting = 0.1 + Math.sin(time * 1.3) * 0.04;
      bendPage(resting + (turning - resting) * hover);
      quill.position.set(0.5 + 0.08 * hover, 0.22 + 0.25 * hover + Math.sin(time * 1.6) * 0.03, 0.15);
      quill.rotation.set(0.25, 0.4, -0.55 + 0.25 * hover + Math.sin(time * 4) * 0.05 * hover);
    },
  };
}

// ── Works: a drafting sheet, a set square that slides and a compass that draws ──
export function works(kit: Kit): Piece {
  const root = new THREE.Group();
  const sheet = new THREE.Group();
  const blueprint = paperMaterial(
    paperTexture(kit, 640, 460, (context) => {
      context.strokeStyle = 'rgb(40 70 107 / 22%)';
      context.lineWidth = 1;
      for (let x = 20; x < 640; x += 28) {
        context.beginPath();
        context.moveTo(x, 0);
        context.lineTo(x, 460);
        context.stroke();
      }
      for (let y = 20; y < 460; y += 28) {
        context.beginPath();
        context.moveTo(0, y);
        context.lineTo(640, y);
        context.stroke();
      }
      context.strokeStyle = INK;
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(170, 340);
      context.lineTo(170, 200);
      context.lineTo(320, 110);
      context.lineTo(470, 200);
      context.lineTo(470, 340);
      context.closePath();
      context.moveTo(170, 200);
      context.lineTo(470, 200);
      context.rect(290, 260, 60, 80);
      context.rect(205, 230, 50, 40);
      context.rect(385, 230, 50, 40);
      context.stroke();
      context.setLineDash([8, 6]);
      context.beginPath();
      context.moveTo(120, 380);
      context.lineTo(520, 380);
      context.stroke();
    }),
  );
  sheet.add(
    mesh(
      new THREE.BoxGeometry(1.6, 0.012, 1.12),
      [pageEdge, pageEdge, blueprint, pageEdge, pageEdge, pageEdge],
      0,
      0.006,
      0,
    ),
  );
  root.add(sheet);

  const triangleShape = new THREE.Shape();
  triangleShape.moveTo(0, 0);
  triangleShape.lineTo(0.78, 0);
  triangleShape.lineTo(0, 0.56);
  triangleShape.closePath();
  const hole = new THREE.Path();
  hole.moveTo(0.12, 0.09);
  hole.lineTo(0.48, 0.09);
  hole.lineTo(0.12, 0.35);
  hole.closePath();
  triangleShape.holes.push(hole);
  const triangle = mesh(
    new THREE.ExtrudeGeometry(triangleShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelSize: 0.006,
      bevelThickness: 0.004,
      bevelSegments: 2,
    }),
    new THREE.MeshPhysicalMaterial({
      color: '#2a4f7e',
      roughness: 0.25,
      clearcoat: 1,
      transparent: true,
      opacity: 0.88,
    }),
  );
  triangle.rotation.x = -Math.PI / 2;
  const triangleSlot = new THREE.Group();
  triangleSlot.add(triangle);
  root.add(triangleSlot);

  // Compass: the pivot leg rests at the arc's centre; the drawing leg sweeps around it.
  const LEG = 0.62;
  const compass = new THREE.Group();
  const hinge = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 1, roughness: 0.3 });
  const legGeometry = new THREE.CylinderGeometry(0.011, 0.005, LEG, 10);
  legGeometry.translate(0, -LEG / 2, 0);
  const pivotLeg = mesh(legGeometry, steel);
  const drawingLeg = mesh(legGeometry, gold);
  hinge.add(
    pivotLeg,
    drawingLeg,
    mesh(new THREE.SphereGeometry(0.03, 16, 12), gold),
    mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 10), gold, 0, 0.07, 0),
  );
  compass.add(hinge);
  root.add(compass);

  // The line the drawing leg leaves behind it.
  const ARC_POINTS = 64;
  const arcPositions = new Float32Array(ARC_POINTS * 3);
  const arcGeometry = new THREE.BufferGeometry();
  arcGeometry.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
  const arc = new THREE.Line(arcGeometry, new THREE.LineBasicMaterial({ color: GOLD }));
  arc.frustumCulled = false;
  root.add(arc);

  root.add(contactShadow(kit, 2.4, 1.8));

  return {
    root,
    update(time, _dt, hover) {
      sheet.rotation.x = 0.06 * hover;
      sheet.position.y = 0.04 * hover;
      triangleSlot.position.set(0.12 + 0.18 * hover, 0.02 + 0.04 * hover, 0.48 - 0.06 * hover);
      triangleSlot.rotation.y = 0.35 + 0.35 * hover + Math.sin(time * 1.1) * 0.03;

      const spread = 0.42 + 0.3 * hover;
      const radius = 2 * LEG * Math.sin(spread / 2);
      const sweep = -0.4 - 1.6 * hover - Math.sin(time * 0.9) * 0.15;
      compass.position.set(-0.32, 0.012 + 0.04 * hover, -0.05);
      compass.rotation.y = sweep;
      hinge.position.set(radius / 2, LEG * Math.cos(spread / 2), 0);
      pivotLeg.rotation.z = -spread / 2;
      drawingLeg.rotation.z = spread / 2;

      const span = 0.5 + 2.4 * hover;
      for (let i = 0; i < ARC_POINTS; i += 1) {
        const a = -sweep - span * (i / (ARC_POINTS - 1));
        arcPositions.set([-0.32 + Math.cos(a) * radius, 0.016 + 0.04 * hover, -0.05 + Math.sin(a) * radius], i * 3);
      }
      arcGeometry.attributes.position.needsUpdate = true;
    },
  };
}

// ── Playroom: a navy die with gold pips inside an orbit; hovering sets it rolling ──
export function playroom(kit: Kit): Piece {
  const root = new THREE.Group();
  const SIZE = 0.62;
  const die = new THREE.Group();
  die.add(
    mesh(
      new RoundedBoxGeometry(SIZE, SIZE, SIZE, 4, 0.08),
      new THREE.MeshPhysicalMaterial({ color: NAVY, roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.3 }),
    ),
  );
  const pip = new THREE.SphereGeometry(0.048, 16, 10);
  const half = SIZE / 2;
  const layouts: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [
      [-1, -1],
      [1, 1],
    ],
    3: [
      [-1, -1],
      [0, 0],
      [1, 1],
    ],
    4: [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ],
    5: [
      [-1, -1],
      [1, -1],
      [0, 0],
      [-1, 1],
      [1, 1],
    ],
    6: [
      [-1, -1],
      [1, -1],
      [-1, 0],
      [1, 0],
      [-1, 1],
      [1, 1],
    ],
  };
  const faces: [number, THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
    [1, new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)],
    [6, new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)],
    [2, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)],
    [5, new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)],
    [3, new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)],
    [4, new THREE.Vector3(0, -1, 0), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)],
  ];
  for (const [count, normal, u, v] of faces) {
    for (const [a, b] of layouts[count]) {
      const dot = mesh(pip, gold);
      dot.position
        .copy(normal)
        .multiplyScalar(half - 0.012)
        .addScaledVector(u, a * 0.15)
        .addScaledVector(v, b * 0.15);
      dot.scale
        .set(1, 1, 1)
        .addScaledVector(new THREE.Vector3(Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)), -0.6);
      die.add(dot);
    }
  }
  root.add(die);

  const orbit = new THREE.Group();
  orbit.add(mesh(new THREE.TorusGeometry(0.78, 0.006, 8, 120), gold));
  const moons = [0, Math.PI * 0.8].map((offset) => {
    const moon = mesh(new THREE.SphereGeometry(0.035, 16, 12), gold);
    moon.userData.offset = offset;
    orbit.add(moon);
    return moon;
  });
  orbit.rotation.set(1.2, 0, 0.32);
  orbit.position.y = 0.55;
  root.add(orbit);

  const sparks = [
    [-0.75, 1.05, 0.1],
    [0.8, 0.95, -0.1],
    [0.62, 0.25, 0.3],
    [-0.6, 0.3, -0.2],
  ].map(([x, y, z], index) => {
    const spark = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: kit.glow,
        color: '#f3d58a',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    spark.position.set(x, y, z);
    spark.userData.phase = index * 1.7;
    root.add(spark);
    return spark;
  });

  root.add(contactShadow(kit, 1.5, 1.1, 0.6));

  let spinX = 0.5;
  let spinY = 0.6;
  let orbitAngle = 0;
  return {
    root,
    update(time, dt, hover) {
      spinX += dt * (0.15 + 5 * hover);
      spinY += dt * (0.3 + 3.5 * hover);
      die.rotation.set(spinX, spinY, 0.2);
      die.position.y = 0.55 + Math.sin(time * 1.4) * 0.04 + 0.12 * hover;
      orbitAngle += dt * (0.5 + 2.2 * hover);
      for (const moon of moons) {
        const a = orbitAngle + moon.userData.offset;
        moon.position.set(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0);
      }
      orbit.position.y = die.position.y;
      for (const spark of sparks) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + spark.userData.phase);
        spark.scale.setScalar(0.08 + 0.1 * pulse + 0.08 * hover);
        spark.material.opacity = 0.35 + 0.5 * pulse;
      }
    },
  };
}

// ── About: a cream hardcover with the crest; it turns to face you and opens ──
export function about(kit: Kit): Piece {
  const root = new THREE.Group();
  const book = new THREE.Group();
  const W = 0.84;
  const H = 1.14;
  const T = 0.16;
  const coverArt = paperTexture(kit, 420, 570, (context) => {
    context.strokeStyle = GOLD;
    context.lineWidth = 4;
    context.strokeRect(22, 22, 376, 526);
    context.lineWidth = 1.5;
    context.strokeRect(34, 34, 352, 502);
    context.drawImage(kit.crest, 110, 150, 200, 200);
    context.fillStyle = '#8a6a32';
    context.textAlign = 'center';
    context.font = `500 34px ${SCRIPT_FONT}`;
    context.fillText('Extransload', 210, 420);
    context.font = `500 16px ${SCRIPT_FONT}`;
    context.fillText('ABOUT THE KEEPER', 210, 92);
  });
  const coverFront = paperMaterial(coverArt);
  const cream = new THREE.MeshStandardMaterial({ color: '#e9dcc0', roughness: 0.85 });
  const firstPage = paperMaterial(paperTexture(kit, 400, 540, (context) => ruledLines(context, 400, 540, 90)));

  book.add(mesh(new THREE.BoxGeometry(W - 0.03, H - 0.04, T - 0.04), pageEdge, 0.01, H / 2, 0));
  book.add(mesh(new THREE.BoxGeometry(W, H, 0.02), cream, 0, H / 2, -T / 2 + 0.01));
  book.add(mesh(new THREE.BoxGeometry(0.03, H, T), cream, -W / 2 + 0.015, H / 2, 0));
  book.add(mesh(new THREE.PlaneGeometry(W - 0.06, H - 0.06), firstPage, 0.01, H / 2, (T - 0.04) / 2 + 0.001));

  const hingeGroup = new THREE.Group();
  hingeGroup.position.set(-W / 2, 0, T / 2 - 0.005);
  const frontCover = mesh(
    new THREE.BoxGeometry(W, H, 0.02),
    [cream, cream, cream, cream, coverFront, cream],
    W / 2,
    H / 2,
    0,
  );
  hingeGroup.add(frontCover);
  book.add(hingeGroup);
  root.add(book);

  const stem = new THREE.MeshStandardMaterial({ color: '#7d7448', roughness: 0.7 });
  const leaf = new THREE.MeshStandardMaterial({ color: '#77804f', roughness: 0.6, side: THREE.DoubleSide });
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.05, 0.06, 0, 0.14);
  leafShape.quadraticCurveTo(-0.05, 0.06, 0, 0);
  const leafGeometry = new THREE.ShapeGeometry(leafShape, 8);
  const sprigs = [-1, 1].map((side) => {
    const sprig = new THREE.Group();
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * 0.12, 0.35, 0),
      new THREE.Vector3(side * 0.05, 0.75, 0),
    );
    sprig.add(mesh(new THREE.TubeGeometry(curve, 16, 0.008, 6), stem));
    for (let i = 1; i <= 6; i += 1) {
      const t = i / 7;
      const point = curve.getPoint(t);
      const piece = mesh(leafGeometry, leaf, point.x, point.y, point.z);
      piece.rotation.z = (i % 2 ? 1 : -1) * 0.9 - side * 0.2;
      sprig.add(piece);
    }
    sprig.position.set(side * 0.62, 0, -0.1);
    sprig.rotation.z = -side * 0.15;
    root.add(sprig);
    return sprig;
  });

  root.add(contactShadow(kit, 1.9, 1.2));

  return {
    root,
    update(time, _dt, hover) {
      book.rotation.y = -0.38 * (1 - hover) + Math.sin(time * 0.8) * 0.05;
      book.rotation.x = -0.08 * (1 - hover);
      book.position.y = 0.06 * hover;
      hingeGroup.rotation.y = -1.15 * ease(0.25, 1, hover);
      sprigs.forEach((sprig, index) => {
        sprig.rotation.x = Math.sin(time * 1.2 + index * 2) * 0.05;
      });
    },
  };
}

// ── Guestbook: a lit window on a winter night; hovering clears the fog and draws a heart in it ──
/** A canvas the size of the window's glass, cut into its panes; `pane` draws one pane at a time. */
function paneCanvas(
  columns: number,
  rows: number,
  pane: (context: CanvasRenderingContext2D, width: number, height: number, random: () => number) => void,
) {
  const element = document.createElement('canvas');
  element.width = 512;
  element.height = 576;
  const context = element.getContext('2d')!;
  const width = element.width / columns;
  const height = element.height / rows;
  let seed = 23;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      context.save();
      context.translate(column * width, row * height);
      context.beginPath();
      context.rect(0, 0, width, height);
      context.clip();
      pane(context, width, height, random);
      context.restore();
    }
  }
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Frost creeping in from each pane's frame: clear in the middle, crystalline toward the edges. */
function frostTexture(columns: number, rows: number) {
  return paneCanvas(columns, rows, (context, width, height, random) => {
    context.fillStyle = 'rgb(255 255 255 / 5%)';
    context.fillRect(0, 0, width, height);
    // fog banks along each edge, deepest at the bottom where the cold settles; they pile up in the corners
    for (const [x0, y0, x1, y1, strength] of [
      [0, 0, 0, height * 0.24, 0.7],
      [0, height, 0, height * 0.62, 0.9],
      [0, 0, width * 0.22, 0, 0.65],
      [width, 0, width * 0.78, 0, 0.65],
    ]) {
      const bank = context.createLinearGradient(x0, y0, x1, y1);
      bank.addColorStop(0, `rgb(255 255 255 / ${strength * 100}%)`);
      bank.addColorStop(0.45, `rgb(255 255 255 / ${strength * 30}%)`);
      bank.addColorStop(1, 'rgb(255 255 255 / 0%)');
      context.fillStyle = bank;
      context.fillRect(0, 0, width, height);
    }

    // ice ferns growing out of the corners toward the middle
    context.strokeStyle = 'rgb(255 255 255 / 45%)';
    context.lineCap = 'round';
    const fern = (x: number, y: number, angle: number, length: number, depth: number) => {
      const toX = x + Math.cos(angle) * length;
      const toY = y + Math.sin(angle) * length;
      context.lineWidth = 0.6 + depth * 0.7;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(toX, toY);
      context.stroke();
      if (depth === 0) return;
      for (let i = 1; i <= 3; i += 1) {
        const t = i / 4;
        const side = i % 2 ? 1 : -1;
        fern(x + (toX - x) * t, y + (toY - y) * t, angle + side * (0.7 + random() * 0.4), length * 0.38, depth - 1);
      }
    };
    for (const [cx, cy] of [
      [0, 0],
      [width, 0],
      [0, height],
      [width, height],
    ]) {
      const inward = Math.atan2(height / 2 - cy, width / 2 - cx);
      for (let i = 0; i < 5; i += 1) {
        fern(cx, cy, inward + (random() - 0.5) * 1.5, 30 + random() * 50, 2);
      }
    }

    // fine rime, thicker toward the frame
    context.fillStyle = '#ffffff';
    for (let i = 0; i < 700; i += 1) {
      const x = random() * width;
      const y = random() * height;
      const edge = Math.max(Math.abs(x / width - 0.5), Math.abs(y / height - 0.5)) * 2;
      context.globalAlpha = 0.6 * edge ** 3;
      context.fillRect(x, y, 1.5, 1.5);
    }
    context.globalAlpha = 1;
  });
}

/** The warm room behind the glass: lamplight, and a curtain gathered at each side of the window. */
function roomTexture(columns: number, rows: number) {
  const element = document.createElement('canvas');
  const w = (element.width = 384);
  const h = (element.height = 432);
  const context = element.getContext('2d')!;
  const wall = context.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#9c5a2c');
  wall.addColorStop(1, '#5a2e18');
  context.fillStyle = wall;
  context.fillRect(0, 0, w, h);
  const glow = (x: number, y: number, radius: number, alpha: number) => {
    const light = context.createRadialGradient(x, y, 2, x, y, radius);
    light.addColorStop(0, `rgb(255 232 180 / ${alpha * 100}%)`);
    light.addColorStop(0.35, `rgb(255 190 110 / ${alpha * 70}%)`);
    light.addColorStop(1, 'rgb(255 170 90 / 0%)');
    context.fillStyle = light;
    context.fillRect(0, 0, w, h);
  };
  // a table lamp low on the left, its shade lit from within
  glow(w * 0.32, h * 0.66, w * 0.75, 1);
  glow(w * 0.75, h * 0.3, w * 0.4, 0.45);
  context.fillStyle = '#ffe7b0';
  context.beginPath();
  context.moveTo(w * 0.26, h * 0.6);
  context.lineTo(w * 0.38, h * 0.6);
  context.lineTo(w * 0.41, h * 0.7);
  context.lineTo(w * 0.23, h * 0.7);
  context.fill();
  context.fillStyle = 'rgb(60 28 14 / 85%)';
  context.fillRect(w * 0.315, h * 0.7, w * 0.01, h * 0.12);
  context.fillRect(w * 0.12, h * 0.82, w * 0.4, h * 0.02);

  // a string of fairy lights sagging across the top
  const lights = new THREE.QuadraticBezierCurve(
    new THREE.Vector2(w * 0.08, h * 0.08),
    new THREE.Vector2(w * 0.5, h * 0.3),
    new THREE.Vector2(w * 0.92, h * 0.08),
  );
  context.strokeStyle = 'rgb(50 22 10 / 60%)';
  context.lineWidth = 1.5;
  context.beginPath();
  for (const [index, point] of lights.getPoints(24).entries()) context[index ? 'lineTo' : 'moveTo'](point.x, point.y);
  context.stroke();
  for (const [index, point] of lights.getPoints(11).entries()) {
    if (index === 0 || index === 11) continue;
    glow(point.x, point.y + 4, 16, 0.9);
    context.fillStyle = index % 2 ? '#fff1c8' : '#ffc77a';
    context.beginPath();
    context.arc(point.x, point.y + 4, 3.2, 0, Math.PI * 2);
    context.fill();
  }

  for (const side of [0, 1]) {
    const x = side ? w : 0;
    const drape = context.createLinearGradient(x, 0, side ? w * 0.76 : w * 0.24, 0);
    drape.addColorStop(0, 'rgb(70 30 20 / 90%)');
    drape.addColorStop(1, 'rgb(70 30 20 / 0%)');
    context.fillStyle = drape;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(side ? w * 0.8 : w * 0.2, 0);
    context.quadraticCurveTo(side ? w * 0.92 : w * 0.08, h * 0.52, side ? w * 0.84 : w * 0.16, h);
    context.lineTo(x, h);
    context.fill();
  }
  // the panes' bars cast soft shadows into the light
  context.fillStyle = 'rgb(60 25 10 / 18%)';
  for (let i = 1; i < columns; i += 1) context.fillRect((w * i) / columns - 6, 0, 12, h);
  for (let i = 1; i < rows; i += 1) context.fillRect(0, (h * i) / rows - 6, w, 12);
  const texture = new THREE.CanvasTexture(element);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function guestbook(kit: Kit): Piece {
  const root = new THREE.Group();
  const sash = new THREE.Group();
  const W = 1.36;
  const H = 1.56;
  const BAR = 0.09;
  const MULLION = 0.045;
  const DEPTH = 0.12;
  const glassW = W - BAR * 2;
  const glassH = H - BAR * 2;

  const paint = new THREE.MeshStandardMaterial({ color: '#5d6e80', roughness: 0.6 });
  const snow = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.95 });
  const ice = new THREE.MeshStandardMaterial({
    color: '#cfe2f1',
    roughness: 0.12,
    transparent: true,
    opacity: 0.85,
  });

  const bar = (width: number, height: number, x: number, y: number) =>
    sash.add(mesh(new RoundedBoxGeometry(width, height, DEPTH, 2, 0.014), paint, x, y, 0));
  bar(BAR, H, -(W - BAR) / 2, H / 2);
  bar(BAR, H, (W - BAR) / 2, H / 2);
  bar(W, BAR, 0, H - BAR / 2);
  bar(W, BAR, 0, BAR / 2);
  sash.add(mesh(new THREE.BoxGeometry(MULLION, glassH, DEPTH * 0.7), paint, 0, H / 2, 0));
  sash.add(mesh(new THREE.BoxGeometry(glassW, MULLION, DEPTH * 0.7), paint, 0, H / 2, 0));

  const room = new THREE.MeshBasicMaterial({ map: roomTexture(2, 2) });
  sash.add(mesh(new THREE.PlaneGeometry(glassW, glassH), room, 0, H / 2, -0.04));
  const frost = new THREE.MeshBasicMaterial({
    map: frostTexture(2, 2),
    color: '#dce8f2',
    transparent: true,
    depthWrite: false,
  });
  sash.add(mesh(new THREE.PlaneGeometry(glassW, glassH), frost, 0, H / 2, 0.004));

  // A heart wiped into the fog of the upper-right pane, traced from its top dip around.
  const heartPoints = Array.from({ length: 64 }, (_, i) => {
    const t = (i / 64) * Math.PI * 2;
    return new THREE.Vector3(
      Math.sin(t) ** 3 * 0.11,
      (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.0068,
      0,
    );
  });
  const HEART_SEGMENTS = 120;
  const HEART_RADIAL = 6;
  const heartGeometry = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(heartPoints, true),
    HEART_SEGMENTS,
    0.011,
    HEART_RADIAL,
    true,
  );
  const heartMaterial = new THREE.MeshBasicMaterial({
    color: '#ffd9a2',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const heart = mesh(heartGeometry, heartMaterial, glassW / 4 + MULLION / 4, H * 0.64, 0.012);
  heart.renderOrder = 1;
  sash.add(heart);

  // The sill, its snow and a few icicles under it; snow along the head too.
  const SILL_W = W + 0.2;
  sash.add(mesh(new RoundedBoxGeometry(SILL_W, 0.06, 0.3, 2, 0.015), paint, 0, -0.03, 0.09));
  const drift = (length: number, radius: number, x: number, y: number, z: number, depth: number) => {
    const piece = mesh(new THREE.CapsuleGeometry(radius, length, 4, 12), snow, x, y, z);
    piece.rotation.z = Math.PI / 2;
    piece.scale.set(0.55, 1, depth);
    sash.add(piece);
  };
  drift(SILL_W - 0.14, 0.06, 0, 0.012, 0.1, 2.1);
  drift(W - 0.06, 0.035, 0, H + 0.008, 0.01, 1.6);
  for (const [x, radius, z] of [
    [-0.58, 0.085, 0.05],
    [-0.42, 0.06, 0.12],
    [0.18, 0.055, 0.14],
    [0.52, 0.07, 0.07],
  ]) {
    const lump = mesh(new THREE.SphereGeometry(radius, 14, 10), snow, x, 0.02, z);
    lump.scale.y = 0.6;
    sash.add(lump);
  }
  for (const [x, length] of [
    [-0.5, 0.11],
    [-0.38, 0.06],
    [-0.12, 0.09],
    [0.24, 0.05],
    [0.46, 0.12],
    [0.6, 0.07],
  ]) {
    const icicle = mesh(new THREE.ConeGeometry(0.014, length, 6), ice, x, -0.06 - length / 2, 0.22);
    icicle.rotation.x = Math.PI;
    sash.add(icicle);
  }

  // Lamplight spilling out: a halo around the window and a warm light on the sill's snow.
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: kit.glow,
      color: '#ffad55',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.position.set(0, H / 2, -0.25);
  halo.scale.set(W * 1.7, H * 1.55, 1);
  const spill = new THREE.PointLight('#ffb766', 2.5, 5, 1.6);
  spill.position.set(0, H * 0.45, 0.7);
  sash.add(halo, spill);
  root.add(sash);

  return {
    root,
    update(time, _dt, hover) {
      sash.rotation.y = -0.24 * (1 - hover) + Math.sin(time * 0.5) * 0.03;
      sash.rotation.x = -0.05 * (1 - hover);
      sash.position.y = Math.sin(time * 0.8) * 0.015;
      const flicker = Math.sin(time * 2.3) * 0.02 + Math.sin(time * 5.1) * 0.015;
      room.color.setScalar(0.9 + 0.25 * hover + flicker);
      halo.material.opacity = 0.3 + 0.25 * hover + flicker;
      spill.intensity = 2.5 + 1.5 * hover;
      frost.opacity = 1 - 0.35 * ease(0, 0.6, hover);
      const traced = Math.floor(ease(0.25, 1, hover) * HEART_SEGMENTS);
      heartGeometry.setDrawRange(0, traced * HEART_RADIAL * 6);
      heart.visible = traced > 0;
    },
  };
}

// ── Crest: the site's crest struck on a gold medallion that sways and now and then turns over ──
export function medallion(kit: Kit): Piece {
  const root = new THREE.Group();
  const coin = new THREE.Group();
  const face = new THREE.Texture(kit.crest);
  face.colorSpace = THREE.SRGBColorSpace;
  face.anisotropy = 4;
  // The cylinder cap's UVs run sideways; turn the crest upright on the face.
  face.center.set(0.5, 0.5);
  face.rotation = Math.PI / 2;
  face.needsUpdate = true;
  const struck = new THREE.MeshStandardMaterial({ map: face, metalness: 0.55, roughness: 0.38 });
  const disc = mesh(new THREE.CylinderGeometry(1, 1, 0.12, 96), [gold, struck, struck]);
  disc.rotation.x = Math.PI / 2;
  coin.add(disc, mesh(new THREE.TorusGeometry(1, 0.06, 16, 96), gold));
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: kit.glow,
      color: '#e8c070',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glow.position.z = -0.4;
  glow.scale.setScalar(3.4);
  root.add(glow, coin);

  return {
    root,
    update(time) {
      const turn = ease(7.8, 9, time % 9) * Math.PI * 2;
      coin.rotation.y = Math.sin(time * 0.7) * 0.35 + turn;
      coin.position.y = Math.sin(time * 1.1) * 0.04;
    },
  };
}
