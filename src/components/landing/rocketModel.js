// Facts about rocket.glb shared by <Rocket> and <Astronaut>.

// In rocket.glb the nose points along +X, the rider sits on +Y and the back
// of the body (where the engine fires) is at x ≈ -102 on the axis y ≈ 51.4.
// Shifting the model by this offset puts that engine point at the origin, so
// the rocket pivots around its engine and stands on the pad when landed.
export const ENGINE_OFFSET = [102, -51.4, 0];

// The astronaut riding the rocket; drawn separately by <Astronaut>.
export const RIDER_MESH = "Object_9";

// Shared animation clock so the rocket and the separately drawn astronaut
// stay in step while he rides it.
export const animationTime = (clock) => clock.elapsedTime;
