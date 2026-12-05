# Aadhi's Gym Sheet

A mobile-first weekly workout checklist. Open it on your phone, mark lifts done, and keep moving.

No accounts. No backend. Progress stays in this browser.

**Live:** [aadhi2910.github.io/gym-workout-sheet](https://aadhi2910.github.io/gym-workout-sheet/)

---

## Weekly split

| Day | Focus |
| --- | --- |
| Mon | Chest & Triceps |
| Tue | Lat & Biceps |
| Wed | Shoulders & Legs |
| Thu | Chest & Triceps |
| Fri | Lat & Biceps |
| Sat | Shoulders & Legs |
| Sun | Rest |

Supersets are pre-paired. Use **···** on a row or group to pair, leave, or restore the plan.

---

## Features

- **Workout-first UI** — day letters, push/pull/legs eyebrow, progress with percent
- **Supersets** — grouped rounds, shared rest, auto-collapse when a group is done
- **Muscle sections** — collapse when complete; expand anytime from the heading
- **Technique notes** — tap the name chevron; completion is checkbox-only
- **Undo toast** — tied to the original day and week
- **Dark / light** — theme toggle in the header
- **Week-scoped progress** — resets with the week; **Reset week** / **Reset day** in the footer
- **Auto-collapse** — optional; toggle in the footer

---

## Local preview

```bash
npm run preview
```

Open [http://localhost:8766](http://localhost:8766)

---

## Stack

Vanilla HTML, CSS, and JavaScript. Data lives in `assets/js/workouts.js`; UI logic in `assets/js/app.js`.

---

## GitHub Pages

**Settings → Pages → Deploy from branch → `main` / root**

Site: https://aadhi2910.github.io/gym-workout-sheet/
