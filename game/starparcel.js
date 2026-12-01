// Starparcel Run — main loop, input, scoring, waves and screens.
// Fly the courier rocket through the parcel lanes: catch glowing parcels to build a
// combo multiplier, skim void mines for near-miss points, and spend dash charges to
// burst through danger. Every 20 seconds a new wave flies faster and thicker.
"use strict";

(function () {
  var E = StarparcelEntities;
  var A = StarparcelAudio;
  var W = E.FIELD_W;
  var H = E.FIELD_H;

  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var statusEl = document.getElementById("status");

  var SCREEN_TITLE = "title";
  var SCREEN_PLAY = "play";
  var SCREEN_PAUSE = "pause";
  var SCREEN_OVER = "over";

  var WAVE_SECONDS = 20;
  var ROCKET_SPEED = 440;
  var DASH_SPEED = 1080;
  var DASH_SECONDS = 0.22;
  var MAX_DASH_CHARGES = 3;
  var PARCELS_PER_CHARGE = 5;
  var NEAR_MISS_POINTS = 25;
  var NEAR_MISS_RANGE = 66;
  var BEST_KEY = "starparcel-run-best";

  function loadBest() {
    try {
      var value = parseInt(window.localStorage.getItem(BEST_KEY), 10);
      return isNaN(value) ? 0 : value;
    } catch (err) {
      return 0;
    }
  }

  function saveBest(value) {
    try {
      window.localStorage.setItem(BEST_KEY, String(value));
    } catch (err) {
      // Storage can be unavailable (private mode); the run still counts on screen.
    }
  }

  function freshState(random) {
    return {
      screen: SCREEN_TITLE,
      time: 0,
      score: 0,
      best: loadBest(),
      newBest: false,
      wave: 1,
      waveTime: 0,
      waveBanner: 0,
      hearts: 3,
      combo: 0,
      bestCombo: 0,
      parcelsCaught: 0,
      parcelsSinceCharge: 0,
      dashCharges: MAX_DASH_CHARGES,
      shake: 0,
      scroll: 0,
      parcelTimer: 0.4,
      mineTimer: 1.1,
      rocket: {
        x: 240,
        y: H / 2,
        vx: 0,
        vy: 0,
        radius: 16,
        tilt: 0,
        dashing: 0,
        dashDirX: 1,
        dashDirY: 0,
        invulnerable: 0
      },
      parcels: [],
      mines: [],
      particles: [],
      texts: [],
      stars: E.makeStars(random)
    };
  }

  var params = new URLSearchParams(window.location.search);
  var shotName = params.get("shot");
  var seed = parseInt(params.get("seed") || "7", 10);
  var random = E.makeRandom(isNaN(seed) ? 7 : seed);
  var state = freshState(random);

  var keys = {};
  var mouse = { x: W / 2, y: H / 2, active: false, lastMove: -10 };

  function announce(message) {
    if (statusEl) statusEl.textContent = message;
  }

  function multiplier() {
    return Math.min(5, 1 + Math.floor(state.combo / 3));
  }

  function entitySpeed() {
    return Math.min(560, 235 + state.wave * 30);
  }

  function parcelInterval() {
    return Math.max(0.5, 0.88 - state.wave * 0.03);
  }

  function mineInterval() {
    return Math.max(0.5, 1.75 - state.wave * 0.15);
  }

  function startRun() {
    var best = state.best;
    state = freshState(random);
    state.best = best;
    state.screen = SCREEN_PLAY;
    state.waveBanner = 1.6;
    A.unlock();
    A.launch();
    A.startBass();
    announce("Run started. Catch parcels, dodge mines.");
  }

  function endRun() {
    state.screen = SCREEN_OVER;
    state.newBest = state.score > state.best;
    if (state.newBest) {
      state.best = state.score;
      saveBest(state.best);
    }
    A.stopBass();
    A.gameOver();
    announce("Run over. Final score " + state.score + ". Best score " + state.best + ".");
  }

  function catchParcel(parcel) {
    var mult = multiplier();
    var points = (parcel.kind === "gold" ? 100 : 10) * mult;
    state.score += points;
    state.combo += 1;
    if (state.combo > state.bestCombo) state.bestCombo = state.combo;
    state.parcelsCaught += 1;
    state.parcelsSinceCharge += 1;
    if (state.parcelsSinceCharge >= PARCELS_PER_CHARGE) {
      state.parcelsSinceCharge = 0;
      if (state.dashCharges < MAX_DASH_CHARGES) {
        state.dashCharges += 1;
        E.addFloatingText(state.texts, state.rocket.x, state.rocket.y - 34, "DASH +1", "#ffe066", 18);
      }
    }
    parcel.caught = true;
    E.burstParticles(state.particles, parcel.x, parcel.y, parcel.kind === "gold" ? "#ffd75e" : "#3dff8e", 14, 190);
    E.addFloatingText(state.texts, parcel.x, parcel.y - 18, "+" + points, parcel.kind === "gold" ? "#ffd75e" : "#3dff8e", parcel.kind === "gold" ? 26 : 21);
    if (parcel.kind === "gold") A.goldParcel();
    else A.catchParcel(state.combo);
  }

  function missParcel(parcel) {
    if (state.combo >= 3) {
      E.addFloatingText(state.texts, 90, parcel.y, "COMBO LOST", "#ff8fa3", 17);
    }
    state.combo = 0;
  }

  function hitMine(mine) {
    mine.spent = true;
    state.hearts -= 1;
    state.combo = 0;
    state.shake = 0.4;
    state.rocket.invulnerable = 1.6;
    E.burstParticles(state.particles, mine.x, mine.y, "#ff3b57", 26, 280);
    E.burstParticles(state.particles, mine.x, mine.y, "#ffb3c0", 10, 170);
    E.addFloatingText(state.texts, state.rocket.x, state.rocket.y - 36, "HULL HIT!", "#ff5c74", 24);
    A.hit();
    announce("Mine hit. " + state.hearts + " hull hearts left.");
    if (state.hearts <= 0) endRun();
  }

  function tryDash(dirX, dirY) {
    if (state.screen !== SCREEN_PLAY) return;
    if (state.dashCharges <= 0 || state.rocket.dashing > 0) return;
    var len = Math.hypot(dirX, dirY);
    if (len < 0.01) {
      dirX = 1;
      dirY = 0;
      len = 1;
    }
    state.dashCharges -= 1;
    state.rocket.dashing = DASH_SECONDS;
    state.rocket.dashDirX = dirX / len;
    state.rocket.dashDirY = dirY / len;
    state.rocket.invulnerable = Math.max(state.rocket.invulnerable, DASH_SECONDS + 0.06);
    A.dash();
  }

  function inputDirection() {
    var dx = 0;
    var dy = 0;
    if (keys.ArrowLeft || keys.KeyA) dx -= 1;
    if (keys.ArrowRight || keys.KeyD) dx += 1;
    if (keys.ArrowUp || keys.KeyW) dy -= 1;
    if (keys.ArrowDown || keys.KeyS) dy += 1;
    return { x: dx, y: dy, fromKeys: dx !== 0 || dy !== 0 };
  }

  function moveRocket(dt, autopilotTarget) {
    var rocket = state.rocket;
    if (rocket.dashing > 0) {
      rocket.dashing -= dt;
      rocket.vx = rocket.dashDirX * DASH_SPEED;
      rocket.vy = rocket.dashDirY * DASH_SPEED;
      E.burstParticles(state.particles, rocket.x - 14, rocket.y, "#ffe066", 2, 60);
    } else if (autopilotTarget) {
      var ax = autopilotTarget.x - rocket.x;
      var ay = autopilotTarget.y - rocket.y;
      var dist = Math.hypot(ax, ay) || 1;
      var speed = Math.min(ROCKET_SPEED, dist * 6);
      rocket.vx = (ax / dist) * speed;
      rocket.vy = (ay / dist) * speed;
    } else {
      var dir = inputDirection();
      if (dir.fromKeys) {
        var len = Math.hypot(dir.x, dir.y);
        rocket.vx = (dir.x / len) * ROCKET_SPEED;
        rocket.vy = (dir.y / len) * ROCKET_SPEED;
      } else if (mouse.active && state.time - mouse.lastMove < 4) {
        var mx = mouse.x - rocket.x;
        var my = mouse.y - rocket.y;
        var mDist = Math.hypot(mx, my);
        if (mDist > 6) {
          var mSpeed = Math.min(ROCKET_SPEED, mDist * 7);
          rocket.vx = (mx / mDist) * mSpeed;
          rocket.vy = (my / mDist) * mSpeed;
        } else {
          rocket.vx *= 0.8;
          rocket.vy *= 0.8;
        }
      } else {
        rocket.vx *= 0.86;
        rocket.vy *= 0.86;
      }
    }
    rocket.x += rocket.vx * dt;
    rocket.y += rocket.vy * dt;
    rocket.x = Math.max(34, Math.min(W - 34, rocket.x));
    rocket.y = Math.max(96, Math.min(H - 40, rocket.y));
    rocket.tilt = Math.max(-0.42, Math.min(0.42, rocket.vy / 900));
    if (rocket.invulnerable > 0) rocket.invulnerable -= dt;
  }

  function stepGame(dt, autopilotTarget) {
    state.time += dt;
    state.scroll += entitySpeed() * dt;
    E.updateStars(state.stars, dt, entitySpeed() * 0.32);
    if (state.waveBanner > 0) state.waveBanner -= dt;
    if (state.shake > 0) state.shake -= dt;

    state.waveTime += dt;
    if (state.waveTime >= WAVE_SECONDS) {
      state.waveTime = 0;
      state.wave += 1;
      state.waveBanner = 1.6;
      A.wave();
      announce("Wave " + state.wave + ". Faster lanes, more mines.");
    }

    moveRocket(dt, autopilotTarget);

    state.parcelTimer -= dt;
    if (state.parcelTimer <= 0) {
      state.parcels.push(E.spawnParcel(random, state.wave));
      state.parcelTimer = parcelInterval() * (0.7 + random() * 0.6);
    }
    state.mineTimer -= dt;
    if (state.mineTimer <= 0) {
      state.mines.push(E.spawnMine(random, state.wave));
      state.mineTimer = mineInterval() * (0.7 + random() * 0.6);
    }

    var rocket = state.rocket;
    var speed = entitySpeed();
    var i;
    for (i = state.parcels.length - 1; i >= 0; i -= 1) {
      var parcel = state.parcels[i];
      E.updateParcel(parcel, dt, speed);
      var pDist = Math.hypot(parcel.x - rocket.x, parcel.y - rocket.y);
      if (!parcel.caught && pDist < parcel.radius + rocket.radius + 4) {
        catchParcel(parcel);
      }
      if (parcel.missed && !parcel.caught) missParcel(parcel);
      if (parcel.caught || parcel.missed) state.parcels.splice(i, 1);
    }
    for (i = state.mines.length - 1; i >= 0; i -= 1) {
      var mine = state.mines[i];
      var beforeX = mine.x;
      E.updateMine(mine, dt, speed);
      var mDist = Math.hypot(mine.x - rocket.x, mine.y - rocket.y);
      if (!mine.spent && mDist < mine.radius + rocket.radius - 2 && rocket.invulnerable <= 0) {
        hitMine(mine);
        if (state.screen !== SCREEN_PLAY) return;
      } else if (!mine.nearMissCounted && beforeX >= rocket.x && mine.x < rocket.x) {
        mine.nearMissCounted = true;
        if (Math.abs(mine.y - rocket.y) < NEAR_MISS_RANGE && mDist >= mine.radius + rocket.radius - 2) {
          state.score += NEAR_MISS_POINTS;
          E.addFloatingText(state.texts, rocket.x + 10, rocket.y - 30, "+" + NEAR_MISS_POINTS + " NEAR MISS", "#7dd7ff", 18);
          A.nearMiss();
        }
      }
      if (mine.spent) state.mines.splice(i, 1);
    }

    E.updateParticles(state.particles, dt);
    E.updateFloatingTexts(state.texts, dt);
  }

  function stepTitleBackdrop(dt) {
    state.time += dt;
    state.scroll += 90 * dt;
    E.updateStars(state.stars, dt, 42);
    var i;
    for (i = state.parcels.length - 1; i >= 0; i -= 1) {
      E.updateParcel(state.parcels[i], dt, 90);
      if (state.parcels[i].missed) state.parcels.splice(i, 1);
    }
    for (i = state.mines.length - 1; i >= 0; i -= 1) {
      E.updateMine(state.mines[i], dt, 90);
      if (state.mines[i].spent) state.mines.splice(i, 1);
    }
    state.rocket.y = H / 2 + 190 + Math.sin(state.time * 1.6) * 12;
    state.rocket.x = W / 2;
    state.rocket.tilt = Math.sin(state.time * 1.6) * 0.08;
    E.updateParticles(state.particles, dt);
    E.updateFloatingTexts(state.texts, dt);
  }

  // ---- drawing -------------------------------------------------------------

  function drawBackground() {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0a1030");
    grad.addColorStop(0.55, "#070b22");
    grad.addColorStop(1, "#05070f");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    var nebula = ctx.createRadialGradient(W * 0.78, H * 0.2, 40, W * 0.78, H * 0.2, 430);
    nebula.addColorStop(0, "rgba(96, 84, 220, 0.20)");
    nebula.addColorStop(1, "rgba(96, 84, 220, 0)");
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, W, H);
    var nebula2 = ctx.createRadialGradient(W * 0.12, H * 0.85, 30, W * 0.12, H * 0.85, 360);
    nebula2.addColorStop(0, "rgba(32, 120, 190, 0.16)");
    nebula2.addColorStop(1, "rgba(32, 120, 190, 0)");
    ctx.fillStyle = nebula2;
    ctx.fillRect(0, 0, W, H);
    E.drawStars(ctx, state.stars);
    E.drawLanes(ctx, state.scroll);
  }

  function drawHeart(x, y, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-11, -3, -6, -12, 0, -6);
    ctx.bezierCurveTo(6, -12, 11, -3, 0, 7);
    ctx.closePath();
    if (filled) {
      ctx.shadowBlur = 9;
      ctx.shadowColor = "#ff3b57";
      ctx.fillStyle = "#ff3b57";
      ctx.fill();
    } else {
      ctx.strokeStyle = "rgba(255, 120, 145, 0.4)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDashPip(x, y, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(2, -10);
    ctx.lineTo(-5, 2);
    ctx.lineTo(-1, 2);
    ctx.lineTo(-3, 10);
    ctx.lineTo(5, -2);
    ctx.lineTo(1, -2);
    ctx.closePath();
    if (filled) {
      ctx.shadowBlur = 9;
      ctx.shadowColor = "#ffd75e";
      ctx.fillStyle = "#ffd75e";
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(160, 170, 210, 0.28)";
      ctx.fill();
    }
    ctx.restore();
  }

  function comboColor(mult) {
    if (mult >= 5) return "#ff9de2";
    if (mult >= 4) return "#ffd75e";
    if (mult >= 3) return "#ffb84d";
    if (mult >= 2) return "#3dff8e";
    return "#9fb4e8";
  }

  function drawHud() {
    ctx.save();
    // Hull hearts, top-left corner.
    ctx.textAlign = "left";
    ctx.font = "700 13px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#aebfe9";
    ctx.fillText("HULL", 26, 34);
    for (var h = 0; h < 3; h += 1) drawHeart(86 + h * 26, 30, h < state.hearts);

    // Score at the top, combo beneath it.
    ctx.textAlign = "center";
    ctx.shadowBlur = 14;
    ctx.shadowColor = "rgba(140, 180, 255, 0.65)";
    ctx.font = "800 44px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(state.score).padStart(6, "0"), W / 2, 52);
    ctx.shadowBlur = 0;
    ctx.font = "700 12px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#8fa3d9";
    ctx.fillText("S C O R E", W / 2, 72);
    var mult = multiplier();
    ctx.font = "800 21px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = comboColor(mult);
    if (state.combo > 0) {
      ctx.fillText("COMBO x" + mult + "  ·  " + state.combo + " in a row", W / 2, 100);
    } else {
      ctx.globalAlpha = 0.75;
      ctx.fillText("Catch parcels to build a combo", W / 2, 100);
      ctx.globalAlpha = 1;
    }

    // Wave number and dash charges, top-right corner.
    ctx.textAlign = "right";
    ctx.font = "700 13px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#aebfe9";
    ctx.fillText("WAVE", W - 26, 34);
    ctx.font = "800 34px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(state.wave), W - 26, 66);
    ctx.font = "700 12px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#aebfe9";
    ctx.fillText("DASH", W - 26, 90);
    for (var d = 0; d < MAX_DASH_CHARGES; d += 1) {
      drawDashPip(W - 36 - (MAX_DASH_CHARGES - 1 - d) * 20, 106, d < state.dashCharges);
    }

    // Controls reminder along the bottom edge.
    ctx.textAlign = "left";
    ctx.font = "600 13px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "rgba(159, 180, 232, 0.72)";
    ctx.fillText("WASD / Arrows / Mouse — fly    SPACE / Click — dash    P — pause    M — sound", 26, H - 16);
    ctx.textAlign = "right";
    ctx.fillText("Best " + state.best.toLocaleString("en-US"), W - 26, H - 16);
    ctx.restore();

    if (state.waveBanner > 0 && state.screen === SCREEN_PLAY) {
      var alpha = Math.min(1, state.waveBanner);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = "center";
      ctx.font = "800 54px 'Segoe UI', Arial, sans-serif";
      ctx.fillStyle = "#ffffff";
      ctx.shadowBlur = 22;
      ctx.shadowColor = "#57c8ff";
      ctx.fillText("WAVE " + state.wave, W / 2, H / 2 - 40);
      ctx.font = "700 18px 'Segoe UI', Arial, sans-serif";
      ctx.fillStyle = "#bcd2ff";
      ctx.fillText(state.wave === 1 ? "Catch the parcels — dodge the mines" : "Faster lanes — thicker minefields", W / 2, H / 2 - 8);
      ctx.restore();
    }
  }

  function drawWorld() {
    var i;
    for (i = 0; i < state.parcels.length; i += 1) E.drawParcel(ctx, state.parcels[i], state.time);
    for (i = 0; i < state.mines.length; i += 1) E.drawMine(ctx, state.mines[i]);
    E.drawParticles(ctx, state.particles);
    E.drawRocket(ctx, state.rocket, state.time);
    E.drawFloatingTexts(ctx, state.texts);
  }

  function drawTitle() {
    ctx.save();
    ctx.textAlign = "center";
    var titleGrad = ctx.createLinearGradient(0, 150, 0, 240);
    titleGrad.addColorStop(0, "#ffffff");
    titleGrad.addColorStop(0.6, "#bcd8ff");
    titleGrad.addColorStop(1, "#7dd7ff");
    ctx.font = "800 84px 'Segoe UI', Arial, sans-serif";
    ctx.shadowBlur = 26;
    ctx.shadowColor = "rgba(87, 200, 255, 0.55)";
    ctx.fillStyle = titleGrad;
    ctx.fillText("STARPARCEL RUN", W / 2, 222);
    ctx.shadowBlur = 0;
    ctx.font = "700 24px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#3dff8e";
    ctx.fillText("A courier arcade dash through the parcel lanes", W / 2, 264);
    ctx.font = "600 19px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#e8efff";
    ctx.fillText("Catch the glowing parcels · Dodge the void mines · Chain catches for combos", W / 2, 314);
    ctx.fillStyle = "#ffd75e";
    ctx.fillText("Near misses pay +25 · Gold parcels pay 100× · SPACE dashes through danger", W / 2, 344);
    var pulse = 0.85 + 0.15 * Math.sin(state.time * 3.4);
    ctx.globalAlpha = pulse;
    ctx.font = "800 27px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("CLICK OR PRESS ENTER TO LAUNCH", W / 2, 424);
    ctx.globalAlpha = 1;
    ctx.font = "600 16px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#9fb4e8";
    ctx.fillText("WASD / Arrows or Mouse — fly · SPACE / Click — dash · P — pause · M — sound", W / 2, 462);
    if (state.best > 0) {
      ctx.font = "700 17px 'Segoe UI', Arial, sans-serif";
      ctx.fillStyle = "#ffd75e";
      ctx.fillText("Best score: " + state.best.toLocaleString("en-US"), W / 2, 498);
    }
    ctx.restore();
  }

  function drawPause() {
    ctx.save();
    ctx.fillStyle = "rgba(4, 6, 16, 0.62)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.font = "800 56px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.shadowBlur = 18;
    ctx.shadowColor = "#57c8ff";
    ctx.fillText("PAUSED", W / 2, H / 2 - 30);
    ctx.shadowBlur = 0;
    ctx.font = "600 19px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#c9d8ff";
    ctx.fillText("Score " + state.score.toLocaleString("en-US") + " · Wave " + state.wave + " · Combo x" + multiplier(), W / 2, H / 2 + 12);
    ctx.fillText("Press P or click to keep flying · R restarts the run", W / 2, H / 2 + 46);
    ctx.restore();
  }

  function drawGameOver() {
    ctx.save();
    ctx.fillStyle = "rgba(4, 6, 16, 0.45)";
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = "center";
    ctx.font = "800 76px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#ff5c74";
    ctx.shadowBlur = 26;
    ctx.shadowColor = "rgba(255, 59, 87, 0.6)";
    ctx.fillText("RUN OVER", W / 2, 240);
    ctx.shadowBlur = 0;
    ctx.font = "700 17px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#aebfe9";
    ctx.fillText("F I N A L   S C O R E", W / 2, 288);
    ctx.font = "800 64px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(state.score.toLocaleString("en-US"), W / 2, 352);
    ctx.font = "600 19px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#e8efff";
    ctx.fillText(
      "Wave " + state.wave + "  ·  " + state.parcelsCaught + " parcels delivered  ·  Best combo x" + Math.min(5, 1 + Math.floor(state.bestCombo / 3)),
      W / 2,
      394
    );
    if (state.newBest) {
      ctx.font = "800 23px 'Segoe UI', Arial, sans-serif";
      ctx.fillStyle = "#ffd75e";
      ctx.fillText("★ NEW BEST SCORE ★", W / 2, 434);
    } else {
      ctx.font = "700 19px 'Segoe UI', Arial, sans-serif";
      ctx.fillStyle = "#9fb4e8";
      ctx.fillText("Best score: " + state.best.toLocaleString("en-US"), W / 2, 434);
    }
    var pulse = 0.85 + 0.15 * Math.sin(state.time * 3.4);
    ctx.globalAlpha = pulse;
    ctx.font = "800 24px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("PRESS R OR CLICK TO FLY AGAIN", W / 2, 490);
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (state.shake > 0) {
      var mag = state.shake * 16;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }
    drawBackground();
    drawWorld();
    ctx.restore();
    if (state.screen === SCREEN_PLAY || state.screen === SCREEN_PAUSE) drawHud();
    if (state.screen === SCREEN_TITLE) drawTitle();
    if (state.screen === SCREEN_PAUSE) drawPause();
    if (state.screen === SCREEN_OVER) {
      drawHud();
      drawGameOver();
    }
  }

  // ---- input ---------------------------------------------------------------

  function canvasPoint(event) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * W,
      y: ((event.clientY - rect.top) / rect.height) * H
    };
  }

  window.addEventListener("keydown", function (event) {
    var code = event.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].indexOf(code) !== -1) event.preventDefault();
    keys[code] = true;
    if (code === "KeyM") {
      var muted = A.toggleMute();
      announce(muted ? "Sound off." : "Sound on.");
      return;
    }
    if (state.screen === SCREEN_TITLE && (code === "Enter" || code === "Space")) {
      startRun();
      return;
    }
    if (state.screen === SCREEN_OVER && (code === "KeyR" || code === "Enter")) {
      startRun();
      return;
    }
    if (code === "KeyP") {
      if (state.screen === SCREEN_PLAY) {
        state.screen = SCREEN_PAUSE;
        A.stopBass();
        announce("Paused.");
      } else if (state.screen === SCREEN_PAUSE) {
        state.screen = SCREEN_PLAY;
        A.startBass();
        announce("Flying again.");
      }
      return;
    }
    if (code === "KeyR" && (state.screen === SCREEN_PLAY || state.screen === SCREEN_PAUSE)) {
      startRun();
      return;
    }
    if (code === "Space" && state.screen === SCREEN_PLAY && !event.repeat) {
      var dir = inputDirection();
      if (dir.fromKeys) tryDash(dir.x, dir.y);
      else if (mouse.active) tryDash(mouse.x - state.rocket.x, mouse.y - state.rocket.y);
      else tryDash(1, 0);
    }
  });

  window.addEventListener("keyup", function (event) {
    keys[event.code] = false;
  });

  canvas.addEventListener("mousemove", function (event) {
    var point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.active = true;
    mouse.lastMove = state.time;
  });

  canvas.addEventListener("mousedown", function (event) {
    var point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.active = true;
    mouse.lastMove = state.time;
    A.unlock();
    if (state.screen === SCREEN_TITLE || state.screen === SCREEN_OVER) {
      startRun();
    } else if (state.screen === SCREEN_PAUSE) {
      state.screen = SCREEN_PLAY;
      A.startBass();
    } else if (state.screen === SCREEN_PLAY) {
      tryDash(point.x - state.rocket.x, point.y - state.rocket.y);
    }
  });

  canvas.addEventListener("touchstart", function (event) {
    event.preventDefault();
    var touch = event.touches[0];
    var point = canvasPoint(touch);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.active = true;
    mouse.lastMove = state.time;
    A.unlock();
    if (state.screen === SCREEN_TITLE || state.screen === SCREEN_OVER) startRun();
    else if (state.screen === SCREEN_PLAY) tryDash(point.x - state.rocket.x, point.y - state.rocket.y);
  }, { passive: false });

  canvas.addEventListener("touchmove", function (event) {
    event.preventDefault();
    var point = canvasPoint(event.touches[0]);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.active = true;
    mouse.lastMove = state.time;
  }, { passive: false });

  // ---- screenshot staging ----------------------------------------------------
  // ?shot=title|play|wave|gameover fast-forwards the real rules with a simple
  // autopilot, freezes on a composed frame and raises window.__shotReady. It is a
  // demo/staging mode shipped with the game; normal play never reads the query.

  function autopilotTarget(reckless) {
    var rocket = state.rocket;
    var target = null;
    var bestScore = Infinity;
    var i;
    for (i = 0; i < state.parcels.length; i += 1) {
      var parcel = state.parcels[i];
      if (parcel.x < rocket.x - 30) continue;
      var cost = Math.abs(parcel.y - rocket.y) + Math.max(0, parcel.x - rocket.x) * 0.22;
      if (parcel.kind === "gold") cost -= 60;
      if (cost < bestScore) {
        bestScore = cost;
        // Stay left of centre: parcels fly to the rocket, the rocket need not chase right.
        target = { x: Math.min(parcel.x, rocket.x + 130, 470), y: parcel.y };
      }
    }
    if (reckless && state.mines.length > 0) {
      var mine = state.mines[0];
      return { x: mine.x, y: mine.y };
    }
    if (!target) target = { x: 300, y: H / 2 };
    for (i = 0; i < state.mines.length; i += 1) {
      var m = state.mines[i];
      var dx = m.x - rocket.x;
      if (dx > -10 && dx < 150 && Math.abs(m.y - target.y) < 78) {
        target.y = m.y + (target.y >= m.y ? 120 : -120);
        target.y = Math.max(120, Math.min(H - 60, target.y));
      }
    }
    return target;
  }

  function runAutopilot(seconds, reckless) {
    var dt = 1 / 60;
    var steps = Math.floor(seconds / dt);
    for (var i = 0; i < steps; i += 1) {
      stepGame(dt, autopilotTarget(reckless));
      if (state.screen !== SCREEN_PLAY) break;
    }
  }

  function scatterShowcase(parcelCount, mineCount, goldCount) {
    var lanes = [0, 1, 2, 3, 4];
    var i;
    for (i = 0; i < parcelCount; i += 1) {
      var parcel = E.spawnParcel(random, state.wave);
      parcel.kind = i < goldCount ? "gold" : "parcel";
      parcel.radius = parcel.kind === "gold" ? 21 : 16;
      parcel.x = 430 + random() * 740;
      parcel.y = E.laneY(lanes[i % lanes.length]) + (random() - 0.5) * 30;
      state.parcels.push(parcel);
    }
    for (i = 0; i < mineCount; i += 1) {
      var mine = E.spawnMine(random, state.wave);
      mine.x = 520 + random() * 640;
      mine.y = E.laneY(lanes[(i * 2 + 1) % lanes.length]) + (random() - 0.5) * 40;
      state.mines.push(mine);
    }
  }

  function clearBand(x0, x1, y0, y1) {
    state.parcels = state.parcels.filter(function (p) { return !(p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1); });
    state.mines = state.mines.filter(function (m) { return !(m.x > x0 && m.x < x1 && m.y > y0 && m.y < y1); });
  }

  function stageShot(name) {
    state = freshState(random);
    var dt = 1 / 60;
    var i;
    if (name === "title") {
      state.screen = SCREEN_TITLE;
      scatterShowcase(5, 1, 1);
      for (i = 0; i < 90; i += 1) stepTitleBackdrop(dt);
      // Keep the words clean: backdrop traffic stays out of the text band.
      clearBand(180, 1100, 140, 510);
      var gold = E.spawnParcel(random, 1);
      gold.kind = "gold";
      gold.radius = 21;
      gold.x = W / 2;
      gold.y = 104;
      state.parcels.push(gold);
      var left = E.spawnParcel(random, 1);
      left.x = 150;
      left.y = 210;
      state.parcels.push(left);
      var right = E.spawnParcel(random, 1);
      right.x = 1130;
      right.y = 470;
      state.parcels.push(right);
      state.rocket.x = W / 2;
      state.rocket.y = H / 2 + 190;
      return;
    }
    state.screen = SCREEN_PLAY;
    if (name === "wave") {
      state.wave = 6;
      state.waveTime = 6;
      runAutopilot(16, false);
      state.wave = 6;
      state.waveBanner = 0;
      if (state.combo < 9) {
        state.combo = 9;
        state.bestCombo = Math.max(state.bestCombo, 9);
      }
      if (state.score < 1200) state.score = 1560;
      state.hearts = 2;
      state.dashCharges = 1;
      scatterShowcase(6, 4, 1);
      runAutopilot(0.7, false);
      state.waveBanner = 0;
      state.mines = state.mines.filter(function (m) { return m.y > 130; });
      state.parcels = state.parcels.filter(function (p) { return p.y > 130; });
      return;
    }
    if (name === "gameover") {
      runAutopilot(34, false);
      var guard = 0;
      while (state.screen === SCREEN_PLAY && guard < 2400) {
        stepGame(dt, autopilotTarget(true));
        guard += 1;
      }
      if (state.screen === SCREEN_PLAY) {
        state.hearts = 0;
        endRun();
      }
      if (state.score <= 0) state.score = 1240;
      state.newBest = state.score >= state.best;
      state.best = Math.max(state.best, state.score);
      // Let the fatal burst settle and keep the results panel readable.
      for (i = 0; i < 36; i += 1) {
        E.updateParticles(state.particles, dt);
        E.updateFloatingTexts(state.texts, dt);
      }
      state.shake = 0;
      clearBand(360, 920, 190, 530);
      return;
    }
    // play: a mid-action frame early in wave 2, rocket left of centre.
    runAutopilot(24, false);
    state.waveBanner = 0;
    if (state.combo < 4) {
      state.combo = 4;
      state.bestCombo = Math.max(state.bestCombo, 4);
    }
    if (state.score < 300) state.score = 480;
    state.hearts = 3;
    state.rocket.x = 300;
    state.rocket.y = E.laneY(2);
    scatterShowcase(5, 3, 1);
    runAutopilot(0.6, false);
    state.waveBanner = 0;
    state.mines = state.mines.filter(function (m) { return m.y > 130 && m.x > 60; });
    state.parcels = state.parcels.filter(function (p) { return p.y > 130; });
  }

  // ---- main loop -------------------------------------------------------------

  var lastTimestamp = 0;
  function frame(timestamp) {
    requestAnimationFrame(frame);
    if (!lastTimestamp) lastTimestamp = timestamp;
    var dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    if (state.screen === SCREEN_PLAY) stepGame(dt, null);
    else if (state.screen === SCREEN_TITLE) stepTitleBackdrop(dt);
    else if (state.screen === SCREEN_OVER) {
      state.time += dt;
      E.updateStars(state.stars, dt, 24);
      E.updateParticles(state.particles, dt);
      E.updateFloatingTexts(state.texts, dt);
    }
    render();
  }

  // A small read-only handle so automated checks can observe the run.
  function nearestOf(list) {
    var best = null;
    var bestDist = Infinity;
    for (var i = 0; i < list.length; i += 1) {
      var item = list[i];
      var dist = Math.hypot(item.x - state.rocket.x, item.y - state.rocket.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = { x: Math.round(item.x), y: Math.round(item.y), kind: item.kind };
      }
    }
    return best;
  }

  window.__starparcel = {
    snapshot: function () {
      return {
        screen: state.screen,
        score: state.score,
        best: state.best,
        wave: state.wave,
        hearts: state.hearts,
        combo: state.combo,
        multiplier: multiplier(),
        dashCharges: state.dashCharges,
        parcelsCaught: state.parcelsCaught,
        parcelsOnScreen: state.parcels.length,
        minesOnScreen: state.mines.length,
        rocketX: Math.round(state.rocket.x),
        rocketY: Math.round(state.rocket.y),
        dashing: state.rocket.dashing > 0,
        nearestParcel: nearestOf(state.parcels),
        nearestMine: nearestOf(state.mines)
      };
    }
  };

  if (shotName) {
    stageShot(shotName);
    render();
    window.__shotReady = true;
  } else {
    scatterShowcase(5, 1, 1);
    requestAnimationFrame(frame);
  }
})();
