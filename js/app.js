import {
  loadGameState,
  saveGameState,
  resetGameProgress,
  getLocalDateKey,
  getYesterdayDateKey,
  MAX_STAR_HINTS,
  HINT_1_STAR_COST,
  HINT_2_STAR_COST,
} from './storage.js';
import { playSuccessSound, playWrongSound, playTapSound } from './sound.js';
import { AdManager } from './ad-manager.js';
import {
  createGroupRoom,
  joinGroupRoom,
  fetchGroupRoom,
  startGroupRace,
  updateGroupProgress,
  sendGroupChat,
  leaveGroupRoom,
} from './group.js';
import {
  fetchPuzzleMeta,
  fetchStagePuzzle,
  fetchDailyPuzzle,
  fetchPuzzleById,
  requestPuzzleHint,
  checkPuzzleAnswer,
} from './puzzle-api.js';

const MAX_ATTEMPTS = 5;
const POINTS_BY_ATTEMPT = [100, 80, 60, 40, 20];

const LANDMARK_BACKGROUNDS = [
  { name: 'المتحف المصري', url: 'assets/museum-bg.jpg' },
  { name: 'معبد الكرنك', url: 'assets/karnak-bg.svg' },
  { name: 'أبو الهول', url: 'assets/sphinx-bg.svg' },
  { name: 'القلعة التاريخية', url: 'assets/citadel-bg.svg' },
  { name: 'الأهرامات', url: 'assets/pyramids-bg.jpg' },
];

const ARABIC_KEYBOARD_ROWS = [
  ['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'د'],
  ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط'],
  ['ئ', 'ء', 'ؤ', 'ر', 'لا', 'ى', 'ة', 'و', 'ز', 'ظ', 'ذ', 'أ', 'إ'],
];

const adManager = new AdManager();
let gameState = loadGameState();
let currentView = 'home';
let puzzleMeta = { stageIds: [], totalStages: 47, dailySummary: null };
let currentRound = null;

const groupSession = {
  code: null,
  playerId: null,
  name: '',
  room: null,
  raceStageIndex: 0,
  raceScore: 0,
  pollTimer: null,
};

const views = {
  home: document.getElementById('view-home'),
  play: document.getElementById('view-play'),
  result: document.getElementById('view-result'),
  group: document.getElementById('view-group'),
  settings: document.getElementById('view-settings'),
};

const headerPointsEl = document.getElementById('header-points');
const headerStarsEl = document.getElementById('header-stars');
const headerStreakEl = document.getElementById('header-streak');
const homeStreakEl = document.getElementById('home-streak');
const homeSolvedCountEl = document.getElementById('home-solved-count');
const homeTodayDateEl = document.getElementById('home-today-date');
const homeDailyStatusEl = document.getElementById('home-daily-status');
const btnPlayStage = document.getElementById('btn-play-stage');
const btnPlayDaily = document.getElementById('btn-play-daily');
const btnNextStage = document.getElementById('btn-next-stage');
const btnResultGroup = document.getElementById('btn-result-group');
const stagesLadderEl = document.getElementById('stages-ladder');
const ladderProgressBadgeEl = document.getElementById('ladder-progress-badge');

const groupEntryPanelEl = document.getElementById('group-entry-panel');
const groupRoomPanelEl = document.getElementById('group-room-panel');
const groupPlayerNameInput = document.getElementById('group-player-name');
const groupJoinCodeInput = document.getElementById('group-join-code');
const groupEntryFeedbackEl = document.getElementById('group-entry-feedback');
const groupRoomCodeEl = document.getElementById('group-room-code');
const btnGroupRaceAction = document.getElementById('btn-group-race-action');
const groupPlayersListEl = document.getElementById('group-players-list');
const groupChatMessagesEl = document.getElementById('group-chat-messages');
const groupChatInput = document.getElementById('group-chat-input');

const playModeLabelEl = document.getElementById('play-mode-label');
const playCategoryLabelEl = document.getElementById('play-category-label');
const playAttemptsTextEl = document.getElementById('play-attempts-text');
const playAttemptsDotsEl = document.getElementById('play-attempts-dots');
const playStageEl = document.querySelector('.puzzle-stage');
const playEmojisEl = document.getElementById('play-emojis');
const playModeNoteEl = document.getElementById('play-mode-note');
const playStarHintsLeftEl = document.getElementById('play-star-hints-left');
const btnHint = document.getElementById('btn-hint');
const playHintsBoxEl = document.getElementById('play-hints-box');
const guessForm = document.getElementById('guess-form');
const guessInput = document.getElementById('guess-input');
const btnSubmitGuess = document.getElementById('btn-submit-guess');
const playFeedbackEl = document.getElementById('play-feedback');
const playGuessesHistoryEl = document.getElementById('play-guesses-history');
const playGuessesChipsEl = document.getElementById('play-guesses-chips');
const arabicKeyboardEl = document.getElementById('arabic-keyboard');

const confettiLayerEl = document.getElementById('confetti-layer');
const resultIconEl = document.getElementById('result-icon');
const resultTitleEl = document.getElementById('result-title');
const resultSubtitleEl = document.getElementById('result-subtitle');
const resultEmojisEl = document.getElementById('result-emojis');
const resultAnswerTextEl = document.getElementById('result-answer-text');
const resultExplanationEl = document.getElementById('result-explanation');
const resultRoundPointsEl = document.getElementById('result-round-points');
const resultRoundStarsEl = document.getElementById('result-round-stars');
const resultStreakEl = document.getElementById('result-streak');

const toggleSoundMuted = document.getElementById('toggle-sound-muted');
const toggleAdsEnabled = document.getElementById('toggle-ads-enabled');
const settingsAdsDescEl = document.getElementById('settings-ads-desc');

const modalInstructions = document.getElementById('modal-instructions');
const modalConfirmReset = document.getElementById('modal-confirm-reset');
const toastEl = document.getElementById('toast');
let toastTimer = null;

function showToast(message) {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3000);
}

function switchView(viewName) {
  currentView = viewName;
  Object.entries(views).forEach(([key, el]) => {
    if (!el) return;
    const active = key === viewName;
    el.hidden = !active;
    el.classList.toggle('is-active', active);
  });

  if (viewName === 'home') {
    stopGroupPolling();
    renderHome();
    adManager.mountBanner(document.getElementById('ad-banner-home'));
  } else if (viewName === 'group') {
    renderGroupView();
    if (groupSession.code) startGroupPolling();
  } else if (viewName === 'settings') {
    renderSettings();
  } else if (viewName === 'play') {
    if (!currentRound) startDailyRound();
    else renderPlay();
  }
}

function updateHeaderStats() {
  headerPointsEl.textContent = String(gameState.points);
  headerStarsEl.textContent = String(gameState.stars ?? 0);
  headerStreakEl.textContent = String(gameState.streak);
}

function renderHome() {
  updateHeaderStats();
  const todayKey = getLocalDateKey();
  const solvedCount = Object.keys(gameState.solvedPuzzles).length;
  homeStreakEl.textContent = String(gameState.streak);
  homeSolvedCountEl.textContent = String(solvedCount);

  try {
    homeTodayDateEl.textContent = new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long', day: 'numeric', month: 'long',
    }).format(new Date());
  } catch {
    homeTodayDateEl.textContent = todayKey;
  }

  const totalStages = puzzleMeta.totalStages || 47;
  const stageIdx = Math.min(totalStages, Math.max(0, gameState.currentStageIndex || 0));
  const hasActivePlaying = Boolean(gameState.activeRound && gameState.activeRound.status === 'playing');
  if (hasActivePlaying) {
    btnPlayStage.textContent = 'كمّل من مكان ما وقفت ▶️';
  } else if (stageIdx >= totalStages) {
    btnPlayStage.textContent = 'أعد المراحل من المرحلة 1 🏆';
  } else if (stageIdx === 0 && solvedCount === 0) {
    btnPlayStage.textContent = 'ابدأ المرحلة 1 🚀';
  } else {
    btnPlayStage.textContent = `كمّل المرحلة ${stageIdx + 1} من ${totalStages} 🚀`;
  }

  const daily = gameState.dailyState;
  const dailyPuzzle = puzzleMeta.dailySummary;
  if (daily && daily.date === todayKey && dailyPuzzle && daily.puzzleId === dailyPuzzle.id && daily.status !== 'playing') {
    homeDailyStatusEl.textContent = daily.status === 'won'
      ? `خلّصت لغز اليوم بنجاح (+${daily.pointsAwarded} نقطة)! تقدر تتحدى صحابك أو تكمل المراحل.`
      : 'خلّصت محاولات لغز اليوم. جرّب حظك في المراحل أو اللعب الجماعي!';
    btnPlayDaily.textContent = 'شوف نتيجة لغز اليوم 📊';
  } else if (daily && daily.date === todayKey && daily.attemptsUsed > 0) {
    homeDailyStatusEl.textContent = `لغز اليوم شغّال — فاضل لك ${MAX_ATTEMPTS - daily.attemptsUsed} محاولات.`;
    btnPlayDaily.textContent = 'كمّل لغز اليوم 🎯';
  } else if (dailyPuzzle) {
    homeDailyStatusEl.textContent = `تصنيف النهارده: ${dailyPuzzle.category} — لغز جديد مستنيك!`;
    btnPlayDaily.textContent = 'العب لغز اليوم 🎯';
  } else {
    homeDailyStatusEl.textContent = 'لغز جديد مستنيك النهارده!';
    btnPlayDaily.textContent = 'العب لغز اليوم 🎯';
  }

  renderStagesLadder();
}

function renderStagesLadder() {
  if (!stagesLadderEl) return;
  const stageIds = puzzleMeta.stageIds;
  const totalStages = stageIds.length;
  const currentIdx = Math.min(totalStages, Math.max(0, gameState.currentStageIndex || 0));

  if (ladderProgressBadgeEl) {
    ladderProgressBadgeEl.textContent =
      totalStages > 0 && currentIdx >= totalStages
        ? `مكتمل (${totalStages}/${totalStages}) 🏆`
        : `المرحلة ${currentIdx + 1} من ${totalStages || 47}`;
  }

  stagesLadderEl.innerHTML = '';
  const perRow = 4;
  const waveOffsets = [-8, 6, -4, 8, -6, 5, -9, 4];

  for (let rowStart = 0; rowStart < totalStages; rowStart += perRow) {
    const rowEl = document.createElement('div');
    const rowIndex = Math.floor(rowStart / perRow);
    rowEl.className = `snake-row${rowIndex % 2 === 1 ? ' is-reverse' : ''}`;

    const slice = stageIds.slice(rowStart, rowStart + perRow);
    slice.forEach((puzzleId, offsetInRow) => {
      const idx = rowStart + offsetInRow;
      const isSolved = Boolean(gameState.solvedPuzzles[puzzleId]);
      const isCurrent = idx === currentIdx;
      const isLocked = idx > currentIdx && !isSolved;

      const cell = document.createElement('div');
      cell.className = 'snake-cell';
      cell.style.transform = `translateY(${waveOffsets[(idx * 3 + rowIndex) % waveOffsets.length]}px)`;

      if (isCurrent) {
        const pointer = document.createElement('span');
        pointer.className = 'stage-pointer';
        pointer.setAttribute('aria-hidden', 'true');
        pointer.textContent = '⬇️';
        cell.appendChild(pointer);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'listitem');
      btn.className = `stage-node ${isCurrent ? 'is-current' : isSolved ? 'is-solved' : 'is-locked'}`;
      const stageNum = idx + 1;

      if (isLocked) {
        btn.disabled = true;
        btn.setAttribute('aria-label', `المرحلة ${stageNum} مقفولة`);
        btn.innerHTML = `<span class="stage-node-num">${stageNum}</span><span class="stage-node-icon" aria-hidden="true">🔒</span>`;
      } else if (isCurrent) {
        btn.setAttribute('aria-label', `المرحلة ${stageNum} متاحة الآن — اضغط للعب`);
        btn.innerHTML = `<span class="stage-node-num">${stageNum}</span><span class="stage-node-icon" aria-hidden="true">▶️</span>`;
        btn.addEventListener('click', () => startStageRound(idx));
      } else {
        btn.setAttribute('aria-label', `المرحلة ${stageNum} محلولة — اضغط لإعادة اللعب`);
        btn.innerHTML = `<span class="stage-node-num">${stageNum}</span><span class="stage-node-icon" aria-hidden="true">✅</span>`;
        btn.addEventListener('click', () => startStageRound(idx));
      }

      cell.appendChild(btn);
      rowEl.appendChild(cell);
    });
    stagesLadderEl.appendChild(rowEl);
  }
}

async function startDailyRound() {
  const todayKey = getLocalDateKey();
  let puzzle = puzzleMeta.dailySummary;
  try {
    const res = await fetchDailyPuzzle(todayKey);
    puzzle = res.puzzle;
    puzzleMeta.dailySummary = puzzle;
  } catch {
    showToast('تعذر تحميل لغز اليوم.');
    return;
  }
  const saved = gameState.dailyState;
  if (saved && saved.date === todayKey && saved.puzzleId === puzzle.id) {
    currentRound = {
      mode: 'daily', puzzle, attemptsUsed: saved.attemptsUsed || 0,
      guesses: Array.isArray(saved.guesses) ? [...saved.guesses] : [],
      hint1Used: Boolean(saved.hint1Used), hint2Used: Boolean(saved.hint2Used), hint3Used: Boolean(saved.hint3Used),
      hints: Array.isArray(saved.hints) ? [...saved.hints] : ['', '', ''],
      revealedAnswer: saved.revealedAnswer || '', revealedExplanation: saved.revealedExplanation || '',
      status: saved.status || 'playing', pointsAwarded: saved.pointsAwarded || 0, starsAwarded: saved.starsAwarded || 0,
      alreadySolvedBefore: false,
    };
    if (currentRound.status !== 'playing') { renderResult(false); switchView('result'); return; }
  } else {
    currentRound = {
      mode: 'daily', puzzle, attemptsUsed: 0, guesses: [],
      hint1Used: false, hint2Used: false, hint3Used: false, hints: ['', '', ''],
      revealedAnswer: '', revealedExplanation: '', status: 'playing', pointsAwarded: 0, starsAwarded: 0, alreadySolvedBefore: false,
    };
    persistDailyState();
  }
  switchView('play'); renderPlay(); guessInput.focus();
}

async function startStageRound(requestedIndex = null) {
  if (requestedIndex === null && gameState.activeRound && gameState.activeRound.status === 'playing') {
    const restored = await restoreRoundFromStorage(gameState.activeRound);
    if (restored) { currentRound = restored; switchView('play'); renderPlay(); guessInput.focus(); return; }
  }
  const totalStages = puzzleMeta.totalStages || 47;
  let stageIndex = requestedIndex !== null ? requestedIndex : (gameState.currentStageIndex || 0);
  if (stageIndex >= totalStages) {
    stageIndex = 0; gameState.currentStageIndex = 0; saveGameState(gameState);
    showToast('مبروك خلصت كل المراحل! بدأنا من المرحلة 1 من تاني 🏆');
  }
  let puzzle;
  try { puzzle = (await fetchStagePuzzle(stageIndex)).puzzle; }
  catch { showToast('تعذر تحميل المرحلة.'); return; }

  currentRound = {
    mode: 'stage', stageIndex, puzzle, attemptsUsed: 0, guesses: [],
    hint1Used: false, hint2Used: false, hint3Used: false, hints: ['', '', ''],
    revealedAnswer: '', revealedExplanation: '', status: 'playing', pointsAwarded: 0, starsAwarded: 0,
    alreadySolvedBefore: Boolean(gameState.solvedPuzzles[puzzle.id]),
  };
  persistDailyState(); switchView('play'); renderPlay(); guessInput.focus();
}

async function restoreRoundFromStorage(saved) {
  if (!saved || !saved.puzzleId) return null;
  let puzzle = null;
  try { puzzle = (await fetchPuzzleById(saved.puzzleId)).puzzle; } catch { return null; }
  if (!puzzle) return null;
  return {
    mode: saved.mode || 'stage',
    stageIndex: typeof saved.stageIndex === 'number' ? saved.stageIndex : undefined,
    puzzle, attemptsUsed: saved.attemptsUsed || 0,
    guesses: Array.isArray(saved.guesses) ? [...saved.guesses] : [],
    hint1Used: Boolean(saved.hint1Used), hint2Used: Boolean(saved.hint2Used), hint3Used: Boolean(saved.hint3Used),
    hints: Array.isArray(saved.hints) ? [...saved.hints] : ['', '', ''],
    revealedAnswer: saved.revealedAnswer || '', revealedExplanation: saved.revealedExplanation || '',
    status: saved.status || 'playing', pointsAwarded: saved.pointsAwarded || 0, starsAwarded: saved.starsAwarded || 0,
    alreadySolvedBefore: Boolean(saved.alreadySolvedBefore || gameState.solvedPuzzles[puzzle.id]),
  };
}

function persistDailyState() {
  if (!currentRound) return;
  gameState.activeRound = {
    mode: currentRound.mode, stageIndex: currentRound.stageIndex, puzzleId: currentRound.puzzle.id,
    attemptsUsed: currentRound.attemptsUsed, guesses: currentRound.guesses,
    hint1Used: currentRound.hint1Used, hint2Used: currentRound.hint2Used, hint3Used: Boolean(currentRound.hint3Used),
    hints: Array.isArray(currentRound.hints) ? currentRound.hints : ['', '', ''],
    revealedAnswer: currentRound.revealedAnswer || '', revealedExplanation: currentRound.revealedExplanation || '',
    status: currentRound.status, pointsAwarded: currentRound.pointsAwarded, starsAwarded: currentRound.starsAwarded || 0,
    alreadySolvedBefore: currentRound.alreadySolvedBefore,
  };
  if (currentRound.mode === 'daily') {
    gameState.dailyState = {
      date: getLocalDateKey(), puzzleId: currentRound.puzzle.id, attemptsUsed: currentRound.attemptsUsed,
      guesses: currentRound.guesses, hint1Used: currentRound.hint1Used, hint2Used: currentRound.hint2Used,
      hint3Used: Boolean(currentRound.hint3Used), hints: Array.isArray(currentRound.hints) ? currentRound.hints : ['', '', ''],
      revealedAnswer: currentRound.revealedAnswer || '', revealedExplanation: currentRound.revealedExplanation || '',
      status: currentRound.status, pointsAwarded: currentRound.pointsAwarded, starsAwarded: currentRound.starsAwarded || 0,
    };
  }
  saveGameState(gameState);
}

function renderPlay() {
  if (!currentRound) return;
  const { mode, stageIndex, puzzle, attemptsUsed, guesses, hint1Used, hint2Used, alreadySolvedBefore } = currentRound;
  const totalStages = puzzleMeta.totalStages || 47;

  if (mode === 'group') {
    const total = groupSession.room ? groupSession.room.puzzleIds.length : 5;
    playModeLabelEl.textContent = `سباق جماعي (${(stageIndex ?? 0) + 1} من ${total})`;
    playModeNoteEl.textContent = 'تقدمك بيظهر لصحابك في الغرفة أول بأول!';
  } else if (mode === 'stage') {
    playModeLabelEl.textContent = `المرحلة ${(stageIndex ?? 0) + 1} من ${totalStages}`;
    playModeNoteEl.textContent = alreadySolvedBefore
      ? 'المرحلة دي محلولة قبل كده — تقدر تلعبها للتسلية بدون نقاط إضافية.'
      : 'حل المرحلة عشان تفتح المرحلة اللي بعدها وتكسب نقاط!';
  } else {
    playModeLabelEl.textContent = 'لغز اليوم';
    playModeNoteEl.textContent = 'الإجابة الصح بتزود نقاطك وسلسلة الأيام.';
  }

  playCategoryLabelEl.textContent = puzzle.category;
  if (playStageEl) {
    let hash = 0;
    for (let i = 0; i < puzzle.id.length; i += 1) hash = (hash * 31 + puzzle.id.charCodeAt(i)) % 997;
    const landmark = LANDMARK_BACKGROUNDS[hash % LANDMARK_BACKGROUNDS.length];
    playStageEl.style.backgroundImage = `linear-gradient(rgba(255, 255, 255, 0.56), rgba(255, 250, 242, 0.72)), url('${landmark.url}')`;
  }
  playEmojisEl.textContent = puzzle.emojis.join(' ');
  playEmojisEl.setAttribute('aria-label', `إيموجي اللغز: ${puzzle.emojis.join(' ')}`);

  playAttemptsTextEl.textContent = `المحاولات المتبقية: ${Math.max(0, MAX_ATTEMPTS - attemptsUsed)} من ${MAX_ATTEMPTS}`;
  playAttemptsDotsEl.innerHTML = '';
  for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
    const dot = document.createElement('span');
    dot.className = `attempt-dot${i < attemptsUsed ? ' is-used' : ''}`;
    playAttemptsDotsEl.appendChild(dot);
  }

  const hint3Used = Boolean(currentRound.hint3Used);
  const starHintsLeft = Math.max(0, MAX_STAR_HINTS - ((hint1Used ? 1 : 0) + (hint2Used ? 1 : 0)));
  playStarHintsLeftEl.textContent = starHintsLeft > 0
    ? `تلميحات النجوم في السؤال ده: ${starHintsLeft} من ${MAX_STAR_HINTS}`
    : !hint3Used ? 'خلصت تلميحين النجوم — التلميح التالت بإعلان 🎬' : 'تم استخدام كل تلميحات السؤال ده';

  if (hint1Used && hint2Used && hint3Used) {
    btnHint.disabled = true;
    btnHint.textContent = '💡 خلصت تلميحات السؤال';
  } else {
    btnHint.disabled = false;
    if (!hint1Used) btnHint.textContent = `💡 اطلب تلميح 1 (${HINT_1_STAR_COST} 🌟)`;
    else if (!hint2Used) btnHint.textContent = `💡 اطلب تلميح 2 (${HINT_2_STAR_COST} 🌟)`;
    else btnHint.textContent = adManager.isConfigured() ? '🎬 تلميح إضافي (بإعلان)' : '🎬 تلميح إضافي (بإعلان - غير مفعّل)';
  }

  const hintsList = [];
  const roundHints = currentRound.hints || ['', '', ''];
  if (hint1Used && roundHints[0]) hintsList.push(`تلميح 1: ${roundHints[0]}`);
  if (hint2Used && roundHints[1]) hintsList.push(`تلميح 2: ${roundHints[1]}`);
  if (hint3Used && roundHints[2]) hintsList.push(`تلميح إضافي: ${roundHints[2]}`);

  if (hintsList.length > 0) {
    playHintsBoxEl.hidden = false;
    playHintsBoxEl.innerHTML = hintsList.map((h) => `<div class="hint-item">${escapeHtml(h)}</div>`).join('');
  } else {
    playHintsBoxEl.hidden = true; playHintsBoxEl.innerHTML = '';
  }

  if (guesses.length > 0) {
    playGuessesHistoryEl.hidden = false;
    playGuessesChipsEl.innerHTML = guesses.map((g) => `<span class="guess-chip">${escapeHtml(g)}</span>`).join('');
  } else {
    playGuessesHistoryEl.hidden = true; playGuessesChipsEl.innerHTML = '';
  }

  clearFeedback();
  guessInput.value = '';
  if (arabicKeyboardEl) arabicKeyboardEl.hidden = true;
}

function showFeedback(message, type = 'info') {
  playFeedbackEl.textContent = message;
  playFeedbackEl.className = `feedback-banner is-${type}`;
  playFeedbackEl.hidden = false;
}
function clearFeedback() { playFeedbackEl.hidden = true; playFeedbackEl.textContent = ''; }

async function handleGuessSubmit(event) {
  if (event) event.preventDefault();
  if (!currentRound || currentRound.status !== 'playing') return;
  const guess = guessInput.value.trim();
  if (!guess) { showFeedback('اكتب إجابة الأول أو اختار حروف من اللوحة.', 'info'); guessInput.focus(); return; }
  if (currentRound.guesses.some((g) => g === guess)) { showFeedback('جرّبت الكلمة دي قبل كده، فكّر في تخمين تاني!', 'info'); return; }

  const nextAttemptCount = currentRound.attemptsUsed + 1;
  btnSubmitGuess.disabled = true;
  let result;
  try { result = await checkPuzzleAnswer(currentRound.puzzle.id, guess, nextAttemptCount); }
  catch (err) { btnSubmitGuess.disabled = false; showFeedback(err.message || 'حصل خطأ أثناء التحقق من الإجابة.', 'error'); return; }
  btnSubmitGuess.disabled = false;

  currentRound.attemptsUsed = nextAttemptCount;
  currentRound.guesses.push(guess);

  if (result.correct) {
    currentRound.revealedAnswer = result.answer;
    currentRound.revealedExplanation = result.explanation;
    playSuccessSound(gameState.settings.soundMuted);
    finishRound('won');
    return;
  }

  playWrongSound(gameState.settings.soundMuted);
  if (result.lost || currentRound.attemptsUsed >= MAX_ATTEMPTS) {
    currentRound.revealedAnswer = result.answer || '';
    currentRound.revealedExplanation = result.explanation || '';
    finishRound('lost');
    return;
  }

  persistDailyState();
  renderPlay();
  showFeedback(`قريبة بس مش هي! فاضل لك ${MAX_ATTEMPTS - currentRound.attemptsUsed} محاولات.`, 'error');
  guessInput.focus();
}

async function unlockHint(hintNumber) {
  if (!currentRound || currentRound.status !== 'playing') return;
  const field = hintNumber === 1 ? 'hint1Used' : hintNumber === 2 ? 'hint2Used' : 'hint3Used';
  if (currentRound[field]) return;
  playTapSound(gameState.settings.soundMuted);

  if (hintNumber <= MAX_STAR_HINTS) {
    const cost = hintNumber === 1 ? HINT_1_STAR_COST : HINT_2_STAR_COST;
    const starsBalance = gameState.stars ?? 0;
    if (starsBalance < cost) { showFeedback(`معكش نجوم كفاية (${cost} 🌟)! حل ألغاز أكتر عشان تكسب نجوم.`, 'info'); return; }
    try {
      const res = await requestPuzzleHint(currentRound.puzzle.id, hintNumber);
      gameState.stars = starsBalance - cost;
      currentRound[field] = true;
      currentRound.hints = currentRound.hints || ['', '', ''];
      currentRound.hints[hintNumber - 1] = res.hint || '';
      persistDailyState(); updateHeaderStats(); renderPlay();
    } catch (err) { showFeedback(err.message || 'تعذر فتح التلميح.', 'error'); }
    return;
  }

  if (!adManager.isConfigured()) {
    showFeedback('خلصت تلميحين النجوم للسؤال ده! التلميح التالت بالإعلان هيتفعّل فور ربط مزود الإعلانات.', 'info');
    return;
  }
  const res = await adManager.requestRewardedHint();
  if (!res.rewarded) { showFeedback('لازم تكمل مشاهدة الإعلان عشان يتفتح التلميح الإضافي.', 'info'); return; }
  try {
    const hintRes = await requestPuzzleHint(currentRound.puzzle.id, 3);
    currentRound[field] = true;
    currentRound.hints = currentRound.hints || ['', '', ''];
    currentRound.hints[2] = hintRes.hint || '';
    persistDailyState(); renderPlay();
  } catch (err) { showFeedback(err.message || 'تعذر فتح التلميح.', 'error'); }
}

function handleHint() {
  if (!currentRound || currentRound.status !== 'playing') return;
  return unlockHint(!currentRound.hint1Used ? 1 : !currentRound.hint2Used ? 2 : 3);
}

async function finishRound(outcome) {
  if (!currentRound) return;
  currentRound.status = outcome;
  let roundPoints = 0; let roundStars = 0;
  const puzzleId = currentRound.puzzle.id;

  if (outcome === 'won') {
    const attemptIndex = Math.min(MAX_ATTEMPTS - 1, Math.max(0, currentRound.attemptsUsed - 1));
    const potentialPoints = POINTS_BY_ATTEMPT[attemptIndex];
    const potentialStars = currentRound.mode === 'daily' ? 2 : 1;

    if (currentRound.mode === 'group') {
      roundPoints = 0; roundStars = 0;
    } else if (!gameState.solvedPuzzles[puzzleId]) {
      roundPoints = potentialPoints; roundStars = potentialStars;
      gameState.points += roundPoints;
      gameState.stars = (gameState.stars ?? 0) + roundStars;
      gameState.solvedPuzzles[puzzleId] = {
        points: roundPoints, stars: roundStars, attempts: currentRound.attemptsUsed,
        solvedAt: new Date().toISOString(), mode: currentRound.mode,
      };
    }

    if (currentRound.mode === 'stage') {
      const totalStages = puzzleMeta.totalStages || 47;
      gameState.currentStageIndex = Math.min(totalStages, Math.max(gameState.currentStageIndex || 0, (currentRound.stageIndex ?? 0) + 1));
    }
    if (currentRound.mode === 'daily') {
      const todayKey = getLocalDateKey(); const yesterdayKey = getYesterdayDateKey();
      if (gameState.lastDailySolvedDate === yesterdayKey) gameState.streak += 1;
      else if (gameState.lastDailySolvedDate !== todayKey) gameState.streak = 1;
      gameState.lastDailySolvedDate = todayKey;
      gameState.bestStreak = Math.max(gameState.bestStreak || 0, gameState.streak);
    }
  }

  if (currentRound.mode === 'group' && groupSession.code && groupSession.room) {
    groupSession.raceStageIndex = Math.max(groupSession.raceStageIndex, (currentRound.stageIndex ?? 0) + 1);
    if (outcome === 'won') {
      roundPoints = POINTS_BY_ATTEMPT[Math.min(MAX_ATTEMPTS - 1, Math.max(0, currentRound.attemptsUsed - 1))];
      groupSession.raceScore += roundPoints;
    }
    updateGroupProgress(groupSession.code, groupSession.playerId, {
      stageIndex: groupSession.raceStageIndex, score: groupSession.raceScore,
      finished: groupSession.raceStageIndex >= groupSession.room.puzzleIds.length,
    }).then((res) => { if (res.room) groupSession.room = res.room; }).catch(() => {});
  }

  currentRound.pointsAwarded = roundPoints; currentRound.starsAwarded = roundStars;
  persistDailyState();
  adManager.setRoundsSinceInterstitial(gameState.roundsSinceInterstitial || 0);
  await adManager.maybeShowInterstitialAfterRound();
  gameState.roundsSinceInterstitial = adManager.roundsSinceInterstitial;
  saveGameState(gameState);
  updateHeaderStats(); renderResult(outcome === 'won'); switchView('result');
}

function renderResult(withConfetti) {
  if (!currentRound) return;
  const { status, puzzle, attemptsUsed, pointsAwarded, mode, alreadySolvedBefore } = currentRound;

  if (status === 'won') {
    resultIconEl.textContent = '🎉'; resultTitleEl.textContent = 'برافو عليك! فكّيتها!';
    resultSubtitleEl.textContent = alreadySolvedBefore
      ? `حلّيتها في ${attemptsUsed} محاولات (محلول مسبقًا بدون نقاط إضافية).`
      : `عبقري! وصلت للإجابة في ${attemptsUsed} من ${MAX_ATTEMPTS} محاولات.`;
    if (withConfetti) triggerConfetti();
  } else {
    resultIconEl.textContent = '😅'; resultTitleEl.textContent = 'خلصت المحاولات!';
    resultSubtitleEl.textContent = 'كانت قريبة جدًا، شوف الإجابة وجرّب لغز تاني.';
  }

  resultEmojisEl.textContent = puzzle.emojis.join(' ');
  resultAnswerTextEl.textContent = currentRound.revealedAnswer || '';
  resultExplanationEl.textContent = currentRound.revealedExplanation || '';
  resultRoundPointsEl.textContent = `+${pointsAwarded}`;
  resultRoundStarsEl.textContent = `+${currentRound.starsAwarded || 0} 🌟`;
  resultStreakEl.textContent = `${gameState.streak} 🔥`;

  if (btnNextStage) {
    const totalStages = puzzleMeta.totalStages || 47;
    const isStageNext = mode === 'stage' && gameState.currentStageIndex < totalStages;
    const isGroupNext = mode === 'group' && groupSession.room && groupSession.raceStageIndex < groupSession.room.puzzleIds.length;
    btnNextStage.hidden = !(isStageNext || isGroupNext);
    if (isStageNext) btnNextStage.textContent = `المرحلة ${gameState.currentStageIndex + 1} من ${totalStages} ➡️`;
    else if (isGroupNext) btnNextStage.textContent = `المرحلة ${groupSession.raceStageIndex + 1} في السباق ➡️`;
  }
  if (btnResultGroup) btnResultGroup.hidden = mode !== 'group';
}

function triggerConfetti() {
  if (!confettiLayerEl) return;
  confettiLayerEl.innerHTML = '';
  const colors = ['#0d9488', '#f59e0b', '#e11d48', '#3b82f6', '#16a34a'];
  for (let i = 0; i < 28; i += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.backgroundColor = colors[i % colors.length];
    piece.style.animationDelay = `${Math.random() * 0.4}s`;
    confettiLayerEl.appendChild(piece);
  }
  setTimeout(() => { confettiLayerEl.innerHTML = ''; }, 2600);
}

async function handleShareResult() {
  if (!currentRound) return;
  const { status, puzzle, attemptsUsed, pointsAwarded, mode } = currentRound;
  const boxes = [];
  for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
    if (status === 'won' && i === attemptsUsed - 1) boxes.push('🟩');
    else if (i < attemptsUsed) boxes.push('🟥');
    else boxes.push('⬜');
  }
  const modeTitle = mode === 'daily' ? 'لغز اليوم' : mode === 'group' ? 'سباق جماعي' : 'المراحل';
  const statusLine = status === 'won'
    ? `فكّيتها في ${attemptsUsed}/${MAX_ATTEMPTS} محاولات (+${pointsAwarded} نقطة)`
    : `مافكّيتهاش المرة دي (${attemptsUsed}/${MAX_ATTEMPTS})`;
  const shareText = [`🇪🇬 فكّها بالمصري — ${modeTitle}`, `${puzzle.emojis.join(' ')} (${puzzle.category})`, boxes.join(''), statusLine, 'تقدر تفكّها إنت؟ جرّب هنا:', window.location.href].join('\n');

  if (navigator.share) {
    try { await navigator.share({ title: 'فكّها بالمصري', text: shareText }); showToast('تمت المشاركة بنجاح!'); return; } catch {}
  }
  try { await navigator.clipboard.writeText(shareText); showToast('اتنسخت رسالة التحدي! ابعتها لصاحبك دلوقتي 📲'); }
  catch { showToast('اتنسخت رسالة التحدي! 📲'); }
}

function renderSettings() {
  toggleSoundMuted.checked = Boolean(gameState.settings.soundMuted);
  toggleAdsEnabled.checked = Boolean(gameState.settings.adsEnabled);
  settingsAdsDescEl.textContent = adManager.config.provider && adManager.config.publisherId
    ? (gameState.settings.adsEnabled ? 'الإعلانات مفعّلة.' : 'تم إيقاف الإعلانات بناءً على اختيارك.')
    : 'مزود الإعلانات غير مهيأ حاليًا؛ أماكن الإعلان مخفية.';
}

function buildArabicKeyboard() {
  arabicKeyboardEl.innerHTML = '';
  ARABIC_KEYBOARD_ROWS.forEach((row) => {
    const rowEl = document.createElement('div'); rowEl.className = 'kb-row';
    row.forEach((char) => {
      const keyBtn = document.createElement('button');
      keyBtn.type = 'button'; keyBtn.className = 'kb-key'; keyBtn.textContent = char;
      keyBtn.setAttribute('aria-label', `حرف ${char}`);
      keyBtn.addEventListener('click', () => { playTapSound(gameState.settings.soundMuted); guessInput.value += char; guessInput.focus(); });
      rowEl.appendChild(keyBtn);
    });
    arabicKeyboardEl.appendChild(rowEl);
  });
  const actionRow = document.createElement('div'); actionRow.className = 'kb-row';
  const spaceBtn = document.createElement('button'); spaceBtn.type = 'button'; spaceBtn.className = 'kb-key kb-key-wide'; spaceBtn.textContent = 'مسافة';
  spaceBtn.addEventListener('click', () => { playTapSound(gameState.settings.soundMuted); guessInput.value += ' '; guessInput.focus(); });
  const backspaceBtn = document.createElement('button'); backspaceBtn.type = 'button'; backspaceBtn.className = 'kb-key kb-key-action'; backspaceBtn.textContent = '⌫ مسح';
  backspaceBtn.addEventListener('click', () => { playTapSound(gameState.settings.soundMuted); guessInput.value = guessInput.value.slice(0, -1); guessInput.focus(); });
  const clearBtn = document.createElement('button'); clearBtn.type = 'button'; clearBtn.className = 'kb-key kb-key-action'; clearBtn.textContent = 'تنظيف';
  clearBtn.addEventListener('click', () => { playTapSound(gameState.settings.soundMuted); guessInput.value = ''; guessInput.focus(); });
  actionRow.append(spaceBtn, backspaceBtn, clearBtn);
  arabicKeyboardEl.appendChild(actionRow);
}

function openModal(modalEl) { modalEl.hidden = false; const b = modalEl.querySelector('button'); if (b) b.focus(); }
function closeModal(modalEl) { modalEl.hidden = true; }
function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function showGroupEntryFeedback(message, type = 'error') {
  groupEntryFeedbackEl.textContent = message; groupEntryFeedbackEl.className = `feedback-banner is-${type}`; groupEntryFeedbackEl.hidden = false;
}
function clearGroupEntryFeedback() { groupEntryFeedbackEl.hidden = true; groupEntryFeedbackEl.textContent = ''; }

function renderGroupView() {
  const inRoom = Boolean(groupSession.code && groupSession.room);
  groupEntryPanelEl.hidden = inRoom; groupRoomPanelEl.hidden = !inRoom;
  if (!inRoom) return;
  const room = groupSession.room;
  groupRoomCodeEl.textContent = room.code;
  const isHost = room.hostId === groupSession.playerId;
  const totalPuzzles = room.puzzleIds.length;
  if (room.status === 'lobby') {
    btnGroupRaceAction.disabled = !isHost;
    btnGroupRaceAction.textContent = isHost ? 'ابدأ السباق للجميع 🏁' : 'في انتظار صاحب الغرفة يبدأ السباق... ⏳';
  } else if (groupSession.raceStageIndex >= totalPuzzles) {
    btnGroupRaceAction.disabled = true; btnGroupRaceAction.textContent = 'خلّصت كل مراحل السباق! 🏆';
  } else {
    btnGroupRaceAction.disabled = false;
    btnGroupRaceAction.textContent = groupSession.raceStageIndex === 0 ? 'ادخل السباق الآن 🎮' : `كمّل السباق (المرحلة ${groupSession.raceStageIndex + 1} من ${totalPuzzles}) 🎮`;
  }

  const sortedPlayers = [...room.players].sort((a, b) => (b.stageIndex !== a.stageIndex ? b.stageIndex - a.stageIndex : b.score - a.score));
  groupPlayersListEl.innerHTML = sortedPlayers.map((player) => {
    const isMe = player.id === groupSession.playerId;
    const pct = Math.round((player.stageIndex / totalPuzzles) * 100);
    const statusText = player.finished ? '🏆 خلّص السباق' : `المرحلة ${player.stageIndex} من ${totalPuzzles}`;
    return `<div class="group-player-row${isMe ? ' is-me' : ''}"><div class="group-player-top"><span>${escapeHtml(player.name)}${isMe ? ' (أنت)' : ''}${player.id === room.hostId ? ' 👑' : ''}</span><span>${statusText} • ${player.score} نقطة</span></div><div class="group-progress-track"><div class="group-progress-fill" style="width: ${pct}%"></div></div></div>`;
  }).join('');

  groupChatMessagesEl.innerHTML = (room.chat || []).map((msg) => msg.isSystem
    ? `<div class="chat-msg is-system">${escapeHtml(msg.text)}</div>`
    : `<div class="chat-msg"><div class="chat-msg-head"><span>${escapeHtml(msg.senderName)}</span><span>${escapeHtml(msg.time || '')}</span></div><div class="chat-msg-text">${escapeHtml(msg.text)}</div></div>`).join('');
  groupChatMessagesEl.scrollTop = groupChatMessagesEl.scrollHeight;
}

function startGroupPolling() {
  stopGroupPolling();
  groupSession.pollTimer = setInterval(async () => {
    if (!groupSession.code || currentView !== 'group') return;
    try { const data = await fetchGroupRoom(groupSession.code); if (data.room) { groupSession.room = data.room; renderGroupView(); } } catch {}
  }, 1500);
}
function stopGroupPolling() { if (groupSession.pollTimer) { clearInterval(groupSession.pollTimer); groupSession.pollTimer = null; } }

async function startGroupStageRound(stageIndex = groupSession.raceStageIndex) {
  if (!groupSession.room) return;
  const puzzleId = groupSession.room.puzzleIds[stageIndex];
  if (!puzzleId) { showToast('خلصت كل ألغاز السباق!'); switchView('group'); return; }
  let puzzle;
  try { puzzle = (await fetchPuzzleById(puzzleId)).puzzle; }
  catch { showToast('تعذر تحميل لغز السباق.'); switchView('group'); return; }
  stopGroupPolling();
  currentRound = {
    mode: 'group', stageIndex, puzzle, attemptsUsed: 0, guesses: [],
    hint1Used: false, hint2Used: false, hint3Used: false, hints: ['', '', ''],
    revealedAnswer: '', revealedExplanation: '', status: 'playing', pointsAwarded: 0, starsAwarded: 0, alreadySolvedBefore: false,
  };
  switchView('play'); renderPlay(); guessInput.focus();
}

async function handleCreateGroup() {
  clearGroupEntryFeedback();
  const name = groupPlayerNameInput.value.trim();
  if (!name) { showGroupEntryFeedback('الشرط الوحيد للدخول إنك تكتب اسمك الأول.'); groupPlayerNameInput.focus(); return; }
  try {
    const data = await createGroupRoom(name);
    groupSession.code = data.code; groupSession.playerId = data.playerId; groupSession.name = name;
    groupSession.room = data.room; groupSession.raceStageIndex = 0; groupSession.raceScore = 0;
    renderGroupView(); startGroupPolling(); showToast(`تم إنشاء الغرفة! الكود: ${data.code}`);
  } catch (err) { showGroupEntryFeedback(err.message); }
}

async function handleJoinGroup(event) {
  event.preventDefault(); clearGroupEntryFeedback();
  const name = groupPlayerNameInput.value.trim();
  const code = groupJoinCodeInput.value.trim().toUpperCase();
  if (!name) { showGroupEntryFeedback('اكتب اسمك الأول عشان تدخل المجموعة.'); groupPlayerNameInput.focus(); return; }
  if (!code) { showGroupEntryFeedback('اكتب كود الغرفة اللي بعتهولك صاحبك.'); groupJoinCodeInput.focus(); return; }
  try {
    const data = await joinGroupRoom(code, name);
    groupSession.code = data.code; groupSession.playerId = data.playerId; groupSession.name = name;
    groupSession.room = data.room; groupSession.raceStageIndex = 0; groupSession.raceScore = 0;
    renderGroupView(); startGroupPolling(); showToast(`أهلاً بيك يا ${name} في الغرفة ${data.code}!`);
  } catch (err) { showGroupEntryFeedback(err.message); }
}

async function handleGroupRaceAction() {
  if (!groupSession.room) return;
  if (groupSession.room.status === 'lobby') {
    try { const data = await startGroupRace(groupSession.code, groupSession.playerId); groupSession.room = data.room; startGroupStageRound(0); }
    catch (err) { showToast(err.message); }
    return;
  }
  startGroupStageRound(groupSession.raceStageIndex);
}

async function handleGroupChatSubmit(event) {
  event.preventDefault();
  if (!groupSession.code || !groupSession.playerId) return;
  const text = groupChatInput.value.trim();
  if (!text) return;
  try {
    const data = await sendGroupChat(groupSession.code, groupSession.playerId, text);
    groupChatInput.value = '';
    if (data.room) { groupSession.room = data.room; renderGroupView(); }
  } catch (err) { showToast(err.message); }
}

async function handleLeaveGroup() {
  if (groupSession.code && groupSession.playerId) { try { await leaveGroupRoom(groupSession.code, groupSession.playerId); } catch {} }
  stopGroupPolling();
  groupSession.code = null; groupSession.playerId = null; groupSession.room = null;
  groupSession.raceStageIndex = 0; groupSession.raceScore = 0;
  renderGroupView(); showToast('خرجت من المجموعة.');
}

function isMobileTouchDevice() {
  return (window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0) && window.innerWidth <= 900;
}

function bindEvents() {
  document.getElementById('btn-brand').addEventListener('click', () => switchView('home'));
  btnPlayStage.addEventListener('click', () => startStageRound());
  btnPlayDaily.addEventListener('click', startDailyRound);
  document.getElementById('btn-open-group').addEventListener('click', () => switchView('group'));
  document.getElementById('btn-group-home').addEventListener('click', () => switchView('home'));
  document.getElementById('btn-create-group').addEventListener('click', handleCreateGroup);
  document.getElementById('group-join-form').addEventListener('submit', handleJoinGroup);
  btnGroupRaceAction.addEventListener('click', handleGroupRaceAction);
  document.getElementById('group-chat-form').addEventListener('submit', handleGroupChatSubmit);
  document.getElementById('btn-leave-group').addEventListener('click', handleLeaveGroup);
  document.getElementById('btn-copy-room-code').addEventListener('click', async () => {
    if (!groupSession.code) return;
    try { await navigator.clipboard.writeText(groupSession.code); showToast(`اتنسخ كود الغرفة: ${groupSession.code}`); }
    catch { showToast(`كود الغرفة: ${groupSession.code}`); }
  });
  document.getElementById('btn-home-help').addEventListener('click', () => openModal(modalInstructions));
  document.getElementById('btn-open-help').addEventListener('click', () => openModal(modalInstructions));
  document.getElementById('btn-close-help').addEventListener('click', () => closeModal(modalInstructions));
  document.getElementById('btn-help-start').addEventListener('click', () => closeModal(modalInstructions));
  document.getElementById('btn-open-settings').addEventListener('click', () => switchView('settings'));
  document.getElementById('btn-play-home').addEventListener('click', () => switchView('home'));
  document.getElementById('btn-settings-home').addEventListener('click', () => switchView('home'));

  guessForm.addEventListener('submit', handleGuessSubmit);
  const showKeyboardOnMobileTap = () => { if (arabicKeyboardEl) arabicKeyboardEl.hidden = !isMobileTouchDevice(); };
  guessInput.addEventListener('focus', showKeyboardOnMobileTap);
  guessInput.addEventListener('click', showKeyboardOnMobileTap);
  btnHint.addEventListener('click', handleHint);

  btnNextStage.addEventListener('click', () => {
    if (currentRound && currentRound.mode === 'group') startGroupStageRound(groupSession.raceStageIndex);
    else startStageRound(gameState.currentStageIndex);
  });
  if (btnResultGroup) btnResultGroup.addEventListener('click', () => switchView('group'));
  document.getElementById('btn-share-result').addEventListener('click', handleShareResult);
  document.getElementById('btn-result-home').addEventListener('click', () => switchView('home'));

  toggleSoundMuted.addEventListener('change', (e) => {
    gameState.settings.soundMuted = e.target.checked; saveGameState(gameState);
    showToast(e.target.checked ? 'تم كتم الصوت 🔇' : 'تم تشغيل الصوت 🔊');
  });
  toggleAdsEnabled.addEventListener('change', (e) => {
    gameState.settings.adsEnabled = e.target.checked; adManager.setAdsEnabled(e.target.checked);
    saveGameState(gameState); renderSettings();
    showToast(e.target.checked ? 'تم تفعيل الإعلانات (عند توفرها).' : 'تم إيقاف الإعلانات.');
  });
  document.getElementById('btn-reset-progress').addEventListener('click', () => openModal(modalConfirmReset));
  document.getElementById('btn-close-reset').addEventListener('click', () => closeModal(modalConfirmReset));
  document.getElementById('btn-cancel-reset').addEventListener('click', () => closeModal(modalConfirmReset));
  document.getElementById('btn-confirm-reset').addEventListener('click', () => {
    gameState = resetGameProgress(true); currentRound = null; closeModal(modalConfirmReset);
    updateHeaderStats(); renderHome(); showToast('تم مسح التقدم بنجاح.'); switchView('home');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!modalInstructions.hidden) closeModal(modalInstructions); if (!modalConfirmReset.hidden) closeModal(modalConfirmReset); }
  });
}

async function init() {
  adManager.setAdsEnabled(gameState.settings.adsEnabled);
  adManager.setRoundsSinceInterstitial(gameState.roundsSinceInterstitial || 0);
  await adManager.init();
  try {
    const [metaRes, dailyRes] = await Promise.all([fetchPuzzleMeta(), fetchDailyPuzzle(getLocalDateKey())]);
    puzzleMeta.stageIds = metaRes.stageIds || [];
    puzzleMeta.totalStages = metaRes.totalStages || puzzleMeta.stageIds.length;
    puzzleMeta.dailySummary = dailyRes.puzzle || null;
  } catch { showToast('تعذر تحميل بيانات الألغاز من الخادم.'); }

  buildArabicKeyboard(); bindEvents(); updateHeaderStats();
  if (gameState.activeRound && gameState.activeRound.status === 'playing') {
    const restored = await restoreRoundFromStorage(gameState.activeRound);
    if (restored) { currentRound = restored; switchView('play'); renderPlay(); showToast('أهلاً بيك من تاني! كمّل من مكان ما وقفت 👋'); return; }
  }
  switchView('home');
}

init();
