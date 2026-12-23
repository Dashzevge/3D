import * as THREE from "three";

// Scroll progress (0..1) at which each part of the trip happens.
export const PHASE = {
  earthAppearStart: 0.3, // Earth starts growing in the distance
  earthAppearEnd: 0.6, // Earth at full size
  flightEnd: 0.62, // rocket reaches the point above the landing pad
  flipStart: 0.48, // rocket starts turning nose-up
  flipEnd: 0.68, // rocket is fully upright
  burnStart: 0.58, // landing burn plume ignites
  descentStart: 0.66, // vertical descent begins
  engineCut: 0.935, // engine shuts down just before touchdown
  touchdown: 0.95, // rocket is on the pad
};

export const UP = new THREE.Vector3(0, 1, 0);

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smoothstep = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
const lerp = (a, b, t) => a + (b - a) * t;

// Landing pad height as a fraction of the planet radius.
export const PAD_HEIGHT = 1.008;
// Length of the rocket body along its nose axis, in model units.
export const ROCKET_BODY_LENGTH = 228;

// Where the Earth, the pad and the rocket's start sit, derived from the
// camera so the scene fits any screen shape (wide desktop or tall phone).
export function computeLayout(camera, size) {
  const aspect = size.width / size.height;
  const portrait = aspect < 1;
  const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

  const earthZ = -4;
  const earthHalfH = (camera.position.z - earthZ) * tanHalfFov;
  const earthHalfW = earthHalfH * aspect;
  const radius = portrait
    ? Math.min(earthHalfH * 0.18, earthHalfW * 0.3)
    : Math.min(earthHalfH * 0.23, earthHalfW * 0.22);
  const earthCenter = new THREE.Vector3(
    earthHalfW * (portrait ? 0.32 : 0.42),
    earthHalfH * (portrait ? -0.04 : 0.08),
    earthZ
  );

  const startZ = portrait ? 0 : 0.5;
  const startHalfH = (camera.position.z - startZ) * tanHalfFov;
  const startHalfW = startHalfH * aspect;
  const start = portrait
    ? new THREE.Vector3(0, -startHalfH * 0.26, startZ)
    : new THREE.Vector3(-startHalfW * 0.45, -startHalfH * 0.43, startZ);

  // The camera sits below the planet, so a pad on the exact top would be
  // seen edge-on. Lean the landing spot toward the camera to show it.
  const padNormal = new THREE.Vector3(0, 1, 0.6).normalize();
  const pad = earthCenter.clone().addScaledVector(padNormal, radius * PAD_HEIGHT);
  const hoverAltitude = radius * 0.9;
  const approach = pad.clone().addScaledVector(padNormal, hoverAltitude);

  // Two directions along the surface at the pad, for spreading smoke.
  const padTangent = new THREE.Vector3(1, 0, 0).cross(padNormal).normalize();
  const padBitangent = new THREE.Vector3().crossVectors(padNormal, padTangent);

  // Control point keeps the launch close to horizontal, like the original
  // resting pose, then curves up toward the planet.
  const control = new THREE.Vector3(
    lerp(start.x, approach.x, 0.55),
    lerp(start.y, approach.y, 0.2),
    start.z
  );

  // Landing pose: nose along the pad normal, rider on the left side,
  // turned toward the camera a bit.
  const landingQuat = quatFromNose(padNormal, new THREE.Vector3(-1, 0, 0.5).normalize(), new THREE.Quaternion());

  return {
    radius,
    earthCenter,
    pad,
    padNormal,
    padTangent,
    padBitangent,
    start,
    control,
    approach,
    hoverAltitude,
    landingQuat,
    landingScale: (radius * (portrait ? 0.8 : 0.78)) / ROCKET_BODY_LENGTH,
  };
}

const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();

// Rotation that points the model's nose (+X) along `nose`, with the rider's
// side (+Y) as close to `top` as possible.
export function quatFromNose(nose, top, out) {
  _x.copy(nose).normalize();
  _z.crossVectors(_x, top);
  if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1);
  _z.normalize();
  _y.crossVectors(_z, _x);
  _m.makeBasis(_x, _y, _z);
  return out.setFromRotationMatrix(_m);
}

export function createFlightState() {
  return {
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    scale: 0.005,
    throttle: 0, // landing burn strength 0..1
    ground: 0, // how strongly the exhaust hits the surface 0..1
    altitude: Infinity,
    fireOn: true,
    earthScale: 0,
    earthRadius: 0,
    riderStand: 0, // 0 = riding on the rocket, 1 = standing beside it
  };
}

const _tangent = new THREE.Vector3();
const _qFlight = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

function bezier(p0, p1, p2, t, out) {
  const u = 1 - t;
  return out
    .copy(p0)
    .multiplyScalar(u * u)
    .addScaledVector(p1, 2 * u * t)
    .addScaledVector(p2, t * t);
}

function bezierTangent(p0, p1, p2, t, out) {
  _a.subVectors(p1, p0).multiplyScalar(2 * (1 - t));
  _b.subVectors(p2, p1).multiplyScalar(2 * t);
  return out.addVectors(_a, _b);
}

// Pure function of scroll progress, so scrolling back up replays the
// landing in reverse (lift-off).
export function getFlightState(p, layout, flightScale, out) {
  const tFlight = easeInOutSine(clamp01(p / PHASE.flightEnd));
  bezier(layout.start, layout.control, layout.approach, tFlight, out.position);
  bezierTangent(layout.start, layout.control, layout.approach, tFlight, _tangent);
  if (_tangent.lengthSq() < 1e-8) _tangent.set(1, 0, 0);
  quatFromNose(_tangent, UP, _qFlight);
  out.quaternion
    .copy(_qFlight)
    .slerp(layout.landingQuat, smoothstep(PHASE.flipStart, PHASE.flipEnd, p));

  // Vertical descent that slows down near the ground, like a landing burn.
  const d = clamp01((p - PHASE.descentStart) / (PHASE.touchdown - PHASE.descentStart));
  if (p >= PHASE.descentStart) {
    out.altitude = layout.hoverAltitude * (1 - d) * (1 - d);
    out.position.copy(layout.pad).addScaledVector(layout.padNormal, out.altitude);
  } else {
    out.altitude = out.position.distanceTo(layout.pad);
  }

  out.throttle =
    smoothstep(PHASE.burnStart, PHASE.descentStart + 0.02, p) *
    (1 - smoothstep(PHASE.engineCut, PHASE.touchdown, p));
  out.ground = out.throttle * (1 - smoothstep(layout.radius * 0.1, layout.radius * 1.3, out.altitude));
  out.fireOn = p < PHASE.engineCut + 0.01;
  out.scale = lerp(flightScale, layout.landingScale, smoothstep(0.4, PHASE.flightEnd, p));

  // The astronaut steps off as the rocket turns upright.
  out.riderStand = smoothstep(0.5, 0.68, p);

  const appear = smoothstep(PHASE.earthAppearStart, PHASE.earthAppearEnd, p);
  out.earthScale = p > PHASE.earthAppearStart ? 0.08 + 0.92 * (1 - (1 - appear) ** 2) : 0;
  out.earthRadius = layout.radius * out.earthScale;
  return out;
}
