// duel-engine.js — the sealed-bid delivery duel, exactly as the brief lays it out.
//
// Rules implemented here (and shown on screen, word for word in spirit):
//   * A duel is 30 delivery orders. Each order needs 1..5 capacity units and
//     carries a price ceiling of 8..28 points.
//   * Each bot starts each playing with 24 capacity units.
//   * On every order both bots see the order size, the price ceiling and their
//     own remaining capacity, and hand in one hidden whole-number bid, or pass.
//   * A bid is valid only above the bot's cost (3 points per capacity unit),
//     not above the ceiling, and only with enough capacity left.
//   * The lowest valid bid wins the order. On equal bids the fixed seat
//     priority decides: Seat A (the left lantern) wins ties, in both playings.
//   * An order with no valid bid goes to nobody.
//   * The winner spends the capacity and earns its own bid minus its cost.
//   * The same 30 orders are played twice with the seats swapped, each bot
//     starting again with 24 units. The higher total score wins the duel;
//     equal totals are a draw.
//
// Everything is a pure function of (seed, botA, botB): the same seed and the
// same two bots always produce exactly the same duel log, byte for byte.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_SEAT = 'A'; // fixed seat priority: Seat A wins equal bids

/** mulberry32: a tiny deterministic PRNG; the only randomness in the arena. */
export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 30 delivery orders a seed deals: size 1..5, ceiling 8..28. */
export function ordersForSeed(seed) {
  const rand = seededRandom(seed * 2654435761);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i += 1) {
    orders.push({
      index: i,
      size: 1 + Math.floor(rand() * 5),
      ceiling: 8 + Math.floor(rand() * 21),
    });
  }
  return orders;
}

/** Why a bid counts or not; `null` means the bid is valid. */
export function bidProblem(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return 'passed';
  if (!Number.isInteger(bid)) return 'bid is not a whole number';
  const cost = COST_PER_UNIT * order.size;
  if (capacityLeft < order.size) return `needs ${order.size} capacity, only ${capacityLeft} left`;
  if (bid <= cost) return `bid ${bid} is not above cost ${cost}`;
  if (bid > order.ceiling) return `bid ${bid} is above ceiling ${order.ceiling}`;
  return null;
}

/**
 * Play one pass over the 30 orders. `seatBots` is { A, B } of bot objects;
 * each bot is asked through the bot interface (see bot-interface.js) with only
 * what it may see: the order, its own capacity, and its seat.
 */
export function playOnePass(orders, seatBots, seed, passNumber) {
  const capacity = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const rows = [];
  for (const order of orders) {
    const bids = {};
    const problems = {};
    for (const seat of ['A', 'B']) {
      const bot = seatBots[seat];
      const view = {
        orderIndex: order.index,
        ordersLeft: ORDERS_PER_DUEL - order.index,
        size: order.size,
        ceiling: order.ceiling,
        cost: COST_PER_UNIT * order.size,
        capacityLeft: capacity[seat],
        seat,
        pass: passNumber,
        rand: seededRandom(seed ^ (passNumber * 7919) ^ (order.index * 104729) ^ (seat === 'A' ? 17 : 131)),
      };
      let bid = null;
      try {
        bid = bot.bid(view);
      } catch {
        bid = null; // a crashing bot simply passes; the duel stays replayable
      }
      bids[seat] = bid === undefined ? null : bid;
      problems[seat] = bidProblem(bids[seat], order, capacity[seat]);
    }
    const validA = problems.A === null;
    const validB = problems.B === null;
    let winner = null;
    let reason;
    if (validA && validB) {
      if (bids.A < bids.B) {
        winner = 'A';
        reason = `Seat A bid lower (${bids.A} < ${bids.B})`;
      } else if (bids.B < bids.A) {
        winner = 'B';
        reason = `Seat B bid lower (${bids.B} < ${bids.A})`;
      } else {
        winner = TIE_SEAT;
        reason = `equal bids ${bids.A} — fixed seat priority gives it to Seat ${TIE_SEAT}`;
      }
    } else if (validA || validB) {
      winner = validA ? 'A' : 'B';
      const loser = validA ? 'B' : 'A';
      reason = `only Seat ${winner} bid validly; Seat ${loser} ${problems[loser]}`;
    } else {
      reason = `no valid bid (A ${problems.A}; B ${problems.B}) — order goes to nobody`;
    }
    let earned = 0;
    if (winner) {
      earned = bids[winner] - COST_PER_UNIT * order.size;
      capacity[winner] -= order.size;
      score[winner] += earned;
    }
    rows.push({
      pass: passNumber,
      index: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: COST_PER_UNIT * order.size,
      bidA: bids.A,
      bidB: bids.B,
      problemA: problems.A,
      problemB: problems.B,
      winnerSeat: winner,
      winnerBot: winner ? seatBots[winner].id : null,
      earned,
      capacityA: capacity.A,
      capacityB: capacity.B,
      scoreA: score.A,
      scoreB: score.B,
      reason,
    });
  }
  return { rows, score, capacity };
}

/**
 * A full duel: the seed's 30 orders played twice, seats swapped for pass 2.
 * Returns the complete, JSON-safe duel log — the single source every screen
 * (arena, replay, leaderboard, comparison, export) is driven by.
 */
export function runDuel(seed, botX, botY) {
  const orders = ordersForSeed(seed);
  const pass1 = playOnePass(orders, { A: botX, B: botY }, seed, 1);
  const pass2 = playOnePass(orders, { A: botY, B: botX }, seed, 2);
  const totalX = pass1.score.A + pass2.score.B;
  const totalY = pass1.score.B + pass2.score.A;
  const log = {
    kind: 'lantern-ledger-duel',
    version: 1,
    seed,
    botX: botX.id,
    botY: botY.id,
    botXName: botX.name,
    botYName: botY.name,
    tieSeat: TIE_SEAT,
    orders,
    passes: [
      { pass: 1, seatA: botX.id, seatB: botY.id, rows: pass1.rows },
      { pass: 2, seatA: botY.id, seatB: botX.id, rows: pass2.rows },
    ],
    totalX,
    totalY,
    winner: totalX > totalY ? botX.id : totalY > totalX ? botY.id : 'draw',
  };
  log.hash = duelLogHash(log);
  return log;
}

/** Short stable hash of a duel log (FNV-1a over its canonical JSON). */
export function duelLogHash(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Flatten a duel log into its 60 order rows, pass 1 then pass 2. */
export function allRows(log) {
  return [...log.passes[0].rows, ...log.passes[1].rows];
}

/** Running totals for botX / botY after `step` rows of the duel (0..60). */
export function totalsAtStep(log, step) {
  let x = 0;
  let y = 0;
  let capX = START_CAPACITY;
  let capY = START_CAPACITY;
  const rows = allRows(log);
  for (let i = 0; i < Math.min(step, rows.length); i += 1) {
    const row = rows[i];
    const xSeat = row.pass === 1 ? 'A' : 'B';
    if (row.winnerSeat === xSeat) x += row.earned;
    if (row.winnerSeat && row.winnerSeat !== xSeat) y += row.earned;
    if (i === 29 || i === rows.length - 1) {
      // capacity resets when the seats swap
    }
    capX = xSeat === 'A' ? row.capacityA : row.capacityB;
    capY = xSeat === 'A' ? row.capacityB : row.capacityA;
    if (i === 29) {
      capX = START_CAPACITY;
      capY = START_CAPACITY;
    }
  }
  return { totalX: x, totalY: y, capacityX: capX, capacityY: capY };
}
