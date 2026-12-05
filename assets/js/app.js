(() => {
  const STORAGE_KEY = "gym-workout-sheet-v2";
  const LEGACY_KEY = "gym-workout-sheet-v1";
  const $ = (sel, root = document) => root.querySelector(sel);
  const DAY_IDS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

  let storageOk = true;
  let ssOpener = null;
  let focusTrapHandler = null;

  function weekKey(date = new Date()) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const offset = (d.getDay() + 6) % 7; // Monday = start
    d.setDate(d.getDate() - offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatWeekLabel(key) {
    const [y, m, d] = key.split("-").map(Number);
    const start = new Date(y, m - 1, d);
    const end = new Date(y, m - 1, d + 6);
    const opts = { month: "short", day: "numeric" };
    return `${start.toLocaleDateString(undefined, opts)} – ${end.toLocaleDateString(undefined, opts)}`;
  }

  function formatDayDate(dayId) {
    const today = new Date();
    const todayId = DAY_IDS[today.getDay()];
    const todayIdx = DAY_IDS.indexOf(todayId);
    const targetIdx = DAY_IDS.indexOf(dayId);
    const delta = targetIdx - todayIdx;
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + delta);
    return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }

  function readRaw(key) {
    try {
      return JSON.parse(localStorage.getItem(key)) || null;
    } catch {
      return null;
    }
  }

  function writeState(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      storageOk = true;
    } catch {
      storageOk = false;
    }
    updateSaveHint();
  }

  function migrateState() {
    const current = readRaw(STORAGE_KEY);
    if (current) return current;

    const legacy = readRaw(LEGACY_KEY) || {};
    const wk = weekKey();
    const done = {};

    if (legacy.done && typeof legacy.done === "object") {
      Object.assign(done, legacy.done);
    }
    if (legacy.checks && typeof legacy.checks === "object") {
      Object.entries(legacy.checks).forEach(([id, sets]) => {
        if (done[id] != null) return;
        const values = sets && typeof sets === "object" ? Object.values(sets) : [];
        if (values.length && values.every(Boolean)) done[id] = true;
      });
    }

    return {
      activeDay: legacy.activeDay || null,
      ssOverrides: legacy.ssOverrides || {},
      ssLabels: legacy.ssLabels || {},
      weeks: { [wk]: { done } }
    };
  }

  let state = migrateState();
  if (!state.activeDay) state.activeDay = defaultDayId();
  if (!state.ssOverrides) state.ssOverrides = {};
  if (!state.ssLabels) state.ssLabels = {};
  if (!state.weeks) state.weeks = {};
  ensureWeek();
  writeState(state);

  function defaultDayId() {
    const today = DAY_IDS[new Date().getDay()];
    return WEEK.some((d) => d.id === today) ? today : "monday";
  }

  function todayId() {
    return DAY_IDS[new Date().getDay()];
  }

  function ensureWeek() {
    const wk = weekKey();
    if (!state.weeks[wk]) state.weeks[wk] = { done: {}, collapsed: {} };
    if (!state.weeks[wk].done) state.weeks[wk].done = {};
    if (!state.weeks[wk].collapsed) state.weeks[wk].collapsed = {};
    return wk;
  }

  function currentDone() {
    const wk = ensureWeek();
    return state.weeks[wk].done;
  }

  function currentCollapsed() {
    const wk = ensureWeek();
    return state.weeks[wk].collapsed;
  }

  function isBlockCollapsed(blockId) {
    return Boolean(currentCollapsed()[blockId]);
  }

  function setBlockCollapsed(blockId, collapsed) {
    const map = currentCollapsed();
    if (collapsed) map[blockId] = true;
    else delete map[blockId];
    writeState(state);
  }

  function blockProgress(block) {
    const total = block.exercises.length;
    const done = block.exercises.filter(isExerciseDone).length;
    return { total, done, complete: total > 0 && done === total };
  }

  function findBlockForExercise(day, exerciseId) {
    return day.blocks.find((block) => block.exercises.some((ex) => ex.id === exerciseId)) || null;
  }

  function dayById(id) {
    return WEEK.find((d) => d.id === id) || WEEK[0];
  }

  function ssLabel(id) {
    return state.ssLabels[id] || SUPERSET_LABELS[id] || id;
  }

  function effectiveGroup(exercise) {
    const override = state.ssOverrides[exercise.id];
    if (override === false) return null;
    if (typeof override === "string") return override;
    return exercise.supersetGroup || null;
  }

  function isExerciseDone(exercise) {
    return Boolean(currentDone()[exercise.id]);
  }

  function setExerciseDone(exercise, done) {
    const map = currentDone();
    if (done) map[exercise.id] = true;
    else delete map[exercise.id];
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
      pct: totalEx ? Math.round((doneEx / totalEx) * 100) : 0,
      complete: totalEx > 0 && doneEx === totalEx
    };
  }

  function allDayExercises(day) {
    return day.blocks.flatMap((block) => block.exercises);
  }

  function collectGroups(day) {
    const order = [];
    const map = new Map();
    allDayExercises(day).forEach((ex) => {
      const g = effectiveGroup(ex);
      if (!g) return;
      if (!map.has(g)) {
        map.set(g, { id: g, index: order.length + 1, members: [] });
        order.push(g);
      }
      map.get(g).members.push(ex);
    });
    return map;
  }

  function getFocusable(root) {
    return [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true"
    );
  }

  function closeSsSheet() {
    const sheet = $("#ssSheet");
    const backdrop = $("#ssBackdrop");
    sheet.hidden = true;
    backdrop.hidden = true;
    if (focusTrapHandler) {
      document.removeEventListener("keydown", focusTrapHandler);
      focusTrapHandler = null;
    }
    if (ssOpener && typeof ssOpener.focus === "function") {
      ssOpener.focus();
    }
    ssOpener = null;
  }

  function openSsSheet(exercise, opener) {
    ssOpener = opener || document.activeElement;
    const day = dayById(state.activeDay);
    const current = effectiveGroup(exercise);
    const groups = collectGroups(day);
    const others = allDayExercises(day).filter((ex) => ex.id !== exercise.id);

    $("#ssSheetSub").textContent = exercise.name;
    const actions = $("#ssSheetActions");
    actions.replaceChildren();

    if (current) {
      const off = document.createElement("button");
      off.type = "button";
      off.className = "action-choice";
      off.textContent = "Leave this superset";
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
      btn.textContent = `Join Superset ${meta.index} · ${ssLabel(id)}`;
      btn.addEventListener("click", () => {
        if (id === exercise.supersetGroup) delete state.ssOverrides[exercise.id];
        else state.ssOverrides[exercise.id] = id;
        writeState(state);
        closeSsSheet();
        render();
      });
      actions.append(btn);
    });

    const partners = others.filter((ex) => {
      const g = effectiveGroup(ex);
      return !g || g === current;
    });

    if (partners.length) {
      const heading = document.createElement("p");
      heading.className = "action-sheet-hint";
      heading.textContent = current ? "Or pair with" : "Pair with";
      actions.append(heading);

      partners.forEach((partner) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "action-choice";
        btn.textContent = partner.name;
        btn.addEventListener("click", () => {
          let groupId = effectiveGroup(partner);
          if (!groupId) {
            groupId = `ss-custom-${[exercise.id, partner.id].sort().join("-")}`;
            state.ssLabels[groupId] = `${exercise.name} + ${partner.name}`;
            if (groupId === partner.supersetGroup) delete state.ssOverrides[partner.id];
            else state.ssOverrides[partner.id] = groupId;
          }
          if (groupId === exercise.supersetGroup) delete state.ssOverrides[exercise.id];
          else state.ssOverrides[exercise.id] = groupId;
          writeState(state);
          closeSsSheet();
          render();
        });
        actions.append(btn);
      });
    }

    if (!current && exercise.supersetGroup) {
      const restore = document.createElement("button");
      restore.type = "button";
      restore.className = "action-choice";
      restore.textContent = `Restore plan · ${ssLabel(exercise.supersetGroup)}`;
      restore.addEventListener("click", () => {
        delete state.ssOverrides[exercise.id];
        writeState(state);
        closeSsSheet();
        render();
      });
      actions.append(restore);
    }

    const sheet = $("#ssSheet");
    const backdrop = $("#ssBackdrop");
    sheet.hidden = false;
    backdrop.hidden = false;

    const focusables = getFocusable(sheet);
    (focusables[0] || sheet).focus();

    focusTrapHandler = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSsSheet();
        return;
      }
      if (event.key !== "Tab") return;
      const items = getFocusable(sheet);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", focusTrapHandler);
  }

  function clearDayChecks(dayId) {
    const day = dayById(dayId);
    const map = currentDone();
    const collapsed = currentCollapsed();
    day.blocks.forEach((block) => {
      block.exercises.forEach((ex) => {
        delete map[ex.id];
      });
      delete collapsed[block.id];
    });
    writeState(state);
    render();
  }

  function startNewWeek() {
    const wk = weekKey();
    state.weeks[wk] = { done: {}, collapsed: {} };
    writeState(state);
    render();
  }

  function updateSaveHint() {
    const el = $("#saveHint");
    if (!el) return;
    el.textContent = storageOk ? "Saved in this browser" : "Saving unavailable in this browser";
  }

  function renderNav(day) {
    const nav = $("#dayNav");
    nav.replaceChildren();
    const today = todayId();
    WEEK.forEach((d) => {
      const btn = document.createElement("button");
      btn.type = "button";
      const classes = ["day-tab"];
      if (d.id === day.id) classes.push("is-active");
      if (d.id === today) classes.push("is-today");
      btn.className = classes.join(" ");
      btn.setAttribute("aria-pressed", d.id === day.id ? "true" : "false");
      if (d.id === today) btn.setAttribute("aria-current", "date");
      btn.innerHTML = `<span class="day-tab-label">${d.short}</span>${
        d.id === today ? `<span class="day-tab-today">Today</span>` : ""
      }`;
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

  function syncRow(article, ex, checkBtn, headBtn) {
    const done = isExerciseDone(ex);
    article.classList.toggle("is-done", done);
    checkBtn.classList.toggle("is-done", done);
    checkBtn.setAttribute("aria-pressed", done ? "true" : "false");
    const label = done ? `Mark ${ex.name} not done` : `Mark ${ex.name} done`;
    checkBtn.setAttribute("aria-label", label);
    const mark = checkBtn.querySelector(".todo-check-mark");
    if (mark) mark.textContent = done ? "✓" : "";
    if (headBtn) headBtn.setAttribute("aria-label", label);
  }

  function prescriptionLine(ex) {
    const parts = [];
    if (ex.sets && ex.reps) {
      parts.push(/amrap/i.test(ex.reps) ? `${ex.sets} sets × ${ex.reps}` : `${ex.sets} sets × ${ex.reps} reps`);
    } else if (ex.sets) {
      parts.push(`${ex.sets} sets`);
    } else if (ex.reps) {
      parts.push(ex.reps);
    }
    if (ex.rest) parts.push(`Rest ${ex.rest}`);
    return parts.join(" · ");
  }

  function renderExercise(ex, groups, slotLabel) {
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
    checkBtn.innerHTML = `<span class="todo-check-mark" aria-hidden="true">${done ? "✓" : ""}</span>`;

    const head = document.createElement("button");
    head.type = "button";
    head.className = "exercise-head";
    head.setAttribute("aria-label", done ? `Mark ${ex.name} not done` : `Mark ${ex.name} done`);

    const titleRow = document.createElement("div");
    titleRow.className = "exercise-title-row";
    if (slotLabel) {
      const slot = document.createElement("span");
      slot.className = "exercise-slot";
      slot.textContent = slotLabel;
      titleRow.append(slot);
    }
    const title = document.createElement("h3");
    title.textContent = ex.name;
    titleRow.append(title);

    const prescription = document.createElement("p");
    prescription.className = "exercise-prescription";
    prescription.textContent = prescriptionLine(ex);

    head.append(titleRow, prescription);
    if (ex.detail) {
      const detail = document.createElement("p");
      detail.className = "exercise-detail";
      detail.textContent = ex.detail;
      head.append(detail);
    }

    const ssBtn = document.createElement("button");
    ssBtn.type = "button";
    ssBtn.className = `ss-link${group ? " is-on" : ""}`;
    ssBtn.textContent = "Edit";
    ssBtn.setAttribute("aria-label", `Edit superset for ${ex.name}`);
    ssBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      openSsSheet(ex, ssBtn);
    });

    const toggleDone = () => {
      setExerciseDone(ex, !isExerciseDone(ex));
      const day = dayById(state.activeDay);
      const block = findBlockForExercise(day, ex.id);
      if (block) {
        const { complete } = blockProgress(block);
        const wasCollapsed = isBlockCollapsed(block.id);
        if (complete !== wasCollapsed) {
          setBlockCollapsed(block.id, complete);
          render();
          return;
        }
      }
      syncRow(article, ex, checkBtn, head);
      updateProgress(day);
    };
    checkBtn.addEventListener("click", toggleDone);
    head.addEventListener("click", toggleDone);

    top.append(checkBtn, head, ssBtn);
    article.append(top);
    return article;
  }

  function renderSupersetGroup(members, groups, groupId) {
    const meta = groups.get(groupId);
    const wrap = document.createElement("div");
    wrap.className = "superset-group";
    wrap.style.setProperty("--ss-index", String(meta.index));

    const rounds = members[0]?.sets || 3;
    const restRaw =
      members.map((ex) => ex.rest).find((r) => /after/i.test(r || "")) ||
      members[members.length - 1]?.rest ||
      "";
    const restClean = restRaw.replace(/^Rest\s+/i, "");

    const head = document.createElement("div");
    head.className = "superset-group-head";
    head.innerHTML = `
      <p class="superset-group-title">Superset ${meta.index} · ${rounds} rounds</p>
      <p class="superset-group-sub">${ssLabel(groupId)}${restClean ? ` · Rest ${restClean}` : ""}</p>
    `;
    wrap.append(head);

    members.forEach((ex, i) => {
      const slot = `A${i + 1}`;
      wrap.append(renderExercise(ex, groups, slot));
    });

    return wrap;
  }

  /* Icons from Iconify (Twemoji / Game Icons / Hugeicons / MDI), saved locally */
  const MUSCLE_ICONS = {
    chest: "assets/icons/chest.svg",
    triceps: "assets/icons/triceps.svg",
    lat: "assets/icons/lat.svg",
    biceps: "assets/icons/biceps.svg",
    shoulder: "assets/icons/shoulder.svg",
    legs: "assets/icons/legs.svg"
  };

  function muscleIconSrc(name) {
    const key = String(name || "").toLowerCase().trim();
    if (key.startsWith("chest")) return MUSCLE_ICONS.chest;
    if (key.startsWith("tri")) return MUSCLE_ICONS.triceps;
    if (key.startsWith("lat")) return MUSCLE_ICONS.lat;
    if (key.startsWith("bi")) return MUSCLE_ICONS.biceps;
    if (key.startsWith("shoulder")) return MUSCLE_ICONS.shoulder;
    if (key.startsWith("leg")) return MUSCLE_ICONS.legs;
    return MUSCLE_ICONS.chest;
  }

  function renderMuscleHeading(block, collapsed) {
    const { done, total, complete } = blockProgress(block);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `muscle-heading${complete ? " is-complete" : ""}`;
    btn.setAttribute("aria-expanded", collapsed ? "false" : "true");
    btn.setAttribute("aria-controls", `${block.id}-body`);
    btn.setAttribute(
      "aria-label",
      `${collapsed ? "Expand" : "Collapse"} ${block.muscle}, ${done} of ${total} done`
    );
    const src = `${muscleIconSrc(block.muscle)}?v=latO`;
    btn.innerHTML = `
      <img class="muscle-icon" src="${src}" alt="" width="26" height="26" decoding="async" />
      <h3 id="${block.id}-title" class="muscle-title">${block.muscle}</h3>
      <span class="muscle-meta">${done}/${total}</span>
      <span class="muscle-chevron" aria-hidden="true"></span>
    `;
    btn.addEventListener("click", () => {
      setBlockCollapsed(block.id, !isBlockCollapsed(block.id));
      render();
    });
    return btn;
  }

  function renderSheet(day) {
    const sheet = $("#sheet");
    sheet.replaceChildren();

    const header = document.createElement("header");
    header.className = "sheet-header";
    const isToday = day.id === todayId();
    header.innerHTML = `
      <p class="sheet-date">${formatDayDate(day.id)}${isToday ? " · Today" : ""}</p>
      <h2>${day.focus}</h2>
      <p class="sheet-note">${day.note || ""}</p>
      <p class="sheet-week">Week of ${formatWeekLabel(ensureWeek())}</p>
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
    const complete = document.createElement("div");
    complete.className = "complete-banner";
    complete.id = "completeBanner";
    complete.hidden = true;
    complete.innerHTML = `
      <p><strong>Workout complete</strong></p>
      <p>Nice work. Reset this day anytime, or start a new week when Monday comes.</p>
    `;
    sheet.append(complete);

    day.blocks.forEach((block) => {
      const { complete: blockDone } = blockProgress(block);
      const collapsed = isBlockCollapsed(block.id);
      const section = document.createElement("section");
      section.className = `muscle-block${collapsed ? " is-collapsed" : ""}${blockDone ? " is-complete" : ""}`;
      section.setAttribute("aria-labelledby", `${block.id}-title`);
      section.append(renderMuscleHeading(block, collapsed));

      const body = document.createElement("div");
      body.className = "muscle-body";
      body.id = `${block.id}-body`;
      if (collapsed) body.hidden = true;

      let i = 0;
      while (i < block.exercises.length) {
        const ex = block.exercises[i];
        const g = effectiveGroup(ex);
        if (g) {
          const members = [];
          while (i < block.exercises.length && effectiveGroup(block.exercises[i]) === g) {
            members.push(block.exercises[i]);
            i += 1;
          }
          body.append(renderSupersetGroup(members, groups, g));
        } else {
          body.append(renderExercise(ex, groups, null));
          i += 1;
        }
      }
      section.append(body);
      sheet.append(section);
    });

    updateProgress(day);
  }

  function updateProgress(day) {
    const { doneEx, totalEx, pct, complete } = dayProgress(day);
    const label = $("#progressLabel");
    if (!totalEx) {
      label.textContent = "Rest day";
    } else if (complete) {
      label.textContent = "Done";
    } else {
      label.textContent = `${doneEx}/${totalEx}`;
    }
    $("#progressFill").style.width = `${pct}%`;
    $(".progress-bar")?.setAttribute("aria-valuenow", String(pct));
    $(".progress-bar")?.setAttribute(
      "aria-label",
      totalEx ? `${doneEx} of ${totalEx} exercises completed` : "Rest day"
    );
    const banner = $("#completeBanner");
    if (banner) banner.hidden = !complete;
  }

  function render() {
    ensureWeek();
    const day = dayById(state.activeDay);
    document.body.dataset.day = day.id;
    renderNav(day);
    renderSheet(day);
    updateSaveHint();
  }

  const THEME_KEY = "gym-sheet-theme";

  function currentTheme() {
    return document.documentElement.dataset.theme === "light" ? "light" : "dark";
  }

  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      /* ignore */
    }
    const meta = $("#themeColor");
    if (meta) {
      meta.setAttribute("content", next === "light" ? "#f4f5f7" : "#0a0b0d");
    }
    const btn = $("#themeToggle");
    if (btn) {
      btn.setAttribute("aria-label", next === "light" ? "Switch to dark mode" : "Switch to light mode");
    }
  }

  function toggleTheme() {
    applyTheme(currentTheme() === "light" ? "dark" : "light");
  }

  $("#ssSheetCancel")?.addEventListener("click", closeSsSheet);
  $("#ssBackdrop")?.addEventListener("click", closeSsSheet);
  $("#resetDay")?.addEventListener("click", () => {
    const day = dayById(state.activeDay);
    if (!day.blocks.length) return;
    if (confirm(`Clear checks for ${day.label} this week?`)) clearDayChecks(day.id);
  });
  $("#newWeek")?.addEventListener("click", () => {
    if (confirm("Start a new week? This clears all done marks for the current week. Superset preferences stay.")) {
      startNewWeek();
    }
  });
  $("#themeToggle")?.addEventListener("click", toggleTheme);

  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(currentTheme());
    render();
  });
})();
