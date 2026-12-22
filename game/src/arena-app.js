// arena-app.js — the five screens, all driven by the real duel engine.
// Arena (live duel), Replay (from seed), Leaderboard (round-robin),
// Version comparison, and the Developer page (bot interface + log JSON).

import { runDuel, allRows, totalsAtStep, START_CAPACITY } from './duel-engine.js';
import { BUILT_IN_BOTS, botById } from './bot-interface.js';
import {
  exportDuelLogJson,
  downloadDuelLog,
  importDuelLogJson,
  importDuelLogFile,
} from './duel-log-export-import.js';

const $ = (id) => document.getElementById(id);
const LEAGUE_SEEDS = [101, 102, 103, 104, 105, 106, 107, 108];
const COMPARE_SEEDS = [11, 23, 37, 41, 53, 67, 71];

const state = {
  arenaLog: null,
  arenaStep: 0,
  playing: false,
  timer: null,
  replayLog: null,
  replayStep: 0,
};

/* ---------- shared helpers ---------- */

function fillBotSelect(select, selectedId) {
  select.innerHTML = '';
  for (const bot of BUILT_IN_BOTS) {
    const option = document.createElement('option');
    option.value = bot.id;
    option.textContent = bot.name;
    if (bot.id === selectedId) option.selected = true;
    select.appendChild(option);
  }
}

function bidText(bid, problem) {
  if (bid === null) return problem === 'passed' ? 'pass' : '—';
  return problem ? `${bid} ✗` : `${bid}`;
}

function winnerCell(log, row) {
  if (!row.winnerBot) return '<span class="win-none">nobody</span>';
  const isX = row.winnerBot === log.botX;
  const name = isX ? log.botXName : log.botYName;
  return `<span class="${isX ? 'win-x' : 'win-y'}">${name}</span>`;
}

function ledgerRowHtml(log, row, stepIndex, currentStep, clickable) {
  const cls = [stepIndex === currentStep - 1 ? 'current' : '', clickable ? 'clickable' : '']
    .filter(Boolean)
    .join(' ');
  return `<tr class="${cls}" data-step="${stepIndex + 1}">
    <td>${row.pass}${row.pass === 2 ? ' (swapped)' : ''}</td><td>${row.index + 1}</td>
    <td>${row.size}</td><td>${row.ceiling}</td><td>${row.cost}</td>
    <td class="${row.problemA && row.bidA !== null ? 'bad' : ''}">${bidText(row.bidA, row.problemA)}</td>
    <td class="${row.problemB && row.bidB !== null ? 'bad' : ''}">${bidText(row.bidB, row.problemB)}</td>
    <td>${winnerCell(log, row)}</td><td>${row.earned || ''}</td><td>${row.reason}</td></tr>`;
}

function showScreen(name) {
  document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('active', el.id === `screen-${name}`));
  document.querySelectorAll('.tab').forEach((el) => el.classList.toggle('active', el.dataset.screen === name));
}

/* ---------- Arena / live duel ---------- */

function newArenaDuel() {
  stopPlaying();
  const botX = botById($('arena-bot-x').value);
  const botY = botById($('arena-bot-y').value);
  const seed = Number.parseInt($('arena-seed').value, 10) || 0;
  state.arenaLog = runDuel(seed, botX, botY);
  state.arenaStep = 0;
  renderArena();
}

function renderArena() {
  const log = state.arenaLog;
  const step = state.arenaStep;
  const rows = allRows(log);
  const totals = totalsAtStep(log, step);
  $('arena-seed-big').textContent = log.seed;
  $('arena-hash-big').textContent = `#${log.hash}`;
  $('arena-progress').textContent =
    step >= 60
      ? `Duel finished — ${log.winner === 'draw' ? 'a draw' : `${log.winner === log.botX ? log.botXName : log.botYName} wins`} ${log.totalX} : ${log.totalY}`
      : `Order ${step + 1} of 60 · pass ${step < 30 ? '1' : '2 (seats swapped)'}`;
  $('name-x').textContent = log.botXName;
  $('name-y').textContent = log.botYName;
  const pass = step < 30 ? 1 : 2;
  $('seat-x').textContent = pass === 1 ? 'Seat A · wins ties' : 'Seat B (swapped)';
  $('seat-y').textContent = pass === 1 ? 'Seat B' : 'Seat A · wins ties (swapped)';
  $('score-x').textContent = totals.totalX;
  $('score-y').textContent = totals.totalY;
  $('cap-x').textContent = `capacity ${totals.capacityX} / ${START_CAPACITY}`;
  $('cap-y').textContent = `capacity ${totals.capacityY} / ${START_CAPACITY}`;
  $('capfill-x').style.width = `${(totals.capacityX / START_CAPACITY) * 100}%`;
  $('capfill-y').style.width = `${(totals.capacityY / START_CAPACITY) * 100}%`;

  const row = step > 0 ? rows[step - 1] : null;
  const next = step < 60 ? rows[step] : null;
  const shown = row || next;
  $('order-kicker').textContent = shown
    ? `Pass ${shown.pass}${shown.pass === 2 ? ' · seats swapped' : ''} · Order ${shown.index + 1} of 30`
    : 'Duel complete';
  $('order-units').innerHTML = shown ? '<span class="unit"></span>'.repeat(shown.size) : '';
  $('order-line').textContent = shown
    ? `size ${shown.size} · ceiling ${shown.ceiling} · cost ${shown.cost}`
    : `${log.totalX} : ${log.totalY}`;
  if (row) {
    const xSeat = row.pass === 1 ? 'A' : 'B';
    const bidX = xSeat === 'A' ? row.bidA : row.bidB;
    const bidY = xSeat === 'A' ? row.bidB : row.bidA;
    const probX = xSeat === 'A' ? row.problemA : row.problemB;
    const probY = xSeat === 'A' ? row.problemB : row.problemA;
    setBidChip($('bid-x'), bidX, probX);
    setBidChip($('bid-y'), bidY, probY);
    $('card-x').classList.toggle('winner', row.winnerBot === log.botX);
    $('card-y').classList.toggle('winner', row.winnerBot === log.botY);
    $('order-verdict').innerHTML = row.winnerBot
      ? `<strong>${row.winnerBot === log.botX ? log.botXName : log.botYName}</strong> takes it, +${row.earned} points — ${row.reason}.`
      : `Nobody takes it — ${row.reason}.`;
  } else {
    setBidChip($('bid-x'), null, 'sealed');
    setBidChip($('bid-y'), null, 'sealed');
    $('card-x').classList.remove('winner');
    $('card-y').classList.remove('winner');
    $('order-verdict').textContent = 'Both bids are sealed. Press Play, or step order by order.';
  }

  $('order-track').innerHTML = rows
    .map((r, i) => {
      const cls = i < step ? (r.winnerBot === log.botX ? 'x' : r.winnerBot === log.botY ? 'y' : 'none') : '';
      return `<i class="${cls}${i === step - 1 ? ' now' : ''}"></i>`;
    })
    .join('');
  $('arena-ledger').innerHTML = rows
    .slice(0, step)
    .map((r, i) => ledgerRowHtml(log, r, i, step, false))
    .join('');
  const scroller = $('arena-ledger').closest('.ledger-scroll');
  scroller.scrollTop = scroller.scrollHeight;
  $('arena-play').textContent = state.playing ? '❚❚ Pause' : step >= 60 ? '↺ Play again' : '▶ Play';
}

function setBidChip(el, bid, problem) {
  el.className = 'bid-chip';
  if (problem === 'sealed') {
    el.textContent = 'bid sealed…';
    return;
  }
  el.classList.add('revealed');
  if (bid === null) {
    el.textContent = 'passed';
  } else if (problem) {
    el.classList.add('invalid');
    el.textContent = `bid ${bid} ✗`;
    el.title = problem;
  } else {
    el.textContent = `bid ${bid}`;
    el.title = '';
  }
}

function arenaStepTo(step) {
  state.arenaStep = Math.max(0, Math.min(60, step));
  renderArena();
}

function stopPlaying() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}

function togglePlaying() {
  if (state.playing) {
    stopPlaying();
    renderArena();
    return;
  }
  if (state.arenaStep >= 60) state.arenaStep = 0;
  state.playing = true;
  const delay = Number($('arena-speed').value);
  state.timer = setInterval(() => {
    if (state.arenaStep >= 60) {
      stopPlaying();
      renderArena();
      return;
    }
    arenaStepTo(state.arenaStep + 1);
    if (state.arenaStep >= 60) stopPlaying();
    renderArena();
  }, delay);
  arenaStepTo(state.arenaStep + 1);
}

/* ---------- Replay ---------- */

function openReplay(log, step = 0) {
  state.replayLog = log;
  state.replayStep = step;
  $('replay-seed').value = log.seed;
  if (botById(log.botX)) $('replay-bot-x').value = log.botX;
  if (botById(log.botY)) $('replay-bot-y').value = log.botY;
  renderReplay();
}

function renderReplay() {
  const log = state.replayLog;
  const step = state.replayStep;
  const rows = allRows(log);
  const totals = totalsAtStep(log, step);
  $('replay-seed-big').textContent = log.seed;
  $('replay-hash-big').textContent = `#${log.hash}`;
  $('replay-progress').textContent = `Order ${step} of 60 · ${log.botXName} ${totals.totalX} : ${totals.totalY} ${log.botYName}`;
  $('replay-slider').value = step;
  if (step === 0) {
    $('replay-detail').innerHTML =
      `<p class="big">${log.botXName} vs ${log.botYName}, seed ${log.seed}.</p>` +
      `<p>Step forward to walk the duel order by order. Pass 1 seats ${log.botXName} in Seat A ` +
      `(wins ties); pass 2 swaps the seats and both bots start again with 24 capacity. ` +
      `Final score ${log.totalX} : ${log.totalY} — ${log.winner === 'draw' ? 'a draw' : `${log.winner === log.botX ? log.botXName : log.botYName} wins`}.</p>`;
  } else {
    const row = rows[step - 1];
    const seatAName = row.pass === 1 ? log.botXName : log.botYName;
    const seatBName = row.pass === 1 ? log.botYName : log.botXName;
    $('replay-detail').innerHTML =
      `<p class="big">Pass ${row.pass}, order ${row.index + 1}: size ${row.size}, ceiling ${row.ceiling}, cost ${row.cost}.</p>` +
      `<p>Seat A (${seatAName}) bid <strong>${bidText(row.bidA, row.problemA)}</strong>` +
      `${row.problemA && row.bidA !== null ? ` — invalid: ${row.problemA}` : ''}; ` +
      `Seat B (${seatBName}) bid <strong>${bidText(row.bidB, row.problemB)}</strong>` +
      `${row.problemB && row.bidB !== null ? ` — invalid: ${row.problemB}` : ''}.</p>` +
      `<p>Why: ${row.reason}. ` +
      (row.winnerBot
        ? `Winner earns bid − cost = <strong>+${row.earned}</strong> and spends ${row.size} capacity ` +
          `(Seat A left ${row.capacityA}, Seat B left ${row.capacityB}).`
        : 'No capacity is spent and no points are earned.') +
      `</p><p>Running total after this order: ${log.botXName} <strong>${totals.totalX}</strong> : ` +
      `<strong>${totals.totalY}</strong> ${log.botYName}.</p>`;
  }
  $('replay-ledger').innerHTML = rows.map((r, i) => ledgerRowHtml(log, r, i, step, true)).join('');
  $('replay-ledger').querySelectorAll('tr.clickable').forEach((tr) => {
    tr.addEventListener('click', () => {
      state.replayStep = Number(tr.dataset.step);
      renderReplay();
    });
  });
}

/* ---------- Leaderboard: round-robin, both seat orders ---------- */

function runLeague() {
  const table = new Map(
    BUILT_IN_BOTS.map((bot) => [
      bot.id,
      { bot, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0 },
    ]),
  );
  const headToHead = new Map();
  let duels = 0;
  for (let i = 0; i < BUILT_IN_BOTS.length; i += 1) {
    for (let j = i + 1; j < BUILT_IN_BOTS.length; j += 1) {
      const a = BUILT_IN_BOTS[i];
      const b = BUILT_IN_BOTS[j];
      for (const seed of LEAGUE_SEEDS) {
        for (const [x, y] of [[a, b], [b, a]]) {
          const log = runDuel(seed, x, y);
          duels += 1;
          const tx = table.get(x.id);
          const ty = table.get(y.id);
          tx.played += 1; ty.played += 1;
          tx.scoreFor += log.totalX; tx.scoreAgainst += log.totalY;
          ty.scoreFor += log.totalY; ty.scoreAgainst += log.totalX;
          let px = 1; let py = 1;
          if (log.winner === x.id) { tx.wins += 1; ty.losses += 1; px = 3; py = 0; }
          else if (log.winner === y.id) { ty.wins += 1; tx.losses += 1; px = 0; py = 3; }
          else { tx.draws += 1; ty.draws += 1; }
          tx.points += px; ty.points += py;
          const key = `${x.id}|${y.id}`;
          headToHead.set(key, (headToHead.get(key) || 0) + px);
          const keyBack = `${y.id}|${x.id}`;
          headToHead.set(keyBack, (headToHead.get(keyBack) || 0) + py);
        }
      }
    }
  }
  const ranked = [...table.values()].sort(
    (p, q) => q.points - p.points || q.scoreFor - q.scoreAgainst - (p.scoreFor - p.scoreAgainst),
  );
  $('board-body').innerHTML = ranked
    .map(
      (r, i) => `<tr><td>${i + 1}</td><td><strong>${r.bot.name}</strong></td><td>${r.played}</td>
        <td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><strong>${r.points}</strong></td>
        <td>${(r.scoreFor / r.played).toFixed(1)}</td><td>${r.scoreFor}–${r.scoreAgainst}</td></tr>`,
    )
    .join('');
  $('board-note').textContent =
    `${duels} duels: every pair met on seeds ${LEAGUE_SEEDS[0]}–${LEAGUE_SEEDS[LEAGUE_SEEDS.length - 1]}, ` +
    'in both seat orders, and every duel itself plays its 30 orders twice with seats swapped.';
  const head = `<tr><th></th>${BUILT_IN_BOTS.map((b) => `<th>${b.name}</th>`).join('')}</tr>`;
  const body = BUILT_IN_BOTS.map((rowBot) => {
    const cells = BUILT_IN_BOTS.map((colBot) =>
      rowBot.id === colBot.id
        ? '<td class="self">—</td>'
        : `<td>${headToHead.get(`${rowBot.id}|${colBot.id}`) || 0}</td>`,
    ).join('');
    return `<tr><th>${rowBot.name}</th>${cells}</tr>`;
  }).join('');
  $('board-matrix').innerHTML = `<table class="matrix">${head}${body}</table>`;
}

/* ---------- Version comparison ---------- */

function compareVersions() {
  const versionX = botById($('compare-x').value);
  const versionY = botById($('compare-y').value);
  const opponents = BUILT_IN_BOTS.filter((b) => b.id !== versionX.id && b.id !== versionY.id).slice(0, 3);
  let totalX = 0;
  let totalY = 0;
  let winsX = 0;
  let winsY = 0;
  let draws = 0;
  const changed = [];
  for (const opponent of opponents) {
    for (const seed of COMPARE_SEEDS) {
      const logX = runDuel(seed, versionX, opponent);
      const logY = runDuel(seed, versionY, opponent);
      totalX += logX.totalX;
      totalY += logY.totalX;
      if (logX.totalX > logY.totalX) winsX += 1;
      else if (logY.totalX > logX.totalX) winsY += 1;
      else draws += 1;
      const rowsX = allRows(logX);
      const rowsY = allRows(logY);
      for (let i = 0; i < rowsX.length; i += 1) {
        const earnedX = rowsX[i].winnerBot === versionX.id ? rowsX[i].earned : 0;
        const earnedY = rowsY[i].winnerBot === versionY.id ? rowsY[i].earned : 0;
        const wonX = rowsX[i].winnerBot === versionX.id;
        const wonY = rowsY[i].winnerBot === versionY.id;
        if (earnedX !== earnedY || wonX !== wonY) {
          changed.push({ opponent, seed, rowX: rowsX[i], rowY: rowsY[i], earnedX, earnedY, wonX, wonY });
        }
      }
    }
  }
  const diff = totalY - totalX;
  $('compare-summary').innerHTML = `
    <h3>${versionX.name} vs ${versionY.name}</h3>
    <p>Same three opponents (${opponents.map((o) => o.name).join(', ')}), same seeds
       (${COMPARE_SEEDS.join(', ')}), ${opponents.length * COMPARE_SEEDS.length} duels each.</p>
    <div class="versus">
      <div><div class="num" style="color:var(--amber)">${totalX}</div><div class="who">${versionX.name} total points</div></div>
      <div><div class="num">${diff > 0 ? '+' : ''}${diff}</div><div class="who">difference (Y − X)</div></div>
      <div><div class="num" style="color:var(--teal)">${totalY}</div><div class="who">${versionY.name} total points</div></div>
    </div>
    <p class="diff-line">${diff === 0 ? 'Dead even on these seeds.' : `${diff > 0 ? versionY.name : versionX.name} scores ${Math.abs(diff)} more points.`}</p>
    <p>Head-to-head on identical tasks: X ahead in ${winsX} duels, Y ahead in ${winsY}, level in ${draws}.
       ${changed.length} individual orders changed result between the versions — listed beside.</p>`;
  const resultText = (row, version, earned, won) => {
    const seat = row.pass === 1 ? 'A' : 'B';
    const bid = seat === 'A' ? row.bidA : row.bidB;
    return `${bid === null ? 'pass' : `bid ${bid}`} → ${won ? `won +${earned}` : row.winnerBot ? 'lost' : 'nobody'}`;
  };
  $('compare-changed').innerHTML = changed
    .map(
      (c) => `<tr><td>${c.opponent.name}</td><td>${c.seed}</td><td>${c.rowX.pass}</td><td>${c.rowX.index + 1}</td>
        <td>${resultText(c.rowX, versionX, c.earnedX, c.wonX)}</td>
        <td>${resultText(c.rowY, versionY, c.earnedY, c.wonY)}</td>
        <td>${c.earnedY - c.earnedX > 0 ? '+' : ''}${c.earnedY - c.earnedX}</td></tr>`,
    )
    .join('');
}

/* ---------- Developer page ---------- */

function renderDeveloper() {
  $('dev-bots').innerHTML = BUILT_IN_BOTS.map(
    (bot) => `<li><b>${bot.name}</b> (<code>${bot.id}</code>) — ${bot.blurb}</li>`,
  ).join('');
}

/* ---------- wiring ---------- */

function init() {
  fillBotSelect($('arena-bot-x'), 'tide-taktik-v2');
  fillBotSelect($('arena-bot-y'), 'ember-sprint');
  fillBotSelect($('replay-bot-x'), 'tide-taktik-v2');
  fillBotSelect($('replay-bot-y'), 'ember-sprint');
  fillBotSelect($('compare-x'), 'tide-taktik-v1');
  fillBotSelect($('compare-y'), 'tide-taktik-v2');

  $('tabs').addEventListener('click', (event) => {
    const tab = event.target.closest('[data-screen]');
    if (tab) showScreen(tab.dataset.screen);
  });
  $('arena-new').addEventListener('click', newArenaDuel);
  $('arena-play').addEventListener('click', togglePlaying);
  $('arena-step').addEventListener('click', () => { stopPlaying(); arenaStepTo(state.arenaStep + 1); });
  $('arena-back').addEventListener('click', () => { stopPlaying(); arenaStepTo(state.arenaStep - 1); });
  $('replay-open').addEventListener('click', () => {
    const log = runDuel(
      Number.parseInt($('replay-seed').value, 10) || 0,
      botById($('replay-bot-x').value),
      botById($('replay-bot-y').value),
    );
    openReplay(log, 0);
  });
  $('replay-step').addEventListener('click', () => {
    state.replayStep = Math.min(60, state.replayStep + 1);
    renderReplay();
  });
  $('replay-back').addEventListener('click', () => {
    state.replayStep = Math.max(0, state.replayStep - 1);
    renderReplay();
  });
  $('replay-slider').addEventListener('input', (event) => {
    state.replayStep = Number(event.target.value);
    renderReplay();
  });
  $('board-run').addEventListener('click', runLeague);
  $('compare-run').addEventListener('click', compareVersions);
  $('dev-export').addEventListener('click', () => {
    $('dev-json').value = exportDuelLogJson(state.arenaLog);
    $('dev-status').textContent = `Exported seed ${state.arenaLog.seed}, hash #${state.arenaLog.hash}.`;
  });
  $('dev-download').addEventListener('click', () => downloadDuelLog(state.arenaLog));
  $('dev-import').addEventListener('click', () => {
    try {
      const log = importDuelLogJson($('dev-json').value);
      openReplay(log, 0);
      showScreen('replay');
      $('dev-status').textContent = `Imported seed ${log.seed}, hash #${log.hash} verified.`;
    } catch (err) {
      $('dev-status').textContent = err.message;
    }
  });
  $('dev-file').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const log = await importDuelLogFile(file);
      openReplay(log, 0);
      showScreen('replay');
    } catch (err) {
      $('dev-status').textContent = err.message;
    }
  });

  newArenaDuel();
  openReplay(state.arenaLog, 0);
  runLeague();
  compareVersions();
  renderDeveloper();

  // Screenshot / deep-link support: ?shot=arena|replay|leaderboard|compare&seed=N&step=N
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (shot) {
    const seed = Number.parseInt(params.get('seed') || '', 10);
    if (Number.isInteger(seed)) {
      $('arena-seed').value = seed;
      newArenaDuel();
      openReplay(state.arenaLog, 0);
    }
    const step = Number.parseInt(params.get('step') || '', 10);
    if (shot === 'arena' && Number.isInteger(step)) arenaStepTo(step);
    if (shot === 'replay') {
      state.replayStep = Number.isInteger(step) ? Math.max(0, Math.min(60, step)) : 17;
      renderReplay();
    }
    showScreen(shot === 'leaderboard' || shot === 'compare' || shot === 'developer' ? shot : shot);
  }
}

init();
