(() => {
  const STORAGE_KEY = "gym-workout-sheet-v1";
  const $ = (sel, root = document) => root.querySelector(sel);

  function readState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      return {};
    }
  }

  function writeState(next) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function defaultDayId() {
    const map = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const today = map[new Date().getDay()];
    return WEEK.some((d) => d.id === today) ? today : "thursday";
  }

  let state = readState();
  if (!state.activeDay) state.activeDay = defaultDayId();
  if (!state.done) state.done = {};
  if (!state.ssOverrides) state.ssOverrides = {};

  // Migrate old per-set checks → whole-exercise done flags once.
  if (state.checks && typeof state.checks === "object") {
    Object.entries(state.checks).forEach(([id, sets]) => {
      if (state.done[id] != null) return;
      const values = sets && typeof sets === "object" ? Object.values(sets) : [];
      if (values.length && values.every(Boolean)) state.done[id] = true;
    });
    delete state.checks;
    writeState(state);
  }

  function dayById(id) {
    return WEEK.find((d) => d.id === id) || WEEK[0];
  }

  function effectiveGroup(exercise) {
    const override = state.ssOverrides[exercise.id];
    if (override === false) return null;
    if (typeof override === "string") return override;
    return exercise.supersetGroup || null;
  }

  function isExerciseDone(exercise) {
    return Boolean(state.done[exercise.id]);
  }

  function setExerciseDone(exercise, done) {
    if (done) state.done[exercise.id] = true;
    else delete state.done[exercise.id];
    writeState(state);
  }

  function dayProgress(day) {
    let totalEx = 0;
    let doneEx = 0;
    day.blocks.forEach((block) => {
      block.exercises.forEach((ex) => {
        totalEx += 1;
        if (isExerciseDone(ex)) doneEx += 1;
      });
    });
    return {
      totalEx,
      doneEx,
      pct: totalEx ? Math.round((doneEx / totalEx) * 100) : 0
    };
  }

  function collectGroups(day) {
    const order = [];
    const map = new Map();
    day.blocks.forEach((block) => {
      block.exercises.forEach((ex) => {
        const g = effectiveGroup(ex);
        if (!g) return;
        if (!map.has(g)) {
          map.set(g, { id: g, index: order.length + 1 });
          order.push(g);
        }
      });
    });
    return map;
  }

  function closeSsSheet() {
    $("#ssSheet").hidden = true;
    $("#ssBackdrop").hidden = true;
  }

  function openSsSheet(exercise) {
    const day = dayById(state.activeDay);
    const current = effectiveGroup(exercise);
    const groups = collectGroups(day);

    $("#ssSheetSub").textContent = exercise.name;
    const actions = $("#ssSheetActions");
    actions.replaceChildren();

    if (current) {
      const off = document.createElement("button");
      off.type = "button";
      off.className = "action-choice";
      off.textContent = "Turn superset off";
      off.addEventListener("click", () => {
        state.ssOverrides[exercise.id] = false;
        writeState(state);
        closeSsSheet();
        render();
      });
      actions.append(off);
    }

    groups.forEach((meta, id) => {
      if (id === current) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "action-choice";
      btn.textContent = `Join SS ${meta.index} · ${SUPERSET_LABELS[id] || id}`;
      btn.addEventListener("click", () => {
        if (id === exercise.supersetGroup) delete state.ssOverrides[exercise.id];
        else state.ssOverrides[exercise.id] = id;
        writeState(state);
        closeSsSheet();
        render();
      });
      actions.append(btn);
    });

    const create = document.createElement("button");
    create.type = "button";
    create.className = "action-choice";
    create.textContent = current ? "Move to new superset" : "Start new superset";
    create.addEventListener("click", () => {
      const id = `ss-custom-${exercise.id}`;
      state.ssOverrides[exercise.id] = id;
      SUPERSET_LABELS[id] = `${exercise.name} pair`;
      writeState(state);
      closeSsSheet();
      render();
    });
    actions.append(create);

    if (!current && exercise.supersetGroup) {
      const restore = document.createElement("button");
      restore.type = "button";
      restore.className = "action-choice";
      restore.textContent = `Restore plan SS · ${SUPERSET_LABELS[exercise.supersetGroup] || exercise.supersetGroup}`;
      restore.addEventListener("click", () => {
        delete state.ssOverrides[exercise.id];
        writeState(state);
        closeSsSheet();
        render();
      });
      actions.append(restore);
    }

    $("#ssSheet").hidden = false;
    $("#ssBackdrop").hidden = false;
  }

  function clearDayChecks(dayId) {
    const day = dayById(dayId);
    day.blocks.forEach((block) => {
      block.exercises.forEach((ex) => {
        delete state.done[ex.id];
      });
    });
    writeState(state);
    render();
  }

  function renderNav(day) {
    const nav = $("#dayNav");
    nav.replaceChildren();
    WEEK.forEach((d) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `day-tab${d.id === day.id ? " is-active" : ""}`;
      btn.setAttribute("aria-pressed", d.id === day.id ? "true" : "false");
      btn.textContent = d.short;
      btn.addEventListener("click", () => {
        state.activeDay = d.id;
        writeState(state);
        render();
        requestAnimationFrame(() => {
          btn.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
        });
      });
      nav.append(btn);
      if (d.id === day.id) {
        requestAnimationFrame(() => {
          btn.scrollIntoView({ inline: "center", block: "nearest", behavior: "auto" });
        });
      }
    });
  }

  function syncRow(article, ex, checkBtn) {
    const done = isExerciseDone(ex);
    article.classList.toggle("is-done", done);
    checkBtn.classList.toggle("is-done", done);
    checkBtn.setAttribute("aria-pressed", done ? "true" : "false");
    checkBtn.setAttribute("aria-label", done ? `Mark ${ex.name} not done` : `Mark ${ex.name} done`);
    checkBtn.textContent = done ? "✓" : "";
  }

  function renderExercise(ex, groups) {
    const group = effectiveGroup(ex);
    const groupMeta = group ? groups.get(group) : null;
    const done = isExerciseDone(ex);
    const article = document.createElement("article");
    article.className = `exercise${done ? " is-done" : ""}`;

    const top = document.createElement("div");
    top.className = "exercise-top";

    const checkBtn = document.createElement("button");
    checkBtn.type = "button";
    checkBtn.className = `todo-check${done ? " is-done" : ""}`;
    checkBtn.setAttribute("aria-pressed", done ? "true" : "false");
    checkBtn.setAttribute("aria-label", done ? `Mark ${ex.name} not done` : `Mark ${ex.name} done`);
    checkBtn.textContent = done ? "✓" : "";

    const head = document.createElement("button");
    head.type = "button";
    head.className = "exercise-head";
    head.setAttribute("aria-label", done ? `Mark ${ex.name} not done` : `Mark ${ex.name} done`);
    const title = document.createElement("h3");
    title.textContent = ex.name;
    const meta = document.createElement("p");
    meta.className = "exercise-meta";
    const bits = [];
    if (ex.detail) bits.push(ex.detail);
    if (groupMeta) bits.push(`SS ${groupMeta.index}`);
    meta.textContent = bits.join(" · ");
    head.append(title);
    if (bits.length) head.append(meta);

    const ssBtn = document.createElement("button");
    ssBtn.type = "button";
    ssBtn.className = `ss-link${group ? " is-on" : ""}`;
    ssBtn.textContent = groupMeta ? `SS${groupMeta.index}` : "SS";
    ssBtn.setAttribute("aria-label", `Superset options for ${ex.name}`);
    ssBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      openSsSheet(ex);
    });

    const toggleDone = () => {
      setExerciseDone(ex, !isExerciseDone(ex));
      syncRow(article, ex, checkBtn);
      updateProgress(dayById(state.activeDay));
    };
    checkBtn.addEventListener("click", toggleDone);
    head.addEventListener("click", toggleDone);

    top.append(checkBtn, head, ssBtn);
    article.append(top);
    return article;
  }

  function renderSheet(day) {
    const sheet = $("#sheet");
    sheet.replaceChildren();

    const header = document.createElement("header");
    header.className = "sheet-header";
    header.innerHTML = `
      <h2>${day.focus}</h2>
      <p class="sheet-note">${day.note || ""}</p>
    `;
    sheet.append(header);
    updateProgress(day);

    if (!day.blocks.length) {
      const empty = document.createElement("div");
      empty.className = "empty-day";
      empty.innerHTML = `<p>Rest day</p><p>Pick another day above when you’re ready.</p>`;
      sheet.append(empty);
      return;
    }

    const groups = collectGroups(day);
    day.blocks.forEach((block) => {
      const section = document.createElement("section");
      section.className = "muscle-block";
      section.setAttribute("aria-labelledby", `${block.id}-title`);

      const h = document.createElement("h3");
      h.id = `${block.id}-title`;
      h.className = "muscle-title";
      h.textContent = block.muscle;
      section.append(h);

      block.exercises.forEach((ex) => {
        section.append(renderExercise(ex, groups));
      });
      sheet.append(section);
    });
  }

  function updateProgress(day) {
    const { doneEx, totalEx, pct } = dayProgress(day);
    $("#progressLabel").textContent = totalEx ? `${doneEx}/${totalEx}` : "Rest";
    $("#progressFill").style.width = `${pct}%`;
    $(".progress-bar")?.setAttribute("aria-valuenow", String(pct));
  }

  function render() {
    const day = dayById(state.activeDay);
    document.body.dataset.day = day.id;
    renderNav(day);
    renderSheet(day);
  }

  $("#ssSheetCancel")?.addEventListener("click", closeSsSheet);
  $("#ssBackdrop")?.addEventListener("click", closeSsSheet);
  $("#resetDay")?.addEventListener("click", () => {
    const day = dayById(state.activeDay);
    if (!day.blocks.length) return;
    if (confirm(`Reset ${day.label}?`)) clearDayChecks(day.id);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSsSheet();
  });

  document.addEventListener("DOMContentLoaded", render);
})();
