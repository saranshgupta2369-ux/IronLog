const MUSCLES = [
  'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps',
  'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Abs'
];

const DEFAULT_EXERCISES = {
  Chest: 'Bench Press,Incline Dumbbell Press,Chest Fly,Dips',
  Back: 'Pull-up,Barbell Row,Lat Pulldown,Seated Cable Row',
  Shoulders: 'Overhead Press,Lateral Raise,Rear Delt Fly',
  Biceps: 'Barbell Curl,Hammer Curl',
  Triceps: 'Tricep Pushdown,Skull Crusher',
  Quads: 'Squat,Leg Press,Leg Extension',
  Hamstrings: 'Romanian Deadlift,Leg Curl',
  Glutes: 'Hip Thrust',
  Calves: 'Calf Raise',
  Abs: 'Cable Crunch,Hanging Leg Raise',
  Deadlift: 'Deadlift'
};

const DEFAULT_BODYWEIGHT = new Set(['Pull-up', 'Dips', 'Hanging Leg Raise']);

const daySpec = (n, e) => ({ n, e: e.split(',') });
const defaultSplits = () => [
  {
    n: 'Push / Pull / Legs',
    days: [
      daySpec('Push', 'Bench Press,Overhead Press,Incline Dumbbell Press,Lateral Raise,Tricep Pushdown'),
      daySpec('Pull', 'Deadlift,Pull-up,Barbell Row,Rear Delt Fly,Barbell Curl'),
      daySpec('Legs', 'Squat,Romanian Deadlift,Leg Press,Leg Curl,Calf Raise')
    ]
  },
  {
    n: 'Upper / Lower',
    days: [
      daySpec('Upper', 'Bench Press,Barbell Row,Overhead Press,Lat Pulldown,Barbell Curl,Tricep Pushdown'),
      daySpec('Lower', 'Squat,Romanian Deadlift,Leg Press,Leg Curl,Calf Raise,Cable Crunch')
    ]
  },
  {
    n: 'Full Body',
    days: [daySpec('Full Body', 'Squat,Bench Press,Barbell Row,Overhead Press,Romanian Deadlift,Cable Crunch')]
  },
  {
    n: 'Bro Split',
    days: [
      daySpec('Chest', 'Bench Press,Incline Dumbbell Press,Chest Fly,Dips'),
      daySpec('Back', 'Deadlift,Pull-up,Barbell Row,Lat Pulldown'),
      daySpec('Shoulders', 'Overhead Press,Lateral Raise,Rear Delt Fly'),
      daySpec('Arms', 'Barbell Curl,Hammer Curl,Tricep Pushdown,Skull Crusher'),
      daySpec('Legs', 'Squat,Leg Press,Leg Curl,Calf Raise')
    ]
  },
  {
    n: 'Arnold Split',
    days: [
      daySpec('Chest & Back', 'Bench Press,Incline Dumbbell Press,Pull-up,Barbell Row,Chest Fly'),
      daySpec('Shoulders & Arms', 'Overhead Press,Lateral Raise,Barbell Curl,Skull Crusher,Hammer Curl'),
      daySpec('Legs', 'Squat,Leg Press,Leg Curl,Calf Raise,Cable Crunch')
    ]
  }
];

const DB = {
  open() {
    return new Promise((resolve) => {
      const req = indexedDB.open('ironlog', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('k');
      req.onsuccess = () => resolve(req.result);
    });
  },
  async get() {
    const db = await this.open();
    return new Promise((resolve) => {
      const req = db.transaction('k').objectStore('k').get('s');
      req.onsuccess = () => resolve(req.result);
    });
  },
  async set(val) {
    const db = await this.open();
    return new Promise((resolve) => {
      const tx = db.transaction('k', 'readwrite');
      tx.objectStore('k').put(val, 's');
      tx.oncomplete = resolve;
    });
  }
};

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ymd = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const today = () => ymd(new Date());
const weekStart = (s) => {
  const d = new Date(s + 'T00:00');
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return ymd(d);
};
const shiftDays = (s, delta) => {
  const d = new Date(s + 'T00:00');
  d.setDate(d.getDate() + delta);
  return ymd(d);
};

const KG_TO_LB = 2.20462262;
const SET_TYPES = ['working', 'warmup', 'dropset', 'failure'];
const SET_TYPE_LABEL = { working: '', warmup: 'WU', dropset: 'D', failure: 'F' };
const RPE_STEPS = [null, 6, 7, 7.5, 8, 8.5, 9, 9.5, 10];
const REST_NOTIF_ID = 1001;
const AUTO_BACKUP_PATH = 'IronLog/ironlog-auto-backup.json';

let state;
let wakeLockSentinel = null;
let autoBackupTimer = null;
let sessionTicker = null;

const ui = {
  tab: 'workout',
  activeDate: today(),
  splitDay: '',
  openEx: null,
  activeSetIdx: null,
  extraEx: [],
  scope: 'ALL',
  period: 'w',
  metric: 'v',
  chartMode: 'pct', // pct | 1rm | top
  hiddenChartEx: {},
  chartTooltip: null, // { group, ex, date }
  progressSub: 'charts', // charts | prs | muscle | body
  muscleWeek: weekStart(today()),
  excludeWarmups: true,
  prSearch: '',
  exPickerSearch: '',
  exPickerMuscle: 'ALL',
  exLibSearch: '',
  exLibMuscle: 'ALL',
  splitSearch: '',
  modal: null,
  summaryData: null,
  plateTargetDisp: null,
  plateBarDisp: null,
  draftSplit: null,
  editSplitIdx: null,
  editExIdx: null,
  calMonth: today().slice(0, 7),
  selectedHistoryDate: today()
};

const timer = {
  total: 90,
  remaining: 0,
  endAt: 0,
  paused: false,
  interval: null
};

const unitLabel = () => (state.unit === 'lbs' ? 'lbs' : 'kg');
const weightStep = () => (state.unit === 'lbs' ? 5 : 2.5);
const toDisplayWeight = (kg) => {
  const val = state.unit === 'lbs' ? (Number(kg) || 0) * KG_TO_LB : (Number(kg) || 0);
  return Math.round(val * 10) / 10;
};
const fromDisplayWeight = (val) => {
  const num = Number(val) || 0;
  return state.unit === 'lbs' ? Math.round((num / KG_TO_LB) * 100) / 100 : num;
};

const getExDef = (exName) => state.ex.find((e) => e.n === exName) || { n: exName, m: '', kind: 'weighted', restSec: null };
const getMuscle = (exName) => getExDef(exName).m || '';
const getExKind = (exName) => getExDef(exName).kind || 'weighted';
const getExRest = (exName) => getExDef(exName).restSec || state.restSeconds || 90;

const formatDur = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

const formatSetShort = (s, kind) => {
  if (kind === 'timed') {
    const sec = s.sec ?? s.r ?? 0;
    return s.w > 0 ? `${sec}s @ ${toDisplayWeight(s.w)}${unitLabel()}` : `${sec}s`;
  }
  if (kind === 'bodyweight') {
    const wStr = s.w > 0 ? `BW+${toDisplayWeight(s.w)}${unitLabel()}` : 'BW';
    return `${s.r}×${wStr}`;
  }
  return `${s.r}×${toDisplayWeight(s.w)}${unitLabel()}`;
};

function toast(msg) {
  const existing = $('#toast');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.id = 'toast';
  el.textContent = msg;
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
}

// --- Wake Lock (Keep Screen Awake) ---
function updateWakeButton() {
  const btn = $('#wake-btn');
  if (!btn) return;
  const active = Boolean(state?.keepAwake);
  btn.classList.toggle('active', active);
  btn.classList.toggle('ghost', !active);
  btn.title = active ? 'Screen awake: ON' : 'Keep screen awake';
}

async function syncWakeLock() {
  updateWakeButton();
  if (!('wakeLock' in navigator)) return;
  try {
    if (state?.keepAwake && document.visibilityState === 'visible') {
      if (!wakeLockSentinel) {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
      }
    } else if (wakeLockSentinel) {
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
    }
  } catch {
    // WakeLock may fail on battery saver or restricted WebViews
  }
}

// --- Native Capacitor Helpers ---
function getCapPlugin(name) {
  const C = window.Capacitor;
  if (!C || !C.isNativePlatform || !C.isNativePlatform()) return null;
  return C.Plugins?.[name] || null;
}

async function scheduleRestNotification(endAtMs) {
  const LocalNotifications = getCapPlugin('LocalNotifications');
  if (!LocalNotifications) return;
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const req = await LocalNotifications.requestPermissions();
      if (req.display !== 'granted') return;
    }
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIF_ID }] });
    await LocalNotifications.schedule({
      notifications: [{
        id: REST_NOTIF_ID,
        title: 'Rest Complete',
        body: 'Time for your next set!',
        schedule: { at: new Date(endAtMs), allowWhileIdle: true }
      }]
    });
  } catch {
    // Ignore notification errors on unsupported devices
  }
}

async function cancelRestNotification() {
  const LocalNotifications = getCapPlugin('LocalNotifications');
  if (!LocalNotifications) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: REST_NOTIF_ID }] });
  } catch {
    // Ignore
  }
}

async function runAutoBackupNow(silent = true) {
  const Filesystem = getCapPlugin('Filesystem');
  if (!Filesystem) return false;
  const payload = JSON.stringify(state);
  const dirs = ['DOCUMENTS', 'DATA'];
  for (const directory of dirs) {
    try {
      await Filesystem.writeFile({
        path: AUTO_BACKUP_PATH,
        data: payload,
        directory,
        encoding: 'utf8',
        recursive: true
      });
      state.lastBackup = Date.now();
      await DB.set(state);
      if (!silent) toast(`Auto-backup saved (${directory})`);
      return true;
    } catch {
      // Try fallback directory
    }
  }
  return false;
}

function scheduleAutoBackup() {
  if (!state?.autoBackup || !getCapPlugin('Filesystem')) return;
  clearTimeout(autoBackupTimer);
  autoBackupTimer = setTimeout(() => { runAutoBackupNow(true); }, 3500);
}

async function restoreFromAutoBackup() {
  const Filesystem = getCapPlugin('Filesystem');
  if (!Filesystem) return toast('Auto-backup restore is available in the Android app');
  for (const directory of ['DOCUMENTS', 'DATA']) {
    try {
      const res = await Filesystem.readFile({ path: AUTO_BACKUP_PATH, directory, encoding: 'utf8' });
      const data = JSON.parse(res.data);
      if (!data.ex || !data.logs || !data.sp) throw new Error('Invalid');
      if (!confirm('Restore auto-backup? This replaces current data.')) return;
      state = migrateState(data);
      toast('Auto-backup restored');
      await save();
      return;
    } catch {
      // Try next directory
    }
  }
  toast('No auto-backup file found');
}

function setupAndroidBackButton() {
  const App = getCapPlugin('App');
  if (!App) return;
  App.addListener('backButton', () => {
    if (ui.modal) {
      ui.modal = null;
      render();
      return;
    }
    if (ui.openEx) {
      ui.openEx = null;
      render();
      return;
    }
    if (ui.tab !== 'workout') {
      ui.tab = 'workout';
      render();
      return;
    }
    App.exitApp();
  });
}

// --- Rest Timer (Timestamp-based) ---
function playChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [880, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.3);
    });
  } catch {
    // Ignore audio errors
  }
}

function updateRestUI() {
  const box = $('#rest-timer');
  if (timer.remaining <= 0) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const mins = String(Math.floor(timer.remaining / 60)).padStart(2, '0');
  const secs = String(timer.remaining % 60).padStart(2, '0');
  $('#rt-time').textContent = `Rest ${mins}:${secs}`;
  $('#rt-pause-btn').textContent = timer.paused ? 'Resume' : 'Pause';
  const pct = Math.max(0, Math.min(100, (timer.remaining / Math.max(1, timer.total)) * 100));
  $('#rt-bar').style.width = `${pct}%`;
}

function finishRestTimer(fromVisibleCatchup = false) {
  clearInterval(timer.interval);
  timer.interval = null;
  timer.remaining = 0;
  timer.endAt = 0;
  timer.paused = false;
  updateRestUI();
  cancelRestNotification();
  if (!fromVisibleCatchup) {
    playChime();
    if (navigator.vibrate) navigator.vibrate([250, 100, 250]);
  }
}

function tickRestTimer() {
  if (timer.paused || !timer.endAt) return;
  const msLeft = timer.endAt - Date.now();
  if (msLeft <= 0) {
    const overdueSec = Math.abs(msLeft) / 1000;
    finishRestTimer(overdueSec > 4);
    return;
  }
  timer.remaining = Math.ceil(msLeft / 1000);
  updateRestUI();
}

function startRest(seconds = state.restSeconds || 90) {
  timer.total = Math.max(5, seconds);
  timer.remaining = timer.total;
  timer.endAt = Date.now() + timer.total * 1000;
  timer.paused = false;
  clearInterval(timer.interval);
  updateRestUI();
  scheduleRestNotification(timer.endAt);
  timer.interval = setInterval(() => tickRestTimer(), 500);
}

// --- Workout Session Timing ---
function ensureSessionStarted(date) {
  const sess = state.sessions[date] || {};
  if (!sess.activeStart) {
    sess.activeStart = Date.now();
    state.sessions[date] = sess;
  }
}

function getSessionElapsedSec(date) {
  const sess = state.sessions[date];
  if (!sess) return 0;
  const base = sess.durationSec || 0;
  const live = sess.activeStart ? Math.floor((Date.now() - sess.activeStart) / 1000) : 0;
  return base + Math.max(0, live);
}

function syncSessionTicker() {
  clearInterval(sessionTicker);
  sessionTicker = null;
  const sess = state?.sessions?.[ui.activeDate];
  if (ui.tab === 'workout' && sess?.activeStart) {
    sessionTicker = setInterval(() => {
      const el = $('#session-elapsed');
      if (el) el.textContent = formatDur(getSessionElapsedSec(ui.activeDate));
    }, 1000);
  }
}

// --- PR & Analytics Helpers ---
const calc1RM = (w, r) => (r === 1 ? w : r > 1 ? w * (1 + r / 30) : 0);

function checkPRs(exName, setObj, excludeLog) {
  if ((setObj.type || 'working') === 'warmup') return null;
  const kind = getExKind(exName);
  const pastSets = state.logs
    .filter((l) => l.ex === exName && l !== excludeLog)
    .flatMap((l) => l.sets)
    .filter((s) => (s.type || 'working') !== 'warmup');
  if (!pastSets.length) return null;

  if (kind === 'timed') {
    const sec = Number(setObj.sec ?? setObj.r) || 0;
    if (sec <= 0) return null;
    const maxSec = Math.max(0, ...pastSets.map((s) => Number(s.sec ?? s.r) || 0));
    if (sec > maxSec) return `New Duration PR: ${sec}s!`;
    return null;
  }

  const weightKg = Number(setObj.w) || 0;
  const reps = Number(setObj.r) || 0;
  if (reps <= 0 || (kind === 'weighted' && weightKg <= 0)) return null;

  const maxW = Math.max(0, ...pastSets.map((s) => Number(s.w) || 0));
  const max1RM = Math.max(0, ...pastSets.map((s) => calc1RM(Number(s.w) || 0, Number(s.r) || 0)));
  const maxRepsAtWeight = Math.max(0, ...pastSets.filter((s) => (Number(s.w) || 0) >= weightKg).map((s) => Number(s.r) || 0));
  const est1RM = calc1RM(weightKg, reps);

  if (weightKg > maxW) return `New Weight PR: ${kind === 'bodyweight' ? 'BW+' : ''}${toDisplayWeight(weightKg)} ${unitLabel()}!`;
  if (reps > maxRepsAtWeight && maxRepsAtWeight > 0) {
    const wLabel = kind === 'bodyweight' && weightKg === 0 ? 'BW' : `${toDisplayWeight(weightKg)} ${unitLabel()}`;
    return `New Rep PR: ${reps} reps @ ${wLabel}!`;
  }
  if (est1RM > max1RM && weightKg > 0) return `New Est. 1RM PR: ${toDisplayWeight(est1RM)} ${unitLabel()}!`;
  return null;
}

function getAllTimePRs() {
  const map = {};
  state.logs.forEach((l) => {
    const kind = getExKind(l.ex);
    l.sets.forEach((s) => {
      if ((s.type || 'working') === 'warmup') return;
      if (kind === 'timed') {
        const sec = Number(s.sec ?? s.r) || 0;
        if (sec <= 0) return;
        if (!map[l.ex]) {
          map[l.ex] = { ex: l.ex, kind, maxW: 0, maxWDate: '', maxReps: 0, maxRepsW: 0, maxRepsDate: '', max1RM: 0, max1RMDate: '', maxSec: 0, maxSecDate: '' };
        }
        if (sec > map[l.ex].maxSec) { map[l.ex].maxSec = sec; map[l.ex].maxSecDate = l.d; }
      } else {
        const w = Number(s.w) || 0;
        const r = Number(s.r) || 0;
        if (r <= 0 || (kind === 'weighted' && w <= 0)) return;
        if (!map[l.ex]) {
          map[l.ex] = { ex: l.ex, kind, maxW: 0, maxWDate: '', maxReps: 0, maxRepsW: 0, maxRepsDate: '', max1RM: 0, max1RMDate: '', maxSec: 0, maxSecDate: '' };
        }
        const entry = map[l.ex];
        const est = calc1RM(w, r);
        if (w > entry.maxW) { entry.maxW = w; entry.maxWDate = l.d; }
        if (r > entry.maxReps || (r === entry.maxReps && w > entry.maxRepsW)) {
          entry.maxReps = r; entry.maxRepsW = w; entry.maxRepsDate = l.d;
        }
        if (est > entry.max1RM) { entry.max1RM = est; entry.max1RMDate = l.d; }
      }
    });
  });
  return Object.values(map).sort((a, b) => a.ex.localeCompare(b.ex));
}

function renderPRWallList() {
  const all = getAllTimePRs();
  if (!all.length) {
    return '<div class="card muted">No personal records logged yet. Log a working set to start your PR Wall.</div>';
  }
  const q = (ui.prSearch || '').trim().toLowerCase();
  const filtered = q
    ? all.filter((p) => p.ex.toLowerCase().includes(q) || getMuscle(p.ex).toLowerCase().includes(q))
    : all;
  if (!filtered.length) {
    return '<div class="card muted">No matching PRs found.</div>';
  }
  const u = unitLabel();
  return filtered.map((p) => {
    const muscle = getMuscle(p.ex);
    const kindTag = p.kind === 'bodyweight' ? ' · BW' : p.kind === 'timed' ? ' · Timed' : '';
    if (p.kind === 'timed') {
      return `
        <div class="card pr-card">
          <button class="pr-card-head" data-action="open-ex-history" data-ex="${esc(p.ex)}">
            <b>${esc(p.ex)}</b>
            <span class="muted">${esc(muscle || 'Custom')}${kindTag}</span>
          </button>
          <div class="stat-pill" style="margin-top:8px">
            <div class="label">Best Hold</div>
            <div class="val num">${p.maxSec}s</div>
            <div class="muted num" style="font-size:11px">${esc(p.maxSecDate || '—')}</div>
          </div>
        </div>
      `;
    }
    const maxWLabel = p.kind === 'bodyweight'
      ? (p.maxW > 0 ? `BW+${toDisplayWeight(p.maxW)}${u}` : 'BW')
      : `${toDisplayWeight(p.maxW)}${u}`;
    const repsWLabel = p.kind === 'bodyweight'
      ? (p.maxRepsW > 0 ? `@ BW+${toDisplayWeight(p.maxRepsW)}${u}` : '@ BW')
      : `@ ${toDisplayWeight(p.maxRepsW)}${u}`;
    const est1RMLabel = p.max1RM > 0 ? `${Math.round(toDisplayWeight(p.max1RM) * 10) / 10}${u}` : '—';
    return `
      <div class="card pr-card">
        <button class="pr-card-head" data-action="open-ex-history" data-ex="${esc(p.ex)}">
          <b>${esc(p.ex)}</b>
          <span class="muted">${esc(muscle || 'Custom')}${kindTag}</span>
        </button>
        <div class="pr-grid" style="margin-top:8px">
          <div class="stat-pill">
            <div class="label">Max Wt</div>
            <div class="val num">${maxWLabel}</div>
            <div class="muted num" style="font-size:11px">${esc(p.maxWDate || p.maxRepsDate || '—')}</div>
          </div>
          <div class="stat-pill">
            <div class="label">Best Reps</div>
            <div class="val num">${p.maxReps}</div>
            <div class="muted num" style="font-size:11px">${repsWLabel}</div>
          </div>
          <div class="stat-pill">
            <div class="label">Est. 1RM</div>
            <div class="val num">${est1RMLabel}</div>
            <div class="muted num" style="font-size:11px">${esc(p.max1RMDate || '—')}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function getOrderedWorkoutList(date) {
  let list = [];
  if (ui.splitDay) {
    const [si, di] = ui.splitDay.split(':').map(Number);
    if (state.sp[si] && state.sp[si].days[di]) {
      list = [...state.sp[si].days[di].e];
    }
  }
  [...ui.extraEx, ...state.logs.filter((l) => l.d === date).map((l) => l.ex)].forEach((x) => {
    if (!list.includes(x)) list.push(x);
  });

  const hidden = new Set(state.hiddenEx?.[date] || []);
  list = list.filter((x) => !hidden.has(x));

  const savedOrder = state.exOrder?.[date];
  if (savedOrder && savedOrder.length) {
    const ordered = savedOrder.filter((x) => list.includes(x));
    list.forEach((x) => { if (!ordered.includes(x)) ordered.push(x); });
    list = ordered;
  }
  return list;
}

// --- Plate Calculator ---
function calculatePlates(targetDisp, barDisp, unit) {
  const plates = unit === 'lbs' ? [45, 35, 25, 10, 5, 2.5] : [25, 20, 15, 10, 5, 2.5, 1.25];
  let perSide = (targetDisp - barDisp) / 2;
  if (perSide <= 0) return { perSideList: [], remainder: 0, tooLight: targetDisp < barDisp };

  const perSideList = [];
  for (const p of plates) {
    const count = Math.floor((perSide + 1e-6) / p);
    if (count > 0) {
      perSideList.push({ p, count });
      perSide = Math.round((perSide - count * p) * 1000) / 1000;
    }
  }
  return { perSideList, remainder: perSide, tooLight: false };
}

function renderPlateResultHtml(targetDisp, barDisp) {
  const u = unitLabel();
  const { perSideList, remainder, tooLight } = calculatePlates(targetDisp, barDisp, state.unit);
  if (tooLight) return `<p class="muted" style="margin-top:10px">Target weight is below the ${barDisp}${u} bar.</p>`;
  if (!perSideList.length) return `<p class="muted" style="margin-top:10px">Empty bar only (${barDisp} ${u}).</p>`;

  const chips = perSideList.flatMap(({ p, count }) =>
    Array.from({ length: count }, () => `<span class="plate-chip p-${String(p).replace('.', '_')}">${p}</span>`)
  ).join('');

  return `
    <div class="plate-visual">
      <div class="plate-bar-end"></div>
      <div class="plate-stack">${chips}</div>
    </div>
    <div class="card" style="margin-top:10px;margin-bottom:0">
      <div><b>Per side:</b> <span class="num">${perSideList.map((x) => `${x.count} × ${x.p}${u}`).join('  +  ')}</span></div>
      ${remainder > 0 ? `<div class="muted" style="margin-top:4px;color:var(--warning)">Remainder: ${remainder}${u} per side (${Math.round(remainder * 2 * 100) / 100}${u} total)</div>` : ''}
    </div>
  `;
}

// --- Persistence ---
async function save() {
  await DB.set(state);
  scheduleAutoBackup();
  render();
}

function getOrCreateLog(date, exName) {
  let log = state.logs.find((l) => l.d === date && l.ex === exName);
  if (!log) {
    log = { d: date, ex: exName, sets: [], note: '' };
    state.logs.push(log);
  }
  return log;
}

// --- Views ---
function renderExercisePanel(exName, idxInList, listLen) {
  const date = ui.activeDate;
  const kind = getExKind(exName);
  const restSec = getExRest(exName);
  const cur = state.logs.find((l) => l.d === date && l.ex === exName);
  const sets = cur ? cur.sets : [];
  const prev = state.logs
    .filter((l) => l.ex === exName && l.d < date && l.sets.length)
    .sort((a, b) => (a.d < b.d ? 1 : -1))[0];

  const prevText = prev
    ? `${prev.d}: ${prev.sets.map((s) => formatSetShort(s, kind)).join(', ')}`
    : 'No previous session';
  const overloadHint = (() => {
    if (!prev || !prev.sets.length) return '';
    const working = prev.sets.filter((s) => (s.type || 'working') !== 'warmup');
    if (!working.length || !working.every((s) => s.done)) return '';
    if (kind === 'weighted') return `Try +${weightStep()}${unitLabel()}`;
    if (kind === 'bodyweight') return 'Try +1 rep';
    return 'Try +5s';
  })();

  const supMap = state.supersets?.[date] || {};
  const myGroup = supMap[exName] || '';

  const activeIdx = (ui.activeSetIdx != null && sets[ui.activeSetIdx]) ? ui.activeSetIdx : Math.max(0, sets.length - 1);
  const col1Label = kind === 'timed' ? 'Load' : kind === 'bodyweight' ? `+${unitLabel()}` : unitLabel();
  const col2Label = kind === 'timed' ? 'Sec' : 'Reps';

  return `
    <div class="ex-panel">
      <div class="ex-panel-top">
        <button class="prev-link" data-action="open-ex-history" data-ex="${esc(exName)}" title="View full history for ${esc(exName)}">
          <span>Prev: ${esc(prevText)}</span>
          ${overloadHint ? `<span class="overload-pill">${esc(overloadHint)}</span>` : ''}
        </button>
        <div class="row fixed" style="gap:4px">
          <button class="ghost xs" data-action="move-ex" data-dir="-1" data-ex="${esc(exName)}" ${idxInList === 0 ? 'disabled' : ''} title="Move up">↑</button>
          <button class="ghost xs" data-action="move-ex" data-dir="1" data-ex="${esc(exName)}" ${idxInList >= listLen - 1 ? 'disabled' : ''} title="Move down">↓</button>
          <button class="${myGroup ? 'active' : 'ghost'} xs" data-action="toggle-superset" data-ex="${esc(exName)}" title="Link superset with next exercise">${myGroup ? `SS ${myGroup}` : 'SS'}</button>
          <button class="danger xs" data-action="remove-ex-today" data-ex="${esc(exName)}" title="Remove exercise from this day">Remove</button>
        </div>
      </div>

      <div class="set-grid head">
        <span>Set</span>
        <span>Prev</span>
        <span>${col1Label}</span>
        <span>${col2Label}</span>
        <span>RPE</span>
        <span>✓</span>
        <span></span>
      </div>
      ${sets.map((s, idx) => {
        const prevSet = prev && prev.sets[idx] ? formatSetShort(prev.sets[idx], kind) : '—';
        const sType = s.type || 'working';
        const typeSuffix = SET_TYPE_LABEL[sType];
        const rpeLabel = s.rpe != null ? s.rpe : '—';
        const val2 = kind === 'timed' ? (s.sec ?? s.r ?? 30) : s.r;
        const isTarget = idx === activeIdx;
        return `
          <div class="set-grid set-row ${s.done ? 'done' : ''} ${isTarget ? 'target-row' : ''}" data-select-set="${idx}" data-ex="${esc(exName)}">
            <button class="set-type-btn ${sType}" data-action="cycle-type" data-ex="${esc(exName)}" data-idx="${idx}" title="Tap to cycle set type (W / WU / D / F)">${idx + 1}${typeSuffix ? `·${typeSuffix}` : ''}</button>
            <span class="num muted prev-cell">${prevSet}</span>
            <input type="number" inputmode="decimal" step="0.5" data-set-field="w" data-ex="${esc(exName)}" data-idx="${idx}" value="${toDisplayWeight(s.w)}">
            <input type="number" inputmode="numeric" data-set-field="${kind === 'timed' ? 'sec' : 'r'}" data-ex="${esc(exName)}" data-idx="${idx}" value="${val2}">
            <button class="rpe-btn ${s.rpe >= 9 ? 'high' : ''}" data-action="cycle-rpe" data-ex="${esc(exName)}" data-idx="${idx}" title="Cycle RPE">${rpeLabel}</button>
            <button class="check-btn ${s.done ? 'checked' : ''}" data-action="toggle-done" data-ex="${esc(exName)}" data-idx="${idx}" aria-label="Complete set">✓</button>
            <button class="del-set-btn" data-action="del-set" data-ex="${esc(exName)}" data-idx="${idx}" aria-label="Delete set">×</button>
          </div>
        `;
      }).join('')}

      ${sets.length ? `
        <div class="stepper-bar">
          ${kind === 'timed' ? `
            <button class="ghost xs num" data-action="step-set" data-field="sec" data-delta="-15" data-ex="${esc(exName)}" data-idx="${activeIdx}">-15s</button>
            <button class="ghost xs num" data-action="step-set" data-field="sec" data-delta="15" data-ex="${esc(exName)}" data-idx="${activeIdx}">+15s</button>
          ` : `
            <button class="ghost xs num" data-action="step-set" data-field="w" data-delta="-${weightStep()}" data-ex="${esc(exName)}" data-idx="${activeIdx}">-${weightStep()}${unitLabel()}</button>
            <button class="ghost xs num" data-action="step-set" data-field="w" data-delta="${weightStep()}" data-ex="${esc(exName)}" data-idx="${activeIdx}">+${weightStep()}${unitLabel()}</button>
            <button class="ghost xs num" data-action="step-set" data-field="r" data-delta="-1" data-ex="${esc(exName)}" data-idx="${activeIdx}">-1r</button>
            <button class="ghost xs num" data-action="step-set" data-field="r" data-delta="1" data-ex="${esc(exName)}" data-idx="${activeIdx}">+1r</button>
          `}
          ${kind === 'weighted' ? `<button class="ghost xs" data-action="open-plate-calc" data-weight="${toDisplayWeight(sets[activeIdx]?.w || 60)}" title="Plate calculator">⚖ Plates</button>` : ''}
        </div>
      ` : ''}

      <div class="row" style="margin-top:10px;flex-wrap:wrap">
        <button class="ghost sm" data-action="add-set" data-ex="${esc(exName)}">+ Add Set</button>
        ${prev && prev.sets.length ? `<button class="ghost sm" data-action="copy-prev" data-ex="${esc(exName)}">Copy Prev (${prev.sets.length})</button>` : ''}
        <span class="muted fixed" style="font-size:12px">Rest: ${restSec}s</span>
      </div>
      <input class="note-input" type="text" placeholder="Exercise notes (e.g. tempo, seat height, grip)..." data-note-ex="${esc(exName)}" value="${esc(cur?.note || '')}">
    </div>
  `;
}

function viewWorkout() {
  const date = ui.activeDate;
  const list = getOrderedWorkoutList(date);
  const daysSinceBackup = (state.lastBackup ? Date.now() - state.lastBackup : Date.now() - state.created) / 864e5;
  const isToday = date === today();
  const sess = state.sessions?.[date];
  const isRunning = Boolean(sess?.activeStart);
  const elapsed = getSessionElapsedSec(date);
  const supMap = state.supersets?.[date] || {};

  return `
    ${daysSinceBackup > 14 ? '<div class="banner-warn">No backup in 2+ weeks. Export one from Settings.</div>' : ''}
    <div class="row" style="margin-bottom:8px">
      <div>
        <div class="muted">${isToday ? 'Today' : 'Editing Past Day'}</div>
        <h2 style="margin:2px 0 0">${new Date(date + 'T00:00').toDateString()}</h2>
      </div>
      <input class="fixed" style="width:auto" type="date" data-change="active-date" value="${date}" max="${today()}">
    </div>

    <div class="session-bar">
      <div class="row">
        <div>
          <span class="muted" style="font-size:12px">${isRunning ? 'Workout Active' : elapsed > 0 ? 'Logged Duration' : 'Ready to Train'}</span>
          <div id="session-elapsed" class="num" style="font-weight:700;font-size:16px">${formatDur(elapsed)}</div>
        </div>
        ${isRunning
          ? `<button class="danger sm fixed" data-action="reset-workout">Reset</button>
             <button class="primary sm fixed" data-action="finish-workout">Finish Workout</button>`
          : `${elapsed > 0 ? `<button class="danger sm fixed" data-action="reset-workout">Reset</button>` : ''}
             <button class="ghost sm fixed" data-action="start-workout">${elapsed > 0 ? 'Resume' : 'Start Timer'}</button>
             ${state.logs.some((l) => l.d === date && l.sets.length) ? `<button class="ghost sm fixed" data-action="open-summary">Summary</button>` : ''}`
        }
      </div>
    </div>

    <div class="pill-bar">
      <button class="pill ${ui.splitDay === '' ? 'active' : ''}" data-action="pick-split" data-sd="">Free</button>
      ${state.sp.map((s, si) => s.days.map((d, di) => {
        const val = `${si}:${di}`;
        return `<button class="pill ${ui.splitDay === val ? 'active' : ''}" data-action="pick-split" data-sd="${val}">${esc(d.n)}</button>`;
      }).join('')).join('')}
    </div>

    ${ui.splitDay === '' ? (() => {
      const lastWeekDate = shiftDays(date, -7);
      const weekdayName = new Date(date + 'T00:00').toLocaleDateString('en', { weekday: 'long' });
      const lastWeekCount = state.logs.filter((l) => l.d === lastWeekDate && l.sets.length).length;
      return `
        <div class="row" style="margin-top:4px">
          <button class="ghost sm" data-action="copy-last-week" style="width:100%">
            ${lastWeekCount
              ? `↺ Copy Last ${esc(weekdayName)} (${lastWeekCount} exercise${lastWeekCount > 1 ? 's' : ''})`
              : `↺ Copy Last ${esc(weekdayName)} (none logged)`}
          </button>
        </div>
      `;
    })() : ''}

    <div style="margin-top:8px">
      ${list.map((exName, i) => {
        const log = state.logs.find((l) => l.d === date && l.ex === exName);
        const count = log ? log.sets.length : 0;
        const doneCount = log ? log.sets.filter((s) => s.done).length : 0;
        const isOpen = ui.openEx === exName;
        const ssGroup = supMap[exName];
        const kind = getExKind(exName);
        const kindTag = kind === 'bodyweight' ? ' · BW' : kind === 'timed' ? ' · Timed' : '';
        return `
          <div class="ex-card ${isOpen ? 'open' : ''} ${ssGroup ? 'superset' : ''}">
            <button class="ex-header" data-action="toggle-ex" data-ex="${esc(exName)}">
              <div class="ex-header-left">
                <span class="ex-title">
                  ${ssGroup ? `<span class="ss-tag">SS ${esc(ssGroup)}</span>` : ''}
                  ${esc(exName)}
                </span>
                <span class="ex-meta">${esc(getMuscle(exName) || 'Custom')}${kindTag}</span>
              </div>
              <span class="ex-badge ${count ? 'has-sets' : ''}">${count ? `${doneCount}/${count} sets` : 'Log'}</span>
            </button>
            ${isOpen ? renderExercisePanel(exName, i, list.length) : ''}
          </div>
        `;
      }).join('') || '<div class="card muted">Pick a split day above or add an exercise below.</div>'}
    </div>

    <div class="row" style="margin-top:10px">
      <button class="primary" data-action="open-ex-picker">+ Add Exercise</button>
      <button class="ghost fixed" data-action="open-new-ex">New</button>
    </div>
  `;
}

function viewHistory() {
  const uniqueDates = [...new Set(state.logs.filter((l) => l.sets && l.sets.length).map((l) => l.d))].sort();
  const totalWorkouts = uniqueDates.length;
  const dayTags = state.dayTags || {};
  const activeDates = [...new Set([...uniqueDates, ...Object.keys(dayTags).filter((d) => dayTags[d])])];

  const loggedWeeks = new Set(activeDates.map(weekStart));
  let streak = 0;
  let cursor = weekStart(today());
  while (loggedWeeks.has(cursor)) {
    streak += 1;
    const d = new Date(cursor + 'T00:00');
    d.setDate(d.getDate() - 7);
    cursor = ymd(d);
  }

  const thisMonth = today().slice(0, 7);
  const monthWorkouts = uniqueDates.filter((d) => d.startsWith(thisMonth)).length;

  const [yr, mo] = ui.calMonth.split('-').map(Number);
  const firstDay = new Date(yr, mo - 1, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const monthName = firstDay.toLocaleString('en', { month: 'long', year: 'numeric' });

  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push('<span></span>');
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${ui.calMonth}-${String(d).padStart(2, '0')}`;
    const hasLog = uniqueDates.includes(ds);
    const tag = dayTags[ds] || '';
    const isSel = ui.selectedHistoryDate === ds;
    cells.push(`<button class="cal-day ${hasLog ? 'has-log' : ''} ${tag ? `tag-${tag}` : ''} ${isSel ? 'selected' : ''}" data-action="sel-cal-day" data-date="${ds}">${d}</button>`);
  }

  const dayLogs = state.logs.filter((l) => l.d === ui.selectedHistoryDate && l.sets && l.sets.length);
  const dayDur = state.sessions?.[ui.selectedHistoryDate]?.durationSec;
  const selTag = dayTags[ui.selectedHistoryDate] || '';

  return `
    <h2>History & Consistency</h2>
    <div class="stat-grid">
      <div class="stat-pill"><div class="label">Workouts</div><div class="val num">${totalWorkouts}</div></div>
      <div class="stat-pill"><div class="label">Week Streak</div><div class="val num">${streak}w</div></div>
      <div class="stat-pill"><div class="label">This Month</div><div class="val num">${monthWorkouts}</div></div>
    </div>

    <div class="card">
      <div class="row" style="margin-bottom:10px">
        <button class="ghost sm fixed" data-action="cal-prev">←</button>
        <div style="text-align:center;font-weight:700">${monthName}</div>
        <button class="ghost sm fixed" data-action="cal-next">→</button>
      </div>
      <div class="cal-grid muted" style="font-size:11px;margin-bottom:4px">
        <span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span>
      </div>
      <div class="cal-grid">${cells.join('')}</div>
    </div>

    <div class="card">
      <div class="row" style="margin-bottom:8px;flex-wrap:wrap">
        <div>
          <b>${esc(ui.selectedHistoryDate)}</b>
          ${dayDur ? `<span class="muted num" style="margin-left:8px">${formatDur(dayDur)}</span>` : ''}
          ${selTag ? `<span class="ss-tag" style="margin-left:6px">${esc(selTag.toUpperCase())}</span>` : ''}
        </div>
        <div class="row fixed" style="gap:4px">
          <button class="${selTag === 'rest' ? 'active' : 'ghost'} xs" data-action="toggle-day-tag" data-tag="rest" data-date="${ui.selectedHistoryDate}">Rest</button>
          <button class="${selTag === 'deload' ? 'active' : 'ghost'} xs" data-action="toggle-day-tag" data-tag="deload" data-date="${ui.selectedHistoryDate}">Deload</button>
          <button class="primary sm fixed" data-action="edit-history-day" data-date="${ui.selectedHistoryDate}">Edit Day</button>
        </div>
      </div>
      ${dayLogs.length
        ? dayLogs.map((l) => {
          const kind = getExKind(l.ex);
          return `<div style="padding:6px 0;border-top:1px solid var(--border)"><b>${esc(l.ex)}</b><div class="muted num">${l.sets.map((s) => `${formatSetShort(s, kind)}${s.rpe ? ` @${s.rpe}` : ''}`).join(' · ')}</div>${l.note ? `<div class="muted" style="font-size:12px">${esc(l.note)}</div>` : ''}</div>`;
        }).join('')
        : '<p class="muted">No workouts logged on this date.</p>'}
    </div>
  `;
}

function getFilteredLibraryList() {
  const q = ui.exLibSearch.trim().toLowerCase();
  const m = ui.exLibMuscle;
  return state.ex
    .map((e, i) => ({ ...e, idx: i }))
    .filter((e) => (m === 'ALL' || e.m === m) && (!q || e.n.toLowerCase().includes(q) || e.m.toLowerCase().includes(q)));
}

function renderExLibraryRows() {
  const items = getFilteredLibraryList();
  if (!items.length) return '<p class="muted">No exercises match your filter.</p>';
  return items.map((e) => `
    <div class="row" style="padding:7px 0;border-bottom:1px solid var(--border)">
      <div>
        <b>${esc(e.n)}</b>
        <span class="muted">(${esc(e.m)}${e.kind && e.kind !== 'weighted' ? ` · ${e.kind}` : ''}${e.restSec ? ` · ${e.restSec}s` : ''})</span>
      </div>
      <button class="ghost sm fixed" data-action="edit-ex" data-idx="${e.idx}">Edit</button>
      <button class="danger sm fixed" data-action="del-ex" data-idx="${e.idx}">×</button>
    </div>
  `).join('');
}

function viewSplits() {
  return `
    <div class="row" style="margin-top:12px">
      <h2 style="margin:0">Splits</h2>
      <button class="primary sm fixed" data-action="new-split">+ Add Split</button>
    </div>
    <div style="margin-top:10px">
      ${state.sp.map((s, i) => `
        <div class="card">
          <div class="row" style="margin-bottom:6px">
            <b>${esc(s.n)}</b>
            <button class="ghost sm fixed" data-action="edit-split" data-idx="${i}">Edit</button>
            <button class="danger sm fixed" data-action="del-split" data-idx="${i}">Delete</button>
          </div>
          ${s.days.map((d) => `<p class="muted" style="margin-top:3px"><b>${esc(d.n)}:</b> ${esc(d.e.join(', '))}</p>`).join('')}
        </div>
      `).join('')}
    </div>

    <div class="row" style="margin-top:18px">
      <h2 style="margin:0">Exercise Library</h2>
      <button class="ghost sm fixed" data-action="open-new-ex">+ New</button>
    </div>
    <div class="row" style="margin-top:8px">
      <input type="search" placeholder="Search exercises..." data-search="ex-lib" value="${esc(ui.exLibSearch)}">
      <select class="fixed" style="width:125px" data-change="ex-lib-muscle">
        <option value="ALL">All Muscles</option>
        ${[...MUSCLES, 'Deadlift'].map((m) => `<option value="${m}" ${ui.exLibMuscle === m ? 'selected' : ''}>${m}</option>`).join('')}
      </select>
    </div>
    <div class="card" id="ex-lib-list" style="margin-top:8px">
      ${renderExLibraryRows()}
    </div>
  `;
}

function renderSvgChart(pts, unit) {
  const W = 320, H = 170, pad = 28;
  const vals = pts.map((p) => p[1]);
  const rawMax = Math.max(...vals);
  const rawMin = Math.min(...vals);
  let minV = rawMin;
  let maxV = rawMax;
  if (minV === maxV) {
    minV = Math.max(0, minV - 1);
    maxV = maxV + 1;
  } else {
    const m = (maxV - minV) * 0.12;
    minV = Math.max(0, minV - m);
    maxV = maxV + m;
  }
  const span = maxV - minV || 1;
  const X = (i) => pad + (pts.length > 1 ? (i * (W - 2 * pad)) / (pts.length - 1) : (W - 2 * pad) / 2);
  const Y = (v) => H - pad - ((v - minV) / span) * (H - 2 * pad);
  const linePts = pts.map((p, i) => `${X(i)},${Y(p[1])}`).join(' ');
  const areaPts = `${X(0)},${H - pad} ${linePts} ${X(pts.length - 1)},${H - pad}`;
  const latest = vals[vals.length - 1];
  const change = Math.round((latest - vals[0]) * 10) / 10;
  const labelStep = pts.length > 7 ? Math.ceil(pts.length / 5) : 1;

  return `
    <div class="stat-grid">
      <div class="stat-pill"><div class="label">Best</div><div class="val num">${rawMax} ${unit}</div></div>
      <div class="stat-pill"><div class="label">Latest</div><div class="val num">${latest} ${unit}</div></div>
      <div class="stat-pill"><div class="label">Change</div><div class="val num" style="color:${change >= 0 ? 'var(--success)' : 'var(--danger)'}">${change >= 0 ? '+' : ''}${change}</div></div>
    </div>
    <div class="card">
      <svg viewBox="0 0 ${W} ${H}" width="100%">
        <defs>
          <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28"/>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.0"/>
          </linearGradient>
        </defs>
        ${[0.25, 0.5, 0.75].map((r) => {
          const y = pad + r * (H - 2 * pad);
          return `<line x1="${pad}" y1="${y}" x2="${W - pad}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 3"/>`;
        }).join('')}
        ${pts.length > 1 ? `<polygon fill="url(#areaGrad)" points="${areaPts}"/><polyline fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" points="${linePts}"/>` : ''}
        ${pts.map((p, i) => {
          const showLabel = i === 0 || i === pts.length - 1 || p[1] === rawMax || p[1] === rawMin || i % labelStep === 0;
          return `<circle cx="${X(i)}" cy="${Y(p[1])}" r="3.5" fill="var(--accent)"/>${showLabel ? `<text x="${X(i)}" y="${Y(p[1]) - 8}" text-anchor="middle">${p[1]}</text>` : ''}`;
        }).join('')}
        ${pts.length === 1
          ? `<text x="${X(0)}" y="${H - 8}" text-anchor="middle">${pts[0][0]}</text>`
          : `<text x="${pad}" y="${H - 8}">${pts[0][0]}</text><text x="${W - pad}" y="${H - 8}" text-anchor="end">${pts[pts.length - 1][0]}</text>`
        }
      </svg>
    </div>
  `;
}

const CHART_MUSCLE_GROUPS = [
  { name: 'Chest', muscles: ['Chest'] },
  { name: 'Back', muscles: ['Back', 'Deadlift'] },
  { name: 'Shoulders', muscles: ['Shoulders'] },
  { name: 'Legs', muscles: ['Quads', 'Hamstrings', 'Glutes', 'Calves'] },
  { name: 'Biceps', muscles: ['Biceps'] },
  { name: 'Triceps', muscles: ['Triceps'] },
  { name: 'Core', muscles: ['Abs'] }
];
const CHART_COLORS = ['#84cc16', '#38bdf8', '#f97316', '#a855f7', '#ec4899', '#14b8a6'];

function buildMuscleGroupData(group, mode) {
  const byEx = {};
  state.logs.forEach((l) => {
    const m = getMuscle(l.ex);
    if (!group.muscles.includes(m)) return;
    if (getExKind(l.ex) === 'timed') return;
    const working = l.sets.filter((s) => (s.type || 'working') !== 'warmup' && (Number(s.r) || 0) > 0);
    if (!working.length) return;
    if (!byEx[l.ex]) byEx[l.ex] = {};
    const existing = byEx[l.ex][l.d] || [];
    byEx[l.ex][l.d] = existing.concat(working);
  });

  const exNames = Object.keys(byEx)
    .sort((a, b) => Object.keys(byEx[b]).length - Object.keys(byEx[a]).length || a.localeCompare(b))
    .slice(0, 6);

  if (!exNames.length) return null;

  const series = exNames.map((exName, idx) => {
    const dates = Object.keys(byEx[exName]).sort();
    const rawPts = dates.map((d) => {
      const sets = byEx[exName][d];
      let topSet = sets[0];
      let max1RM = 0;
      sets.forEach((s) => {
        const wDisp = toDisplayWeight(s.w);
        const r = Number(s.r) || 0;
        const est = calc1RM(wDisp, r);
        if (est > max1RM) max1RM = est;
        if ((Number(s.w) || 0) > (Number(topSet.w) || 0) || ((Number(s.w) || 0) === (Number(topSet.w) || 0) && r > (Number(topSet.r) || 0))) {
          topSet = s;
        }
      });
      return {
        date: d,
        topWDisp: toDisplayWeight(topSet.w),
        topReps: Number(topSet.r) || 0,
        max1RM: Math.round(max1RM * 10) / 10
      };
    });

    const base1RM = rawPts.find((p) => p.max1RM > 0)?.max1RM || 0;
    const pts = rawPts.map((p) => {
      let val = p.max1RM;
      if (mode === 'pct') {
        val = base1RM > 0 ? Math.round(((p.max1RM - base1RM) / base1RM) * 1000) / 10 : 0;
      } else if (mode === 'top') {
        val = p.topWDisp;
      }
      return { ...p, val };
    });

    return { ex: exName, color: CHART_COLORS[idx % CHART_COLORS.length], pts };
  });

  return { name: group.name, series };
}

function renderMuscleGroupCard(groupData, mode) {
  const u = unitLabel();
  const visibleSeries = groupData.series.filter((s) => !ui.hiddenChartEx[`${groupData.name}:${s.ex}`]);
  const dates = [...new Set(visibleSeries.flatMap((s) => s.pts.map((p) => p.date)))].sort();

  const W = 320, H = 180, padL = 38, padR = 14, padT = 16, padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  let chartInner = '<div class="muted" style="padding:28px 0;text-align:center">Tap an exercise pill below to show its line.</div>';
  let activeTip = null;

  if (visibleSeries.length && dates.length) {
    const allVals = visibleSeries.flatMap((s) => s.pts.map((p) => p.val));
    let minV = Math.min(...allVals);
    let maxV = Math.max(...allVals);
    if (mode === 'pct') {
      minV = Math.min(0, minV);
      maxV = Math.max(0, maxV);
    }
    if (minV === maxV) {
      const pad = mode === 'pct' ? 10 : 5;
      minV = mode === 'pct' ? minV - pad : Math.max(0, minV - pad);
      maxV = maxV + pad;
    } else {
      const margin = (maxV - minV) * 0.12;
      minV = mode === 'pct' ? minV - margin : Math.max(0, minV - margin);
      maxV = maxV + margin;
    }
    const span = maxV - minV || 1;
    const X = (d) => {
      if (dates.length === 1) return padL + plotW / 2;
      return padL + (dates.indexOf(d) * plotW) / (dates.length - 1);
    };
    const Y = (v) => padT + plotH - ((v - minV) / span) * plotH;
    const fmtY = (v) => {
      const n = Math.round(v * 10) / 10;
      return mode === 'pct' ? `${n > 0 ? '+' : ''}${n}%` : `${n}`;
    };

    const tipTarget = ui.chartTooltip;
    if (tipTarget && tipTarget.group === groupData.name) {
      const sMatch = visibleSeries.find((s) => s.ex === tipTarget.ex);
      const pMatch = sMatch?.pts.find((p) => p.date === tipTarget.date);
      if (sMatch && pMatch) activeTip = { ...pMatch, ex: sMatch.ex, color: sMatch.color };
    }

    const yTicks = [minV, (minV + maxV) / 2, maxV];
    const zeroY = mode === 'pct' && minV <= 0 && maxV >= 0 ? Y(0) : null;

    chartInner = `
      <svg viewBox="0 0 ${W} ${H}" width="100%" class="multi-chart-svg">
        ${yTicks.map((v) => {
          const y = Y(v);
          return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 3"/>
            <text x="${padL - 5}" y="${y + 3}" text-anchor="end">${fmtY(v)}</text>
          `;
        }).join('')}
        ${zeroY != null ? `<line x1="${padL}" y1="${zeroY}" x2="${W - padR}" y2="${zeroY}" stroke="var(--border-strong)" stroke-width="1"/>` : ''}
        ${visibleSeries.map((s) => {
          const linePts = s.pts.map((p) => `${X(p.date)},${Y(p.val)}`).join(' ');
          return `
            ${s.pts.length > 1 ? `<polyline fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" points="${linePts}"/>` : ''}
            ${s.pts.map((p) => {
              const cx = X(p.date);
              const cy = Y(p.val);
              const isSel = activeTip && activeTip.ex === s.ex && activeTip.date === p.date;
              return `
                ${isSel ? `<circle cx="${cx}" cy="${cy}" r="7.5" fill="none" stroke="${s.color}" stroke-width="1.8" opacity="0.7"/>` : ''}
                <circle cx="${cx}" cy="${cy}" r="4" fill="${s.color}" stroke="var(--surface)" stroke-width="1.4"/>
                <circle cx="${cx}" cy="${cy}" r="14" fill="transparent" class="chart-dot-hit" data-action="chart-dot" data-group="${esc(groupData.name)}" data-ex="${esc(s.ex)}" data-date="${esc(p.date)}"/>
              `;
            }).join('')}
          `;
        }).join('')}
        ${dates.length === 1
          ? `<text x="${X(dates[0])}" y="${H - 6}" text-anchor="middle">${dates[0].slice(5)}</text>`
          : `<text x="${padL}" y="${H - 6}" text-anchor="start">${dates[0].slice(5)}</text>
             <text x="${W - padR}" y="${H - 6}" text-anchor="end">${dates[dates.length - 1].slice(5)}</text>`
        }
      </svg>
    `;
  }

  return `
    <div class="card muscle-chart-card">
      <div class="row" style="margin-bottom:6px">
        <b style="font-size:15px">${esc(groupData.name)}</b>
        <span class="muted fixed" style="font-size:12px">${groupData.series.length} exercise${groupData.series.length > 1 ? 's' : ''}</span>
      </div>
      ${activeTip ? `
        <div class="chart-tooltip">
          <div class="row" style="margin-bottom:2px">
            <span style="display:flex;align-items:center;gap:6px">
              <span class="legend-dot" style="background:${activeTip.color}"></span>
              <b>${esc(activeTip.ex)}</b>
            </span>
            <button class="del-set-btn fixed" data-action="close-chart-tip" aria-label="Close tooltip">×</button>
          </div>
          <div class="num muted" style="font-size:12px">
            ${esc(activeTip.date)} · Top: <b>${activeTip.topWDisp}${u} × ${activeTip.topReps}</b> · Est 1RM: <b>${activeTip.max1RM}${u}</b>${mode === 'pct' ? ` (${activeTip.val > 0 ? '+' : ''}${activeTip.val}%)` : ''}
          </div>
        </div>
      ` : ''}
      ${chartInner}
      <div class="chart-legend">
        ${groupData.series.map((s) => {
          const isHidden = Boolean(ui.hiddenChartEx[`${groupData.name}:${s.ex}`]);
          return `
            <button class="legend-pill ${isHidden ? 'is-hidden' : ''}" data-action="toggle-chart-ex" data-group="${esc(groupData.name)}" data-ex="${esc(s.ex)}">
              <span class="legend-dot" style="background:${s.color}"></span>
              <span>${esc(s.ex)}</span>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function viewProgress() {
  const sub = ui.progressSub;
  const subNav = `
    <div class="pill-bar" style="margin-bottom:8px">
      <button class="pill ${sub === 'charts' ? 'active' : ''}" data-action="prog-sub" data-sub="charts">Charts</button>
      <button class="pill ${sub === 'prs' ? 'active' : ''}" data-action="prog-sub" data-sub="prs">PR Wall</button>
      <button class="pill ${sub === 'muscle' ? 'active' : ''}" data-action="prog-sub" data-sub="muscle">Muscle Sets</button>
      <button class="pill ${sub === 'body' ? 'active' : ''}" data-action="prog-sub" data-sub="body">Body Log</button>
    </div>
  `;

  if (sub === 'prs') {
    return `
      <h2>Personal Records</h2>
      ${subNav}
      <input type="search" placeholder="Search PRs..." data-search="pr" value="${esc(ui.prSearch)}" style="margin-bottom:10px">
      <div id="pr-wall-list">${renderPRWallList()}</div>
    `;
  }

  if (sub === 'muscle') {
    const wkStart = ui.muscleWeek;
    const wkEnd = shiftDays(wkStart, 6);
    const counts = {};
    [...MUSCLES, 'Deadlift'].forEach((m) => { counts[m] = 0; });
    state.logs.forEach((l) => {
      if (l.d < wkStart || l.d > wkEnd) return;
      const m = getMuscle(l.ex);
      if (!m) return;
      const working = l.sets.filter((s) => (s.type || 'working') !== 'warmup').length;
      counts[m] = (counts[m] || 0) + working;
    });
    const totalSets = Object.values(counts).reduce((a, b) => a + b, 0);

    return `
      <h2>Weekly Muscle Volume</h2>
      ${subNav}
      <div class="card">
        <div class="row">
          <button class="ghost sm fixed" data-action="mweek-prev">←</button>
          <div style="text-align:center"><b>${wkStart} → ${wkEnd}</b><div class="muted num">${totalSets} working sets</div></div>
          <button class="ghost sm fixed" data-action="mweek-next">→</button>
        </div>
      </div>
      <div class="card">
        <p class="muted" style="margin-bottom:10px">Target zone: 10–20 working sets / week per muscle (warmups excluded).</p>
        ${Object.entries(counts).map(([m, c]) => {
          const pct = Math.min(100, (c / 20) * 100);
          const inZone = c >= 10 && c <= 20;
          return `
            <div class="mv-row">
              <div class="row" style="margin-bottom:4px">
                <span style="font-weight:600">${esc(m)}</span>
                <span class="num fixed" style="color:${inZone ? 'var(--success)' : c > 20 ? 'var(--warning)' : 'var(--muted)'}">${c} sets</span>
              </div>
              <div class="mv-track"><div class="mv-fill ${inZone ? 'in-zone' : ''}" style="width:${pct}%"></div></div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  if (sub === 'body') {
    const u = unitLabel();
    const sorted = [...(state.bodyLogs || [])].sort((a, b) => (a.d < b.d ? 1 : -1));
    const pts = [...sorted]
      .filter((b) => b.weightKg > 0)
      .reverse()
      .slice(-12)
      .map((b) => [b.d.slice(5), toDisplayWeight(b.weightKg)]);

    return `
      <h2>Bodyweight & Measurements</h2>
      ${subNav}
      <div class="card">
        <div class="row" style="margin-bottom:8px">
          <input id="bl-date" type="date" value="${today()}" max="${today()}">
          <input id="bl-weight" type="number" inputmode="decimal" step="0.1" placeholder="Weight (${u})">
        </div>
        <div class="row" style="margin-bottom:8px">
          <input id="bl-waist" type="number" inputmode="decimal" step="0.5" placeholder="Waist (cm)">
          <input id="bl-chest" type="number" inputmode="decimal" step="0.5" placeholder="Chest (cm)">
          <input id="bl-arms" type="number" inputmode="decimal" step="0.5" placeholder="Arms (cm)">
        </div>
        <div class="row">
          <input id="bl-note" type="text" placeholder="Note (optional)">
          <button class="primary fixed" data-action="save-body-log">Log</button>
        </div>
      </div>

      ${pts.length ? renderSvgChart(pts, u) : ''}

      <div class="card">
        <h3 style="margin-top:0">Recent Entries</h3>
        ${sorted.length ? sorted.slice(0, 15).map((b, i) => `
          <div class="row" style="padding:7px 0;border-top:1px solid var(--border)">
            <div>
              <b class="num">${esc(b.d)}</b>
              ${b.weightKg ? `<span class="num" style="margin-left:8px">${toDisplayWeight(b.weightKg)} ${u}</span>` : ''}
              <div class="muted num" style="font-size:12px">
                ${[b.waistCm ? `Waist ${b.waistCm}cm` : '', b.chestCm ? `Chest ${b.chestCm}cm` : '', b.armsCm ? `Arms ${b.armsCm}cm` : '', b.note ? esc(b.note) : ''].filter(Boolean).join(' · ') || '—'}
              </div>
            </div>
            <button class="danger sm fixed" data-action="del-body-log" data-date="${esc(b.d)}" data-idx="${i}">×</button>
          </div>
        `).join('') : '<p class="muted">No body measurements logged yet.</p>'}
      </div>
    `;
  }

  const mode = ui.chartMode;
  const u = unitLabel();
  const groupCards = CHART_MUSCLE_GROUPS
    .map((g) => buildMuscleGroupData(g, mode))
    .filter(Boolean)
    .map((gd) => renderMuscleGroupCard(gd, mode))
    .join('');

  return `
    <h2>Progress</h2>
    ${subNav}
    <div class="pill-bar" style="margin-bottom:10px">
      <button class="pill ${mode === 'pct' ? 'active' : ''}" data-action="chart-mode" data-mode="pct">% Strength Gain</button>
      <button class="pill ${mode === '1rm' ? 'active' : ''}" data-action="chart-mode" data-mode="1rm">Est. 1RM (${u})</button>
      <button class="pill ${mode === 'top' ? 'active' : ''}" data-action="chart-mode" data-mode="top">Top Set (${u})</button>
    </div>
    ${groupCards || '<div class="card muted">No working sets logged yet. Log a workout to see muscle group charts.</div>'}
  `;
}

function viewSettings() {
  const isNative = Boolean(getCapPlugin('Filesystem'));
  return `
    <h2>Settings</h2>
    <div class="card">
      <div class="row">
        <div><b>Weight Unit</b><div class="muted">Used for logging & charts</div></div>
        <div class="row fixed" style="width:130px">
          <button class="sm ${state.unit === 'kg' ? 'active' : 'ghost'}" data-action="set-unit" data-unit="kg">kg</button>
          <button class="sm ${state.unit === 'lbs' ? 'active' : 'ghost'}" data-action="set-unit" data-unit="lbs">lbs</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="row">
        <div><b>Default Rest Timer</b><div class="muted">Auto-starts when checking a set</div></div>
        <select class="fixed" style="width:110px" data-change="rest-seconds">
          ${[45, 60, 90, 120, 150, 180, 240].map((s) => `<option value="${s}" ${state.restSeconds === s ? 'selected' : ''}>${s}s</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="card">
      <div class="row">
        <div><b>Keep Screen Awake</b><div class="muted">Prevent sleep while logging</div></div>
        <button class="sm fixed ${state.keepAwake ? 'active' : 'ghost'}" data-action="toggle-wake">${state.keepAwake ? 'ON' : 'OFF'}</button>
      </div>
    </div>

    <div class="card">
      <button class="ghost" data-action="toggle-theme" style="width:100%">
        Switch to ${state.theme === 'dark' ? 'Light' : 'Dark'} Mode
      </button>
    </div>

    <div class="card">
      <div class="row" style="margin-bottom:8px">
        <div>
          <b>Backups</b>
          <div class="muted">Last backup: ${state.lastBackup ? new Date(state.lastBackup).toDateString() : 'Never'}</div>
        </div>
        ${isNative ? `<button class="sm fixed ${state.autoBackup ? 'active' : 'ghost'}" data-action="toggle-autobackup">Auto: ${state.autoBackup ? 'ON' : 'OFF'}</button>` : ''}
      </div>
      <div class="row" style="margin-top:10px;flex-wrap:wrap">
        <button class="primary" data-action="export-json">Export JSON</button>
        <button class="ghost" data-action="export-csv">Export CSV</button>
        <button class="ghost" data-action="import-json">Import JSON</button>
        <button class="ghost" data-action="import-csv">Import Strong/Hevy CSV</button>
      </div>
      ${isNative ? `
        <div class="row" style="margin-top:8px">
          <button class="ghost sm" data-action="run-autobackup">Save Auto-Backup Now</button>
          <button class="ghost sm" data-action="restore-autobackup">Restore Auto-Backup</button>
        </div>
      ` : ''}
      <input id="file-import" type="file" accept=".json" hidden>
      <input id="file-csv-import" type="file" accept=".csv,text/csv" hidden>
    </div>

    <div class="card">
      <div style="margin-bottom:8px">
        <b>Optional Cloud Sync</b>
        <div class="muted">Sync JSON backup to a Firebase RTDB URL (e.g. <code>https://.../ironlog.json</code>)</div>
      </div>
      <input id="cloud-url" type="url" placeholder="https://your-project.firebaseio.com/ironlog.json" value="${esc(state.cloudSync?.url || '')}" style="margin-bottom:8px">
      <div class="row">
        <button class="primary sm" data-action="cloud-push">Push to Cloud</button>
        <button class="ghost sm" data-action="cloud-pull">Pull from Cloud</button>
      </div>
    </div>
  `;
}

function renderExPickerItems() {
  const q = ui.exPickerSearch.trim().toLowerCase();
  const m = ui.exPickerMuscle;
  const items = state.ex.filter((e) => (m === 'ALL' || e.m === m) && (!q || e.n.toLowerCase().includes(q) || e.m.toLowerCase().includes(q)));
  if (!items.length) return '<p class="muted" style="padding:10px 0">No matching exercises.</p>';
  return items.map((e) => `
    <button class="picker-item" data-action="pick-ex-today" data-ex="${esc(e.n)}">
      <span><b>${esc(e.n)}</b></span>
      <span class="muted">${esc(e.m)}${e.kind && e.kind !== 'weighted' ? ` · ${e.kind}` : ''}</span>
    </button>
  `).join('');
}

function renderSplitChips(di) {
  const day = ui.draftSplit.days[di];
  const q = ui.splitSearch.trim().toLowerCase();
  return state.ex
    .filter((e) => !q || e.n.toLowerCase().includes(q) || e.m.toLowerCase().includes(q))
    .map((e) => `<button class="${day.e.includes(e.n) ? 'active' : 'ghost'}" data-action="toggle-day-ex" data-idx="${di}" data-ex="${esc(e.n)}">${esc(e.n)}</button>`)
    .join('');
}

function viewModal() {
  if (ui.modal === 'ex') {
    const editing = ui.editExIdx != null ? state.ex[ui.editExIdx] : null;
    const curKind = editing?.kind || 'weighted';
    const curRest = editing?.restSec || '';
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2 style="margin-top:0">${editing ? 'Edit Exercise' : 'New Exercise'}</h2>
          <input id="ex-name" placeholder="Exercise name" value="${esc(editing ? editing.n : '')}">
          <div class="row" style="margin:10px 0">
            <select id="ex-muscle">
              ${[...MUSCLES, 'Deadlift'].map((m) => `<option ${editing && editing.m === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
            <select id="ex-kind">
              <option value="weighted" ${curKind === 'weighted' ? 'selected' : ''}>Weighted</option>
              <option value="bodyweight" ${curKind === 'bodyweight' ? 'selected' : ''}>Bodyweight</option>
              <option value="timed" ${curKind === 'timed' ? 'selected' : ''}>Timed (sec)</option>
            </select>
          </div>
          <label class="muted" style="display:block;margin-bottom:4px">Custom Rest Timer (optional)</label>
          <select id="ex-rest" style="margin-bottom:12px">
            <option value="">Default (${state.restSeconds}s)</option>
            ${[30, 45, 60, 90, 120, 150, 180, 240, 300].map((s) => `<option value="${s}" ${curRest === s ? 'selected' : ''}>${s}s</option>`).join('')}
          </select>
          <div class="row">
            <button class="ghost" data-action="close-modal">Cancel</button>
            <button class="primary" data-action="save-ex">Save</button>
          </div>
        </div>
      </div>
    `;
  }

  if (ui.modal === 'ex-picker') {
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="row" style="margin-bottom:10px">
            <h2 style="margin:0">Add Exercise</h2>
            <button class="ghost sm fixed" data-action="open-new-ex">+ New</button>
          </div>
          <input type="search" placeholder="Search by name or muscle..." data-search="ex-picker" value="${esc(ui.exPickerSearch)}" autofocus>
          <div class="pill-bar" style="margin:8px 0">
            <button class="pill ${ui.exPickerMuscle === 'ALL' ? 'active' : ''}" data-action="picker-muscle" data-m="ALL">All</button>
            ${[...MUSCLES, 'Deadlift'].map((m) => `<button class="pill ${ui.exPickerMuscle === m ? 'active' : ''}" data-action="picker-muscle" data-m="${m}">${m}</button>`).join('')}
          </div>
          <div id="ex-picker-list" class="picker-list">${renderExPickerItems()}</div>
          <button class="ghost" data-action="close-modal" style="width:100%;margin-top:10px">Close</button>
        </div>
      </div>
    `;
  }

  if (ui.modal === 'plates') {
    const u = unitLabel();
    const bars = state.unit === 'lbs' ? [45, 35, 15] : [20, 15, 10];
    const barDisp = ui.plateBarDisp ?? bars[0];
    const targetDisp = ui.plateTargetDisp ?? (state.unit === 'lbs' ? 135 : 60);
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2 style="margin-top:0">Plate Calculator (${u})</h2>
          <div class="row">
            <div>
              <label class="muted" style="font-size:12px">Target Weight (${u})</label>
              <input id="plate-target" type="number" inputmode="decimal" step="${weightStep()}" value="${targetDisp}">
            </div>
            <div style="max-width:120px">
              <label class="muted" style="font-size:12px">Barbell</label>
              <select id="plate-bar">
                ${bars.map((b) => `<option value="${b}" ${b === barDisp ? 'selected' : ''}>${b} ${u}</option>`).join('')}
              </select>
            </div>
          </div>
          <div id="plate-result">${renderPlateResultHtml(targetDisp, barDisp)}</div>
          <button class="ghost" data-action="close-modal" style="width:100%;margin-top:12px">Close</button>
        </div>
      </div>
    `;
  }

  if (ui.modal === 'summary' && ui.summaryData) {
    const s = ui.summaryData;
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2 style="margin-top:0">Workout Complete</h2>
          <p class="muted" style="margin-bottom:10px">${esc(s.date)}</p>
          <div class="stat-grid">
            <div class="stat-pill"><div class="label">Duration</div><div class="val num">${formatDur(s.durationSec)}</div></div>
            <div class="stat-pill"><div class="label">Sets</div><div class="val num">${s.workingSets}</div></div>
            <div class="stat-pill"><div class="label">Volume</div><div class="val num">${s.volume} ${unitLabel()}</div></div>
          </div>
          <div class="card">
            <div><b>Exercises:</b> ${s.exerciseCount}</div>
            ${s.prs.length ? `<div style="margin-top:6px;color:var(--accent)"><b>PRs Hit:</b> ${esc(s.prs.join(', '))}</div>` : '<div class="muted" style="margin-top:6px">Solid session logged!</div>'}
          </div>
          <button class="primary" data-action="close-modal" style="width:100%">Done</button>
        </div>
      </div>
    `;
  }

  if (ui.modal === 'split') {
    const sp = ui.draftSplit;
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2 style="margin-top:0">${ui.editSplitIdx != null ? 'Edit Split' : 'New Split'}</h2>
          <input data-input="split-name" placeholder="Split name" value="${esc(sp.n)}">
          <input type="search" placeholder="Filter exercises in days..." data-search="split-ex" value="${esc(ui.splitSearch)}" style="margin-top:8px">
          ${sp.days.map((d, di) => `
            <div class="card" style="margin-top:10px">
              <div class="row">
                <input data-input="day-name" data-idx="${di}" placeholder="Day name (e.g. Push)" value="${esc(d.n)}">
                ${sp.days.length > 1 ? `<button class="danger sm fixed" data-action="del-draft-day" data-idx="${di}">×</button>` : ''}
              </div>
              <div class="chips" id="split-chips-${di}">
                ${renderSplitChips(di)}
              </div>
            </div>
          `).join('')}
          <button class="ghost" data-action="add-draft-day" style="width:100%;margin:8px 0">+ Add Day</button>
          <div class="row">
            <button class="ghost" data-action="close-modal">Cancel</button>
            <button class="primary" data-action="save-split">Save Split</button>
          </div>
        </div>
      </div>
    `;
  }
  if (ui.modal === 'ex-history' && ui.historyEx) {
    const exName = ui.historyEx;
    const kind = getExKind(exName);
    const sessions = state.logs
      .filter((l) => l.ex === exName && l.sets.length)
      .sort((a, b) => (a.d < b.d ? 1 : -1));
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="row" style="margin-bottom:10px">
            <h2 style="margin:0">${esc(exName)} History</h2>
            <span class="muted fixed">${sessions.length} session${sessions.length === 1 ? '' : 's'}</span>
          </div>
          <div class="picker-list">
            ${sessions.length ? sessions.map((l) => `
              <div class="card" style="margin-bottom:6px">
                <div class="row" style="margin-bottom:4px">
                  <b class="num">${esc(l.d)}</b>
                  <span class="muted num fixed">${l.sets.length} sets</span>
                </div>
                <div class="num muted" style="font-size:13px">${l.sets.map((s) => `${formatSetShort(s, kind)}${s.rpe ? ` @${s.rpe}` : ''}`).join(' · ')}</div>
                ${l.note ? `<div class="muted" style="font-size:12px;margin-top:4px">${esc(l.note)}</div>` : ''}
              </div>
            `).join('') : '<p class="muted">No logged sessions yet for this exercise.</p>'}
          </div>
          <button class="ghost" data-action="close-modal" style="width:100%;margin-top:10px">Close</button>
        </div>
      </div>
    `;
  }
  if (ui.modal === 'protein') {
    const date = ui.activeDate;
    const pTarget = state.protein?.target || 150;
    const pToday = state.protein?.logs?.[date] || 0;
    const pPct = Math.min(100, Math.round((pToday / Math.max(1, pTarget)) * 100));
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="row" style="margin-bottom:10px">
            <h2 style="margin:0">Daily Protein</h2>
            <span class="muted num fixed">${esc(date)}</span>
          </div>
          <div class="card">
            <div class="row" style="margin-bottom:8px">
              <div class="num" style="font-size:20px;font-weight:800">${pToday}g <span class="muted" style="font-size:14px;font-weight:500">/ <button class="inline-link num" data-action="edit-protein-target">${pTarget}g</button></span></div>
              <span class="num muted fixed">${pPct}%</span>
            </div>
            <div class="mv-track"><div class="mv-fill ${pToday >= pTarget ? 'in-zone' : ''}" style="width:${pPct}%"></div></div>
          </div>
          <div class="row" style="margin-bottom:10px">
            <button class="ghost sm num" data-action="add-protein" data-g="10">+10g</button>
            <button class="ghost sm num" data-action="add-protein" data-g="20">+20g</button>
            <button class="ghost sm num" data-action="add-protein" data-g="30">+30g</button>
            <button class="ghost sm num" data-action="add-protein" data-g="40">+40g</button>
          </div>
          <div class="row" style="margin-bottom:12px">
            <input id="protein-custom" type="number" inputmode="numeric" placeholder="Custom grams (e.g. 25)">
            <button class="primary fixed" data-action="add-protein-custom">Add</button>
          </div>
          <div class="row">
            ${pToday > 0 ? `<button class="danger sm" data-action="reset-protein">Reset</button>` : ''}
            <button class="ghost" data-action="close-modal">Close</button>
          </div>
        </div>
      </div>
    `;
  }
  return '';
}

const NAV_ITEMS = [
  ['workout', 'Workout', '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/></svg>'],
  ['history', 'History', '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>'],
  ['splits', 'Splits', '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>'],
  ['progress', 'Progress', '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>'],
  ['settings', 'Settings', '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>']
];

function render(resetScroll = false) {
  const scrollY = resetScroll ? 0 : window.scrollY;
  document.documentElement.classList.toggle('light', state.theme === 'light');

  const views = {
    workout: viewWorkout,
    history: viewHistory,
    splits: viewSplits,
    progress: viewProgress,
    settings: viewSettings
  };

  $('#app').innerHTML = views[ui.tab]();
  $('#modal').innerHTML = viewModal();
  const pTarget = state.protein?.target || 150;
  const pToday = state.protein?.logs?.[ui.activeDate] || 0;
  const pDone = pToday >= pTarget;
  $('#protein-bubble').innerHTML = `
    <button class="protein-fab ${pDone ? 'done' : ''}" data-action="open-protein" title="Daily Protein Counter">
      <span class="num">${pToday}/${pTarget}g</span>
    </button>
  `;
  $('#nav').innerHTML = NAV_ITEMS.map(([key, label, icon]) =>
    `<button data-action="tab" data-tab="${key}" class="${ui.tab === key ? 'active' : ''}">${icon}<span>${label}</span></button>`
  ).join('');

  updateWakeButton();
  syncStatusBar();
  syncSessionTicker();
  window.scrollTo(0, scrollY);
}

async function syncStatusBar() {
  const StatusBar = getCapPlugin('StatusBar');
  if (!StatusBar) return;
  try {
    const isLight = state.theme === 'light';
    await StatusBar.setStyle({ style: isLight ? 'LIGHT' : 'DARK' });
    await StatusBar.setBackgroundColor({ color: isLight ? '#f4f5f7' : '#0d0f12' });
  } catch {
    // Ignore on unsupported platforms
  }
}

async function exportFile(content, filename, mimeType) {
  const Filesystem = getCapPlugin('Filesystem');
  const Share = getCapPlugin('Share');
  try {
    if (Filesystem && Share) {
      await Filesystem.writeFile({ path: filename, data: content, directory: 'CACHE', encoding: 'utf8' });
      const uri = await Filesystem.getUri({ path: filename, directory: 'CACHE' });
      await Share.share({ title: 'IronLog Export', files: [uri.uri] });
      return true;
    }
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

async function exportCSV() {
  const rows = [['Date', 'Exercise', 'Set', 'Reps/Sec', 'Weight (kg)', 'Type', 'RPE', 'Note']];
  state.logs.forEach((l) => {
    const kind = getExKind(l.ex);
    l.sets.forEach((s, i) => {
      const val2 = kind === 'timed' ? (s.sec ?? s.r ?? 0) : s.r;
      rows.push([l.d, `"${l.ex.replace(/"/g, '""')}"`, i + 1, val2, s.w, s.type || 'working', s.rpe ?? '', `"${(l.note || '').replace(/"/g, '""')}"`]);
    });
  });
  const csv = rows.map((r) => r.join(',')).join('\n');
  const ok = await exportFile(csv, `ironlog-export-${today()}.csv`, 'text/csv');
  if (ok) toast('CSV exported');
}

function buildWorkoutSummary(date) {
  const dayLogs = state.logs.filter((l) => l.d === date && l.sets.length);
  let workingSets = 0;
  let volume = 0;
  const prs = [];
  dayLogs.forEach((l) => {
    l.sets.forEach((s) => {
      if ((s.type || 'working') === 'warmup') return;
      workingSets += 1;
      volume += (s.r || 0) * toDisplayWeight(s.w || 0);
      if (checkPRs(l.ex, s, l) && !prs.includes(l.ex)) prs.push(l.ex);
    });
  });
  return {
    date,
    durationSec: getSessionElapsedSec(date),
    exerciseCount: dayLogs.length,
    workingSets,
    volume: Math.round(volume * 10) / 10,
    prs
  };
}

// --- Event Listeners ---
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    tickRestTimer();
    syncWakeLock();
  }
});

document.addEventListener('focusin', (e) => {
  const row = e.target.closest('[data-select-set]');
  if (row) ui.activeSetIdx = Number(row.dataset.selectSet);
});

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) {
    const row = e.target.closest('[data-select-set]');
    if (row) ui.activeSetIdx = Number(row.dataset.selectSet);
    return;
  }

  const action = btn.dataset.action;
  const idx = Number(btn.dataset.idx);
  const exName = btn.dataset.ex;

  if (action === 'tab') {
    ui.tab = btn.dataset.tab;
    ui.openEx = null;
    render(true);
    return;
  }
  if (action === 'toggle-theme') {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    await save();
    return;
  }
  if (action === 'toggle-wake') {
    state.keepAwake = !state.keepAwake;
    await syncWakeLock();
    toast(state.keepAwake ? 'Screen will stay awake' : 'Screen sleep restored');
    await save();
    return;
  }
  if (action === 'open-plate-calc') {
    ui.plateTargetDisp = btn.dataset.weight ? Number(btn.dataset.weight) : (state.unit === 'lbs' ? 135 : 60);
    ui.plateBarDisp = state.unit === 'lbs' ? 45 : 20;
    ui.modal = 'plates';
    render();
    return;
  }
  if (action === 'start-workout') {
    ensureSessionStarted(ui.activeDate);
    await save();
    return;
  }
  if (action === 'reset-workout') {
    if (!confirm('Reset workout timer to 00:00?')) return;
    delete state.sessions[ui.activeDate];
    toast('Workout timer reset');
    await save();
    return;
  }
  if (action === 'finish-workout') {
    const sess = state.sessions[ui.activeDate] || {};
    if (sess.activeStart) {
      sess.durationSec = (sess.durationSec || 0) + Math.max(0, Math.floor((Date.now() - sess.activeStart) / 1000));
      delete sess.activeStart;
      state.sessions[ui.activeDate] = sess;
    }
    ui.summaryData = buildWorkoutSummary(ui.activeDate);
    ui.modal = 'summary';
    await save();
    return;
  }
  if (action === 'open-summary') {
    ui.summaryData = buildWorkoutSummary(ui.activeDate);
    ui.modal = 'summary';
    render();
    return;
  }
  if (action === 'pick-split') {
    ui.splitDay = btn.dataset.sd;
    ui.openEx = null;
    render();
    return;
  }
  if (action === 'toggle-ex') {
    ui.openEx = ui.openEx === exName ? null : exName;
    ui.activeSetIdx = null;
    render();
    return;
  }
  if (action === 'move-ex') {
    const dir = Number(btn.dataset.dir);
    const list = getOrderedWorkoutList(ui.activeDate);
    const pos = list.indexOf(exName);
    const target = pos + dir;
    if (pos >= 0 && target >= 0 && target < list.length) {
      [list[pos], list[target]] = [list[target], list[pos]];
      state.exOrder[ui.activeDate] = list;
      await save();
    }
    return;
  }
  if (action === 'toggle-superset') {
    const date = ui.activeDate;
    const list = getOrderedWorkoutList(date);
    const pos = list.indexOf(exName);
    const map = state.supersets[date] || {};
    if (map[exName]) {
      const grp = map[exName];
      delete map[exName];
      // If only 1 item remains in that group, clean it up too
      const remaining = Object.keys(map).filter((k) => map[k] === grp);
      if (remaining.length <= 1) remaining.forEach((k) => delete map[k]);
      state.supersets[date] = map;
      await save();
      return;
    }
    const partner = list[pos + 1] || list[pos - 1];
    if (!partner) return toast('Add another exercise to link a superset');
    const partnerGrp = map[partner];
    const used = new Set(Object.values(map));
    const nextLetter = ['A', 'B', 'C', 'D', 'E'].find((l) => !used.has(l)) || 'S';
    const grp = partnerGrp || nextLetter;
    map[exName] = grp;
    map[partner] = grp;
    state.supersets[date] = map;
    toast(`Linked Superset ${grp}`);
    await save();
    return;
  }
  if (action === 'remove-ex-today') {
    const date = ui.activeDate;
    const log = state.logs.find((l) => l.d === date && l.ex === exName);
    if (log && log.sets.length && !confirm(`Remove "${exName}" and its ${log.sets.length} set(s) from ${date}?`)) return;
    ui.extraEx = ui.extraEx.filter((x) => x !== exName);
    if (log) state.logs.splice(state.logs.indexOf(log), 1);
    if (state.exOrder[date]) state.exOrder[date] = state.exOrder[date].filter((x) => x !== exName);
    if (state.supersets[date]?.[exName]) {
      const grp = state.supersets[date][exName];
      delete state.supersets[date][exName];
      const rem = Object.keys(state.supersets[date]).filter((k) => state.supersets[date][k] === grp);
      if (rem.length <= 1) rem.forEach((k) => delete state.supersets[date][k]);
    }
    state.hiddenEx[date] = state.hiddenEx[date] || [];
    if (!state.hiddenEx[date].includes(exName)) state.hiddenEx[date].push(exName);
    if (ui.openEx === exName) ui.openEx = null;
    ui.activeSetIdx = null;
    toast(`Removed ${exName}`);
    await save();
    return;
  }
  if (action === 'copy-last-week') {
    const date = ui.activeDate;
    const lastWeekDate = shiftDays(date, -7);
    const weekdayName = new Date(date + 'T00:00').toLocaleDateString('en', { weekday: 'long' });
    let prevLogs = state.logs.filter((l) => l.d === lastWeekDate && l.sets.length);
    if (!prevLogs.length) return toast(`No workout logged last ${weekdayName} (${lastWeekDate})`);

    const prevOrder = state.exOrder?.[lastWeekDate];
    if (prevOrder && prevOrder.length) {
      prevLogs = [...prevLogs].sort((a, b) => {
        const ia = prevOrder.indexOf(a.ex);
        const ib = prevOrder.indexOf(b.ex);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
    }

    let copied = 0;
    state.hiddenEx[date] = state.hiddenEx[date] || [];
    prevLogs.forEach((prevLog) => {
      state.hiddenEx[date] = state.hiddenEx[date].filter((x) => x !== prevLog.ex);
      const existing = state.logs.find((l) => l.d === date && l.ex === prevLog.ex);
      if (existing && existing.sets.length) return;
      const log = getOrCreateLog(date, prevLog.ex);
      log.sets = prevLog.sets.map((s) => ({ ...s, done: false }));
      const ss = state.supersets?.[lastWeekDate]?.[prevLog.ex];
      if (ss) {
        state.supersets[date] = state.supersets[date] || {};
        state.supersets[date][prevLog.ex] = ss;
      }
      copied += 1;
    });

    if (!state.exOrder[date]?.length) {
      state.exOrder[date] = prevLogs.map((l) => l.ex);
    }
    toast(copied ? `Copied ${copied} exercise(s) from last ${weekdayName}` : 'Exercises already logged today');
    await save();
    return;
  }
  if (action === 'add-set') {
    const log = getOrCreateLog(ui.activeDate, exName);
    const kind = getExKind(exName);
    const last = log.sets[log.sets.length - 1];
    const newSet = kind === 'timed'
      ? { sec: last ? (last.sec ?? last.r ?? 30) : 30, r: 1, w: last ? last.w : 0, type: 'working', done: false }
      : { r: last ? last.r : 8, w: last ? last.w : (kind === 'bodyweight' ? 0 : 20), type: 'working', done: false };
    log.sets.push(newSet);
    ui.activeSetIdx = log.sets.length - 1;
    await save();
    return;
  }
  if (action === 'copy-prev') {
    const prev = state.logs
      .filter((l) => l.ex === exName && l.d < ui.activeDate && l.sets.length)
      .sort((a, b) => (a.d < b.d ? 1 : -1))[0];
    if (!prev || !prev.sets.length) return;
    const log = getOrCreateLog(ui.activeDate, exName);
    prev.sets.forEach((s) => {
      log.sets.push({ ...s, done: false });
    });
    ui.activeSetIdx = log.sets.length - 1;
    toast(`Copied ${prev.sets.length} sets`);
    await save();
    return;
  }
  if (action === 'step-set') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (!log || !log.sets[idx]) return;
    const field = btn.dataset.field;
    const delta = Number(btn.dataset.delta);
    const set = log.sets[idx];
    if (field === 'w') {
      const nextDisp = Math.max(0, Math.round((toDisplayWeight(set.w) + delta) * 10) / 10);
      set.w = fromDisplayWeight(nextDisp);
    } else if (field === 'r') {
      set.r = Math.max(0, (Number(set.r) || 0) + delta);
    } else if (field === 'sec') {
      set.sec = Math.max(5, (Number(set.sec ?? set.r) || 0) + delta);
    }
    ui.activeSetIdx = idx;
    await save();
    return;
  }
  if (action === 'toggle-done') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (!log || !log.sets[idx]) return;
    const set = log.sets[idx];
    set.done = !set.done;
    if (set.done) {
      if (ui.activeDate === today()) ensureSessionStarted(ui.activeDate);
      const prMsg = checkPRs(exName, set, log);
      if (prMsg) toast(prMsg);
      startRest(getExRest(exName));
    }
    await save();
    return;
  }
  if (action === 'cycle-type') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (!log || !log.sets[idx]) return;
    const cur = log.sets[idx].type || 'working';
    log.sets[idx].type = SET_TYPES[(SET_TYPES.indexOf(cur) + 1) % SET_TYPES.length];
    await save();
    return;
  }
  if (action === 'cycle-rpe') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (!log || !log.sets[idx]) return;
    const cur = log.sets[idx].rpe ?? null;
    log.sets[idx].rpe = RPE_STEPS[(RPE_STEPS.indexOf(cur) + 1) % RPE_STEPS.length];
    await save();
    return;
  }
  if (action === 'del-set') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (!log) return;
    log.sets.splice(idx, 1);
    if (!log.sets.length) state.logs.splice(state.logs.indexOf(log), 1);
    ui.activeSetIdx = null;
    await save();
    return;
  }
  if (action === 'rt-minus') {
    const delta = -15;
    if (timer.paused) {
      timer.remaining = Math.max(0, timer.remaining + delta);
    } else {
      timer.endAt = Math.max(Date.now(), timer.endAt + delta * 1000);
      tickRestTimer();
      if (timer.endAt > Date.now()) scheduleRestNotification(timer.endAt);
    }
    updateRestUI();
    return;
  }
  if (action === 'rt-plus') {
    const delta = 30;
    if (timer.paused) {
      timer.remaining += delta;
    } else {
      timer.endAt += delta * 1000;
      timer.remaining = Math.ceil((timer.endAt - Date.now()) / 1000);
      scheduleRestNotification(timer.endAt);
    }
    timer.total = Math.max(timer.total, timer.remaining);
    updateRestUI();
    return;
  }
  if (action === 'rt-pause') {
    timer.paused = !timer.paused;
    if (timer.paused) {
      cancelRestNotification();
    } else {
      timer.endAt = Date.now() + timer.remaining * 1000;
      scheduleRestNotification(timer.endAt);
    }
    updateRestUI();
    return;
  }
  if (action === 'rt-skip') {
    finishRestTimer(true);
    return;
  }
  if (action === 'sel-cal-day') {
    ui.selectedHistoryDate = btn.dataset.date;
    render();
    return;
  }
  if (action === 'cal-prev' || action === 'cal-next') {
    const [y, m] = ui.calMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + (action === 'cal-next' ? 1 : -1), 1);
    ui.calMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    render();
    return;
  }
  if (action === 'edit-history-day') {
    ui.activeDate = btn.dataset.date;
    ui.extraEx = [];
    ui.openEx = null;
    ui.activeSetIdx = null;
    ui.tab = 'workout';
    render();
    return;
  }
  if (action === 'open-ex-picker') {
    ui.exPickerSearch = '';
    ui.exPickerMuscle = 'ALL';
    ui.modal = 'ex-picker';
    render();
    return;
  }
  if (action === 'picker-muscle') {
    ui.exPickerMuscle = btn.dataset.m;
    render();
    return;
  }
  if (action === 'pick-ex-today') {
    if (!ui.extraEx.includes(exName)) ui.extraEx.push(exName);
    if (state.hiddenEx?.[ui.activeDate]) {
      state.hiddenEx[ui.activeDate] = state.hiddenEx[ui.activeDate].filter((x) => x !== exName);
    }
    ui.openEx = exName;
    ui.activeSetIdx = null;
    ui.modal = null;
    await save();
    return;
  }
  if (action === 'open-new-ex') {
    ui.editExIdx = null;
    ui.modal = 'ex';
    render();
    return;
  }
  if (action === 'edit-ex') {
    ui.editExIdx = idx;
    ui.modal = 'ex';
    render();
    return;
  }
  if (action === 'del-ex') {
    if (!confirm('Delete this exercise from your library?')) return;
    const removed = state.ex[idx];
    state.ex.splice(idx, 1);
    if (removed && ui.openEx === removed.n) ui.openEx = null;
    await save();
    return;
  }
  if (action === 'save-ex') {
    const name = $('#ex-name').value.trim();
    const muscle = $('#ex-muscle').value;
    const kind = $('#ex-kind').value || 'weighted';
    const restVal = $('#ex-rest').value;
    const restSec = restVal ? Number(restVal) : null;
    if (!name) return toast('Enter an exercise name');
    if (ui.editExIdx != null) {
      if (state.ex.some((x, i) => i !== ui.editExIdx && x.n.toLowerCase() === name.toLowerCase())) {
        return toast('Exercise already exists');
      }
      const oldName = state.ex[ui.editExIdx].n;
      state.ex[ui.editExIdx] = { n: name, m: muscle, kind, restSec };
      if (oldName !== name) {
        state.logs.forEach((l) => { if (l.ex === oldName) l.ex = name; });
        state.sp.forEach((sp) => sp.days.forEach((d) => {
          d.e = d.e.map((x) => (x === oldName ? name : x));
        }));
        Object.keys(state.exOrder || {}).forEach((dt) => {
          state.exOrder[dt] = state.exOrder[dt].map((x) => (x === oldName ? name : x));
        });
        Object.keys(state.hiddenEx || {}).forEach((dt) => {
          state.hiddenEx[dt] = state.hiddenEx[dt].map((x) => (x === oldName ? name : x));
        });
        Object.keys(state.supersets || {}).forEach((dt) => {
          if (state.supersets[dt][oldName] != null) {
            state.supersets[dt][name] = state.supersets[dt][oldName];
            delete state.supersets[dt][oldName];
          }
        });
        ui.extraEx = ui.extraEx.map((x) => (x === oldName ? name : x));
        if (ui.openEx === oldName) ui.openEx = name;
        if (ui.historyEx === oldName) ui.historyEx = name;
      }
    } else {
      if (state.ex.some((x) => x.n.toLowerCase() === name.toLowerCase())) return toast('Exercise already exists');
      state.ex.push({ n: name, m: muscle, kind, restSec });
      ui.extraEx.push(name);
    }
    ui.modal = null;
    await save();
    return;
  }
  if (action === 'new-split') {
    ui.editSplitIdx = null;
    ui.splitSearch = '';
    ui.draftSplit = { n: '', days: [{ n: '', e: [] }] };
    ui.modal = 'split';
    render();
    return;
  }
  if (action === 'edit-split') {
    ui.editSplitIdx = idx;
    ui.splitSearch = '';
    ui.draftSplit = JSON.parse(JSON.stringify(state.sp[idx]));
    ui.modal = 'split';
    render();
    return;
  }
  if (action === 'del-split') {
    if (!confirm('Delete this split? Your logged workouts stay.')) return;
    state.sp.splice(idx, 1);
    if (ui.splitDay) {
      const [si, di] = ui.splitDay.split(':').map(Number);
      if (si === idx) ui.splitDay = '';
      else if (si > idx) ui.splitDay = `${si - 1}:${di}`;
    }
    await save();
    return;
  }
  if (action === 'add-draft-day') {
    ui.draftSplit.days.push({ n: '', e: [] });
    render();
    return;
  }
  if (action === 'del-draft-day') {
    ui.draftSplit.days.splice(idx, 1);
    render();
    return;
  }
  if (action === 'toggle-day-ex') {
    const day = ui.draftSplit.days[idx];
    const pos = day.e.indexOf(exName);
    if (pos >= 0) day.e.splice(pos, 1);
    else day.e.push(exName);
    render();
    return;
  }
  if (action === 'save-split') {
    const sp = ui.draftSplit;
    const validDays = sp.days.filter((d) => d.n.trim() && d.e.length);
    if (!sp.n.trim() || !validDays.length) return toast('Add a split name and at least one day');
    const clean = { n: sp.n.trim(), days: validDays.map((d) => ({ n: d.n.trim(), e: d.e })) };
    if (ui.editSplitIdx != null) state.sp[ui.editSplitIdx] = clean;
    else state.sp.push(clean);
    ui.modal = null;
    await save();
    return;
  }
  if (action === 'close-modal') {
    ui.modal = null;
    render();
    return;
  }
  if (action === 'prog-sub') {
    ui.progressSub = btn.dataset.sub;
    render(true);
    return;
  }
  if (action === 'mweek-prev' || action === 'mweek-next') {
    ui.muscleWeek = shiftDays(ui.muscleWeek, action === 'mweek-next' ? 7 : -7);
    render();
    return;
  }
  if (action === 'chart-mode') {
    ui.chartMode = btn.dataset.mode;
    ui.chartTooltip = null;
    render();
    return;
  }
  if (action === 'toggle-chart-ex') {
    const key = `${btn.dataset.group}:${btn.dataset.ex}`;
    ui.hiddenChartEx[key] = !ui.hiddenChartEx[key];
    if (ui.chartTooltip && ui.chartTooltip.group === btn.dataset.group && ui.chartTooltip.ex === btn.dataset.ex) {
      ui.chartTooltip = null;
    }
    render();
    return;
  }
  if (action === 'chart-dot') {
    const nextTip = { group: btn.dataset.group, ex: btn.dataset.ex, date: btn.dataset.date };
    const same = ui.chartTooltip && ui.chartTooltip.group === nextTip.group && ui.chartTooltip.ex === nextTip.ex && ui.chartTooltip.date === nextTip.date;
    ui.chartTooltip = same ? null : nextTip;
    render();
    return;
  }
  if (action === 'close-chart-tip') {
    ui.chartTooltip = null;
    render();
    return;
  }
  if (action === 'save-body-log') {
    const d = $('#bl-date').value || today();
    const wRaw = Number($('#bl-weight').value);
    const waistRaw = Number($('#bl-waist').value);
    const chestRaw = Number($('#bl-chest').value);
    const armsRaw = Number($('#bl-arms').value);
    const waistCm = waistRaw > 0 ? waistRaw : null;
    const chestCm = chestRaw > 0 ? chestRaw : null;
    const armsCm = armsRaw > 0 ? armsRaw : null;
    const note = $('#bl-note').value.trim();
    const weightKg = wRaw > 0 ? fromDisplayWeight(wRaw) : null;
    if (!weightKg && !waistCm && !chestCm && !armsCm) return toast('Enter a positive weight or measurement');
    state.bodyLogs = state.bodyLogs || [];
    const existingIdx = state.bodyLogs.findIndex((b) => b.d === d);
    const entry = { d, weightKg, waistCm, chestCm, armsCm, note };
    if (existingIdx >= 0) state.bodyLogs[existingIdx] = entry;
    else state.bodyLogs.push(entry);
    toast('Body log saved');
    await save();
    return;
  }
  if (action === 'del-body-log') {
    const targetDate = btn.dataset.date;
    state.bodyLogs = (state.bodyLogs || []).filter((b) => b.d !== targetDate);
    await save();
    return;
  }
  if (action === 'set-unit') {
    state.unit = btn.dataset.unit;
    await save();
    return;
  }
  if (action === 'toggle-autobackup') {
    state.autoBackup = !state.autoBackup;
    await save();
    return;
  }
  if (action === 'run-autobackup') {
    const ok = await runAutoBackupNow(false);
    if (!ok) toast('Could not write auto-backup');
    else render();
    return;
  }
  if (action === 'restore-autobackup') {
    await restoreFromAutoBackup();
    return;
  }
  if (action === 'export-json') {
    const ok = await exportFile(JSON.stringify(state), `ironlog-backup-${today()}.json`, 'application/json');
    if (ok) {
      state.lastBackup = Date.now();
      await save();
      toast('Backup exported');
    }
    return;
  }
  if (action === 'export-csv') {
    await exportCSV();
    return;
  }
  if (action === 'open-ex-history') {
    ui.historyEx = exName;
    ui.modal = 'ex-history';
    render();
    return;
  }
  if (action === 'toggle-day-tag') {
    const d = btn.dataset.date;
    const tag = btn.dataset.tag;
    state.dayTags = state.dayTags || {};
    state.dayTags[d] = state.dayTags[d] === tag ? '' : tag;
    if (!state.dayTags[d]) delete state.dayTags[d];
    await save();
    return;
  }
  if (action === 'open-protein') {
    ui.modal = 'protein';
    render();
    return;
  }
  if (action === 'add-protein') {
    const g = Number(btn.dataset.g) || 0;
    state.protein = state.protein || { target: 150, logs: {} };
    state.protein.logs[ui.activeDate] = Math.max(0, (state.protein.logs[ui.activeDate] || 0) + g);
    await save();
    return;
  }
  if (action === 'add-protein-custom') {
    const inp = $('#protein-custom');
    const g = Number(inp?.value) || 0;
    if (g <= 0) return toast('Enter grams to add');
    state.protein = state.protein || { target: 150, logs: {} };
    state.protein.logs[ui.activeDate] = Math.max(0, (state.protein.logs[ui.activeDate] || 0) + g);
    await save();
    return;
  }
  if (action === 'reset-protein') {
    if (!confirm('Reset today\'s protein intake to 0g?')) return;
    if (state.protein?.logs) delete state.protein.logs[ui.activeDate];
    await save();
    return;
  }
  if (action === 'edit-protein-target') {
    const cur = state.protein?.target || 150;
    const next = prompt('Daily protein target (grams):', String(cur));
    const val = Number(next);
    if (val > 0) {
      state.protein = state.protein || { target: 150, logs: {} };
      state.protein.target = Math.round(val);
      await save();
    }
    return;
  }
  if (action === 'import-json') {
    $('#file-import').click();
    return;
  }
  if (action === 'import-csv') {
    $('#file-csv-import').click();
    return;
  }
  if (action === 'cloud-push') {
    const url = ($('#cloud-url')?.value || state.cloudSync?.url || '').trim();
    if (!url) return toast('Enter a Cloud Sync URL first');
    state.cloudSync = { url };
    try {
      const res = await fetch(url, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.lastBackup = Date.now();
      await save();
      toast('Synced to cloud');
    } catch (err) {
      toast(`Cloud push failed: ${err.message}`);
    }
    return;
  }
  if (action === 'cloud-pull') {
    const url = ($('#cloud-url')?.value || state.cloudSync?.url || '').trim();
    if (!url) return toast('Enter a Cloud Sync URL first');
    state.cloudSync = { url };
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || !data.ex || !data.logs || !data.sp) throw new Error('Invalid backup data');
      if (!confirm('Pulling from cloud will replace your current local data. Continue?')) return;
      state = migrateState(data);
      state.cloudSync = { url };
      toast('Pulled from cloud');
      await save();
    } catch (err) {
      toast(`Cloud pull failed: ${err.message}`);
    }
  }
});

function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i += 1; }
      else inQ = !inQ;
    } else if ((ch === ',' || ch === ';') && !inQ) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function importStrongHevyCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return 0;
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idxDate = headers.findIndex((h) => h === 'date' || h === 'start_time');
  const idxEx = headers.findIndex((h) => h === 'exercise name' || h === 'exercise' || h === 'title');
  const idxW = headers.findIndex((h) => h.startsWith('weight'));
  const idxR = headers.findIndex((h) => h === 'reps' || h === 'reps/sec');
  const idxSec = headers.findIndex((h) => h === 'seconds' || h === 'duration_seconds');
  const idxNote = headers.findIndex((h) => h === 'notes' || h === 'note' || h === 'exercise_notes');
  if (idxDate < 0 || idxEx < 0) return -1;

  const isLbs = idxW >= 0 && headers[idxW].includes('lb');
  let addedSets = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rawDate = (cols[idxDate] || '').slice(0, 10);
    const exName = (cols[idxEx] || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate) || !exName) continue;

    if (!state.ex.some((e) => e.n.toLowerCase() === exName.toLowerCase())) {
      state.ex.push({ n: exName, m: 'Chest', kind: idxSec >= 0 && Number(cols[idxSec]) > 0 && !(Number(cols[idxR]) > 0) ? 'timed' : 'weighted', restSec: null });
    }
    const rawW = idxW >= 0 ? (Number(cols[idxW]) || 0) : 0;
    const wKg = isLbs ? Math.round((rawW / KG_TO_LB) * 100) / 100 : rawW;
    const reps = idxR >= 0 ? (Number(cols[idxR]) || 0) : 0;
    const sec = idxSec >= 0 ? (Number(cols[idxSec]) || 0) : 0;
    const log = getOrCreateLog(rawDate, exName);
    if (sec > 0 && reps === 0) {
      log.sets.push({ sec, r: 1, w: wKg, type: 'working', done: true });
    } else {
      log.sets.push({ r: reps, w: wKg, type: 'working', done: true });
    }
    if (idxNote >= 0 && cols[idxNote] && !log.note) log.note = cols[idxNote];
    addedSets += 1;
  }
  return addedSets;
}

document.addEventListener('change', async (e) => {
  if (e.target.id === 'file-csv-import') {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const count = importStrongHevyCsv(await file.text());
    if (count < 0) toast('Unrecognized CSV format (needs Date & Exercise columns)');
    else if (count === 0) toast('No sets found in CSV');
    else {
      toast(`Imported ${count} sets from CSV`);
      await save();
    }
    return;
  }
  if (e.target.id === 'file-import') {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data.ex || !data.logs || !data.sp) throw new Error('Invalid');
      if (!confirm('Importing this backup will replace all current data. Continue?')) return;
      state = migrateState(data);
      toast('Backup imported');
      await save();
    } catch {
      toast('Not a valid IronLog backup');
    }
    return;
  }

  if (e.target.id === 'plate-bar') {
    ui.plateBarDisp = Number(e.target.value);
    $('#plate-result').innerHTML = renderPlateResultHtml(ui.plateTargetDisp || 0, ui.plateBarDisp);
    return;
  }

  const ch = e.target.dataset.change;
  if (ch === 'active-date' && e.target.value) {
    ui.activeDate = e.target.value;
    ui.extraEx = [];
    ui.openEx = null;
    ui.activeSetIdx = null;
    render();
  } else if (ch === 'scope') {
    ui.scope = e.target.value;
    render();
  } else if (ch === 'rest-seconds') {
    state.restSeconds = Number(e.target.value) || 90;
    await save();
  } else if (ch === 'ex-lib-muscle') {
    ui.exLibMuscle = e.target.value;
    const box = $('#ex-lib-list');
    if (box) box.innerHTML = renderExLibraryRows();
  }
});

document.addEventListener('input', async (e) => {
  if (e.target.id === 'plate-target') {
    ui.plateTargetDisp = Number(e.target.value) || 0;
    const resEl = $('#plate-result');
    if (resEl) resEl.innerHTML = renderPlateResultHtml(ui.plateTargetDisp, ui.plateBarDisp || 20);
    return;
  }

  const search = e.target.dataset.search;
  if (search === 'ex-picker') {
    ui.exPickerSearch = e.target.value;
    const box = $('#ex-picker-list');
    if (box) box.innerHTML = renderExPickerItems();
    return;
  }
  if (search === 'ex-lib') {
    ui.exLibSearch = e.target.value;
    const box = $('#ex-lib-list');
    if (box) box.innerHTML = renderExLibraryRows();
    return;
  }
  if (search === 'pr') {
    ui.prSearch = e.target.value;
    const box = $('#pr-wall-list');
    if (box) box.innerHTML = renderPRWallList();
    return;
  }
  if (search === 'split-ex') {
    ui.splitSearch = e.target.value;
    ui.draftSplit.days.forEach((_, di) => {
      const box = $(`#split-chips-${di}`);
      if (box) box.innerHTML = renderSplitChips(di);
    });
    return;
  }

  const inp = e.target.dataset.input;
  if (inp === 'split-name') ui.draftSplit.n = e.target.value;
  if (inp === 'day-name') ui.draftSplit.days[Number(e.target.dataset.idx)].n = e.target.value;

  const setField = e.target.dataset.setField;
  if (setField) {
    const exName = e.target.dataset.ex;
    const idx = Number(e.target.dataset.idx);
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (log && log.sets[idx]) {
      if (setField === 'w') log.sets[idx].w = Math.max(0, fromDisplayWeight(e.target.value));
      if (setField === 'r') log.sets[idx].r = Math.max(0, Number(e.target.value) || 0);
      if (setField === 'sec') log.sets[idx].sec = Math.max(0, Number(e.target.value) || 0);
      await DB.set(state);
      scheduleAutoBackup();
    }
  }

  const noteEx = e.target.dataset.noteEx;
  if (noteEx) {
    const val = e.target.value;
    let log = state.logs.find((l) => l.d === ui.activeDate && l.ex === noteEx);
    if (!val && log && !log.sets.length) {
      state.logs.splice(state.logs.indexOf(log), 1);
    } else if (val || log) {
      if (!log) log = getOrCreateLog(ui.activeDate, noteEx);
      log.note = val;
    }
    await DB.set(state);
    scheduleAutoBackup();
  }
});

function migrateState(s) {
  if (!s.unit) s.unit = 'kg';
  if (!s.restSeconds) s.restSeconds = 90;
  if (s.keepAwake == null) s.keepAwake = false;
  if (s.autoBackup == null) s.autoBackup = true;
  if (!s.bodyLogs) s.bodyLogs = [];
  if (!s.sessions) s.sessions = {};
  if (!s.exOrder) s.exOrder = {};
  if (!s.supersets) s.supersets = {};
  if (!s.hiddenEx) s.hiddenEx = {};
  if (!s.dayTags) s.dayTags = {};
  if (!s.protein) s.protein = { target: 150, logs: {} };
  if (!s.cloudSync) s.cloudSync = { url: '' };
  s.ex = (s.ex || []).map((e) => ({
    ...e,
    kind: e.kind || (DEFAULT_BODYWEIGHT.has(e.n) ? 'bodyweight' : 'weighted'),
    restSec: e.restSec ?? null
  }));
  return s;
}

(async () => {
  state = await DB.get();
  if (!state) {
    state = {
      theme: 'dark',
      unit: 'kg',
      restSeconds: 90,
      keepAwake: false,
      autoBackup: true,
      created: Date.now(),
      lastBackup: 0,
      logs: [],
      bodyLogs: [],
      sessions: {},
      exOrder: {},
      supersets: {},
      hiddenEx: {},
      dayTags: {},
      protein: { target: 150, logs: {} },
      cloudSync: { url: '' },
      sp: defaultSplits(),
      ex: Object.entries(DEFAULT_EXERCISES).flatMap(([m, s]) =>
        s.split(',').map((n) => ({ n, m, kind: DEFAULT_BODYWEIGHT.has(n) ? 'bodyweight' : 'weighted', restSec: null }))
      )
    };
    await DB.set(state);
  } else {
    state = migrateState(state);
    await DB.set(state);
  }
  setupAndroidBackButton();
  await syncWakeLock();
  render();
})();
