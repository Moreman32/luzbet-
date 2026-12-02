import test from "node:test";
import assert from "node:assert/strict";

globalThis.matchMedia = () => ({ matches: false });
globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
const { hostbetTimeline, hostbetStats } = await import("../../tv/show.js");

const bet = (n, net, balance, musing = null) => ({ n, net, balance, bet: 50, think: "t", reaction: "r", musing });
const frame = {
  duration: 6 + 24 + 50 * 3 + 20,
  started_at: "2026-12-03T07:00:00Z",
  ends_at: "2026-12-03T07:03:20Z",
  show: { title_seconds: 6, hostbet: { timing: { intro: 24, bet: 50, outro: 20 }, before: { balance: 1000, week: -100 },
    bets: [bet(1, 50, 1050), bet(2, -100, 950, "m"), bet(3, 0, 950)] } },
};
const at = (s) => hostbetTimeline(frame, Date.parse(frame.started_at) + s * 1000);

test("таймлайн «Ставки ведущего»: заставка, вступление, ставки, итог", () => {
  assert.equal(at(2).phase, "title");
  assert.equal(at(10).phase, "intro");
  assert.deepEqual([at(31).phase, at(31).i, at(31).sub], ["bet", 0, "think"]);
  assert.equal(at(30 + 25).sub, "reaction");
  assert.equal(at(30 + 50 + 40).sub, "musing");
  assert.equal(at(30 + 100 + 40).sub, "reaction", "без мысли вслух реакция держится до конца ставки");
  assert.equal(at(185).phase, "outro");
});

test("статистика ведущего раскрывается по мере ставок", () => {
  const hb = frame.show.hostbet;
  assert.deepEqual(hostbetStats(hb, 0), { balance: 1000, segment: 0, week: -100, wins: 0, played: 0, total: 3 });
  assert.deepEqual(hostbetStats(hb, 2), { balance: 950, segment: -50, week: -150, wins: 1, played: 2, total: 3 });
});
