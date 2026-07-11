/* =========================================================
   LEVELS.JS
   Plain data — no logic. Add a new level by pushing another
   object into LEVELS. Coordinates are world pixels (32px ~ 1 tile).

   Entity shapes:
   platform:  {x,y,w,h, type:'solid'|'moving'|'disappearing'|'elevator',
               move:{axis:'x'|'y', range, speed}   // for moving/elevator
               respawn:2.2                          // seconds, for disappearing
              }
   spike:     {x,y,w,h}
   coin:      {x,y}
   key:       {x,y,id}
   door:      {x,y,w,h,id}
   checkpoint:{x,y}
   enemy:     {x,y,type:'patrol'|'jumper'|'chaser', range, speed}
   powerup:   {x,y,type:'speed'|'shield'|'doublejump'}
   goal:      {x,y,w,h}
   ========================================================= */

const LEVELS = [

  // ---------------------------------------------------------
  {
    id: 1,
    name: "First Bounce",
    theme: "meadow",
    width: 2400, height: 720,
    gravity: 1500,
    killY: 680,
    playerStart: { x: 80, y: 500 },
    platforms: [
      { x: 0,    y: 600, w: 500,  h: 40, type: "solid" },
      { x: 560,  y: 600, w: 220,  h: 40, type: "solid" },
      { x: 860,  y: 520, w: 160,  h: 24, type: "solid" },
      { x: 1080, y: 600, w: 260,  h: 40, type: "solid" },
      { x: 1400, y: 600, w: 200,  h: 40, type: "solid" },
      { x: 1660, y: 520, w: 140,  h: 24, type: "solid" },
      { x: 1860, y: 600, w: 540,  h: 40, type: "solid" }
    ],
    spikes: [
      { x: 500, y: 660, w: 60, h: 20 },
      { x: 1340, y: 660, w: 60, h: 20 }
    ],
    coins: [
      { x: 150, y: 540 }, { x: 220, y: 540 }, { x: 290, y: 540 },
      { x: 600, y: 540 }, { x: 660, y: 540 },
      { x: 900, y: 460 }, { x: 930, y: 460 },
      { x: 1130, y: 540 }, { x: 1180, y: 540 }, { x: 1230, y: 540 },
      { x: 1440, y: 540 },
      { x: 1690, y: 460 },
      { x: 1920, y: 540 }, { x: 1970, y: 540 }, { x: 2020, y: 540 }
    ],
    keys: [],
    doors: [],
    checkpoints: [ { x: 900, y: 480 }, { x: 1440, y: 480 } ],
    enemies: [
      { x: 1150, y: 566, type: "patrol", range: 140, speed: 60 }
    ],
    powerups: [],
    goal: { x: 2280, y: 530, w: 60, h: 70 }
  },

  // ---------------------------------------------------------
  {
    id: 2,
    name: "Spring Yard",
    theme: "meadow",
    width: 2800, height: 760,
    gravity: 1550,
    killY: 720,
    playerStart: { x: 80, y: 500 },
    platforms: [
      { x: 0,    y: 600, w: 340, h: 40, type: "solid" },
      { x: 420,  y: 600, w: 160, h: 40, type: "disappearing", respawn: 2.4 },
      { x: 640,  y: 600, w: 160, h: 40, type: "solid" },
      { x: 860,  y: 500, w: 140, h: 24, type: "moving", move:{axis:'x', range:180, speed:80} },
      { x: 1180, y: 600, w: 220, h: 40, type: "solid" },
      { x: 1480, y: 600, w: 120, h: 40, type: "disappearing", respawn: 2.0 },
      { x: 1660, y: 600, w: 120, h: 40, type: "disappearing", respawn: 2.0 },
      { x: 1840, y: 600, w: 260, h: 40, type: "solid" },
      { x: 2180, y: 460, w: 40,  h: 220, type: "elevator", move:{axis:'y', range:160, speed:70} },
      { x: 2320, y: 600, w: 480, h: 40, type: "solid" }
    ],
    spikes: [
      { x: 340, y: 660, w: 80, h: 20 },
      { x: 800, y: 660, w: 60, h: 20 },
      { x: 1400, y: 660, w: 80, h: 20 },
      { x: 2100, y: 660, w: 80, h: 20 }
    ],
    coins: [
      { x: 150, y: 540 }, { x: 200, y: 540 },
      { x: 460, y: 540 },
      { x: 900, y: 440 }, { x: 950, y: 420 },
      { x: 1230, y: 540 }, { x: 1280, y: 540 }, { x: 1330, y: 540 },
      { x: 1520, y: 540 }, { x: 1700, y: 540 },
      { x: 1900, y: 540 }, { x: 1950, y: 540 }, { x: 2000, y: 540 },
      { x: 2380, y: 540 }, { x: 2430, y: 540 }, { x: 2480, y: 540 }
    ],
    keys: [ { x: 1900, y: 540, id: "gate1" } ],
    doors: [ { x: 2320, y: 480, w: 30, h: 120, id: "gate1" } ],
    checkpoints: [ { x: 1180, y: 480 }, { x: 1840, y: 480 } ],
    enemies: [
      { x: 1250, y: 566, type: "patrol", range: 160, speed: 70 },
      { x: 2000, y: 566, type: "jumper", range: 0, speed: 260 }
    ],
    powerups: [ { x: 640, y: 550, type: "doublejump" } ],
    goal: { x: 2720, y: 530, w: 60, h: 70 }
  },

  // ---------------------------------------------------------
  {
    id: 3,
    name: "Rooftop Rush",
    theme: "dusk",
    width: 3000, height: 800,
    gravity: 1600,
    killY: 760,
    playerStart: { x: 80, y: 480 },
    platforms: [
      { x: 0,    y: 600, w: 260, h: 40, type: "solid" },
      { x: 340,  y: 540, w: 40,  h: 260, type: "elevator", move:{axis:'y', range:200, speed:90} },
      { x: 460,  y: 600, w: 180, h: 40, type: "solid" },
      { x: 720,  y: 520, w: 150, h: 24, type: "moving", move:{axis:'x', range:220, speed:100} },
      { x: 1020, y: 600, w: 120, h: 40, type: "disappearing", respawn: 1.8 },
      { x: 1180, y: 560, w: 120, h: 40, type: "disappearing", respawn: 1.8 },
      { x: 1340, y: 520, w: 120, h: 40, type: "disappearing", respawn: 1.8 },
      { x: 1560, y: 600, w: 220, h: 40, type: "solid" },
      { x: 1880, y: 480, w: 150, h: 24, type: "moving", move:{axis:'y', range:140, speed:110} },
      { x: 2140, y: 600, w: 200, h: 40, type: "solid" },
      { x: 2440, y: 540, w: 40,  h: 220, type: "elevator", move:{axis:'y', range:180, speed:120} },
      { x: 2560, y: 600, w: 440, h: 40, type: "solid" }
    ],
    spikes: [
      { x: 260, y: 660, w: 80, h: 20 },
      { x: 640, y: 660, w: 80, h: 20 },
      { x: 1780, y: 660, w: 100, h: 20 },
      { x: 2340, y: 660, w: 100, h: 20 }
    ],
    coins: [
      { x: 150, y: 540 },
      { x: 500, y: 540 }, { x: 550, y: 540 },
      { x: 760, y: 460 }, { x: 820, y: 460 },
      { x: 1050, y: 540 }, { x: 1210, y: 500 }, { x: 1370, y: 460 },
      { x: 1620, y: 540 }, { x: 1670, y: 540 }, { x: 1720, y: 540 },
      { x: 1940, y: 420 }, { x: 1940, y: 380 },
      { x: 2190, y: 540 }, { x: 2240, y: 540 },
      { x: 2620, y: 540 }, { x: 2670, y: 540 }, { x: 2720, y: 540 }, { x: 2770, y: 540 }
    ],
    keys: [ { x: 2240, y: 540, id: "gate2" } ],
    doors: [ { x: 2560, y: 460, w: 30, h: 140, id: "gate2" } ],
    checkpoints: [ { x: 1560, y: 480 }, { x: 2140, y: 480 } ],
    enemies: [
      { x: 520, y: 566, type: "patrol", range: 100, speed: 80 },
      { x: 1650, y: 566, type: "patrol", range: 180, speed: 90 },
      { x: 2650, y: 566, type: "chaser", range: 320, speed: 130 }
    ],
    powerups: [ { x: 1030, y: 550, type: "shield" }, { x: 2160, y: 550, type: "speed" } ],
    goal: { x: 2920, y: 530, w: 60, h: 70 }
  }

];

/* Theme color sets used by the renderer for animated backgrounds */
const THEMES = {
  meadow: {
    sky: ["#8fd8f2", "#eaf7ff"],
    hills: "#5ec26a",
    hillsDark: "#4aa958",
    accentCloud: "#ffffff"
  },
  dusk: {
    sky: ["#3a5a8f", "#f2a65a"],
    hills: "#2b3a5e",
    hillsDark: "#1b2a4a",
    accentCloud: "#ffe3c2"
  }
};
