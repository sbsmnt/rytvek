// dBFS sample peak. Use a fast attack and a time-based release between hits.
export function readPeak(samples, previous, seconds) {
  let peak = 0;
  for (let i = 0; i < samples.length; i++)
    peak = Math.max(peak, Math.abs(samples[i]));
  return Math.max(-60, 20 * Math.log10(peak), previous - 36 * seconds);
}

// Attach separate audio analysis branches only while the mixer is visible.
export function monitor(engine, notify) {
  let taps,
    buffer,
    levels,
    last = 0,
    frame;
  function update(now) {
    frame = requestAnimationFrame(update);
    if (now - last < 30 || !engine.channels) return;
    if (!taps) {
      const size = Math.min(
        32768,
        2 ** Math.ceil(Math.log2(engine.ctx.sampleRate * 0.055)),
      );
      buffer = new Float32Array(size);
      taps = engine.channels.map((channel) => {
        const node = engine.ctx.createAnalyser();
        node.fftSize = size;
        channel.connect(node);
        return { channel, node };
      });
      levels = taps.map(() => -60);
    }
    const elapsed = (now - last) / 1000;
    last = now;
    const next = taps.map(({ node }, i) => {
      if (engine.ctx.state !== "running") return -60;
      node.getFloatTimeDomainData(buffer);
      return readPeak(buffer, levels[i], elapsed);
    });
    if (next.some((v, i) => v !== levels[i])) notify(next);
    levels = next;
  }
  frame = requestAnimationFrame(update);
  return () => {
    cancelAnimationFrame(frame);
    taps?.forEach(({ channel, node }) => channel.disconnect(node));
  };
}
