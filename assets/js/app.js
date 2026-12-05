(() => {
  const STORAGE_KEY = "gym-workout-sheet-v2";
  const LEGACY_KEY = "gym-workout-sheet-v1";
  const $ = (sel, root = document) => root.querySelector(sel);
  const DAY_IDS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const AUTO_COLLAPSE_KEY = "gym-sheet-auto-collapse";

  let storageOk = true;
  let ssOpener = null;
  let focusTrapHandler = null;
  let toastTimer = null;
  let toastUndo = null;

  function weekKey(date = new Date()) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const offset = (d.getDay() + 6) % 7; // Monday = start
    d.setDate(d.getDate() - offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function dayPhase(day) {
    return day.phase || "Workout";
  }

  function autoCollapseEnabled() {
    try {
      const saved = localStorage.getItem(AUTO_COLLAPSE_KEY);
      if (saved === null) return true;
      return saved === "1";
    } catch {
      return true;
    }
  }

  function setAutoCollapseEnabled(on) {
    try {
      localStorage.setItem(AUTO_COLLAPSE_KEY, on ? "1" : "0");
    } catch {
      /* ignore */
    }
    syncAutoCollapseButton();
  }

  function syncAutoCollapseButton() {
    const btn = $("#autoCollapseToggle");
    if (!btn) return;
    const on = autoCollapseEnabled();
    btn.textContent = on ? "Auto-collapse: On" : "Auto-collapse: Off";
    btn.setAttribute("aria-pressed", on ? "true" : "false");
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
  // Always open on the browser's current weekday; day tabs still switch for the session.
  state.activeDay = defaultDayId();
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

  function ssProgress(members) {
    const total = members.length;
    const done = members.filter(isExerciseDone).length;
    return { total, done, complete: total > 0 && done === total };
  }

  function groupMembersInBlock(block, groupId) {
    return block.exercises.filter((ex) => effectiveGroup(ex) === groupId);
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

  function repsLine(ex, options = {}) {
    const inSuperset = Boolean(options.inSuperset);
    const mixedSets = Boolean(options.mixedSets);
    if (inSuperset && !mixedSets) {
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

  function leaveSuperset(exercise) {
    state.ssOverrides[exercise.id] = false;
  }

  function cleanupOrphanSupersets(day) {
    let changed = false;
    const groups = collectGroups(day);
    groups.forEach((meta) => {
      if (meta.members.length >= 2) return;
      meta.members.forEach((member) => {
        leaveSuperset(member);
        changed = true;
      });
    });
    if (changed) writeState(state);
    return changed;
  }

  function applySupersetChange(mutate) {
    mutate();
    writeState(state);
    cleanupOrphanSupersets(dayById(state.activeDay));
    closeSsSheet();
    render();
  }

  function getFocusable(root) {
    return [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
      (el) => !el.hasAttribute("disabled") && el.getAttribute("aria-hidden") !== "true"
    );
  }

  function hideToast() {
    const toast = $("#toast");
    if (toast) toast.hidden = true;
    toastUndo = null;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  function showCompletedToast(exercise, day, block, groupId) {
    const toast = $("#toast");
    const msg = $("#toastMsg");
    if (!toast || !msg) return;
    toastUndo = {
      exerciseId: exercise.id,
      dayId: day.id,
      weekKey: ensureWeek(),
      blockId: block ? block.id : null,
      groupId: groupId || null
    };
    msg.textContent = "Exercise completed";
    toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 4200);
  }

  function undoFromToast() {
    if (!toastUndo) return;
    const { exerciseId, dayId, weekKey, blockId, groupId } = toastUndo;
    const week = state.weeks[weekKey];
    if (week?.done) delete week.done[exerciseId];
    if (week?.collapsed) {
      if (blockId) delete week.collapsed[blockId];
      if (groupId) delete week.collapsed[groupId];
    }
    if (state.activeDay !== dayId) state.activeDay = dayId;
    writeState(state);
    hideToast();
    render();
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
        applySupersetChange(() => {
          if (options.dissolveGroup) {
            groups.get(current)?.members.forEach((member) => leaveSuperset(member));
          } else {
            leaveSuperset(exercise);
          }
        });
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
        applySupersetChange(() => {
          if (id === exercise.supersetGroup) delete state.ssOverrides[exercise.id];
          else state.ssOverrides[exercise.id] = id;
        });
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
        const setHint =
          partner.sets && exercise.sets && partner.sets !== exercise.sets
            ? ` · ${partner.sets} sets`
            : "";
        btn.textContent = `${partner.name}${setHint}`;
        btn.addEventListener("click", () => {
          applySupersetChange(() => {
            let groupId = effectiveGroup(partner);
            if (!groupId) {
              groupId = `ss-custom-${[exercise.id, partner.id].sort().join("-")}`;
              state.ssLabels[groupId] = `${exercise.name} + ${partner.name}`;
              if (groupId === partner.supersetGroup) delete state.ssOverrides[partner.id];
              else state.ssOverrides[partner.id] = groupId;
            }
            if (groupId === exercise.supersetGroup) delete state.ssOverrides[exercise.id];
            else state.ssOverrides[exercise.id] = groupId;
          });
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
        applySupersetChange(() => {
          delete state.ssOverrides[exercise.id];
        });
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
      btn.setAttribute("aria-label", d.label);
      if (d.id === today) btn.setAttribute("aria-current", "date");
      const letter = d.letter || d.short.charAt(0);
      btn.innerHTML = `
        <span class="day-tab-label">${letter}</span>
        <span class="day-tab-dot" aria-hidden="true"></span>
      `;
      btn.addEventListener("click", () => {
        hideToast();
        state.activeDay = d.id;
        writeState(state);
        render();
      });
      nav.append(btn);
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
    const mixedSets = Boolean(options.mixedSets);
    const compact = Boolean(options.compact);
    const done = isExerciseDone(ex);
    const article = document.createElement("article");
    article.className = `exercise${done ? " is-done" : ""}${compact ? " is-compact" : ""}`;
    article.dataset.exerciseId = ex.id;

    const main = document.createElement("div");
    main.className = "exercise-main";

    const copy = document.createElement("div");
    copy.className = "exercise-copy";

    const titleRow = document.createElement("div");
    titleRow.className = "exercise-title-row";
    if (slotLabel && !compact) {
      const slot = document.createElement("span");
      slot.className = "exercise-slot";
      slot.textContent = slotLabel;
      titleRow.append(slot);
    }

    const nameBtn = document.createElement("button");
    nameBtn.type = "button";
    nameBtn.className = `exercise-name${ex.detail && !compact ? " has-detail" : ""}`;
    const nameLabel = document.createElement("span");
    nameLabel.className = "exercise-name-text";
    nameLabel.textContent = ex.name;
    nameBtn.append(nameLabel);
    if (ex.detail && !compact) {
      const tip = document.createElement("span");
      tip.className = "technique-chevron";
      tip.setAttribute("aria-hidden", "true");
      nameBtn.append(tip);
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

    if (!compact) {
      const prescription = document.createElement("p");
      prescription.className = "exercise-prescription";
      prescription.textContent = repsLine(ex, { inSuperset, mixedSets });
      if (prescription.textContent) copy.append(prescription);

      const showOwnRest = ex.rest && (!inSuperset || !isSharedRest(ex.rest));
      if (showOwnRest) {
        const rest = document.createElement("p");
        rest.className = "exercise-rest";
        rest.textContent = `Rest ${formatRest(ex.rest)}`;
        copy.append(rest);
      }

      if (ex.detail) {
        const detail = document.createElement("div");
        detail.className = "exercise-detail";
        detail.id = `${ex.id}-detail`;
        detail.hidden = true;
        detail.innerHTML = `<span class="exercise-detail-label">Technique</span>`;
        const detailText = document.createElement("span");
        detailText.textContent = ex.detail;
        detail.append(detailText);
        nameBtn.addEventListener("click", () => {
          const open = detail.hidden;
          detail.hidden = !open;
          nameBtn.setAttribute("aria-expanded", open ? "true" : "false");
          nameBtn.classList.toggle("is-open", open);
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
      const groupId = effectiveGroup(ex);
      let needsRender = false;

      if (groupId && block) {
        const members = groupMembersInBlock(block, groupId);
        const { complete: ssDone } = ssProgress(members);
        if (ssDone && autoCollapseEnabled() && !dayProgress(day).complete && !isBlockCollapsed(groupId)) {
          setBlockCollapsed(groupId, true);
          needsRender = true;
        } else if (!ssDone && isBlockCollapsed(groupId)) {
          setBlockCollapsed(groupId, false);
          needsRender = true;
        }
      }

      if (block) {
        const { complete } = blockProgress(block);
        const dayDone = dayProgress(day).complete;
        if (complete && autoCollapseEnabled() && !dayDone && !isBlockCollapsed(block.id)) {
          setBlockCollapsed(block.id, true);
          needsRender = true;
        } else if (!complete && isBlockCollapsed(block.id)) {
          setBlockCollapsed(block.id, false);
          needsRender = true;
        } else if (complete || compact || dayDone) {
          needsRender = true;
        } else if (!needsRender) {
          updateBlockChrome(block);
        }
      }
      if (next) showCompletedToast(ex, day, block, groupId);
      else if (toastUndo?.exerciseId === ex.id) hideToast();
      if (needsRender) {
        render();
        return;
      }
      syncRow(article, ex, checkBtn);
      updateProgress(day);
    });

    if (compact) main.append(checkBtn, copy);
    else main.append(copy, checkBtn);
    article.append(main);
    return article;
  }

  function renderSupersetGroup(members, groups, groupId) {
    const meta = groups.get(groupId);
    const { done, total, complete } = ssProgress(members);
    const collapsed = complete && isBlockCollapsed(groupId);
    const wrap = document.createElement("div");
    wrap.className = `superset-group${collapsed ? " is-collapsed" : ""}${complete ? " is-complete" : ""}`;
    wrap.dataset.groupId = groupId;

    const setCounts = [...new Set(members.map((ex) => ex.sets).filter(Boolean))];
    const mixedSets = setCounts.length > 1;
    const sharedRest =
      members.map((ex) => ex.rest).find((r) => isSharedRest(r)) ||
      members.map((ex) => ex.rest).find((r) => /after/i.test(r || "")) ||
      "";

    const head = document.createElement("div");
    head.className = "superset-group-head";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "superset-group-toggle";
    toggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    toggle.setAttribute(
      "aria-label",
      `${collapsed ? "Expand" : "Collapse"} Superset ${meta.letter}, ${done} of ${total} done`
    );
    toggle.disabled = !complete;

    const title = document.createElement("span");
    title.className = "superset-group-title";
    title.textContent = `Superset ${meta.letter}`;

    const roundsEl = document.createElement("span");
    roundsEl.className = "superset-group-rounds";
    roundsEl.textContent = complete
      ? `${done}/${total}`
      : mixedSets
        ? "Mixed sets"
        : `${setCounts[0] || 3} rounds`;

    const chevron = document.createElement("span");
    chevron.className = "superset-chevron";
    chevron.setAttribute("aria-hidden", "true");

    toggle.append(title, roundsEl, chevron);
    if (complete) {
      toggle.addEventListener("click", () => {
        setBlockCollapsed(groupId, !isBlockCollapsed(groupId));
        render();
      });
    }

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

    head.append(toggle, menu);
    wrap.append(head);

    const body = document.createElement("div");
    body.className = "superset-body";
    if (collapsed) body.hidden = true;

    members.forEach((ex, i) => {
      body.append(
        renderExercise(ex, groups, `${meta.letter}${i + 1}`, { inSuperset: true, mixedSets })
      );
    });

    if (sharedRest) {
      const rest = document.createElement("p");
      rest.className = "superset-group-rest";
      const afterLabel = members.length > 2 ? "after the round" : "after both";
      rest.innerHTML = `
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8zm.75-12.5h-1.5v5.25l4.25 2.55.75-1.23-3.5-2.07z"/>
        </svg>
        <span>Rest ${formatRest(sharedRest, { stripAfter: true })} ${afterLabel}</span>
      `;
      body.append(rest);
    }

    wrap.append(body);
    return wrap;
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
    btn.innerHTML = `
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

  function renderBlockBody(block, groups, compact) {
    const body = document.createElement("div");
    body.className = "muscle-body";
    body.id = `${block.id}-body`;

    if (compact) {
      block.exercises.forEach((ex) => {
        body.append(renderExercise(ex, groups, null, { compact: true }));
      });
      return body;
    }

    const rendered = new Set();
    block.exercises.forEach((ex) => {
      if (rendered.has(ex.id)) return;
      const g = effectiveGroup(ex);
      if (g) {
        const members = block.exercises.filter((item) => effectiveGroup(item) === g);
        members.forEach((m) => rendered.add(m.id));
        if (members.length < 2) {
          members.forEach((member) => body.append(renderExercise(member, groups, null)));
        } else {
          body.append(renderSupersetGroup(members, groups, g));
        }
      } else {
        rendered.add(ex.id);
        body.append(renderExercise(ex, groups, null));
      }
    });

    return body;
  }

  function renderSheet(day) {
    cleanupOrphanSupersets(day);
    const sheet = $("#sheet");
    sheet.replaceChildren();

    const header = document.createElement("header");
    header.className = "sheet-header";
    const isRest = !day.blocks.length;

    const eyebrow = document.createElement("p");
    eyebrow.className = "sheet-eyebrow";
    eyebrow.textContent = `${day.label} / ${dayPhase(day)}`;

    const title = document.createElement("h2");
    title.textContent = day.focus;

    header.append(eyebrow, title);

    if (!isRest) {
      const progressWrap = document.createElement("div");
      progressWrap.className = "sheet-progress";
      progressWrap.innerHTML = `
        <div class="sheet-progress-meta">
          <p class="sheet-progress-label" id="progressLabel" aria-live="polite">0 of 0 exercises complete</p>
          <p class="sheet-progress-pct" id="progressPct">0%</p>
        </div>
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
      <span class="complete-banner-icon" aria-hidden="true">✓</span>
      <p><strong>That’s a wrap.</strong></p>
      <p>${day.focus}, complete. Your progress is saved for this week.</p>
    `;
    sheet.append(complete);

    const card = document.createElement("div");
    card.className = "blocks-card";

    const dayDone = dayProgress(day).complete;

    day.blocks.forEach((block) => {
      const { complete: blockDone } = blockProgress(block);
      const collapsed = dayDone ? false : isBlockCollapsed(block.id);
      const section = document.createElement("section");
      section.className = `muscle-block${collapsed ? " is-collapsed" : ""}${blockDone ? " is-complete" : ""}`;
      section.dataset.blockId = block.id;
      section.setAttribute("aria-labelledby", `${block.id}-title`);
      section.append(renderMuscleHeading(block, collapsed));

      const body = renderBlockBody(block, groups, blockDone && !collapsed);
      if (collapsed) body.hidden = true;
      section.append(body);
      card.append(section);
    });

    sheet.append(card);
    updateProgress(day);
  }

  function updateProgress(day) {
    const { doneEx, totalEx, pct, complete } = dayProgress(day);
    const label = $("#progressLabel");
    if (label) {
      if (!totalEx) label.textContent = "Rest day";
      else label.textContent = `${doneEx} of ${totalEx} exercises complete`;
    }
    const pctEl = $("#progressPct");
    if (pctEl) pctEl.textContent = `${pct}%`;
    const fill = $("#progressFill");
    if (fill) fill.style.width = `${pct}%`;
    const bar = $(".progress-bar");
    bar?.classList.toggle("is-complete", complete);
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
    syncAutoCollapseButton();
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
      meta.setAttribute("content", next === "light" ? "#f3f3f4" : "#0a0a0a");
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
  $("#toastUndo")?.addEventListener("click", undoFromToast);
  $("#autoCollapseToggle")?.addEventListener("click", () => {
    setAutoCollapseEnabled(!autoCollapseEnabled());
  });

  document.addEventListener("DOMContentLoaded", () => {
    applyTheme(currentTheme());
    render();
  });
})();
