import { TOPICS } from "./topics.js";
import * as progress from "./progress.js";
import { mountCalculator } from "./calculator.js";
import { mountScratchpad } from "./scratchpad.js";

const PRACTICE_COUNT = 5;
const TEST_COUNT = 5;
const TEST_SECONDS_PER_Q = 60;
const DIFFICULTIES = ["easy", "medium", "hard"];

const state = {
  topic: null,
  difficulty: "medium",
  timed: false,
  practice: null,
  test: null,
  results: null,
};

const root = document.getElementById("app");

// ---------------- helpers ----------------

function el(tag, opts = {}, ...kids) {
  const e = document.createElement(tag);
  if (opts.className) e.className = opts.className;
  if (opts.text != null) e.textContent = opts.text;
  if (opts.html != null) e.innerHTML = opts.html;
  if (opts.attrs) for (const [k, v] of Object.entries(opts.attrs)) e.setAttribute(k, v);
  if (opts.on) for (const [k, v] of Object.entries(opts.on)) e.addEventListener(k, v);
  for (const k of kids) if (k != null) e.append(k);
  return e;
}

function clear() { root.replaceChildren(); }

function attachCalcDropdown(parent) {
  const wrap = el("div", { className: "calc-wrap" });
  let opened = false;
  let mounted = null;
  const btn = el("button", {
    text: "Show calculator ▾",
    className: "calc-toggle",
    on: {
      click: () => {
        opened = !opened;
        if (opened) {
          if (!mounted) mounted = mountCalculator(holder);
          holder.style.display = "block";
          btn.textContent = "Hide calculator ▴";
        } else {
          holder.style.display = "none";
          btn.textContent = "Show calculator ▾";
        }
      },
    },
  });
  const holder = el("div", { className: "calc-holder" });
  holder.style.display = "none";
  wrap.append(btn, holder);
  parent.appendChild(wrap);
}

function fracBlock(num, den) {
  const f = el("div", { className: "frac" });
  f.append(
    el("div", { className: "frac-num", text: String(num) }),
    el("div", { className: "frac-bar" }),
    el("div", { className: "frac-den", text: String(den) }),
  );
  return f;
}

// ---------------- screens ----------------

function showHome() {
  clear();
  const view = el("section", { className: "screen home" });

  view.append(el("img", { className: "logo", attrs: { src: "math_logo.jpeg", alt: "" } }));
  view.append(el("h1", { text: "Math Helper" }));
  view.append(el("p", { className: "subtitle", text: "What do you need help with today?" }));

  const categories = {};
  for (const t of TOPICS) (categories[t.category] ||= []).push(t);

  for (const [cat, items] of Object.entries(categories)) {
    view.append(el("h2", { className: "cat", text: cat }));
    const list = el("div", { className: "topic-list" });
    for (const t of items) list.append(topicRow(t));
    view.append(list);
  }

  root.append(view);
  // hide broken logo gracefully
  view.querySelector(".logo").addEventListener("error", (e) => e.target.remove());
}

function topicRow(topic) {
  const s = progress.getSummary(topic.name);
  const row = el("div", { className: "topic-row" });
  row.append(el("button", {
    className: "topic-btn",
    text: topic.name,
    on: { click: () => { state.topic = topic; showLesson(); } },
  }));
  if (s) {
    let badge, cls;
    if (progress.isMastered(topic.name)) {
      badge = `★ ${s.bestPct}%`; cls = "badge mastered";
    } else {
      badge = `best ${s.bestPct}%`;
      cls = s.bestPct >= 50 ? "badge ok" : "badge dim";
    }
    if (s.currentStreak >= 2) badge += `  · streak ${s.currentStreak}`;
    row.append(el("span", { className: cls, text: badge }));
  }
  return row;
}

function showLesson() {
  clear();
  const t = state.topic;
  const view = el("section", { className: "screen lesson" });
  view.append(el("h1", { text: t.name }));
  view.append(el("p", { className: "cat-tag", text: t.category }));

  view.append(el("h3", { text: "Example problem:" }));
  view.append(renderExample(t));

  view.append(el("h3", { text: "Step-by-step walkthrough:" }));
  const list = el("ol", { className: "walk" });
  for (const step of t.walkthrough) list.append(el("li", { text: step }));
  view.append(list);

  const diffRow = el("div", { className: "diff-row" });
  diffRow.append(el("strong", { text: "Difficulty:" }));
  for (const d of DIFFICULTIES) {
    const id = `diff-${d}`;
    diffRow.append(
      el("label", { className: "diff-label" },
        el("input", {
          attrs: { type: "radio", name: "diff", id, value: d },
          on: { change: (e) => { if (e.target.checked) state.difficulty = d; } },
        }),
        el("span", { text: d[0].toUpperCase() + d.slice(1) }),
      )
    );
  }
  view.append(diffRow);
  // set initial
  diffRow.querySelector(`input[value="${state.difficulty}"]`).checked = true;

  const btnRow = el("div", { className: "btn-row" });
  btnRow.append(
    el("button", { text: "← Back to topics", on: { click: showHome } }),
    el("button", {
      className: "primary",
      text: `Start ${PRACTICE_COUNT} practice problems  →`,
      on: { click: showPractice },
    }),
  );
  view.append(btnRow);

  root.append(view);
}

function renderExample(t) {
  if (t.exampleFrac && t.name === "Add Fractions") {
    const [n1, d1, n2, d2, rn, rd] = t.exampleFrac;
    const row = el("div", { className: "ex-row" });
    row.append(fracBlock(n1, d1), el("span", { text: "+" }),
               fracBlock(n2, d2), el("span", { text: "=" }),
               fracBlock(rn, rd));
    return row;
  }
  if (t.exampleFrac && t.name === "Simplify Fraction") {
    const [n1, d1, , , rn, rd] = t.exampleFrac;
    const row = el("div", { className: "ex-row" });
    row.append(el("span", { text: "Simplify" }), fracBlock(n1, d1),
               el("span", { text: "=" }), fracBlock(rn, rd));
    return row;
  }
  return el("p", { className: "example", text: t.example });
}

function showPractice() {
  clear();
  state.practice = {
    idx: 0, correct: 0,
    problems: Array.from({ length: PRACTICE_COUNT }, () => state.topic.generate(state.difficulty)),
  };
  renderPractice();
}

function renderPractice() {
  clear();
  const t = state.topic;
  const p = state.practice;
  const cur = p.problems[p.idx];

  const view = el("section", { className: "screen practice" });
  const header = el("h1", { text: `Practice  ${p.idx + 1} / ${PRACTICE_COUNT}` });
  const subhead = el("p", {
    className: "subhead",
    text: `Difficulty: ${state.difficulty}  ·  Correct so far: ${p.correct} / ${p.idx}`,
  });
  view.append(header, subhead);

  const qRow = el("div", { className: "q-row" });
  qRow.append(el("p", { className: "question", text: cur.q }));
  if (cur.draw) {
    const c = el("canvas", { attrs: { width: 240, height: 160 }, className: "diagram" });
    qRow.append(c);
    requestAnimationFrame(() => cur.draw(c.getContext("2d")));
  }
  view.append(qRow);

  if (t.needsCalc) attachCalcDropdown(view);

  mountScratchpad(view, { width: 720, height: 140 });

  const entryRow = el("div", { className: "entry-row" });
  const input = el("input", {
    attrs: { type: "text", inputmode: "decimal", autocomplete: "off",
             placeholder: "Your answer" },
    className: "answer",
  });
  const submitBtn = el("button", { className: "primary", text: "Submit" });
  const hintBtn = el("button", { text: "Hint" });
  const nextBtn = el("button", { text: "Next →", attrs: { disabled: "" } });
  entryRow.append(input, submitBtn, hintBtn, nextBtn);
  view.append(entryRow);

  const feedback = el("div", { className: "feedback" });
  view.append(feedback);
  view.append(el("button", { text: "Quit to topics", className: "quit", on: { click: showHome } }));

  root.append(view);
  input.focus();

  let hintUsed = false;
  let submitted = false;

  const doHint = () => {
    if (hintUsed) return;
    feedback.textContent = `Hint: ${t.walkthrough[0]}`;
    feedback.className = "feedback warn";
    hintUsed = true;
    hintBtn.disabled = true;
  };
  hintBtn.addEventListener("click", doHint);

  const doSubmit = () => {
    if (submitted) return;
    const user = input.value.trim();
    if (!user) return;
    const ok = t.check(user, cur.ans);
    if (ok === null) {
      feedback.textContent = "Couldn't read that answer. Enter a number (or a/b for fractions).";
      feedback.className = "feedback bad";
      return;
    }
    if (ok) {
      p.correct += 1;
      feedback.textContent = "✓ Correct!";
      feedback.className = "feedback ok";
    } else {
      feedback.textContent = `✗ Not quite. The answer is ${cur.ans}.\n\nWhy: ${cur.explain(user)}`;
      feedback.className = "feedback bad";
    }
    subhead.textContent = `Difficulty: ${state.difficulty}  ·  Correct so far: ${p.correct} / ${p.idx + 1}`;
    submitted = true;
    submitBtn.disabled = true;
    hintBtn.disabled = true;
    nextBtn.disabled = false;
    nextBtn.focus();
  };
  submitBtn.addEventListener("click", doSubmit);
  input.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (!submitted) doSubmit(); else nextBtn.click();
  });

  nextBtn.addEventListener("click", () => {
    p.idx += 1;
    if (p.idx >= PRACTICE_COUNT) showTestIntro();
    else renderPractice();
  });
}

function showTestIntro() {
  clear();
  const view = el("section", { className: "screen intro" });
  view.append(
    el("h1", { text: "Ready for the test?" }),
    el("p", { text: `${TEST_COUNT} questions. No feedback until the end.` }),
    el("p", { className: "dim", text: `Difficulty: ${state.difficulty}` }),
  );
  const cb = el("input", { attrs: { type: "checkbox", id: "timed" } });
  cb.checked = state.timed;
  view.append(
    el("label", { className: "timed-label", attrs: { for: "timed" } },
      cb, el("span", { text: ` Timed (${TEST_SECONDS_PER_Q}s per question)` })),
  );
  const btnRow = el("div", { className: "btn-row" });
  btnRow.append(
    el("button", { text: "More practice first", on: { click: showPractice } }),
    el("button", {
      className: "primary", text: "Start test",
      on: { click: () => { state.timed = cb.checked; showTest(); } },
    }),
    el("button", { text: "Back to lesson", on: { click: showLesson } }),
  );
  view.append(btnRow);
  root.append(view);
}

function showTest(problems = null) {
  clear();
  state.test = {
    idx: 0,
    problems: problems || Array.from({ length: TEST_COUNT }, () => state.topic.generate(state.difficulty)),
    responses: [],
    timer: null,
    timeLeft: TEST_SECONDS_PER_Q,
  };
  renderTest();
}

function renderTest() {
  clear();
  const t = state.topic;
  const T = state.test;
  const cur = T.problems[T.idx];

  const view = el("section", { className: "screen test" });
  const head = el("div", { className: "head-row" });
  head.append(el("h1", { text: `Test  ${T.idx + 1} / ${T.problems.length}` }));
  const timerLbl = el("span", { className: "timer" });
  head.append(timerLbl);
  view.append(head);
  view.append(el("p", { className: "dim", text: "Test mode — answers shown at the end." }));

  const qRow = el("div", { className: "q-row" });
  qRow.append(el("p", { className: "question", text: cur.q }));
  if (cur.draw) {
    const c = el("canvas", { attrs: { width: 240, height: 160 }, className: "diagram" });
    qRow.append(c);
    requestAnimationFrame(() => cur.draw(c.getContext("2d")));
  }
  view.append(qRow);

  if (t.needsCalc) attachCalcDropdown(view);
  mountScratchpad(view, { width: 720, height: 140 });

  const entryRow = el("div", { className: "entry-row" });
  const input = el("input", {
    attrs: { type: "text", inputmode: "decimal", autocomplete: "off", placeholder: "Your answer" },
    className: "answer",
  });
  const submitBtn = el("button", { className: "primary", text: "Submit answer" });
  entryRow.append(input, submitBtn);
  view.append(entryRow);

  const warning = el("div", { className: "warning" });
  view.append(warning);

  root.append(view);
  input.focus();

  const cancelTimer = () => {
    if (T.timer) { clearTimeout(T.timer); T.timer = null; }
  };

  const advance = () => {
    cancelTimer();
    T.idx += 1;
    if (T.idx >= T.problems.length) showResults();
    else { T.timeLeft = TEST_SECONDS_PER_Q; renderTest(); }
  };

  const recordAndAdvance = (user, ok) => {
    const reason = ok ? "" : cur.explain(user);
    T.responses.push({ q: cur.q, ans: cur.ans, user, ok, reason, problem: cur });
    advance();
  };

  const doSubmit = () => {
    const user = input.value.trim();
    if (!user) { warning.textContent = "Please enter an answer."; return; }
    const ok = t.check(user, cur.ans);
    if (ok === null) {
      warning.textContent = "Couldn't read that. Enter a number (or a/b for fractions).";
      return;
    }
    recordAndAdvance(user, !!ok);
  };
  submitBtn.addEventListener("click", doSubmit);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); doSubmit(); }
  });

  if (state.timed) {
    T.timeLeft = TEST_SECONDS_PER_Q;
    const tick = () => {
      timerLbl.textContent = `${T.timeLeft}s`;
      if (T.timeLeft <= 0) {
        const user = input.value.trim() || "(no answer)";
        const ok = (() => {
          try { return t.check(user, cur.ans) === true; } catch { return false; }
        })();
        recordAndAdvance(user, ok);
        return;
      }
      T.timeLeft -= 1;
      T.timer = setTimeout(tick, 1000);
    };
    tick();
  } else {
    timerLbl.textContent = "";
  }
}

function showResults() {
  clear();
  const T = state.test;
  const responses = T.responses;
  const total = responses.length;
  const score = responses.filter((r) => r.ok).length;
  const pct = total ? Math.round(100 * score / total) : 0;

  if (total > 0 && state.topic) {
    progress.recordAttempt(state.topic.name, score, total, state.difficulty);
  }

  const view = el("section", { className: "screen results" });
  view.append(el("h1", { text: "Test Results" }));
  const cls = pct >= 80 ? "score ok" : pct >= 60 ? "score warn" : "score bad";
  view.append(el("p", { className: cls, text: `Score:  ${score} / ${total}   (${pct}%)` }));
  const msg = pct >= 80 ? "Excellent — you've got it."
            : pct >= 60 ? "Solid. A bit more practice will lock it in."
            : "Worth reviewing the lesson and trying again.";
  view.append(el("p", { className: "msg", text: msg }));

  const missed = responses.filter((r) => !r.ok).map((r) => r.problem);

  const btnRow = el("div", { className: "btn-row" });
  btnRow.append(
    el("button", { text: "Review lesson again", on: { click: showLesson } }),
    el("button", { text: "More practice", on: { click: showPractice } }),
  );
  if (missed.length) {
    btnRow.append(el("button", {
      className: "primary",
      text: `Retry ${missed.length} missed`,
      on: { click: () => showTest(missed) },
    }));
  }
  btnRow.append(el("button", { text: "Pick new topic", on: { click: showHome } }));
  view.append(btnRow);

  const review = el("div", { className: "review" });
  responses.forEach((r, i) => {
    const item = el("div", { className: r.ok ? "rev-item ok" : "rev-item bad" });
    item.append(el("div", { className: "rev-head", text: `${r.ok ? "✓" : "✗"}  ${i + 1}.  ${r.q}` }));
    item.append(el("div", { className: "rev-detail",
      text: `your answer: ${r.user}        correct: ${r.ans}` }));
    if (!r.ok && r.reason) {
      item.append(el("div", { className: "rev-why", text: `Why: ${r.reason}` }));
    }
    review.append(item);
  });
  view.append(review);

  root.append(view);
}

// ---------------- bootstrap ----------------

showHome();
