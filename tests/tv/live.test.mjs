import test from "node:test";
import assert from "node:assert/strict";

globalThis.matchMedia = () => ({ matches: false });
globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
const { hostEmotion, emotionPose, quizState, currentQuiz } = await import("../../tv/show.js");
const { eggLine } = await import("../../tv/eggs-banner.js");

const hb = { rescued: 0, segment_net: -350, after: { balance: 600 },
  bets: [{ net: 40, bet: 50, balance: 1040 }, { net: 400, bet: 100, balance: 1440 }, { net: -50, bet: 50, balance: 1390 },
    { net: -400, bet: 400, balance: 990 }, { net: -60, bet: 60, balance: 40 }, { net: 0, bet: 50, balance: 40 }] };

test("эмоция ведущего по исходу ставки", () => {
  const at = (i, sub = "reaction") => hostEmotion(hb, { phase: "bet", i, sub });
  assert.equal(at(0, "think"), "think");
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => at(i)), ["win", "bigwin", "loss", "bigloss", "broke", "even"]);
  assert.equal(hostEmotion(hb, { phase: "outro" }), "bigloss");
  assert.equal(hostEmotion({ ...hb, rescued: 500 }, { phase: "intro" }), "rescue");
  assert.equal(hostEmotion(hb, { phase: "title" }), null);
});

test("поза эмоции: только нарисованные, стабильно для одной реплики", () => {
  const table = { desk: { idle: "a" }, laughing: { idle: "b" }, euphoria: { idle: "c" },
    emotions: { win: ["laughing", "missing-pose"], bigwin: ["euphoria"] } };
  assert.equal(emotionPose("win", "x", table), "laughing");
  assert.equal(emotionPose("bigwin", "x", table), "euphoria");
  assert.equal(emotionPose("think", "x", table), null, "нет ни одной нарисованной позы — остаётся поза выпуска");
  assert.equal(emotionPose("win", "seed", table), emotionPose("win", "seed", table));
});

test("викторина: правильный ответ появляется только из живых данных после закрытия", () => {
  const q = { id: "q1", opens_at: "2026-12-07T08:30:08Z", closes_at: "2026-12-07T08:31:08Z" };
  const t = (iso) => Date.parse(iso);
  assert.equal(quizState(q, null, t("2026-12-07T08:30:06Z")).phase, "title");
  const ask = quizState(q, { quiz: { id: "q1", answers: 4 } }, t("2026-12-07T08:30:38Z"));
  assert.deepEqual([ask.phase, ask.left, ask.answers], ["ask", 30, 4]);
  const early = quizState(q, { quiz: { id: "q1", answers: 6, correct: null } }, t("2026-12-07T08:31:09Z"));
  assert.deepEqual([early.phase, early.correct, early.winners], ["reveal", null, null]);
  const done = quizState(q, { quiz: { id: "q1", answers: 6, right: 4, correct: 2, winners: [{ place: 1, name: "Паша", reward: 500 }] } }, t("2026-12-07T08:31:12Z"));
  assert.deepEqual([done.correct, done.right, done.winners.length], [2, 4, 1]);
  assert.equal(quizState(q, { quiz: { id: "other", correct: 1 } }, t("2026-12-07T08:31:12Z")).correct, null, "чужая викторина не подсказывает");
});

test("плашки викторины и челленджа", () => {
  assert.equal(eggLine({ kind: "quiz", name: "Паша", place: 2, reward: 400 }, true).text, "Викторина: Паша — 2-е место");
  assert.equal(eggLine({ kind: "quiz", name: "Паша", place: 1, reward: 500 }, false).text, "Викторина: Кто-то из игроков — 1-е место");
  assert.equal(eggLine({ kind: "challenge", title: "Поймать ×20 в «Крэше»", min_bet: 20, reward: 500 }, true).text, "Челлендж часа: Поймать ×20 в «Крэше» (ставка от 20 ЛК)");
  assert.equal(eggLine({ kind: "challenge_win", name: "Катя", title: "Поймать ×20 в «Крэше»", reward: 500 }, true).icon, "🏆");
});

test("викторина из трёх вопросов: текущий — последний открывшийся", () => {
  const qs = [0, 1, 2].map((i) => ({ id: "q" + i, opens_at: new Date(Date.UTC(2026, 11, 8, 8, 30, 3 + i * 57)).toISOString() }));
  const s = { quiz: qs[0], quizzes: qs }, at = (sec) => Date.UTC(2026, 11, 8, 8, 30, sec);
  assert.deepEqual([at(1), at(40), at(59), at(61), at(130)].map((t) => currentQuiz(s, t).q.id), ["q0", "q0", "q0", "q1", "q2"]);
  assert.equal(currentQuiz(s, at(61)).n, 3);
  assert.equal(currentQuiz({ quiz: qs[0] }, at(130)).q.id, "q0", "старый кадр с одним вопросом");
});
