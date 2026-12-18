// Draw in page coordinates, then project each sheet onto the same 30° grid.
const canvas = document.getElementById("papers");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const toggle = document.getElementById("motion-toggle");
let visible = false, paused = false, frame = 0, pointer = null;
let elapsed = 0, previous = null;
const cycle = (time, period) => Math.sin(Math.PI * time / period) ** 2;
const clamp = value => Math.max(0, Math.min(1, value));
const smooth = value => clamp(value) ** 2 * (3 - 2 * clamp(value));

function drawPapers(now) {
  frame = 0;
  if (!visible || document.hidden) return;
  const running = !reduced.matches && !paused;
  // Use visible time so returning to the tab never skips a stroke.
  if (running && previous !== null) {
    const delta = now - previous;
    if (delta < 1000 / 30 - 1) return requestDraw();
    elapsed += Math.min(delta, 100) / 1000;
  }
  previous = running ? now : null;
  const t = reduced.matches ? 0 : elapsed;

  const ctx = canvas.getContext("2d");
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const ratio = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const slope = 1 / Math.sqrt(3);
  const pitch = w < 700 ? 36 : 56;
  const line = (x, y, u, v, color, width = 1) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side < 0 ? 0 : w, 0);
    ctx.scale(-side, 1);
    const fade = ctx.createLinearGradient(0, 0, w * .46, 0);
    fade.addColorStop(0, "#ffffff26");
    fade.addColorStop(1, "#ffffff00");
    const origin = 320 - Math.ceil(w * slope / pitch + 320 / pitch) * pitch;
    for (let y = origin; y < h + w; y += pitch) {
      for (const sign of [-1, 1]) line(0, y, w / 2, y + sign * w / 2 * slope, fade, .8);
    }
    // Trace individual grid lines through the pointer, snapping to the nearest crossing.
    if (pointer && running) {
      const px = side < 0 ? pointer.x : w - pointer.x;
      if (px < w * .43) {
        const strength = 1 - smooth((px / w - .24) / .19);
        const light = ctx.createRadialGradient(px, pointer.y, 0, px, pointer.y, 148);
        light.addColorStop(0, "rgba(255,255,255," + strength * .64 + ")");
        light.addColorStop(1, "#fff0");
        for (const direction of [-1, 1]) {
          const y = 320 + pitch * Math.round((pointer.y - 320 - direction * px * slope) / pitch);
          line(0, y, w / 2, y + direction * slope * w / 2, light, 1.2);
        }
      }
    }
    const sweep = (t + (side > 0 ? 7 : 0)) % 14;
    if (!reduced.matches && sweep < 7) {
      const distance = Math.min(520, .48 * w);
      const x = distance * (sweep / 7);
      const y = 320 + pitch * 2 - x * slope;
      const glint = ctx.createLinearGradient(x - 95, y, x, y);
      glint.addColorStop(0, "#fff0");
      glint.addColorStop(1, "rgba(255,255,255," + (.36 * cycle(sweep, 7)) + ")");
      line(x - 95, y + 95 * slope, x, y, glint, 1.5);
    }
    for (let i = 1; i < 8; i++) {
      const x = i * pitch / (2 * slope);
      if (x > w * .32) break;
      const y = 320 + pitch * ((i % 3 - 1) * 3 + i / 2);
      line(x - 4, y, x + 4, y, "#777");
      line(x, y - 4, x, y + 4, "#777");
    }
    ctx.restore();
  }
  function stack(x, y, scale, graph, count) {
    ctx.save();
    const period = graph ? 17 : 14;
    const local = (t + (graph ? 3 : 0)) % period;
    const drift = reduced.matches ? 0 : 3 * Math.sin(2 * Math.PI * local / period);
    ctx.translate(x, y + drift);
    ctx.scale(scale, scale);
    for (let n = count; n >= 0; --n) {
      ctx.save();
      const phase = local - n * .17;
      const lift = reduced.matches ? 0 : smooth(phase / 1.25) - smooth((phase - 1.25) / 1.8);
      const shift = (graph ? 1 : -1) * (1 - n / count) * lift;
      ctx.translate(shift * 9, n * (graph ? 15 : 24) - Math.abs(shift) * 15);
      ctx.rotate(shift * .025);
      ctx.transform(.866, graph ? -.5 : .5, graph ? .866 : -.866, .5, 0, 0);
      ctx.translate(-74, -100);
      const surface = ctx.createLinearGradient(0, 0, 148, 200);
      surface.addColorStop(0, n ? "#121212" : "#252525");
      surface.addColorStop(1, "#0d0d0d");
      ctx.fillStyle = surface;
      ctx.fillRect(0, 0, 148, 200);
      ctx.strokeStyle = n ? "#555" : "#858585";
      ctx.lineWidth = 1;
      ctx.strokeRect(0, 0, 148, 200);
      if (!n) {
        line(16, 19, 96, 19, "#aaa", 4);
        line(16, 28, 72, 28, "#777", 2);
        line(16, 38, 132, 38, "#555");
        let tip;
        for (const col of [16, 78]) {
          for (let j = 0; j < 22; j++) {
            if (graph && j < 12) continue;
            const v = 48 + j * 6;
            const len = j % 7 === 6 ? 30 : 54 - (j * 19 + col) % 7;
            const writing = !graph && col === 78 && j >= 7 && j <= 13;
            const phase = (local - 3.2) * 1.48 - (j - 7);
            const progress = writing && !reduced.matches ? smooth(phase / .72) : 1;
            if (writing && phase >= 0 && phase < 1) {
              const back = j === 13 ? 0 : smooth((phase - .72) / .28);
              tip = ctx.getTransform().transformPoint({
                x: col + len * progress * (1 - back), y: v + 6 * back
              });
              tip.y -= Math.sin(back * Math.PI) * 7 * scale * ratio;
            }
            // Fade the written lines back to their guides before the next pass.
            if (writing && !reduced.matches) {
              line(col, v, col + len, v, "#353535");
              ctx.globalAlpha = 1 - smooth((local - 11.5) / 2.5);
            }
            line(col, v, col + len * progress, v, j % 7 ? "#696969" : "#aaa", j % 7 ? 1 : 2);
            ctx.globalAlpha = 1;
          }
        }
        if (graph) {
          for (let j = 0; j < 5; j++) line(17, 50 + 14*j, 131, 50 + 14*j, "#393939");
          const morph = reduced.matches ? 0 : cycle(local, period);
          const trace = reduced.matches ? 0 : smooth((local - 3) / 10);
          const curve = x => 102 - (45 - 12 * morph) * Math.exp(-(((x - 68 + 25*morph) / 23) ** 2))
            - 22 * morph * Math.exp(-(((x - 87) / 13) ** 2));
          ctx.beginPath();
          for (let i = 0; i <= 110; i++) ctx.lineTo(19 + i, curve(i));
          ctx.strokeStyle = "#ccc";
          ctx.lineWidth = 1.6;
          ctx.stroke();
          if (trace > 0 && trace < 1) {
            ctx.save();
            ctx.globalAlpha = Math.min(1, 12 * cycle(trace, 1));
            const x = 110 * trace;
            line(19+x, curve(x), 19+x, 106, "#999");
            ctx.beginPath();
            ctx.arc(19+x, curve(x), 3, 0, Math.PI*2);
            ctx.fillStyle = "white";
            ctx.fill();
            ctx.restore();
          }
          line(18, 48, 18, 106, "#777");
          line(18, 106, 132, 106, "#777");
        }
        line(68, 188, 80, 188, "#666");
        if (tip) {
          // The nib follows the projected endpoint but the barrel rises out of the page.
          ctx.save();
          ctx.setTransform(ratio, 0, 0, ratio, tip.x, tip.y);
          ctx.scale(scale, scale);
          ctx.rotate(.55);
          ctx.globalAlpha = smooth((local - 3.2) / .35) * (1 - smooth((local - 7.57) / .35));
          ctx.fillStyle = "#262626";
          ctx.strokeStyle = "#ddd";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0,0);
          ctx.lineTo(-4,-14);
          ctx.lineTo(-4,-83);
          ctx.quadraticCurveTo(0,-87,4,-83);
          ctx.lineTo(4,-14);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          line(-4,-14,4,-14,"#eee");
          line(-4,-73,4,-73,"#eee");
          line(-1,-16,-1,-71,"#888");
          ctx.restore();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }
  const size = Math.min(1.24, w / 1240);
  if (w >= 900) {
    const inset = Math.min(.14 * w, (w - 620) / 2 - 151 * size);
    stack(inset, 294, size, false, 3);
    stack(w - inset, 337, size, true, 4);
  }
  if (running) requestDraw();
}

function requestDraw() {
  if (visible && !frame && !document.hidden) frame = requestAnimationFrame(drawPapers);
}
new ResizeObserver(requestDraw).observe(canvas);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  previous = null;
  requestDraw();
}).observe(canvas);
function syncPlayback() {
  previous = null;
  pointer = null;
  const meadowToggle = document.getElementById("meadow-toggle");
  meadowToggle.hidden = toggle.hidden = reduced.matches;
  toggle.setAttribute("aria-label", paused ? "Play background animation" : "Pause background animation");
  meadowToggle.dataset.paused = toggle.dataset.paused = String(paused);
  meadowToggle.setAttribute("aria-label", toggle.getAttribute("aria-label"));
  document.dispatchEvent(new Event("digest-playback"));
  requestDraw();
}
document.getElementById("meadow-toggle").onclick = () => toggle.click();
toggle.addEventListener("click", () => {
  paused = !paused;
  syncPlayback();
});
document.addEventListener("visibilitychange", syncPlayback);
reduced.addEventListener("change", syncPlayback);
syncPlayback();
canvas.parentElement.addEventListener("pointermove", event => {
  if (!visible || paused || reduced.matches || event.pointerType === "touch") return;
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left, y = event.clientY - rect.top;
  if (y > 585 || (x > rect.width * .43 && x < rect.width * .57)) {
    if (pointer) {
      pointer = null;
      requestDraw();
    }
    return;
  }
  pointer = {x, y};
  requestDraw();
});
canvas.parentElement.addEventListener("pointerleave", () => {
  pointer = null;
  requestDraw();
});
