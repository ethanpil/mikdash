// Written by tools/bake/sounds.py: the recorded sounds of public/assets/audio/ (seconds). A loop: any `len` seconds from
// `start` on repeat without a seam; one-shots: takes [start, duration] in the file, `sets` of takes by kind.
export const RECORDINGS = {
  "wind": {"start": 0.2, "len": 24},
  "crowd-court": {"start": 0.2, "len": 30},
  "crowd-far": {"start": 0.2, "len": 25},
  "insects": {"start": 0.2, "len": 20},
  "sparrows": {"start": 0.2, "len": 24},
  "fire": {"start": 0.2, "len": 22},
  "campfire": {"start": 0.2, "len": 16},
  "water": {"start": 0.2, "len": 16},
  "songbird": {"takes": [[0.1, 4.7], [5.0, 3.1], [8.3, 2.85], [11.35, 2.6], [14.15, 3.75], [18.1, 3.25]]},
  "dove": {"takes": [[0.1, 0.83], [1.13, 0.8], [2.13, 0.75], [3.08, 0.75], [4.03, 0.75]]},
  "swift": {"takes": [[0.1, 4.75], [5.05, 3.0], [8.25, 3.6], [12.05, 4.2]]},
  "sheep": {"takes": [[0.1, 1.3], [1.6, 1.4], [3.2, 1.15], [4.55, 1.65], [6.4, 0.65], [7.25, 0.92], [8.37, 1.25], [9.82, 1.2]], "sets": {"lamb": [0, 1, 2, 3, 4, 5], "ram": [6, 7]}}
};
