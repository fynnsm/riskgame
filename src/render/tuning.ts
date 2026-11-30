import type { TourPlace } from '../content/schema.ts';

/**
 * Every duration and amount of the 3D presentation (B0.9). Nothing here changes a rule
 * of the game; those numbers live in src/core/balance.ts.
 */
export const TUNING = {
  city: {
    /**
     * Blocks from the centre to the edge of the city, per quality step 0, 1, 2 (N1).
     * A smaller city is the main lever on the number of triangles.
     */
    reach: [4, 5, 7],
    /** Street lamps and shadow patches only stand within this many blocks of the centre, per step. */
    detailReach: [2, 3, 7],
    cars: 26,
  },

  tower: {
    /** Seconds a new floor takes to settle. */
    dropSeconds: 0.45,
    /** P-72: the ledge under the first floor of a phase of the project, in metres. */
    sectionLedge: { overhang: 0.5, height: 0.2 },
    /** Height at which the next module hangs above the tower. */
    hangHeight: 3.4,
    /** Rotation in radians at full wobble. */
    wobbleAmplitude: 0.02,
    collapseGravity: 15,
    collapseMaxSeconds: 12,
    /** Delay between one floor starting to fall and the one below it (G-45). */
    collapseStagger: 0.12,
    /** After landing, the new floor gives way a little and comes back (G-41). */
    bounceSeconds: 0.25,
    dustSeconds: 0.5,
    /** How fast the lean follows a change of the gauges; no jumping between states (G-43). */
    tiltEaseRate: 5,
    roofSeconds: 0.6,
    shakeSeconds: 0.6,
    shakeAmplitude: 0.35,
  },

  /** B2: haze towards the edge of the city, as distance from the camera along its line of sight. */
  haze: { cameraDistance: 200, near: 236, far: 372 },

  /** B2: share of windows that glow at night. */
  litWindowShare: 0.4,

  camera: {
    /** Higher is snappier; share of the remaining way covered per second, as a rate. */
    easeRate: 4,
    /** How fast light and sky change when the time of day does. */
    lightEaseRate: 1.6,
  },

  quality: {
    /** A sample this long decides whether the quality step drops (N-203). */
    sampleSeconds: 3,
    minFps: 28,
    /** A frame slower than this is followed by a pause of the same length, at most the second value. */
    /** Longest step of the scene's clock for one frame. */
    maxFrameSeconds: 0.5,
    slowFrameMs: 50,
    maxBreatherMs: 250,
    /** Pixel ratio is capped here (N-205). */
    maxPixelRatio: 2,
    shadowMapSize: 2048,
  },

  /** B3: one shared signal for all crossings keeps vehicles from driving into each other. */
  traffic: {
    greenSeconds: 7,
    allRedSeconds: 1,
    laneOffset: 0.95,
    /** Distance of the stop line from the centre of a crossing. */
    stopBefore: 2.4,
    minGap: 1.2,
    braking: 7,
    acceleration: 4,
    perLane: 2,
    /** Longest step the traffic rules are walked in; longer frames are split. */
    maxStepSeconds: 0.05,
    cruise: { auto: 5, lieferwagen: 4.2, bus: 3.6, tram: 3.8 },
  },

  /** B0.5: no animation holds up the player longer than this, and each can be skipped. */
  /** P-72: the project. On a phone the text folds away this long when a phase ends. */
  project: { resultGlimpseSeconds: 2.4 },

  sequence: {
    maxSeconds: 4,
    floorSetSeconds: 1.2,
    /** N2: the first star follows the banner at once; all three are there within two seconds. */
    firstStarSeconds: 0.4,
    starIntervalSeconds: 0.5,
    celebrationSeconds: 3.1,
    /** The camera swings past the building and back in this time. */
    panSeconds: 1.6,
    transitionMs: 200,
  },

  /** N3: the floodlights of a building site at night. */
  site: { lightIntensity: 26, lightReach: 30, lightDecay: 1 },

  /** N2: three clearly visible bursts over a building passed with three stars. */
  firework: {
    bursts: 3,
    sparksPerBurst: 40,
    firstAt: 0.3,
    every: 0.6,
    lifeSeconds: 1.3,
    repeatSeconds: 1.9,
    radius: 4.6,
    sparkSize: 0.6,
    /** Room the camera leaves above the roof while the celebration plays. */
    headroom: 7,
  },

  /** B5: the closing view after all five levels. */
  finale: {
    /** The camera flies past the five buildings in this time. */
    flightSeconds: 9,
    /** Evening turns into night halfway through this time. */
    duskSeconds: 10,
    /** N2: the plane with the banner crosses the picture in this time, at this height, over this distance. */
    bannerSeconds: 6,
    bannerHeight: 15,
    bannerRange: 70,
  },

  /** P-78: the slab with crates on top of the building. */
  slab: {
    /** Edge of one of its nine fields, the gap between two, and how thick the slab is. */
    field: 1.5,
    joint: 0.1,
    thickness: 0.22,
    /** How far it floats above the top floor, so that its tilt is seen. */
    lift: 0.5,
    /** The tilt at full strain, in radians, and how much it trembles per step of strain. */
    maxTilt: 0.13,
    tremble: 0.007,
    crate: 0.42,
    /**
     * Where the crates of a field stand (x, z from its middle), four to a layer, and where its
     * button lies (at the front, between the two front crates). Chosen so that on a phone no
     * two buttons of the slab come closer than 19 pixels, crates of neighbouring fields and a
     * lifted crate included: a crate must never cover the button of a field (P-76).
     */
    crateSpots: [
      [-0.5, -0.25],
      [0.25, -0.25],
      [-0.5, 0.5],
      [0.5, 0.5],
    ],
    fieldButton: 0.55,
    /** K-05: how far outside an edge its words stand, and how high above the slab its note. */
    labelGap: 0.42,
    noteLift: 0.9,
    /** P-158: how long a crate waits on its old field in the review, and how long it slides. */
    slideDelay: 0.9,
    slideSeconds: 1.1,
    /** What the camera shows of the scene while the slab is played on. */
    viewSpan: 8.4,
    viewSpanUpright: 7.2,
  },
  /** P-79: building plots on the building. */
  plot: {
    /** What the camera shows while they are played on, and how far below the top it looks. */
    viewSpan: 9.5,
    lift: -1,
    /** Storm clouds hang lower than in a level, so the close camera still shows them. */
    cloudHeight: 3.4,
  },
  /** P-81: the annex in front of the tower. Size of a part, the step from part to part, where it stands (left of the street lamp). */
  annex: { block: 1.2, pitch: 1.28, x: -0.9, z: 4.3, viewSpan: 8.6 },
  /** P-80: signs on the building. The camera shows three floors from the top. */
  sign: { viewSpan: 8.5, lift: -2 },
  /** M-15: the site tour. Where each place lies on the plot, and how the drone flies. */
  tour: {
    /** What an upright window shows of the plot while places on the rings are picked (P-75). */
    viewSpanUpright: 11,
    liftUpright: 1.2,
    spots: {
      lager: { x: -3.2, z: 2.3 },
      kran: { x: -3.3, z: -3.2 },
      container: { x: 3.3, z: -3.3 },
      geruest: { x: 0, z: -3.7 },
      zufahrt: { x: 0, z: 4.0 },
      baubuero: { x: 3.6, z: -0.2 },
      team: { x: 3.4, z: 3.0 },
      material: { x: -3.7, z: -0.5 },
      nachbarn: { x: -1.9, z: 3.9 },
      technik: { x: 1.9, z: 3.8 },
    } satisfies Record<TourPlace, { x: number; z: number }>,
    /** P-75: radius of the inner and the outer ring the places of a phase's game stand on. */
    ringRadius: [3.3, 4.4],
    /** The pin floats this high above its place. */
    pinHeight: 2.3,
    /** One round of the drone over the site, and where it flies. */
    lapSeconds: 4.5,
    lapRadius: 4.9,
    droneHeight: 4.4,
    /** Where the drone waits while no place is open: beside the module that hangs in the middle. */
    rest: { x: 2.6, z: 2.6 },
    /** How fast the drone follows the place that is open. */
    followRate: 2.2,
  },

  /** M-28: an event in the picture. */
  event: {
    /** The scene of an event that happens: at most two seconds, and it never blocks a click. */
    strikeSeconds: 1.8,
    /** An event that passes by takes this long to leave the picture. */
    leaveSeconds: 1.4,
    /** Where the thing that announces the event stands on the plot. */
    spot: { x: 4.5, z: -0.7 },
    /** Storm clouds hang this far above the top floor. */
    cloudHeight: 5.2,
    rainDrops: 14,
  },

  /** B5: the start page drifts slowly along the row of lots. */
  start: { driftSeconds: 46, driftDistance: 10 },

  /** B3: purely decorative life, per quality step 0, 1, 2. */
  decoration: {
    clouds: [6, 8, 10],
    /** Clouds fade out near the building in focus, so they never cover it. */
    cloud: { hideWithin: 13, fullBeyond: 22, heights: [17, 23], speed: 0.55, range: 150 },
    plane: { clearance: 24, spread: 22, height: 27, seconds: 16, range: 190 },
    shadowOpacity: 0.14,
    planeEverySeconds: { min: 20, max: 40 },
    birds: 7,
    pedestrians: 24,
    chimneys: 8,
  },

  /** B0: limits measured against docs/PERFORMANCE.md. */
  budget: {
    drawCallFactor: 1.5,
    /** N1: most triangles a scene may draw, per quality step 0, 1, 2. Step 2 is for strong devices and has no limit. */
    triangles: [80_000, 150_000, null],
    extraTransferKb: 80,
    minFps: 30,
  },
} as const;
