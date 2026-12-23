import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";


// ---------------------------------------------------------------------------
// Exhaust plume: two glowing cones that point out of the engine (model -X).
// Rendered inside the rocket's oriented group, sized in world units.
// ---------------------------------------------------------------------------

const plumeVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const plumeFragment = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uHot;
  uniform vec3 uCool;
  uniform float uFalloff;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float t = 1.0 - vUv.y;                       // 0 at the nozzle, 1 at the tip
    float edge = pow(abs(dot(vNormal, vView)), 1.4);
    float flicker = 0.82 + 0.18 * sin(uTime * 47.0 + t * 18.0) * sin(uTime * 31.0 - t * 7.0);
    float a = pow(1.0 - t, uFalloff) * edge * uIntensity * flicker;
    vec3 color = mix(uHot, uCool, smoothstep(0.0, 0.7, t));
    gl_FragColor = vec4(color, a);
  }
`;

function makePlumeMaterial(hot, cool, falloff) {
  return new THREE.ShaderMaterial({
    vertexShader: plumeVertex,
    fragmentShader: plumeFragment,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uHot: { value: new THREE.Color(hot) },
      uCool: { value: new THREE.Color(cool) },
      uFalloff: { value: falloff },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// Cone of height 1 hanging down from the origin (the nozzle).
function makePlumeGeometry(topRadius, bottomRadius) {
  const g = new THREE.CylinderGeometry(topRadius, bottomRadius, 1, 32, 1, true);
  g.translate(0, -0.5, 0);
  return g;
}

export function Plume({ flight, radius }) {
  const lengthRef = useRef();
  const outer = useMemo(() => makePlumeMaterial("#fff3c4", "#ff7a1a", 1.3), []);
  const core = useMemo(() => makePlumeMaterial("#ffffff", "#ffd27a", 2.2), []);
  const outerGeo = useMemo(() => makePlumeGeometry(0.11, 0.32), []);
  const coreGeo = useMemo(() => makePlumeGeometry(0.06, 0.14), []);
  const light = useRef();
  const outerMesh = useRef();
  const coreMesh = useRef();

  useFrame(({ clock }) => {
    const s = flight.current;
    const g = lengthRef.current;
    if (!g || !outerMesh.current || !coreMesh.current) return;
    const on = s.throttle > 0.001;
    g.visible = on;
    if (light.current) light.current.intensity = s.throttle * 8 * radius * radius;
    if (!on) return;
    // The flame can't pass through the ground: it shortens and widens as
    // the rocket gets close, and the rest becomes smoke.
    const maxLength = radius * 1.15;
    const length = Math.max(radius * 0.12, Math.min(maxLength, s.altitude + radius * 0.06));
    const width = radius * (0.95 + 0.5 * s.ground);
    g.scale.set(width, length * s.throttle, width);
    const time = clock.elapsedTime;
    const outerU = outerMesh.current.material.uniforms;
    const coreU = coreMesh.current.material.uniforms;
    outerU.uTime.value = time;
    coreU.uTime.value = time + 3.1;
    outerU.uIntensity.value = s.throttle * 0.9;
    coreU.uIntensity.value = s.throttle * 1.2;
  });

  // Local frame of this group: +X is the nose, so the plume points to -X.
  return (
    <group rotation={[0, 0, -Math.PI / 2]}>
      <group ref={lengthRef} visible={false}>
        <mesh ref={outerMesh} geometry={outerGeo} material={outer} renderOrder={3} frustumCulled={false} />
        <mesh ref={coreMesh} geometry={coreGeo} material={core} renderOrder={4} frustumCulled={false} />
      </group>
      <pointLight ref={light} position={[0, -radius * 0.25, 0]} color="#ffa24d" intensity={0} decay={2} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Ground flash: a soft additive glow where the exhaust hits the pad.
// ---------------------------------------------------------------------------

function makeRadialTexture(stops) {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([at, color]) => grad.addColorStop(at, color));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function GroundGlow({ flight, layout }) {
  const sprite = useRef();
  const material = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: makeRadialTexture([
          [0, "rgba(255,250,225,1)"],
          [0.25, "rgba(255,190,110,0.85)"],
          [0.6, "rgba(255,120,40,0.25)"],
          [1, "rgba(255,90,20,0)"],
        ]),
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        transparent: true,
      }),
    []
  );

  useFrame(({ clock }) => {
    const s = flight.current;
    const g = sprite.current;
    if (!g) return;
    g.visible = s.ground > 0.01;
    if (!g.visible) return;
    const flicker = 0.9 + 0.1 * Math.sin(clock.elapsedTime * 37);
    const size = layout.radius * (0.7 + 1.3 * s.ground) * flicker;
    g.scale.set(size * 1.6, size, 1);
    g.position.copy(layout.pad).addScaledVector(layout.padNormal, layout.radius * 0.05);
    g.material.opacity = Math.min(1, s.ground * 1.2);
  });

  return <sprite ref={sprite} material={material} renderOrder={5} visible={false} />;
}

// ---------------------------------------------------------------------------
// Smoke: puffs pushed out by the exhaust that roll outward over the curve of
// the planet, grow, rise a little and fade. Simulated on the CPU, drawn as
// soft point sprites.
// ---------------------------------------------------------------------------

const MAX_PUFFS = 260;

const smokeVertex = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  attribute float aSeed;
  uniform float uScale;
  varying float vAlpha;
  varying vec3 vColor;
  varying float vSeed;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uScale / -mv.z;
    vAlpha = aAlpha;
    vColor = aColor;
    vSeed = aSeed;
  }
`;

const smokeFragment = /* glsl */ `
  varying float vAlpha;
  varying vec3 vColor;
  varying float vSeed;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float ang = atan(c.y, c.x);
    float lumpy = 0.07 * sin(ang * 3.0 + vSeed * 6.283) + 0.05 * sin(ang * 5.0 - vSeed * 12.0);
    float d = length(c) * 2.0 + lumpy;
    float a = smoothstep(1.0, 0.25, d) * vAlpha;
    if (a < 0.004) discard;
    float shade = 0.82 + 0.3 * (-c.y);          // lit from above
    gl_FragColor = vec4(vColor * shade, a);
  }
`;

const SMOKE_GREY = new THREE.Color("#cdbdc2");
const SMOKE_HOT = new THREE.Color("#ffc08a");

export function Smoke({ flight, layout }) {
  const points = useRef();
  const simRef = useRef(null);
  const createSim = () => {
    const n = MAX_PUFFS;
    return {
      alive: new Uint8Array(n),
      age: new Float32Array(n),
      life: new Float32Array(n),
      theta: new Float32Array(n),
      dist: new Float32Array(n),
      speed: new Float32Array(n),
      alt: new Float32Array(n),
      rise: new Float32Array(n),
      size0: new Float32Array(n),
      grow: new Float32Array(n),
      heat: new Float32Array(n),
      next: 0,
      carry: 0,
    };
  };

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_PUFFS * 3), 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(MAX_PUFFS), 1));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(new Float32Array(MAX_PUFFS), 1));
    g.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(MAX_PUFFS * 3), 3));
    // Fixed per-puff variation for the lumpy outline.
    const seeds = new Float32Array(MAX_PUFFS).map((_, i) => {
      const x = Math.sin(i * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    });
    g.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    return g;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: smokeVertex,
        fragmentShader: smokeFragment,
        uniforms: { uScale: { value: 1 } },
        transparent: true,
        depthWrite: false,
      }),
    []
  );

  useFrame((state, rawDelta) => {
    const obj = points.current;
    if (!obj) return;
    if (!simRef.current) simRef.current = createSim();
    const sim = simRef.current;
    const geo = obj.geometry;
    const dt = Math.min(rawDelta, 1 / 20);
    const s = flight.current;
    const R = layout.radius;
    const center = layout.earthCenter;

    obj.material.uniforms.uScale.value =
      (state.size.height * state.gl.getPixelRatio()) /
      (2 * Math.tan(THREE.MathUtils.degToRad(state.camera.fov / 2)));

    const n = layout.padNormal;
    const t1 = layout.padTangent;
    const t2 = layout.padBitangent;

    // Spawn new puffs in proportion to how hard the exhaust hits the ground.
    sim.carry += s.ground * 170 * dt;
    while (sim.carry >= 1) {
      sim.carry -= 1;
      const i = sim.next;
      sim.next = (sim.next + 1) % MAX_PUFFS;
      sim.alive[i] = 1;
      sim.age[i] = 0;
      sim.life[i] = 1.8 + Math.random() * 1.9;
      sim.theta[i] = Math.random() * Math.PI * 2;
      sim.dist[i] = Math.random() * R * 0.12;
      sim.speed[i] = R * (0.8 + Math.random() * 1.4) * (0.6 + 0.4 * s.ground);
      sim.alt[i] = Math.random() * R * 0.06;
      sim.rise[i] = R * (0.03 + Math.random() * 0.12);
      sim.size0[i] = R * (0.16 + Math.random() * 0.14);
      sim.grow[i] = R * (0.3 + Math.random() * 0.45);
      sim.heat[i] = s.throttle;
    }

    const pos = geo.attributes.position.array;
    const size = geo.attributes.aSize.array;
    const alpha = geo.attributes.aAlpha.array;
    const color = geo.attributes.aColor.array;
    const tmp = new THREE.Color();
    let any = false;

    for (let i = 0; i < MAX_PUFFS; i++) {
      if (!sim.alive[i]) {
        alpha[i] = 0;
        continue;
      }
      any = true;
      const age = (sim.age[i] += dt);
      if (age >= sim.life[i]) {
        sim.alive[i] = 0;
        alpha[i] = 0;
        continue;
      }
      // Outward roll with drag, slow buoyant rise.
      sim.speed[i] *= Math.exp(-2.1 * dt);
      sim.dist[i] += sim.speed[i] * dt;
      sim.rise[i] += R * 0.06 * dt;
      sim.alt[i] += sim.rise[i] * dt;

      // Follow the curve of the planet: travel `dist` along the surface
      // away from the pad in direction `theta`.
      const phi = sim.dist[i] / R;
      const r = R + sim.alt[i];
      const a = Math.cos(sim.theta[i]) * Math.sin(phi) * r;
      const b = Math.sin(sim.theta[i]) * Math.sin(phi) * r;
      const c = Math.cos(phi) * r;
      const k = i * 3;
      pos[k] = center.x + t1.x * a + t2.x * b + n.x * c;
      pos[k + 1] = center.y + t1.y * a + t2.y * b + n.y * c;
      pos[k + 2] = center.z + t1.z * a + t2.z * b + n.z * c;

      size[i] = sim.size0[i] + sim.grow[i] * (1 - Math.exp(-1.4 * age));
      const fadeIn = Math.min(1, age / 0.12);
      const life = sim.life[i];
      const fadeOut = 1 - Math.min(1, Math.max(0, (age - life * 0.4) / (life * 0.6)));
      alpha[i] = 0.5 * fadeIn * fadeOut;

      const hot = sim.heat[i] * Math.exp(-age * 2.2);
      tmp.copy(SMOKE_GREY).lerp(SMOKE_HOT, hot);
      color[k] = tmp.r;
      color[k + 1] = tmp.g;
      color[k + 2] = tmp.b;
    }

    obj.visible = any;
    if (!any) return;
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
  });

  return (
    <points
      ref={points}
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={2}
      visible={false}
    />
  );
}
