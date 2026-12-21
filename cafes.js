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
    region   only if you overrode the automatic region: "north-east", "north", "west",
             "east", "central", "south" or "cbd"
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
  {
    id: "apartment-566f",
    name: "Apartment",
    lat: 1.302757,
    lng: 103.8499,
    rating: 5,
    notes: "The BEST Coffee Cafe in Singapore. You’ll probably only get to takeaway, as the queues are long and seats are limited",
    tags: ["coffee"],
    hours: { daily: "10:00-18:00", fri: "closed" },
    photo: "",
    placeId: "osm:node/10208839168",
    address: "139, Selegie Road, Selegie, Little India",
  },
  {
    id: "kurasu-66ic",
    name: "Kurasu",
    lat: 1.298437,
    lng: 103.851937,
    rating: 4,
    notes: "",
    tags: ["coffee"],
    hours: { daily: "10:00-18:30" },
    photo: "",
    placeId: "osm:node/8647883402",
    address: "261, Waterloo Street, Victoria, Rochor",
  },
  {
    id: "pout-rooftop-cafe-796k",
    name: "POUT Rooftop Cafe",
    lat: 1.287759,
    lng: 103.848239,
    rating: 4,
    notes: "Fantastic ambience overlooking the city! Decent coffee, gotta go early to have a seat",
    tags: ["coffee", "ambience", "brunch"],
    hours: {},
    photo: "",
    placeId: "osm:node/13775316102",
    address: "Carpenter Street, Boat Quay, Singapore River, Central Region",
  },
  {
    id: "the-ritual-g6jp",
    name: "The Ritual",
    lat: 1.319558,
    lng: 103.827386,
    rating: 4,
    notes: "Good for DS or a quiet meetup, decent food (but slightly pricey), okay coffee.",
    tags: ["ambience", "brunch", "quiet"],
    hours: {},
    photo: "",
    placeId: "osm:node/8301488217",
    address: "383, Bukit Timah Road, Nassim, Tanglin",
  },
  {
    id: "rough-guys-coffee-ha01",
    name: "Rough Guys Coffee",
    lat: 1.283208,
    lng: 103.845705,
    rating: 4,
    notes: "Very nice filter coffee! But space is too small, would just takeaway the coffee",
    tags: ["coffee", "takeaway"],
    hours: {},
    photo: "",
    placeId: "osm:node/11975373461",
    address: "Mosque Street, Chinatown, Tanjong Pagar, Outram",
  },
  {
    id: "two-men-bagel-i3nm",
    name: "Two Men Bagel",
    lat: 1.274584,
    lng: 103.844502,
    rating: 4,
    notes: "lovely bagels, but pretty expensive and not the best ambience. Good lunch place, and might be better to dabao",
    tags: ["brunch", "takeaway"],
    hours: { daily: "08:00-18:00", sat: "09:00-18:00", sun: "09:00-18:00" },
    photo: "",
    placeId: "osm:node/5015711723",
    address: "Altez #1-12, Enggor Street, Tanjong Pagar, Civic District",
  },
  {
    id: "ceres-ipb8",
    name: "Ceres",
    lat: 1.287423,
    lng: 103.849054,
    rating: 4,
    notes: "dim, lofi vibes. Great for solo drink, or maybe a very quiet two-person chat. Only tried their latte so far, and it was pretty good. Yet to try to the food. The dim light isn’t quite my vibe, so it’s B tier.",
    tags: ["coffee", "quiet"],
    hours: {},
    photo: "",
    placeId: "osm:node/11898833310",
    address: "18, Circular Road, Boat Quay, Singapore River",
  },
];
