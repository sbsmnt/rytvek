// One direction at a time. Never echo incoming clock.
export class Follower {
  constructor({ start, stop, step, tempo }) {
    Object.assign(this, { start, stop, step, tempo });
    this.position = 0;
    this.history = [];
    this.bpm = 120;
    this.active = false;
  }
  receive([status, lo, hi], now) {
    if (status === 0xf2) {
      this.position = (lo + 128 * hi) * 6;
      return;
    }
    if (status === 0xfc) {
      this.halt();
      return;
    }
    if (status === 0xfa || status === 0xfb) {
      if (status === 0xfa) this.position = 0;
      this.active = true;
      this.history = [];
      this.start();
      return;
    }
    if (status !== 0xf8) return;
    const h = this.history;
    if (h.length && now - h.at(-1) > 500) h.length = 0;
    h.push(now);
    if (h.length > 25) h.shift();
    if (h.length >= 7 && (h.length === 7 || this.position % 6 === 0)) {
      const bpm = (2500 * (h.length - 1)) / (now - h[0]);
      if (bpm >= 20 && bpm <= 400) {
        this.bpm = bpm;
        this.tempo(Math.round(bpm));
      }
    }
    if (!this.active) return;
    if (this.position % 6 === 0) this.step(this.position / 6, this.bpm);
    this.position++;
  }
  halt() {
    this.active = false;
    this.stop();
  }
}
export function sendTicks(port, start, bpm) {
  // Two sixteenths per pair. MIDI Clock itself stays straight.
  for (let i = 0; i < 12; i++) port.send([0xf8], start + (i * 2500) / bpm);
}
// Leads MIDI clock on an output. Messages wait here until shortly before they
// are due, because Chrome cannot take back what a port already has.
export class Leader {
  constructor(port, now = () => performance.now()) {
    Object.assign(this, { port, now });
    this.queue = [];
    this.started = false;
    this.sending = false;
    this.last = 0;
  }
  pair(start, bpm) {
    if (!this.started) this.queue.push([0xfa, start]);
    this.started = true;
    const queue = { send: ([status], when) => this.queue.push([status, when]) };
    sendTicks(queue, start, bpm);
  }
  // Hands over everything due within the next `ahead` milliseconds.
  flush(ahead) {
    const until = this.now() + ahead;
    while (this.queue.length && this.queue[0][1] < until) {
      const [status, when] = this.queue.shift();
      this.port.send([status], when);
      this.sending = true;
      this.last = Math.max(this.last, when);
    }
  }
  stop() {
    this.queue = [];
    this.started = false;
    if (!this.sending) return;
    this.sending = false;
    const now = this.now();
    let at = Math.max(now, this.last + 1);
    try {
      if (this.port.clear) {
        this.port.clear();
        at = now;
      }
    } catch {
      // The ticks are still queued, so Stop goes after them.
    }
    this.last = at;
    try {
      this.port.send([0xfc], at);
    } catch {
      // The device is gone.
    }
  }
  // Milliseconds until a new Start can follow the last Stop.
  wait() {
    return Math.max(0, this.last + 1 - this.now());
  }
}
