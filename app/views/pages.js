// Dashboard, module overview, mastery quiz, review queue, tracks, simulator,
// project, No Hands checkpoint, and settings pages.
import { h, clear, button, toast, shuffle, download, section, icon } from "../ui.js";
import { renderInto } from "../md.js";
import { refBlock, fillRefSlots } from "./reference.js";
import { createEditor } from "../editor.js";
import { loadModule, loadText, loadJSON, loadAllLessonMeta, findTrackPage } from "../content.js";
import { runSim } from "../runner/runner.js";
import { renderRadar } from "../viz/radar.js";
import { createSimView } from "../viz/sim-view.js";
import { renderExercise } from "./exercise.js";
import { openTutor } from "./tutor-panel.js";
import { tutorAvailable } from "../tutor/tutor.js";
import * as store from "../store.js";
import { lessonParts, partsBar, minutesLeft, formatMinutes, moduleWork, dayPlan, dailyMinutes,
  finishDate, plannedWeek, DAILY_CHOICES } from "../progress.js";

// Markdown pages may embed {{ref:id}} protocol tables.
async function renderMd(el, text) {
  renderInto(el, text);
  await fillRefSlots(el);
  return el;
}

// Reference tables a question declares ("refs": [...]) appear right next to it.
function refsFor(item) {
  const host = h("div", {});
  refBlock(item?.refs).then((block) => block && host.append(block));
  return host;
}

// ------------------------------------------------------------ dashboard

export async function renderDashboard(root, curriculum) {
  const st = store.getState();
  const lessons = await loadAllLessonMeta();
  const next = await nextLesson(curriculum);
  const due = store.dueReviewItems().length;
  const today = store.dayKey();
  const week = (curriculum.roadmap || []).find((w) => w.start <= today && today <= w.end);
  const mod = next ? await loadModule(next.moduleId) : null;
  const metas = mod ? Object.fromEntries(mod.lessons.filter((id) => lessons[id]).map((id) => [id, lessons[id]])) : {};
  const work = mod ? moduleWork(mod, metas) : null;
  const moduleDone = work ? 1 - work.left / (work.total || 1) : 1;

  // Header: where you are, one button to keep going, and the route so far.
  const parts = next ? lessonParts(lessons[next.id] || next) : [];
  const part = parts.find((p) => !p.done);
  const [, num = "", name = next?.title || ""] = /^(\d+\.\d+)\s+(.*)$/.exec(next?.title || "") || [];
  const masteredCount = Object.values(st.lessons).filter((r) => r.masteredAt).length;
  const streak = store.currentStreak();
  root.append(h("section", { class: "hero" },
    h("div", { class: "hero-top" },
      h("div", {},
        next ? [
          h("h1", {}, name),
          h("p", { class: "lead" }, `Lesson ${num} of ${mod.title.split(":")[0]}. `,
            part ? `Next part: ${part.label.toLowerCase()}, with about ${formatMinutes(minutesLeft(parts))} left in the lesson.` : "Every part is done. Finish the mastery checklist to open the next lesson."),
        ] : [
          h("h1", {}, "All available lessons mastered"),
          h("p", { class: "lead" }, "Take the module mastery quiz, then the next module opens."),
        ]),
      next ? h("div", { class: "row" },
        h("a", { class: "btn primary big", href: `#/l/${next.moduleId}/${next.id}` }, "Continue lesson"),
        h("a", { class: "btn big", href: "#/review?tired=1", title: "Review queue plus one small drill. Keeps your streak alive." }, "Tired? Do 30 minutes of review")) : null),
    mod ? gpsTrack(curriculum, mod, next?.id, { animate: true }) : null,
    mod ? h("p", { class: "hero-summary" },
      `You've mastered ${masteredCount} of ${mod.lessons.length} lessons in ${mod.title.split(":")[0]} and studied ${streak} day${streak === 1 ? "" : "s"} in a row (your best is ${st.streak.best || 0}). `,
      `About ${formatMinutes(work.left)} of the module is left. `,
      h("a", { href: "#/review" }, due === 1 ? "1 review card is due." : `${due} review cards are due.`)) : null));

  if (next) root.append(progressCard(curriculum, next, mod, work, today));

  root.append(h("div", { class: "grid two" },
    h("section", { class: "plain" }, h("h2", {}, week ? `This week (${week.label}, original plan)` : "This week"),
      week ? h("div", { class: "this-week" }, h("ul", {}, week.focus.map((f) => h("li", {}, f)))) : h("p", { class: "muted" }, "No roadmap week covers today."),
      null),
    h("section", { class: "plain" }, h("h2", {}, "Skills radar"), radarFor(curriculum, lessons),
      h("p", { class: "muted" }, "Grows as you master lessons. Each axis is measured against the full curriculum, so early on it should look small."))));

  const resume = store.resumeReadySkills(curriculum);
  root.append(h("section", { class: "plain" }, h("h2", {}, "Resume-ready skills"),
    resume.length ? h("ul", {}, resume.map((s) => h("li", {}, s)))
      : h("p", { class: "muted" }, "Nothing yet. A skill appears here only after you pass its module's mastery quiz and its No Hands checkpoint.")));

  root.append(h("section", { class: "plain" }, h("h2", {}, "Tracks"),
    h("ul", { class: "tracklinks" }, curriculum.tracks.map((t) =>
      h("li", {}, h("a", { href: `#/t/${t.id}` }, h("strong", {}, t.title), h("span", { class: "muted" }, t.summary)))))));
}

// The module's lessons as GPS waypoints on a route (Module 0's data is GPS
// fixes). Finished legs are solid, the rest dotted, and a robot marker sits at
// the current lesson. With animate, the finished route draws in once on load.
function gpsTrack(curriculum, mod, currentId, { animate = false } = {}) {
  const st = store.getState();
  const n = mod.lessons.length;
  const W = 1000, X0 = 60, X1 = 880;
  const pts = mod.lessons.map((_, i) => {
    const x = X0 + (i * (X1 - X0)) / Math.max(n - 1, 1);
    const y = 130 + 34 * Math.sin(i * 0.85 + 0.4) + 12 * Math.cos(i * 1.9);
    return [Math.round(x), Math.round(y)];
  });
  // Catmull-Rom through the waypoints, as cubic Beziers.
  const path = (p) => p.map((pt, i) => {
    if (i === 0) return `M${pt[0]},${pt[1]}`;
    const a = p[i - 2] || p[i - 1], b = p[i - 1], c = pt, d = p[i + 1] || pt;
    const c1 = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6];
    const c2 = [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6];
    return `C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${c[0]},${c[1]}`;
  }).join(" ");
  let cur = mod.lessons.indexOf(currentId);
  if (cur < 0) cur = mod.lessons.filter((id) => st.lessons[id]?.masteredAt).length - 1;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const wps = mod.lessons.map((id, i) => {
    const done = Boolean(st.lessons[id]?.masteredAt);
    const open = store.lessonUnlocked(curriculum, mod, i);
    const title = mod.lessonTitles?.[id] || id;
    const label = (/^(\d+\.\d+)/.exec(title) || [, String(i + 1)])[1];
    const [x, y] = pts[i];
    const inner = `<title>${esc(title)}${done ? " (mastered)" : i === cur ? " (current)" : open ? "" : " (locked)"}</title>
      <circle cx="${x}" cy="${y}" r="${i === cur ? 0 : 7}"/><text x="${x}" y="${y + 30}">${esc(label)}</text>`;
    return open ? `<a class="wp ${done ? "done" : ""}" href="#/l/${mod.id}/${id}">${inner}</a>` : `<g class="wp">${inner}</g>`;
  }).join("");
  const name = cur >= 0 ? (mod.lessonTitles?.[mod.lessons[cur]] || "").replace(/^\d+\.\d+\s+/, "") : "";
  const robot = cur >= 0 ? (() => {
    const [x, y] = pts[cur];
    return `<g transform="translate(${x} ${y - 4})"><g class="robot">
      <text class="robot-label" y="-44">${esc(name)}</text>
      <line class="robot-mast" x1="0" y1="-20" x2="0" y2="-27"/><circle class="robot-eye" cx="0" cy="-29" r="2.6"/>
      <rect class="robot-body" x="-17" y="-20" width="34" height="26" rx="8"/>
      <circle class="robot-eye" cx="-6.5" cy="-7" r="2.8"/><circle class="robot-eye" cx="6.5" cy="-7" r="2.8"/></g></g>`;
  })() : "";
  // Start pad before the first waypoint, finish flag (quiz and project) after the last.
  const [sx, sy] = [16, pts[0][1]], [fx, fy] = [960, pts[n - 1][1]];
  const ends = `<path class="route-todo" d="M${pts[n - 1][0]},${pts[n - 1][1]} L${fx},${fy}"/>
    <path class="route-lead" d="M${sx},${sy} L${pts[0][0]},${pts[0][1]}"/>
    <g class="track-start"><rect x="${sx - 9}" y="${sy - 9}" width="18" height="18" rx="3"/><text x="${sx}" y="${sy - 18}">Start</text></g>
    <g class="track-finish"><line x1="${fx}" y1="${fy}" x2="${fx}" y2="${fy - 38}"/><path d="M${fx},${fy - 38} l22,7 l-22,7 z"/>
      <text x="${fx}" y="${fy + 30}">Quiz and project</text></g>`;
  const done = cur > 0 ? `<path class="route-done" pathLength="1" d="${path(pts.slice(0, cur + 1))}"${animate ? "" : ' style="animation:none"'}/>` : "";
  // On narrow screens the map keeps a readable size and scrolls sideways, starting at the robot.
  const map = h("div", { class: "track-map", html: `<svg viewBox="0 0 ${W} 230" role="img" aria-label="Lesson route for ${esc(mod.title)}">
      <defs><pattern id="map-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" class="map-grid"/></pattern></defs>
      <rect x="-20" y="0" width="${W + 40}" height="230" fill="url(#map-grid)"/>
      <path class="route-todo" d="${path(pts)}"/>${ends}${done}${wps}${robot}</svg>` });
  requestAnimationFrame(() => {
    if (map.scrollWidth > map.clientWidth && cur >= 0) map.scrollLeft = (pts[cur][0] / W) * map.scrollWidth - map.clientWidth / 2;
  });
  return h("figure", { class: "track", "aria-label": `${mod.title}: ${Math.max(cur, 0)} of ${n} lessons behind you` },
    map,
    h("figcaption", { class: "track-legend" }, h("span", { class: "done" }, "Lessons behind you"), h("span", { class: "todo" }, "Still ahead"),
      h("span", {}, "Select a waypoint to open that lesson")));
}

// Today's plan, sized to the learner's daily minutes, plus the module's pace.
function progressCard(curriculum, next, mod, work, today) {
  const card = h("section", { class: "card progress-card" });
  const draw = () => {
    const perDay = dailyMinutes();
    const plan = dayPlan(work.items, perDay);
    const finish = finishDate(work.left, perDay);
    const daily = h("select", { "aria-label": "Study minutes per day" },
      DAILY_CHOICES.map((m) => h("option", { value: m, selected: m === perDay }, formatMinutes(m))));
    daily.addEventListener("change", () => { store.setSetting("dailyMinutes", Number(daily.value)); draw(); });
    const planned = plannedWeek(curriculum, next.title);
    const behindDays = planned && planned.end < today ? Math.round((new Date(today) - new Date(planned.end)) / 86400000) : 0;
    clear(card).append(
      h("h2", {}, "Today's plan"),
      h("div", { class: "grid two" },
        h("div", {},
          h("p", {}, h("label", {}, "I can study ", daily, " today")),
          plan.length ? h("ol", { class: "day-plan" }, plan.map((it) => h("li", {},
            it.lessonId ? h("a", { href: `#/l/${mod.id}/${it.lessonId}` }, it.lessonTitle.split(" ")[0]) : h("a", { href: `#/m/${mod.id}` }, "Wrap-up"),
            ` ${it.label}`, h("span", { class: "muted" }, `, ${it.minutes} min${it.start ? " (start it today, finish it next time)" : ""}`))))
            : h("p", { class: "muted" }, "Nothing left in this module. Head to the next one."),
          h("p", { class: "muted" }, "Parts are taken in order. Times are estimates: if a part runs long, just carry on from it tomorrow.")),
        h("div", {},
          h("p", {}, h("strong", {}, "Pace")),
          h("p", {}, `At ${formatMinutes(perDay)} a day you finish ${mod.title.split(":")[0]}, including the quiz, No Hands checkpoint, and project, in ${finish.days} study days, around ${finish.date}.`),
          behindDays > 0 ? h("p", { class: "alert warn" },
            `The original roadmap had ${next.title.split(" ")[0]} in ${planned.label} (${shortDate(planned.start)} to ${shortDate(planned.end)}), so you're about ${weeksText(behindDays)} behind it. `,
            "The \"This week\" list below still follows the original plan; use Today's plan instead.") : null)));
  };
  draw();
  return card;
}

const shortDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const weeksText = (days) => { const w = Math.max(1, Math.round(days / 7)); return w === 1 ? "1 week" : `${w} weeks`; };

function radarFor(curriculum, lessons) {
  const el = h("div", {});
  const pts = store.skillPoints(lessons);
  const values = {};
  for (const axis of curriculum.skillAxes) values[axis.id] = (pts[axis.id] || 0) / (axis.target || 1);
  renderRadar(el, curriculum.skillAxes, values);
  return el;
}

async function nextLesson(curriculum) {
  for (const entry of curriculum.modules.filter((m) => m.status === "ready")) {
    if (!store.moduleUnlocked(curriculum, entry.id)) continue;
    const mod = await loadModule(entry.id);
    for (const id of mod.lessons) {
      const rec = store.getState().lessons[id];
      if (!rec || !rec.masteredAt) {
        const meta = await loadJSON(`${mod.base}/${mod.lessonDirs[id]}/lesson.json`);
        return { ...meta, moduleId: entry.id };
      }
    }
  }
  return null;
}

// ------------------------------------------------------------ module page

export async function renderModule(root, curriculum, moduleId) {
  const mod = await loadModule(moduleId);
  if (!mod.ready) {
    root.append(h("section", { class: "hero" }, h("h1", {}, mod.title)));
    root.append(h("div", { class: "card" }, h("p", {}, mod.summary || ""), h("p", { class: "muted" }, `Coming soon. Planned for ${mod.planned || "a later session"}.`)));
    return;
  }
  const unlocked = store.moduleUnlocked(curriculum, moduleId);
  if (!unlocked) root.append(h("div", { class: "alert warn" }, "Locked. Pass the previous module's mastery quiz (80%) to open it."));
  const metas = {};
  await Promise.all(mod.lessons.map(async (id) => {
    try { metas[id] = await loadJSON(`${mod.base}/${mod.lessonDirs[id]}/lesson.json`); } catch { /* listed below as not available */ }
  }));
  const work = moduleWork(mod, metas);
  const masteredCount = mod.lessons.filter((id) => store.getState().lessons[id]?.masteredAt).length;
  const current = mod.lessons.find((id, i) => !store.getState().lessons[id]?.masteredAt && store.lessonUnlocked(curriculum, mod, i));
  root.append(h("section", { class: "hero" },
    h("h1", {}, mod.title),
    h("p", { class: "lead" }, mod.summary),
    gpsTrack(curriculum, mod, current),
    h("p", { class: "hero-summary" },
      `${masteredCount} of ${mod.lessons.length} lessons mastered. About ${formatMinutes(work.left)} of ${formatMinutes(work.total)} left, `,
      `which is ${finishDate(work.left, dailyMinutes()).days} study days at ${dailyMinutes()} minutes a day. `,
      h("a", { href: "#/" }, "Change your daily time on the dashboard."))));
  const lessonList = h("ol", { class: "lesson-list" });
  let allMastered = true;
  for (const [i, id] of mod.lessons.entries()) {
    const meta = metas[id];
    if (!meta) {
      allMastered = false;
      lessonList.append(h("li", { class: "locked" }, h("span", { class: "state" }, "·"), `${mod.lessonTitles?.[id] || id} (not available yet)`));
      continue;
    }
    const rec = store.getState().lessons[id];
    const mastered = Boolean(rec && rec.masteredAt);
    if (!mastered) allMastered = false;
    const open = store.lessonUnlocked(curriculum, mod, i);
    const parts = lessonParts(meta);
    const left = minutesLeft(parts);
    const started = !mastered && parts.some((p) => p.count > 0);
    lessonList.append(h("li", { class: mastered ? "mastered" : id === current ? "open current" : open ? "open" : "locked" },
      h("span", { class: "state" }, mastered ? icon("check") : open ? String(i + 1) : icon("lock")),
      open ? h("a", { href: `#/l/${moduleId}/${id}` }, meta.title) : h("span", {}, meta.title),
      h("span", { class: "muted" }, mastered ? `, done (${meta.minutes} min)` : started ? `, about ${left} of ${meta.minutes} min left` : `, ${meta.minutes} min`),
      started ? partsBar(parts) : null));
  }
  const quiz = store.getState().quizzes[moduleId];
  root.append(h("section", { class: "card" }, h("h2", {}, "Lessons"), lessonList));
  root.append(section("Prove mastery",
    h("ul", { class: "checklist" },
      h("li", {}, allMastered ? h("a", { href: `#/quiz/${moduleId}` }, "Mastery quiz") : "Mastery quiz (opens once every lesson is mastered)",
        quiz ? h("span", { class: "muted" }, `, best ${quiz.best}%${quiz.passed ? ", passed" : ""}`) : null),
      mod.noHands ? h("li", {}, allMastered ? h("a", { href: `#/nohands/${moduleId}` }, "No Hands checkpoint") : "No Hands checkpoint (opens with the quiz)",
        store.getState().noHands[moduleId]?.passed ? ", passed" : "") : null,
      mod.project ? h("li", {}, allMastered ? h("a", { href: `#/project/${moduleId}` }, `Module project: ${mod.project.title}`) : `Module project: ${mod.project.title} (opens with the quiz)`,
        store.getState().projects[moduleId]?.passed ? ", passed" : "") : null)));
  for (const [key, label] of [["robots", "Bridge to Real Robots"], ["cpp", "Bridge to C++"]]) {
    if (!mod.bridges?.[key]) continue;
    const box = h("div", { class: "bridge" });
    await renderMd(box, await loadText(`${mod.base}/${mod.bridges[key]}`));
    root.append(h("section", { class: `card bridge-${key}` }, h("h2", {}, label), box));
  }
}

// ------------------------------------------------------------ mastery quiz

export async function renderQuiz(root, curriculum, moduleId) {
  const mod = await loadModule(moduleId);
  const quiz = await loadJSON(`${mod.base}/${mod.quiz}`);
  const allMastered = mod.lessons.every((id) => store.getState().lessons[id]?.masteredAt);
  root.append(h("h1", {}, `${mod.title}: mastery quiz`));
  if (!allMastered) {
    root.append(h("div", { class: "alert warn" }, "Master every lesson in this module first."));
    return;
  }
  const items = shuffle(quiz.pool).slice(0, quiz.draw).map((q) => {
    const order = shuffle(q.choices.map((_, i) => i));
    return { ...q, order };
  });
  root.append(h("p", {}, `${items.length} questions drawn from a pool of ${quiz.pool.length}. You need ${quiz.passPct}% to pass. Retakes draw a new set in a new order. Closed book: no running code.`));
  const form = h("form", { class: "quiz" });
  items.forEach((q, n) => {
    form.append(h("fieldset", { class: "card" },
      h("legend", {}, `${n + 1}. ${q.q}`),
      refsFor(q), q.code ? h("pre", { class: "code" }, q.code) : null,
      q.order.map((ci) => h("label", { class: "choice-row" },
        h("input", { type: "radio", name: `q${n}`, value: ci }), " ", h("span", { class: "mono-ish" }, q.choices[ci]))),
      h("div", { class: "feedback" })));
  });
  const submitBtn = button("Grade my answers", () => {
    let score = 0;
    const misses = [];
    items.forEach((q, n) => {
      const picked = form.querySelector(`input[name=q${n}]:checked`);
      const fs = form.querySelectorAll("fieldset")[n];
      const ok = picked && Number(picked.value) === q.answer;
      if (ok) score += 1;
      else {
        misses.push(q);
        store.reviewMiss(`${moduleId}:quiz:${q.id}`, { kind: "quiz", moduleId, itemId: q.id });
      }
      fs.classList.add(ok ? "right" : "wrong");
      clear(fs.querySelector(".feedback")).append(h("p", {}, ok ? "✓ " : `✗ Correct answer: ${q.choices[q.answer]}. `, q.why || ""));
      fs.querySelectorAll("input").forEach((i) => { i.disabled = true; });
    });
    const res = store.recordQuiz(moduleId, score, items.length, quiz.passPct);
    store.recordActivity();
    const pct = Math.round((100 * score) / items.length);
    submitBtn.replaceWith(h("div", { class: `alert ${pct >= quiz.passPct ? "ok" : "bad"}` },
      `Score: ${score}/${items.length} (${pct}%). `,
      pct >= quiz.passPct ? "Passed. The next module is open." : `You need ${quiz.passPct}%. Missed items are in your review queue. Review them, then retake.`,
      h("div", {}, `Topics to review: ${[...new Set(misses.map((m) => m.topic || "general"))].join(", ") || "none"}`),
      h("div", { class: "row" }, button("Retake (new questions)", () => location.reload()), h("a", { class: "btn", href: `#/m/${moduleId}` }, "Back to module"))));
    window.scrollTo({ top: 0, behavior: "smooth" });
    void res;
  }, "btn primary");
  root.append(form, submitBtn);
}

// ------------------------------------------------------------ review queue

async function resolveReviewItem(item) {
  const ref = item.ref || {};
  if (ref.kind === "predict") {
    const lessons = await loadAllLessonMeta();
    const lesson = lessons[ref.lessonId];
    const p = lesson?.predict?.find((x) => x.id === ref.itemId);
    if (p) return { q: p.question || "What does this print?", code: p.code, choices: p.choices, answer: p.answer, why: p.why, refs: p.refs, source: lesson.title };
  }
  if (ref.kind === "quiz") {
    const mod = await loadModule(ref.moduleId);
    const quiz = await loadJSON(`${mod.base}/${mod.quiz}`);
    const q = quiz.pool.find((x) => x.id === ref.itemId);
    if (q) return { ...q, source: `${mod.title} quiz` };
  }
  if (ref.kind === "track") {
    const data = await loadJSON(ref.file);
    const q = data.items.find((x) => x.id === ref.itemId);
    if (q) return { ...q, source: ref.title };
  }
  return null;
}

export async function renderReview(root, curriculum, params) {
  const tired = params.get("tired") === "1";
  root.append(h("h1", {}, tired ? "Tired day: 30 minutes" : "Review queue"));
  if (tired) root.append(h("p", {}, "Clear your due reviews (up to 10), then one small drill. That's it. Your streak survives, and you come back tomorrow."));
  let due = store.dueReviewItems();
  if (tired) due = due.slice(0, 10);
  const items = [];
  for (const it of due) {
    const q = await resolveReviewItem(it);
    if (q) items.push({ ...q, id: it.id });
  }
  if (tired) {
    const drill = await randomDrill();
    if (drill) items.push({ ...drill, id: null, drill: true });
  }
  if (!items.length) {
    const next = await nextLesson(curriculum);
    root.append(h("div", { class: "card" },
      h("p", {}, "Nothing is due. Predictions and quiz questions you miss land here, then come back after 1, 3, 7, 14, and 30 days."),
      next ? h("a", { class: "btn primary", href: `#/l/${next.moduleId}/${next.id}` }, `Continue ${next.title}`) : null));
    return;
  }
  const stage = h("div", {});
  root.append(stage);
  let i = 0;
  let right = 0;
  const showItem = () => {
    clear(stage);
    if (i >= items.length) {
      store.recordActivity();
      stage.append(h("div", { class: "alert ok" }, `Done: ${right} of ${items.length} correct. Your streak is safe for today.`), h("a", { class: "btn", href: "#/" }, "Dashboard"));
      return;
    }
    const q = items[i];
    const order = shuffle(q.choices.map((_, k) => k));
    const fb = h("div", {});
    stage.append(h("div", { class: "card" },
      h("div", { class: "muted" }, `Card ${i + 1} of ${items.length}, from ${q.source}${q.drill ? " (drill)" : ""}`),
      h("h2", {}, q.q), refsFor(q), q.code ? h("pre", { class: "code" }, q.code) : null,
      h("div", { class: "choices" }, order.map((k) => {
        const b = h("button", { class: "choice mono", type: "button" }, q.choices[k]);
        b.addEventListener("click", () => {
          const ok = k === q.answer;
          if (q.id) (ok ? store.reviewHit(q.id) : store.reviewMiss(q.id));
          if (ok) right += 1;
          stage.querySelectorAll(".choice").forEach((c) => { c.disabled = true; });
          b.classList.add(ok ? "correct" : "wrong");
          fb.append(h("div", { class: `alert ${ok ? "ok" : "bad"}` }, ok ? "✓ " : `✗ Answer: ${q.choices[q.answer]}. `, q.why || ""),
            button("Next", () => { i += 1; showItem(); }, "btn primary"));
        });
        return b;
      })), fb));
  };
  showItem();
}

async function randomDrill() {
  // Drill from lessons you've mastered; before any mastery, from lessons you've opened.
  const lessons = await loadAllLessonMeta();
  const recs = store.getState().lessons;
  const pick = (filter) => Object.entries(lessons).filter(([id]) => filter(recs[id]))
    .flatMap(([, meta]) => (meta.predict || []).map((p) => ({ q: p.question || "What does this print?", code: p.code, choices: p.choices, answer: p.answer, why: p.why, refs: p.refs, source: meta.title })));
  let pool = pick((r) => r && r.masteredAt);
  if (!pool.length) pool = pick((r) => Boolean(r));
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}

// ------------------------------------------------------------ tracks

export async function renderTrack(root, curriculum, trackId, pageId) {
  const { track, page } = await findTrackPage(trackId, pageId);
  if (!page) {
    root.append(h("h1", {}, track.title), h("p", {}, track.summary));
    const groups = {};
    track.pages.forEach((p) => { (groups[p.group || ""] ||= []).push(p); });
    const isDone = (p) => store.getState().tracks[p.id]?.done;
    const nextPage = track.pages.find((p) => p.status !== "planned" && !isDone(p));
    for (const [group, pages] of Object.entries(groups)) {
      root.append(section(group || "Pages", h("ol", { class: "lesson-list" }, pages.map((p, i) => {
        const done = isDone(p);
        return h("li", { class: done ? "mastered" : p === nextPage ? "open current" : "open" },
          h("span", { class: "state" }, done ? icon("check") : String(i + 1)),
          h("a", { href: `#/t/${trackId}/${p.id}` }, p.title), p.due ? h("span", { class: "muted" }, `, target ${shortDate(p.due)}`) : null);
      }))));
    }
    return;
  }
  const base = `content/tracks/${track.dir}`;
  root.append(h("div", { class: "crumbs" }, h("a", { href: `#/t/${trackId}` }, track.title)), h("h1", {}, page.title));
  if (page.due) root.append(h("p", { class: "meta" }, `Target date: ${shortDate(page.due)}`));
  const body = h("article", { class: "lesson-body" });
  await renderMd(body, await loadText(`${base}/${page.file}`));
  wireChecklists(body, page.id);
  root.append(body);
  if (page.quiz) await renderTrackQuiz(root, `${base}/${page.quiz}`, page);
  const rec = store.trackRecord(page.id);
  const doneBtn = button(rec.done ? "✓ Marked complete" : "Mark this page complete", () => {
    store.updateTrack(page.id, { done: true, doneAt: new Date().toISOString() });
    store.recordActivity();
    doneBtn.textContent = "✓ Marked complete";
  }, "btn primary");
  root.append(h("div", { class: "row" }, doneBtn, h("a", { class: "btn", href: `#/t/${trackId}` }, "Back to track")));
}

// Markdown task lists ("- [ ] item") become saved, clickable checkboxes.
function wireChecklists(body, pageId) {
  const rec = store.trackRecord(pageId);
  body.querySelectorAll('input[type="checkbox"]').forEach((box, i) => {
    const id = `c${i}`;
    box.disabled = false;
    box.checked = Boolean(rec.checks[id]);
    box.addEventListener("change", () => {
      store.setTrackCheck(pageId, id, box.checked);
      if (box.checked) store.recordActivity();
    });
  });
}

async function renderTrackQuiz(root, file, page) {
  const data = await loadJSON(file);
  const rec = store.trackRecord(page.id);
  if (data.items?.length) {
    const form = h("div", { class: "quiz" });
    data.items.forEach((q, n) => {
      const fb = h("div", { class: "feedback" });
      form.append(h("fieldset", { class: "card" }, h("legend", {}, `${n + 1}. ${q.q}`), refsFor(q), q.code ? h("pre", { class: "code" }, q.code) : null,
        h("div", { class: "choices" }, q.choices.map((c, k) => {
          const b = h("button", { class: "choice", type: "button" }, c);
          b.addEventListener("click", () => {
            const ok = k === q.answer;
            if (!ok) store.reviewMiss(`${page.id}:${q.id}`, { kind: "track", file, itemId: q.id, title: page.title });
            b.closest("fieldset").querySelectorAll(".choice").forEach((x) => { x.disabled = true; });
            b.classList.add(ok ? "correct" : "wrong");
            clear(fb).append(h("p", {}, ok ? "✓ " : `✗ Answer: ${q.choices[q.answer]}. `, q.why || ""));
            store.recordActivity();
          });
          return b;
        })), fb));
    });
    root.append(section(data.title || "Quiz", form));
  }
  if (data.interview?.length) {
    const useTutor = await tutorAvailable();
    const box = h("div", {});
    data.interview.forEach((iq, n) => {
      const ta = h("textarea", { rows: 5, "aria-label": `Answer to interview question ${n + 1}` });
      ta.value = rec[`iq${n}`] || "";
      ta.addEventListener("input", () => store.updateTrack(page.id, { [`iq${n}`]: ta.value }));
      box.append(h("div", { class: "card" }, h("h3", {}, `Interview question ${n + 1}`), h("p", {}, iq.q), ta,
        useTutor ? button("Mock interviewer: grade my answer", () =>
          openTutor("interview", { lessonTitle: page.title, task: iq.q, explainText: ta.value, rubric: iq.rubric }), "btn")
          : h("details", {}, h("summary", {}, "Self-check rubric (tutor off)"), h("ul", {}, iq.rubric.map((r) => h("li", {}, r))))));
    });
    root.append(section("Interview practice: answer out loud first, then write it", box));
  }
}

// ------------------------------------------------------------ simulator

export async function renderSimPage(root) {
  const worlds = await loadJSON("content/sim/worlds.json");
  const starter = await loadText("content/sim/starter_controller.py");
  root.append(h("h1", {}, "Robot simulator"),
    h("p", {}, "Write control(sensors, dt), which returns (left_speed, right_speed) in m/s. Every sensor is noisy, like a real one. See the reference below the editor."));
  const select = h("select", { "aria-label": "World" }, Object.keys(worlds).map((k) => h("option", { value: k }, worlds[k].title || k)));
  const seconds = h("input", { type: "number", value: 30, min: 1, max: 120, class: "small", "aria-label": "Seconds to simulate" });
  const host = h("div", {});
  const status = h("div", {});
  const viewHost = h("div", {});
  root.append(host, h("div", { class: "row" }, h("label", {}, "World ", select), h("label", {}, " Seconds ", seconds),
    button("Run simulation", run, "btn primary")), status, viewHost);
  const cm = createEditor(host, { value: localStorageGet("pfr.sim.code") || starter, onChange: (v) => localStorageSet("pfr.sim.code", v), onRun: run });
  const view = createSimView(viewHost);
  async function run() {
    clear(status).append(h("div", { class: "muted" }, "Simulating…"));
    const res = await runSim(cm.getValue(), worlds[select.value].world, Number(seconds.value) || 30, 1);
    clear(status);
    if (res.stdout) status.append(h("pre", { class: "stdout" }, res.stdout.slice(-3000)));
    if (res.error) {
      const { errorBlock } = await import("./exercise.js");
      status.append(errorBlock(res.error));
      cm.markError(res.error.lineno);
      return;
    }
    cm.markError(0);
    view.load(res);
    view.play();
  }
  const ref = h("div", { class: "card" });
  await renderMd(ref, await loadText("content/sim/reference.md"));
  root.append(ref);
}

function localStorageGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function localStorageSet(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } }

// ------------------------------------------------------------ project & no hands

export async function renderProject(root, curriculum, moduleId) {
  const mod = await loadModule(moduleId);
  const p = mod.project;
  const allMastered = mod.lessons.every((id) => store.getState().lessons[id]?.masteredAt);
  root.append(h("div", { class: "crumbs" }, h("a", { href: `#/m/${moduleId}` }, mod.title)), h("h1", {}, `Project: ${p.title}`));
  if (!allMastered) { root.append(h("div", { class: "alert warn" }, "Master every lesson first.")); return; }
  const brief = h("article", { class: "lesson-body" });
  await renderMd(brief, await loadText(`${mod.base}/${p.brief}`));
  root.append(brief);
  const [starter, tests, readme] = await Promise.all([loadText(`${mod.base}/${p.starter}`), loadText(`${mod.base}/${p.tests}`), loadText(`${mod.base}/${p.readme}`)]);
  const extraFiles = {};
  for (const [dest, src] of Object.entries(p.dataFiles || {})) extraFiles[dest] = await loadText(src);
  const saved = store.getState().projects[moduleId]?.code || localStorageGet(`pfr.project.${moduleId}`);
  const ex = renderExercise(root, {
    title: "Your project code", starter, tests, testName: "test_project.py", saved, extraFiles, timeoutMs: 30000,
    onSave: (v) => localStorageSet(`pfr.project.${moduleId}`, v),
    hints: p.hints, tutorCtx: () => ({ lessonTitle: `${mod.title} project: ${p.title}`, task: p.title }),
    onPass: (code) => { store.recordProject(moduleId, code); store.recordActivity(); toast("Project passed! Export it to your portfolio.", "ok"); },
  });
  root.append(section("Export to your portfolio",
    h("p", {}, "Download your code and a README template, then put them in your own GitHub repo. Fill in the README yourself: that's part of the project."),
    h("div", { class: "row" },
      button(`Download ${p.exportName || "project.py"}`, () => download(p.exportName || "project.py", ex.editor.getValue(), "text/x-python")),
      button("Download README.md template", () => download("README.md", readme, "text/markdown"))),
    p.resumeBullet ? h("div", { class: "alert info" }, h("strong", {}, "Suggested resume bullet (only after the tests pass, and fill in YOUR numbers): "), p.resumeBullet) : null));
}

export async function renderNoHands(root, curriculum, moduleId) {
  const mod = await loadModule(moduleId);
  const nh = mod.noHands;
  const allMastered = mod.lessons.every((id) => store.getState().lessons[id]?.masteredAt);
  root.append(h("div", { class: "crumbs" }, h("a", { href: `#/m/${moduleId}` }, mod.title)), h("h1", {}, `No Hands checkpoint: ${nh.title}`));
  if (!allMastered) { root.append(h("div", { class: "alert warn" }, "Master every lesson first.")); return; }
  const brief = h("article", { class: "lesson-body" });
  await renderMd(brief, await loadText(`${mod.base}/${nh.brief}`));
  const [starter, tests] = await Promise.all([loadText(`${mod.base}/${nh.starter}`), loadText(`${mod.base}/${nh.tests}`)]);
  const timer = h("div", { class: "timer" }, "Press Start when you're ready. Closed book: no notes, no AI, no pasting.");
  const stage = h("div", {});
  root.append(brief, timer, stage);
  const startBtn = button("Start checkpoint", () => {
    startBtn.remove();
    const end = Date.now() + nh.minutes * 60000;
    const tick = setInterval(() => {
      const left = Math.max(0, end - Date.now());
      timer.textContent = `Time left: ${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}`;
      if (!left) { clearInterval(tick); timer.textContent = "Time's up. You can still finish, but note how long it took."; }
    }, 1000);
    renderExercise(stage, {
      starter, tests, testName: "test_nohands.py", noHands: true,
      onPass: () => { clearInterval(tick); store.recordNoHands(moduleId); store.recordActivity(); toast("No Hands checkpoint passed. That skill is yours. 💪", "ok"); },
    });
  }, "btn primary");
  root.append(startBtn);
}

// ------------------------------------------------------------ settings

export async function renderSettings(root) {
  const st = store.getState();
  const tutorOn = await tutorAvailable();
  const theme = h("select", { "aria-label": "Theme" }, ["auto", "light", "dark"].map((t) => h("option", { value: t, selected: st.settings.theme === t }, t)));
  theme.addEventListener("change", () => { store.setSetting("theme", theme.value); applyTheme(theme.value); });
  const file = h("input", { type: "file", accept: "application/json", "aria-label": "Import progress file" });
  file.addEventListener("change", async () => {
    try {
      store.importJSON(await file.files[0].text());
      toast("Progress imported.", "ok");
      setTimeout(() => location.reload(), 600);
    } catch (err) {
      toast(err.message, "bad");
    }
  });
  root.append(h("h1", {}, "Settings"),
    section("Appearance", h("label", {}, "Theme ", theme)),
    section("Progress",
      h("p", {}, store.storageAvailable() ? "Progress is saved in this browser (localStorage)." : "⚠ Browser storage is blocked. Progress lasts only until you close this tab. Export it!"),
      h("div", { class: "row" },
        button("Export progress (JSON)", () => download(`pfr-progress-${store.dayKey()}.json`, store.exportJSON(), "application/json"), "btn primary"),
        h("label", { class: "btn" }, "Import… ", file),
        button("Reset all progress", () => { if (confirm("Erase ALL progress in this browser? Export first if unsure.")) { store.resetAll(); location.reload(); } }, "btn danger"))),
    section("AI tutor", h("p", {}, tutorOn
      ? "✓ Tutor is on (config.local.json found on localhost)."
      : "Tutor is off. To enable it: copy config.local.example.json to config.local.json in the repo root, add your Anthropic API key, and open the site from http://localhost:8000. The file is gitignored and never deployed.")));
}

export function applyTheme(theme) {
  if (theme === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", theme);
}
