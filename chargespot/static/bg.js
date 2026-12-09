// ChargeSpot – animated energy-grid background for the app pages (2D canvas, lightweight)
(function () {
  var cv = document.getElementById('bgfx'); if (!cv) return;
  var cx = cv.getContext('2d'), W, H, DPR = Math.min(window.devicePixelRatio || 1, 2), G = 56;
  var pulses = [], rings = [], t0 = performance.now();
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function size() { W = innerWidth; H = innerHeight; cv.width = W * DPR; cv.height = H * DPR; cx.setTransform(DPR, 0, 0, DPR, 0, 0); }
  size(); addEventListener('resize', size);
  var COL = ['46,196,139', '46,196,139', '224,168,74'];
  function spawn() {
    var horiz = Math.random() < 0.5, c = COL[Math.random() < 0.8 ? (Math.random() < 0.5 ? 0 : 1) : 2];
    var lane = Math.floor(Math.random() * ((horiz ? H : W) / G + 1)) * G, dir = Math.random() < 0.5 ? 1 : -1;
    pulses.push({ horiz: horiz, lane: lane, pos: dir > 0 ? -120 : (horiz ? W : H) + 120, v: dir * (40 + Math.random() * 60), len: 70 + Math.random() * 110, c: c, life: 0 });
  }
  for (var i = 0; i < 5; i++) { spawn(); pulses[i].pos = Math.random() * (pulses[i].horiz ? W : H); }
  var blobs = [{ x: .85, y: -.05, r: 620, c: '46,196,139', a: .06, s: .00004 }, { x: .1, y: 1.05, r: 560, c: '46,196,139', a: .035, s: .00003 }];
  var last = performance.now();
  function frame(now) {
    var dt = Math.min((now - last) / 1000, .05), t = now - t0; last = now;
    cx.clearRect(0, 0, W, H);
    // drifting glows
    blobs.forEach(function (b, k) {
      var x = (b.x + Math.sin(t * b.s + k * 2) * .08) * W, y = (b.y + Math.cos(t * b.s * 1.3 + k) * .07) * H;
      var g = cx.createRadialGradient(x, y, 0, x, y, b.r); g.addColorStop(0, 'rgba(' + b.c + ',' + b.a + ')'); g.addColorStop(1, 'rgba(' + b.c + ',0)');
      cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    });
    // grid, slowly drifting
    var off = (t * 0.006) % G;
    cx.strokeStyle = 'rgba(160,190,180,.028)'; cx.lineWidth = 1; cx.beginPath();
    for (var x = -G + off; x < W + G; x += G) { cx.moveTo(x, 0); cx.lineTo(x, H); }
    for (var y = -G + off; y < H + G; y += G) { cx.moveTo(0, y); cx.lineTo(W, y); }
    cx.stroke();
    // energy pulses travelling along grid lines
    if (pulses.length < 7 && Math.random() < .02) spawn();
    cx.globalCompositeOperation = 'lighter';
    pulses = pulses.filter(function (p) {
      p.pos += p.v * dt; p.life += dt;
      var a = p.horiz ? [p.pos, p.lane + off] : [p.lane + off, p.pos], dir = p.v > 0 ? -1 : 1;
      var b = p.horiz ? [p.pos + dir * p.len, p.lane + off] : [p.lane + off, p.pos + dir * p.len];
      var g = cx.createLinearGradient(a[0], a[1], b[0], b[1]);
      g.addColorStop(0, 'rgba(' + p.c + ',.28)'); g.addColorStop(1, 'rgba(' + p.c + ',0)');
      cx.strokeStyle = g; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke();
      var h = cx.createRadialGradient(a[0], a[1], 0, a[0], a[1], 9); h.addColorStop(0, 'rgba(' + p.c + ',.22)'); h.addColorStop(1, 'rgba(' + p.c + ',0)');
      cx.fillStyle = h; cx.fillRect(a[0] - 9, a[1] - 9, 18, 18);
      if (false) rings.push({ x: a[0], y: a[1], r: 0, c: p.c });
      var lim = p.horiz ? W : H; return p.pos > -200 && p.pos < lim + 200;
    });
    // charge "nodes" pulsing at grid crossings
    rings = rings.filter(function (r) {
      r.r += dt * 40; var o = Math.max(0, .5 - r.r / 120);
      cx.strokeStyle = 'rgba(' + r.c + ',' + o + ')'; cx.lineWidth = 1.2; cx.beginPath(); cx.arc(r.x, r.y, r.r, 0, 6.283); cx.stroke();
      return o > 0;
    });
    cx.globalCompositeOperation = 'source-over';
    if (!still) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) last = performance.now(); });
})();
