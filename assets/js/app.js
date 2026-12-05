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
  if (!state.checks) state.checks = {};
  if (!state.ssOverrides) state.ssOverrides = {};

  let ssTarget = null;

  function dayById(id) {
    return WEEK.find((d) => d.id === id) || WEEK[0];
  }

  function effectiveGroup(exercise) {
    const override = state.ssOverrides[exercise.id];
    if (override === false) return null;
    if (typeof override === "string") return override;
    return exercise.supersetGroup || null;
  }

  function setCheck(exerciseId, setIndex, done) {
    if (!state.checks[exerciseId]) state.checks[exerciseId] = {};
    state.checks[exerciseId][setIndex] = done;
    writeState(state);
  }

  function isChecked(exerciseId, setIndex) {
    return Boolean(state.checks[exerciseId]?.[setIndex]);
  }

  function completedSets(exercise) {
    let n = 0;
    for (let i = 0; i < exercise.sets; i += 1) n += isChecked(exercise.id, i) ? 1 : 0;
    return n;
  }

  function dayProgress(day) {
    let total = 0;
    let done = 0;
    day.blocks.forEach((block) => {
      block.exercises.forEach((ex) => {
        total += ex.sets;
        done += completedSets(ex);
      });
    });
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  }

  function ssColor(i) {
    const palette = ["#e85d04", "#0077b6", "#2a9d8f", "#9b2226", "#6a4c93"];
    return palette[i % palette.length];
  }

  function collectGroups(day) {
    const order = [];
    const map = new Map();
    day.blocks.forEach((block) => {
      block.exercises.forEach((ex) => {
        const g = effectiveGroup(ex);
        if (!g) return;
        if (!map.has(g)) {
          map.set(g, { id: g, index: order.length + 1, color: ssColor(order.length) });
          order.push(g);
        }
      });
    });
    return map;
  }

  function closeSsSheet() {
    ssTarget = null;
    $("#ssSheet").hidden = true;
    $("#ssBackdrop").hidden = true;
  }

  function openSsSheet(exercise) {
    ssTarget = exercise;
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
        delete state.checks[ex.id];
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
      const focusBit =
        !d.blocks.length || d.focus === "Rest" || d.focus.startsWith("Rest")
          ? "Rest"
          : d.focus.split("·")[0].trim();
      btn.innerHTML = `<span>${d.short}</span><strong>${focusBit}</strong>`;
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

  function renderExercise(ex, groupMeta) {
    const group = effectiveGroup(ex);
    const article = document.createElement("article");
    article.className = `exercise${group ? " is-superset" : ""}`;
    if (group) article.style.setProperty("--ss-color", groupMeta.color);

    const head = document.createElement("div");
    head.className = "exercise-head";
    const titleWrap = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = ex.name;
    const detail = document.createElement("p");
    detail.className = "exercise-detail";
    detail.textContent = ex.detail || "";
    titleWrap.append(title, detail);

    const badges = document.createElement("div");
    badges.className = "exercise-badges";
    if (group) {
      const ss = document.createElement("span");
      ss.className = "badge ss";
      ss.textContent = `SS ${groupMeta.index}`;
      badges.append(ss);
    }
    const meta = document.createElement("span");
    meta.className = "badge meta";
    meta.textContent = `${ex.sets} × ${ex.reps}`;
    badges.append(meta);
    head.append(titleWrap, badges);

    const tools = document.createElement("div");
    tools.className = "exercise-tools";
    const ssBtn = document.createElement("button");
    ssBtn.type = "button";
    ssBtn.className = `ss-toggle${group ? " is-on" : ""}`;
    ssBtn.textContent = group ? `Superset on · SS ${groupMeta.index}` : "Superset options";
    ssBtn.addEventListener("click", () => openSsSheet(ex));
    const rest = document.createElement("span");
    rest.className = "rest-note";
    rest.textContent = ex.rest || "";
    tools.append(ssBtn, rest);

    const sets = document.createElement("div");
    sets.className = "set-row";
    sets.setAttribute("role", "group");
    sets.setAttribute("aria-label", `${ex.name} sets`);
    for (let i = 0; i < ex.sets; i += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `set-btn${isChecked(ex.id, i) ? " is-done" : ""}`;
      btn.setAttribute("aria-pressed", isChecked(ex.id, i) ? "true" : "false");
      btn.innerHTML = `${i + 1}<small>Set</small>`;
      btn.addEventListener("click", () => {
        const next = !isChecked(ex.id, i);
        setCheck(ex.id, i, next);
        btn.classList.toggle("is-done", next);
        btn.setAttribute("aria-pressed", next ? "true" : "false");
        updateProgress(dayById(state.activeDay));
      });
      sets.append(btn);
    }

    article.append(head, tools, sets);
    return article;
  }

  function renderSheet(day) {
    const sheet = $("#sheet");
    sheet.replaceChildren();

    const header = document.createElement("header");
    header.className = "sheet-header";
    header.innerHTML = `
      <p class="eyebrow">${day.label}</p>
      <h2>${day.focus}</h2>
      <p class="sheet-note">${day.note || ""}</p>
    `;
    sheet.append(header);
    updateProgress(day);

    if (!day.blocks.length) {
      const empty = document.createElement("div");
      empty.className = "empty-day";
      empty.innerHTML = `<p>${day.label} is a rest day.</p><p>Swipe the day strip for Chest/Tri, Shoulder/Leg, or Lat/Bi.</p>`;
      sheet.append(empty);
      return;
    }

    const groups = collectGroups(day);
    if (groups.size) {
      const legend = document.createElement("div");
      legend.className = "ss-legend";
      legend.innerHTML = `<p class="eyebrow">Supersets today</p>`;
      const list = document.createElement("ul");
      groups.forEach((meta, id) => {
        const li = document.createElement("li");
        li.innerHTML = `<span class="ss-dot" style="background:${meta.color}"></span><strong>SS ${meta.index}</strong> ${SUPERSET_LABELS[id] || id}`;
        list.append(li);
      });
      legend.append(list);
      sheet.append(legend);
    }

    day.blocks.forEach((block) => {
      const section = document.createElement("section");
      section.className = "muscle-block";
      section.setAttribute("aria-labelledby", `${block.id}-title`);

      const h = document.createElement("h3");
      h.id = `${block.id}-title`;
      h.className = "muscle-title";
      h.textContent = block.muscle;
      section.append(h);

      let i = 0;
      while (i < block.exercises.length) {
        const ex = block.exercises[i];
        const g = effectiveGroup(ex);
        if (g) {
          const pair = document.createElement("div");
          pair.className = "superset-pair";
          pair.style.setProperty("--ss-color", groups.get(g).color);
          const label = document.createElement("div");
          label.className = "superset-pair-label";
          label.textContent = `Superset ${groups.get(g).index} · ${SUPERSET_LABELS[g] || g}`;
          pair.append(label);
          while (i < block.exercises.length && effectiveGroup(block.exercises[i]) === g) {
            pair.append(renderExercise(block.exercises[i], groups.get(g)));
            i += 1;
          }
          section.append(pair);
        } else {
          section.append(renderExercise(ex, { index: 0, color: "#888" }));
          i += 1;
        }
      }
      sheet.append(section);
    });

    const footer = document.createElement("div");
    footer.className = "sheet-actions";
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "ghost-button";
    reset.textContent = "Reset today's checks";
    reset.addEventListener("click", () => {
      if (confirm(`Clear all set checks for ${day.label}?`)) clearDayChecks(day.id);
    });
    footer.append(reset);
    sheet.append(footer);
  }

  function updateProgress(day) {
    const { done, total, pct } = dayProgress(day);
    $("#progressLabel").textContent = total ? `${done} / ${total} sets` : "Rest day";
    $("#progressPct").textContent = `${pct}%`;
    $("#progressFocus").textContent = day.focus;
    $("#progressFill").style.width = `${pct}%`;
    $(".progress-bar")?.setAttribute("aria-valuenow", String(pct));
  }

  function render() {
    const day = dayById(state.activeDay);
    document.body.dataset.day = day.id;
    renderNav(day);
    renderSheet(day);
    $("#brandDay").textContent = day.short;
  }

  $("#ssSheetCancel")?.addEventListener("click", closeSsSheet);
  $("#ssBackdrop")?.addEventListener("click", closeSsSheet);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSsSheet();
  });

  document.addEventListener("DOMContentLoaded", render);
})();
