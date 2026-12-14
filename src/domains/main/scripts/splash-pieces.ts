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

// ── Guestbook: an envelope whose flap opens before the letter rises ──
export function guestbook(kit: Kit): Piece {
  const root = new THREE.Group();
  const envelope = new THREE.Group();
  envelope.rotation.set(-0.3, -0.22, 0);
  const W = 1.3;
  const H = 0.8;
  const kraft = paperMaterial(
    paperTexture(kit, 512, 320, (context) => {
      context.fillStyle = 'rgb(180 150 100 / 25%)';
      context.fillRect(0, 0, 512, 320);
    }),
  );
  const letterMaterial = paperMaterial(
    paperTexture(kit, 480, 300, (context) => {
      context.fillStyle = INK;
      context.font = `italic 500 38px ${SCRIPT_FONT}`;
      context.fillText('Dear visitor,', 36, 62);
      ruledLines(context, 480, 300, 110);
    }),
  );

  envelope.add(mesh(new THREE.BoxGeometry(W, H, 0.012), kraft, 0, H / 2, 0));
  const letter = mesh(new THREE.BoxGeometry(W - 0.12, H - 0.08, 0.004), letterMaterial, 0, H / 2, 0.012);
  envelope.add(letter);

  const pocketShape = new THREE.Shape();
  pocketShape.moveTo(-W / 2, 0);
  pocketShape.lineTo(W / 2, 0);
  pocketShape.lineTo(W / 2, H * 0.72);
  pocketShape.lineTo(0, H * 0.36);
  pocketShape.lineTo(-W / 2, H * 0.72);
  pocketShape.closePath();
  const pocketGeometry = new THREE.ShapeGeometry(pocketShape);
  const uv = pocketGeometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, (uv.getX(i) + W / 2) / W, uv.getY(i) / H);
  const pocketMaterial = kraft.clone();
  pocketMaterial.color.set('#efe3c8');
  envelope.add(mesh(pocketGeometry, pocketMaterial, 0, 0, 0.022));

  const flapShape = new THREE.Shape();
  flapShape.moveTo(-W / 2, 0);
  flapShape.lineTo(W / 2, 0);
  flapShape.lineTo(0, -H * 0.55);
  flapShape.closePath();
  const flapGeometry = new THREE.ShapeGeometry(flapShape);
  const flapUv = flapGeometry.attributes.uv;
  for (let i = 0; i < flapUv.count; i += 1) flapUv.setXY(i, (flapUv.getX(i) + W / 2) / W, 1 + flapUv.getY(i) / H);
  const flap = new THREE.Group();
  flap.position.set(0, H, 0.026);
  const flapMaterial = kraft.clone();
  flapMaterial.color.set('#e2d2ad');
  flap.add(mesh(flapGeometry, flapMaterial));
  const seal = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 32), gold, 0, -H * 0.47, 0.012);
  seal.rotation.x = Math.PI / 2;
  const sealRing = mesh(new THREE.TorusGeometry(0.05, 0.007, 8, 32), gold, 0, -H * 0.47, 0.024);
  flap.add(seal, sealRing);
  envelope.add(flap);
  root.add(envelope);

  root.add(contactShadow(kit, 2, 1.1));

  return {
    root,
    update(time, _dt, hover) {
      flap.rotation.x = -Math.PI * 1.12 * ease(0, 0.55, hover);
      letter.position.y = H / 2 + 0.5 * ease(0.45, 1, hover) + Math.sin(time * 1.8) * 0.012 * hover;
      envelope.position.y = Math.sin(time * 1.1) * 0.02;
      envelope.rotation.z = Math.sin(time * 0.7) * 0.02;
      envelope.rotation.y = -0.22 * (1 - hover);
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
