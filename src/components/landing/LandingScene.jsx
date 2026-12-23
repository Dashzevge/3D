import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Rocket } from "../Rocket";
import { Astronaut } from "../Astronaut";
import { Earth } from "../Earth";
import Loader from "../Loader";
import { GroundGlow, Smoke } from "./LandingEffects";
import { computeLayout, createFlightState, getFlightState } from "./flight";

// Rendered after the rocket inside its Suspense boundary, so its effect
// runs only once the rocket model has loaded.
function OnReady({ onReady }) {
  useEffect(() => onReady(), [onReady]);
  return null;
}

// Rocket flight from the hero to a landing on the planet, driven by the
// scroll progress MotionValue (0..1).
export default function LandingScene({ progress, flightScale }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const layout = useMemo(
    () => computeLayout(camera, size),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [camera, size.width, size.height]
  );
  const flight = useRef(createFlightState());

  // Load the planet after the first paint so it doesn't compete with the
  // rocket, or right away once the user starts scrolling.
  const [showEarth, setShowEarth] = useState(false);
  // Wait for the rocket first: loading both at once competes for bandwidth
  // and clashes with the rocket's loading indicator.
  const [rocketReady, setRocketReady] = useState(false);
  const markRocketReady = useCallback(() => setRocketReady(true), []);
  useEffect(() => {
    if (showEarth) return;
    if ("requestIdleCallback" in window) {
      const id = requestIdleCallback(() => setShowEarth(true), { timeout: 3000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(() => setShowEarth(true), 1500);
    return () => clearTimeout(id);
  }, [showEarth]);

  // Runs before the other frame callbacks (negative priority), so every
  // part of the scene reads this frame's state.
  useFrame(() => {
    const p = Math.min(1, Math.max(0, progress.get()));
    getFlightState(p, layout, flightScale, flight.current);
    if (!showEarth && p > 0.05) setShowEarth(true);
  }, -1);

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[3, 4, 2]} intensity={1.2} />
      <Suspense fallback={<Loader />}>
        <Rocket flight={flight} radius={layout.radius} />
        <Astronaut flight={flight} layout={layout} />
        <OnReady onReady={markRocketReady} />
      </Suspense>
      {rocketReady && showEarth && (
        <Suspense fallback={null}>
          <Earth flight={flight} layout={layout} />
        </Suspense>
      )}
      <Smoke flight={flight} layout={layout} />
      <GroundGlow flight={flight} layout={layout} />
    </>
  );
}
