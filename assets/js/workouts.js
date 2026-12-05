/** Gym Workout Sheet — weekly plan data */
const WEEK = [
  {
    id: "monday",
    short: "Mon",
    label: "Monday",
    focus: "TBD",
    note: "Add this day's plan when ready.",
    blocks: []
  },
  {
    id: "tuesday",
    short: "Tue",
    label: "Tuesday",
    focus: "TBD",
    note: "Add this day's plan when ready.",
    blocks: []
  },
  {
    id: "wednesday",
    short: "Wed",
    label: "Wednesday",
    focus: "TBD",
    note: "Add this day's plan when ready.",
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
            detail: "EZ / bent bar curl — pair via Superset if needed",
            sets: 3,
            reps: "10–12",
            rest: "45–60s",
            supersetGroup: "thu-ss-bent-rod"
          },
          {
            id: "thu-bi-spider",
            name: "Spider Curl",
            detail: "Chest on incline, arms hanging",
            sets: 3,
            reps: "10–12",
            rest: "45–60s",
            // Optional partner for bent-rod SS — toggle off in UI if training alone
            supersetGroup: "thu-ss-bent-rod"
          },
          {
            id: "thu-bi-preacher",
            name: "Preacher Curl — Hammer Rod",
            detail: "Preacher bench with hammer / neutral grip rod",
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
    focus: "TBD",
    note: "Add this day's plan when ready.",
    blocks: []
  },
  {
    id: "saturday",
    short: "Sat",
    label: "Saturday",
    focus: "TBD",
    note: "Add this day's plan when ready.",
    blocks: []
  },
  {
    id: "sunday",
    short: "Sun",
    label: "Sunday",
    focus: "Rest / TBD",
    note: "Recovery or add a plan later.",
    blocks: []
  }
];

const SUPERSET_LABELS = {
  "thu-ss-rowing": "Front + Back rowing",
  "thu-ss-pulldown-row": "Pulldown + Seated row",
  "thu-ss-bent-rod": "Bent rod + Spider curl"
};
