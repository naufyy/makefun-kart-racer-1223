// The eight racers of Lantern Bay and the six pickup items.
// Every name, colour and item here is original to this game.

export const RACERS = [
  { name: "YOU",    body: "#e83e2e", trim: "#ffd23e", helmet: "#fff3d6", skill: 1.0 },
  { name: "MOMO",   body: "#ff8fb2", trim: "#ffffff", helmet: "#ffe3ee", skill: 0.965 },
  { name: "CAPTAIN", body: "#2e6fe8", trim: "#bfe3ff", helmet: "#ffffff", skill: 0.985 },
  { name: "JUNIPER", body: "#2fae5f", trim: "#eaffd0", helmet: "#1d5c38", skill: 0.95 },
  { name: "VIOLET", body: "#8b4fe8", trim: "#ffd6ff", helmet: "#3d1d73", skill: 0.975 },
  { name: "SUNNY",  body: "#ffb020", trim: "#fff3c4", helmet: "#e86a2e", skill: 0.94 },
  { name: "TEAL",   body: "#14b8b0", trim: "#d2fffb", helmet: "#0b4f4a", skill: 0.955 },
  { name: "INKY",   body: "#333a4d", trim: "#ff5d5d", helmet: "#11141f", skill: 0.99 },
];

export const ITEMS = [
  { id: "boost",  name: "Lantern Boost", icon: "▲", color: "#ffb020",
    blurb: "A paper lantern flares and shoves you forward." },
  { id: "peel",   name: "Peel Slip",     icon: "◠", color: "#ffe23e",
    blurb: "Drop a glossy peel; whoever touches it spins once." },
  { id: "orb",    name: "Glow Orb",      icon: "●", color: "#ff7ad9",
    blurb: "A homing festival light that hunts the kart ahead." },
  { id: "shield", name: "Bubble Shield", icon: "○", color: "#7ad9ff",
    blurb: "A soap bubble that eats one hit for you." },
  { id: "magnet", name: "Harbour Magnet", icon: "∩", color: "#ff5d5d",
    blurb: "Pulls you onto the racing line and tows you faster." },
  { id: "moon",   name: "Moonflare",     icon: "★", color: "#fff3a8",
    blurb: "Eight seconds of moonlight: fast and untouchable." },
];

export function itemById(id) {
  return ITEMS.find(item => item.id === id) || ITEMS[0];
}

// Comeback weighting: trailing racers draw the strong items more often,
// the leader mostly draws peels. This is what makes last place dangerous.
export function drawItem(place, total, rand) {
  const back = total <= 1 ? 0 : (place - 1) / (total - 1); // 0 leader, 1 last
  const weights = ITEMS.map(item => {
    switch (item.id) {
      case "peel": return 3.2 - 2.2 * back;
      case "boost": return 1.2 + 2.4 * back;
      case "orb": return 0.8 + 2.0 * back;
      case "shield": return 1.6;
      case "magnet": return 0.7 + 1.8 * back;
      case "moon": return back > 0.55 ? 1.5 * back : 0.05;
      default: return 1;
    }
  });
  let sum = weights.reduce((a, b) => a + b, 0);
  let roll = rand() * sum;
  for (let i = 0; i < ITEMS.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return ITEMS[i].id;
  }
  return "boost";
}

// Grid slots: two columns behind the line, player starts sixth so the
// opening screenshot already has a field to chase.
export function gridSlot(place) {
  const row = Math.floor(place / 2);
  const col = place % 2 === 0 ? -0.48 : 0.48;
  return { back: (row + 1) * 1400, offset: col };
}
