// Coordinates are in the original 1774 × 887 ink drawing. The meadow, kite,
// clothing and shoes share that drawing's line weight at every display size.
(() => {
  const scene = document.getElementById("kite-scene");
  const ctx = scene.getContext("2d");
  const atlas = new Image();
  const motion = document.getElementById("meadow-toggle");
  const tau = Math.PI * 2;
  const { sin, cos } = Math;
  const stride = .88;
  // 30 strides, three kite orbits, two lateral passes and 22 grass repeats.
  const period = stride * 30;
  const frequency = tau / period;
  const speed = 462 / stride;
  let onscreen = false, frame = 0, time = 0, last = null;
  let kiteX = 491, kiteY = 110, gustStart = -10;

  // Cache the irregular cutouts once. Each joint has a local pivot.
  function cut(x, y, w, h, outline) {
    const tile = document.createElement("canvas");
    tile.width = w;
    tile.height = h;
    const pen = tile.getContext("2d");
    pen.translate(-x, -y);
    if (outline) pen.clip(new Path2D(outline));
    pen.drawImage(atlas, 0, 0);
    return () => ctx.drawImage(tile, x, y);
  }
  let torso, shorts, shoe, freeArm, spoolArm, kite;
  function prepare() {
    torso = cut(1308, 40, 260, 286,
      "M1337 205L1392 188L1355 43H1566V194L1469 208L1495 251L1458 282L1449 276L1435 319L1412 308L1377 303L1338 306L1316 293L1344 278L1370 248L1354 249Z");
    freeArm = cut(1238, 207, 124, 100,
      "M1243 268L1278 254L1305 228L1345 209L1353 235L1328 248L1297 275L1278 302L1244 292Z");
    spoolArm = cut(1461, 196, 142, 109,
      "M1464 274L1484 254L1497 265L1535 257L1548 248L1555 213L1585 196L1601 228L1583 270L1550 288L1539 280L1490 296Z");
    shorts = cut(1333, 297, 135, 101,
      "M1340 303L1401 302L1429 320L1467 350L1400 396L1385 371L1352 350L1337 330Z");
    shoe = cut(1482, 424, 108, 87,
      "M1483 456L1509 438L1516 449L1543 443L1571 430L1586 440L1575 462L1517 509L1494 476Z");
    kite = cut(192, 76, 382, 374,
      "M193 448L223 380L256 166L528 80L569 302L237 446Z");
    request();
  }

  function stroke(path, color, width) {
    ctx.beginPath();
    path(ctx);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function joint(draw, x, y, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.translate(-x, -y);
    draw();
    ctx.restore();
  }
  // Periodic cubic interpolation through contact, push-off, heel lift and flight.
  // Each row gives ankle x, ankle height above the ground and shoe rotation.
  const steps = [
    [76,38,.52], [47,35,.68], [18,35,.68], [-11,35,.68],
    [-40,37,.73], [-69,48,.91], [-103,64,1.16], [-134,86,1.46],
    [-138,115,1.72], [-112,134,1.93], [-70,136,1.93], [-19,128,1.7],
    [32,109,1.26], [76,89,.82], [107,69,.43], [100,52,.32]
  ];
  function ankle(phase) {
    const f = phase * steps.length;
    const n = Math.floor(f), u = f - n;
    return [0,1,2].map(col => {
      const [a,b,c,d] = [-1,0,1,2].map(i => steps[(n+i+steps.length)%steps.length][col]);
      return b + .5*u*(c-a+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)));
    });
  }
  function leg(phase, hipY, far) {
    const [x, above, rotation] = ankle(phase);
    const y = 510 - hipY - above;
    // Equal-length thigh and shin. Pick the forward-facing knee solution.
    const length = Math.hypot(x, y);
    const angle = Math.atan2(y,x) - Math.acos(Math.min(1,length / 198));
    const kneeX = 99*cos(angle), kneeY = 99*sin(angle);
    ctx.save();
    ctx.translate(far ? -9 : 7, 0);
    const skin = far ? "#cecece" : "#f4f4f4";
    const bone = p => {
      p.moveTo(36*cos(angle),36*sin(angle));
      p.lineTo(kneeX,kneeY);
      p.lineTo(x,y);
    };
    stroke(bone, "#050505", 39);
    stroke(bone, skin, 31);
    stroke(p => {
      p.moveTo(kneeX,kneeY);
      p.quadraticCurveTo(kneeX*.63+x*.37-4,kneeY*.63+y*.37, x,y);
    }, skin, 32);
    stroke(p => {
      p.moveTo(kneeX-6,kneeY+2);
      p.lineTo(kneeX-3,kneeY+6);
    }, "#999", 1.2);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(rotation);
    ctx.translate(-1501,-453);
    shoe();
    ctx.restore();
    ctx.rotate(angle - .78);
    ctx.translate(-1386,-321);
    shorts();
    ctx.restore();
  }

  function runner(t, x, drawLine) {
    const phase = (t / stride + .93) % 1;
    const beat = tau * phase;
    const hipY = 306 + 14*cos(2*beat - 1.6);
    const lean = .047 * sin(beat + .3);
    const arm = -.18 * cos(beat);
    // Carry the bridle endpoint through exactly the same joint transforms as the spool.
    const dx = 1480 + 91*cos(arm) + 30*sin(arm) - 1386;
    const dy = 269 + 91*sin(arm) - 30*cos(arm) - 321;
    drawLine(x + .65*(dx*cos(lean)-dy*sin(lean)), 482 + .65*(hipY-510+dx*sin(lean)+dy*cos(lean)));

    ctx.save();
    ctx.translate(x, 482);
    ctx.scale(.65,.65);
    ctx.translate(0, hipY - 510);
    leg((phase+.5)%1, hipY, true);
    ctx.fillStyle = "#181818";
    ctx.beginPath();
    ctx.ellipse(-2,-1,49,31,.16,0,tau);
    ctx.fill();
    leg(phase, hipY, false);
    ctx.rotate(lean);
    ctx.translate(-1386,-321);
    joint(spoolArm,1480,269,arm);
    torso();
    joint(freeArm,1350,225,-.5+.56*cos(beat));
    ctx.restore();
  }

  function fly(t, wind) {
    const drift = tau*t/8.8;
    kiteX = 490 + 30*sin(drift) + 9*sin(3*drift) - 26*wind;
    kiteY = 110 + 12*sin(2*drift-.3) + 6*sin(3*drift) - 12*wind;
    const tilt = .10*sin(drift+.8) + .055*sin(3*drift) - .12*wind;
    ctx.save();
    ctx.translate(kiteX,kiteY);
    ctx.rotate(tilt);
    ctx.scale(.51,.51);
    ctx.translate(-434,-239);
    kite();
    ctx.restore();
    const startX = kiteX + .51*(-221*cos(tilt)-190*sin(tilt));
    const startY = kiteY + .51*(-221*sin(tilt)+190*cos(tilt));
    const tail = u => [
      startX - 195*u,
      startY + 55*u + (10+wind*6)*Math.sin(11*u-t*frequency*15)*Math.min(1,5*u) + 7*u*sin(2*drift-6*u)
    ];
    for (let i=0;i<48;i++) {
      const [x,y] = tail(i/48), [a,b] = tail((i+1)/48);
      stroke(p => {p.moveTo(x,y);p.lineTo(a,b)}, "#eee", 1.8 + 3.5*(i/48)**3);
    }
    for (const u of [.23,.54]) {
      const [x,y] = tail(u);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(.42*sin(t*frequency*15-11*u));
      ctx.drawImage(atlas, 723, 301, 54, 53, -12,-12,24,24);
      ctx.restore();
    }
  }

  function meadow(t,wind) {
    ctx.drawImage(atlas,0,562,1774,325,0,221,1774,325);
    // Stems bend around their roots in small, out-of-phase groups.
    for (let i=0;i<122;i++) {
      const x = (i*317)%1774;
      const y = 505 + 17*sin(i*42) - 44*cos(x*.003);
      const h = 11+10*cos(i*3.7);
      const bend = (3+wind*3)*sin(t*frequency*10+x*.024) + h*.34;
      stroke(p => {p.moveTo(x,y);p.quadraticCurveTo(x+3,y-h*.6,x+bend,y-h)}, "#909090",1);
      if (i%12 === 0) {
        ctx.save();
        ctx.translate(x+bend,y-h);
        ctx.rotate(bend*.06);
        for(let j=0;j<7;j++) {
          ctx.rotate(tau/7);
          stroke(p=>{p.moveTo(0,1);p.lineTo(0,4)}, "#eee",1.4);
        }
        ctx.restore();
      }
    }
  }
  function birds(t) {
    for (let i=0;i<2;i++) {
      const u = ((t+3.5-i*.62)%period)/15;
      if (u>1) continue;
      const x = 1860-2010*u, y = 142+27*sin(6*u)+i*24;
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(i ? .7 : 1,i ? .7 : 1);
      const wing = 8 + 5*sin(29*frequency*t+i) * Math.max(0,sin(9*frequency*t+i));
      stroke(p=>{
        p.moveTo(-19,-wing);
        p.quadraticCurveTo(-7,-wing-1,0,0);
        p.quadraticCurveTo(5,-wing,18,-wing-3);
      }, "#f1f1f1",2);
      ctx.restore();
    }
  }
  function paint(clock) {
    const t = clock % period;
    ctx.clearRect(0,0,1774,555);
    ctx.lineCap = ctx.lineJoin = "round";
    const gust = Math.max(0,Math.min(1,(clock-gustStart)/2.7));
    const wind = sin(Math.PI*gust)**2;
    const x = 1110 + 44*sin(tau*t/13.2);
    meadow(t,wind);
    birds(t);
    fly(t,wind);
    runner(t,x,(handX,handY) => {
      const sag = 98+12*sin(t*frequency*7)-40*wind;
      stroke(p=>{
        p.moveTo(kiteX,kiteY);
        p.quadraticCurveTo((kiteX+handX)/2,(kiteY+handY)/2+sag,handX,handY);
      },"#bdbdbd",1.65);
    });
    // Passing grass tracks the planted foot, while distant hills stay still.
    for(let i=0;i<46;i++) {
      const dx = ((i*13.7-speed*t)%630+630)%630-315;
      const y = 494+9*sin(i*29);
      ctx.globalAlpha = .7 * Math.max(0,1-(dx/315)**2);
      stroke(p=>{
        p.moveTo(x+dx,y);
        p.lineTo(x+dx+7,y-4-4*cos(i*8));
      },"#ccc",1.4);
    }
    ctx.globalAlpha = 1;
  }
  function request() {
    if (onscreen && !document.hidden && torso && !frame) frame = requestAnimationFrame(render);
  }
  function render(now) {
    frame = 0;
    if (!onscreen || document.hidden) return;
    const moving = !motion.hidden && motion.dataset.paused !== "true";
    if (moving && last !== null) {
      if (now-last < 1000/48-1) return request();
      time += Math.min(now-last,80)/1000;
    }
    last = moving ? now : null;
    paint(time);
    if (moving) request();
  }
  new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    last = null;
    if (onscreen && !atlas.src) {
      atlas.onload = prepare;
      atlas.src = "assets/meadow.png";
    }
    request();
  }, {rootMargin:"0px 0px 60px"}).observe(scene);
  document.addEventListener("digest-playback",()=>{ last=null;request(); });
  function breeze(event) {
    const rect = scene.getBoundingClientRect();
    const x = (event.clientX-rect.left)*1774/rect.width;
    const y = (event.clientY-rect.top)*555/rect.height;
    if (!motion.hidden && motion.dataset.paused !== "true" && Math.hypot(x-kiteX,y-kiteY)<145 && time-gustStart>3) gustStart=time;
  }
  scene.addEventListener("pointermove",breeze);
  scene.addEventListener("pointerdown",breeze);
})();
