async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'تعذر الاتصال بالخادم.');
  return data;
}

export function fetchPuzzleMeta() { return fetchJson('/api/puzzles/meta'); }
export function fetchStagePuzzle(stageIndex) { return fetchJson(`/api/puzzles/stage/${encodeURIComponent(stageIndex)}`); }
export function fetchDailyPuzzle(dateKey) { return fetchJson(`/api/puzzles/daily?date=${encodeURIComponent(dateKey)}`); }
export function fetchPuzzleById(puzzleId) { return fetchJson(`/api/puzzles/by-id/${encodeURIComponent(puzzleId)}`); }
export function requestPuzzleHint(puzzleId, hintNumber) {
  return fetchJson('/api/puzzles/hint', { method: 'POST', body: JSON.stringify({ puzzleId, hintNumber }) });
}
export function checkPuzzleAnswer(puzzleId, guess, attemptsUsed) {
  return fetchJson('/api/puzzles/check', { method: 'POST', body: JSON.stringify({ puzzleId, guess, attemptsUsed }) });
}
