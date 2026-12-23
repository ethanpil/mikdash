// Yom Kippur and its eve: the High Priest's service from his first immersion until he goes home. Loaded, with its figures, only
// on a date that has one of its events (runtime.js; docs/decisions/festivals.md "Yom Kippur").
export default { id: 'yom-kippur', lays: true, load: () => import('./g9/yom-kippur.js') };
