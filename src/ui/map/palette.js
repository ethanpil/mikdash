// The map's colours for the light and the dark theme. ink(a): lines; tone(a): stone fills; gold(a): what is holy or
// marked; shade(a): hollows. The "live now" gold and the techelet of the visitor and the selection match the panel's.
const rgb = (r, g, b) => (a) => `rgba(${r},${g},${b},${a})`;
const THINGS = {
  stone: '#fffdf6', ramp: '#e2d3b2', altar1: '#cdb48c', altar2: '#dcc7a2', altar3: '#ead9b8', altar4: '#d9c39c', ash: '#b9b2a6', wood: '#a9794a', gold: '#e6b534', silver: '#d5dade', dark: '#4a3d2a', red: '#b8322a', fire: '#f08a24', water: '#7fa3cc', line: 'rgba(74,54,28,.6)',
};
const THINGS_DARK = {
  stone: '#d8cdb6', ramp: '#5d5138', altar1: '#5a4a32', altar2: '#6d5a3d', altar3: '#806b49', altar4: '#6a5739', ash: '#8b867c', wood: '#8a6540', gold: '#d9a92e', silver: '#aeb6bd', dark: '#0e0b07', red: '#d4564c', fire: '#f08a24', water: '#56779f', line: 'rgba(241,232,212,.5)',
};
const LIGHT = {
  dark: false, thing: THINGS, house: '#e2d6bf', road: '#fbf6ea', ink: (a) => `rgba(74,54,28,${Math.min(1, a * 0.95)})`, tone: (a) => `rgba(176,146,96,${a * 0.75})`, gold: rgb(178, 122, 14), shade: (a) => `rgba(110,88,52,${a * 0.42})`,
  floor: (z) => (z >= 21 ? '#fffefb' : z >= 13 ? '#fffaef' : z >= 5 ? '#fbf3e2' : '#f5ecd9'),
  ground: '#f1e9da', block: '#efdfbd', holy: '#ecd6a4', open: '#fbf3e2', curtain: 'rgba(150,60,70,.85)', altar: (a) => `rgba(150,112,68,${a * 0.8})`,
  wall: '#ad9670', wall2: '#c6b28c', gate: '#c08a1e', water: 'rgba(70,110,160,.8)', below: 'rgba(52,86,140,.85)',
  halo: 'rgba(255,253,247,.94)', text: '#211c14', text2: '#3d3427', live: '#7a5200', liveFill: [227, 163, 32], he: '#5a5043',
  me: '#1f5fae', meEdge: '#ffffff', meCone: [31, 95, 174], sel: '#1f5fae', selFill: [31, 95, 174], route: '#1f5fae', routeEdge: 'rgba(255,255,255,.9)', tag: 'rgba(255,253,247,.96)',
};
const DARK = {
  dark: true, thing: THINGS_DARK, house: '#2b261d', road: '#3a342a', ink: rgb(241, 232, 212), tone: rgb(214, 190, 145), gold: rgb(212, 166, 64), shade: rgb(0, 0, 0),
  floor: (z) => (z >= 21 ? 'rgba(232,206,152,.30)' : z >= 13 ? 'rgba(226,201,150,.23)' : z >= 5 ? 'rgba(214,190,145,.17)' : 'rgba(201,180,138,.10)'),
  ground: '#17140f', block: '#4a402e', holy: '#5a4b2f', open: '#3a3226', curtain: 'rgba(190,96,106,.85)', altar: (a) => `rgba(150,112,68,${a})`,
  wall: '#b5a582', wall2: '#8d8064', gate: '#d4a640', water: 'rgba(170,190,220,.8)', below: 'rgba(170,190,220,.75)',
  halo: 'rgba(14,12,9,.92)', text: '#fbf4e4', text2: '#e9dfc9', live: '#f6d58a', liveFill: [226, 184, 90], he: '#d9c79f',
  me: '#9cc4f5', meEdge: '#12100c', meCone: [156, 196, 245], sel: '#9cc4f5', selFill: [156, 196, 245], route: '#9cc4f5', routeEdge: 'rgba(10,8,5,.7)', tag: 'rgba(14,12,9,.85)',
};
export const palette = () => (document.documentElement.dataset.theme === 'dark' ? DARK : LIGHT);
