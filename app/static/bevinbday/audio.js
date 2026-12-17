// Web Audio for the party scene: one looping music track at 80%, one voice at
// a time, music ducked to a tenth of that under a voice. The context must be created and
// resumed inside a user gesture (the Play click); main.js does that.

export const MUSIC = 0.8; // base level of the looping track
export const DUCK = 0.1; // share of MUSIC left under a voice

function fetchLoader(ctx) {
  return async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    return await ctx.decodeAudioData(await res.arrayBuffer());
  };
}

export function createAudio(ctx, load = fetchLoader(ctx)) {
  const music = ctx.createGain(); // must stay the first gain: tests read it
  music.connect(ctx.destination);
  const voice = ctx.createGain();
  voice.connect(ctx.destination);

  const cache = new Map(); // url -> Promise<AudioBuffer>
  let musicSrc = null;
  let musicWanted = false;
  let muted = false;
  let current = null; // { src, settle } for the voice now speaking
  let speakSeq = 0;

  const buffer = (url) => {
    if (!cache.has(url)) {
      const p = load(url);
      cache.set(url, p);
      p.catch(() => cache.delete(url)); // let a later call retry
    }
    return cache.get(url);
  };
  const level = () => (muted ? 0 : current ? MUSIC * DUCK : MUSIC);
  const apply = () => music.gain.setTargetAtTime(level(), ctx.currentTime, 0.08);

  function endVoice(result) {
    if (!current) return;
    const { src, settle } = current;
    current = null;
    src.onended = null;
    try { src.stop(); } catch { /* already stopped */ }
    apply();
    settle(result);
  }

  return {
    resume() { if (ctx.state !== "running") ctx.resume(); },
    preload(url) { buffer(url).catch(() => {}); },

    async startMusic(url) {
      musicWanted = true;
      const buf = await buffer(url);
      if (!musicWanted || musicSrc) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(music);
      src.start();
      musicSrc = src;
      apply();
    },
    stopMusic() {
      musicWanted = false;
      if (musicSrc) {
        try { musicSrc.stop(); } catch { /* already stopped */ }
        musicSrc = null;
      }
    },

    // Resolves "ended" when the voice finishes, "interrupted" if another
    // speak/stopSpeaking cut it. Rejects if the file cannot be loaded.
    speak(url) {
      const seq = ++speakSeq;
      endVoice("interrupted");
      return buffer(url).then((buf) => {
        if (seq !== speakSeq) return "interrupted"; // a newer click won
        return new Promise((settle) => {
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(voice);
          current = { src, settle };
          src.onended = () => { if (current && current.src === src) endVoice("ended"); };
          src.start();
          apply();
        });
      });
    },
    stopSpeaking() { speakSeq++; endVoice("interrupted"); },

    setMuted(b) { muted = !!b; apply(); },
    isMuted() { return muted; },
  };
}
