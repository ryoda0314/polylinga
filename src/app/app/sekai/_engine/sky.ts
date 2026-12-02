import * as THREE from "three";
import { random } from "./style";

// The sky around the island: a dome that is dawn, day, dusk or night, with the sun (or the moon) in it and stars at
// night, and a sea of clouds below the island's rim, drifting.

const vertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // always at the back
}
`;

const fragment = /* glsl */ `
uniform vec3 top;
uniform vec3 horizon;
uniform vec3 bottom;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float night;
uniform float time;
varying vec3 vDir;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0
    ? mix(horizon, top, pow(smoothstep(0.0, 1.0, h), 0.55))
    : mix(horizon, bottom, smoothstep(0.0, -0.35, h));
  vec3 s = normalize(sunDir);
  float a = max(dot(d, s), 0.0);
  // The disc, and its glow.
  float disc = smoothstep(0.9993 - night * 0.0003, 0.99965 - night * 0.0003, a);
  col += sunColor * (disc * (2.2 - night * 1.2) + pow(a, 14.0) * 0.22 + pow(a, 3.0) * 0.06 * (1.0 - night));
  // Stars, only at night and only above the horizon.
  if (night > 0.01) {
    vec3 p = floor(d * 260.0);
    float n = hash(p);
    float star = step(0.9972, n) * smoothstep(0.02, 0.25, h);
    float twinkle = 0.65 + 0.35 * sin(time * 1.7 + n * 90.0);
    col += vec3(0.95, 0.97, 1.0) * star * twinkle * night * 1.3;
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

export type SkyColors = { top: THREE.Color; horizon: THREE.Color; bottom: THREE.Color; sun: THREE.Color };

export class Sky {
  readonly dome: THREE.Mesh;
  private readonly uniforms: {
    top: { value: THREE.Color };
    horizon: { value: THREE.Color };
    bottom: { value: THREE.Color };
    sunDir: { value: THREE.Vector3 };
    sunColor: { value: THREE.Color };
    night: { value: number };
    time: { value: number };
  };

  constructor() {
    this.uniforms = {
      top: { value: new THREE.Color() },
      horizon: { value: new THREE.Color() },
      bottom: { value: new THREE.Color() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunColor: { value: new THREE.Color() },
      night: { value: 0 },
      time: { value: 0 },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(400, 48, 24),
      new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: vertex, fragmentShader: fragment, side: THREE.BackSide, depthWrite: false }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
  }

  set(c: SkyColors, sunDir: THREE.Vector3, night: number) {
    this.uniforms.top.value.copy(c.top);
    this.uniforms.horizon.value.copy(c.horizon);
    this.uniforms.bottom.value.copy(c.bottom);
    this.uniforms.sunColor.value.copy(c.sun);
    this.uniforms.sunDir.value.copy(sunDir);
    this.uniforms.night.value = night;
  }

  /** The dome follows the eye, so it is never reached. */
  update(eye: THREE.Vector3, time: number) {
    this.dome.position.copy(eye);
    this.uniforms.time.value = time;
  }
}

/** Puffs of cloud: a sea below the island's rim, and a few higher up, each drifting slowly. */
export function clouds(m: THREE.Material, center: THREE.Vector3): { group: THREE.Group; drift: { o: THREE.Object3D; speed: number; span: number }[] } {
  const g = new THREE.Group();
  const drift: { o: THREE.Object3D; speed: number; span: number }[] = [];
  const rnd = random(77);
  const puff = (seed: number, size: number) => {
    const c = new THREE.Group();
    const r = random(seed);
    const n = 4 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const s = size * (0.6 + r() * 0.6);
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 2), m);
      b.position.set((i - n / 2) * size * 0.85, (r() - 0.3) * size * 0.5, (r() - 0.5) * size);
      b.scale.y = 0.7;
      c.add(b);
    }
    return c;
  };
  // The sea: a wide ring under the island.
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2;
    const dist = 26 + rnd() * 70;
    const c = puff(i + 1, 2.2 + rnd() * 2.8);
    c.position.set(center.x + Math.cos(a) * dist * 1.25, -5 - rnd() * 6, center.z + Math.sin(a) * dist);
    g.add(c);
    drift.push({ o: c, speed: 0.15 + rnd() * 0.25, span: 120 });
  }
  // Under the island itself, softer.
  for (let i = 0; i < 18; i++) {
    const c = puff(200 + i, 2.5 + rnd() * 2);
    c.position.set(center.x + (rnd() - 0.5) * 50, -6 - rnd() * 4, center.z + (rnd() - 0.5) * 22);
    g.add(c);
    drift.push({ o: c, speed: 0.1 + rnd() * 0.15, span: 120 });
  }
  // A few high in the sky.
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2;
    const dist = 60 + rnd() * 90;
    const c = puff(400 + i, 4 + rnd() * 4);
    c.position.set(center.x + Math.cos(a) * dist, 26 + rnd() * 26, center.z + Math.sin(a) * dist);
    g.add(c);
    drift.push({ o: c, speed: 0.4 + rnd() * 0.5, span: 260 });
  }
  return { group: g, drift };
}
