/**
 * Vercel Serverless API handler للعبة «فكّها بالمصري»
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PUZZLE_DATA = JSON.parse(
  fs.readFileSync(path.join(__dirname, '_puzzles.json'), 'utf8')
);
const STAGE_PUZZLES = PUZZLE_DATA.stages || [];
const DAILY_PUZZLES = PUZZLE_DATA.daily || [];
const ALL_PUZZLES = [...STAGE_PUZZLES, ...DAILY_PUZZLES];
const ALL_PUZZLE_IDS = ALL_PUZZLES.map((p) => p.id);
const MAX_ATTEMPTS = 5;
const RACE_LENGTH = 5;
const COOKIE_SECRET = process.env.SESSION_SECRET || 'fakkaha-belmasry-secret-key-v1';

const rooms = globalThis.__fakkahaRooms || new Map();
globalThis.__fakkahaRooms = rooms;

function normalizeArabic(input) {
  if (typeof input !== 'string') return '';
  return input
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[!؟?.,،؛:"'()\-–—_]/g, ' ')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isAnswerCorrectServer(guess, puzzle) {
  const normalizedGuess = normalizeArabic(guess);
  if (!normalizedGuess || !puzzle) return false;
  const candidates = [puzzle.answer, ...(puzzle.acceptedAnswers || [])];
  return candidates.some((c) => normalizeArabic(c) === normalizedGuess);
}

function buildExtraHintServer(answer) {
  const words = String(answer || '').trim().split(/\s+/).filter(Boolean);
  const firstLetter = words[0] ? words[0][0] : '';
  return `الإجابة مكوّنة من ${words.length} ${words.length === 1 ? 'كلمة' : 'كلمات'} وأولها حرف «${firstLetter}».`;
}

function sanitizePuzzleForClient(puzzle) {
  return { id: puzzle.id, emojis: puzzle.emojis, category: puzzle.category };
}

function getDailyPuzzleServer(dateKey) {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) % 1000000;
  }
  return DAILY_PUZZLES[hash % DAILY_PUZZLES.length];
}

function signPayload(payloadStr) {
  return crypto.createHmac('sha256', COOKIE_SECRET).update(payloadStr).digest('hex');
}

function readAttemptCookie(req) {
  const cookieHeader = req.headers.cookie || '';
  const match = cookieHeader.match(/(?:^|;\s*)fakkaha_att=([^;]+)/);
  if (!match) return {};
  try {
    const raw = decodeURIComponent(match[1]);
    const [b64, sig] = raw.split('.');
    if (!b64 || !sig || signPayload(b64) !== sig) return {};
    return JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) || {};
  } catch {
    return {};
  }
}

function writeAttemptCookie(res, mapObj) {
  const b64 = Buffer.from(JSON.stringify(mapObj), 'utf8').toString('base64url');
  const sig = signPayload(b64);
  res.setHeader(
    'Set-Cookie',
    `fakkaha_att=${encodeURIComponent(`${b64}.${sig}`)}; Path=/; HttpOnly; SameSite=Lax`
  );
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 64 * 1024) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function pickRacePuzzles(count = RACE_LENGTH) {
  const copy = [...ALL_PUZZLE_IDS];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

function sanitizeRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    status: room.status,
    puzzleIds: room.puzzleIds,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      stageIndex: p.stageIndex,
      score: p.score,
      finished: p.finished,
    })),
    chat: room.chat.slice(-60),
  };
}

function addSystemMessage(room, text) {
  room.chat.push({
    id: crypto.randomUUID(),
    senderName: 'النظام',
    isSystem: true,
    text,
    time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
  });
}

async function handlePuzzleApi(req, res, urlPath) {
  if (req.method === 'GET' && urlPath === '/api/puzzles/meta') {
    return sendJson(res, 200, {
      stageIds: STAGE_PUZZLES.map((p) => p.id),
      totalStages: STAGE_PUZZLES.length,
    });
  }

  const stageMatch = urlPath.match(/^\/api\/puzzles\/stage\/(\d+)$/);
  if (req.method === 'GET' && stageMatch) {
    const puzzle = STAGE_PUZZLES[Number(stageMatch[1])];
    if (!puzzle) return sendJson(res, 404, { error: 'المرحلة غير موجودة.' });
    return sendJson(res, 200, {
      puzzle: sanitizePuzzleForClient(puzzle),
      totalStages: STAGE_PUZZLES.length,
    });
  }

  if (req.method === 'GET' && urlPath.startsWith('/api/puzzles/daily')) {
    const reqUrl = new URL(req.url, 'https://localhost');
    const dateKey = reqUrl.searchParams.get('date') || new Date().toISOString().slice(0, 10);
    return sendJson(res, 200, { puzzle: sanitizePuzzleForClient(getDailyPuzzleServer(dateKey)) });
  }

  const byIdMatch = urlPath.match(/^\/api\/puzzles\/by-id\/([a-z0-9-]+)$/i);
  if (req.method === 'GET' && byIdMatch) {
    const puzzle = ALL_PUZZLES.find((p) => p.id === byIdMatch[1]);
    if (!puzzle) return sendJson(res, 404, { error: 'اللغز غير موجود.' });
    return sendJson(res, 200, { puzzle: sanitizePuzzleForClient(puzzle) });
  }

  if (req.method === 'POST' && urlPath === '/api/puzzles/hint') {
    const body = await readBody(req);
    const puzzle = ALL_PUZZLES.find((p) => p.id === body.puzzleId);
    if (!puzzle) return sendJson(res, 404, { error: 'اللغز غير موجود.' });
    const num = Number(body.hintNumber);
    if (num === 1 || num === 2) return sendJson(res, 200, { hint: puzzle.hints[num - 1] || '' });
    if (num === 3) return sendJson(res, 200, { hint: buildExtraHintServer(puzzle.answer) });
    return sendJson(res, 400, { error: 'رقم التلميح غير صالح.' });
  }

  if (req.method === 'POST' && urlPath === '/api/puzzles/check') {
    const body = await readBody(req);
    const puzzle = ALL_PUZZLES.find((p) => p.id === body.puzzleId);
    if (!puzzle) return sendJson(res, 404, { error: 'اللغز غير موجود.' });

    const attemptMap = readAttemptCookie(req);
    const attemptsUsed = (Number(attemptMap[puzzle.id]) || 0) + 1;
    attemptMap[puzzle.id] = attemptsUsed;

    const correct = isAnswerCorrectServer(String(body.guess || ''), puzzle);
    if (correct) {
      delete attemptMap[puzzle.id];
      writeAttemptCookie(res, attemptMap);
      return sendJson(res, 200, { correct: true, answer: puzzle.answer, explanation: puzzle.explanation });
    }
    if (attemptsUsed >= MAX_ATTEMPTS) {
      delete attemptMap[puzzle.id];
      writeAttemptCookie(res, attemptMap);
      return sendJson(res, 200, { correct: false, lost: true, answer: puzzle.answer, explanation: puzzle.explanation });
    }
    writeAttemptCookie(res, attemptMap);
    return sendJson(res, 200, { correct: false, lost: false });
  }

  return sendJson(res, 404, { error: 'المسار غير موجود.' });
}

async function handleRoomApi(req, res, urlPath) {
  if (req.method === 'POST' && urlPath === '/api/rooms/create') {
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 24);
    if (!name) return sendJson(res, 400, { error: 'اكتب اسمك الأول عشان تعمل غرفة.' });
    const code = generateRoomCode();
    const playerId = crypto.randomUUID();
    const room = {
      code,
      hostId: playerId,
      status: 'lobby',
      puzzleIds: pickRacePuzzles(RACE_LENGTH),
      players: [{ id: playerId, name, stageIndex: 0, score: 0, finished: false }],
      chat: [],
      createdAt: Date.now(),
    };
    addSystemMessage(room, `${name} أنشأ المجموعة (${code}).`);
    rooms.set(code, room);
    return sendJson(res, 200, { code, playerId, room: sanitizeRoom(room) });
  }

  if (req.method === 'POST' && urlPath === '/api/rooms/join') {
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 24);
    const code = String(body.code || '').trim().toUpperCase();
    if (!name) return sendJson(res, 400, { error: 'اكتب اسمك الأول عشان تدخل المجموعة.' });
    if (!code) return sendJson(res, 400, { error: 'اكتب كود الغرفة.' });
    const room = rooms.get(code);
    if (!room) return sendJson(res, 404, { error: 'مفيش غرفة بالكود ده. اتأكد من الكود وحاول تاني.' });
    const playerId = crypto.randomUUID();
    room.players.push({ id: playerId, name, stageIndex: 0, score: 0, finished: false });
    addSystemMessage(room, `${name} انضم للمجموعة! 👋`);
    return sendJson(res, 200, { code, playerId, room: sanitizeRoom(room) });
  }

  const roomMatch = urlPath.match(/^\/api\/rooms\/([A-Z0-9]{4,10})(?:\/(start|progress|chat|leave))?$/i);
  if (!roomMatch) return sendJson(res, 404, { error: 'المسار غير موجود.' });
  const code = roomMatch[1].toUpperCase();
  const action = roomMatch[2] || '';
  const room = rooms.get(code);
  if (!room) return sendJson(res, 404, { error: 'الغرفة غير موجودة أو انتهت.' });

  if (req.method === 'GET' && !action) return sendJson(res, 200, { room: sanitizeRoom(room) });
  if (req.method === 'POST' && action === 'start') {
    const body = await readBody(req);
    if (body.playerId !== room.hostId) return sendJson(res, 403, { error: 'صاحب الغرفة بس هو اللي يقدر يبدأ السباق.' });
    room.status = 'racing';
    addSystemMessage(room, 'بدأ السباق! يلا ورّونا شطارتكم 🏁');
    return sendJson(res, 200, { room: sanitizeRoom(room) });
  }
  if (req.method === 'POST' && action === 'progress') {
    const body = await readBody(req);
    const player = room.players.find((p) => p.id === body.playerId);
    if (!player) return sendJson(res, 404, { error: 'اللاعب غير موجود في الغرفة.' });
    const stageIndex = Math.max(0, Math.min(room.puzzleIds.length, Number(body.stageIndex) || 0));
    const score = Math.max(0, Number(body.score) || 0);
    const finished = Boolean(body.finished) || stageIndex >= room.puzzleIds.length;
    const justFinished = !player.finished && finished;
    player.stageIndex = stageIndex;
    player.score = score;
    player.finished = finished;
    if (justFinished) addSystemMessage(room, `🎉 ${player.name} خلّص كل مراحل السباق (${score} نقطة)!`);
    return sendJson(res, 200, { room: sanitizeRoom(room) });
  }
  if (req.method === 'POST' && action === 'chat') {
    const body = await readBody(req);
    const player = room.players.find((p) => p.id === body.playerId);
    if (!player) return sendJson(res, 404, { error: 'لازم تكون جوه الغرفة عشان تبعت رسالة.' });
    const text = String(body.text || '').trim().slice(0, 220);
    if (!text) return sendJson(res, 400, { error: 'اكتب رسالة الأول.' });
    room.chat.push({
      id: crypto.randomUUID(),
      senderName: player.name,
      isSystem: false,
      text,
      time: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    });
    return sendJson(res, 200, { room: sanitizeRoom(room) });
  }
  if (req.method === 'POST' && action === 'leave') {
    const body = await readBody(req);
    const idx = room.players.findIndex((p) => p.id === body.playerId);
    if (idx !== -1) {
      const [removed] = room.players.splice(idx, 1);
      addSystemMessage(room, `${removed.name} خرج من المجموعة.`);
      if (room.players.length === 0) {
        rooms.delete(code);
        return sendJson(res, 200, { left: true });
      }
      if (room.hostId === removed.id) room.hostId = room.players[0].id;
    }
    return sendJson(res, 200, { left: true, room: sanitizeRoom(room) });
  }
  return sendJson(res, 405, { error: 'طريقة الطلب غير مدعومة.' });
}

module.exports = async function handler(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  try {
    if (urlPath.startsWith('/api/puzzles')) return await handlePuzzleApi(req, res, urlPath);
    if (urlPath.startsWith('/api/rooms')) return await handleRoomApi(req, res, urlPath);
    return sendJson(res, 404, { error: 'المسار غير موجود.' });
  } catch {
    return sendJson(res, 400, { error: 'طلب غير صالح.' });
  }
};
