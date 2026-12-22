// duel-log-export-import.js — JSON export and import of a full duel log.
//
// Export: the whole log (seed, both bots, all 60 order rows, totals, hash)
// as pretty JSON a developer can save, diff, or attach to a bug report.
// Import: parse that JSON back, verify its hash, and hand it to the replay
// screen — an imported log steps exactly like the duel it came from.

import { duelLogHash } from './duel-engine.js';

/** Serialise a duel log for export (download or clipboard). */
export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

/** Trigger a browser download of the duel log as a .json file. */
export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `duel-seed-${log.seed}-${log.botX}-vs-${log.botY}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Parse and verify an imported duel log. Throws with a readable message when
 * the text is not a Lantern Ledger duel log or its hash does not match.
 */
export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    throw new Error('That is not valid JSON.');
  }
  if (!log || log.kind !== 'lantern-ledger-duel') {
    throw new Error('That JSON is not a Lantern Ledger duel log (kind mismatch).');
  }
  if (!Number.isInteger(log.seed) || !Array.isArray(log.passes) || log.passes.length !== 2) {
    throw new Error('Duel log is missing its seed or its two passes.');
  }
  for (const pass of log.passes) {
    if (!Array.isArray(pass.rows) || pass.rows.length !== 30) {
      throw new Error('Each pass of a duel log must hold exactly 30 order rows.');
    }
  }
  const expected = duelLogHash(log);
  if (log.hash !== expected) {
    throw new Error(`Hash mismatch: log says ${log.hash}, contents hash to ${expected}.`);
  }
  return log;
}

/** Read a duel log from a file the developer picked. */
export async function importDuelLogFile(file) {
  return importDuelLogJson(await file.text());
}
