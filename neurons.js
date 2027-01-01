// A network of neurons drawn with ink beside the title. The pointer is the
// stimulus: branches lean towards it and the neurons around it charge until they
// fire. The impulse runs along the axons and charges the next neurons.
(() => {
  const canvas = document.getElementById("neurons"), area = canvas.parentElement;
  const pen = canvas.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)");
  const INK = [23, 25, 28], SOFT = [176, 181, 188], AMBER = [226, 138, 32];
  const REACH = 190;  // pixels around the pointer that feel it
  const LEAN = 26;  // how far the tip of a branch moves towards it
  const pointer = { x: 0, y: 0, force: 0, on: false };
  let neurons = [], axons = [], width = 0, height = 0, frame = 0, last = 0, clock = 0, visible = true, seed = 1;

  // Always the same network for the same size of window.
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const between = (a, b) => a + (b - a) * random();
  const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;
  const INK_TO_AMBER = Array.from({ length: 11 }, (_, i) => mix(INK, AMBER, i / 10));
  const SOFT_TO_AMBER = Array.from({ length: 11 }, (_, i) => mix(SOFT, AMBER, i / 10));
  const level = v => Math.max(0, Math.min(10, Math.round(v * 10)));

  // Points of a branch and of the ones that leave it, relative to the cell body.
  function grow(list, x, y, angle, size, length, from) {
    const points = [{ x, y, far: from }], steps = Math.max(3, Math.round(length / 9)), bend = between(-.07, .07);
    for (let i = 1; i <= steps; i++) {
      angle += bend + between(-.16, .16);
      x += Math.cos(angle) * length / steps; y += Math.sin(angle) * length / steps;
      points.push({ x, y, far: from + length * i / steps });
    }
    list.push({ points, size });
    if (size < .8 || length < 5) return;
    // Sometimes a branch goes on without dividing.
    if (from && random() < .18) return grow(list, x, y, angle + between(-.3, .3), size * .8, length * .8, from + length);
    const open = between(.22, .6), next = from + length;
    grow(list, x, y, angle - open, size * .66, length * between(.55, .95), next);
    grow(list, x, y, angle + open * between(.7, 1.4), size * .66, length * between(.5, .9), next);
  }

  function build() {
    const ratio = Math.min(2, devicePixelRatio || 1), box = area.getBoundingClientRect();
    width = box.width; height = box.height;
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.lineCap = pen.lineJoin = "round";
    seed = 20; neurons = []; axons = [];
    const scale = Math.max(.58, Math.min(.78, width / 1500));
    // A few large ones in front first, and smaller ones in the space they leave.
    for (const [size, amount, near] of [[1.75, 2, true], [1.1, 5, true], [.72, 9, false], [.5, 14, false]]) {
      for (let tries = 0, placed = 0; tries < 900 && placed < amount; tries++) {
        const s = size * scale * between(.88, 1.12), edge = 74 * s;
        const x = between(edge * .6, width - edge * .6), y = between(edge * .8, height - edge * .8);
        if (neurons.some(n => Math.hypot(n.x - x, n.y - y) < 70 * (s + n.s))) continue;
        // Uneven: some branches are long and thick, others hardly grow.
        const body = 7.5 * s, branches = [], count = random() < .5 ? 5 : 4, turn = between(0, 6.28);
        for (let i = 0; i < count; i++) {
          const angle = turn + i * 6.28 / count + between(-.5, .5), strong = i === 0 ? 1.45 : between(.6, 1.1);
          grow(branches, Math.cos(angle) * body * .6, Math.sin(angle) * body * .6, angle, 2.9 * Math.sqrt(s) * Math.min(1.25, strong), 31 * s * strong, 0);
        }
        // Whole neurons only, without cutting their branches.
        const inside = p => y + p.y > 4 && y + p.y < height - 4 && x + p.x > 2 && x + p.x < width - 2;
        if (!branches.every(b => b.points.every(inside))) continue;
        neurons.push({ x, y, s, near, body, branches, turn, charge: random() * .5, rest: 0, wave: -1, glow: 0 });
        placed++;
      }
    }
    // Each axon goes to one of the closest neurons, without leaving the drawing.
    for (const from of neurons) {
      const others = neurons.filter(n => n !== from).sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
      for (const to of others.slice(0, 3)) {
        const dx = to.x - from.x, dy = to.y - from.y, long = Math.hypot(dx, dy);
        if (long > 420 * scale || axons.some(a => a.from === to && a.to === from)) continue;
        const side = between(-.28, .28), points = [];
        const ax = from.x + dx * .33 - dy * side, ay = from.y + dy * .33 + dx * side, bx = from.x + dx * .7 + dy * side * .6, by = from.y + dy * .7 - dx * side * .6;
        for (let i = 0; i <= 26; i++) {
          const t = i / 26 * (1 - (to.body + 7) / long), u = 1 - t;
          points.push({ x: u * u * u * from.x + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * to.x, y: u * u * u * from.y + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * to.y });
        }
        if (points.some(p => p.x < 2 || p.x > width - 2 || p.y < 2 || p.y > height - 2)) continue;
        axons.push({ from, to, points, long, impulses: [] });
      }
    }
  }

  function fire(neuron) {
    neuron.charge = 0; neuron.rest = 1.1; neuron.wave = 0; neuron.glow = 1;
    for (const axon of axons) if (axon.from === neuron || axon.to === neuron) axon.impulses.push({ at: 0, back: axon.to === neuron });
  }

  function step(time) {
    clock += time;
    pointer.force += ((pointer.on ? 1 : 0) - pointer.force) * Math.min(1, time * 6);
    for (const n of neurons) {
      n.rest = Math.max(0, n.rest - time);
      n.glow = Math.max(0, n.glow - time * .9);
      if (n.wave >= 0 && (n.wave += time * 150) > 260) n.wave = -1;
      if (n.rest) continue;
      const near = Math.max(0, 1 - Math.hypot(n.x - pointer.x, n.y - pointer.y) / REACH) * pointer.force;
      n.charge = Math.max(0, n.charge + time * (near * 2.2 - .05));
      // Now and then one fires alone, so that the network is never asleep.
      if (n.charge >= 1 || Math.random() < time * .018) fire(n);
    }
    for (const axon of axons) axon.impulses = axon.impulses.filter(i => {
      if ((i.at += time * 230 / axon.long) < 1) return true;
      const end = i.back ? axon.from : axon.to;
      if (!end.rest) end.charge += .38;
      return false;
    });
  }

  // Where a point is now: it drifts a little and leans towards the pointer.
  function place(x, y, loose, phase) {
    const sway = loose * 3.2;
    x += Math.sin(clock * .7 + phase + y * .012) * sway; y += Math.cos(clock * .6 + phase * 1.7 + x * .012) * sway;
    const dx = pointer.x - x, dy = pointer.y - y, far = Math.hypot(dx, dy) || 1;
    const pull = pointer.force * loose * LEAN * Math.exp(-far * far / (REACH * REACH * .7)) * Math.min(1, far / 30);
    return [x + dx / far * pull, y + dy / far * pull];
  }

  function draw() {
    pen.clearRect(0, 0, width, height);
    for (const axon of axons) {
      const spots = axon.points.map((p, i) => place(p.x, p.y, Math.sin(i / 26 * Math.PI) * .8, axon.long));
      pen.strokeStyle = SOFT_TO_AMBER[0]; pen.lineWidth = 1.1; pen.beginPath();
      spots.forEach(([x, y], i) => i ? pen.lineTo(x, y) : pen.moveTo(x, y));
      pen.stroke();
      const [ex, ey] = spots[26];
      pen.fillStyle = SOFT_TO_AMBER[0]; pen.beginPath(); pen.arc(ex, ey, 2.4, 0, 7); pen.fill();
      for (const { at, back } of axon.impulses) {
        const head = (back ? 1 - at : at) * 26;
        for (let i = 0; i < 26; i++) {
          const behind = back ? i - head : head - i - 1;
          if (behind < -1 || behind > 7) continue;
          pen.strokeStyle = SOFT_TO_AMBER[level(1 - Math.max(0, behind) / 7)]; pen.lineWidth = 2.6 - Math.max(0, behind) * .2;
          pen.beginPath(); pen.moveTo(...spots[i]); pen.lineTo(...spots[i + 1]); pen.stroke();
        }
        const i = Math.min(25, Math.floor(head)), part = head - i, [x, y] = spots[i], [nx, ny] = spots[i + 1];
        pen.fillStyle = INK_TO_AMBER[10]; pen.beginPath(); pen.arc(x + (nx - x) * part, y + (ny - y) * part, 3.4, 0, 7); pen.fill();
      }
    }
    for (const n of neurons) {
      const colors = n.near ? INK_TO_AMBER : SOFT_TO_AMBER;
      const heat = far => n.wave < 0 ? 0 : Math.max(0, 1 - Math.abs(n.wave - far - 20) / 55);
      for (const { points, size } of n.branches) {
        let before = place(n.x + points[0].x, n.y + points[0].y, Math.min(1, points[0].far / 90), n.turn);
        let tone = -1;
        for (let i = 1; i < points.length; i++) {
          const p = points[i], now = place(n.x + p.x, n.y + p.y, Math.min(1, p.far / 90), n.turn), color = level(heat(p.far));
          if (color !== tone) {
            if (tone >= 0) pen.stroke();
            pen.strokeStyle = colors[tone = color]; pen.lineWidth = Math.max(.9, size); pen.beginPath(); pen.moveTo(...before);
          }
          pen.lineTo(...now); before = now;
        }
        pen.stroke();
      }
      // The body grows a little as it charges.
      const radius = n.body * (1 + .22 * Math.min(1, n.charge) + .35 * n.glow);
      pen.fillStyle = colors[level(Math.max(n.glow * 1.3, Math.min(1, n.charge) * .55))];
      pen.beginPath(); pen.ellipse(n.x, n.y, radius * 1.14, radius * .9, n.turn, 0, 7); pen.fill();
    }
  }

  function loop(now) {
    step(Math.min(.05, (now - last) / 1000)); last = now;
    draw();
    frame = requestAnimationFrame(loop);
  }
  function update() {
    cancelAnimationFrame(frame);
    if (still.matches) { pointer.force = 0; draw(); }
    else if (visible && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(loop); }
  }

  const move = event => {
    const box = canvas.getBoundingClientRect();
    pointer.x = event.clientX - box.left; pointer.y = event.clientY - box.top;
    pointer.on = pointer.y > -40 && pointer.y < height + 40;
  };
  const leave = () => { pointer.on = false; };
  addEventListener("pointermove", move, { passive: true });
  addEventListener("pointerdown", event => {
    move(event);
    if (!pointer.on || still.matches) return;
    for (const n of neurons) if (!n.rest && Math.hypot(n.x - pointer.x, n.y - pointer.y) < REACH * .6) fire(n);
  }, { passive: true });
  addEventListener("pointerup", event => { if (event.pointerType !== "mouse") leave(); });
  addEventListener("pointercancel", leave);
  document.documentElement.addEventListener("pointerleave", leave);
  document.addEventListener("visibilitychange", update);
  still.addEventListener("change", update);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(area);
  new ResizeObserver(() => {
    const box = area.getBoundingClientRect();
    if (Math.abs(box.width - width) < 1 && Math.abs(box.height - height) < 1) return;
    build(); update();
  }).observe(area);
  document.fonts.ready.then(() => { build(); update(); });
})();
