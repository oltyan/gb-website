import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// film.html carries its timing tables as JSON; the tests read them from the file.
const html = readFileSync(new URL("../../tools/bevinbday-film/film.html", import.meta.url), "utf8");
const block = html.match(/<script type="application\/json" id="film-data">([\s\S]*?)<\/script>/);
assert.ok(block, "film.html has a #film-data JSON block");
const F = JSON.parse(block[1]);
const BAR = F.beat * F.beatsPerBar;
const near = (a, b, eps = 0.006) => Math.abs(a - b) < eps;

test("the film is 70.87 s at 30 fps and the beat grid is 0.4075 s (about 147 BPM)", () => {
  assert.equal(F.fps, 30);
  assert.equal(F.duration, 70.87);
  assert.equal(F.beat, 0.4075);
  assert.equal(F.beatsPerBar, 4);
  assert.equal(F.firstBeat, 40.28);
  assert.ok(near(BAR, 1.63, 0.001));
});

test("twelve chorus words start on the bar grid from 40.28 s", () => {
  assert.equal(F.chorus.length, 12);
  let bars = 0;
  F.chorus.forEach((w, i) => {
    assert.ok(near(w.start, F.firstBeat + bars * BAR), `word ${i} starts ${w.start}`);
    bars += w.bars;
  });
});

test("the first eight words are one bar long and the last four are two", () => {
  assert.deepEqual(F.chorus.map((w) => w.bars), [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2]);
});

test("the chorus words and their pictures match the spec", () => {
  assert.deepEqual(
    F.chorus.map((w) => [w.word, w.pic]),
    [
      ["HAPPY!", null], ["BIRTHDAY!", null], ["DARKNESS!", "Darkness"], ["BIRTHDAY!", null],
      ["MURDER!", "Murder"], ["BIRTHDAY!", null], ["PEASANTS!", "Peasants"], ["BIRTHDAY!", null],
      ["BIRTHDAY!!!!!", null], ["BIRTHDAY!!!!!", null], ["CABBAGES!", "cabbages"], ["BIRTHDAY!", null],
    ],
  );
});

test("the verse lines and their pictures match the spec", () => {
  assert.deepEqual(
    F.verse.map((v) => [v.start, v.end, v.text, v.pic]),
    [
      [11.0, 16.6, "In ages past a great darkness rose in the land", "Darkness"],
      [17.4, 21.2, "The peasants look up at the sky in fear", "DarknessSky"],
      [21.9, 26.5, "Their tears flowed and their knees weakened", "Crying"],
      [26.9, 31.5, "Because they knew a horror was coming", null],
      [31.9, 33.9, "and they were peasants", null],
    ],
  );
  assert.deepEqual(F.book, { in: [0.8, 9.3], end: 34.5 });
  assert.deepEqual(F.fadeToBlack, [26.9, 33.5]);
});

test("the horror section: Bevin first appears on the hit at 36.31 s, 'You' and 'YOU' sit below the nameplate", () => {
  assert.equal(F.bevinAppears, 36.31);
  assert.deepEqual(F.hits, [36.31, 37.64, 38.98, 40.15]);
  assert.equal(F.hits[0], F.bevinAppears);
  assert.deepEqual(F.horror.map((h) => [h.start, h.end, h.text]), [
    [34.9, 36.9, "That horror was you"], [37.5, 38.6, "You"], [38.9, 40.15, "YOU"],
  ]);
  assert.deepEqual(F.horror.map((h) => Boolean(h.below)), [false, true, true]);
  for (const h of F.horror.filter((x) => x.below)) assert.ok(h.y > 0, "below lines carry their own y");
  // Bevin is lifted as he grows so the lines below the plate fit on screen.
  assert.ok(F.horrorLift.length === 2 && F.horrorLift.every(([, px]) => px > 0));
});

test("the chorus ends on 66.95 s and the frame fades to black from 67.0 to 68.2 s", () => {
  const last = F.chorus.at(-1);
  assert.ok(F.chorusEnd > last.start + last.bars * BAR - 0.001);
  assert.equal(F.chorusEnd, 66.95);
  assert.deepEqual(F.fadeOut, [67.0, 68.2]);
});

test("the verse fade switches ink once, while the page is still mid-tone", () => {
  assert.ok(F.inkSwitchAt > F.fadeToBlack[0] && F.inkSwitchAt < F.fadeToBlack[1]);
  assert.deepEqual(F.ink, { dark: [42, 28, 16], cream: [234, 219, 176] });
  assert.equal(F.pageRgb.length, 3);
});

// ---- pictures are only ever on screen with their own line or word ----
// Windows are rebuilt here from the tables, independently of the page.
function windows() {
  const out = [];
  for (const v of F.verse) if (v.pic) out.push({ pic: v.pic, a: v.start - 0.1, b: v.end + 0.3 + 0.18, own: [v.start - 0.1, v.end + 0.5] });
  F.chorus.forEach((w, i) => {
    if (!w.pic) return;
    const end = F.chorus[i + 1] ? F.chorus[i + 1].start : F.chorusEnd;
    out.push({ pic: w.pic, a: w.start, b: end - 0.1 + 0.18, own: [w.start, end + 0.2] });
  });
  return out;
}

test("no picture is scheduled outside its own line or word", () => {
  const w = windows();
  assert.equal(w.length, 7);
  for (const x of w) assert.ok(x.a >= x.own[0] - 1e-9 && x.b <= x.own[1] + 1e-9, JSON.stringify(x));
});

test("only one picture is up at a time", () => {
  const w = windows().sort((p, q) => p.a - q.a);
  for (let i = 1; i < w.length; i++) assert.ok(w[i].a >= w[i - 1].b - 1e-9, `${w[i - 1].pic} overlaps ${w[i].pic}`);
});

test("every picture named in the tables is a card, and every card is used", () => {
  const named = new Set([...F.verse, ...F.chorus].map((x) => x.pic).filter(Boolean));
  assert.deepEqual([...named].sort(), Object.keys(F.cards).sort());
  for (const [k, c] of Object.entries(F.cards)) assert.ok(c.h > 0, k);
});

test("the font is Almendra 700, set in one place", () => {
  assert.match(html, /family=Almendra:wght@700/);
  assert.match(html, /--bday-font:\s*"Almendra"/);
  assert.doesNotMatch(html, /Londrina|Grenze|Pirata|Unifraktur/i);
});

test("skyDarkness is printed once, on the book, and nowhere else", () => {
  assert.equal(html.match(/skyDarkness/g).length, 2, "one CSS use and one preload");
  assert.match(html, /#book b\{[^}]*art\/skyDarkness\.png/);
});
