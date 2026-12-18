/*
  cafes.js = YOUR DATA. This is the only file you'll edit regularly.
  Think of it as a spreadsheet: each { ... } block is one row, each field is a column.

  HOW TO GET A CAFE'S COORDINATES:
  In Google Maps on your Mac, right-click the cafe's spot on the map.
  The first line of the menu is two numbers like 1.28470, 103.83200. Click it to copy.
  The first number is lat (latitude), the second is lng (longitude).

  RULES THAT TRIP UP BEGINNERS:
  - Text goes inside quotes: "like this"
  - Every row ends with a comma after its closing }
  - Tags go inside square brackets: ["wifi", "quiet"]

  These 4 are SAMPLE rows placed in real neighbourhoods. Replace them with your cafes.
  (hours and photo aren't used yet; they're for Lessons 4 and 5.)
*/

const CAFES = [
  {
    name: "Rogue Cafe",
    lat: 1.2864750152630893,
    lng: 103.84835872838161,
    rating: 5.0,
    notes: "Excellent sandos and coffee.",
    tags: ["coffee", "sandos"],
    hours: { mon: "08:00-18:00", tue: "08:00-18:00", wed: "08:00-18:00", thu: "08:00-18:00", fri: "08:00-18:00", sat: "09:00-19:00", sun: "09:00-19:00" },
    photo: "",
  },
  {
    name: "Sample Cafe – Tiong Bahru",
    lat: 1.2847,
    lng: 103.8320,
    rating: 4.5,
    notes: "Get the iced latte. Seats by the window.",
    tags: ["wifi", "pastries"],
    hours: { mon: "08:00-18:00", tue: "08:00-18:00", wed: "08:00-18:00", thu: "08:00-18:00", fri: "08:00-18:00", sat: "09:00-19:00", sun: "09:00-19:00" },
    photo: "",
  },
  {
    name: "Sample Cafe – Tanjong Pagar",
    lat: 1.2765,
    lng: 103.8455,
    rating: 4,
    notes: "Busy at lunch. Good filter coffee.",
    tags: ["laptop-friendly"],
    hours: {},
    photo: "",
  },
  {
    name: "Sample Cafe – Bugis",
    lat: 1.3007,
    lng: 103.8559,
    rating: 3.5,
    notes: "Quiet on weekday mornings.",
    tags: ["quiet", "wifi"],
    hours: {},
    photo: "",
  },
  {
    name: "Sample Cafe – Holland Village",
    lat: 1.3112,
    lng: 103.7958,
    rating: 4.5,
    notes: "Weekend brunch spot.",
    tags: ["brunch"],
    hours: {},
    photo: "",
  },
];
