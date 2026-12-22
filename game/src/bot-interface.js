// bot-interface.js — the bot interface and the built-in reference bots.
//
// THE BOT INTERFACE
// -----------------
// A bot is a plain JavaScript object with a `bid(view)` function:
//
//   const myBot = {
//     id: 'my-bot',            // stable id used in duel logs
//     name: 'My Bot',          // shown in the arena
//     blurb: 'How it plays.',  // one line for the developer page
//     bid(view) {
//       // view = {
//       //   orderIndex,  // 0..29 within this pass
//       //   ordersLeft,  // orders remaining including this one
//       //   size,        // capacity units this order needs (1..5)
//       //   ceiling,     // price ceiling in points (8..28)
//       //   cost,        // your cost: 3 * size
//       //   capacityLeft,// your remaining capacity (starts at 24)
//       //   seat,        // 'A' or 'B' — Seat A wins equal bids
//       //   pass,        // 1 or 2 (seats swap for pass 2)
//       //   rand,        // seeded () => [0,1), for deterministic jitter
//       // }
//       // Return a whole-number bid above view.cost and not above
//       // view.ceiling, or null to pass. Anything else is an invalid bid
//       // and simply cannot win the order.
//       return view.cost + 1;
//     },
//   };
//
// To add a bot, write an object like that and push it into BUILT_IN_BOTS
// below (or call registerBot). Bots must be deterministic: use view.rand,
// never Math.random, so a seed always replays to the same duel log.

/** Clamp a wished-for bid into the valid window, or pass if there is none. */
export function validBidOrPass(wished, view) {
  if (view.capacityLeft < view.size) return null;
  const bid = Math.round(wished);
  if (bid <= view.cost) return view.cost + 1 <= view.ceiling ? view.cost + 1 : null;
  if (bid > view.ceiling) return view.ceiling > view.cost ? view.ceiling : null;
  return bid;
}

/** Ember Sprint — bids a hair above cost to win volume early. */
export const emberSprintBot = {
  id: 'ember-sprint',
  name: 'Ember Sprint',
  blurb: 'Bids cost + 1 on small orders, cost + 2 on big ones. Wins volume, thin margin.',
  bid(view) {
    if (view.ordersLeft <= 4 && view.capacityLeft > 8) return validBidOrPass(view.cost + 1, view);
    return validBidOrPass(view.cost + (view.size >= 4 ? 2 : 1), view);
  },
};

/** Ledger Marge — bids for margin: a fat slice of the ceiling or nothing. */
export const ledgerMargeBot = {
  id: 'ledger-marge',
  name: 'Ledger Marge',
  blurb: 'Asks cost + 65% of the headroom; passes when the ceiling leaves under 4 points.',
  bid(view) {
    const headroom = view.ceiling - view.cost;
    if (headroom < 4) return null;
    return validBidOrPass(view.cost + Math.ceil(headroom * 0.65), view);
  },
};

/**
 * Tide Taktik, parameterised so the version comparison can pit v1 against v2.
 * It adapts to remaining capacity and orders left: rich in capacity it bids
 * low to spend it; poor, it holds out for margin.
 */
export function makeTideTaktikBot(version) {
  const aggression = version === 2 ? 0.72 : 0.5;
  return {
    id: `tide-taktik-v${version}`,
    name: `Tide Taktik v${version}`,
    blurb:
      version === 2
        ? 'v2: asks a bigger share of the headroom, still easing off when capacity is plentiful.'
        : 'v1: balances margin against capacity per remaining order.',
    bid(view) {
      const headroom = view.ceiling - view.cost;
      if (headroom < 2) return null;
      const capacityPerOrder = view.capacityLeft / view.ordersLeft;
      let share = aggression;
      if (capacityPerOrder > 1.6) share -= 0.22; // plenty of capacity: spend it
      if (capacityPerOrder < 0.7) share += 0.25; // scarce: hold out
      if (view.size >= 4 && headroom < 6) return null; // big order, thin pay
      if (view.seat === 'B') share -= 0.04; // Seat B loses ties: shave a little
      return validBidOrPass(view.cost + Math.max(1, Math.round(headroom * share)), view);
    },
  };
}

/** Dice Zufall-fix — seeded pseudo-random bids, replayable to the point. */
export const diceZufallBot = {
  id: 'dice-zufall-fix',
  name: 'Dice Zufall-fix',
  blurb: 'Bids cost + a seeded dice roll across the headroom; sometimes passes.',
  bid(view) {
    const headroom = view.ceiling - view.cost;
    if (headroom < 1) return null;
    const roll = view.rand();
    if (roll < 0.12) return null;
    return validBidOrPass(view.cost + 1 + Math.floor(view.rand() * headroom), view);
  },
};

/** Vault Keeper — hoards capacity for the richest ceilings only. */
export const vaultKeeperBot = {
  id: 'vault-keeper',
  name: 'Vault Keeper',
  blurb: 'Only bids when headroom is at least 8, then asks most of it.',
  bid(view) {
    const headroom = view.ceiling - view.cost;
    const late = view.ordersLeft <= 6;
    if (headroom < (late ? 4 : 8)) return null;
    return validBidOrPass(view.cost + Math.ceil(headroom * (late ? 0.45 : 0.8)), view);
  },
};

/** Every bot shipped with the arena; the leaderboard round-robins these. */
export const BUILT_IN_BOTS = [
  emberSprintBot,
  ledgerMargeBot,
  makeTideTaktikBot(1),
  makeTideTaktikBot(2),
  diceZufallBot,
  vaultKeeperBot,
];

/** Add your own bot object (see the interface above) to the arena. */
export function registerBot(bot) {
  if (!bot || typeof bot.bid !== 'function' || !bot.id || !bot.name) {
    throw new Error('registerBot: a bot needs id, name and a bid(view) function');
  }
  BUILT_IN_BOTS.push(bot);
  return bot;
}

/** Look a built-in bot up by the id recorded in a duel log. */
export function botById(id) {
  return BUILT_IN_BOTS.find((bot) => bot.id === id) || null;
}
