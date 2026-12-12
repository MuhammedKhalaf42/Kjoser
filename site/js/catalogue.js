/* What Kjoser sells: the countries and cities, the activity types, every listing and its
   price, and the photo credits. This is the file to edit to add or change an activity;
   nothing here draws anything. See docs/adding-an-activity.md. */

// To open a new country, add it here with live: true and add its listings to ACTIVITIES
const COUNTRIES = [
  { code: "EG", name: "Egypt", live: true },
];
// Cities shown as "Soon": their listings stay in ACTIVITIES but can't be browsed or booked. Remove a city here to open it.
const SOON_CITIES = ["Sharm El Sheikh"];
const cityLive = a => !SOON_CITIES.includes(a.city);
// An activity that is listed but not taking bookings yet: open: false. Delete the flag to put it on sale.
const isOpen = a => cityLive(a) && a.open !== false;
const TYPES = {
  kayaking:     { label: "Kayaking",     art: "water" },
  cycling:      { label: "Cycling",      art: "land" },
  gym:          { label: "Gym",          art: "gym" },
  sandboarding: { label: "Sandboarding", art: "sand" },
  surfing:      { label: "Surfing",      art: "water" },
  hiking:       { label: "Hiking",       art: "land" },
  snorkeling:   { label: "Snorkeling",   art: "water" },
  diving:       { label: "Diving",       art: "water" },
  desert:       { label: "Desert trek",  art: "sand" },
  canyoning:    { label: "Canyoning",    art: "water" },
  sailing:      { label: "Felucca",      art: "water" },
  culture:      { label: "Culture",      art: "land" },
};
const LEVELS = ["Easy", "Moderate", "Challenging"];

// Sample catalogue: replace with your operators' real listings.
const ACTIVITIES = [
  // Live. Sunset tea on the Old Cataract terrace: a flat price per person.
  { id: "aswan-cataract-tea", country: "EG", city: "Aswan", type: "culture", title: "Sunset tea at the Old Cataract", price: 2000, cur: "EGP", hours: 1.5, level: "Easy", minAge: 0, group: 20, slots: ["16:00"], season: "All year", pop: 97,
    blurb: "Tea on the terrace of the Old Cataract, the Victorian hotel that sits on the granite above the Nile. You look straight across at Elephantine Island and the desert behind the west bank, and the sun goes down in front of you. Agatha Christie stayed here; the view has not changed much.",
    includes: ["A table on the Nile terrace, reserved for you", "Afternoon tea, served into the sunset", "We arrange the booking with the hotel"],
    meet: "Sofitel Legend Old Cataract, Abtal El Tahrir Street, Aswan \u2014 we meet you at the entrance", coords: "24.0867\u00b0 N, 32.8856\u00b0 E" },

  // Live. Sunset felucca: one price per boat by group size, plus an optional helper charged once per booking.
  { id: "aswan-sunset-felucca", country: "EG", city: "Aswan", type: "sailing", title: "Sunset felucca sail", price: 500, pricing: "group", tiers: [{ upTo: 3, price: 500 }, { upTo: 6, price: 600 }, { upTo: 20, price: 700 }], cur: "EGP", hours: 40 / 60, level: "Easy", minAge: 0, group: 20, slots: ["16:00"], season: "All year", pop: 99,
    blurb: "Forty minutes on the Nile in a traditional felucca as the sun goes down behind the west bank. The boat leaves the Corniche at four, sails past Elephantine Island and the granite boulders, and turns for home as the light goes gold.",
    includes: ["Private felucca with captain", "40-minute sail at sunset"], meet: "Aswan Corniche, Ferial Garden boat landing", coords: "24.0840\u00b0 N, 32.8880\u00b0 E",
    addons: [{ id: "helper", label: "Helper with you (boarding and tickets)", price: 200, per: "booking" }] },
  // Live. High Dam + Philae: tickets are per person; the vehicle is one charge per booking that steps up with the group (groupFees).
  { id: "aswan-highdam-philae", country: "EG", city: "Aswan", type: "culture", title: "High Dam and Philae Temple", price: 750, cur: "EGP", hours: 3, level: "Easy", minAge: 0, group: 20, slots: ["09:00", "13:00"], season: "All year", pop: 100,
    blurb: "Aswan's two great landmarks in one half day, with a private car and driver from wherever you are staying. First the High Dam, for the view out over Lake Nasser and back down the Nile, then on to the boat landing for Philae, where a short motorboat ride crosses to the temple of Isis on its island. Both entry tickets are in the price.",
    includes: ["Philae Temple entry ticket", "High Dam entry ticket", "Motorboat out to the temple island and back", "Private vehicle and driver, charged once per booking", "Pickup and drop-off at your hotel or address in Aswan"],
    meet: "We collect you from your hotel or address in Aswan; first stop the High Dam", coords: "23.9707\u00b0 N, 32.8776\u00b0 E",
    groupFees: [{ id: "transport", label: "Transport", tiers: [{ id: "limo", upTo: 2, price: 1450, label: "Limousine" }, { id: "hiace", upTo: 8, price: 1850, label: "Hiace van" }, { id: "minibus", upTo: 20, price: 3200, label: "Minibus" }] }],
    addons: [{ id: "helper", label: "Helper with you all day (tickets, drivers, arrangements)", price: 500, per: "booking" }] },
  { id: "aswan-elephantine-kayak", open: false, country: "EG", city: "Aswan", type: "kayaking", title: "Nile kayak around Elephantine Island", price: 900, cur: "EGP", hours: 2.5, level: "Easy", minAge: 10, group: 10, slots: ["07:00", "15:30"], season: "Oct – Apr", pop: 97,
    blurb: "Paddle the calm stretch of the Nile around Elephantine Island and Kitchener's Island, past granite boulders and the Nubian villages on the west bank. Finish at sunset if you take the afternoon slot.",
    includes: ["Sit-on-top kayak and paddle", "Life jacket", "Guide", "Bottled water"], meet: "Aswan Corniche, Ferial Garden boat landing", coords: "24.0840° N, 32.8880° E",
    addons: [{ id: "dry", label: "Dry bag for phone", price: 100, per: "person" }, { id: "pickup", label: "Hotel pickup (Aswan)", price: 250, per: "booking" }] },
  { id: "aswan-cataract-kayak", open: false, country: "EG", city: "Aswan", type: "kayaking", title: "First Cataract kayak to Sehel Island", price: 1300, cur: "EGP", hours: 4, level: "Challenging", minAge: 14, group: 8, slots: ["07:00"], season: "Oct – Apr", pop: 78,
    blurb: "A longer paddle south through the rocky channels of the First Cataract to Sehel Island, with a stop at a Nubian house for tea before the motorboat brings you back.",
    includes: ["Kayak and paddle", "Life jacket", "Lead guide and safety boat", "Nubian tea stop", "Return motorboat"], meet: "Aswan Corniche, Ferial Garden boat landing", coords: "24.0840° N, 32.8880° E",
    addons: [{ id: "dry", label: "Dry bag for phone", price: 100, per: "person" }] },
  { id: "aswan-westbank-sandboard", open: false, country: "EG", city: "Aswan", type: "sandboarding", title: "West Bank dune sandboarding", price: 1100, cur: "EGP", hours: 3, level: "Moderate", minAge: 10, group: 12, slots: ["15:00"], season: "Oct – Apr", pop: 92,
    blurb: "Cross the Nile by felucca and climb the golden dunes behind the Tombs of the Nobles. Your guide starts you on the gentle slopes, then you board the long face down toward the river as the sun sets.",
    includes: ["Felucca crossing both ways", "Sandboard and wax", "Guide", "Tea on the dune"], meet: "Aswan Corniche, Ferial Garden boat landing", coords: "24.0840° N, 32.8880° E",
    addons: [{ id: "pickup", label: "Hotel pickup (Aswan)", price: 250, per: "booking" }, { id: "photo", label: "Action photo pack", price: 300, per: "booking" }] },
  // Live. Nubian village: nothing is charged per head (pricing "booking") - the boat is a flat fee and the
  // house and school step up with the group size; the camel is counted per rider.
  { id: "aswan-nubian-village", country: "EG", city: "Aswan", type: "culture", title: "Nubian village visit", pricing: "booking", cur: "EGP", hours: 3, level: "Easy", minAge: 0, group: 20, slots: ["09:00", "14:00"], season: "All year", pop: 98,
    blurb: "A motorboat collects you from wherever you are on the Nile and crosses to a Nubian village. At the village school the children teach you to count in Arabic and in Nubian. In a Nubian house you sit over tea or karkade with aged Egyptian cheese and bread. Ride a camel through the village if you like.",
    includes: ["Motorboat from your meeting point on the Nile and back", "Village school: counting in Arabic and Nubian", "Nubian house: tea or karkade, village cheese and bread"],
    meet: "Any boat landing on the Nile in Aswan \u2014 tell us which one when you book", coords: "24.0840\u00b0 N, 32.8880\u00b0 E",
    groupFees: [{ id: "boat", label: "Motorboat", price: 1000 },
      { id: "house", label: "Nubian house", tiers: [{ id: "small", upTo: 3, price: 200 }, { id: "mid", upTo: 6, price: 300 }, { id: "large", upTo: 20, price: 500 }] },
      { id: "school", label: "Village school", tiers: [{ id: "small", upTo: 3, price: 200 }, { id: "large", upTo: 20, price: 300 }] }],
    addons: [{ id: "camel", label: "Camel ride", price: 250, per: "rider" }, { id: "helper", label: "Helper with you all day (tickets, arrangements)", price: 500, per: "booking" }] },
  { id: "aswan-gym", open: false, country: "EG", city: "Aswan", type: "gym", title: "Aswan gym day pass", price: 300, cur: "EGP", hours: 12, level: "Easy", minAge: 16, group: 4, slots: ["06:00", "12:00", "18:00"], season: "All year", pop: 45,
    blurb: "Drop-in access for the day to a gym on the Corniche: free weights, machines and cardio, open until late.",
    includes: ["Gym floor access", "Locker and towel"], meet: "Corniche El Nil, Aswan, first floor reception", coords: "24.0910° N, 32.8870° E",
    addons: [{ id: "pt", label: "45-min personal trainer session", price: 400, per: "person" }] },

  { id: "sharm-rasmo-snorkel", open: false, country: "EG", city: "Sharm El Sheikh", type: "snorkeling", title: "Ras Mohammed reef snorkel", price: 1800, cur: "EGP", hours: 7, level: "Easy", minAge: 6, group: 20, slots: ["08:00"], season: "All year", pop: 99,
    blurb: "A full boat day with three snorkel stops in Ras Mohammed National Park, including Shark and Yolanda reefs.",
    includes: ["Boat trip", "Mask, snorkel and fins", "Lunch on board", "Park fees"], meet: "Sharm Old Market marina, pier 4", coords: "27.8603° N, 34.2950° E",
    addons: [{ id: "wetsuit", label: "Shorty wetsuit", price: 150, per: "person" }, { id: "pickup", label: "Hotel pickup (Naama Bay)", price: 300, per: "booking" }] },
  { id: "sharm-try-dive", open: false, country: "EG", city: "Sharm El Sheikh", type: "diving", title: "Try-dive at Ras Um Sid", price: 2500, cur: "EGP", hours: 3, level: "Easy", minAge: 10, group: 4, slots: ["09:00", "13:00"], season: "All year", pop: 90,
    blurb: "No certificate needed. A briefing and pool skills session, then one guided shore dive to 6 metres on the Ras Um Sid coral wall with a PADI instructor.",
    includes: ["Full scuba equipment", "PADI instructor (1 to 2 ratio)", "Pool session", "One shore dive"], meet: "Ras Um Sid dive centre, Hadaba", coords: "27.8490° N, 34.3110° E",
    addons: [{ id: "second", label: "Second dive", price: 1200, per: "person" }, { id: "photo", label: "Underwater photo pack", price: 500, per: "booking" }] },
  { id: "sharm-nabq-kayak", open: false, country: "EG", city: "Sharm El Sheikh", type: "kayaking", title: "Clear kayak in Nabq Bay", price: 950, cur: "EGP", hours: 2, level: "Easy", minAge: 6, group: 10, slots: ["08:00", "15:30"], season: "All year", pop: 80,
    blurb: "Paddle a see-through kayak over the shallow reefs and seagrass of Nabq Bay. Look for turtles and rays below you.",
    includes: ["Clear kayak", "Life jacket", "Guide", "Snorkel stop"], meet: "Nabq Bay public beach, kayak hut", coords: "28.0080° N, 34.4310° E",
    addons: [{ id: "pickup", label: "Hotel pickup (Sharm)", price: 300, per: "booking" }] },
  { id: "sharm-desert-sandboard", open: false, country: "EG", city: "Sharm El Sheikh", type: "sandboarding", title: "Sinai desert sandboarding", price: 1400, cur: "EGP", hours: 4, level: "Moderate", minAge: 10, group: 14, slots: ["14:30"], season: "Oct – May", pop: 86,
    blurb: "A 4x4 drive into the Sinai mountains for sandboarding on the dunes, then sunset and Bedouin tea in a desert camp.",
    includes: ["4x4 transfer", "Sandboard", "Guide", "Bedouin tea"], meet: "Naama Bay, Sultan Qaboos St taxi rank", coords: "27.9130° N, 34.3290° E",
    addons: [{ id: "dinner", label: "Bedouin dinner and stargazing", price: 500, per: "person" }, { id: "pickup", label: "Hotel pickup (Sharm)", price: 300, per: "booking" }] },
  { id: "sharm-sinai-hike", open: false, country: "EG", city: "Sharm El Sheikh", type: "hiking", title: "Mount Sinai sunrise climb", price: 2200, cur: "EGP", hours: 10, level: "Challenging", minAge: 12, group: 16, slots: ["23:00"], season: "Mar – Nov", pop: 82,
    blurb: "An overnight trip: drive to St Catherine, climb Mount Sinai (2,285 m) by torchlight with a Bedouin guide, and watch sunrise from the summit before visiting the monastery.",
    includes: ["Return transfer from Sharm", "Bedouin guide", "Headtorch", "Breakfast box"], meet: "Your hotel lobby (pickup included)", coords: "28.5390° N, 33.9750° E",
    addons: [{ id: "camel", label: "Camel up the first section", price: 400, per: "person" }, { id: "blanket", label: "Blanket hire for the summit", price: 50, per: "person" }] },
  { id: "sharm-peace-cycle", open: false, country: "EG", city: "Sharm El Sheikh", type: "cycling", title: "Peace Road coastal e-bike", price: 750, cur: "EGP", hours: 3, level: "Easy", minAge: 12, group: 10, slots: ["07:00", "16:00"], season: "Oct – May", pop: 60,
    blurb: "Ride the cycle lane along Peace Road from Naama Bay to Soho Square, with a stop at the Sharks Bay viewpoint.",
    includes: ["E-bike and helmet", "Guide", "Water"], meet: "Naama Bay promenade, Ghazala Gardens entrance", coords: "27.9140° N, 34.3300° E",
    addons: [] },
  { id: "sharm-naama-gym", open: false, country: "EG", city: "Sharm El Sheikh", type: "gym", title: "Naama Bay gym day pass", price: 450, cur: "EGP", hours: 12, level: "Easy", minAge: 16, group: 4, slots: ["06:00", "12:00", "18:00"], season: "All year", pop: 50,
    blurb: "A day of access to a gym in Naama Bay with free weights, a functional area and an outdoor pool.",
    includes: ["Gym floor access", "Towel and locker", "Pool"], meet: "Naama Bay, King of Bahrain St, gym reception", coords: "27.9150° N, 34.3260° E",
    addons: [{ id: "class", label: "Add one group class", price: 150, per: "person" }] },
];
// Every listing gets an add-ons list, empty or not, so nothing downstream has to guard for a missing one.
for (const a of ACTIVITIES) a.addons ||= [];

// Photos from Wikimedia Commons, under the licences shown. "note" marks a photo not taken at the activity's own location.
const PHOTOS = {"aswan-cataract-tea": {"by": "Sigurd Gartmann", "lic": "CC BY-SA 2.0", "url": "https://commons.wikimedia.org/wiki/File:Old_Cataract_Hotel,_Aswan-2365535038.jpg", "w": 800, "h": 529}, "aswan-sunset-felucca": {"by": "Jorge L\u00e1scar", "lic": "CC BY 2.0", "url": "https://commons.wikimedia.org/wiki/File:Feluccas_and_The_Nile_at_sunset_(14284288808).jpg", "w": 800, "h": 531}, "aswan-highdam-philae": {"by": "Vyacheslav Argenberg", "lic": "CC BY 4.0", "url": "https://commons.wikimedia.org/wiki/File:The_Temple_of_Isis_from_Philae,_Lake_Nasser,_Egypt.jpg", "w": 800, "h": 533}, "aswan-nubian-village": {"by": "Hana Abdulla", "lic": "CC BY-SA 4.0", "url": "https://commons.wikimedia.org/wiki/File:Camels_in_Nubian_Village.jpg", "w": 800, "h": 500}, "aswan-elephantine-kayak": {"by": "Hananelmahmoudy123", "lic": "CC BY-SA 4.0", "url": "https://commons.wikimedia.org/wiki/File:%D8%B1%D9%8A%D8%A7%D8%B6%D8%A9_%D8%A7%D9%84%D9%83%D9%8A%D8%A7%D9%83.jpg", "w": 800, "h": 533}, "aswan-cataract-kayak": {"by": "David Broad", "lic": "CC BY 3.0", "url": "https://commons.wikimedia.org/wiki/File:First_cataract_of_the_Nile_-_going_upriver_through_the_rocks_-_panoramio.jpg", "w": 800, "h": 473}, "aswan-westbank-sandboard": {"by": "Gildas Guionnet", "lic": "CC BY-SA 4.0", "url": "https://commons.wikimedia.org/wiki/File:Sand_dunes_on_the_West_bank_of_the_Nile,_North_of_Aswan_Botanical_Garden.jpg", "w": 800, "h": 533}, "aswan-gym": {"by": "Nenad Stojkovic", "lic": "CC BY 2.0", "url": "https://commons.wikimedia.org/wiki/File:Attractive_man_lifting_dumbbell_weight_for_exercise_in_fitness_gym.jpg", "note": "not the venue", "w": 668, "h": 1000}, "sharm-rasmo-snorkel": {"by": "Fanny S Forsdik", "lic": "CC BY-SA 3.0", "url": "https://commons.wikimedia.org/wiki/File:Hurghada_snorkelling_-_Egypt_-_panoramio.jpg", "note": "taken near Hurghada", "w": 800, "h": 533}, "sharm-try-dive": {"by": "Derek Keats", "lic": "CC BY 2.0", "url": "https://commons.wikimedia.org/wiki/File:Coral,_fish_and_one_diver_(6165872709).jpg", "note": "taken at another Red Sea reef", "w": 800, "h": 600}, "sharm-nabq-kayak": {"by": "Hatem Moushir", "lic": "CC BY-SA 4.0", "url": "https://commons.wikimedia.org/wiki/File:Nabq_Protected_Area_,_photo_by_Hatem_Moushir_17.jpg", "w": 800, "h": 600}, "sharm-desert-sandboard": {"by": "Diego Delso", "lic": "CC BY-SA 4.0", "url": "https://commons.wikimedia.org/wiki/File:Sandboarding_en_el_valle_de_la_Muerte,_Chile,_2016-02-05,_DD_28.JPG", "note": "taken in Chile", "w": 800, "h": 533}, "sharm-sinai-hike": {"by": "Sara Nabih", "lic": "CC BY-SA 4.0", "url": "https://commons.wikimedia.org/wiki/File:Sunrise_from_the_summit_of_Mount_Sinai_or_Gabal_Musa.jpg", "w": 800, "h": 600}, "sharm-peace-cycle": {"by": "Marc Ryckaert", "lic": "CC BY 3.0", "url": "https://commons.wikimedia.org/wiki/File:Naama_Bay_Promenade_R01.jpg", "w": 800, "h": 531}, "sharm-naama-gym": {"by": "R. Henrik Nilsson", "lic": "CC BY 4.0", "url": "https://commons.wikimedia.org/wiki/File:Health_club_in_Gothenburg_Sweden_in_March_2025.jpg", "note": "not the venue", "w": 800, "h": 600}};
