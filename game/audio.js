// Starparcel Run sound: every effect and the bass loop are synthesized with WebAudio.
// No audio files are loaded. The context starts on the first user gesture (browser rule),
// and everything degrades to silence when WebAudio is unavailable, as in a screenshot run.
"use strict";

var StarparcelAudio = (function () {
  var ctx = null;
  var master = null;
  var muted = false;
  var bassTimer = null;
  var bassStep = 0;
  var nextBassTime = 0;

  // A minor-ish courier groove: root notes for an eight-step bass line.
  var BASS_LINE = [55, 55, 82.41, 55, 65.41, 55, 98, 73.42];

  function ensureContext() {
    if (ctx !== null) {
      if (ctx.state === "suspended") ctx.resume();
      return true;
    }
    var AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    try {
      ctx = new AudioCtor();
    } catch (err) {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return true;
  }

  function tone(freqStart, freqEnd, seconds, type, volume, when) {
    if (!ctx || !master) return;
    var t0 = when || ctx.currentTime;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noiseBurst(seconds, volume, filterStart, filterEnd) {
    if (!ctx || !master) return;
    var t0 = ctx.currentTime;
    var frames = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    var buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < frames; i += 1) data[i] = Math.random() * 2 - 1;
    var source = ctx.createBufferSource();
    source.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(filterStart, t0);
    filter.frequency.exponentialRampToValueAtTime(filterEnd, t0 + seconds);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
  }

  function playCatch(combo) {
    if (!ensureContext()) return;
    var lift = Math.min(combo, 12);
    var base = 520 + lift * 36;
    tone(base, base * 1.5, 0.11, "triangle", 0.24);
    tone(base * 2, base * 2.4, 0.07, "sine", 0.1);
  }

  function playGold() {
    if (!ensureContext()) return;
    var t0 = ctx.currentTime;
    tone(880, 880, 0.12, "sine", 0.22, t0);
    tone(1174.66, 1174.66, 0.14, "sine", 0.2, t0 + 0.07);
    tone(1567.98, 1567.98, 0.2, "sine", 0.18, t0 + 0.14);
  }

  function playNearMiss() {
    if (!ensureContext()) return;
    tone(1400, 2100, 0.06, "square", 0.05);
  }

  function playDash() {
    if (!ensureContext()) return;
    noiseBurst(0.22, 0.3, 500, 3200);
    tone(220, 660, 0.18, "sawtooth", 0.06);
  }

  function playHit() {
    if (!ensureContext()) return;
    tone(160, 38, 0.32, "sawtooth", 0.34);
    noiseBurst(0.25, 0.26, 900, 160);
  }

  function playWave() {
    if (!ensureContext()) return;
    var t0 = ctx.currentTime;
    tone(392, 392, 0.1, "triangle", 0.18, t0);
    tone(523.25, 523.25, 0.1, "triangle", 0.18, t0 + 0.09);
    tone(659.25, 659.25, 0.16, "triangle", 0.2, t0 + 0.18);
  }

  function playGameOver() {
    if (!ensureContext()) return;
    var t0 = ctx.currentTime;
    tone(440, 440, 0.22, "triangle", 0.22, t0);
    tone(349.23, 349.23, 0.22, "triangle", 0.22, t0 + 0.2);
    tone(261.63, 196, 0.5, "triangle", 0.24, t0 + 0.4);
  }

  function playLaunch() {
    if (!ensureContext()) return;
    tone(261.63, 523.25, 0.16, "triangle", 0.16);
    tone(523.25, 783.99, 0.18, "triangle", 0.14, ctx.currentTime + 0.1);
  }

  function scheduleBass() {
    if (!ctx) return;
    while (nextBassTime < ctx.currentTime + 0.18) {
      var freq = BASS_LINE[bassStep % BASS_LINE.length];
      tone(freq, freq, 0.19, "triangle", 0.16, nextBassTime);
      if (bassStep % 4 === 2) tone(freq * 4, freq * 4, 0.05, "square", 0.03, nextBassTime);
      bassStep += 1;
      nextBassTime += 0.21;
    }
  }

  function startBassLoop() {
    if (!ensureContext() || bassTimer !== null) return;
    bassStep = 0;
    nextBassTime = ctx.currentTime + 0.05;
    bassTimer = setInterval(scheduleBass, 60);
  }

  function stopBassLoop() {
    if (bassTimer !== null) {
      clearInterval(bassTimer);
      bassTimer = null;
    }
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return {
    unlock: ensureContext,
    catchParcel: playCatch,
    goldParcel: playGold,
    nearMiss: playNearMiss,
    dash: playDash,
    hit: playHit,
    wave: playWave,
    gameOver: playGameOver,
    launch: playLaunch,
    startBass: startBassLoop,
    stopBass: stopBassLoop,
    toggleMute: toggleMute,
    isMuted: isMuted
  };
})();
