import { useMemo, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import earthUrl from "../models/earth.glb";
import { PAD_HEIGHT } from "./landing/flight";

// Landing pad texture: concrete disc, white ring and an X marker.
function makePadTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const c = size / 2;
  ctx.fillStyle = "#4a4d55";
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f4f4f4";
  ctx.lineWidth = size * 0.04;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#f2c14e";
  ctx.lineWidth = size * 0.05;
  ctx.lineCap = "round";
  const arm = c * 0.32;
  ctx.beginPath();
  ctx.moveTo(c - arm, c - arm);
  ctx.lineTo(c + arm, c + arm);
  ctx.moveTo(c + arm, c - arm);
  ctx.lineTo(c - arm, c + arm);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Disc bent onto a unit sphere so it hugs the planet's curved surface.
function makePadGeometry(padRadius) {
  const g = new THREE.CircleGeometry(padRadius, 48);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i), 1, p.getZ(i)).normalize().multiplyScalar(PAD_HEIGHT);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const atmosphereMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        // Back faces: dot is 0 at the outer edge and about -0.5 where the
        // halo meets the planet, so the glow fades out toward the edge.
        float rim = pow(clamp(-dot(vNormal, vView) / 0.5, 0.0, 1.0), 2.0) * 0.55;
        gl_FragColor = vec4(vec3(0.55, 0.78, 1.0) * rim, rim);
      }
    `,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

export function Earth({ flight, layout }) {
  const root = useRef();
  const spin = useRef();
  const { scene, nodes } = useGLTF(earthUrl);

  // Measure the ocean sphere so the planet can be scaled to an exact
  // radius, whatever units the model uses.
  const fit = useMemo(() => {
    scene.updateMatrixWorld(true);
    const water = nodes.Earth_Water_0;
    // The glTF loader's bounding sphere is a loose estimate from the box
    // corners; recompute the exact one from the vertices.
    water.geometry.computeBoundingSphere();
    const toScene = new THREE.Matrix4()
      .copy(scene.matrixWorld)
      .invert()
      .multiply(water.matrixWorld);
    // A sphere (unlike a box) keeps its size when rotated.
    const sphere = water.geometry.boundingSphere.clone().applyMatrix4(toScene);
    // Decorative stars orbit far outside the planet and would cover the page.
    const stars = scene.getObjectByName("Clouds_and_Stars_Star_0");
    if (stars) stars.visible = false;
    return {
      offset: sphere.center.clone().negate(),
      scale: 1 / sphere.radius,
    };
  }, [scene, nodes]);

  const padTexture = useMemo(() => makePadTexture(), []);
  const padGeometry = useMemo(() => makePadGeometry(0.22), []);
  const atmosphere = useMemo(() => atmosphereMaterial(), []);

  // The pad is built on top of a unit sphere (+Y); turn it to face the
  // landing direction, which leans toward the camera so it stays visible.
  const padQuat = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), layout.padNormal),
    [layout.padNormal]
  );
  const spinAngle = useRef(0);

  useFrame((_, delta) => {
    const s = flight.current;
    if (!root.current) return;
    root.current.visible = s.earthScale > 0;
    root.current.scale.setScalar(Math.max(1e-4, s.earthRadius));
    // Spin around the axis through the pad, so the pad stays put.
    spinAngle.current += delta * 0.12;
    if (spin.current) spin.current.quaternion.setFromAxisAngle(layout.padNormal, spinAngle.current);
  });

  // Unit-radius planet centred on the group.
  return (
    <group ref={root} position={layout.earthCenter} visible={false}>
      <group ref={spin}>
        <group scale={fit.scale}>
          <group position={fit.offset}>
            <primitive object={scene} />
          </group>
        </group>
      </group>
      <mesh geometry={padGeometry} quaternion={padQuat}>
        <meshStandardMaterial map={padTexture} roughness={0.85} metalness={0.05} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
      <mesh scale={1.14} renderOrder={1}>
        <sphereGeometry args={[1, 48, 48]} />
        <primitive object={atmosphere} attach="material" />
      </mesh>
    </group>
  );
}
