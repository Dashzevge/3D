import { useEffect, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import rocketUrl from "../models/rocket.glb";
import { Plume } from "./landing/LandingEffects";
import { ENGINE_OFFSET, RIDER_MESH, animationTime } from "./landing/rocketModel";

const FIRE_MESHES = ["Object_11", "Object_13", "Object_15", "Object_17"];

export function Rocket({ flight, radius }) {
  const root = useRef();
  const scaled = useRef();
  const { scene, animations } = useGLTF(rocketUrl);
  const mixer = useRef(null);

  const fires = useRef(null);

  useEffect(() => {
    const m = new THREE.AnimationMixer(scene);
    if (animations[0]) m.clipAction(animations[0]).play();
    mixer.current = m;
    return () => m.stopAllAction();
  }, [scene, animations]);

  useFrame(({ clock }) => {
    const s = flight.current;
    if (!root.current || !scaled.current) return;
    if (!fires.current) {
      root.current.traverse((obj) => {
        // Skinned parts move far from their rest bounds; never cull them.
        if (obj.isMesh) obj.frustumCulled = false;
        if (obj.name === RIDER_MESH) obj.visible = false;
      });
      fires.current = FIRE_MESHES.map((name) => root.current.getObjectByName(name)).filter(Boolean);
    }
    mixer.current?.setTime(animationTime(clock));
    root.current.position.copy(s.position);
    // Engine vibration while the exhaust is hitting the ground.
    if (s.ground > 0.05) {
      const shake = radius * 0.012 * s.ground;
      const t = clock.elapsedTime * 60;
      root.current.position.x += Math.sin(t * 1.3) * shake;
      root.current.position.z += Math.cos(t * 1.7) * shake;
    }
    root.current.quaternion.copy(s.quaternion);
    scaled.current.scale.setScalar(s.scale);
    for (const fire of fires.current) fire.visible = s.fireOn;
  });

  return (
    <group ref={root}>
      <group ref={scaled}>
        <group position={ENGINE_OFFSET}>
          <primitive object={scene} />
        </group>
      </group>
      <Plume flight={flight} radius={radius} />
    </group>
  );
}

useGLTF.preload(rocketUrl);
