# Build Progress

The source of truth for the plan is [PLAN.md](PLAN.md). Authoring rules are in
[CONTENT_GUIDE.md](CONTENT_GUIDE.md). Update this file at the end of every build session.

## Phase status

| Phase | Scope | Status | Date |
|---|---|---|---|
| 1 | Research, curriculum, roadmap, projects, shopping list, architecture | ✅ Approved and committed | 2026-10-28 |
| 2 | Site shell + Module 0 + Sprint milestone guides + first week of C and Interview tracks | ✅ Built, verified, deployed | 2026-10-28 |
| 3+ | One complete module per session, just ahead of the learner | ⏳ Next: see "Next session" | |

Live site: https://marfo-jo.github.io/Python-for-robotics/ (public repo `marfo-jo/Python-for-robotics`).
Answer key: private repo `marfo-jo/Python-for-robotics-answer-key`, cloned into gitignored `verification/`.

## Environment log

| Date | Change | Approved by learner |
|---|---|---|
| 2026-10-28 | `pyserial 3.5` installed in conda env `robotics-course` | Yes |
| 2026-10-28 | GitHub CLI 2.103.3 installed (winget); logged in as marfo-jo | Yes |

Baseline `robotics-course` env: Python 3.11.18, numpy 2.4.6, matplotlib 3.11.2, opencv-python 4.14.0, pytest 9.1.1, pyserial 3.5.
Browser runtime: Pyodide 314.0.7 (Python 3.14). Full pin list in `vendor/VERSIONS.md`.

## What Phase 2 delivered

- **Shell:**
  - **Pages:** hash router, curriculum sidebar (locked/unlocked/mastered), dashboard (streak, this-week roadmap, skills radar, resume-ready skills), light/dark/auto theme, responsive layout, keyboard shortcuts (`?` for help).
  - **Editor:** CodeMirror 5, with Run/Submit and a paste guard for No Hands checkpoints.
  - **Pyodide runner:** runs in a Web Worker. Runaway code is stopped by a timeout and the worker restarts. Package downloads are timed separately from code execution.
  - **Hidden tests:** real pytest, with test docstrings shown as test names.
  - **Error explainer:** about 30 rules, plus a "how to read a traceback" guide.
  - **Tracer:** step-through code tracer.
  - **Visuals:** NMEA field explorer and XOR checksum stepper.
  - **2D simulator:** pure Python (`app/py/pfr_sim.py`) running in the browser and locally, with a canvas renderer, 4 worlds, and noisy range/IMU/encoder/GPS/line-camera sensors.
  - **Progress:** stored in localStorage (guarded with try/catch), with JSON export/import.
  - **Review queue and tired-day mode:** Leitner boxes at 1/3/7/14/30 days. Tired-day mode is the review queue plus one drill.
  - **Mastery, project and No Hands pages:** mastery quiz (80%, reshuffled retakes), project page with .py + README export, No Hands checkpoint with a timer.
  - **Optional tutor:** loaded only on localhost when `config.local.json` exists. It supports hints, explaining errors, grill mode, explain-back grading, mock interviews, and full solutions only after 3 real attempts (enforced by the app).
- **Module 0:** 12 lessons, quiz (pool 48, draw 15), NMEA log analyzer project, No Hands RMC checkpoint, ROS 2 and C++ bridge boxes.
- **Sprint guides:** Sprint 1 (overview + 1.1 to 1.7), Sprint 2 (overview + 2.1 to 2.5), and 3 just-in-time background pages. Includes 3 wiring/frame SVGs, 5 learner pytest files (`local/sprint1`, `local/sprint2`), and an I2C scanner diagnostic sketch.
- **C for Embedded:** C1 and C2 pages and quizzes; starters in `local/c-embedded/` plus `check.sh`, which runs in the VM.
- **Interview Refreshers:** STAR intro, STAR 1, STAR 2, resume audit, A1 (dividers and pull-ups) with quizzes and rubric'd interview questions.
- **Tooling:**
  - `tools/verify.py`: local CPython checks.
  - `tools/browser_selftest.py`: headless Chrome + Pyodide, plus `--ui` page rendering.
  - `tools/new_lesson.py`: scaffolds a new lesson.
  - `.github/workflows/pages.yml`: deploys only the site folders.

## Verification log (2026-10-28)

| Scope | Local (`tools/verify.py`, Python 3.11) | Browser (`tools/browser_selftest.py`, Pyodide 3.14) |
|---|---|---|
| Module 0, lessons 0.1 to 0.12 + quiz + project + No Hands + bridges | 472/472 PASS | 159/159 PASS (examples, predicts, tracers, starter fails, reference passes, bug fixed, project, No Hands, 38 runnable quiz items) |
| Tracks (sprints, C, interview) | 115/115 PASS | every track page renders, no broken images |
| Simulator | 5/5 PASS | runs in Pyodide |
| UI (all 12 lessons, quiz, project, No Hands, module, dashboard, review, sim, settings) | | PASS, no uncaught errors |
| Deploy | | Pages live. `verification/`, `tools/`, `docs/` return 404 on the site |

Per-lesson local checks: 0.1: 29 · 0.2: 30 · 0.3: 30 · 0.4: 30 · 0.5: 31 · 0.6: 31 · 0.7: 31 · 0.8: 31 · 0.9: 30 · 0.10: 30 · 0.11: 31 · 0.12: 29.
Each challenge has 4 known-wrong solutions that fail, and the reference passes.

### Content fix (2026-10-29): no untaught protocol knowledge

Learner-reported bug: a lesson 0.1 question asked for the index of the GGA fix-quality field, but the field layout hadn't been shown anywhere.

- **New rule:** questions test the Python skill, never memorized protocol details (CONTENT_GUIDE.md).
- **Shared reference tables** in `content/reference/nmea.json`: anatomy, checksum, gga, rmc, gsa, vtg, gsv, fixquality (codes 0 to 8), ddmm, utctime. They appear next to any item that declares `refs`, and in prose and briefs via `{{ref:id}}`.
- **The GGA table** is now in lesson 0.1, where fields are first used.
- **Audit:** every Module 0 lesson item, all 48 quiz items, the project, and the No Hands checkpoint. About 60 items were fixed with a reference, made self-contained, or rewritten to test a Python skill (fs-lon-width and f-xor-range were pure recall).
- **`verify.py` enforces the rule:**
  - Challenges, bugs, the project, and the No Hands checkpoint must declare `refs`.
  - Every ref id must exist.
  - A heuristic flags field or index questions that have no reference.
- **Re-verified:** 672/672 local checks; the Pyodide self-test and the UI self-test pass, including checks that the reference tables render.

### UI fix (2026-10-29): no code-font ligatures

Learner-reported bug: the code font (Cascadia Code) rendered `!=` as ≠, `<=` as ≤, and so on. Ligatures are now off (`font-variant-ligatures: none; font-feature-settings: "liga" 0, "calt" 0`) on every code surface: inline code, pre blocks, the tracer, and the CodeMirror editor lines, which `codemirror.css` had set to `contextual`. The UI self-test checks the computed style in both light and dark themes. The track-page image check now waits for images to load, which fixed an intermittent false failure.

### UI fix (2026-10-31): predict-first shows the code

Learner-reported bug: a "Predict first" gate hid the whole visual, including the traced code and the input sentence, so questions like "which branch runs?" couldn't be answered.

- **Now:** the code (tracer) or the sentence (NMEA field explorer, XOR stepper; shown read-only) is always visible, with the prediction box right below it. Only the interactive part waits for the prediction: the step-through controls, variables, and output for the tracer, and the split table or XOR stepper for the NMEA visuals. Your prediction and the Check then appear in the same spot.
- **How:** components are now `render(el, props, gate)`. They place the gate after their inputs and return `unlock()` (`app/viz/index.js` documents this). The rule is in CONTENT_GUIDE.md: a predict-first question must be answerable from the code or sentence alone.
- **Audit:** all 13 predict-first visuals in Module 0 (11 tracers in 0.2 to 0.12, the field explorer in 0.1, and the XOR stepper in 0.4). Each one is answerable from the code or sentence now shown, so no content changes were needed. The 8 visuals without a gate already showed everything.
- **Re-verified:** the UI self-test now checks every gated visual: inputs are visible before the gate, the interactive part is hidden, and it opens after you predict. 13/13 pass, the full UI self-test passes, and `verify.py` passes 672/672. Checked by hand in the browser on lesson 0.2.

### UI feature (2026-11-29): detailed progress and time plan

Learner request: there was no progress bar, and the only time guidance was a single "About 80 minutes" per lesson, so it wasn't clear how long each section should take or what to work on next. The learner is on lesson 0.8. The roadmap had 0.8 in W1, so they're about 3 weeks behind it.

- **Lesson page:** a sticky bar under the top bar shows each part of the lesson (read and run examples, predict, visuals, challenge, find the bug, explain back). Segment width shows the time budget and the fill shows progress. It also shows parts done, minutes left, and a "Next:" link that jumps to that part. The header has a time-plan table with a minute budget per part, and each row jumps to its part.
- **Module page:** a meter with % done, lessons mastered, and hours left (lessons plus the quiz, No Hands checkpoint, and project), and how many study days that is at your daily time. A started lesson gets a mini part bar and "~N of M min left".
- **Dashboard:** a "Your progress" card with the current lesson's part bar, the module meter, and a projected finish date. **Today's plan** is a minutes-per-day picker (default 75, from PLAN.md's 1.25 h a weekday) that fills the day with the next parts in order. When the roadmap planned the current lesson for a week that has already passed, a note says how far behind it you are and that "This week" still follows the original plan.
- **How:** `app/progress.js` splits `lesson.minutes` by fixed shares: read 30%, predict 10%, visuals 10%, challenge 25%, bug 15%, explain 10%. Two new progress-only marks are stored per lesson: `examplesRun` and `vizUsed`. They aren't needed for mastery. Read and visuals also count as done once a later part has progress, so older progress files still look right. `module.json` gained `quizMinutes` (30) and `project.minutes` (240). These are estimates: PLAN.md budgets 5 to 10 h for a module wrap-up.
- **Also fixed:** on phones the lesson page was 980px wide and scrolled sideways, because the mobile grid column was `1fr` instead of `minmax(0, 1fr)`.
- **Verified:** the UI self-test adds 5 checks: the dashboard card and today's plan, the module meter, the lesson bar and time plan, and the lesson page fitting a 375px width. The full UI self-test passes, and `verify.py` passes 672/672. Checked by hand in the browser (desktop and phone width) with progress matching the learner's.
- **Open question for the learner:** the roadmap in `curriculum.json` and PLAN.md still has the original dates. Module S and Module 1 (planned for W3 to W5) aren't built yet.

### UI redesign (2026-11-29): lab bench, GPS track

Learner feedback: the original site looked bare. Two restyles the same day were rejected or replaced:
- The first (indigo/cyan gradients, glows, glass, pill chips, icon tiles, a ring) read as "AI slop".
- The second (an engineering datasheet: hairline rules, mono all-caps labels, numbered sections, near-black with one orange accent) still matched the clichés listed in Anthropic's frontend-design skill.

The learner asked for skills to improve the work. That skill was safety-checked (it's a single markdown file with no scripts, hooks, or connectors) and offered to the learner for install. This version follows its process: write a plan grounded in the subject, review it against the defaults, then build and critique from screenshots.

- **Plan:**
  - **Color:** aluminum lab-bench grey `#EBEEF1`, white panels, navy ink `#13233A`, and highlighter yellow `#F5C400`. Green and red are used only for pass and fail.
  - **Type:** Atkinson Hyperlegible Next for text and Atkinson Hyperlegible Mono for code, from Google Fonts (approved). The Braille Institute designed them so 0/O and l/1/I can't be confused, which matters for reading NMEA strings.
  - **The one bold element:** progress as a GPS track (`gpsTrack()` in `pages.js`). Module 0's 12 lessons are waypoints on a route over a faint map grid, with a start pad and a finish flag for the quiz and project. Finished legs are solid, the rest dotted, and a robot marker sits at the current lesson. Every waypoint links to its lesson. On the dashboard the finished route draws in once on load; that's the only page animation, and reduced motion turns it off.
  - **Everything else is quiet:** sentence-case labels, plain-English copy, light code panels, and yellow only for "current" (the robot, the current lesson, the next part, today's first step, and the traced code line, which looks highlighted).
- **Removed:** all-caps mono labels, middle-dot meta strings, "→"/"↓" on links and buttons, §/Fig. numbering, stat tiles, the big percentage figure, the lesson strip, gradient text, and per-section fade-ups. Numbering is kept only where the content really is a sequence (the lesson list and today's steps).
- **Copy:** the dashboard header is the lesson name plus one sentence saying what's next. The stats are now a sentence ("You've mastered 7 of 12 lessons… 0 review cards are due.").
- **Phones:** the track keeps a readable size, scrolls sideways, and opens centered on the robot.
- **Bug fixed during the review:** a CSS animation on the robot's SVG `<g>` replaced its `transform` attribute, which would have flashed the robot at the top-left corner. The animation now runs on an inner group.
- **Verified:**
  - The UI self-test passes, including the ligature checks (both themes), the 375px phone width, and the progress checks, which now look for the track's 12 waypoints and the robot.
  - The full Pyodide self-test passes, and `verify.py` passes.
  - Checked by hand in light and dark themes, at desktop and phone widths.

### Design review (2026-11-29): frontend-design skill, formal pass

The learner asked for a formal review once the frontend-design skill was installed (`~/.claude/skills/frontend-design`, copied from anthropics/claude-plugins-official after a safety review; SHA-256 matches upstream). Every page type was checked against the skill: dashboard, module, lesson (all parts), review, and tracks.

What still read as templated, and what changed:
1. **Sidebar:** 20 "soon" module rows outweighed the real ones. They now fold into one "20 more modules planned" disclosure.
2. **Dashboard:** below the route, This week, Skills radar, Resume-ready skills, and Tracks were identical white cards (the SaaS-card kit). Only Today's plan is a panel now; the other sections sit on the background.
3. **Repetition:** Today's plan repeated the module meter and the time left, which the route and summary already show. It now holds only the pace and the finish date.
4. **Duplicate labels:** "Predict the output" on every predict block under a "Predict, then check" heading, and "Explain it back" twice. Both block titles are removed.
5. **Yellow overuse:** yellow is reserved for "you are here", but every open page in a track list was yellow. Only the current lesson or the next page gets it now; other open items are neutral numbered circles.
6. **Emoji and shouting in the copy** (🔒 🎉 🐞 🔥 📖, "AND"): replaced with plain words. Locked items now say when they open.
7. **Middle-dot strings left over** in the review card meta, track target dates, and locked lessons: rewritten as plain phrases. Dates now read like "Nov 2".
8. **Button labels now say what happens:**
   - "Submit" became "Run hidden tests".
   - "Submit quiz" became "Grade my answers".
   - "Submit explanation" became "Check my explanation".
9. **Empty review queue:** it now explains the schedule and links to the current lesson.
10. **Bug report:** it was styled like an error alert (pink with a 🐞). It's now a neutral panel labeled "Bug report".

Kept on purpose: the GPS route (the one bold element), check marks as status, and "→" inside code explanations (`sentence[0:6] → "$GPGGA"`, call stacks), where the arrow means something.

Verified: the UI self-test, the full Pyodide self-test, and `verify.py` all pass, and every lesson renders the same number of editors as before (9 to 11 each). Checked by hand at desktop width.

### Design blend (2026-11-29): datasheet palette and type, GPS-track layout

The learner liked both the datasheet version (warm black, orange accents, IBM Plex, the orange/green/amber code colors) and the GPS-track version, and asked for the best of both without the template look.

- **Kept from the datasheet:**
  - The warm-black dark theme (`#121211`), with the warm-paper light theme as its pair.
  - IBM Plex Sans for text and IBM Plex Mono for code.
  - The dark ink code panel with orange keywords, sage-green strings, and amber numbers.
- **Kept from the GPS-track version:**
  - The route as the one bold element.
  - Sentence-case, plain-English copy.
  - Calm panels and the folded sidebar.
  - Nothing from the datasheet's template chrome: no all-caps mono labels, no § or Fig. numbering, no middle-dot strings.
- **New: each accent has one job:**
  - **Orange `#ff5a1f`:** you are here, or the next step. That's the robot, the current lesson, the next part, the Continue button (dark text on orange), the traced code line, and the active sidebar edge.
  - **Green `#6cc788`, or `#1f7a3a` on paper:** done. The finished route and waypoints, mastered lessons, finished parts, passed tests.
  - **Amber `#e8c060`, or `#b7860b` on paper:** the goal and cautions. The finish flag, the behind-schedule note, warnings.
- **Review against the skill:** "near-black with one bright accent" is on its list of defaults, but the learner asked for it, and the skill says the brief wins. The three-role system and the route are what make it specific to this course.
- **Verified:** the UI self-test, the full Pyodide self-test, and `verify.py` all pass. Checked by hand in dark (dashboard, lesson trace) and light themes.

### Not yet verified (needs the learner's VM or hardware)

- [ ] C1/C2: run `bash local/c-embedded/check.sh` in the Ubuntu VM on the answer-key files. They pass the avr-gcc syntax check, but no output has been checked yet. Two outputs assume gcc 11 behavior: int16 wraparound and `__STDC_VERSION__ = 201112`.
- [ ] C2 sketch on a real Uno: compare the Serial output with `sizes_uno.expected.txt`.
- [ ] `bridge-cpp.md` (Module 0): compile once with `g++ -std=c++17 -Wall -Wextra` in the VM. There's no C++ compiler on Windows.
- [ ] `bridge-ros.md`: confirm the `nmea_navsat_driver` topic names in Humble and that the Jazzy package exists.
- [ ] AI tutor: the code path is written against `@anthropic-ai/sdk@0.133.0` but hasn't been exercised with a real key. Test it once `config.local.json` exists.
- [ ] a01 page: confirm the ATmega328P TWI V_IH figure in the datasheet.

## Next session (in priority order, by date needed)

1. **SfM concept primer, lessons CS.1 to CS.3** (coursework track). It's needed in W1, before the EECE7150 homework is due **Nov 13**.
2. **C3 to C7** (W1, from Nov 2) and **Interview W1** (STAR 3 and 4; A5 BJT and A6 MOSFET, which double as review for the Nov 19 ME5245 midterm).
3. **Weekly Boss Fight** (first one on Sunday Nov 15), **Interview Mode** (timed coding questions), and **Code Reading Drills**. These site-wide features from the spec aren't built yet.
4. **Module S: Sensor Data Toolkit** (W3, from Nov 16).
5. Minor: the browser self-test doesn't run the known-wrong solutions under Pyodide (only `verify.py` does, on 3.11).

## Learner action items

- [ ] **Order parts Order 1 now** (PLAN.md Section 6), including the dedicated 12V 2A+ supply for the motor rig.
- [ ] Start Sprint 1, milestone 1.1 as soon as the IMU arrives (target Nov 2).
- [ ] Identify the Raspberry Pi model (`cat /proc/device-tree/model`).
- [ ] When convenient: run the VM checks listed above.
- [ ] Winter break (Dec 21 to Jan 10): build a fresh Ubuntu 24.04 + Jazzy VM (PLAN.md Section 4).
