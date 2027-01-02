// These ETS 2022 files use *unpadded* MPEG-1 Layer III frames. Seeking
// by nominal bitrate loses over six seconds at the end of a full test.
// scripts/test-listening.mjs checks the layout against all ten originals.
const frameBytes = 417;
const headerBytes = 69610;
const frameSeconds = 1152 / 44100;
const counts = [106009,105993,105985,105598,105993,105830,106128,105949,105497,105814];

export function frameRange(test, group) {
  // Include previous frames for the MP3 bit reservoir and decoder warm-up.
  const first = Math.max(0, Math.floor(group.start / frameSeconds) - 16);
  const limit = Math.min(counts[test - 1], Math.ceil(group.end / frameSeconds) + 4);
  return {
    start: headerBytes + first * frameBytes,
    end: headerBytes + limit * frameBytes - 1,
    origin: first * frameSeconds,
    duration: (limit - first) * frameSeconds,
  };
}

export async function decodeGroup(context, test, group, signal) {
  const { start, end, origin, duration } = frameRange(test, group);
  const response = await fetch(`/local-exam/test-${test}.mp3`, {
    headers: { Range: `bytes=${start}-${end}` }, signal
  });
  const range = response.headers.get('Content-Range');
  if (response.status !== 200 && !(response.status === 206 && range?.startsWith(`bytes ${start}-${end}/`))) {
    throw new Error('Unexpected MP3 response');
  }
  const data = await response.arrayBuffer();
  const chunk = response.status === 200 ? data.slice(start, end + 1) : data;
  const header = new Uint8Array(chunk, 0, 3);
  if (chunk.byteLength !== end - start + 1 || header[0] !== 255 || header[1] !== 251 || header[2] !== 144) {
    throw new Error('Invalid MP3 frames');
  }
  const buffer = await context.decodeAudioData(chunk);
  if (Math.abs(buffer.duration - duration) > 0.002) throw new Error('Incomplete MP3 decode');
  return { buffer, origin };
}

export function createClipPlayer() {
  let context, cached, active;
  function stop() {
    if (!active) return;
    active.source.onended = null;
    active.source.stop();
    active.source.disconnect();
    active.gain.disconnect();
    active = undefined;
  }
  async function play(test, group, clip, signal, onEnd) {
    context ??= new AudioContext();
    await context.resume();
    if (signal.aborted) return;
    const key = test + ':' + group.q;
    if (cached?.key !== key) {
      const decoded = await decodeGroup(context, test, group, signal);
      if (signal.aborted) return;
      cached = { key, ...decoded };
    }
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = cached.buffer;
    source.connect(gain).connect(context.destination);
    const when = context.currentTime + 0.04;
    const duration = clip.end - clip.start;
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(1, when + .004);
    gain.gain.setValueAtTime(1, when + duration - .004);
    gain.gain.linearRampToValueAtTime(0, when + duration);
    active = { source, gain };
    source.onended = onEnd;
    source.start(when, clip.start - cached.origin, duration);
  }
  return { play, stop };
}
