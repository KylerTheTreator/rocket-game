// Entry point: start the game on this page and run it every frame.
import { createApp } from './app.js';

const app = createApp(document, window);
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);   // a long pause (a hidden tab) doesn't jump ahead
  last = now;
  app.step(dt);
  app.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
