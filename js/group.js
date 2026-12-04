async function requestJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
  } catch {
    throw new Error('تعذر الاتصال بالخادم الجماعي.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'حصل خطأ في الاتصال بالغرفة.');
  return data;
}

export function createGroupRoom(name) {
  return requestJson('/api/rooms/create', { method: 'POST', body: JSON.stringify({ name }) });
}
export function joinGroupRoom(code, name) {
  return requestJson('/api/rooms/join', { method: 'POST', body: JSON.stringify({ code, name }) });
}
export function fetchGroupRoom(code) {
  return requestJson(`/api/rooms/${encodeURIComponent(code)}`);
}
export function startGroupRace(code, playerId) {
  return requestJson(`/api/rooms/${encodeURIComponent(code)}/start`, { method: 'POST', body: JSON.stringify({ playerId }) });
}
export function updateGroupProgress(code, playerId, { stageIndex, score, finished }) {
  return requestJson(`/api/rooms/${encodeURIComponent(code)}/progress`, { method: 'POST', body: JSON.stringify({ playerId, stageIndex, score, finished }) });
}
export function sendGroupChat(code, playerId, text) {
  return requestJson(`/api/rooms/${encodeURIComponent(code)}/chat`, { method: 'POST', body: JSON.stringify({ playerId, text }) });
}
export function leaveGroupRoom(code, playerId) {
  return requestJson(`/api/rooms/${encodeURIComponent(code)}/leave`, { method: 'POST', body: JSON.stringify({ playerId }) });
}
