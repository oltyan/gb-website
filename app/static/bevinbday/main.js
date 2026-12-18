// Wires the three stages of /bevinbday: dedication -> film -> party.
import { createAudio } from "./audio.js";
import { createBalloons, drawBalloons } from "./balloons.js";
import { createBounce } from "./bounce.js";
import { createBubbleCycle } from "./bubble.js";
import { createFireworks, drawFireworks } from "./fireworks.js";
import { createSayStack } from "./says.js";
import { playSprite } from "./sprite.js";

const root = document.getElementById("bday");
const video = document.getElementById("bday-video");
const playBtn = document.getElementById("bday-play");
const errorLine = document.getElementById("bday-error");
const skipBtn = document.getElementById("bday-skip");
const canvas = document.getElementById("bday-sky");
const muteBtn = document.getElementById("bday-mute");
const tiles = Array.from(document.querySelectorAll(".bday-member"));
const hornpipeUrl = root.dataset.hornpipe;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const show = (stage) => { root.dataset.stage = stage; };

// ---- audio: created inside the first click so the browser allows sound ----
let audio = null;
function ensureAudio() {
  if (!audio) {
    // iPhone on silent: play through the media channel so music and greetings are heard.
    if (navigator.audioSession) navigator.audioSession.type = "playback";
    const AC = window.AudioContext || window.webkitAudioContext;
    audio = createAudio(new AC());
  }
  audio.resume();
  return audio;
}

// ---- film ----
function startFilm() {
  ensureAudio().preload(hornpipeUrl);
  errorLine.hidden = true;
  show("film");
  if (video.error) video.load(); // an errored video cannot play until it is reloaded
  video.currentTime = 0;
  const p = video.play();
  if (p) p.catch((e) => { if (e.name !== "AbortError") filmFailed(); });
}
function filmFailed() {
  if (root.dataset.stage !== "film") return;
  video.pause();
  show("dedication");
  errorLine.hidden = false;
}
video.addEventListener("ended", startParty);
video.addEventListener("error", filmFailed);
playBtn.addEventListener("click", startFilm);
skipBtn.addEventListener("click", startParty);

// ---- party ----
function startParty() {
  const a = ensureAudio();
  video.pause();
  // Leave fullscreen (standard, then iPhone) so the party page is visible.
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else if (video.webkitDisplayingFullscreen) video.webkitExitFullscreen();
  show("party");
  a.startMusic(hornpipeUrl).catch(() => {}); // no music is not an error state
  for (const tile of tiles) {
    if (!tile.dataset.anim || reduceMotion) continue;
    new Image().src = tile.dataset.anim; // strip and voice ready before the click
    a.preload(tile.dataset.greeting);
  }
  for (const tile of tiles) if (tile.dataset.saysSound) a.preload(tile.dataset.saysSound);
  for (const b of bubbles) b.start();
  startScene();
}
// Chris's medallion: stop everything and play the film again from the start.
function replayFilm() {
  const a = ensureAudio();
  stopScene();
  for (const b of bubbles) b.stop();
  for (const s of sayStacks) s.stop();
  clearSpeaking();
  a.stopSpeaking();
  a.stopMusic();
  startFilm();
}
muteBtn.addEventListener("click", () => {
  const a = ensureAudio();
  const muted = !a.isMuted();
  a.setMuted(muted);
  muteBtn.setAttribute("aria-pressed", String(muted));
  muteBtn.textContent = muted ? "Unmute music" : "Mute music";
});

// ---- band members: the photo or its badge (both inside the button) plays ----
let speaking = null;
let stopSprite = null; // stops the sprite strip now playing in a medallion
function clearSpeaking() {
  if (stopSprite) stopSprite();
  stopSprite = null;
  if (speaking) speaking.classList.remove("is-speaking");
  speaking = null;
}
function speak(tile, url) {
  ensureAudio().speak(url).then(
    (result) => { if (result === "ended" && speaking === tile) clearSpeaking(); },
    () => {
      // File missing or undecodable: this medallion goes quiet for the visit.
      if (speaking === tile) clearSpeaking();
      tile.disabled = true;
      tile.classList.add("is-silent");
    },
  );
}
// A medallion with a sprite strip plays it over the portrait; the voice starts
// part-way through. The strip is square frames side by side.
function swing(tile, url) {
  const strip = tile.querySelector(".bday-member__anim");
  const delays = tile.dataset.animDelays.split(",").map(Number);
  const last = Math.max(1, delays.length - 1);
  strip.style.backgroundImage = `url("${tile.dataset.anim}")`;
  strip.style.backgroundSize = `${delays.length * 100}% 100%`;
  ensureAudio().stopSpeaking(); // the new voice is a moment away: silence the old one now
  const stop = playSprite({
    delays,
    voiceFrame: Number(tile.dataset.animVoice),
    show: (f) => {
      strip.style.backgroundPosition = `${(f / last) * 100}% 0`;
      strip.hidden = false;
    },
    hide: () => {
      strip.hidden = true;
      if (stopSprite === stop) stopSprite = null;
    },
    onVoice: () => speak(tile, url),
    now: () => performance.now(),
    raf: (fn) => requestAnimationFrame(fn),
    caf: (id) => cancelAnimationFrame(id),
  });
  stopSprite = stop;
}
for (const tile of tiles) {
  tile.addEventListener("click", () => {
    if (tile.dataset.action === "replay") { replayFilm(); return; }
    if (tile.dataset.says) { say(tile); return; }
    const url = tile.dataset.greeting;
    if (!url) return;
    clearSpeaking();
    speaking = tile;
    tile.classList.add("is-speaking");
    if (tile.dataset.anim && !reduceMotion) swing(tile, url);
    else speak(tile, url);
  });
}

// ---- speech bubbles: pop up beside a portrait now and then; a click closes ----
const bubbles = [];
for (const tile of tiles) {
  if (!tile.dataset.bubble) continue;
  const el = document.createElement("button");
  el.type = "button";
  el.className = "bday-bubble";
  el.textContent = tile.dataset.bubble;
  el.setAttribute("aria-label", `${tile.dataset.bubble} (close)`);
  el.hidden = true;
  canvas.parentElement.appendChild(el);
  // Sit above the medallion, tail pointing down at it.
  const place = () => {
    const page = canvas.parentElement.getBoundingClientRect();
    const medal = tile.querySelector(".bday-member__medal").getBoundingClientRect();
    el.style.left = `${medal.left + medal.width / 2 - page.left}px`;
    el.style.top = `${medal.top - page.top}px`;
  };
  const cycle = createBubbleCycle({
    show: () => { place(); el.hidden = false; },
    hide: () => { el.hidden = true; },
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (id) => clearTimeout(id),
  });
  el.addEventListener("click", () => cycle.close());
  window.addEventListener("resize", () => { if (!el.hidden) place(); });
  bubbles.push(cycle);
}

// ---- written messages: a click plays a sound and stacks bubbles above the portrait ----
const sayStacks = [];
const sayByTile = new Map();
for (const tile of tiles) {
  if (!tile.dataset.says) continue;
  const lines = JSON.parse(tile.dataset.says);
  const box = document.createElement("div");
  box.className = "bday-says";
  box.setAttribute("aria-live", "polite");
  canvas.parentElement.appendChild(box);
  const els = lines.map((text) => {
    const el = document.createElement("div");
    el.className = "bday-bubble";
    el.textContent = text;
    return el;
  });
  const place = () => {
    const page = canvas.parentElement.getBoundingClientRect();
    const medal = tile.querySelector(".bday-member__medal").getBoundingClientRect();
    box.style.left = `${medal.left + medal.width / 2 - page.left}px`;
    box.style.top = `${medal.top - page.top}px`;
  };
  const stack = createSayStack({
    count: lines.length,
    show: (i) => { place(); box.appendChild(els[i]); }, // newest at the bottom
    hide: (i) => { els[i].remove(); },
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (id) => clearTimeout(id),
  });
  window.addEventListener("resize", () => { if (box.childElementCount) place(); });
  sayStacks.push(stack);
  sayByTile.set(tile, stack);
}
function say(tile) {
  clearSpeaking();
  const a = ensureAudio();
  // The sound is a garnish: if it cannot be loaded the message still shows.
  if (tile.dataset.saysSound) a.speak(tile.dataset.saysSound).catch(() => {});
  else a.stopSpeaking();
  sayByTile.get(tile).start();
}

// ---- scene animation: letters, balloons, fireworks ----
// Reduced motion: the title stays as plain text and nothing is drawn.
const letters = [];
if (!reduceMotion) {
  for (const host of document.querySelectorAll("[data-bounce]")) {
    const text = host.textContent;
    host.textContent = "";
    for (const ch of text) {
      if (ch === " ") { host.appendChild(document.createTextNode(" ")); continue; }
      const span = document.createElement("span");
      span.className = "bday-letter";
      span.textContent = ch;
      host.appendChild(span);
      letters.push(span);
    }
  }
}

let raf = 0;
let last = 0;
let clock = 0; // seconds of visible scene time; frozen while the tab is hidden
let bounce, balloons, fireworks;
const g = canvas.getContext("2d");

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(canvas.clientWidth * dpr);
  const h = Math.round(canvas.clientHeight * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function frame(now) {
  // rAF does not fire in a hidden tab, so all animation pauses there (the
  // music keeps playing); the clamp keeps the scene from jumping ahead when
  // the tab comes back.
  clock += Math.min(0.1, (now - last) / 1000);
  last = now;
  fitCanvas();
  const w = canvas.width, h = canvas.height;
  g.clearRect(0, 0, w, h);
  fireworks.update(clock);
  drawFireworks(g, w, h, fireworks.sparks(clock));
  balloons.update(clock);
  drawBalloons(g, w, h, balloons.live(clock));
  const offsets = bounce.at(clock);
  for (let i = 0; i < letters.length; i++) letters[i].style.transform = `translateY(${offsets[i].toFixed(2)}px)`;
  raf = requestAnimationFrame(frame);
}

// A click or tap on a balloon blows it off the nearer side. The canvas sits
// behind the page and takes no pointer events, so the page listens instead;
// clicks on the faces and the mute link are theirs alone.
canvas.parentElement.addEventListener("click", (e) => {
  if (!raf || e.target.closest("button")) return;
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  balloons.blowAt(
    clock,
    ((e.clientX - box.left) * canvas.width) / box.width,
    ((e.clientY - box.top) * canvas.height) / box.height,
    canvas.width,
    canvas.height,
  );
});

function startScene() {
  if (reduceMotion || raf) return;
  clock = 0;
  bounce = createBounce(letters.length);
  balloons = createBalloons();
  fireworks = createFireworks();
  last = performance.now();
  raf = requestAnimationFrame(frame);
}
function stopScene() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  for (const el of letters) el.style.transform = "";
}
