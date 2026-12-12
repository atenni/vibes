// Resource nodes: the things workers gather from.
//
// Design note: the *placement* of resources is as much a design tool as
// their amounts. AoE-style maps combine two ideas:
//
// - **Fair start.** Every player gets the same guaranteed bundle near home
//   (a woodline, some food, a little stone and gold), so nobody loses to a
//   bad spawn. Map variety comes from the layout around it, not the totals.
// - **Contested extras.** Richer deposits sit between players. Taking them
//   means walking further from safety, a risk-reward trade-off that forces
//   players to interact. In Wombattle the billabong in the centre is the
//   main contested resource, ringed by extra junk and shinies.
//
// Amounts set how long a node lasts, and so how often workers must move on
// to a new one. Small amounts mean more walking (a hidden economic tax) and
// more decisions about where to build drop-off points.

/**
 * @typedef {object} ResourceNodeDef
 * @property {string} name
 * @property {string} gives   Resource key from RESOURCES.
 * @property {number} amount  How much the node holds when full.
 */

/** @type {Record<string, ResourceNodeDef>} */
export const RESOURCE_NODES = {
  // Gum trees come in forests, so sticks are plentiful but each tree is
  // small: workers keep chopping their way into the woodline.
  gum: { name: "Gum tree", gives: "sticks", amount: 100 },
  // A rotting log full of grubs: the early, close-to-home food source.
  grubLog: { name: "Grub log", gives: "grubs", amount: 150 },
  // A heap of tins and car parts from the abandoned town.
  junk: { name: "Junk pile", gives: "tin", amount: 300 },
  // Bottle caps and blue bits: rare, valuable, and a nod to bowerbirds.
  caps: { name: "Shinies", gives: "shinies", amount: 250 },
};
