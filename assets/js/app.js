(() => {
  const STORAGE_KEY = "gym-workout-sheet-v2";
  const LEGACY_KEY = "gym-workout-sheet-v1";
  const $ = (sel, root = document) => root.querySelector(sel);
  const DAY_IDS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

  let storageOk = true;
  let ssOpener = null;
  let focusTrapHandler = null;
  let toastTimer = null;
  let toastUndoId = null;

  function weekKey(date = new Date()) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const offset = (d.getDay() + 6) % 7; // Monday = start
    d.setDate(d.getDate() - offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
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
        const index = order.length + 1;
        map.set(g, {
          id: g,
          index,
          letter: String.fromCharCode(64 + index),
          members: []
        });
        order.push(g);
      }
      map.get(g).members.push(ex);
    });
    return map;
  }

  function isSharedRest(rest) {
    return /after\s+(pair|both|round)/i.test(rest || "");
  }

  function formatRest(rest, { stripAfter = false } = {}) {
    if (!rest) return "";
    let clean = String(rest).replace(/^Rest\s+/i, "");
    if (stripAfter) clean = clean.replace(/\s*after\s+(pair|both|round).*$/i, "").trim();
    return clean
      .replace(/(\d+)\s*-\s*(\d+)\s*s\b/gi, "$1–$2 sec")
      .replace(/(\d+)\s*s\b/gi, "$1 sec");
  }

  function repsLine(ex, inSuperset) {
    if (inSuperset) {
      if (!ex.reps) return ex.sets ? `${ex.sets} sets` : "";
      return /amrap/i.test(ex.reps) ? ex.reps : `${ex.reps} reps`;
    }
    if (ex.sets && ex.reps) {
      return /amrap/i.test(ex.reps)
        ? `${ex.sets} sets × ${ex.reps}`
        : `${ex.sets} sets × ${ex.reps} reps`;
    }
    if (ex.sets) return `${ex.sets} sets`;
    if (ex.reps) return /amrap/i.test(ex.reps) ? ex.reps : `${ex.reps} reps`;
    return "";
  }

  function getFocusable(root) {
    return [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true"
    );
  }

  function hideToast() {
    const toast = $("#toast");
    if (toast) toast.hidden = true;
    toastUndoId = null;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  function showCompletedToast(exercise) {
    const toast = $("#toast");
    const msg = $("#toastMsg");
    if (!toast || !msg) return;
    toastUndoId = exercise.id;
    msg.textContent = "Exercise completed";
    toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 4200);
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

  function openSsSheet(exercise, opener, options = {}) {
    ssOpener = opener || document.activeElement;
    const day = dayById(state.activeDay);
    const current = effectiveGroup(exercise);
    const groups = collectGroups(day);
    const block = findBlockForExercise(day, exercise.id);
    const blockExercises = block ? block.exercises : allDayExercises(day);
    const others = blockExercises.filter((ex) => ex.id !== exercise.id);

    $("#ssSheetTitle").textContent = options.title || "Superset";
    $("#ssSheetSub").textContent = options.subtitle || exercise.name;
    const actions = $("#ssSheetActions");
    actions.replaceChildren();

    if (current) {
      const off = document.createElement("button");
      off.type = "button";
      off.className = "action-choice";
      off.textContent = options.ungroupLabel || "Leave this superset";
      off.addEventListener("click", () => {
        if (options.dissolveGroup) {
          groups.get(current)?.members.forEach((member) => {
            state.ssOverrides[member.id] = false;
          });
        } else {
          state.ssOverrides[exercise.id] = false;
        }
        writeState(state);
        closeSsSheet();
        render();
      });
      actions.append(off);
    }

    groups.forEach((meta, id) => {
      if (id === current) return;
      const sameBlock = meta.members.every((m) => blockExercises.some((ex) => ex.id === m.id));
      if (!sameBlock) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "action-choice";
      btn.textContent = `Join Superset ${meta.letter}`;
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
      restore.textContent = `Restore plan · Superset`;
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

  function resetWeek() {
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

  function syncRow(article, ex, checkBtn) {
    const done = isExerciseDone(ex);
    article.classList.toggle("is-done", done);
    checkBtn.classList.toggle("is-done", done);
    checkBtn.setAttribute("aria-pressed", done ? "true" : "false");
    checkBtn.setAttribute("aria-label", done ? `Mark ${ex.name} not done` : `Mark ${ex.name} done`);
    const mark = checkBtn.querySelector(".todo-check-mark");
    if (mark) mark.textContent = done ? "✓" : "";
  }

  function updateBlockChrome(block) {
    const section = document.querySelector(`[data-block-id="${block.id}"]`);
    if (!section) return;
    const { done, total, complete } = blockProgress(block);
    const meta = section.querySelector(".muscle-meta");
    if (meta) meta.textContent = `${done}/${total}`;
    const heading = section.querySelector(".muscle-heading");
    heading?.classList.toggle("is-complete", complete);
    section.classList.toggle("is-complete", complete);
    if (heading) {
      const collapsed = isBlockCollapsed(block.id);
      heading.setAttribute(
        "aria-label",
        `${collapsed ? "Expand" : "Collapse"} ${block.muscle}, ${done} of ${total} done`
      );
    }
  }

  function renderExercise(ex, groups, slotLabel, options = {}) {
    const inSuperset = Boolean(options.inSuperset);
    const done = isExerciseDone(ex);
    const article = document.createElement("article");
    article.className = `exercise${done ? " is-done" : ""}`;
    article.dataset.exerciseId = ex.id;

    const main = document.createElement("div");
    main.className = "exercise-main";

    const copy = document.createElement("div");
    copy.className = "exercise-copy";

    const titleRow = document.createElement("div");
    titleRow.className = "exercise-title-row";
    if (slotLabel) {
      const slot = document.createElement("span");
      slot.className = "exercise-slot";
      slot.textContent = slotLabel;
      titleRow.append(slot);
    }

    const nameBtn = document.createElement("button");
    nameBtn.type = "button";
    nameBtn.className = "exercise-name";
    nameBtn.textContent = ex.name;
    if (ex.detail) {
      nameBtn.setAttribute("aria-expanded", "false");
      nameBtn.setAttribute("aria-controls", `${ex.id}-detail`);
      nameBtn.title = "Show technique note";
    } else {
      nameBtn.tabIndex = -1;
      nameBtn.setAttribute("aria-disabled", "true");
      nameBtn.style.pointerEvents = "none";
    }
    titleRow.append(nameBtn);
    copy.append(titleRow);

    const prescription = document.createElement("p");
    prescription.className = "exercise-prescription";
    prescription.textContent = repsLine(ex, inSuperset);
    if (prescription.textContent) copy.append(prescription);

    const showOwnRest = ex.rest && (!inSuperset || !isSharedRest(ex.rest));
    if (showOwnRest) {
      const rest = document.createElement("p");
      rest.className = "exercise-rest";
      rest.textContent = `Rest ${formatRest(ex.rest)}`;
      copy.append(rest);
    }

    if (ex.detail) {
      const detail = document.createElement("p");
      detail.className = "exercise-detail";
      detail.id = `${ex.id}-detail`;
      detail.hidden = true;
      detail.textContent = ex.detail;
      nameBtn.addEventListener("click", () => {
        const open = detail.hidden;
        detail.hidden = !open;
        nameBtn.setAttribute("aria-expanded", open ? "true" : "false");
      });
      copy.append(detail);
    }

    if (!inSuperset) {
      const menu = document.createElement("button");
      menu.type = "button";
      menu.className = "row-menu";
      menu.setAttribute("aria-label", `Superset options for ${ex.name}`);
      menu.textContent = "···";
      menu.addEventListener("click", () => openSsSheet(ex, menu));
      titleRow.append(menu);
    }

    const checkBtn = document.createElement("button");
    checkBtn.type = "button";
    checkBtn.className = `todo-check${done ? " is-done" : ""}`;
    checkBtn.setAttribute("aria-pressed", done ? "true" : "false");
    checkBtn.setAttribute("aria-label", done ? `Mark ${ex.name} not done` : `Mark ${ex.name} done`);
    checkBtn.innerHTML = `<span class="todo-check-mark" aria-hidden="true">${done ? "✓" : ""}</span>`;
    checkBtn.addEventListener("click", () => {
      const next = !isExerciseDone(ex);
      setExerciseDone(ex, next);
      const day = dayById(state.activeDay);
      const block = findBlockForExercise(day, ex.id);
      if (block) {
        const { complete } = blockProgress(block);
        if (complete !== isBlockCollapsed(block.id)) {
          setBlockCollapsed(block.id, complete);
          if (next) showCompletedToast(ex);
          else if (toastUndoId === ex.id) hideToast();
          render();
          return;
        }
        updateBlockChrome(block);
      }
      syncRow(article, ex, checkBtn);
      updateProgress(day);
      if (next) showCompletedToast(ex);
      else if (toastUndoId === ex.id) hideToast();
    });

    main.append(copy, checkBtn);
    article.append(main);
    return article;
  }

  function renderSupersetGroup(members, groups, groupId) {
    const meta = groups.get(groupId);
    const wrap = document.createElement("div");
    wrap.className = "superset-group";

    const rounds = members[0]?.sets || 3;
    const sharedRest =
      members.map((ex) => ex.rest).find((r) => isSharedRest(r)) ||
      members.map((ex) => ex.rest).find((r) => /after/i.test(r || "")) ||
      "";

    const head = document.createElement("div");
    head.className = "superset-group-head";

    const title = document.createElement("p");
    title.className = "superset-group-title";
    title.textContent = `Superset ${meta.letter}`;

    const roundsEl = document.createElement("p");
    roundsEl.className = "superset-group-rounds";
    roundsEl.textContent = `${rounds} rounds`;

    const menu = document.createElement("button");
    menu.type = "button";
    menu.className = "ss-menu";
    menu.setAttribute("aria-label", `Edit Superset ${meta.letter}`);
    menu.textContent = "···";
    menu.addEventListener("click", () => {
      openSsSheet(members[0], menu, {
        title: `Superset ${meta.letter}`,
        subtitle: members.map((m) => m.name).join(" · "),
        ungroupLabel: "Dissolve this superset",
        dissolveGroup: true
      });
    });

    head.append(title, roundsEl, menu);
    wrap.append(head);

    members.forEach((ex, i) => {
      wrap.append(renderExercise(ex, groups, `${meta.letter}${i + 1}`, { inSuperset: true }));
    });

    if (sharedRest) {
      const rest = document.createElement("p");
      rest.className = "superset-group-rest";
      rest.textContent = `Rest ${formatRest(sharedRest, { stripAfter: true })} after both`;
      wrap.append(rest);
    }

    return wrap;
  }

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

  function renderBlockBody(block, groups) {
    const body = document.createElement("div");
    body.className = "muscle-body";
    body.id = `${block.id}-body`;

    const rendered = new Set();
    block.exercises.forEach((ex) => {
      if (rendered.has(ex.id)) return;
      const g = effectiveGroup(ex);
      if (g) {
        const members = block.exercises.filter((item) => effectiveGroup(item) === g);
        members.forEach((m) => rendered.add(m.id));
        body.append(renderSupersetGroup(members, groups, g));
      } else {
        rendered.add(ex.id);
        body.append(renderExercise(ex, groups, null));
      }
    });

    return body;
  }

  function renderSheet(day) {
    const sheet = $("#sheet");
    sheet.replaceChildren();

    const header = document.createElement("header");
    header.className = "sheet-header";
    const isRest = !day.blocks.length;

    const title = document.createElement("h2");
    title.textContent = day.focus;

    header.append(title);

    if (!isRest) {
      const progressWrap = document.createElement("div");
      progressWrap.className = "sheet-progress";
      progressWrap.innerHTML = `
        <p class="sheet-progress-label" id="progressLabel" aria-live="polite">0 of 0 exercises complete</p>
        <div
          class="progress-bar"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow="0"
          aria-label="Exercises completed"
        >
          <div class="progress-fill" id="progressFill"></div>
        </div>
      `;
      header.append(progressWrap);
    } else if (day.note) {
      const note = document.createElement("p");
      note.className = "sheet-note";
      note.textContent = day.note;
      header.append(note);
    }

    sheet.append(header);

    if (isRest) {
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
      <p>Nice work. Reset this day anytime from the footer.</p>
    `;
    sheet.append(complete);

    day.blocks.forEach((block) => {
      const { complete: blockDone } = blockProgress(block);
      const collapsed = isBlockCollapsed(block.id);
      const section = document.createElement("section");
      section.className = `muscle-block${collapsed ? " is-collapsed" : ""}${blockDone ? " is-complete" : ""}`;
      section.dataset.blockId = block.id;
      section.setAttribute("aria-labelledby", `${block.id}-title`);
      section.append(renderMuscleHeading(block, collapsed));

      const body = renderBlockBody(block, groups);
      if (collapsed) body.hidden = true;
      section.append(body);
      sheet.append(section);
    });

    updateProgress(day);
  }

  function updateProgress(day) {
    const { doneEx, totalEx, pct, complete } = dayProgress(day);
    const label = $("#progressLabel");
    if (label) {
      if (!totalEx) label.textContent = "Rest day";
      else if (complete) label.textContent = "Workout complete";
      else label.textContent = `${doneEx} of ${totalEx} exercises complete`;
    }
    const fill = $("#progressFill");
    if (fill) fill.style.width = `${pct}%`;
    const bar = $(".progress-bar");
    bar?.setAttribute("aria-valuenow", String(pct));
    bar?.setAttribute(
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
      btn.setAttribute(
        "aria-label",
        next === "light" ? "Switch to dark mode" : "Switch to light mode"
      );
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
  $("#resetWeek")?.addEventListener("click", () => {
    if (confirm("Reset this week? This clears all done marks for the current week. Superset preferences stay.")) {
      resetWeek();
    }
  });
  $("#themeToggle")?.addEventListener("click", toggleTheme);
  $("#toastUndo")?.addEventListener("click", () => {
    if (!toastUndoId) return;
    const day = dayById(state.activeDay);
    const exercise = allDayExercises(day).find((ex) => ex.id === toastUndoId);
    if (exercise) {
      setExerciseDone(exercise, false);
      hideToast();
      render();
    }
  });

  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(currentTheme());
    render();
  });
})();
