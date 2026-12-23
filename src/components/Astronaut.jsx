import { useEffect, useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import rocketUrl from "../models/rocket.glb";
import { ENGINE_OFFSET, RIDER_MESH, animationTime } from "./landing/rocketModel";
import { PAD_HEIGHT, quatFromNose } from "./landing/flight";

// The astronaut is part of the rocket model, sharing one skeleton. This
// component shows a second copy of that model with only the astronaut
// visible. While flying it follows the rocket exactly (riding on top). As
// the rocket turns upright to land, the astronaut stays upright, moves to
// the rocket's side and stands: legs straight, one hand on the rocket and
// the other on the hip.

// Bones of the astronaut, from rocket.glb. Each bone points along its +X.
const B = {
  root: "Dummy001_00", // moves the whole rocket + rider (bobbing)
  hips: "Bone001_05",
  spine: "Bone002_06",
  head: "Bone003_07",
  // Side A: arm and leg on the same side of the body.
  upperArmA: "Bone006_09",
  forearmA: "Bone007_010",
  handA: "Bone008_011",
  thighA: "Bone013_016",
  shinA: "Bone014_017",
  // Side B.
  upperArmB: "Bone010_013",
  forearmB: "Bone011_014",
  handB: "Bone012_015",
  thighB: "Bone015_018",
  shinB: "Bone016_019",
};
const ROOT_REST_POSITION = new THREE.Vector3(11.766, 51.4, 0);
const HEAD_REST = new THREE.Quaternion(); // head's rest pose relative to the spine
const ROOT_REST_ROTATION = new THREE.Quaternion(-0.706, 0.034, 0.034, 0.706).normalize();

// Standing astronaut size relative to the rocket, and how far his hips
// stand from the rocket's centre line (model units, before scaling).
const STAND_SIZE = 0.6;

// The model's idle animation swings the rider's head and arms fast enough
// to look like shaking. Those bones keep only this share of their motion
// around a calm pose (the animation's first frame); the body keeps the
// rocket's bob so he stays seated on it.
const CALM_BONES = ["head", "upperArmA", "forearmA", "handA", "upperArmB", "forearmB", "handB"];
const CALM_MOTION = 0.25;
const STAND_DISTANCE = 100;
const ROCKET_RADIUS = 50;

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _rot = new THREE.Matrix4();
const _world = new THREE.Matrix4();
const _parentInv = new THREE.Matrix4();
const X_AXIS = new THREE.Vector3(1, 0, 0);

// Some of the astronaut's bones are mirrored (negative scale, as exported
// from 3ds Max), so poses are changed with full world matrices rather than
// quaternions alone: rotate the bone's world matrix about its own origin,
// then convert back to its parent's space.
function rotateBoneInWorld(bone, rotation) {
  bone.updateWorldMatrix(true, false);
  _pos.setFromMatrixPosition(bone.matrixWorld);
  _rot.makeRotationFromQuaternion(rotation);
  _world
    .makeTranslation(-_pos.x, -_pos.y, -_pos.z)
    .premultiply(_rot)
    .premultiply(_rot.makeTranslation(_pos.x, _pos.y, _pos.z))
    .multiply(bone.matrixWorld);
  _parentInv.copy(bone.parent.matrixWorld).invert();
  _world.premultiply(_parentInv).decompose(bone.position, bone.quaternion, bone.scale);
  bone.updateMatrixWorld(true);
}

// Turn `bone` so it points along world direction `dir` (a bone points along
// its local +X, toward its child), going `w` of the way from its current
// (animated) pose.
function aimDir(bone, dir, w) {
  bone.updateWorldMatrix(true, false);
  _v.setFromMatrixColumn(bone.matrixWorld, 0).normalize();
  _w.copy(dir).normalize().lerp(_v, 1 - w).normalize();
  rotateBoneInWorld(bone, _q.setFromUnitVectors(_v, _w));
}

const _from = new THREE.Vector3();
function aimAt(bone, point, w) {
  bone.updateWorldMatrix(true, false);
  _from.setFromMatrixPosition(bone.matrixWorld);
  aimDir(bone, _from.subVectors(point, _from), w);
}

// Turn `bone` around world axis `axis` by `angle`, blended by `w`.
function twist(bone, axis, angle, w) {
  rotateBoneInWorld(bone, _q.setFromAxisAngle(axis, angle * w));
}

const up = new THREE.Vector3();
const forward = new THREE.Vector3();
const sideA = new THREE.Vector3();
const nose = new THREE.Vector3();
const toCam = new THREE.Vector3();
const standQuat = new THREE.Quaternion();
const standPos = new THREE.Vector3();
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const target = new THREE.Vector3();

export function Astronaut({ flight, layout }) {
  const root = useRef();
  const scaled = useRef();
  const offset = useRef();
  const rig = useRef(null);
  const { scene, animations } = useGLTF(rocketUrl);

  // Separate copy of the model with its own skeleton; only the rider shows.
  const rider = useMemo(() => cloneSkinned(scene), [scene]);

  // The rider's animation is evaluated here rather than by an
  // AnimationMixer. A mixer only writes a value when it changed since the
  // last frame, but the bones are reset to their rest pose every frame
  // (see below), so on frames where the clip holds still the rest pose
  // showed for one frame and the astronaut jumped. This writes every
  // animated value every frame, at the same time as the rocket's mixer.
  useEffect(() => {
    const clip = animations[0];
    const tracks = clip
      ? clip.tracks.map((track) => ({
          binding: THREE.PropertyBinding.create(rider, track.name),
          interpolant: track.createInterpolant(),
        }))
      : [];
    const animate = (time) => {
      const t = clip && clip.duration > 0 ? time % clip.duration : 0;
      for (const { binding, interpolant } of tracks) binding.setValue(interpolant.evaluate(t), 0);
    };
    rig.current = { animate, bones: null, mesh: null };
  }, [rider, animations]);

  useFrame(({ clock, camera }) => {
    const s = flight.current;
    const r = rig.current;
    if (!r || !root.current) return;
    if (!r.bones) {
      r.bones = {};
      for (const [key, name] of Object.entries(B)) r.bones[key] = rider.getObjectByName(name);
      // Remember each bone's own pose. Posing below overwrites bones the
      // animation doesn't fully drive (and may store a mirrored bone
      // differently), so these are restored every frame before animating.
      r.rest = Object.values(r.bones).map((b) => ({
        bone: b,
        position: b.position.clone(),
        quaternion: b.quaternion.clone(),
        scale: b.scale.clone(),
      }));
      r.animate(0);
      r.calm = CALM_BONES.map((key) => ({ bone: r.bones[key], quaternion: r.bones[key].quaternion.clone() }));
      rider.traverse((obj) => {
        if (!obj.isMesh) return;
        obj.frustumCulled = false;
        obj.visible = obj.name === RIDER_MESH;
        if (obj.visible) r.mesh = obj;
      });
    }
    for (const { bone, position, quaternion, scale } of r.rest) {
      bone.position.copy(position);
      bone.quaternion.copy(quaternion);
      bone.scale.copy(scale);
    }
    r.animate(animationTime(clock));
    for (const { bone, quaternion } of r.calm) bone.quaternion.slerp(quaternion, 1 - CALM_MOTION);

    const w = s.riderStand;
    const g = root.current;

    // Riding: exactly the rocket's transform.
    g.position.copy(s.position);
    g.quaternion.copy(s.quaternion);
    scaled.current.scale.setScalar(s.scale);
    offset.current.position.fromArray(ENGINE_OFFSET);
    if (w <= 0) return;

    // Standing frame: beside the rocket on the screen-right side, upright
    // and parallel to the rocket, facing the camera.
    nose.copy(X_AXIS).applyQuaternion(s.quaternion);
    const sideOut = tmp2.copy(X_AXIS).addScaledVector(layout.padNormal, -layout.padNormal.x).normalize();
    standPos.copy(s.position).addScaledVector(sideOut, STAND_DISTANCE * s.scale);
    up.copy(layout.padNormal);
    toCam.subVectors(camera.position, standPos);
    forward.copy(toCam).addScaledVector(up, -toCam.dot(up)).normalize();
    quatFromNose(forward, up, standQuat);
    sideA.crossVectors(forward, up); // the rider's side that faces the rocket

    g.position.lerp(standPos, w);
    g.quaternion.slerp(standQuat, w);
    scaled.current.scale.setScalar(s.scale * (1 + (STAND_SIZE - 1) * w));
    g.updateMatrixWorld(true);

    const bn = r.bones;
    // Stop the bobbing so the body is steady.
    bn.root.position.lerp(ROOT_REST_POSITION, w);
    bn.root.quaternion.slerp(ROOT_REST_ROTATION, w);
    bn.root.updateMatrixWorld(true);

    // Straighten the body and turn the shoulders square to the camera.
    aimDir(bn.hips, up, w);
    aimDir(bn.spine, up, w);
    bn.upperArmA.getWorldPosition(tmp);
    bn.upperArmB.getWorldPosition(target);
    tmp.sub(target).addScaledVector(up, -tmp.dot(up));
    if (tmp.lengthSq() > 1e-10) {
      tmp.normalize();
      const angle = Math.atan2(_v.crossVectors(tmp, sideA).dot(up), tmp.dot(sideA));
      twist(bn.spine, up, angle, w);
    }
    // Head straight, looking where the body faces (the riding animation
    // turns it toward the rocket's nose).
    bn.head.quaternion.slerp(HEAD_REST, w);
    bn.head.updateMatrixWorld(true);

    // Legs straight down, feet slightly apart.
    aimDir(bn.thighA, tmp.copy(up).negate().addScaledVector(sideA, 0.14), w);
    aimDir(bn.shinA, tmp.copy(up).negate().addScaledVector(sideA, 0.06), w);
    aimDir(bn.thighB, tmp.copy(up).negate().addScaledVector(sideA, -0.14), w);
    aimDir(bn.shinB, tmp.copy(up).negate().addScaledVector(sideA, -0.06), w);

    // Put the feet on the ground and keep the hips at a fixed distance from
    // the rocket's centre line. "Ground" is the planet's surface below him,
    // which curves away from the pad, offset by the rocket's current height
    // above the pad so he comes down together with it.
    const ground = layout.radius * PAD_HEIGHT + s.position.distanceTo(layout.pad) * (s.altitude > 0 ? 1 : 0);
    let lowest = Infinity;
    const mesh = r.mesh;
    const count = mesh.geometry.attributes.position.count;
    mesh.updateMatrixWorld(true);
    for (let i = 0; i < count; i++) {
      mesh.getVertexPosition(i, _v).applyMatrix4(mesh.matrixWorld);
      lowest = Math.min(lowest, _v.distanceTo(layout.earthCenter) - ground);
    }
    bn.spine.getWorldPosition(tmp);
    tmp.sub(s.position);
    const along = tmp.dot(nose);
    tmp.addScaledVector(nose, -along); // hips' offset from the centre line
    target.copy(sideOut).multiplyScalar(STAND_DISTANCE * s.scale).sub(tmp);
    target.addScaledVector(up, -target.dot(up));
    g.position.addScaledVector(up, -lowest * w).addScaledVector(target, w);
    g.updateMatrixWorld(true);

    // Hand A rests on the rocket at shoulder height; hand B on the hip.
    bn.upperArmA.getWorldPosition(tmp);
    const h = tmp.sub(s.position).dot(nose);
    target
      .copy(s.position)
      .addScaledVector(nose, h * 0.9)
      .addScaledVector(sideOut, ROCKET_RADIUS * s.scale * 0.95);
    aimAt(bn.upperArmA, target, w);
    aimAt(bn.forearmA, target, w);
    aimAt(bn.handA, target, w);

    aimDir(bn.upperArmB, tmp.copy(up).multiplyScalar(-0.75).addScaledVector(sideA, -0.7), w);
    bn.spine.getWorldPosition(target);
    target.addScaledVector(sideA, -16 * s.scale * STAND_SIZE).addScaledVector(forward, 6 * s.scale * STAND_SIZE);
    aimAt(bn.forearmB, target, w);
    aimAt(bn.handB, target, w);
  });

  return (
    <group ref={root}>
      <group ref={scaled}>
        <group ref={offset}>
          <primitive object={rider} />
        </group>
      </group>
    </group>
  );
}
