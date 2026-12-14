import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { AvatarMotion } from './petal-avatar';

const IVORY = 0xf1ece2;
const NAVY = 0x304859;
const NAVY_DEEP = 0x182d3a;
const GOLD = 0xe4bd77;
const MINT = 0x7fe7d8;
const VISOR = 0x0c1a22;

const BLEND_SECONDS = 0.4;
const TAU = Math.PI * 2;

const POSE_KEYS = [
  'hover',
  'bodyYaw',
  'torsoPitch',
  'torsoRoll',
  'headYaw',
  'headPitch',
  'headRoll',
  'leftRaise',
  'leftForward',
  'leftElbowOut',
  'leftElbowBend',
  'rightRaise',
  'rightForward',
  'rightElbowOut',
  'rightElbowBend',
  'antennaPitch',
  'antennaRoll',
  'eyeOpen',
  'happy',
  'eyeTilt',
  'eyeShift',
  'mouth',
  'eyeGlow',
  'chestGlow',
  'antennaGlow',
  'antennaGold',
  'ringGlow',
] as const;

type PoseKey = (typeof POSE_KEYS)[number];
type Pose = Record<PoseKey, number>;

function createPose(): Pose {
  return Object.fromEntries(POSE_KEYS.map((key) => [key, 0])) as Pose;
}

function easeInOut(x: number) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Eye openness for a blink that recurs every `period` seconds (1 = open). */
function blink(t: number, period: number) {
  const phase = t % period;
  return phase < 0.16 ? 1 - Math.sin((Math.PI * phase) / 0.16) * 0.95 : 1;
}

export class RobotAvatar {
  readonly root = new THREE.Group();
  motion: AvatarMotion = 'idle';

  private elapsed = 0;
  private blend = 1;
  private readonly from = createPose();
  private readonly target = createPose();
  private readonly pose = createPose();

  private readonly body = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly antenna = new THREE.Group();
  private readonly leftShoulder = new THREE.Group();
  private readonly rightShoulder = new THREE.Group();
  private readonly leftElbow = new THREE.Group();
  private readonly rightElbow = new THREE.Group();
  private readonly eyes: THREE.Mesh[] = [];
  private readonly happyEyes: THREE.Mesh[] = [];
  private readonly mouth: THREE.Mesh;

  private readonly eyeMaterial: THREE.MeshStandardMaterial;
  private readonly chestMaterial: THREE.MeshStandardMaterial;
  private readonly antennaMaterial: THREE.MeshStandardMaterial;
  private readonly ringMaterial: THREE.MeshStandardMaterial;
  private readonly mint = new THREE.Color(MINT);
  private readonly gold = new THREE.Color(GOLD);

  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor() {
    const geometry = <T extends THREE.BufferGeometry>(value: T) => {
      this.geometries.push(value);
      return value;
    };
    const material = <T extends THREE.Material>(value: T) => {
      this.materials.push(value);
      return value;
    };
    const glow = () =>
      material(new THREE.MeshStandardMaterial({ color: MINT, emissive: MINT, emissiveIntensity: 1, roughness: 0.3 }));

    const shell = material(
      new THREE.MeshPhysicalMaterial({ color: IVORY, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    );
    const navy = material(
      new THREE.MeshPhysicalMaterial({ color: NAVY, roughness: 0.45, metalness: 0.25, clearcoat: 0.3 }),
    );
    const navyDeep = material(new THREE.MeshStandardMaterial({ color: NAVY_DEEP, roughness: 0.5, metalness: 0.3 }));
    const goldMetal = material(new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.3, metalness: 0.65 }));
    const visor = material(
      new THREE.MeshPhysicalMaterial({
        color: VISOR,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
      }),
    );
    this.eyeMaterial = glow();
    this.chestMaterial = glow();
    this.antennaMaterial = glow();
    this.ringMaterial = glow();

    const jointSphere = geometry(new THREE.SphereGeometry(1, 20, 14));
    const add = (
      parent: THREE.Object3D,
      shape: THREE.BufferGeometry,
      surface: THREE.Material,
      position: [number, number, number],
      scale = 1,
    ) => {
      const mesh = new THREE.Mesh(shape, surface);
      mesh.castShadow = true;
      mesh.position.set(...position);
      mesh.scale.setScalar(scale);
      parent.add(mesh);
      return mesh;
    };

    // Hover pod: glowing thruster ring, tapered navy base, gold rim.
    this.root.add(this.body);
    const ring = add(this.body, geometry(new THREE.TorusGeometry(0.22, 0.04, 10, 32)), this.ringMaterial, [0, 0.12, 0]);
    ring.rotation.x = Math.PI / 2;
    add(this.body, geometry(new THREE.CylinderGeometry(0.4, 0.27, 0.34, 32)), navy, [0, 0.3, 0]);
    const rim = add(this.body, geometry(new THREE.TorusGeometry(0.4, 0.035, 10, 40)), goldMetal, [0, 0.47, 0]);
    rim.rotation.x = Math.PI / 2;

    // Torso pivots at the waist so it can lean and sway.
    this.torso.position.y = 0.5;
    this.body.add(this.torso);
    const joint = geometry(new THREE.CylinderGeometry(1, 1, 1, 24));
    const waist = add(this.torso, joint, navyDeep, [0, 0.08, 0]);
    waist.scale.set(0.2, 0.16, 0.2);
    add(this.torso, geometry(new RoundedBoxGeometry(1, 0.86, 0.7, 4, 0.22)), shell, [0, 0.55, 0]);
    add(this.torso, geometry(new RoundedBoxGeometry(0.46, 0.3, 0.08, 3, 0.04)), navy, [0, 0.6, 0.33]);
    const chestLight = add(this.torso, joint, this.chestMaterial, [0, 0.6, 0.37]);
    chestLight.scale.set(0.07, 0.03, 0.07);
    chestLight.rotation.x = Math.PI / 2;
    add(this.torso, geometry(new THREE.TorusGeometry(0.09, 0.018, 8, 28)), goldMetal, [0, 0.6, 0.38]);

    // Arms: gold shoulder ball, ivory upper arm, navy forearm, gold cuff, ivory hand.
    const upperArm = geometry(new THREE.CapsuleGeometry(0.085, 0.22, 6, 14));
    const forearm = geometry(new THREE.CapsuleGeometry(0.075, 0.2, 6, 14));
    const cuff = geometry(new THREE.TorusGeometry(0.08, 0.025, 8, 24));
    for (const [shoulder, elbow, side] of [
      [this.leftShoulder, this.leftElbow, 1],
      [this.rightShoulder, this.rightElbow, -1],
    ] as const) {
      shoulder.position.set(0.58 * side, 0.82, 0);
      this.torso.add(shoulder);
      add(shoulder, jointSphere, goldMetal, [0, 0, 0], 0.14);
      add(shoulder, upperArm, shell, [0, -0.2, 0]);
      elbow.position.y = -0.4;
      shoulder.add(elbow);
      add(elbow, forearm, navy, [0, -0.15, 0]);
      add(elbow, cuff, goldMetal, [0, -0.3, 0]).rotation.x = Math.PI / 2;
      add(elbow, jointSphere, shell, [0, -0.41, 0], 0.11);
    }

    // Head on a short neck: ivory shell, glossy dark visor, glowing face, gold ear pods.
    const neck = add(this.torso, joint, navyDeep, [0, 1, 0]);
    neck.scale.set(0.12, 0.14, 0.12);
    this.head.position.y = 1.02;
    this.torso.add(this.head);
    add(this.head, geometry(new RoundedBoxGeometry(0.96, 0.72, 0.76, 4, 0.24)), shell, [0, 0.4, 0]);
    add(this.head, geometry(new RoundedBoxGeometry(0.78, 0.46, 0.14, 3, 0.07)), visor, [0, 0.4, 0.33]);
    const eye = geometry(new THREE.CapsuleGeometry(0.055, 0.09, 6, 14));
    const arc = geometry(new THREE.TorusGeometry(0.075, 0.022, 8, 20, Math.PI));
    for (const side of [1, -1]) {
      const open = add(this.head, eye, this.eyeMaterial, [0.17 * side, 0.44, 0.405]);
      open.scale.z = 0.35;
      this.eyes.push(open);
      const happy = add(this.head, arc, this.eyeMaterial, [0.17 * side, 0.41, 0.405]);
      this.happyEyes.push(happy);
    }
    this.mouth = add(
      this.head,
      geometry(new THREE.TorusGeometry(0.07, 0.016, 8, 20, Math.PI)),
      this.eyeMaterial,
      [0, 0.3, 0.405],
    );
    this.mouth.rotation.z = Math.PI;
    const earPod = geometry(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 24));
    for (const side of [1, -1]) {
      add(this.head, earPod, goldMetal, [0.49 * side, 0.4, 0]).rotation.z = Math.PI / 2;
    }

    // Antenna with a pulsing tip.
    this.antenna.position.y = 0.76;
    this.head.add(this.antenna);
    const socket = add(this.antenna, joint, navyDeep, [0, 0.02, 0]);
    socket.scale.set(0.07, 0.06, 0.07);
    add(this.antenna, geometry(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 10)), goldMetal, [0, 0.17, 0]);
    add(this.antenna, jointSphere, this.antennaMaterial, [0, 0.34, 0], 0.075);

    this.update(0);
  }

  play(motion: AvatarMotion) {
    if (motion === this.motion) return;
    this.motion = motion;
    this.elapsed = 0;
    this.blend = 0;
    Object.assign(this.from, this.pose);
  }

  update(delta: number) {
    this.elapsed += delta;
    this.blend = Math.min(1, this.blend + delta / BLEND_SECONDS);
    const target = this.target;
    if (this.motion === 'win') this.poseWin(target, this.elapsed);
    else if (this.motion === 'lose') this.poseLose(target, this.elapsed);
    else this.poseIdle(target, this.elapsed);

    const pose = this.pose;
    const weight = easeInOut(this.blend);
    for (const key of POSE_KEYS) {
      const from = this.from[key];
      let change = target[key] - from;
      // Yaw is an angle: blend along the shortest arc so a finished spin (2π) does not unwind.
      if (key === 'bodyYaw') change -= TAU * Math.round(change / TAU);
      pose[key] = weight >= 1 ? target[key] : from + change * weight;
    }
    this.apply(pose);
  }

  dispose() {
    for (const value of this.geometries) value.dispose();
    for (const value of this.materials) value.dispose();
  }

  private poseIdle(p: Pose, t: number) {
    const scan = Math.tanh(2 * Math.sin(t * 0.45)) / Math.tanh(2);
    p.hover = 0.035 + Math.sin(t * 1.8) * 0.035;
    p.bodyYaw = Math.sin(t * 0.3) * 0.05;
    p.torsoPitch = Math.sin(t * 1.8 + 0.6) * 0.02;
    p.torsoRoll = Math.sin(t * 0.8) * 0.04;
    p.headYaw = scan * 0.42;
    p.headPitch = Math.sin(t * 0.9) * 0.04;
    p.headRoll = -scan * 0.05;
    p.leftRaise = 0.12 + Math.sin(t * 1.3) * 0.03;
    p.leftForward = 0.05 + Math.sin(t * 1.6) * 0.08;
    p.leftElbowOut = 0;
    p.leftElbowBend = 0.3 + Math.sin(t * 1.6 + 0.5) * 0.06;
    p.rightRaise = 0.12 + Math.sin(t * 1.3 + 1) * 0.03;
    p.rightForward = 0.05 + Math.sin(t * 1.6 + Math.PI) * 0.08;
    p.rightElbowOut = 0;
    p.rightElbowBend = 0.3 + Math.sin(t * 1.6 + Math.PI + 0.5) * 0.06;
    p.antennaPitch = Math.sin(t * 1.8 - 0.8) * 0.06;
    p.antennaRoll = Math.sin(t * 2.1) * 0.08;
    p.eyeOpen = blink(t + 2.2, 3.6) * blink(t + 0.9, 7.9);
    p.happy = 0;
    p.eyeTilt = 0;
    p.eyeShift = Math.tanh(2 * Math.sin(t * 0.45 + 0.5)) * 0.025;
    p.mouth = 0.6;
    p.eyeGlow = 1.6;
    p.chestGlow = 1.2 + Math.sin(t * 1.5) * 0.4;
    p.antennaGlow = 1 + (0.5 + 0.5 * Math.sin(t * 2.5)) * 1.2;
    p.antennaGold = 0;
    p.ringGlow = 1 + Math.sin(t * 1.8) * 0.25;
  }

  private poseWin(p: Pose, t: number) {
    const hop = Math.abs(Math.sin((t * Math.PI) / 0.62));
    const spinPhase = t % 3.6;
    const wave = t * 11;
    p.hover = 0.02 + hop * 0.24;
    p.bodyYaw = spinPhase > 2.7 ? TAU * easeInOut((spinPhase - 2.7) / 0.9) : 0;
    p.torsoPitch = -0.06 + (1 - hop) * 0.05;
    p.torsoRoll = Math.sin(t * 5) * 0.08;
    p.headYaw = Math.sin(t * 3) * 0.15;
    p.headPitch = -0.14;
    p.headRoll = Math.sin(t * 2.6) * 0.22;
    p.leftRaise = 2.55 + Math.sin(wave) * 0.12;
    p.leftForward = -0.25;
    p.leftElbowOut = 0.1 + Math.sin(wave + 0.6) * 0.4;
    p.leftElbowBend = 0.1;
    p.rightRaise = 2.55 + Math.sin(wave + Math.PI) * 0.12;
    p.rightForward = -0.25;
    p.rightElbowOut = 0.1 + Math.sin(wave + Math.PI + 0.6) * 0.4;
    p.rightElbowBend = 0.1;
    p.antennaPitch = -0.1 + hop * 0.15;
    p.antennaRoll = Math.sin(t * 9) * 0.25;
    p.eyeOpen = 1;
    p.happy = 1;
    p.eyeTilt = 0;
    p.eyeShift = 0;
    p.mouth = 1.35;
    p.eyeGlow = 2.4 + Math.sin(t * 6) * 0.4;
    p.chestGlow = 2.2 + Math.sin(t * 8) * 0.8;
    const flash = Math.sin(t * 12) > 0;
    p.antennaGlow = flash ? 3 : 0.5;
    p.antennaGold = flash ? 1 : 0;
    p.ringGlow = 1.6 + hop * 1.2;
  }

  private poseLose(p: Pose, t: number) {
    const phase = (t % 4.2) / 4.2;
    const sigh = Math.pow(Math.sin(Math.PI * Math.min(phase / 0.55, 1)), 2);
    const flickering = phase > 0.72 && phase < 0.82 && Math.sin(t * 60) > 0.2;
    p.hover = 0.01 + sigh * 0.03;
    p.bodyYaw = 0;
    p.torsoPitch = 0.32 - sigh * 0.1;
    p.torsoRoll = Math.sin(t * 0.5) * 0.03;
    p.headYaw = Math.sin(t * 0.35) * 0.12;
    p.headPitch = 0.45 - sigh * 0.15;
    p.headRoll = 0.08 + Math.sin(t * 0.35) * 0.04;
    p.leftRaise = 0.06 + sigh * 0.05;
    p.leftForward = -0.26 + sigh * 0.06;
    p.leftElbowOut = 0;
    p.leftElbowBend = 0.06;
    p.rightRaise = 0.06 + sigh * 0.05;
    p.rightForward = -0.26 + sigh * 0.06;
    p.rightElbowOut = 0;
    p.rightElbowBend = 0.06;
    p.antennaPitch = 0.35 - sigh * 0.12;
    p.antennaRoll = Math.sin(t * 0.7) * 0.06;
    p.eyeOpen = 0.45 * blink(t + 1.5, 5.3) + sigh * 0.15;
    p.happy = 0;
    p.eyeTilt = 0.35;
    p.eyeShift = 0;
    p.mouth = -0.7;
    p.eyeGlow = flickering ? 0.12 : 0.45;
    p.chestGlow = 0.35 + sigh * 0.15;
    p.antennaGlow = 0.25;
    p.antennaGold = 0;
    p.ringGlow = 0.3 + sigh * 0.1;
  }

  private apply(p: Pose) {
    this.body.position.y = p.hover;
    this.body.rotation.y = p.bodyYaw;
    this.torso.rotation.set(p.torsoPitch, 0, p.torsoRoll);
    this.head.rotation.set(p.headPitch, p.headYaw, p.headRoll, 'YXZ');
    this.antenna.rotation.set(p.antennaPitch, 0, p.antennaRoll);

    this.leftShoulder.rotation.set(-p.leftForward, 0, p.leftRaise);
    this.leftElbow.rotation.set(-p.leftElbowBend, 0, p.leftElbowOut);
    this.rightShoulder.rotation.set(-p.rightForward, 0, -p.rightRaise);
    this.rightElbow.rotation.set(-p.rightElbowBend, 0, -p.rightElbowOut);

    const open = Math.max(0, 1 - p.happy) * Math.max(0.05, p.eyeOpen);
    for (let index = 0; index < 2; index += 1) {
      const side = index === 0 ? 1 : -1;
      const eye = this.eyes[index];
      eye.visible = open > 0.01;
      eye.scale.x = open > 0.01 ? 1 : 0;
      eye.scale.y = open;
      eye.position.x = 0.17 * side + p.eyeShift;
      eye.rotation.z = p.eyeTilt * side;
      const happy = this.happyEyes[index];
      happy.visible = p.happy > 0.01;
      happy.scale.setScalar(Math.max(0.01, p.happy));
    }
    this.mouth.scale.y = p.mouth;

    this.eyeMaterial.emissiveIntensity = p.eyeGlow;
    this.chestMaterial.emissiveIntensity = p.chestGlow;
    this.ringMaterial.emissiveIntensity = p.ringGlow;
    this.antennaMaterial.emissiveIntensity = p.antennaGlow;
    this.antennaMaterial.emissive.lerpColors(this.mint, this.gold, p.antennaGold);
    this.antennaMaterial.color.copy(this.antennaMaterial.emissive);
  }
}
