# One hand-written light stage, no 3D library

Liquid light and Room view are full-screen shader effects on a flat photo, with no scene, camera or models. We write them directly in WebGL2 behind a single `LightStage` component instead of adopting three.js or React Three Fiber, which would add a large download to give us features we don't use. Everything above that component is ordinary React and is tested without a GPU.

## Consequences

The real `<img>` stays in the page, with the canvas behind it in Liquid light. It paints first, serves screen readers and Still, and remains when WebGL2 is missing or lost.
