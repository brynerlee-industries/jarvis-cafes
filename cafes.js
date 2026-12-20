/*
  cafes.js = YOUR DATA.
  Jarvis's in-app editor (the + button) now writes this file for you.
  You can still edit it by hand. Comments you add INSIDE the list will be lost
  the next time the app saves, so keep notes in the "notes" field instead.

  Each { ... } block is one cafe. Fields:
    id       unique code the app uses to tell cafes apart (don't change)
    name     cafe name
    lat/lng  position (latitude, longitude)
    rating   1 to 5
    notes    your notes
    tags     e.g. ["wifi", "quiet"]
    hours    e.g. { daily: "08:00-18:00", sun: "closed" }
    photo    e.g. "photos/rogue-cafe.jpg"
    placeId  Google's code for the cafe (used to refresh hours)
    address  street address from Google
*/

const CAFES = [
  {
    name: "Rogue Cafe",
    lat: 1.2864750152630893,
    lng: 103.84835872838161,
    rating: 5,
    notes: "Excellent sandos and coffee.",
    tags: ["coffee", "sandos"],
    hours: { mon: "08:00-18:00", tue: "08:00-18:00", wed: "08:00-18:00", thu: "08:00-18:00", fri: "08:00-18:00", sat: "09:00-19:00", sun: "09:00-19:00" },
    photo: "",
  },
  {
    name: "Sample Cafe – Tiong Bahru",
    lat: 1.2847,
    lng: 103.832,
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
  {
    id: "lola-s-cafe-32s4",
    name: "Lola's Cafe",
    lat: 1.361656,
    lng: 103.885945,
    notes: "",
    tags: [],
    hours: { daily: "10:00-23:30", mon: "closed", fri: "10:00-00:00", sat: "closed" },
    photo: "",
    placeId: "osm:node/4729409689",
    address: "5, Simon Road, Kovan, Hougang",
  },
  {
    id: "old-hen-kitchen-ctjx",
    name: "Old Hen Kitchen",
    lat: 1.314365,
    lng: 103.854176,
    rating: 5,
    notes: "Japanese-Western Fusion food. Good for 2-4 pax. Good customer service!",
    tags: ["brunch", "coffee", "ambience"],
    hours: { daily: "09:30-18:30" },
    photo: "",
    placeId: "osm:node/7125408687",
    address: "Rangoon Road, Kampong Java, Kallang, Central Region",
  },
  {
    id: "kings-cart-coffee-factory-e54r",
    name: "Kings Cart Coffee Factory",
    lat: 1.309101,
    lng: 103.902387,
    rating: 5,
    notes: "Quiet bar vibes. Pricey, but good drinks and food. Ambience is great! Good for party of 2.",
    tags: ["coffee", "brunch", "ambience"],
    hours: { daily: "09:00-18:00" },
    photo: "",
    placeId: "osm:node/4702450068",
    address: "Joo Chiat Road, Katong, Marine Parade, Central Region",
  },
];
