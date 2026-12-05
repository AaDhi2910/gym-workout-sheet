/** Gym Workout Sheet — weekly split plan */
const WEEK = [
  {
    id: "monday",
    short: "Mon",
    label: "Monday",
    focus: "Chest · Triceps",
    note: "Push day. Hit chest first, finish with arms.",
    blocks: [
      {
        id: "mon-chest",
        muscle: "Chest",
        exercises: [
          {
            id: "mon-chest-flat",
            name: "Flat Bench Press",
            detail: "Barbell or dumbbell — heavy compound",
            sets: 4,
            reps: "8–10",
            rest: "90s",
            supersetGroup: null
          },
          {
            id: "mon-chest-incline",
            name: "Incline Press",
            detail: "Dumbbell incline",
            sets: 3,
            reps: "10–12",
            rest: "45s into fly",
            supersetGroup: "mon-ss-incline-fly"
          },
          {
            id: "mon-chest-fly",
            name: "Incline / Cable Fly",
            detail: "Stretch at bottom, squeeze at top",
            sets: 3,
            reps: "12–15",
            rest: "60–90s after pair",
            supersetGroup: "mon-ss-incline-fly"
          },
          {
            id: "mon-chest-pushup",
            name: "Push-up Finisher",
            detail: "Bodyweight — to near failure",
            sets: 2,
            reps: "AMRAP",
            rest: "45s",
            supersetGroup: null
          }
        ]
      },
      {
        id: "mon-tri",
        muscle: "Triceps",
        exercises: [
          {
            id: "mon-tri-pushdown",
            name: "Rope Pushdown",
            detail: "Cable rope — full lockout",
            sets: 3,
            reps: "10–12",
            rest: "45s into overhead",
            supersetGroup: "mon-ss-tri"
          },
          {
            id: "mon-tri-overhead",
            name: "Overhead Extension",
            detail: "Dumbbell or cable overhead",
            sets: 3,
            reps: "10–12",
            rest: "60–90s after pair",
            supersetGroup: "mon-ss-tri"
          },
          {
            id: "mon-tri-kickback",
            name: "Kickbacks / Dips",
            detail: "Machine dips or dumbbell kickbacks",
            sets: 3,
            reps: "10–12",
            rest: "45–60s",
            supersetGroup: null
          }
        ]
      }
    ]
  },
  {
    id: "tuesday",
    short: "Tue",
    label: "Tuesday",
    focus: "Shoulder · Legs",
    note: "Delts then lower body. Keep supersets honest — no long rests mid-pair.",
    blocks: [
      {
        id: "tue-shoulder",
        muscle: "Shoulder",
        exercises: [
          {
            id: "tue-sh-press",
            name: "Overhead Press",
            detail: "Seated or standing — compound start",
            sets: 4,
            reps: "8–10",
            rest: "90s",
            supersetGroup: null
          },
          {
            id: "tue-sh-lateral",
            name: "Lateral Raise",
            detail: "Dumbbell side raise",
            sets: 3,
            reps: "12–15",
            rest: "30–45s into rear delt",
            supersetGroup: "tue-ss-raises"
          },
          {
            id: "tue-sh-rear",
            name: "Rear Delt Fly",
            detail: "Bent-over or machine reverse fly",
            sets: 3,
            reps: "12–15",
            rest: "60s after pair",
            supersetGroup: "tue-ss-raises"
          },
          {
            id: "tue-sh-shrug",
            name: "Shrugs / Upright Row",
            detail: "Trap finish",
            sets: 3,
            reps: "10–12",
            rest: "60s",
            supersetGroup: null
          }
        ]
      },
      {
        id: "tue-legs",
        muscle: "Legs",
        exercises: [
          {
            id: "tue-leg-squat",
            name: "Squat / Leg Press",
            detail: "Main lower compound",
            sets: 4,
            reps: "8–10",
            rest: "90–120s",
            supersetGroup: null
          },
          {
            id: "tue-leg-rdl",
            name: "RDL / Hamstring Curl",
            detail: "Hinge or lying curl",
            sets: 3,
            reps: "10–12",
            rest: "45s into lunges",
            supersetGroup: "tue-ss-ham-lunge"
          },
          {
            id: "tue-leg-lunge",
            name: "Walking Lunges",
            detail: "Dumbbell or bodyweight",
            sets: 3,
            reps: "10/leg",
            rest: "60–90s after pair",
            supersetGroup: "tue-ss-ham-lunge"
          },
          {
            id: "tue-leg-calf",
            name: "Calf Raise",
            detail: "Standing or seated",
            sets: 3,
            reps: "12–15",
            rest: "45s",
            supersetGroup: null
          }
        ]
      }
    ]
  },
  {
    id: "wednesday",
    short: "Wed",
    label: "Wednesday",
    focus: "Rest / Mobility",
    note: "Recovery day — walk, stretch, or optional light core.",
    blocks: []
  },
  {
    id: "thursday",
    short: "Thu",
    label: "Thursday",
    focus: "Lat · Biceps",
    note: "Pull day. Mark supersets, log sets as you go.",
    blocks: [
      {
        id: "thu-lat",
        muscle: "Lat",
        exercises: [
          {
            id: "thu-lat-front-row",
            name: "Rowing — Front",
            detail: "Chest-supported / front-facing row",
            sets: 3,
            reps: "10–12",
            rest: "45s between sides",
            supersetGroup: "thu-ss-rowing"
          },
          {
            id: "thu-lat-back-row",
            name: "Rowing — Back",
            detail: "Rear / back-facing row",
            sets: 3,
            reps: "10–12",
            rest: "60–90s after pair",
            supersetGroup: "thu-ss-rowing"
          },
          {
            id: "thu-lat-pulldown",
            name: "Straight Bar Pulldown",
            detail: "Lat pulldown, straight bar",
            sets: 3,
            reps: "10–12",
            rest: "45s into seated row",
            supersetGroup: "thu-ss-pulldown-row"
          },
          {
            id: "thu-lat-seated-row",
            name: "Seated Rowing",
            detail: "Cable or machine seated row",
            sets: 3,
            reps: "10–12",
            rest: "60–90s after pair",
            supersetGroup: "thu-ss-pulldown-row"
          },
          {
            id: "thu-lat-vbar",
            name: "V-Bar Rowing",
            detail: "Close-grip V-bar row",
            sets: 3,
            reps: "10–12",
            rest: "60–90s",
            supersetGroup: null
          }
        ]
      },
      {
        id: "thu-biceps",
        muscle: "Biceps",
        exercises: [
          {
            id: "thu-bi-bent-rod",
            name: "Bent Rod Curl",
            detail: "EZ / bent bar curl",
            sets: 3,
            reps: "10–12",
            rest: "45s into spider",
            supersetGroup: "thu-ss-bent-rod"
          },
          {
            id: "thu-bi-spider",
            name: "Spider Curl",
            detail: "Chest on incline, arms hanging",
            sets: 3,
            reps: "10–12",
            rest: "60s after pair",
            supersetGroup: "thu-ss-bent-rod"
          },
          {
            id: "thu-bi-preacher",
            name: "Preacher Curl — Hammer Rod",
            detail: "Preacher bench with hammer / neutral grip",
            sets: 3,
            reps: "10–12",
            rest: "45–60s",
            supersetGroup: null
          },
          {
            id: "thu-bi-reverse",
            name: "Reverse Curl",
            detail: "Overhand / reverse grip curl",
            sets: 3,
            reps: "10–12",
            rest: "45–60s",
            supersetGroup: null
          }
        ]
      }
    ]
  },
  {
    id: "friday",
    short: "Fri",
    label: "Friday",
    focus: "Chest · Triceps",
    note: "Second push — same split, tweak loads as needed.",
    blocks: [
      {
        id: "fri-chest",
        muscle: "Chest",
        exercises: [
          {
            id: "fri-chest-flat",
            name: "Flat Press",
            detail: "Barbell or machine",
            sets: 3,
            reps: "8–10",
            rest: "90s",
            supersetGroup: null
          },
          {
            id: "fri-chest-decline",
            name: "Decline / Machine Press",
            detail: "Lower chest focus",
            sets: 3,
            reps: "10–12",
            rest: "45s into crossover",
            supersetGroup: "fri-ss-chest"
          },
          {
            id: "fri-chest-cross",
            name: "Cable Crossover",
            detail: "High-to-low or mid",
            sets: 3,
            reps: "12–15",
            rest: "60–90s after pair",
            supersetGroup: "fri-ss-chest"
          }
        ]
      },
      {
        id: "fri-tri",
        muscle: "Triceps",
        exercises: [
          {
            id: "fri-tri-skull",
            name: "Skull Crushers",
            detail: "EZ bar or dumbbells",
            sets: 3,
            reps: "10–12",
            rest: "45s into pushdown",
            supersetGroup: "fri-ss-tri"
          },
          {
            id: "fri-tri-pushdown",
            name: "Straight Bar Pushdown",
            detail: "Cable press-down",
            sets: 3,
            reps: "10–12",
            rest: "60s after pair",
            supersetGroup: "fri-ss-tri"
          },
          {
            id: "fri-tri-close",
            name: "Close-Grip Push-up",
            detail: "Finisher",
            sets: 2,
            reps: "AMRAP",
            rest: "45s",
            supersetGroup: null
          }
        ]
      }
    ]
  },
  {
    id: "saturday",
    short: "Sat",
    label: "Saturday",
    focus: "Shoulder · Legs",
    note: "Second shoulder/leg day — keep form when fatigued.",
    blocks: [
      {
        id: "sat-shoulder",
        muscle: "Shoulder",
        exercises: [
          {
            id: "sat-sh-arnold",
            name: "Arnold / DB Press",
            detail: "Controlled overhead work",
            sets: 3,
            reps: "10–12",
            rest: "75s",
            supersetGroup: null
          },
          {
            id: "sat-sh-front",
            name: "Front Raise",
            detail: "Plate or dumbbell",
            sets: 3,
            reps: "12–15",
            rest: "30s into lateral",
            supersetGroup: "sat-ss-raises"
          },
          {
            id: "sat-sh-lateral",
            name: "Lateral Raise",
            detail: "Side delts",
            sets: 3,
            reps: "12–15",
            rest: "60s after pair",
            supersetGroup: "sat-ss-raises"
          }
        ]
      },
      {
        id: "sat-legs",
        muscle: "Legs",
        exercises: [
          {
            id: "sat-leg-hack",
            name: "Hack / Goblet Squat",
            detail: "Quad focus",
            sets: 3,
            reps: "10–12",
            rest: "90s",
            supersetGroup: null
          },
          {
            id: "sat-leg-legext",
            name: "Leg Extension",
            detail: "Machine",
            sets: 3,
            reps: "12–15",
            rest: "40s into curl",
            supersetGroup: "sat-ss-quad-ham"
          },
          {
            id: "sat-leg-curl",
            name: "Lying Leg Curl",
            detail: "Hamstring",
            sets: 3,
            reps: "12–15",
            rest: "60–90s after pair",
            supersetGroup: "sat-ss-quad-ham"
          },
          {
            id: "sat-leg-calf",
            name: "Calf Raise",
            detail: "Standing",
            sets: 3,
            reps: "12–15",
            rest: "45s",
            supersetGroup: null
          }
        ]
      }
    ]
  },
  {
    id: "sunday",
    short: "Sun",
    label: "Sunday",
    focus: "Rest",
    note: "Full rest — or easy walk only.",
    blocks: []
  }
];

const SUPERSET_LABELS = {
  "mon-ss-incline-fly": "Incline press + Fly",
  "mon-ss-tri": "Pushdown + Overhead",
  "tue-ss-raises": "Lateral + Rear delt",
  "tue-ss-ham-lunge": "RDL/curl + Lunges",
  "thu-ss-rowing": "Front + Back rowing",
  "thu-ss-pulldown-row": "Pulldown + Seated row",
  "thu-ss-bent-rod": "Bent rod + Spider curl",
  "fri-ss-chest": "Decline press + Crossover",
  "fri-ss-tri": "Skull crushers + Pushdown",
  "sat-ss-raises": "Front + Lateral raise",
  "sat-ss-quad-ham": "Leg ext + Leg curl"
};
