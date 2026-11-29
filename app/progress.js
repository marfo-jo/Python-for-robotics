// Progress and time budgeting. Splits each lesson's "minutes" into parts
// (read, predict, visuals, challenge, bug, explain), says how much of each is
// done, and builds a day-sized plan from what's left in a module.
import { h } from "./ui.js";
import * as store from "./store.js";

// Share of a lesson's minutes each part gets. Sums to 1.
const PARTS = [
  { key: "read", label: "Read and run the worked examples", embed: "example", share: 0.3 },
  { key: "predict", label: "Predict the output", embed: "predict", share: 0.1 },
  { key: "viz", label: "Visuals and traces", embed: "viz", share: 0.1 },
  { key: "challenge", label: "Challenge (hidden tests)", embed: "challenge", share: 0.25 },
  { key: "bug", label: "Find the bug", embed: "bug", share: 0.15 },
  { key: "explain", label: "Explain it back", embed: "explain", share: 0.1 },
];
export const PART_EMBEDS = Object.fromEntries(PARTS.map((p) => [p.embed, p.key]));

export const DEFAULT_DAILY_MINUTES = 75; // PLAN.md: 1.25 h of Python lessons per weekday
export const DAILY_CHOICES = [30, 45, 60, 75, 90, 120, 150];
const QUIZ_MINUTES = 30;
const PROJECT_MINUTES = 240;

// Each part: {key, label, embed, minutes, total, count, done, fraction}.
// "read" and "viz" aren't required for mastery, so they also count as done once
// any later part has progress (older progress files never recorded them).
export function lessonParts(lesson, rec = store.getState().lessons[lesson.id]) {
  rec = rec || {};
  const mastered = Boolean(rec.masteredAt);
  const totals = {
    read: (lesson.examples || []).length,
    predict: (lesson.predict || []).length,
    viz: (lesson.visualizations || []).length,
    challenge: lesson.challenge ? 1 : 0,
    bug: lesson.bug ? 1 : 0,
    explain: lesson.explainBack ? 1 : 0,
  };
  const counts = {
    read: Object.keys(rec.examplesRun || {}).length,
    predict: (lesson.predict || []).filter((p) => rec.predict?.[p.id] !== undefined).length,
    viz: Object.keys(rec.vizUsed || {}).length,
    challenge: rec.challengePassed ? 1 : 0,
    bug: rec.bugFixed ? 1 : 0,
    explain: rec.explainDone ? 1 : 0,
  };
  const parts = PARTS.filter((p) => totals[p.key] > 0).map((p) => ({
    ...p, total: totals[p.key], count: Math.min(counts[p.key], totals[p.key]),
  }));
  const shareSum = parts.reduce((s, p) => s + p.share, 0);
  parts.forEach((p, i) => {
    p.minutes = Math.round((lesson.minutes || 60) * p.share / shareSum);
    const laterProgress = parts.slice(i + 1).some((q) => q.count > 0);
    p.done = mastered || p.count >= p.total || ((p.key === "read" || p.key === "viz") && laterProgress);
    p.fraction = p.done ? 1 : p.count / p.total;
  });
  return parts;
}

export const minutesLeft = (parts) => Math.round(parts.reduce((s, p) => s + p.minutes * (1 - p.fraction), 0));
export const minutesTotal = (parts) => parts.reduce((s, p) => s + p.minutes, 0);

export function formatMinutes(min) {
  if (min < 60) return `${min} min`;
  const hrs = Math.floor(min / 60), rest = Math.round(min % 60);
  return rest ? `${hrs} h ${rest} min` : `${hrs} h`;
}

// Segmented bar: one segment per part, width by minutes, fill by progress.
export function partsBar(parts, { onPick } = {}) {
  const total = minutesTotal(parts) || 1;
  return h("div", { class: "parts-bar", role: "img", "aria-label": `${parts.filter((p) => p.done).length} of ${parts.length} parts done` },
    parts.map((p) => {
      const seg = h("span", {
        class: `seg ${p.done ? "done" : p.count ? "partial" : ""}`,
        style: `flex-grow:${p.minutes / total}`,
        title: `${p.label}: ${p.done ? "done" : `${p.count} of ${p.total}`} (~${p.minutes} min)`,
      }, h("span", { class: "fill", style: `width:${Math.round(p.fraction * 100)}%` }));
      if (onPick) seg.addEventListener("click", () => onPick(p));
      return seg;
    }));
}

// Plain progress bar, 0..1.
export function meter(fraction, label) {
  const pct = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
  return h("div", { class: "meter", role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": label },
    h("span", { class: "fill", style: `width:${pct}%` }));
}

// Everything left in a module, in order: unfinished lesson parts, then the
// wrap-up (quiz, No Hands, project). lessonsMeta: lessonId -> lesson.json.
export function moduleWork(mod, lessonsMeta) {
  const st = store.getState();
  const items = [];
  let total = 0;
  for (const id of mod.lessons) {
    const lesson = lessonsMeta[id];
    if (!lesson) continue;
    for (const p of lessonParts(lesson)) {
      total += p.minutes;
      if (!p.done) items.push({ lessonId: id, lessonTitle: lesson.title, part: p, label: p.label, minutes: Math.round(p.minutes * (1 - p.fraction)) });
    }
  }
  const wrap = [
    ["quiz", "Mastery quiz", mod.quizMinutes || QUIZ_MINUTES, st.quizzes[mod.id]?.passed],
    ["nohands", "No Hands checkpoint", mod.noHands?.minutes, st.noHands[mod.id]?.passed],
    ["project", `Project: ${mod.project?.title}`, mod.project?.minutes || PROJECT_MINUTES, st.projects[mod.id]?.passed],
  ].filter(([key]) => key === "quiz" ? mod.quiz : key === "nohands" ? mod.noHands : mod.project);
  for (const [key, label, minutes, passed] of wrap) {
    total += minutes;
    if (!passed) items.push({ wrapUp: key, label, minutes });
  }
  const left = items.reduce((s, it) => s + it.minutes, 0);
  return { items, total, left };
}

// Take items in order until the day's budget is used. A part that doesn't fit
// is still included if the day has at least 10 minutes left, marked "start".
export function dayPlan(items, budget) {
  const plan = [];
  let used = 0;
  for (const it of items) {
    if (used >= budget) break;
    const room = budget - used;
    if (it.minutes <= room) {
      plan.push({ ...it, start: false });
      used += it.minutes;
    } else {
      if (room >= 10) plan.push({ ...it, start: true, minutes: room });
      break;
    }
  }
  return plan;
}

export function dailyMinutes() {
  return store.getState().settings.dailyMinutes || DEFAULT_DAILY_MINUTES;
}

// Calendar date `days` study days from today, skipping nothing (Sunday is the
// light day but still has course time).
export function finishDate(minutes, perDay) {
  const days = Math.ceil(minutes / perDay);
  const d = new Date();
  d.setDate(d.getDate() + Math.max(days - 1, 0));
  return { days, date: d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) };
}

// Where the roadmap planned a lesson: finds "Lessons 0.4 to 0.8" style focus
// lines. Returns the roadmap week or null.
export function plannedWeek(curriculum, lessonTitle) {
  const num = /^(\d+)\.(\d+)/.exec(lessonTitle || "");
  if (!num) return null;
  const n = Number(num[2]);
  for (const week of curriculum.roadmap || []) {
    for (const f of week.focus) {
      const m = /Lessons? (\d+)\.(\d+)(?: to \1\.(\d+))?/.exec(f);
      if (m && m[1] === num[1] && n >= Number(m[2]) && n <= Number(m[3] || m[2])) return week;
    }
  }
  return null;
}
