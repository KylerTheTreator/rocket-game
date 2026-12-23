// What the preview pages share: the game's real buttons and canvas, taken from index.html so
// these pages never fall out of step with it, and errors written on the page where a screenshot
// will show them.
export async function loadPage() {
  const err = document.createElement('pre');
  err.style.cssText = 'position:fixed;top:0;left:0;color:#f88;z-index:99;white-space:pre-wrap;font-size:11px';
  const show = e => { err.textContent += (e?.stack || e?.message || e) + '\n'; };
  addEventListener('error', e => show(e.error || e.message));
  addEventListener('unhandledrejection', e => show(e.reason));
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = new URL('../../css/game.css', import.meta.url).href;
  document.head.append(css);
  const html = await (await fetch(new URL('../../index.html', import.meta.url))).text();
  const real = new DOMParser().parseFromString(html, 'text/html');
  real.querySelectorAll('script').forEach(s => s.remove());
  document.body.className = real.body.className;
  document.body.append(...real.body.childNodes, err);
}

// Keep drawing, so the picture survives the resize a screenshot can cause.
export function keepDrawing(app) {
  const loop = () => { app.render(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
