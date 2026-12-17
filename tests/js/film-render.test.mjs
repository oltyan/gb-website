import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  ART, artName, artArgs, prepareArt, encodeArgs, parseArgs, contrast, checkProbe, boxOrder,
} from "../../tools/bevinbday-film/render.mjs";

const html = readFileSync(new URL("../../tools/bevinbday-film/film.html", import.meta.url), "utf8");
const F = JSON.parse(html.match(/<script type="application\/json" id="film-data">([\s\S]*?)<\/script>/)[1]);
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const ff = (...args) => {
  const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-nostdin", ...args]);
  assert.equal(r.status, 0, String(r.stderr));
};

test("art covers every card, Bevin and the book's sky, under the names film.html loads", () => {
  const prepared = new Set(ART.map((a) => artName(a.file)));
  for (const k of Object.keys(F.cards)) assert.ok(prepared.has(`${k}.png`), `${k}.png`);
  assert.ok(prepared.has("Bevin.png"));
  assert.ok(prepared.has("skyDarkness.png"));
  assert.equal(ART.length, 8);
});

test("the two paintings with a magnifier icon are painted out; the rest are untouched", () => {
  const withIcon = ART.filter((a) => a.icon).map((a) => a.file).sort();
  assert.deepEqual(withIcon, ["Darkness.png", "Murder.png"]);
  assert.deepEqual(artArgs("in.png", "out.png", [20, 128, 28, 28]).slice(-5), [
    "-vf", "delogo=x=20:y=128:w=28:h=28", "-frames:v", "1", "out.png",
  ]);
  assert.ok(!artArgs("in.png", "out.png").includes("-vf"));
});

test("prepareArt names the missing file", () => {
  const empty = mkdtempSync(path.join(tmpdir(), "bday-art-"));
  assert.throws(() => prepareArt(empty, path.join(empty, "art")), /Darkness\.png/);
});

test("prepareArt paints the icon out of a synthetic painting", { skip: !hasFfmpeg }, () => {
  const src = mkdtempSync(path.join(tmpdir(), "bday-src-"));
  for (const a of ART) {
    const file = path.join(src, a.file);
    // A white painting; Darkness gets a black 16 px "icon" where the real one sits.
    const draw = a.file === "Darkness.png" ? ["-vf", "drawbox=x=25:y=133:w=16:h=16:color=black:t=fill"] : [];
    ff("-f", "lavfi", "-i", "color=c=white:s=300x300", ...draw, "-frames:v", "1", file);
  }
  const art = path.join(src, "prepared");
  prepareArt(src, art);
  const mean = (file) => {
    const r = spawnSync("ffmpeg", ["-loglevel", "error", "-i", file, "-vf", "crop=16:16:25:133,format=gray", "-f", "rawvideo", "-"]);
    return r.stdout.reduce((s, v) => s + v, 0) / r.stdout.length;
  };
  assert.ok(mean(path.join(src, "Darkness.png")) < 20, "the source has the icon");
  assert.ok(mean(path.join(art, "Darkness.png")) > 200, "the prepared copy does not");
  for (const a of ART) assert.ok(existsSync(path.join(art, artName(a.file))), a.file);
  assert.ok(existsSync(path.join(art, "cabbages.png")), "the jpg painting is converted to png");
});

test("encoding is H.264 yuv420p + AAC, faststart, at 30 fps", () => {
  const a = encodeArgs("/f", "/t.mp3", "/o.mp4", 30);
  for (const want of ["libx264", "aac", "+faststart", "/f/f%05d.jpg", "/t.mp3", "/o.mp4"]) {
    assert.ok(a.includes(want), want);
  }
  assert.ok(a.some((x) => x.endsWith("format=yuv420p")), "limited-range yuv420p");
  assert.equal(a[a.indexOf("-framerate") + 1], "30");
});

test("argument parsing", () => {
  const o = parseArgs(["--stills", "12,30.5", "--src", "/x", "--check"]);
  assert.deepEqual(o.stills, [12, 30.5]);
  assert.equal(o.src, "/x");
  assert.equal(o.check, true);
  assert.throws(() => parseArgs(["--nope"]));
});

test("contrast follows WCAG", () => {
  assert.ok(Math.abs(contrast([0, 0, 0], [255, 255, 255]) - 21) < 0.01);
  assert.equal(contrast([10, 20, 30], [10, 20, 30]), 1);
});

test("the ink pairs hold 3:1 against the page on either side of the switch", () => {
  const bg = (t) => F.pageRgb.map((v) => v * (1 - Math.min(1, Math.max(0, (t - F.fadeToBlack[0]) / (F.fadeToBlack[1] - F.fadeToBlack[0])))));
  for (let t = F.fadeToBlack[0]; t <= 33.9; t += 0.05) {
    const ink = t >= F.inkSwitchAt ? F.ink.cream : F.ink.dark;
    assert.ok(contrast(ink, bg(t)) >= 3, `t=${t.toFixed(2)} contrast ${contrast(ink, bg(t)).toFixed(2)}`);
  }
});

const goodProbe = {
  format: { duration: "70.87" },
  streams: [
    { codec_type: "video", codec_name: "h264", width: 1920, height: 1080, pix_fmt: "yuv420p", r_frame_rate: "30/1" },
    { codec_type: "audio", codec_name: "aac" },
  ],
};

test("checkProbe accepts the spec's film and names what is wrong otherwise", () => {
  assert.deepEqual(checkProbe(goodProbe), []);
  const bad = structuredClone(goodProbe);
  bad.format.duration = "71.5";
  bad.streams[0].width = 1280;
  bad.streams[1].codec_name = "mp3";
  const problems = checkProbe(bad).join("\n");
  assert.match(problems, /duration/);
  assert.match(problems, /1920/);
  assert.match(problems, /aac/);
});

test("boxOrder tells faststart from not", { skip: !hasFfmpeg }, () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bday-box-"));
  mkdirSync(dir, { recursive: true });
  const src = ["-f", "lavfi", "-i", "color=c=red:s=64x64:r=10:d=1"];
  ff(...src, "-pix_fmt", "yuv420p", "-movflags", "+faststart", path.join(dir, "fast.mp4"));
  ff(...src, "-pix_fmt", "yuv420p", path.join(dir, "slow.mp4"));
  const fast = boxOrder(path.join(dir, "fast.mp4"));
  const slow = boxOrder(path.join(dir, "slow.mp4"));
  assert.ok(fast.indexOf("moov") < fast.indexOf("mdat"), fast.join());
  assert.ok(slow.indexOf("moov") > slow.indexOf("mdat"), slow.join());
});
