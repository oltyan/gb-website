#!/usr/bin/env node
// Renders film.html to out/film.mp4: prepares the art, steps headless Chromium
// through every frame, and joins the frames with MetalVocalsF.mp3 using ffmpeg.
// See README.md. Playwright is imported lazily so the helpers below can be
// unit-tested (tests/js/film-render.test.mjs) without a browser.

import { spawnSync } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ART_DIR = path.join(HERE, "art");
export const OUT_DIR = path.join(HERE, "out");
export const DEFAULT_SRC = process.env.BEVINBDAY_SRC || "/mnt/d/Pictures/Metal Birthday";
export const TRACK = "MetalVocalsF.mp3";

// Source paintings and Bevin's photo, read from the source folder at render
// time and never committed. `icon` is a screenshot's magnifier glyph in the
// top-left, [x, y, w, h] in source pixels, painted out with ffmpeg's delogo.
// (Only these two paintings have one; checked by eye on all eight.)
export const ART = [
  { file: "Darkness.png", icon: [20, 128, 28, 28] },
  { file: "DarknessSky.png" },
  { file: "Crying.png" },
  { file: "Murder.png", icon: [33, 187, 28, 28] },
  { file: "Peasants.png" },
  { file: "skyDarkness.png" },
  { file: "cabbages.jpg" },
  { file: "Bevin.png" },
];
export const artName = (file) => file.replace(/\.[^.]+$/, "") + ".png";

export function artArgs(srcFile, outFile, icon) {
  const [x, y, w, h] = icon || [];
  const vf = icon ? ["-vf", `delogo=x=${x}:y=${y}:w=${w}:h=${h}`] : [];
  return ["-y", "-loglevel", "error", "-nostdin", "-i", srcFile, ...vf, "-frames:v", "1", outFile];
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: ["ignore", "inherit", "inherit"] });
  if (r.error) throw new Error(`${cmd}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${cmd} exited with ${r.status}`);
}

export function prepareArt(src, artDir = ART_DIR) {
  mkdirSync(artDir, { recursive: true });
  for (const a of ART) {
    const from = path.join(src, a.file);
    if (!existsSync(from)) throw new Error(`missing ${a.file} in ${src}`);
    run("ffmpeg", artArgs(from, path.join(artDir, artName(a.file)), a.icon));
  }
}

export function encodeArgs(framesDir, track, out, fps) {
  return [
    "-y", "-loglevel", "error", "-nostdin",
    "-framerate", String(fps), "-i", path.join(framesDir, "f%05d.jpg"), "-i", track,
    // JPEG frames are full range; convert to limited-range yuv420p (plain -pix_fmt would leave yuvj420p).
    "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p",
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-r", String(fps),
    "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out,
  ];
}

export function parseArgs(argv) {
  const o = { src: DEFAULT_SRC, out: OUT_DIR, stills: [], check: false, artOnly: false, verify: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--src") o.src = argv[++i];
    else if (a === "--out") o.out = path.resolve(argv[++i]);
    else if (a === "--stills") o.stills = argv[++i].split(",").map(Number);
    else if (a === "--verify") o.verify = argv[++i];
    else if (a === "--check") o.check = true;
    else if (a === "--art-only") o.artOnly = true;
    else throw new Error(`unknown argument ${a}`);
  }
  return o;
}

// ---- contrast (WCAG) ----
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export function contrast(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// ---- verifying a rendered film (spec: 70.87 s ± 0.1, 1920x1080, H.264 + AAC, faststart) ----
export function checkProbe(probe) {
  const problems = [];
  const v = probe.streams.find((s) => s.codec_type === "video");
  const a = probe.streams.find((s) => s.codec_type === "audio");
  const dur = Number(probe.format.duration);
  if (!(Math.abs(dur - 70.87) <= 0.1)) problems.push(`duration ${dur} s, want 70.87 ± 0.1`);
  if (!v) problems.push("no video stream");
  else {
    if (v.codec_name !== "h264") problems.push(`video codec ${v.codec_name}, want h264`);
    if (v.width !== 1920 || v.height !== 1080) problems.push(`size ${v.width}x${v.height}, want 1920x1080`);
    if (v.pix_fmt !== "yuv420p") problems.push(`pixel format ${v.pix_fmt}, want yuv420p`);
    if (v.r_frame_rate !== "30/1") problems.push(`frame rate ${v.r_frame_rate}, want 30/1`);
  }
  if (!a) problems.push("no audio stream");
  else if (a.codec_name !== "aac") problems.push(`audio codec ${a.codec_name}, want aac`);
  return problems;
}

// Top-level MP4 boxes in file order, read from headers only.
export function boxOrder(file) {
  const size = statSync(file).size;
  const fd = openSync(file, "r");
  const hdr = Buffer.alloc(16);
  const order = [];
  try {
    for (let pos = 0; pos + 8 <= size; ) {
      readSync(fd, hdr, 0, 16, pos);
      let len = hdr.readUInt32BE(0);
      order.push(hdr.toString("latin1", 4, 8));
      if (len === 1) len = Number(hdr.readBigUInt64BE(8));
      else if (len === 0) len = size - pos;
      if (len < 8) break;
      pos += len;
    }
  } finally {
    closeSync(fd);
  }
  return order;
}

export function verifyFilm(file) {
  const r = spawnSync("ffprobe", [
    "-v", "error", "-show_entries",
    "format=duration:stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate", "-of", "json", file,
  ], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`ffprobe failed: ${r.stderr}`);
  const problems = checkProbe(JSON.parse(r.stdout));
  const order = boxOrder(file);
  if (!(order.indexOf("moov") !== -1 && order.indexOf("moov") < order.indexOf("mdat"))) {
    problems.push(`moov is not before mdat (not faststart): ${order.join(",")}`);
  }
  return problems;
}

// ---- the browser ----
async function openFilm() {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  // film.html lays out at 1600x900; a 1.2 device scale factor makes 1920x1080 frames.
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.2 });
  page.on("pageerror", (e) => { throw e; });
  await page.goto(pathToFileURL(path.join(HERE, "film.html")).href);
  const faces = await page.evaluate(() => document.fonts.load("700 40px Almendra").then((f) => f.length));
  if (faces === 0) throw new Error("Almendra did not load: fonts.googleapis.com must be reachable while rendering");
  await page.waitForFunction(() => window.FILM_READY || window.FILM_ERROR, null, { timeout: 60000 });
  const err = await page.evaluate(() => window.FILM_ERROR);
  if (err) throw new Error(`an image failed to load: ${err} (run without --art-only first?)`);
  return { browser, page };
}

// Layout and timing checks across the whole film. Returns a list of problems.
export async function checkFilm(page) {
  const problems = [];
  const F = await page.evaluate(() => window.FILM);

  // Every frame: Bevin never shows before his first hit; a picture never shows
  // outside its own line or word.
  const sweep = await page.evaluate(() => {
    const F = window.FILM;
    const n = Math.round(F.duration * F.fps);
    const owners = Object.fromEntries(Object.keys(F.cards).map((k) => [k, []]));
    for (const v of F.verse) if (v.pic) owners[v.pic].push([v.start - 0.11, v.end + 0.5]);
    F.chorus.forEach((w, i) => {
      const end = F.chorus[i + 1] ? F.chorus[i + 1].start : F.chorusEnd;
      if (w.pic) owners[w.pic].push([w.start - 0.01, end + 0.2]);
    });
    const bevin = document.getElementById("bevin");
    const bevinEarly = [], strayCards = [];
    for (let i = 0; i < n; i++) {
      const t = i / F.fps;
      window.setT(t);
      if (t < F.bevinAppears && Number(getComputedStyle(bevin).opacity) > 0) bevinEarly.push(+t.toFixed(3));
      for (const k of Object.keys(F.cards)) {
        const o = Number(getComputedStyle(document.querySelector(`.card[data-card="${k}"]`)).opacity);
        if (o > 0.001 && !owners[k].some(([a, b]) => t >= a && t <= b)) strayCards.push(`${k}@${t.toFixed(3)}`);
      }
    }
    return { n, bevinEarly, strayCards };
  });
  if (sweep.bevinEarly.length) problems.push(`Bevin visible before ${F.bevinAppears} s at ${sweep.bevinEarly.slice(0, 5)}`);
  if (sweep.strayCards.length) problems.push(`pictures outside their line or word: ${sweep.strayCards.slice(0, 5)}`);

  // The verse lines over the fade: only the two ink colours, and 3:1 against the page.
  const samples = await page.evaluate(() => {
    const F = window.FILM;
    const out = [];
    const end = F.verse[F.verse.length - 1].end;
    for (let t = F.fadeToBlack[0]; t <= end; t += 1 / F.fps) {
      window.setT(t);
      const lyr = document.getElementById("lyr");
      if (!lyr.textContent || Number(getComputedStyle(lyr).opacity) < 0.5) continue;
      out.push({ t, color: getComputedStyle(lyr).color, k: Number(getComputedStyle(document.getElementById("dark")).opacity) });
    }
    return out;
  });
  if (samples.length < 30) problems.push(`only ${samples.length} readable-line samples over the fade`);
  const css = (c) => `rgb(${c.join(", ")})`;
  for (const s of samples) {
    if (![css(F.ink.dark), css(F.ink.cream)].includes(s.color)) problems.push(`t=${s.t.toFixed(2)}: ink ${s.color} is neither dark ink nor cream`);
    const bg = F.pageRgb.map((v) => v * (1 - s.k));
    const ink = s.color === css(F.ink.cream) ? F.ink.cream : F.ink.dark;
    if (contrast(ink, bg) < 3) problems.push(`t=${s.t.toFixed(2)}: contrast ${contrast(ink, bg).toFixed(2)} < 3`);
  }

  // "You" and "YOU" are set below the nameplate (and on screen).
  const gaps = await page.evaluate(() => {
    const out = [];
    for (const t of [38.3, 39.9]) {
      window.setT(t);
      const plate = document.querySelector("#bevin .plate").getBoundingClientRect();
      const lyr = document.getElementById("lyr");
      const r = document.createRange();
      r.selectNodeContents(lyr);
      const box = r.getBoundingClientRect();
      out.push({ t, text: lyr.textContent, gap: box.top - plate.bottom, bottom: box.bottom });
    }
    return out;
  });
  for (const g of gaps) {
    if (g.gap < 6) problems.push(`"${g.text}" at ${g.t}: only ${g.gap.toFixed(1)} px below the nameplate (want 6+); raise horrorLift or lower y in film.html`);
    if (g.bottom > 896) problems.push(`"${g.text}" at ${g.t}: runs off the bottom (${g.bottom.toFixed(1)} px)`);
  }
  return problems;
}

async function renderFrames(page, o) {
  const F = await page.evaluate(() => window.FILM);
  const n = Math.round(F.duration * F.fps);
  const frames = path.join(o.out, "frames");
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  for (let i = 0; i < n; i++) {
    await page.evaluate((t) => window.setT(t), i / F.fps);
    await page.screenshot({ path: path.join(frames, `f${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 95 });
    if (i % 150 === 0) console.log(`frame ${i}/${n}`);
  }
  const out = path.join(o.out, "film.mp4");
  run("ffmpeg", encodeArgs(frames, path.join(o.src, TRACK), out, F.fps));
  rmSync(frames, { recursive: true, force: true });
  return out;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.verify) {
    const problems = verifyFilm(o.verify);
    if (problems.length) { console.error(problems.join("\n")); process.exitCode = 1; } else console.log(`${o.verify}: ok`);
    return;
  }
  prepareArt(o.src);
  if (o.artOnly) return;
  mkdirSync(o.out, { recursive: true });
  const { browser, page } = await openFilm();
  try {
    if (o.check) {
      const problems = await checkFilm(page);
      if (problems.length) { console.error(problems.join("\n")); process.exitCode = 1; } else console.log("film checks passed");
      return;
    }
    if (o.stills.length) {
      for (const t of o.stills) {
        await page.evaluate((x) => window.setT(x), t);
        await page.screenshot({ path: path.join(o.out, `still-${t}.png`) });
        console.log(`out/still-${t}.png`);
      }
      return;
    }
    if (!existsSync(path.join(o.src, TRACK))) throw new Error(`missing ${TRACK} in ${o.src}`);
    const film = await renderFrames(page, o);
    const problems = verifyFilm(film);
    if (problems.length) { console.error(problems.join("\n")); process.exitCode = 1; } else console.log(`${film}: ok`);
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
