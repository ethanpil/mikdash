// Keys, gestures and buttons per device: the single source for the Help page and README's controls section (keep README
// in step). Matches the player's input (src/player/input.js) and the interface's own keys (src/ui/app.js).
import { h } from './dom.js';
import { t, N } from './i18n/index.js';

export const DEVICES = [
  { id: 'touch', label: N('Phone or tablet') },
  { id: 'mouse', label: N('Mouse and keyboard') },
  { id: 'pad', label: N('Gamepad') },
  { id: 'sr', label: N('Screen reader') },
];

/** the few things to know, per device: [icon, text] */
export const ESSENTIALS = {
  touch: [['walk', N('Left thumb: walk. Right thumb: look round.')], ['go', N('Or tap the ground to walk there.')], ['person', N('Tap a person or a thing to learn about it.')]],
  mouse: [['go', N('Click the ground to walk there.')], ['touch', N('Drag with the mouse to look round.')], ['person', N('Click a person or a thing to learn about it.')]],
  pad: [['go', N('Left stick to walk, right stick to look.')], ['person', N('X tells you about what is in front of you.')], ['menu', N('The menu button opens the panel.')]],
  sr: [['menu', N('Tab reaches the main buttons and what is on the panel.')], ['go', N('Choose Explore, then Places to go, to be taken to a place.')], ['person', N('E tells you what is in front of you.')]],
};

/** the full list for a device, in groups: [{ title, rows: [keys[], text] }] */
export const CONTROLS = {
  touch: [
    { title: N('Moving'), rows: [
      [[N('Left thumb')], N('on the stick: walk; push further to run')],
      [[N('Right thumb')], N('drag: look round')],
      [[N('Two fingers')], N('a tap: run faster still, and back')],
      [[N('Tap')], N('the ground: walk there; tap elsewhere to change your mind')],
      [[N('Thumb stick')], N('to do without it: Settings, Thumb stick')],
    ] },
    { title: N('On a tour'), rows: [[[N('Drone view')], N('follow the action from the air')], [[N('Stroke down')], N('on the card’s head: make it small; up: large again')], [[N('Speed')], N('watch it up to eight times as fast; you walk as much faster')]] },
    { title: N('On the map'), rows: [[[N('Pinch')], N('zoom')], [[N('Double tap')], N('one step closer; with two fingers, one tap back')], [[N('Tap')], N('a place: walk there, or go now')], [[N('Bird’s-eye')], N('look down on the Temple from above')]] },
  ],
  mouse: [
    { title: N('Moving'), rows: [
      [[N('Click')], N('the ground: walk there')],
      [[N('Drag')], N('look round')],
      [['W', 'A', 'S', 'D'], N('or the arrow keys: walk and turn (this also stops a walk)')],
      [['Shift'], N('hold to run; with ← or → (or A, D), step sideways')],
      [['F'], N('bird’s-eye view, and back to walking')],
      [['Space', 'C'], N('higher, lower (bird’s-eye)')],
    ] },
    { title: N('Panels'), rows: [
      [['Esc'], N('back, then close')],
      [['I'], N('Explore')], [['N'], N('Now')], [['M'], N('Map')], [['G'], N('Settings')],
      [['/'], N('search (also Ctrl K)')], [['T'], N('exact time')], [['P'], N('stop the clock, or let it run')], [['<', '>'], N('slower, faster: up to eight times (and you walk as much faster)')], [['?'], N('this page')],
    ] },
    { title: N('On a tour'), rows: [[['Space'], N('pause, or go on')], [['N', 'B'], N('the next stop, the stop before')], [['V'], N('drone view, and back to standing there')], [['H'], N('the words folded into one line, and back')], [['M'], N('the tour’s map: keep it in view, or not')], [[N('Drag')], N('the card by its head: put it where you like')]] },
    { title: N('Learning'), rows: [[[N('Click')], N('a person or a thing')], [['E'], N('what is at the pointer, or in front of you')]] },
    { title: N('On the map'), rows: [[[N('Drag')], N('move it; the wheel, a double click, or + and − zoom; 0 shows all')], [[N('Click')], N('a place; Enter goes there')]] },
  ],
  pad: [
    { title: N('Moving'), rows: [[[N('Left stick')], N('walk')], [[N('Right stick')], N('look')], [['LT'], N('hold to run')], [['Y'], N('bird’s-eye view, and back')], [['A', 'B'], N('higher, lower (bird’s-eye)')]] },
    { title: N('Panels'), rows: [[['☰'], N('open or close')], [[N('View')], N('the map')], [['LB', 'RB'], N('the button before, the next one')], [['A'], N('choose')], [['B'], N('back, then close')]] },
    { title: N('Learning'), rows: [[['X'], N('what is in front of you')]] },
  ],
  sr: [
    { title: N('Finding your way'), rows: [
      [['Tab'], N('the place you are in, the speed, the menu and its buttons, then the open panel')],
      [['Esc'], N('back, then close')], [['/'], N('search')],
    ] },
    { title: N('Learning'), rows: [[['E'], N('hear what is in front of you; Enter opens it')], [[N('Near you')], N('in Explore: everyone and everything close by')]] },
    { title: N('Tours'), rows: [[[N('Guided tours')], N('each stop is read out; Next, Back and Pause are buttons')], [[N('Drone view')], N('on a tour’s card: the view follows the action from the air')]] },
  ],
};

/** the full list for a device as a block of grouped rows */
export function controlsEl(device) {
  return h('div.mk-keys', (CONTROLS[device] || CONTROLS.mouse).map((g) => h('div.mk-keys__group',
    h('h4.mk-h', t(g.title)),
    h('dl.mk-keys__l', g.rows.map(([keys, text]) => h('div.mk-keys__row', h('dt', keys.map((k) => h('span.mk-kbd', t(k)))), h('dd', t(text))))))));
}
