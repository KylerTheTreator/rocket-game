// Just enough of a browser to run the game in Node: elements that remember their state and
// event handlers, and a canvas that accepts every drawing call and counts them.
export function fakeDom({ width = 390, height = 800 } = {}) {
  const handlers = new Map();
  const on = (key, fn) => { if (!handlers.has(key)) handlers.set(key, []); handlers.get(key).push(fn); };
  const calls = { count: 0 };
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      return (...args) => {
        calls.count++;
        if (k === 'measureText') return { width: String(args[0]).length * 6.5 };
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return gradient;
        if (k === 'getImageData') return { data: new Uint8ClampedArray(4 * args[2] * args[3]) };
      };
    },
  });
  const els = new Map();
  const el = id => {
    if (!els.has(id)) {
      const cls = new Set();
      els.set(id, {
        id, style: {}, dataset: {}, textContent: '', innerHTML: '', className: '', children: [],
        classList: {
          add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c),
          toggle: (c, force = !cls.has(c)) => (force ? cls.add(c) : cls.delete(c), force),
        },
        addEventListener: (ev, fn) => on(id + ':' + ev, fn),
        append(...kids) { this.children.push(...kids); },
        replaceChildren(...kids) { this.children = kids; },
        getBoundingClientRect: () => ({ top: 57, right: width - 10, bottom: 178, left: width - 122 }),
        getContext: () => ctx,
        setPointerCapture() {},
      });
    }
    return els.get(id);
  };
  let n = 0;
  const document = {
    body: el('body'),
    getElementById: el,
    createElement: () => el('_new' + ++n),
    addEventListener: (ev, fn) => on('document:' + ev, fn),
  };
  const window = { innerWidth: width, innerHeight: height, devicePixelRatio: 2, addEventListener: (ev, fn) => on('window:' + ev, fn) };
  // Send an event to an element ('window' and 'document' included).
  const fire = (id, ev, props = {}) => {
    for (const fn of handlers.get(id + ':' + ev) || []) fn({ preventDefault() {}, pointerId: 1, ...props });
  };
  return { document, window, el, fire, calls };
}
