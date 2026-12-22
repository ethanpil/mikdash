// The camera that follows the action of a stop from the air. Not made yet: null leaves its button off the card.
// createDrone(app) → { start(stop, settled), stop(), tick?(dt) } | null. The engine calls start() once the visitor stands
// at the stop and the view is clear, and stop() before anything else moves them (next, back, a walk, the end); after stop()
// the engine itself puts them back on their feet at the stop. While it runs, a look or a step from the visitor ends it (the
// camera stays where it is, in the bird's-eye mode) until "Go on". It must leave ctx.player.position and heading at the camera,
// so that the map's arrow shows where the view is.
export const createDrone = () => null;
