// Wires the three stages of /bevinbday: dedication -> film -> party.
import { createAudio } from "./audio.js";
import { createBalloons, drawBalloons } from "./balloons.js";
import { createBounce } from "./bounce.js";
import { createFireworks, drawFireworks } from "./fireworks.js";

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
  startScene();
}
// Chris's medallion: stop everything and play the film again from the start.
function replayFilm() {
  const a = ensureAudio();
  stopScene();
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
function clearSpeaking() {
  if (speaking) speaking.classList.remove("is-speaking");
  speaking = null;
}
for (const tile of tiles) {
  tile.addEventListener("click", () => {
    if (tile.dataset.action === "replay") { replayFilm(); return; }
    const url = tile.dataset.greeting;
    if (!url) return;
    clearSpeaking();
    speaking = tile;
    tile.classList.add("is-speaking");
    ensureAudio().speak(url).then(
      (result) => { if (result === "ended" && speaking === tile) clearSpeaking(); },
      () => {
        // File missing or undecodable: this medallion goes quiet for the visit.
        if (speaking === tile) clearSpeaking();
        tile.disabled = true;
        tile.classList.add("is-silent");
      },
    );
  });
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
