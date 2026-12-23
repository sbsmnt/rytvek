import { test } from "node:test";
import assert from "node:assert/strict";
import { Leader } from "./src/midi.js";

const START = 0xfa,
  TICK = 0xf8,
  STOP = 0xfc;

// Delivers messages at their timestamps, like a browser's MIDI output.
function setup({ clear = false } = {}) {
  let time = 1000;
  const port = {
    sent: [],
    send([status], when = 0) {
      this.sent.push({ status, when: Math.max(when, time) });
    },
  };
  if (clear)
    port.clear = function () {
      this.sent = this.sent.filter((m) => m.when <= time);
    };
  const leader = new Leader(port, () => time);
  return {
    port,
    leader,
    now: () => time,
    // Runs the page's 18 ms timer for a while.
    run(ms) {
      for (const end = time + ms; time < end; time += 18) leader.flush(90);
    },
    heard: () => port.sent.toSorted((a, b) => a.when - b.when),
  };
}
const count = (list, status) => list.filter((m) => m.status === status).length;

test("without clear, Stop goes out once, after the last queued tick", () => {
  const { leader, run, heard, now } = setup();
  leader.pair(1040, 40);
  run(200);
  leader.stop();
  const pressed = now();
  leader.stop();
  run(1000);
  const list = heard();
  assert.equal(list[0].status, START);
  assert.equal(list[1].status, TICK);
  assert.equal(count(list, START), 1);
  assert.equal(count(list, STOP), 1);
  assert.equal(list.at(-1).status, STOP);
  assert.ok(list.at(-1).when > list.at(-2).when);
  assert.ok(list.at(-1).when <= pressed + 91);
});

test("with clear, queued ticks are dropped and Stop goes out at once", () => {
  const { leader, run, heard, now } = setup({ clear: true });
  leader.pair(1040, 240);
  run(60);
  leader.stop();
  const list = heard();
  assert.equal(list[0].status, START);
  assert.ok(count(list, TICK) > 0);
  assert.equal(count(list, STOP), 1);
  assert.deepEqual(list.at(-1), { status: STOP, when: now() });
});

test("a clear that throws does not swallow Stop", () => {
  const { port, leader, run, heard } = setup();
  port.clear = () => {
    throw Error();
  };
  leader.pair(1040, 120);
  run(60);
  leader.stop();
  assert.equal(count(heard(), STOP), 1);
  assert.equal(heard().at(-1).status, STOP);
});

test("a quick restart sends its Start after the pending Stop", () => {
  const { leader, run, heard, now } = setup();
  leader.pair(1040, 120);
  run(60);
  leader.stop();
  assert.ok(leader.wait() > 0);
  leader.pair(now() + leader.wait(), 120);
  run(200);
  const order = heard()
    .map((m) => m.status)
    .filter((s) => s !== TICK);
  assert.deepEqual(order, [START, STOP, START]);
  const list = heard(),
    stop = list.findIndex((m) => m.status === STOP);
  assert.equal(list[stop + 1].status, START);
});

test("a pair is sent whole, evenly spaced, and Stop follows at its end", () => {
  const { leader, run, heard, now } = setup();
  leader.pair(1040, 120);
  run(250);
  leader.stop();
  const list = heard(),
    ticks = list.filter((m) => m.status === TICK);
  assert.equal(ticks.length, 12);
  ticks.forEach((m, i) =>
    assert.ok(Math.abs(m.when - 1040 - (i * 2500) / 120) < 1e-6),
  );
  assert.equal(list.at(-1).when, Math.max(now(), ticks.at(-1).when + 1));
});

test("no Stop without a Start, and a lost device does not throw", () => {
  const { port, leader, run } = setup();
  leader.stop();
  assert.equal(port.sent.length, 0);
  leader.pair(1040, 120);
  run(60);
  port.send = () => {
    throw Error();
  };
  leader.stop();
});
