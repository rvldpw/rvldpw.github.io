// The TV loses signal, boots like a small Linux box, then gets out of the way of the terminal.
// Any key or tap skips it. Loads before app.js.
window.transit = (() => {
  const box = document.getElementById('transit');
  const canvas = document.getElementById('static');
  const ctx = canvas.getContext('2d');
  const log = document.getElementById('bootLog');
  const bar = document.getElementById('bootBar');
  const ERROR = 460, LINE = 170, HOLD = 280;       // milliseconds
  let frame = 0, fade, finish = null, seen = false;

  function noise(strength) {                        // dim static with a few torn lines, no hard flashes
    const { width: w, height: h } = canvas;
    const img = ctx.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 110;
      img.data.set([v * .55, v * .75, v + 40, 255 * strength], i);
    }
    ctx.putImageData(img, 0, 0);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,72,150,.4)' : 'rgba(64,200,255,.4)';
      ctx.fillRect(Math.random() * w * .4 - w * .2, Math.random() * h, w, 1 + Math.random() * 4);
    }
  }

  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(fade);
    box.hidden = true;
    box.className = 'transit';
  }

  function done() {
    if (!finish) return;
    const reveal = finish;
    finish = null;
    cancelAnimationFrame(frame);
    reveal();
    box.classList.add('out');
    fade = setTimeout(stop, 220);
  }

  function play(draw) {
    const start = performance.now();
    const step = now => {
      if (draw(now - start) !== false) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  // Full boot the first time, a short glitch after that.
  function enter(lines, reveal) {
    stop();
    finish = reveal;
    const short = seen;
    seen = true;
    box.hidden = false;
    box.className = 'transit';
    log.textContent = '';
    bar.style.width = '0';
    play(t => {
      if (t < ERROR) return noise(.35 + .65 * t / ERROR);
      if (short) { done(); return false; }
      box.className = 'transit loading';
      const count = Math.min(lines.length, Math.floor((t - ERROR) / LINE) + 1);
      log.textContent = lines.slice(0, count).join('\n');
      bar.style.width = `${count / lines.length * 100}%`;
      if (t > ERROR + lines.length * LINE + HOLD) { done(); return false; }
    });
  }

  function leave() {
    stop();
    finish = null;
    box.hidden = false;
    box.className = 'transit quick';
    play(t => {
      if (t > 320) { stop(); return false; }
      noise(.75 * (1 - t / 320));
    });
  }

  for (const type of ['keydown', 'pointerdown']) addEventListener(type, e => {
    if (!finish) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    done();
  }, true);

  return { enter, leave, get busy() { return !!finish; } };
})();
