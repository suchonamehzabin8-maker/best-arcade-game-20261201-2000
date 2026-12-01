// Starparcel Run entities: the seeded random source, starfield, parcel lanes, parcels,
// void mines, particles and floating score text, plus the sprite drawing for each.
// The main loop in starparcel.js owns scoring and screens; this file owns the things
// that fly, sparkle and explode.
"use strict";

var StarparcelEntities = (function () {
  var FIELD_W = 1280;
  var FIELD_H = 720;
  var LANE_COUNT = 5;
  var LANE_TOP = 118;
  var LANE_BOTTOM = 648;

  // A small deterministic random source (mulberry32) so screenshot scenes repeat exactly.
  function makeRandom(seed) {
    var state = (seed >>> 0) || 1;
    return function nextRandom() {
      state = (state + 0x6d2b79f5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function laneY(lane) {
    var span = LANE_BOTTOM - LANE_TOP;
    return LANE_TOP + (span * lane) / (LANE_COUNT - 1);
  }

  function makeStars(random) {
    var stars = [];
    for (var i = 0; i < 150; i += 1) {
      stars.push({
        x: random() * FIELD_W,
        y: random() * FIELD_H,
        size: 0.8 + random() * 2.1,
        depth: 0.25 + random() * 0.75,
        twinkle: random() * Math.PI * 2
      });
    }
    return stars;
  }

  function updateStars(stars, dt, scrollSpeed) {
    for (var i = 0; i < stars.length; i += 1) {
      var star = stars[i];
      star.x -= scrollSpeed * star.depth * dt;
      star.twinkle += dt * 2.2;
      if (star.x < -4) {
        star.x = FIELD_W + 4;
        star.y = Math.random() * FIELD_H;
      }
    }
  }

  function drawStars(ctx, stars) {
    for (var i = 0; i < stars.length; i += 1) {
      var star = stars[i];
      var glow = 0.45 + 0.4 * Math.sin(star.twinkle);
      ctx.globalAlpha = glow * star.depth;
      ctx.fillStyle = "#cfe0ff";
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawLanes(ctx, scrollOffset) {
    ctx.save();
    ctx.strokeStyle = "rgba(110, 140, 255, 0.13)";
    ctx.lineWidth = 2;
    ctx.setLineDash([26, 30]);
    ctx.lineDashOffset = scrollOffset % 56;
    for (var lane = 0; lane < LANE_COUNT; lane += 1) {
      var y = laneY(lane);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(FIELD_W, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function spawnParcel(random, wave) {
    var lane = Math.floor(random() * LANE_COUNT);
    var gold = random() < 0.09;
    return {
      kind: gold ? "gold" : "parcel",
      x: FIELD_W + 40,
      y: laneY(lane) + (random() - 0.5) * 26,
      lane: lane,
      radius: gold ? 21 : 16,
      bobPhase: random() * Math.PI * 2,
      spin: (random() - 0.5) * 0.9,
      angle: 0,
      caught: false,
      missed: false
    };
  }

  function spawnMine(random, wave) {
    var lane = Math.floor(random() * LANE_COUNT);
    return {
      kind: "mine",
      x: FIELD_W + 40,
      y: laneY(lane) + (random() - 0.5) * 34,
      lane: lane,
      radius: 17,
      pulsePhase: random() * Math.PI * 2,
      spin: 0.6 + random() * 1.1,
      angle: random() * Math.PI * 2,
      nearMissCounted: false,
      spent: false
    };
  }

  function updateParcel(parcel, dt, speed) {
    parcel.x -= speed * dt;
    parcel.bobPhase += dt * 3.1;
    parcel.angle += parcel.spin * dt;
    if (parcel.x < -46) parcel.missed = true;
  }

  function updateMine(mine, dt, speed) {
    mine.x -= speed * dt;
    mine.pulsePhase += dt * 4.4;
    mine.angle += mine.spin * dt;
    if (mine.x < -50) mine.spent = true;
  }

  function drawParcel(ctx, parcel, time) {
    var bob = Math.sin(parcel.bobPhase) * 4;
    var x = parcel.x;
    var y = parcel.y + bob;
    var gold = parcel.kind === "gold";
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(parcel.angle) * 0.16);
    ctx.shadowBlur = gold ? 26 : 18;
    ctx.shadowColor = gold ? "#ffd75e" : "#3dff8e";
    ctx.fillStyle = gold ? "#ffcf4d" : "#2fe673";
    roundedRect(ctx, -15, -12, 30, 24, 5);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = gold ? "#a96f00" : "#0b7a3c";
    ctx.fillRect(-2.5, -12, 5, 24);
    ctx.fillRect(-15, -2.5, 30, 5);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, -15, 3.4, 0, Math.PI * 2);
    ctx.fill();
    if (gold) {
      ctx.strokeStyle = "rgba(255, 230, 150, 0.95)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 24 + Math.sin(time * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawMine(ctx, mine) {
    var pulse = 1 + Math.sin(mine.pulsePhase) * 0.12;
    ctx.save();
    ctx.translate(mine.x, mine.y);
    ctx.rotate(mine.angle);
    ctx.strokeStyle = "#8d9cc9";
    ctx.lineWidth = 3;
    for (var spike = 0; spike < 8; spike += 1) {
      var a = (spike / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11);
      ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
      ctx.stroke();
    }
    ctx.shadowBlur = 16;
    ctx.shadowColor = "#ff3b57";
    ctx.fillStyle = "#2a0f1e";
    ctx.beginPath();
    ctx.arc(0, 0, 13 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ff3b57";
    ctx.beginPath();
    ctx.arc(0, 0, 6.5 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd7de";
    ctx.beginPath();
    ctx.arc(-2, -2, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRocket(ctx, rocket, time) {
    ctx.save();
    ctx.translate(rocket.x, rocket.y);
    ctx.rotate(rocket.tilt);
    if (rocket.invulnerable > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.35;
    // Engine flame, longer while dashing.
    var flame = rocket.dashing > 0 ? 34 + Math.random() * 10 : 15 + Math.sin(time * 26) * 3;
    ctx.shadowBlur = 18;
    ctx.shadowColor = rocket.dashing > 0 ? "#ffe066" : "#57c8ff";
    ctx.fillStyle = rocket.dashing > 0 ? "#ffe066" : "#57c8ff";
    ctx.beginPath();
    ctx.moveTo(-13, -5);
    ctx.lineTo(-13 - flame, 0);
    ctx.lineTo(-13, 5);
    ctx.closePath();
    ctx.fill();
    // Hull: a bright courier dart with a cyan canopy.
    ctx.fillStyle = "#f4f8ff";
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-8, -11);
    ctx.lineTo(-15, -16);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-15, 16);
    ctx.lineTo(-8, 11);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#2f7bff";
    ctx.beginPath();
    ctx.moveTo(-8, -11);
    ctx.lineTo(-15, -16);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-15, 16);
    ctx.lineTo(-8, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#35d0ff";
    ctx.beginPath();
    ctx.arc(6, 0, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(7.4, -1.4, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function roundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function burstParticles(particles, x, y, color, count, speed) {
    for (var i = 0; i < count; i += 1) {
      var a = Math.random() * Math.PI * 2;
      var v = speed * (0.3 + Math.random() * 0.9);
      particles.push({
        x: x,
        y: y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.45 + Math.random() * 0.4,
        age: 0,
        size: 2 + Math.random() * 3,
        color: color
      });
    }
  }

  function updateParticles(particles, dt) {
    for (var i = particles.length - 1; i >= 0; i -= 1) {
      var p = particles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      if (p.age >= p.life) particles.splice(i, 1);
    }
  }

  function drawParticles(ctx, particles) {
    for (var i = 0; i < particles.length; i += 1) {
      var p = particles[i];
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function addFloatingText(texts, x, y, text, color, size) {
    texts.push({ x: x, y: y, text: text, color: color, size: size || 22, age: 0, life: 0.95 });
  }

  function updateFloatingTexts(texts, dt) {
    for (var i = texts.length - 1; i >= 0; i -= 1) {
      var t = texts[i];
      t.age += dt;
      t.y -= 46 * dt;
      if (t.age >= t.life) texts.splice(i, 1);
    }
  }

  function drawFloatingTexts(ctx, texts) {
    ctx.save();
    ctx.textAlign = "center";
    for (var i = 0; i < texts.length; i += 1) {
      var t = texts[i];
      ctx.globalAlpha = 1 - t.age / t.life;
      ctx.font = "700 " + t.size + "px 'Segoe UI', Arial, sans-serif";
      ctx.fillStyle = t.color;
      ctx.shadowBlur = 8;
      ctx.shadowColor = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return {
    FIELD_W: FIELD_W,
    FIELD_H: FIELD_H,
    LANE_COUNT: LANE_COUNT,
    makeRandom: makeRandom,
    laneY: laneY,
    makeStars: makeStars,
    updateStars: updateStars,
    drawStars: drawStars,
    drawLanes: drawLanes,
    spawnParcel: spawnParcel,
    spawnMine: spawnMine,
    updateParcel: updateParcel,
    updateMine: updateMine,
    drawParcel: drawParcel,
    drawMine: drawMine,
    drawRocket: drawRocket,
    burstParticles: burstParticles,
    updateParticles: updateParticles,
    drawParticles: drawParticles,
    addFloatingText: addFloatingText,
    updateFloatingTexts: updateFloatingTexts,
    drawFloatingTexts: drawFloatingTexts
  };
})();
