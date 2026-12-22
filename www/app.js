const MUSCLES = [
  'Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Legs', 'Core'
];

const DEFAULT_EXERCISES = {
  Chest: 'Bench Press,Incline Dumbbell Press,Chest Fly,Dips',
  Back: 'Deadlift,Pull-up,Barbell Row,Lat Pulldown,Seated Cable Row',
  Shoulders: 'Overhead Press,Lateral Raise,Rear Delt Fly',
  Biceps: 'Barbell Curl,Hammer Curl',
  Triceps: 'Tricep Pushdown,Skull Crusher',
  Legs: 'Squat,Leg Press,Leg Extension,Romanian Deadlift,Leg Curl,Hip Thrust,Calf Raise',
  Core: 'Cable Crunch,Hanging Leg Raise'
};

const CANONICAL_MUSCLE_SET = new Set(MUSCLES);
const DEFAULT_MUSCLE_TARGETS = {
  Chest: { min: 10, max: 20 },
  Back: { min: 10, max: 20 },
  Shoulders: { min: 10, max: 20 },
  Biceps: { min: 10, max: 20 },
  Triceps: { min: 10, max: 20 },
  Legs: { min: 12, max: 20 },
  Core: { min: 8, max: 16 }
};

function normalizeMuscleGroup(muscle) {
  const raw = String(muscle || '').trim();
  const key = raw.toLowerCase();
  if (!key) return 'Chest';
  if (key === 'chest') return 'Chest';
  if (key === 'back' || key === 'deadlift') return 'Back';
  if (key === 'shoulders' || key === 'shoulder') return 'Shoulders';
  if (key === 'biceps' || key === 'bicep') return 'Biceps';
  if (key === 'triceps' || key === 'tricep') return 'Triceps';
  if (key === 'quads' || key === 'quad' || key === 'hamstrings' || key === 'hamstring' || key === 'glutes' || key === 'glute' || key === 'calves' || key === 'calf' || key === 'leg' || key === 'legs') return 'Legs';
  if (key === 'abs' || key === 'ab' || key === 'abdominals' || key === 'abdominal' || key === 'obliques' || key === 'oblique' || key === 'core') return 'Core';
  return raw;
}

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
  _dbPromise: null,
  open() {
    if (!this._dbPromise) {
      this._dbPromise = new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
          reject(new Error('IndexedDB unavailable'));
          return;
        }
        const req = indexedDB.open('ironlog', 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains('k')) {
            req.result.createObjectStore('k');
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            db.close();
            this._dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => {
          this._dbPromise = null;
          reject(req.error || new Error('Failed to open database'));
        };
        req.onblocked = () => {
          this._dbPromise = null;
          reject(new Error('Database upgrade blocked'));
        };
      });
    }
    return this._dbPromise;
  },
  async get() {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('k');
      const req = tx.objectStore('k').get('s');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to read data'));
    });
  },
  async set(val) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('k', 'readwrite');
      tx.objectStore('k').put(val, 's');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('Failed to save data'));
      tx.onabort = () => reject(tx.error || new Error('Save transaction aborted'));
    });
  }
};

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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
const SET_TYPES = ['normal', 'warmup', 'drop', 'failure'];
const SET_TYPE_LABEL = { normal: '', working: '', warmup: 'W', drop: 'D', dropset: 'D', failure: 'F' };
const normalizeSetType = (t) => {
  if (t === 'warmup') return 'warmup';
  if (t === 'drop' || t === 'dropset') return 'drop';
  if (t === 'failure') return 'failure';
  return 'normal';
};
const isWarmupSet = (s) => normalizeSetType(s?.type) === 'warmup';
const isDropSet = (s) => normalizeSetType(s?.type) === 'drop';
const sanitizeRepsInput = (val) => String(val ?? '').replace(/[^0-9]/g, '');
const parseWholeReps = (val) => parseInt(sanitizeRepsInput(val), 10) || 0;
const HIGH_REP_WARN_THRESHOLD = 30;
const hasHighRepStage = (s, kind) => {
  if (!s || kind === 'timed') return false;
  return getSetStages(s).some((st) => (parseInt(st.r, 10) || 0) > HIGH_REP_WARN_THRESHOLD);
};
const highRepHintText = (s) => (isDropSet(s)
  ? '30+ reps in one stage can skew Est. 1RM — split extra drops with + Drop'
  : '30+ reps can skew Est. 1RM — logging a drop set? Tap D');
const syncHighRepWarningDOM = (exName, idx, setObj) => {
  const escSel = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v.replace(/(["\\])/g, '\\$1'));
  const el = document.querySelector(`[data-high-rep="${escSel(`${exName}|${idx}`)}"]`);
  if (!el) return;
  const kind = getExKind(exName);
  const show = hasHighRepStage(setObj, kind);
  el.hidden = !show;
  if (show) el.textContent = highRepHintText(setObj);
};

const parseStoredIntReps = (val) => {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.trunc(val));
  const n = parseInt(String(val ?? '').trim(), 10);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
};

const normalizeDropStage = (d) => {
  if (!d || typeof d !== 'object') return null;
  const w = Math.max(0, Number(d.w ?? d.weight) || 0);
  const r = parseStoredIntReps(d.r ?? d.reps);
  return { w, r };
};
const getSetDrops = (s) => (isDropSet(s) && Array.isArray(s?.drops) ? s.drops : []);
const getSetStages = (s) => {
  const base = { w: Number(s?.w) || 0, r: Number(s?.r) || 0, sec: s?.sec, isPrimary: true };
  const extras = getSetDrops(s).map((d) => ({ w: Number(d.w) || 0, r: Number(d.r) || 0, isPrimary: false }));
  return [base, ...extras];
};
const cloneSetForCopy = (s) => {
  const copy = { ...s, done: false };
  if (copy.r != null) copy.r = parseStoredIntReps(copy.r);
  if (Array.isArray(s?.drops) && s.drops.length) {
    copy.drops = s.drops.map((d) => ({ w: Number(d.w) || 0, r: parseStoredIntReps(d.r) }));
  } else {
    delete copy.drops;
  }
  return copy;
};
const getNextDropStage = (s) => {
  const drops = getSetDrops(s);
  const last = drops.length ? drops[drops.length - 1] : s;
  const lastWDisp = toDisplayWeight(last?.w || 0);
  const step = lastWDisp <= 10 ? 2.5 : 5;
  const nextWDisp = Math.max(0, Math.round((lastWDisp - step) * 10) / 10);
  const nextR = Number(last?.r) > 0 ? Math.round(Number(last.r)) : 0;
  return { w: fromDisplayWeight(nextWDisp), r: nextR };
};
const calcSetVolumeDisp = (s) => {
  if (!s) return 0;
  return getSetStages(s).reduce((sum, st) => sum + toDisplayWeight(st.w || 0) * (Number(st.r) || 0), 0);
};
const DEFAULT_PROTEIN_PRESETS = [
  { name: 'Post-workout shake', g: 25 },
  { name: 'Soya chunks', g: 26 },
  { name: '2 Parathas', g: 12 },
  { name: 'Roasted peanuts', g: 10 }
];
const RPE_STEPS = [null, 6, 7, 7.5, 8, 8.5, 9, 9.5, 10];
const REST_NOTIF_ID = 1001;
const AUTO_BACKUP_PATH = 'IronLog/ironlog-auto-backup.json';

let state;
let wakeLockSentinel = null;
let autoBackupTimer = null;
let sessionTicker = null;
let chimeCtx = null;

const ui = {
  tab: 'workout',
  settingsSub: null, // null | 'splits'
  activeDate: today(),
  splitDay: '',
  openEx: null,
  activeSetIdx: null,
  extraEx: [],
  scope: 'ALL',
  period: 'w',
  metric: 'v',
  chartMode: '1rm', // 1rm | top | vol | pct
  hiddenChartEx: {},
  selectedChartEx: {}, // { [groupName]: exName } highlight filter
  collapsedGroups: {}, // { [groupName]: true }
  chartTooltip: null, // { group, ex, date }
  progressSub: 'charts', // charts | prs | muscle | body
  openNoteEx: null, // exercise name with expanded persistent cue editor
  swapEx: null, // exercise name being temporarily swapped
  swapSearch: '',
  proteinManage: false,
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
  selectedHistoryDate: today(),
  navBadges: {}, // e.g. { settings: true } for dot or { progress: 2 } for count pill
  accentEditMode: null, // null follows current theme; 'dark' | 'light' when user explicitly picks
  detail: null // { type: 'streak'|'workouts'|'month'|'cal-jump'|'muscle-chart'|'muscle-volume', ... }
};

// --- Non-Schema Detail Preferences (localStorage) ---
const DETAIL_PREFS_KEY = 'ironlog_detail_prefs_v1';
const DEFAULT_DETAIL_PREFS = { weeklyGoal: 1, muscleTargets: {} };

function loadDetailPrefs() {
  try {
    const raw = localStorage.getItem(DETAIL_PREFS_KEY);
    if (!raw) return { weeklyGoal: 1, muscleTargets: {}, proteinEntries: {}, compactPill: false, hidePillOnScroll: false, autoRestOnComplete: true, restAlertEnabled: true };
    const parsed = JSON.parse(raw);
    const goal = Math.min(7, Math.max(1, Math.round(Number(parsed?.weeklyGoal) || 1)));
    const targets = {};
    let targetsChanged = false;
    if (parsed?.muscleTargets && typeof parsed.muscleTargets === 'object') {
      Object.entries(parsed.muscleTargets).forEach(([k, v]) => {
        if (!CANONICAL_MUSCLE_SET.has(k)) {
          targetsChanged = true;
          return;
        }
        const min = Math.max(0, Math.round(Number(v?.min) || 0));
        const max = Math.max(min + 1, Math.round(Number(v?.max) || 20));
        targets[k] = { min, max };
      });
    }
    const entries = parsed?.proteinEntries && typeof parsed.proteinEntries === 'object' ? parsed.proteinEntries : {};
    const result = {
      weeklyGoal: goal,
      muscleTargets: targets,
      proteinEntries: entries,
      compactPill: Boolean(parsed?.compactPill),
      hidePillOnScroll: Boolean(parsed?.hidePillOnScroll),
      autoRestOnComplete: parsed?.autoRestOnComplete !== false,
      restAlertEnabled: parsed?.restAlertEnabled !== false
    };
    if (targetsChanged) {
      try { localStorage.setItem(DETAIL_PREFS_KEY, JSON.stringify(result)); } catch { /* ignore */ }
    }
    return result;
  } catch {
    return { weeklyGoal: 1, muscleTargets: {}, proteinEntries: {}, compactPill: false, hidePillOnScroll: false, autoRestOnComplete: true, restAlertEnabled: true };
  }
}

let detailPrefs = loadDetailPrefs();

function saveDetailPrefs() {
  try {
    localStorage.setItem(DETAIL_PREFS_KEY, JSON.stringify(detailPrefs));
  } catch {
    // Ignore storage errors
  }
}

function migrateMuscleTargets() {
  if (!detailPrefs || typeof detailPrefs !== 'object') return false;
  const raw = detailPrefs.muscleTargets && typeof detailPrefs.muscleTargets === 'object' ? detailPrefs.muscleTargets : {};
  const next = {};
  let changed = false;
  Object.entries(raw).forEach(([k, v]) => {
    if (!CANONICAL_MUSCLE_SET.has(k)) {
      changed = true;
      return;
    }
    const min = Math.max(0, Math.round(Number(v?.min) || 0));
    const max = Math.max(min + 1, Math.round(Number(v?.max) || 20));
    next[k] = { min, max };
  });
  if (changed) {
    detailPrefs.muscleTargets = next;
    saveDetailPrefs();
  }
  return changed;
}

function getMuscleTarget(muscle) {
  const canon = normalizeMuscleGroup(muscle);
  const custom = detailPrefs.muscleTargets?.[canon];
  if (custom) return { min: custom.min, max: custom.max };
  return DEFAULT_MUSCLE_TARGETS[canon] ? { ...DEFAULT_MUSCLE_TARGETS[canon] } : { min: 10, max: 20 };
}

function toTitleCase(str) {
  return String(str || '').replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

function inferSessionSplit(dayLogs) {
  if (!dayLogs || !dayLogs.length) return 'Free';
  const exSet = new Set(dayLogs.map((l) => l.ex.toLowerCase()));
  let bestName = 'Free';
  let bestScore = 0;
  (state.sp || []).forEach((sp) => {
    (sp.days || []).forEach((d) => {
      if (!d.e || !d.e.length) return;
      let match = 0;
      d.e.forEach((n) => {
        if (exSet.has(n.toLowerCase())) match += 1;
      });
      if (match > bestScore && (match >= 2 || match / Math.max(1, exSet.size) >= 0.5)) {
        bestScore = match;
        bestName = d.n;
      }
    });
  });
  return bestName;
}

function getAllSessionsMeta() {
  const byDate = {};
  (state.logs || []).forEach((l) => {
    if (!l.sets || !l.sets.length) return;
    if (!byDate[l.d]) byDate[l.d] = [];
    byDate[l.d].push(l);
  });
  return Object.keys(byDate)
    .sort((a, b) => (a < b ? 1 : -1))
    .map((date) => {
      const logs = byDate[date];
      let workingSets = 0;
      let volume = 0;
      const muscles = {};
      logs.forEach((l) => {
        const m = getMuscle(l.ex) || 'Custom';
        l.sets.forEach((s) => {
          if (isWarmupSet(s)) return;
          workingSets += 1;
          muscles[m] = (muscles[m] || 0) + 1;
          volume += calcSetVolumeDisp(s);
        });
      });
      const dur = Number(state.sessions?.[date]?.durationSec) || 0;
      return {
        date,
        logs,
        split: inferSessionSplit(logs),
        exerciseCount: logs.length,
        workingSets,
        volume: Math.round(volume),
        durationSec: dur > 0 ? dur : 0,
        muscles,
        exercises: logs.map((l) => l.ex)
      };
    });
}

function computeStreakStats(goal) {
  const uniqueDates = [...new Set((state.logs || []).filter((l) => l.sets && l.sets.length).map((l) => l.d))];
  const dayTags = state.dayTags || {};
  const byWeek = {};
  uniqueDates.forEach((d) => {
    const wk = weekStart(d);
    byWeek[wk] = (byWeek[wk] || 0) + 1;
  });

  const curWk = weekStart(today());
  // Current streak (don't break current streak mid-week if current week hasn't finished yet)
  let current = 0;
  let cursor = curWk;
  if ((byWeek[cursor] || 0) < goal) {
    cursor = shiftDays(cursor, -7);
  }
  while ((byWeek[cursor] || 0) >= goal) {
    current += 1;
    cursor = shiftDays(cursor, -7);
  }

  // All-time longest streak & weekly completion rate across tracked window
  const allDates = [...uniqueDates, ...Object.keys(dayTags).filter((d) => dayTags[d])].sort();
  let longest = 0;
  let completionPct = 0;
  if (allDates.length) {
    const firstWk = weekStart(allDates[0]);
    let w = firstWk;
    let run = 0;
    let totalWks = 0;
    let metWks = 0;
    while (w <= curWk) {
      totalWks += 1;
      const met = (byWeek[w] || 0) >= goal;
      if (met) {
        metWks += 1;
        run += 1;
        if (run > longest) longest = run;
      } else {
        run = 0;
      }
      w = shiftDays(w, 7);
    }
    completionPct = totalWks > 0 ? Math.round((metWks / totalWks) * 100) : 0;
  }

  // Last 12 weeks strip (oldest -> newest)
  const history12 = [];
  for (let i = 11; i >= 0; i--) {
    const ws = shiftDays(curWk, -7 * i);
    const count = byWeek[ws] || 0;
    history12.push({
      weekStart: ws,
      label: ws.slice(5),
      count,
      goal,
      met: count >= goal,
      isCurrent: i === 0
    });
  }

  return { current, longest, completionPct, byWeek, history12, uniqueDates };
}

function getMonthPRCount(ym) {
  const seen = {};
  let prs = 0;
  const sorted = [...(state.logs || [])].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  sorted.forEach((l) => {
    if (!l.sets || !l.sets.length) return;
    const isTimed = getExKind(l.ex) === 'timed';
    l.sets.forEach((s) => {
      if (isWarmupSet(s)) return;
      if (isTimed) {
        const val = Number(s.sec ?? s.r) || 0;
        if (val <= 0) return;
        const prev = seen[l.ex];
        if (prev != null && val > prev && l.d.startsWith(ym)) prs += 1;
        if (prev == null || val > prev) seen[l.ex] = val;
        return;
      }
      let bestSetVal = 0;
      getSetStages(s).forEach((st) => {
        const val = calc1RM(Number(st.w) || 0, Number(st.r) || 0);
        if (val > bestSetVal) bestSetVal = val;
      });
      if (bestSetVal <= 0) return;
      const prev = seen[l.ex];
      if (prev != null && bestSetVal > prev && l.d.startsWith(ym)) prs += 1;
      if (prev == null || bestSetVal > prev) seen[l.ex] = bestSetVal;
    });
  });
  return prs;
}

function shiftMonthStr(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function openDetailModal(spec) {
  haptic(6);
  ui.modal = 'detail';
  ui.detail = { ...spec };
  document.documentElement.classList.add('modal-open');
  document.body.classList.add('modal-open');
  try {
    if (!history.state?.ironlogDetail) {
      history.pushState({ ironlogDetail: true }, '');
    }
  } catch {
    // Ignore history API errors in restricted WebViews
  }
  render();
}

function openSummaryModal(date, triggerEl = null) {
  if (triggerEl) recordModalOrigin(triggerEl);
  ui.summaryData = buildWorkoutSummary(date);
  ui.modal = 'summary';
  document.documentElement.classList.add('modal-open');
  document.body.classList.add('modal-open');
  try {
    if (!history.state?.ironlogDetail) {
      history.pushState({ ironlogDetail: true }, '');
    }
  } catch {
    // Ignore history API errors in restricted WebViews
  }
}

function unlockModalScroll() {
  document.documentElement.classList.remove('modal-open');
  document.body.classList.remove('modal-open');
}

// --- Accent Color Theme Engine ---
const ACCENT_STORAGE_KEY = 'ironlog_accents_v1';
const DEFAULT_ACCENTS = { dark: '#d8ff3e', light: '#1a4fe0', sync: false };
const ACCENT_PRESETS = [
  { name: 'Electric Lime', hex: '#d8ff3e' },
  { name: 'Cobalt Blue', hex: '#1a4fe0' },
  { name: 'Neon Cyan', hex: '#00e5ff' },
  { name: 'Sunset Orange', hex: '#ff6b2b' },
  { name: 'Hot Coral', hex: '#ff4d6d' },
  { name: 'Royal Violet', hex: '#8b5cf6' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Pure Silver', hex: '#e5e7eb' }
];

function normalizeHex(val) {
  if (typeof val !== 'string') return null;
  let h = val.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(h)) {
    h = h.split('').map((c) => c + c).join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return `#${h.toLowerCase()}`;
}

function hexToRgb(hex) {
  const n = normalizeHex(hex) || DEFAULT_ACCENTS.dark;
  const int = parseInt(n.slice(1), 16);
  return { r: (int >> 16) & 255, g: (int >> 8) & 255, b: int & 255 };
}

function getRelativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const ch = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

function getContrastColor(hex) {
  const lum = getRelativeLuminance(hex);
  const darkLum = getRelativeLuminance('#0a0b0d');
  const contrastWhite = (1.0 + 0.05) / (lum + 0.05);
  const contrastDark = (lum + 0.05) / (darkLum + 0.05);
  return contrastDark >= contrastWhite ? '#0a0b0d' : '#ffffff';
}

function loadAccentPrefs() {
  try {
    const raw = localStorage.getItem(ACCENT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ACCENTS };
    const parsed = JSON.parse(raw);
    return {
      dark: normalizeHex(parsed?.dark) || DEFAULT_ACCENTS.dark,
      light: normalizeHex(parsed?.light) || DEFAULT_ACCENTS.light,
      sync: Boolean(parsed?.sync)
    };
  } catch {
    return { ...DEFAULT_ACCENTS };
  }
}

let accentPrefs = loadAccentPrefs();

function saveAccentPrefs() {
  try {
    localStorage.setItem(ACCENT_STORAGE_KEY, JSON.stringify(accentPrefs));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

function getActiveAccentHex(theme = state?.theme || 'dark') {
  return theme === 'light' ? accentPrefs.light : accentPrefs.dark;
}

function applyAccentTheme(theme = state?.theme || (document.documentElement.classList.contains('light') ? 'light' : 'dark')) {
  const isLight = theme === 'light';
  const hex = getActiveAccentHex(theme);
  const { r, g, b } = hexToRgb(hex);
  const contrast = getContrastColor(hex);
  const root = document.documentElement;
  root.style.setProperty('--accent', hex);
  root.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`);
  root.style.setProperty('--accent-contrast', contrast);
  root.style.setProperty('--on-accent', contrast);
  root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, ${isLight ? 0.12 : 0.14})`);
}

function setAccentForMode(mode, hex) {
  const norm = normalizeHex(hex);
  if (!norm) return false;
  if (accentPrefs.sync) {
    accentPrefs.dark = norm;
    accentPrefs.light = norm;
  } else {
    accentPrefs[mode] = norm;
  }
  saveAccentPrefs();
  applyAccentTheme();
  return true;
}

function syncAccentPickerDOM(source) {
  const mode = ui.accentEditMode || (state?.theme === 'light' ? 'light' : 'dark');
  const currentHex = accentPrefs[mode];
  const colorInp = $('#accent-color-picker');
  const hexInp = $('#accent-hex-input');
  const hexLbl = $('#accent-active-label');
  if (colorInp && source !== 'color') colorInp.value = currentHex;
  if (hexInp && source !== 'hex') hexInp.value = currentHex.toUpperCase();
  if (hexLbl) hexLbl.textContent = currentHex.toUpperCase();
  document.querySelectorAll('.accent-swatch').forEach((btn) => {
    btn.classList.toggle('is-selected', btn.dataset.hex === currentHex);
  });
  document.querySelectorAll('.accent-mode-dot').forEach((dot) => {
    const m = dot.dataset.mode;
    if (m) dot.style.background = accentPrefs[m];
  });
}

function refreshProgressChartsIfMounted() {
  const panel = getTabPanel('progress');
  if (panel && ui.progressSub === 'charts') {
    const top = panel.scrollTop;
    panel.innerHTML = viewProgress();
    panel.scrollTop = top;
    syncGlideIndicators();
  }
}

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

const SESSION_MODES = [
  { id: 'normal', label: 'Normal' },
  { id: 'deload', label: 'Deload' },
  { id: 'recovery', label: 'Light / Recovery' }
];
const SESSION_TAGS = ['PR Day', 'Heavy', 'Fast', 'Pump', 'Low Energy', 'Home Gym'];
const SESSION_RPE_LABELS = {
  1: 'Very Easy',
  2: 'Easy',
  3: 'Moderate',
  4: 'Somewhat Easy',
  5: 'Steady',
  6: 'Challenging',
  7: 'Hard',
  8: 'Very Hard',
  9: 'Near Max',
  10: 'All Out'
};

const formatDur = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

const formatDurHMS = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
};

const formatPace = (sec) => {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}m ${String(rem).padStart(2, '0')}s`;
};

function getDefaultSplitTitle(date, list) {
  if (ui.splitDay) {
    const [si, di] = ui.splitDay.split(':').map(Number);
    const d = state.sp[si]?.days?.[di];
    if (d?.n) return d.n;
  }
  const activeList = list || getOrderedWorkoutList(date);
  return activeList.length ? 'Free Session' : 'Ready to Train';
}

function getEffectiveSessionTitle(date, list) {
  const custom = state.sessions?.[date]?.title;
  if (typeof custom === 'string' && custom.trim()) return custom.trim();
  return getDefaultSplitTitle(date, list);
}

function hasSessionMeta(sess) {
  if (!sess || typeof sess !== 'object') return false;
  return Boolean(
    (typeof sess.title === 'string' && sess.title.trim()) ||
    (sess.mode && sess.mode !== 'normal') ||
    (sess.rpe != null) ||
    (Array.isArray(sess.tags) && sess.tags.length > 0) ||
    (typeof sess.notes === 'string' && sess.notes.trim())
  );
}

function setSessionDurationExact(date, newSec) {
  state.sessions = state.sessions || {};
  const clamped = Math.max(0, Math.min(24 * 3600, Math.round(newSec || 0)));
  const sess = { ...(state.sessions[date] || {}) };
  sess.durationSec = clamped;
  if (sess.activeStart) {
    sess.activeStart = Date.now();
  }
  state.sessions[date] = sess;
  if (ui.summaryData && ui.summaryData.date === date) {
    ui.summaryData.durationSec = clamped;
  }
}

function resetSessionTimerOnly(date) {
  const sess = state.sessions?.[date];
  if (!sess) return;
  const next = { ...sess };
  delete next.activeStart;
  delete next.durationSec;
  delete next.startedAt;
  if (hasSessionMeta(next)) {
    state.sessions[date] = next;
  } else {
    delete state.sessions[date];
  }
  if (ui.summaryData && ui.summaryData.date === date) {
    ui.summaryData.durationSec = 0;
  }
}

function getHeroSessionBreakdown(date, list) {
  const activeList = list || getOrderedWorkoutList(date);
  let workingPlanned = 0;
  let workingDone = 0;
  let warmupPlanned = 0;
  let warmupDone = 0;
  let totalPlanned = 0;
  let totalDone = 0;
  const muscleMap = {};
  const u = unitLabel();

  const exercises = activeList.map((exName) => {
    const log = state.logs.find((l) => l.d === date && l.ex === exName);
    const sets = log?.sets || [];
    const kind = getExKind(exName);
    const muscle = getMuscle(exName) || 'Custom';
    const count = sets.length;
    const done = sets.filter((s) => s.done).length;
    totalPlanned += count;
    totalDone += done;

    let exWorkPlan = 0;
    let exWorkDone = 0;
    let bestSetLabel = '—';
    let bestScore = -1;

    sets.forEach((s) => {
      if (isWarmupSet(s)) {
        warmupPlanned += 1;
        if (s.done) warmupDone += 1;
      } else {
        exWorkPlan += 1;
        workingPlanned += 1;
        if (s.done && !isWarmupSet(s)) {
          exWorkDone += 1;
          workingDone += 1;
        }
      }
      if (s.done && !isWarmupSet(s)) {
        if (kind === 'timed') {
          const sec = Number(s.sec ?? s.r ?? 0);
          if (sec > bestScore) {
            bestScore = sec;
            bestSetLabel = s.w > 0 ? `${toDisplayWeight(s.w)} ${u} × ${sec}s` : `${sec}s`;
          }
        } else if (kind === 'bodyweight') {
          getSetStages(s).forEach((st) => {
            const w = Number(st.w) || 0;
            const r = Number(st.r) || 0;
            if (r <= 0) return;
            const score = w * 100 + r;
            if (score > bestScore) {
              bestScore = score;
              bestSetLabel = w > 0 ? `BW+${toDisplayWeight(w)} ${u} × ${r}` : `BW × ${r}`;
            }
          });
        } else {
          getSetStages(s).forEach((st) => {
            const w = Number(st.w) || 0;
            const r = Number(st.r) || 0;
            if (r <= 0) return;
            const est = calc1RM(w, r);
            if (est > bestScore || (est === bestScore && w > 0)) {
              bestScore = est;
              bestSetLabel = `${toDisplayWeight(w)} ${u} × ${r}`;
            }
          });
        }
      }
    });

    const contribSets = exWorkDone > 0 ? exWorkDone : exWorkPlan;
    if (contribSets > 0) {
      muscleMap[muscle] = (muscleMap[muscle] || 0) + contribSets;
    }

    return {
      exName,
      muscle,
      kind,
      count,
      done,
      isAllDone: count > 0 && done === count,
      workingPlanned: exWorkPlan,
      workingDone: exWorkDone,
      bestSetLabel
    };
  });

  const basisSets = Object.values(muscleMap).reduce((sum, n) => sum + n, 0);
  const muscleBreakdown = Object.entries(muscleMap)
    .map(([muscle, sets]) => ({
      muscle,
      sets,
      pct: basisSets > 0 ? Math.round((sets / basisSets) * 100) : 0
    }))
    .sort((a, b) => b.sets - a.sets);

  const pct = totalPlanned > 0 ? Math.round((totalDone / totalPlanned) * 100) : 0;
  const workingPct = workingPlanned > 0 ? Math.round((workingDone / workingPlanned) * 100) : 0;

  return {
    exercises,
    muscleBreakdown,
    totalPlanned,
    totalDone,
    remainingSets: Math.max(0, totalPlanned - totalDone),
    workingPlanned,
    workingDone,
    workingRemaining: Math.max(0, workingPlanned - workingDone),
    warmupPlanned,
    warmupDone,
    pct,
    workingPct
  };
}

const formatSetShort = (s, kind) => {
  if (kind === 'timed') {
    const sec = s.sec ?? s.r ?? 0;
    return s.w > 0 ? `${sec}s @ ${toDisplayWeight(s.w)}${unitLabel()}` : `${sec}s`;
  }
  const drops = getSetDrops(s);
  if (drops.length > 0) {
    const fmtStage = (st) => {
      const wDisp = toDisplayWeight(st.w || 0);
      const r = Number(st.r) || 0;
      if (kind === 'bodyweight') {
        return wDisp > 0 ? `BW+${wDisp}×${r}` : `BW×${r}`;
      }
      return `${wDisp}×${r}`;
    };
    return `[D] ${getSetStages(s).map(fmtStage).join(' → ')}`;
  }
  if (kind === 'bodyweight') {
    const wStr = s.w > 0 ? `BW+${toDisplayWeight(s.w)}${unitLabel()}` : 'BW';
    return `${s.r}×${wStr}`;
  }
  return `${s.r}×${toDisplayWeight(s.w)}${unitLabel()}`;
};

const formatSetHtml = (s, kind, includeRpe = false) => {
  const rpeHtml = includeRpe && s.rpe ? ` <span class="muted" style="font-weight:500">@${esc(s.rpe)}</span>` : '';
  const drops = getSetDrops(s);
  if (kind !== 'timed' && drops.length > 0) {
    const fmtStage = (st) => {
      const wDisp = toDisplayWeight(st.w || 0);
      const r = Number(st.r) || 0;
      if (kind === 'bodyweight') {
        return wDisp > 0 ? `BW+${wDisp}×${r}` : `BW×${r}`;
      }
      return `${wDisp}×${r}`;
    };
    return `<span class="set-drop-badge">D</span> ${esc(getSetStages(s).map(fmtStage).join(' → '))}${rpeHtml}`;
  }
  return `${esc(formatSetShort(s, kind))}${rpeHtml}`;
};

const TAB_ORDER = ['workout', 'history', 'squad', 'progress', 'settings'];
const CHECK_SVG = '<svg class="check-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4.5 4.5L19 7"/></svg>';
const SEARCH_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>';

const motion = {
  modalOrigin: { x: 50, y: 50 }, // viewport %
  tabDir: null, // 'right' | 'left' | null
  navRect: null,
  navRaf: null,
  glideRects: {},
  glideScrolls: {},
  glideRafs: {},
  lastCheckedKey: null,
  lastPRKey: null,
  rowPRBadges: {}, // { [rowKey]: { label, isBaseline } }
  squashAction: null,
  searchOpen: { pr: false, 'ex-lib': false, 'ex-picker': false },
  toastTimer: null,
  undoFn: null,
  modalClosing: false,
  lastModal: null,
  skipClickUntil: 0,
  openSwipe: null,
  lastWorkoutPct: null,
  lastWorkoutDone: null,
  lastSegPcts: {},
  lastProteinVal: null,
  lastProteinPct: null
};

function musclePillHtml(muscle) {
  const m = muscle || 'Custom';
  const slug = m.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `<span class="muscle-pill mg-${esc(slug)}">${esc(m)}</span>`;
}

function haptic(pattern = 10) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {
    // Ignore vibration errors
  }
}

function prefersReducedMotion() {
  return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function recordModalOrigin(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') {
    motion.modalOrigin = { x: 50, y: 50 };
    return;
  }
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  motion.modalOrigin = {
    x: Math.round((cx / Math.max(1, window.innerWidth)) * 100),
    y: Math.round((cy / Math.max(1, window.innerHeight)) * 100)
  };
}

function closeModalSmooth(fromPopstate = false) {
  if (!ui.modal || motion.modalClosing) return;
  const hadDetailHistory = (ui.modal === 'detail' || ui.modal === 'summary') && !fromPopstate && Boolean(history.state?.ironlogDetail);
  const resetTransient = () => {
    ui.modal = null;
    ui.detail = null;
    ui.editExIdx = null;
    ui.editSplitIdx = null;
    ui.draftSplit = null;
    ui.swapEx = null;
    ui.swapSearch = '';
    ui.proteinManage = false;
    unlockModalScroll();
    if (typeof syncSquadListenerLifecycle === 'function') syncSquadListenerLifecycle();
  };
  if (hadDetailHistory) {
    try { history.back(); } catch { /* ignore */ }
  }
  const backdrop = $('#modal .modal-backdrop');
  if (!backdrop || prefersReducedMotion()) {
    resetTransient();
    render();
    return;
  }
  motion.modalClosing = true;
  backdrop.classList.add('is-closing');
  setTimeout(() => {
    motion.modalClosing = false;
    resetTransient();
    render();
  }, 185);
}

function triggerSquash(el) {
  if (!el) return;
  el.classList.remove('is-squash');
  void el.offsetWidth;
  el.classList.add('is-squash');
}

function collapseAndRemove(el, onDone) {
  if (!el || prefersReducedMotion()) {
    onDone();
    return;
  }
  const h = el.getBoundingClientRect().height;
  el.style.maxHeight = `${h}px`;
  el.style.overflow = 'hidden';
  void el.offsetHeight;
  el.classList.add('is-collapsing');
  setTimeout(() => { onDone(); }, 235);
}

async function runWithBtnProgress(btn, fn, doneLabel = 'Done') {
  if (!btn || btn.classList.contains('is-loading')) return fn();
  const origHtml = btn.innerHTML;
  const origMinW = btn.style.minWidth;
  btn.style.minWidth = `${btn.getBoundingClientRect().width}px`;
  btn.classList.add('btn-progress', 'is-loading');
  btn.disabled = true;
  btn.innerHTML = '<span class="btn-spinner"></span>';
  let result = false;
  try {
    result = await fn();
  } catch {
    result = false;
  }
  btn.classList.remove('is-loading');
  if (result) {
    haptic([12, 30, 16]);
    btn.classList.add('is-done');
    btn.innerHTML = `<svg class="check-svg is-draw" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4.5 4.5L19 7"/></svg><span>${esc(doneLabel)}</span>`;
  } else {
    haptic([30, 30]);
    btn.classList.add('is-error');
    btn.innerHTML = origHtml;
  }
  setTimeout(() => {
    if (!btn.isConnected) return;
    btn.classList.remove('is-done', 'is-error');
    btn.disabled = false;
    btn.innerHTML = origHtml;
    btn.style.minWidth = origMinW;
  }, 1100);
  return result;
}

function toggleThemeWithWipe(triggerEl) {
  const applySync = () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.toggle('light', state.theme === 'light');
    applyAccentTheme(state.theme);
    syncStatusBar();
    render();
    DB.set(state).then(() => scheduleAutoBackup());
  };

  if (prefersReducedMotion()) {
    applySync();
    return;
  }

  const r = triggerEl ? triggerEl.getBoundingClientRect() : null;
  const x = r ? r.left + r.width / 2 : window.innerWidth - 32;
  const y = r ? r.top + r.height / 2 : 32;
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  if (document.startViewTransition) {
    const transition = document.startViewTransition(() => applySync());
    transition.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`] },
        { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
  } else {
    document.documentElement.classList.add('theme-fade');
    applySync();
    setTimeout(() => document.documentElement.classList.remove('theme-fade'), 360);
  }
}

const getTabPanel = (tabName = ui.tab) => document.querySelector(`[data-tab-panel="${tabName}"]`);

function syncTabTrack(animate = true, dragPx = 0) {
  const track = $('#tab-track');
  const appEl = $('#app');
  if (appEl && appEl.scrollLeft !== 0) appEl.scrollLeft = 0;
  if (!track) return;
  const idx = Math.max(0, TAB_ORDER.indexOf(ui.tab));
  if (!animate) {
    track.classList.add('is-dragging');
  } else {
    track.classList.remove('is-dragging');
  }
  track.style.transform = dragPx
    ? `translate3d(calc(${-idx * 100}% + ${Math.round(dragPx)}px), 0, 0)`
    : `translate3d(${-idx * 100}%, 0, 0)`;
}

function syncPanelA11y() {
  TAB_ORDER.forEach((tab) => {
    const panel = getTabPanel(tab);
    if (!panel) return;
    const isActive = tab === ui.tab;
    panel.setAttribute('aria-hidden', isActive ? 'false' : 'true');
    if (isActive) panel.removeAttribute('inert');
    else panel.setAttribute('inert', '');
    if (panel.scrollLeft !== 0) panel.scrollLeft = 0;
  });
}

function syncHeaderScrollState() {
  const header = $('header');
  const panel = getTabPanel(ui.tab);
  if (header) header.classList.toggle('scrolled', Boolean(panel && panel.scrollTop > 10));
}

function switchTab(nextTab, animate = true, needsRender = false) {
  if (nextTab === 'splits') nextTab = 'workout';
  if (!TAB_ORDER.includes(nextTab)) return;
  if (nextTab === ui.tab && !needsRender) {
    syncTabTrack(animate, 0);
    return;
  }
  const prevTab = ui.tab;
  if (motion.openSwipe) {
    const sc = motion.openSwipe.querySelector('.swipe-content');
    if (sc) sc.style.transform = '';
    motion.openSwipe.classList.remove('is-open');
    motion.openSwipe = null;
  }
  ui.tab = nextTab;
  haptic(8);
  if (prevTab === 'workout' && nextTab !== 'workout' && typeof flushHistoryEditSyncIfChanged === 'function') {
    flushHistoryEditSyncIfChanged();
  }
  if (typeof syncSquadListenerLifecycle === 'function') {
    syncSquadListenerLifecycle();
  }
  if (nextTab === 'squad' && typeof refreshSquadPanelOnly === 'function') {
    refreshSquadPanelOnly();
  }
  if (nextTab === 'settings' && typeof refreshCloudBackupMetadataOnOpen === 'function') {
    refreshCloudBackupMetadataOnOpen();
  }

  const nextPanel = getTabPanel(nextTab);
  if (needsRender || !nextPanel) {
    render(true, animate);
    return;
  }

  // Always start newly switched tab at top and exact x=0 boundary
  nextPanel.scrollTop = 0;
  nextPanel.scrollLeft = 0;
  const appEl = $('#app');
  if (appEl) appEl.scrollLeft = 0;

  // Update active nav state without full DOM rebuild so swipe glide stays silky smooth
  const nav = $('#nav');
  if (nav) {
    nav.querySelectorAll('button[data-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === nextTab);
    });
  }
  syncPanelA11y();
  syncTabTrack(animate, 0);
  syncHeaderScrollState();
  syncSessionTicker();
  syncMiniBar();
  syncGlideIndicators();
}

function renderSearchExpand(key, placeholder, value) {
  const hasVal = Boolean(value && value.length);
  const isOpen = Boolean(motion.searchOpen[key] || hasVal);
  return `
    <div class="search-expand ${isOpen ? 'is-open' : ''} ${hasVal ? 'has-value' : ''}" data-search-wrap="${key}">
      <button type="button" class="search-expand-btn" data-action="toggle-search" data-key="${key}" aria-label="Search">${SEARCH_SVG}</button>
      <input type="search" placeholder="${esc(placeholder)}" data-search="${key}" value="${esc(value || '')}">
      <button type="button" class="search-clear-btn" data-action="clear-search" data-key="${key}" aria-label="Clear search">×</button>
    </div>
  `;
}

function getActivePillKey(pill) {
  if (!pill) return '';
  return pill.dataset.sd ?? pill.dataset.sub ?? pill.dataset.mode ?? pill.dataset.m ?? pill.textContent.trim();
}

function syncGlideIndicators(opts = {}) {
  const snapOnly = Boolean(opts.snapOnly);

  // Floating Dock Active Pill Glide (inside .dock-pill only)
  const dockPill = document.querySelector('#nav .dock-pill');
  if (dockPill) {
    let glide = dockPill.querySelector('.nav-glide');
    const isNewGlide = !glide;
    if (!glide) {
      glide = document.createElement('div');
      glide.className = 'nav-glide';
      dockPill.prepend(glide);
    }
    if (motion.navRaf) {
      cancelAnimationFrame(motion.navRaf);
      motion.navRaf = null;
    }
    const activeBtn = dockPill.querySelector('button.dock-btn.active');
    if (activeBtn && activeBtn.offsetWidth > 0) {
      const targetX = activeBtn.offsetLeft;
      const targetW = activeBtn.offsetWidth;
      const prev = motion.navRect;

      if (snapOnly || !prev || (isNewGlide && prev.x === targetX && prev.w === targetW)) {
        // Snap immediately without flying from (0,0,width:0)
        glide.style.transition = 'none';
        glide.style.opacity = '1';
        glide.style.transform = `translate3d(${targetX}px, 0, 0)`;
        glide.style.width = `${targetW}px`;
        void glide.offsetWidth;
        glide.style.transition = '';
      } else if (isNewGlide && (prev.x !== targetX || prev.w !== targetW)) {
        // Seed freshly created node at prev rect, flush, then animate on next frame
        glide.style.transition = 'none';
        glide.style.opacity = '1';
        glide.style.transform = `translate3d(${prev.x}px, 0, 0)`;
        glide.style.width = `${prev.w}px`;
        void glide.offsetWidth;
        motion.navRaf = requestAnimationFrame(() => {
          motion.navRaf = null;
          glide.style.transition = '';
          glide.style.transform = `translate3d(${targetX}px, 0, 0)`;
          glide.style.width = `${targetW}px`;
        });
      } else {
        // Persistent node: smoothly transition from live interpolated position to target
        glide.style.opacity = '1';
        glide.style.transform = `translate3d(${targetX}px, 0, 0)`;
        glide.style.width = `${targetW}px`;
      }
      motion.navRect = { x: targetX, w: targetW };
    } else if (!activeBtn) {
      glide.style.transition = 'none';
      glide.style.opacity = '0';
      void glide.offsetWidth;
      glide.style.transition = '';
      motion.navRect = null;
    }
  }

  // Pill Bar Glides (Workout split selector, Progress filters, Chart modes, Picker muscle chips)
  document.querySelectorAll('.pill-bar[data-glide-id]').forEach((bar) => {
    const gid = bar.dataset.glideId;
    const activePill = bar.querySelector('.pill.active');
    if (!activePill) return;

    // Restore saved horizontal scroll before any scroll-into-view check
    if (motion.glideScrolls[gid] != null && bar.scrollLeft !== motion.glideScrolls[gid]) {
      bar.scrollLeft = motion.glideScrolls[gid];
    }

    const targetX = activePill.offsetLeft;
    const targetY = activePill.offsetTop;
    const targetW = activePill.offsetWidth;
    const targetH = activePill.offsetHeight;
    if (targetW <= 0 || targetH <= 0) return;

    bar.classList.add('has-glide');
    let glide = bar.querySelector('.pill-glide');
    const isNewGlide = !glide;
    if (!glide) {
      glide = document.createElement('div');
      glide.className = 'pill-glide';
      bar.prepend(glide);
    }

    if (motion.glideRafs[gid]) {
      cancelAnimationFrame(motion.glideRafs[gid]);
      motion.glideRafs[gid] = null;
    }

    const activeKey = getActivePillKey(activePill);
    const prev = motion.glideRects[gid];
    const shouldAnimate =
      !snapOnly &&
      prev &&
      prev.key !== activeKey &&
      (prev.x !== targetX || prev.y !== targetY || prev.w !== targetW || prev.h !== targetH);

    if (isNewGlide && shouldAnimate) {
      // Fresh DOM bar after render(): seed at prev synchronously, flush, then animate on next frame
      glide.style.transition = 'none';
      glide.style.transform = `translate3d(${prev.x}px, ${prev.y}px, 0)`;
      glide.style.width = `${prev.w}px`;
      glide.style.height = `${prev.h}px`;
      void glide.offsetWidth;
      motion.glideRafs[gid] = requestAnimationFrame(() => {
        motion.glideRafs[gid] = null;
        glide.style.transition = '';
        glide.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
        glide.style.width = `${targetW}px`;
        glide.style.height = `${targetH}px`;
      });
    } else if (snapOnly || !shouldAnimate) {
      // First mount, resize, or unrelated tab re-render: snap pixel-exactly with zero jump
      glide.style.transition = 'none';
      glide.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
      glide.style.width = `${targetW}px`;
      glide.style.height = `${targetH}px`;
      void glide.offsetWidth;
      glide.style.transition = '';
    } else {
      // Persistent DOM bar (e.g., picker-muscle): smoothly transition from live interpolated rect
      glide.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
      glide.style.width = `${targetW}px`;
      glide.style.height = `${targetH}px`;
    }

    motion.glideRects[gid] = { x: targetX, y: targetY, w: targetW, h: targetH, key: activeKey };

    // Keep active pill scrolled into view independently without corrupting glide coordinates
    if (bar.scrollWidth > bar.clientWidth + 4 && !snapOnly) {
      const viewLeft = bar.scrollLeft;
      const viewRight = viewLeft + bar.clientWidth;
      if (targetX < viewLeft || targetX + targetW > viewRight) {
        const nextLeft = Math.max(0, targetX - bar.clientWidth / 2 + targetW / 2);
        motion.glideScrolls[gid] = nextLeft;
        requestAnimationFrame(() => {
          bar.scrollTo({ left: nextLeft, behavior: 'smooth' });
        });
      }
    }
  });
}

function toast(msg, opts = {}) {
  clearTimeout(motion.toastTimer);
  const existing = $('#toast');
  if (existing) existing.remove();
  motion.undoFn = typeof opts.onAction === 'function' ? opts.onAction : null;
  const el = document.createElement('div');
  el.id = 'toast';
  if (opts.isPR) el.classList.add('is-pr');
  el.innerHTML = `${opts.isPR ? '<svg class="check-svg is-draw" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4.5 4.5L19 7"/></svg>' : ''}<span>${esc(msg)}</span>${opts.actionLabel && motion.undoFn ? `<button type="button" class="toast-action" data-toast-action="1">${esc(opts.actionLabel)}</button>` : ''}`;
  document.body.append(el);
  const dur = opts.duration || (motion.undoFn ? 4200 : 2600);
  motion.toastTimer = setTimeout(() => {
    el.classList.add('is-out');
    motion.undoFn = null;
    setTimeout(() => el.remove(), 220);
  }, dur);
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
  if (!Filesystem) {
    toast('Auto-backup restore is available in the Android app');
    return false;
  }
  for (const directory of ['DOCUMENTS', 'DATA']) {
    try {
      const res = await Filesystem.readFile({ path: AUTO_BACKUP_PATH, directory, encoding: 'utf8' });
      const data = JSON.parse(res.data);
      if (!isValidBackup(data)) throw new Error('Invalid');
      if (!confirm('Restore auto-backup? This replaces current data.')) return false;
      state = migrateState(data);
      toast('Auto-backup restored');
      await save();
      return true;
    } catch {
      // Try next directory
    }
  }
  toast('No auto-backup file found');
  return false;
}

function setupAndroidBackButton() {
  const App = getCapPlugin('App');
  if (!App) return;
  App.addListener('backButton', () => {
    if (ui.modal) {
      closeModalSmooth();
      return;
    }
    if (ui.tab === 'settings' && ui.settingsSub === 'splits') {
      ui.settingsSub = null;
      render(true);
      return;
    }
    if (ui.tab === 'workout' && ui.openEx) {
      ui.openEx = null;
      render();
      return;
    }
    if (ui.tab !== 'workout') {
      switchTab('workout', true);
      return;
    }
    App.exitApp();
  });
}

// --- Rest Timer (Timestamp-based) ---
function ensureAudioCtx() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!chimeCtx || chimeCtx.state === 'closed') chimeCtx = new AudioCtx();
  if (chimeCtx.state === 'suspended') {
    chimeCtx.resume().catch(() => {});
  }
  return chimeCtx;
}

function playChime() {
  try {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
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

function updateLiveRestSheetDOM() {
  const wrap = $('#dm-rest-active');
  if (!wrap) return;
  if (timer.remaining <= 0) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  const mins = String(Math.floor(timer.remaining / 60)).padStart(2, '0');
  const secs = String(timer.remaining % 60).padStart(2, '0');
  const timeEl = $('#dm-rest-time');
  if (timeEl) timeEl.textContent = `${mins}:${secs}`;
  const pauseBtn = $('#dm-rest-pause-btn');
  if (pauseBtn) pauseBtn.textContent = timer.paused ? 'Resume' : 'Pause';
  const barEl = $('#dm-rest-bar');
  if (barEl) {
    const pct = Math.max(0, Math.min(100, (timer.remaining / Math.max(1, timer.total)) * 100));
    barEl.style.width = `${pct}%`;
  }
}

function updateLiveTimerSheetDOM() {
  if (ui.modal !== 'detail' || ui.detail?.type !== 'hero-timer') return;
  const dt = ui.detail.date || ui.activeDate;
  const elapsed = getSessionElapsedSec(dt);
  const clockEl = $('#dm-hero-clock');
  if (clockEl) clockEl.textContent = formatDurHMS(elapsed);
  const paceEl = $('#dm-hero-pace');
  if (paceEl) {
    const bd = getHeroSessionBreakdown(dt);
    const workCount = bd.workingDone || bd.workingPlanned;
    paceEl.textContent = (elapsed > 0 && workCount > 0) ? `${formatPace(elapsed / workCount)} / set` : '—';
  }
}

function updateRestUI() {
  const box = $('#rest-timer');
  if (timer.remaining <= 0) {
    box.hidden = true;
    updateLiveRestSheetDOM();
    return;
  }
  box.hidden = false;
  const mins = String(Math.floor(timer.remaining / 60)).padStart(2, '0');
  const secs = String(timer.remaining % 60).padStart(2, '0');
  $('#rt-time').textContent = `Rest ${mins}:${secs}`;
  $('#rt-pause-btn').textContent = timer.paused ? 'Resume' : 'Pause';
  const pct = Math.max(0, Math.min(100, (timer.remaining / Math.max(1, timer.total)) * 100));
  $('#rt-bar').style.width = `${pct}%`;
  updateLiveRestSheetDOM();
}

function finishRestTimer(fromVisibleCatchup = false) {
  clearInterval(timer.interval);
  timer.interval = null;
  timer.remaining = 0;
  timer.endAt = 0;
  timer.paused = false;
  updateRestUI();
  cancelRestNotification();
  if (!fromVisibleCatchup && detailPrefs.restAlertEnabled !== false) {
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
  try { ensureAudioCtx(); } catch {}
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
  if (!sess.startedAt) {
    sess.startedAt = Date.now();
  }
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

function getActiveSplitDayLabel() {
  if (ui.splitDay) {
    const [si, di] = ui.splitDay.split(':').map(Number);
    const dayName = state?.sp?.[si]?.days?.[di]?.n;
    if (dayName) return dayName;
  }
  return 'Workout';
}

function syncMiniBar() {
  const bar = $('#session-mini-bar');
  if (!bar) return;
  const date = today();
  const sess = state?.sessions?.[date];
  const isRunning = Boolean(sess?.activeStart);
  if (ui.tab === 'workout' || !isRunning) {
    bar.hidden = true;
    return;
  }
  const label = getActiveSplitDayLabel();
  const elapsed = formatDur(getSessionElapsedSec(date));
  bar.hidden = false;
  bar.innerHTML = `
    <button type="button" class="mini-bar-btn" data-action="resume-workout">
      <span class="mini-bar-left">
        <span class="mini-bar-dot" aria-hidden="true"></span>
        <span>${esc(label)}</span>
        <span class="muted">•</span>
        <span id="mini-bar-elapsed" class="num">${elapsed}</span>
      </span>
      <span class="mini-bar-resume">Resume →</span>
    </button>
  `;
}

function syncSessionTicker() {
  clearInterval(sessionTicker);
  sessionTicker = null;
  const activeSess = state?.sessions?.[ui.activeDate];
  const todaySess = state?.sessions?.[today()];
  const shouldTick = (ui.tab === 'workout' && activeSess?.activeStart) || (ui.tab !== 'workout' && todaySess?.activeStart);
  if (shouldTick) {
    sessionTicker = setInterval(() => {
      if (ui.tab === 'workout') {
        const el = $('#session-elapsed');
        if (el) el.textContent = formatDur(getSessionElapsedSec(ui.activeDate));
        updateLiveTimerSheetDOM();
      } else {
        const mini = $('#mini-bar-elapsed');
        if (mini) mini.textContent = formatDur(getSessionElapsedSec(today()));
      }
    }, 1000);
  }
}

function triggerPRConfetti(anchorEl) {
  if (prefersReducedMotion()) return;
  const rect = anchorEl?.getBoundingClientRect?.() || { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const layer = document.createElement('div');
  layer.className = 'pr-confetti-layer';
  const accentHex = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || getActiveAccentHex();
  const colors = [accentHex, '#34d399', '#ffffff', '#facc15', '#38bdf8'];
  for (let i = 0; i < 14; i++) {
    const angle = (Math.PI * 2 * i) / 14 + (Math.random() - 0.5) * 0.35;
    const dist = 42 + Math.random() * 58;
    const dot = document.createElement('span');
    dot.className = 'pr-confetti-dot';
    dot.style.left = `${cx}px`;
    dot.style.top = `${cy}px`;
    dot.style.background = colors[i % colors.length];
    dot.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
    dot.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist - 18)}px`);
    layer.append(dot);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 1200);
}

// --- PR & Analytics Helpers ---
const calc1RM = (w, r) => (r === 1 ? w : r > 1 ? w * (1 + r / 30) : 0);

function checkPRDetail(exName, setObj, excludeLog) {
  if (isWarmupSet(setObj)) return null;
  const kind = getExKind(exName);
  const targetDate = excludeLog?.d || null;
  const pastRawSets = state.logs
    .filter((l) => l.ex === exName && l !== excludeLog && (!targetDate || l.d <= targetDate))
    .flatMap((l) => l.sets)
    .filter((s) => !isWarmupSet(s));

  if (kind === 'timed') {
    const sec = Number(setObj.sec ?? setObj.r) || 0;
    if (sec <= 0) return null;
    if (!pastRawSets.length) return { type: 'Baseline Set', isPR: false, msg: 'Baseline Set logged' };
    const maxSec = Math.max(0, ...pastRawSets.map((s) => Number(s.sec ?? s.r) || 0));
    if (sec > maxSec) return { type: 'Duration PR', isPR: true, msg: `New Duration PR: ${sec}s!` };
    return null;
  }

  const pastStages = pastRawSets.flatMap((s) => getSetStages(s)).filter((st) => (Number(st.r) || 0) > 0 && (kind !== 'weighted' || (Number(st.w) || 0) > 0));
  const curStages = getSetStages(setObj).filter((st) => (Number(st.r) || 0) > 0 && (kind !== 'weighted' || (Number(st.w) || 0) > 0));
  if (!curStages.length) return null;
  if (!pastStages.length) return { type: 'Baseline Set', isPR: false, msg: 'Baseline Set logged' };

  const eps = 1e-4;
  const maxW = Math.max(0, ...pastStages.map((st) => Number(st.w) || 0));
  const max1RM = Math.max(0, ...pastStages.map((st) => calc1RM(Number(st.w) || 0, Number(st.r) || 0)));
  const dispMaxW = toDisplayWeight(maxW);
  const dispMax1RM = toDisplayWeight(max1RM);

  let bestWeightPR = null;
  let bestRepPR = null;
  let best1RMPR = null;

  curStages.forEach((st) => {
    const weightKg = Number(st.w) || 0;
    const reps = Number(st.r) || 0;
    const dispW = toDisplayWeight(weightKg);
    const est1RM = calc1RM(weightKg, reps);
    const disp1RM = toDisplayWeight(est1RM);
    const maxRepsAtWeight = Math.max(0, ...pastStages.filter((p) => (Number(p.w) || 0) + eps >= weightKg).map((p) => Number(p.r) || 0));

    if (weightKg > maxW + eps && dispW > dispMaxW && (!bestWeightPR || weightKg > bestWeightPR.val)) {
      bestWeightPR = { val: weightKg, res: { type: 'Weight PR', isPR: true, msg: `New Weight PR: ${kind === 'bodyweight' ? 'BW+' : ''}${dispW} ${unitLabel()}!` } };
    }
    if (reps > maxRepsAtWeight && maxRepsAtWeight > 0 && (!bestRepPR || reps > bestRepPR.val)) {
      const wLabel = kind === 'bodyweight' && weightKg === 0 ? 'BW' : `${dispW} ${unitLabel()}`;
      bestRepPR = { val: reps, res: { type: 'Rep PR', isPR: true, msg: `New Rep PR: ${reps} reps @ ${wLabel}!` } };
    }
    if (est1RM > max1RM + eps && disp1RM > dispMax1RM && weightKg > 0 && (!best1RMPR || est1RM > best1RMPR.val)) {
      best1RMPR = { val: est1RM, res: { type: '1RM PR', isPR: true, msg: `New Est. 1RM PR: ${disp1RM} ${unitLabel()}!` } };
    }
  });

  if (bestWeightPR) return bestWeightPR.res;
  if (bestRepPR) return bestRepPR.res;
  if (best1RMPR) return best1RMPR.res;
  return null;
}

function checkPRs(exName, setObj, excludeLog) {
  const detail = checkPRDetail(exName, setObj, excludeLog);
  return detail?.isPR ? detail.msg : null;
}

function getAllTimePRs() {
  const map = {};
  state.logs.forEach((l) => {
    const kind = getExKind(l.ex);
    l.sets.forEach((s) => {
      if (isWarmupSet(s)) return;
      if (kind === 'timed') {
        const sec = Number(s.sec ?? s.r) || 0;
        if (sec <= 0) return;
        if (!map[l.ex]) {
          map[l.ex] = { ex: l.ex, kind, maxW: 0, maxWDate: '', maxReps: 0, maxRepsW: 0, maxRepsDate: '', max1RM: 0, max1RMDate: '', maxSec: 0, maxSecDate: '' };
        }
        if (sec > map[l.ex].maxSec) { map[l.ex].maxSec = sec; map[l.ex].maxSecDate = l.d; }
      } else {
        getSetStages(s).forEach((st) => {
          const w = Number(st.w) || 0;
          const r = Number(st.r) || 0;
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
        });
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
        <div class="card pr-card is-drilldown" role="button" tabindex="0" data-action="open-detail" data-detail="pr-deep" data-ex="${esc(p.ex)}">
          <div class="pr-card-head">
            <b>${esc(toTitleCase(p.ex))}</b>
            <span class="muted" style="display:inline-flex;align-items:center;gap:6px">${musclePillHtml(muscle || 'Custom')}${kindTag}<span class="drill-hint" aria-hidden="true">↗</span></span>
          </div>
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
      <div class="card pr-card is-drilldown" role="button" tabindex="0" data-action="open-detail" data-detail="pr-deep" data-ex="${esc(p.ex)}">
        <div class="pr-card-head">
          <b>${esc(toTitleCase(p.ex))}</b>
          <span class="muted" style="display:inline-flex;align-items:center;gap:6px">${musclePillHtml(muscle || 'Custom')}${kindTag}<span class="drill-hint" aria-hidden="true">↗</span></span>
        </div>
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
    const working = prev.sets.filter((s) => !isWarmupSet(s));
    if (!working.length || !working.every((s) => s.done)) return '';
    if (kind === 'weighted') return `Try +${weightStep()}${unitLabel()}`;
    if (kind === 'bodyweight') return 'Try +1 rep';
    return 'Try +5s';
  })();

  const supMap = state.supersets?.[date] || {};
  const myGroup = supMap[exName] || '';

  const firstIncomplete = sets.findIndex((s) => !s.done);
  const fallbackIdx = firstIncomplete >= 0 ? firstIncomplete : Math.max(0, sets.length - 1);
  const activeIdx = (ui.activeSetIdx != null && sets[ui.activeSetIdx]) ? ui.activeSetIdx : fallbackIdx;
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
          <button class="danger xs" data-action="remove-ex-today" data-hold="remove-ex-today" data-hold-label="Hold to remove" data-ex="${esc(exName)}" title="Hold to remove exercise from this day">Remove</button>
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
      ${(() => {
        let workingNum = 0;
        return sets.map((s, idx) => {
          const prevSet = prev && prev.sets[idx] ? formatSetShort(prev.sets[idx], kind) : '—';
          const sType = normalizeSetType(s.type);
          const typeBadge = SET_TYPE_LABEL[sType];
          if (sType === 'normal') workingNum += 1;
          const setBtnText = typeBadge || String(workingNum);
          const rpeLabel = s.rpe != null ? s.rpe : '—';
          const val2 = kind === 'timed' ? (s.sec ?? s.r ?? 30) : s.r;
          const isTarget = idx === activeIdx;
          const rowKey = `${date}|${exName}|${idx}`;
          const drawCls = motion.lastCheckedKey === rowKey ? 'is-draw' : '';
          const prCls = motion.lastPRKey === rowKey ? 'pr-flash' : '';
          const rowPR = s.done ? motion.rowPRBadges[rowKey] : null;
          const isDrop = kind !== 'timed' && sType === 'drop';
          const drops = isDrop ? getSetDrops(s) : [];
          const dropVolDisp = isDrop && drops.length ? Math.round(calcSetVolumeDisp(s)) : 0;
          return `
            <div class="set-unit">
              <div class="swipe-row" data-swipe-type="set" data-ex="${esc(exName)}" data-idx="${idx}">
                <div class="swipe-actions">
                  <button type="button" class="swipe-act-btn dup" data-action="dup-set" data-ex="${esc(exName)}" data-idx="${idx}">Dup</button>
                  <button type="button" class="swipe-act-btn del" data-action="del-set" data-ex="${esc(exName)}" data-idx="${idx}">Del</button>
                </div>
                <div class="swipe-content set-grid set-row ${s.done ? 'done' : ''} ${isTarget ? 'target-row' : ''} ${drawCls ? 'is-just-checked' : ''} ${prCls}" data-select-set="${idx}" data-ex="${esc(exName)}">
                  <button class="set-type-btn ${sType}" data-action="cycle-type" data-ex="${esc(exName)}" data-idx="${idx}" title="Tap to cycle set type (1 / W / D / F)">${setBtnText}</button>
                  <span class="num muted prev-cell">${prevSet}</span>
                  <input type="number" inputmode="decimal" step="any" data-set-field="w" data-ex="${esc(exName)}" data-idx="${idx}" value="${toDisplayWeight(s.w)}">
                  <input ${kind === 'timed' ? 'type="number" inputmode="numeric" min="0" step="1"' : 'type="text" inputmode="numeric" pattern="[0-9]*" step="1" min="0"'} data-set-field="${kind === 'timed' ? 'sec' : 'r'}" data-ex="${esc(exName)}" data-idx="${idx}" value="${val2}">
                  <button class="rpe-btn ${s.rpe >= 9 ? 'high' : ''}" data-action="cycle-rpe" data-ex="${esc(exName)}" data-idx="${idx}" title="Cycle RPE">${rpeLabel}</button>
                  <button class="check-btn ${s.done ? 'checked' : ''} ${drawCls}" data-action="toggle-done" data-ex="${esc(exName)}" data-idx="${idx}" aria-label="Complete set">${CHECK_SVG}</button>
                  <button class="del-set-btn" data-action="del-set" data-ex="${esc(exName)}" data-idx="${idx}" aria-label="Delete set">×</button>
                </div>
                ${rowPR ? `<div class="set-pr-strip"><span class="pr-row-badge ${rowPR.isBaseline ? 'is-baseline' : ''}">${esc(rowPR.label)}</span></div>` : ''}
              </div>
              <div class="high-rep-hint" data-high-rep="${esc(exName)}|${idx}" ${hasHighRepStage(s, kind) ? '' : 'hidden'}>${hasHighRepStage(s, kind) ? esc(highRepHintText(s)) : ''}</div>
              ${isDrop ? `
                <div class="drop-stages-wrap" data-drop-wrap="${esc(exName)}|${idx}">
                  ${drops.map((d, di) => `
                    <div class="drop-stage-row">
                      <span class="drop-stage-lbl num">↳ D${di + 2}</span>
                      <input type="number" inputmode="decimal" step="any" min="0" data-drop-field="w" data-ex="${esc(exName)}" data-idx="${idx}" data-di="${di}" value="${toDisplayWeight(d.w)}" placeholder="${unitLabel()}" aria-label="Drop ${di + 2} weight">
                      <span class="drop-stage-x" aria-hidden="true">×</span>
                      <input type="text" inputmode="numeric" pattern="[0-9]*" step="1" min="0" data-drop-field="r" data-ex="${esc(exName)}" data-idx="${idx}" data-di="${di}" value="${d.r > 0 ? d.r : ''}" placeholder="reps" aria-label="Drop ${di + 2} reps">
                      <button type="button" class="drop-del-btn" data-action="del-drop" data-ex="${esc(exName)}" data-idx="${idx}" data-di="${di}" aria-label="Remove drop stage ${di + 2}">×</button>
                    </div>
                  `).join('')}
                  <div class="drop-stage-foot">
                    <button type="button" class="drop-add-btn" data-action="add-drop" data-ex="${esc(exName)}" data-idx="${idx}">+ Drop</button>
                    ${drops.length ? `<span class="drop-vol-meta num" data-drop-vol="${esc(exName)}|${idx}">Total: ${dropVolDisp.toLocaleString()} ${unitLabel()}</span>` : ''}
                  </div>
                </div>
              ` : ''}
            </div>
          `;
        }).join('');
      })()}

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
          ${kind === 'weighted' ? `<button class="ghost xs" data-action="open-plate-calc" data-weight="${sets[activeIdx]?.w > 0 ? toDisplayWeight(sets[activeIdx].w) : (state.unit === 'lbs' ? 135 : 60)}" title="Plate calculator">⚖ Plates</button>` : ''}
        </div>
      ` : ''}

      <div class="row" style="margin-top:10px;flex-wrap:wrap">
        <button class="ghost sm" data-action="add-set" data-ex="${esc(exName)}">+ Add Set</button>
        ${prev && prev.sets.length ? `<button class="ghost sm" data-action="copy-prev" data-ex="${esc(exName)}">Copy Prev (${prev.sets.length})</button>` : ''}
        <span class="muted fixed" style="font-size:12px">Rest: ${restSec}s</span>
      </div>
      <input class="note-input" type="text" placeholder="Session note (today only)..." data-note-ex="${esc(exName)}" value="${esc(cur?.note || '')}">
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

  const splitTitle = getEffectiveSessionTitle(date, list);
  const modeId = sess?.mode || 'normal';
  const modeChipLabel = modeId === 'deload' ? 'Deload' : modeId === 'recovery' ? 'Recovery' : '';
  const rpeBadge = sess?.rpe != null ? `RPE ${sess.rpe}` : '';
  const tagCount = Array.isArray(sess?.tags) ? sess.tags.length : 0;

  let totalSets = 0;
  let doneSets = 0;
  const exProgress = list.map((exName) => {
    const log = state.logs.find((l) => l.d === date && l.ex === exName);
    const c = log ? log.sets.length : 0;
    const d = log ? log.sets.filter((s) => s.done).length : 0;
    totalSets += c;
    doneSets += d;
    return { exName, pct: c > 0 ? Math.round((d / c) * 100) : 0 };
  });
  const workoutPct = totalSets > 0 ? Math.round((doneSets / totalSets) * 100) : 0;
  const ringR = 26;
  const ringCirc = 2 * Math.PI * ringR;
  const startPct = (motion.lastWorkoutPct != null && motion.lastWorkoutPct !== workoutPct) ? motion.lastWorkoutPct : workoutPct;
  const startOffset = ringCirc * (1 - startPct / 100);
  const targetOffset = ringCirc * (1 - workoutPct / 100);
  const heroBumped = motion.lastWorkoutDone != null && doneSets > motion.lastWorkoutDone;
  const prettyDate = new Date(date + 'T00:00').toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });
  const hasLogsToday = state.logs.some((l) => l.d === date && l.sets.length);

  return `
    ${daysSinceBackup > 14 ? '<div class="banner-warn">No backup in 2+ weeks. Export one from Settings.</div>' : ''}
    <div class="workout-hero hero-card-tap" data-action="open-hero-sheet" data-sheet="hero-details" role="button" tabindex="0" aria-label="Session details for ${esc(splitTitle)}">
      <div class="hero-top">
        <div class="hero-title-wrap">
          <div class="hero-kicker">
            ${isRunning ? '<span class="hero-live-dot" aria-hidden="true"></span>' : ''}
            <span>${isToday ? (isRunning ? 'Today · Active Session' : elapsed > 0 ? 'Today · Logged' : 'Today · Split') : 'Editing Past Day'}</span>
            ${modeChipLabel ? `<span class="hero-meta-chip is-mode">${esc(modeChipLabel)}</span>` : ''}
            ${rpeBadge ? `<span class="hero-meta-chip">${esc(rpeBadge)}</span>` : ''}
            ${tagCount ? `<span class="hero-meta-chip">+${tagCount}</span>` : ''}
          </div>
          <div class="hero-split-row">
            <div class="hero-split-title">${esc(splitTitle)}</div>
            <span class="hero-tap-cue" aria-hidden="true">✎</span>
            ${ui.splitDay ? `<button type="button" class="hero-info-btn" data-action="open-detail" data-detail="split-blueprint" data-sd="${esc(ui.splitDay)}" aria-label="Split Blueprint" title="Split Blueprint">ⓘ</button>` : ''}
          </div>
          <div class="hero-date-row">
            <span class="hero-date-text">${esc(prettyDate)}</span>
            <input class="hero-date-input" type="date" data-change="active-date" value="${date}" max="${today()}" onclick="event.stopPropagation()" aria-label="Active workout date">
          </div>
        </div>
        <button type="button" class="hero-ring-wrap hero-zone-tap" data-action="open-hero-sheet" data-sheet="hero-breakdown" aria-label="Session breakdown: ${workoutPct}% done">
          <svg class="hero-ring-svg" viewBox="0 0 66 66">
            <circle class="hero-ring-track" cx="33" cy="33" r="${ringR}"/>
            <circle class="hero-ring-fill" id="hero-ring-fill" cx="33" cy="33" r="${ringR}" stroke-dasharray="${ringCirc.toFixed(2)}" style="stroke-dashoffset:${startOffset.toFixed(2)}px" data-target-offset="${targetOffset.toFixed(2)}"/>
          </svg>
          <div class="hero-ring-center">
            <span class="hero-pct ${heroBumped ? 'is-bumped' : ''}">${workoutPct}%</span>
            <span class="hero-pct-sub">Done</span>
          </div>
          <span class="hero-zone-dot" aria-hidden="true">›</span>
        </button>
      </div>

      <div class="hero-controls">
        <div class="hero-timer-block">
          <button type="button" class="hero-timer hero-zone-tap" data-action="open-hero-sheet" data-sheet="hero-timer" aria-label="Open timer and rest controls">
            <span id="session-elapsed">${formatDur(elapsed)}</span>
            <span class="hero-zone-chevron" aria-hidden="true">▾</span>
          </button>
          <button type="button" class="hero-sets-meta hero-zone-tap" data-action="open-hero-sheet" data-sheet="hero-sets" aria-label="Open quick set manager">
            <span>${doneSets}/${totalSets} sets</span>
            <span class="hero-zone-chevron" aria-hidden="true">›</span>
          </button>
        </div>
        <div class="hero-btn-group">
          ${isRunning
            ? `<button class="danger sm fixed" data-action="reset-workout" data-hold="reset-workout" data-hold-label="Hold to reset">Reset</button>
               <button class="primary sm fixed" data-action="finish-workout">Finish</button>`
            : `${elapsed > 0 ? `<button class="danger sm fixed" data-action="reset-workout" data-hold="reset-workout" data-hold-label="Hold to reset">Reset</button>` : ''}
               <button class="${elapsed > 0 ? 'ghost' : 'primary'} sm fixed" data-action="start-workout">${elapsed > 0 ? 'Resume' : 'Start'}</button>
               ${hasLogsToday ? `<button class="ghost sm fixed" data-action="open-summary">Summary</button>` : ''}`
          }
        </div>
      </div>

      <div class="hero-segments hero-zone-tap" role="button" tabindex="0" data-action="open-hero-sheet" data-sheet="hero-sets" aria-label="Manage sets progress">
        ${exProgress.length
          ? exProgress.map(({ exName, pct }) => {
              const prevSeg = motion.lastSegPcts?.[exName] != null ? motion.lastSegPcts[exName] : pct;
              return `<div class="hero-seg"><div class="hero-seg-fill" style="width:${prevSeg}%" data-target-width="${pct}%"></div></div>`;
            }).join('')
          : `<div class="hero-seg"><div class="hero-seg-fill" style="width:${startPct}%" data-target-width="${workoutPct}%"></div></div>`
        }
      </div>
    </div>

    <div class="pill-bar" data-glide-id="split-day">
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

    <div class="ex-list-wrap" id="workout-ex-list" style="margin-top:8px">
      ${list.map((exName, i) => {
        const log = state.logs.find((l) => l.d === date && l.ex === exName);
        const count = log ? log.sets.length : 0;
        const doneCount = log ? log.sets.filter((s) => s.done).length : 0;
        const isAllDone = count > 0 && doneCount === count;
        const isOpen = ui.openEx === exName;
        const ssGroup = supMap[exName];
        const kind = getExKind(exName);
        const kindTag = kind === 'bodyweight' ? ' · BW' : kind === 'timed' ? ' · Timed' : '';
        const swappedFrom = state.swappedEx?.[date]?.[exName] || '';
        const persistentNote = state.exNotes?.[exName] || '';
        const isNoteOpen = ui.openNoteEx === exName;
        return `
          <div class="ex-card ${isOpen ? 'open' : ''} ${ssGroup ? 'superset' : ''}" data-ex-card="${esc(exName)}" data-ex-idx="${i}">
            <div class="ex-header-wrap">
              <button type="button" class="drag-handle" data-drag-handle="1" aria-label="Drag to reorder ${esc(exName)}" title="Drag to reorder">⋮⋮</button>
              <button class="ex-header" data-action="toggle-ex" data-ex="${esc(exName)}" style="padding-left:4px;padding-right:6px">
                <div class="ex-header-left">
                  <span class="ex-title">
                    ${ssGroup ? `<span class="ss-tag">SS ${esc(ssGroup)}</span>` : ''}
                    ${esc(exName)}
                    ${swappedFrom ? `<span class="swapped-chip" title="Swapped for ${esc(swappedFrom)}">Swapped</span>` : ''}
                  </span>
                  <span class="ex-meta">${musclePillHtml(getMuscle(exName) || 'Custom')}${kindTag ? `<span>${kindTag.trim()}</span>` : ''}${swappedFrom ? `<span>· for ${esc(swappedFrom)}</span>` : ''}</span>
                </div>
                <span class="ex-badge ${count ? 'has-sets' : ''} ${isAllDone ? 'all-done' : ''}">${count ? `${isAllDone ? '✓ ' : ''}${doneCount}/${count}` : 'Log'}</span>
              </button>
              <div class="ex-head-actions">
                <button type="button" class="ex-chip-btn" data-action="open-detail" data-detail="ex-hub" data-ex="${esc(exName)}" aria-label="Open ${esc(exName)} hub" title="Exercise Hub (History, Warm-Up, Notes)">ⓘ</button>
                <button type="button" class="ex-chip-btn ${persistentNote ? 'has-note' : ''}" data-action="toggle-ex-note" data-ex="${esc(exName)}" aria-label="Exercise cues" title="Exercise cues / notes">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>
                </button>
                <button type="button" class="ex-chip-btn" data-action="open-swap-ex" data-ex="${esc(exName)}" aria-label="Swap exercise for today" title="Swap exercise (today only)">⇄</button>
              </div>
            </div>
            ${isNoteOpen ? `
              <div class="ex-quick-note-wrap">
                <input class="ex-quick-note-input" type="text" placeholder="Persistent gym cues (e.g. Seat hole 4, pause 1s)..." data-ex-cue="${esc(exName)}" value="${esc(persistentNote)}">
              </div>
            ` : ''}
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
  const streakStats = computeStreakStats(detailPrefs.weeklyGoal);
  const streak = streakStats.current;

  const thisMonth = today().slice(0, 7);
  const monthWorkouts = uniqueDates.filter((d) => d.startsWith(thisMonth)).length;

  const [yr, mo] = ui.calMonth.split('-').map(Number);
  const firstDay = new Date(yr, mo - 1, 1);
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const monthName = firstDay.toLocaleString('en', { month: 'long', year: 'numeric' });

  const todayStr = today();
  const curWkStart = weekStart(todayStr);
  const weekLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const weekDots = weekLabels.map((lbl, idx) => {
    const ds = shiftDays(curWkStart, idx);
    const hasLog = uniqueDates.includes(ds);
    const tag = dayTags[ds] || '';
    const dotCls = hasLog ? 'is-log' : tag === 'rest' ? 'is-rest' : tag === 'deload' ? 'is-deload' : '';
    const isTod = ds === todayStr;
    return `
      <div class="week-dot-col">
        <span class="week-dot ${dotCls} ${isTod ? 'is-today' : ''}" title="${ds}"></span>
        <span class="week-dot-lbl">${lbl}</span>
      </div>
    `;
  }).join('');
  const weekLoggedCount = weekLabels.reduce((acc, _, idx) => {
    const ds = shiftDays(curWkStart, idx);
    return acc + (uniqueDates.includes(ds) ? 1 : 0);
  }, 0);

  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push('<span></span>');
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${ui.calMonth}-${String(d).padStart(2, '0')}`;
    const hasLog = uniqueDates.includes(ds);
    const tag = dayTags[ds] || '';
    const isSel = ui.selectedHistoryDate === ds;
    const isTod = ds === todayStr;
    cells.push(`<button class="cal-day ${hasLog ? 'has-log' : ''} ${tag ? `tag-${tag}` : ''} ${isTod ? 'is-today' : ''} ${isSel ? 'selected' : ''}" data-action="sel-cal-day" data-date="${ds}">${d}</button>`);
  }

  const dayLogs = state.logs.filter((l) => l.d === ui.selectedHistoryDate && l.sets && l.sets.length);
  const dayDur = state.sessions?.[ui.selectedHistoryDate]?.durationSec;
  const selTag = dayTags[ui.selectedHistoryDate] || '';

  return `
    <h2>History & Consistency</h2>
    <div class="bento-stats">
      <div class="bento-card bento-streak is-drilldown" role="button" tabindex="0" data-action="open-detail" data-detail="streak" aria-label="Open Streak and Consistency Details">
        <div>
          <div class="bento-top-row">
            <div class="bento-label">Week Streak</div>
            <span class="drill-hint" aria-hidden="true">↗</span>
          </div>
          <div class="bento-val num">${streak}w</div>
          <div class="bento-sub num">${weekLoggedCount}/${detailPrefs.weeklyGoal} this week</div>
        </div>
        <div class="week-dots" aria-label="Current week activity">${weekDots}</div>
      </div>
      <div class="bento-card bento-compact is-drilldown" role="button" tabindex="0" data-action="open-detail" data-detail="workouts" aria-label="Open All-Time Workout Overview">
        <div class="bento-top-row">
          <div class="bento-label">Workouts</div>
          <span class="drill-hint" aria-hidden="true">↗</span>
        </div>
        <div class="bento-val num">${totalWorkouts}</div>
      </div>
      <div class="bento-card bento-compact is-drilldown" role="button" tabindex="0" data-action="open-detail" data-detail="month" aria-label="Open Monthly Summary">
        <div class="bento-top-row">
          <div class="bento-label">This Month</div>
          <span class="drill-hint" aria-hidden="true">↗</span>
        </div>
        <div class="bento-val num">${monthWorkouts}</div>
      </div>
    </div>

    <div class="card">
      <div class="row" style="margin-bottom:12px">
        <button class="ghost sm fixed" data-action="cal-prev" aria-label="Previous month">←</button>
        <button type="button" class="cal-month-btn is-drilldown" data-action="open-detail" data-detail="cal-jump" aria-label="Jump to month and year">
          <span>${monthName}</span>
          <span class="drill-hint" aria-hidden="true">▾</span>
        </button>
        <button class="ghost sm fixed" data-action="cal-next" aria-label="Next month">→</button>
      </div>
      <div class="cal-grid cal-weekdays">
        <span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span>
      </div>
      <div class="cal-grid">${cells.join('')}</div>
    </div>

    <div class="card ${dayLogs.length ? 'is-drilldown' : ''}" ${dayLogs.length ? `role="button" tabindex="0" data-action="open-detail" data-detail="session" data-date="${esc(ui.selectedHistoryDate)}"` : ''}>
      <div class="row" style="margin-bottom:8px;flex-wrap:wrap">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          <b>${esc(ui.selectedHistoryDate)}</b>
          ${dayDur ? `<span class="muted num">${formatDur(dayDur)}</span>` : ''}
          ${selTag ? `<span class="ss-tag">${esc(selTag.toUpperCase())}</span>` : ''}
          ${dayLogs.length ? '<span class="drill-hint" aria-hidden="true">↗</span>' : ''}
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
          return `<div class="history-ex-row"><b class="history-ex-name">${esc(l.ex)}</b><div class="muted num">${l.sets.map((s) => formatSetHtml(s, kind, true)).join(' · ')}</div>${l.note ? `<div class="history-ex-note">${esc(l.note)}</div>` : ''}</div>`;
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
    <div class="row ex-lib-row is-drilldown" data-action="open-detail" data-detail="ex-hub" data-ex="${esc(e.n)}">
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px">
        <b class="ex-lib-name">${esc(e.n)}</b>
        ${musclePillHtml(e.m)}
        ${e.kind && e.kind !== 'weighted' ? `<span class="muted" style="font-size:11px">${e.kind}</span>` : ''}
        ${e.restSec ? `<span class="muted num" style="font-size:11px">${e.restSec}s</span>` : ''}
      </div>
      <button class="ghost sm fixed" data-action="edit-ex" data-idx="${e.idx}">Edit</button>
      <button class="muted-del-btn fixed" data-action="del-ex" data-hold="del-ex" data-hold-label="Hold to delete" data-idx="${e.idx}" aria-label="Hold to delete ${esc(e.n)}" title="Hold to delete"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
    </div>
  `).join('');
}

function viewSplits() {
  return `
    <div class="settings-sub-head">
      <button type="button" class="settings-sub-back" data-action="settings-back" aria-label="Back to Settings">‹ Settings</button>
    </div>
    <div class="row" style="margin-top:8px">
      <h2 style="margin:0">Splits</h2>
      <button class="primary sm fixed" data-action="new-split">+ Add Split</button>
    </div>
    <div style="margin-top:10px">
      ${state.sp.map((s, i) => `
        <div class="card split-card">
          <div class="row" style="margin-bottom:8px">
            <b>${esc(s.n)}</b>
            <button class="ghost sm fixed" data-action="edit-split" data-idx="${i}">Edit</button>
            <button class="muted-del-btn fixed" data-action="del-split" data-hold="del-split" data-hold-label="Hold to delete" data-idx="${i}" aria-label="Hold to delete ${esc(s.n)}" title="Hold to delete"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg></button>
          </div>
          ${s.days.map((d) => `<p class="split-day-line"><span class="split-day-prefix">${esc(d.n)}:</span><span class="split-day-exercises">${esc(d.e.join(', '))}</span></p>`).join('')}
        </div>
      `).join('')}
    </div>

    <div class="row" style="margin-top:18px">
      <h2 style="margin:0">Exercise Library</h2>
      <button class="ghost sm fixed" data-action="open-new-ex">+ New</button>
    </div>
    <div class="row" style="margin-top:8px">
      <select data-change="ex-lib-muscle">
        <option value="ALL">All Muscles</option>
        ${MUSCLES.map((m) => `<option value="${m}" ${ui.exLibMuscle === m ? 'selected' : ''}>${m}</option>`).join('')}
      </select>
      ${renderSearchExpand('ex-lib', 'Search exercises...', ui.exLibSearch)}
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
  { name: 'Back', muscles: ['Back'] },
  { name: 'Shoulders', muscles: ['Shoulders'] },
  { name: 'Biceps', muscles: ['Biceps'] },
  { name: 'Triceps', muscles: ['Triceps'] },
  { name: 'Legs', muscles: ['Legs'] },
  { name: 'Core', muscles: ['Core'] }
];
const CHART_COLORS_BASE = ['#38bdf8', '#f97316', '#a855f7', '#ec4899', '#14b8a6', '#eab308', '#fb7185'];
const getChartColors = () => {
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || getActiveAccentHex();
  return [accent, ...CHART_COLORS_BASE];
};

function buildMuscleGroupData(group, mode) {
  const byEx = {};
  state.logs.forEach((l) => {
    const m = getMuscle(l.ex);
    if (!group.muscles.includes(m)) return;
    if (getExKind(l.ex) === 'timed') return;
    const working = l.sets.filter((s) => !isWarmupSet(s) && getSetStages(s).some((st) => (Number(st.r) || 0) > 0));
    if (!working.length) return;
    if (!byEx[l.ex]) byEx[l.ex] = {};
    const existing = byEx[l.ex][l.d] || [];
    byEx[l.ex][l.d] = existing.concat(working);
  });

  const exNames = Object.keys(byEx)
    .sort((a, b) => Object.keys(byEx[b]).length - Object.keys(byEx[a]).length || a.localeCompare(b))
    .slice(0, 8);

  if (!exNames.length) return null;

  const series = exNames.map((exName, idx) => {
    const dates = Object.keys(byEx[exName]).sort();
    const rawPts = dates.map((d) => {
      const sets = byEx[exName][d];
      let topSet = null;
      let max1RM = 0;
      let maxVol = 0;
      sets.forEach((s) => {
        const setVol = calcSetVolumeDisp(s);
        if (setVol > maxVol) maxVol = setVol;
        getSetStages(s).forEach((st) => {
          const wDisp = toDisplayWeight(st.w);
          const r = Number(st.r) || 0;
          if (r <= 0) return;
          const est = calc1RM(wDisp, r);
          if (est > max1RM) max1RM = est;
          if (!topSet || (Number(st.w) || 0) > (Number(topSet.w) || 0) || ((Number(st.w) || 0) === (Number(topSet.w) || 0) && r > (Number(topSet.r) || 0))) {
            topSet = st;
          }
        });
      });
      return {
        date: d,
        topWDisp: topSet ? toDisplayWeight(topSet.w) : 0,
        topReps: topSet ? (Number(topSet.r) || 0) : 0,
        maxVol: Math.round(maxVol * 10) / 10,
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
      } else if (mode === 'vol') {
        val = p.maxVol;
      }
      return { ...p, val };
    });

    const chartColors = getChartColors();
    return { ex: exName, color: chartColors[idx % chartColors.length], pts };
  });

  return { name: group.name, series };
}

function renderMuscleGroupCard(groupData, mode) {
  const u = unitLabel();
  const isCollapsed = Boolean(ui.collapsedGroups?.[groupData.name]);
  const selectedEx = ui.selectedChartEx?.[groupData.name] || '';
  const visibleSeries = groupData.series.filter((s) => !ui.hiddenChartEx[`${groupData.name}:${s.ex}`]);
  const dates = [...new Set(visibleSeries.flatMap((s) => s.pts.map((p) => p.date)))].sort();

  const W = 320, H = 180, padL = 44, padR = 14, padT = 16, padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  let chartInner = '<div class="muted" style="padding:28px 0;text-align:center">No working sets in this group yet.</div>';
  let activeTip = null;

  if (!isCollapsed && visibleSeries.length && dates.length) {
    const scaleSeries = selectedEx ? visibleSeries.filter((s) => s.ex === selectedEx) : visibleSeries;
    const allVals = (scaleSeries.length ? scaleSeries : visibleSeries).flatMap((s) => s.pts.map((p) => p.val));
    let minV = Math.min(...allVals);
    let maxV = Math.max(...allVals);
    if (mode === 'pct') {
      minV = Math.min(0, minV);
      maxV = Math.max(0, maxV);
    }
    if (minV === maxV) {
      const pad = mode === 'pct' ? 10 : mode === 'vol' ? 50 : 5;
      minV = mode === 'pct' ? minV - pad : Math.max(0, minV - pad);
      maxV = maxV + pad;
    } else {
      const margin = (maxV - minV) * 0.14;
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
          const isFocus = !selectedEx || selectedEx === s.ex;
          const lineOpacity = isFocus ? (selectedEx ? 1 : 0.7) : 0.14;
          const dotOpacity = isFocus ? 1 : 0.18;
          const strokeW = selectedEx === s.ex ? 2.8 : 1.8;
          const linePts = s.pts.map((p) => `${X(p.date)},${Y(p.val)}`).join(' ');
          return `
            <g opacity="${dotOpacity}">
              ${s.pts.length > 1 && isFocus ? `<polyline fill="none" stroke="${s.color}" stroke-width="${strokeW}" stroke-linejoin="round" stroke-linecap="round" opacity="${lineOpacity}" points="${linePts}"/>` : ''}
              ${s.pts.map((p) => {
                const cx = X(p.date);
                const cy = Y(p.val);
                const isSel = activeTip && activeTip.ex === s.ex && activeTip.date === p.date;
                const rDot = selectedEx === s.ex ? 5 : 4;
                return `
                  ${isSel ? `<circle cx="${cx}" cy="${cy}" r="8" fill="none" stroke="${s.color}" stroke-width="1.8" opacity="0.8"/>` : ''}
                  <circle cx="${cx}" cy="${cy}" r="${rDot}" fill="${s.color}" stroke="var(--surface)" stroke-width="1.4"/>
                  <circle cx="${cx}" cy="${cy}" r="14" fill="transparent" class="chart-dot-hit" data-action="chart-dot" data-group="${esc(groupData.name)}" data-ex="${esc(s.ex)}" data-date="${esc(p.date)}"/>
                `;
              }).join('')}
            </g>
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
    <div class="card muscle-chart-card is-drilldown" data-action="open-detail" data-detail="muscle-chart" data-group="${esc(groupData.name)}">
      <div class="row" style="margin-bottom:${isCollapsed ? '0' : '8px'};gap:6px">
        <button type="button" class="mg-head-btn ${isCollapsed ? 'is-collapsed' : ''}" data-action="toggle-mg-collapse" data-group="${esc(groupData.name)}">
          <span style="display:flex;align-items:center;gap:8px">
            <b style="font-size:15px">${esc(groupData.name)}</b>
            <span class="muted" style="font-size:12px">${groupData.series.length} exercise${groupData.series.length > 1 ? 's' : ''}</span>
          </span>
          <span class="mg-chevron">▾</span>
        </button>
        <button type="button" class="mg-expand-btn fixed" data-action="open-detail" data-detail="muscle-chart" data-group="${esc(groupData.name)}" aria-label="Expand ${esc(groupData.name)} analytics" title="Expand analytics">↗</button>
      </div>
      ${isCollapsed ? '' : `
        <div class="chart-legend" style="margin-top:0;margin-bottom:8px">
          ${groupData.series.map((s) => {
            const isSelected = selectedEx === s.ex;
            const isDimmed = Boolean(selectedEx && !isSelected);
            return `
              <button class="legend-pill ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}" data-action="select-chart-ex" data-group="${esc(groupData.name)}" data-ex="${esc(s.ex)}">
                <span class="legend-dot" style="background:${s.color}"></span>
                <span>${esc(s.ex)}</span>
              </button>
            `;
          }).join('')}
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
              ${esc(activeTip.date)} · Best: <b>${activeTip.topWDisp} ${u} × ${activeTip.topReps}</b> · e1RM: <b>${activeTip.max1RM} ${u}</b>${mode === 'vol' ? ` · Vol: <b>${activeTip.maxVol}</b>` : mode === 'pct' ? ` (${activeTip.val > 0 ? '+' : ''}${activeTip.val}%)` : ''}
            </div>
          </div>
        ` : ''}
        ${chartInner}
      `}
    </div>
  `;
}

// --- Squad Auth & Firestore Data Model (Email/Password + Spark $0, Offline-First) ---
const SQUAD_SETTINGS_GEAR_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';

const squadAuth = {
  user: null,
  authReady: false,
  unsubscribe: null,
  mode: 'signin', // 'signin' | 'signup'
  email: '',
  password: '',
  displayName: '',
  showPassword: false,
  busy: false,
  error: '',
  notice: '',
  settingsError: '',
  settingsNotice: '',
  // Firestore pointer & squad state (never persisted into IronLog local backup JSON)
  pointerForUid: null,
  pointerLoaded: false,
  pointerLoading: false,
  pointerError: '',
  avatarColor: null,
  profileDraftName: null, // null = untouched (falls back to saved displayName); '' = user cleared input
  profileDraftColor: null,
  confirmLeave: false,
  groupCode: null,
  group: null, // { name, code, createdBy, createdAt }
  createName: '',
  joinCode: '',
  createError: '',
  joinError: '',
  squadBusy: false,
  squadBusyAction: '', // 'create' | 'join' | 'sync' | 'save-profile' | 'leave' | ''
  squadError: '',
  squadNotice: '',
  lastSyncedAt: 0,
  // Low-write cache & offline auto-sync state
  pendingSync: false,
  autoSyncInFlight: false,
  syncEpoch: 0,
  reconnectTimer: null,
  editingHistoryDate: null,
  editingHistorySnapshot: '',
  // Real-time leaderboard state
  membersUnsub: null,
  membersForCode: null, // currently subscribed listener groupCode
  membersCacheCode: null, // groupCode matching cached `members` array (survives tab switches)
  members: [],
  membersLoaded: false,
  membersFromCache: false,
  membersError: '',
  membersErrorCode: '',
  membersProbeTimer: null,
  membersProbeInFlight: false,
  rankMetric: 'volume', // 'volume' | 'streak' | 'prs'
  selectedPREx: ''
};

const SQUAD_CACHE_KEY = 'ironlog_squad_cache_v1';

function loadSquadCache(uid) {
  if (!uid) return null;
  try {
    const raw = localStorage.getItem(SQUAD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.uid !== uid) return null;
    return {
      uid,
      groupCode: parsed.groupCode || null,
      groupName: typeof parsed.groupName === 'string' ? parsed.groupName : '',
      groupCreatedBy: typeof parsed.groupCreatedBy === 'string' ? parsed.groupCreatedBy : '',
      groupCreatedAt: Number(parsed.groupCreatedAt) || 0,
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : '',
      avatarColor: typeof parsed.avatarColor === 'string' ? parsed.avatarColor : '',
      pendingSync: Boolean(parsed.pendingSync),
      lastSyncedAt: Number(parsed.lastSyncedAt) || 0,
      updatedAt: Number(parsed.updatedAt) || 0
    };
  } catch {
    return null;
  }
}

function saveSquadCache() {
  const uid = squadAuth.user?.uid;
  if (!uid) return;
  try {
    localStorage.setItem(SQUAD_CACHE_KEY, JSON.stringify({
      uid,
      groupCode: squadAuth.groupCode || null,
      groupName: squadAuth.group?.name || '',
      groupCreatedBy: squadAuth.group?.createdBy || '',
      groupCreatedAt: Number(squadAuth.group?.createdAt) || 0,
      displayName: squadAuth.user?.displayName || '',
      avatarColor: squadAuth.avatarColor || '',
      pendingSync: Boolean(squadAuth.pendingSync),
      lastSyncedAt: Number(squadAuth.lastSyncedAt) || 0,
      updatedAt: Date.now()
    }));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

function clearSquadCache() {
  try {
    localStorage.removeItem(SQUAD_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function hasLocalWorkouts() {
  return Array.isArray(state?.logs) && state.logs.some((l) => Array.isArray(l?.sets) && l.sets.length > 0);
}

function buildDayLogsFingerprint(dateStr) {
  if (!dateStr || !Array.isArray(state?.logs)) return '[]';
  const rows = state.logs
    .filter((l) => l && l.d === dateStr)
    .map((l) => ({
      ex: l.ex,
      sets: (l.sets || []).map((s) => ({
        t: s.type || '',
        tag: s.tag || '',
        w: Number(s.w) || 0,
        r: Number(s.r) || 0,
        drops: Array.isArray(s.drops) ? s.drops.map((d) => [Number(d.w) || 0, Number(d.r) || 0]) : []
      }))
    }))
    .sort((a, b) => a.ex.localeCompare(b.ex));
  return JSON.stringify(rows);
}

function refreshSquadOfflineNoteDOM() {
  const noteEl = $('#squad-offline-sync-note');
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  const show = !online || squadAuth.pendingSync;
  if (noteEl) {
    noteEl.hidden = !show;
    if (show) {
      noteEl.textContent = !online
        ? 'Offline — will sync when connected'
        : 'Pending sync — will sync when connected';
    }
  }
}

async function triggerSquadAutoSync(reason = 'manual') {
  if (!squadAuth.user || !squadAuth.groupCode) return;
  squadAuth.syncEpoch = (squadAuth.syncEpoch || 0) + 1;
  const myEpoch = squadAuth.syncEpoch;
  const targetCode = squadAuth.groupCode;
  const targetUid = squadAuth.user.uid;
  const fb = getSquadFirebase();
  const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
  if (!fb || !fb.ready || !isOnline) {
    squadAuth.pendingSync = true;
    saveSquadCache();
    refreshSquadOfflineNoteDOM();
    return;
  }
  if (squadAuth.autoSyncInFlight) {
    squadAuth.pendingSync = true;
    saveSquadCache();
    return;
  }
  squadAuth.autoSyncInFlight = true;
  let needsFollowupFlush = false;
  try {
    const profile = { displayName: squadAuth.user.displayName, avatarColor: getSquadAvatarColor() };
    const stats = computeSquadMemberStats(profile);
    const member = await fb.syncMemberStats(targetCode, stats, profile);
    if (squadAuth.user?.uid !== targetUid || squadAuth.groupCode !== targetCode) return;
    squadAuth.lastSyncedAt = member.updatedAt;
    if (squadAuth.syncEpoch === myEpoch) {
      squadAuth.pendingSync = false;
    } else {
      squadAuth.pendingSync = true;
      needsFollowupFlush = true;
    }
    const ownIdx = squadAuth.members.findIndex((m) => m.uid === targetUid);
    if (ownIdx >= 0) squadAuth.members[ownIdx] = member;
    saveSquadCache();
    refreshSquadOfflineNoteDOM();
    if (ui.modal === 'detail' && ui.detail?.type === 'squad-settings') render();
    else if (ui.tab === 'squad') {
      const activeInInput = document.activeElement?.closest?.('#squad-create-form, #squad-join-form, #squad-profile-input, #squad-pr-ex-select');
      if (!activeInInput && reason !== 'sign-in') refreshSquadPanelOnly();
    }
  } catch {
    if (squadAuth.user?.uid !== targetUid || squadAuth.groupCode !== targetCode) return;
    // Silent offline/transient failure: never interrupt workout logging
    squadAuth.pendingSync = true;
    saveSquadCache();
    refreshSquadOfflineNoteDOM();
  } finally {
    squadAuth.autoSyncInFlight = false;
    if (needsFollowupFlush && squadAuth.user?.uid === targetUid && squadAuth.groupCode === targetCode) {
      triggerSquadAutoSync('followup');
    }
  }
}

function flushHistoryEditSyncIfChanged() {
  const dt = squadAuth.editingHistoryDate;
  if (!dt) return;
  const prevSnap = squadAuth.editingHistorySnapshot;
  squadAuth.editingHistoryDate = null;
  squadAuth.editingHistorySnapshot = '';
  if (buildDayLogsFingerprint(dt) !== prevSnap) {
    triggerSquadAutoSync('history-edit');
    markCloudArchiveDriftForDate(dt);
    scheduleCloudCatchupSync('history-edit', dt);
  }
}

function isSquadScreenActive() {
  if (typeof document !== 'undefined' && document.hidden) return false;
  const onSquadTab = ui.tab === 'squad';
  const onSquadModal = ui.modal === 'detail' && (ui.detail?.type === 'squad-settings' || ui.detail?.type === 'squad-friend');
  return Boolean(onSquadTab || onSquadModal);
}

function syncSquadListenerLifecycle() {
  if (squadAuth.user && squadAuth.groupCode && isSquadScreenActive()) {
    ensureSquadMembersListener(squadAuth.groupCode);
  } else {
    stopSquadMembersListener(false);
  }
}

function getSquadFirebase() {
  return window.IronLogFirebase || null;
}

function getSquadInitials(name, email) {
  const src = String(name || email || 'IL').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function getSquadAvatarColor() {
  if (squadAuth.avatarColor) return squadAuth.avatarColor;
  return (getActiveAccentHex() || '#F97316').toUpperCase();
}

function getSquadColorSwatches() {
  const fb = getSquadFirebase();
  const accent = (getActiveAccentHex() || '#F97316').toUpperCase();
  const palette = Array.isArray(fb?.AVATAR_PALETTE)
    ? fb.AVATAR_PALETTE
    : ['#F97316', '#3B82F6', '#10B981', '#8B5CF6', '#EF4444', '#14B8A6', '#EAB308', '#EC4899'];
  const seen = new Set();
  const out = [];
  [accent, ...palette].forEach((hex) => {
    const up = String(hex || '').trim().toUpperCase();
    if (/^#[0-9A-F]{6}$/.test(up) && !seen.has(up)) {
      seen.add(up);
      out.push(up);
    }
  });
  return out;
}

function getSquadDraftColor() {
  return (squadAuth.profileDraftColor || getSquadAvatarColor()).toUpperCase();
}

function getSquadDraftName() {
  if (squadAuth.profileDraftName != null) return squadAuth.profileDraftName;
  return squadAuth.user?.displayName || '';
}

// --- Section 2.1 Stats Calculation Engine (kg-normalized, aligned with IronLog) ---
function getISOWeekKey(dateStr = today()) {
  const safeStr = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? String(dateStr) : today();
  const parts = safeStr.split('-').map(Number);
  const y = parts[0] || 1970;
  const m = parts[1] || 1;
  const dayOfMonth = parts[2] || 1;
  const d = new Date(Date.UTC(y, m - 1, dayOfMonth));
  const isoDay = d.getUTCDay() || 7; // Mon=1 .. Sun=7
  d.setUTCDate(d.getUTCDate() + 4 - isoDay);
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

function normalizeExerciseKey(exName) {
  return String(exName || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function formatExerciseDisplayName(normalizedKey) {
  return toTitleCase(normalizedKey);
}

function calcEpley1RMKg(weightKg, reps) {
  const w = Number(weightKg);
  const r = Math.trunc(Number(reps));
  if (!Number.isFinite(w) || !Number.isFinite(r) || r <= 0 || w <= 0) return 0;
  if (r === 1) return Math.round(w * 10) / 10;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

function isSquadWarmupSet(s) {
  return isWarmupSet(s) || String(s?.tag || '').toUpperCase() === 'W';
}

function isSquadDropSet(s) {
  return isDropSet(s) || String(s?.tag || '').toUpperCase() === 'D';
}

function getSquadSetStages(s) {
  const toFinPos = (v) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const primary = {
    w: toFinPos(s?.w),
    r: parseStoredIntReps(s?.r)
  };
  if (!isSquadDropSet(s) || !Array.isArray(s?.drops)) return [primary];
  const extras = s.drops
    .filter((d) => d && typeof d === 'object')
    .map((d) => ({
      w: toFinPos(d.w ?? d.weight),
      r: parseStoredIntReps(d.r ?? d.reps)
    }));
  return [primary, ...extras];
}

function getEffectiveWeeklyStats(member, currentWeekKey = getISOWeekKey(today())) {
  const isCurrent = member?.weekKey === currentWeekKey;
  const vol = Number(member?.weeklyVolume);
  return {
    weeklyVolume: isCurrent && Number.isFinite(vol) && vol > 0 ? vol : 0,
    weeklySets: isCurrent ? Math.max(0, Math.round(Number(member?.weeklySets) || 0)) : 0,
    weeklyWorkouts: isCurrent ? Math.max(0, Math.round(Number(member?.weeklyWorkouts) || 0)) : 0,
    isStale: !isCurrent
  };
}

function computeSquadMemberStats(profile = {}) {
  const todayStr = today();
  const wkStart = weekStart(todayStr);
  const wkEnd = shiftDays(wkStart, 6);
  const weekKey = getISOWeekKey(todayStr);

  const allDates = new Set();
  const weekDates = new Set();
  let latestDate = '';
  let weeklyVolume = 0;
  let weeklySets = 0;
  const prMap = {};

  (state?.logs || []).forEach((l) => {
    if (!l || typeof l.d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(l.d) || typeof l.ex !== 'string' || !Array.isArray(l.sets) || !l.sets.length) return;
    allDates.add(l.d);
    if (l.d > latestDate) latestDate = l.d;
    const inWeek = l.d >= wkStart && l.d <= wkEnd;
    if (inWeek) weekDates.add(l.d);

    const kind = getExKind(l.ex);
    const normKey = normalizeExerciseKey(l.ex);

    l.sets.forEach((s) => {
      if (!s || typeof s !== 'object') return;
      if (isSquadWarmupSet(s)) return;
      if (inWeek) weeklySets += 1;
      if (kind === 'timed') return;

      getSquadSetStages(s).forEach((st) => {
        if (st.w <= 0 || st.r <= 0) return;
        if (inWeek) weeklyVolume += st.w * st.r;

        if (!normKey) return;
        const e1rm = calcEpley1RMKg(st.w, st.r);
        if (e1rm <= 0) return;
        const prev = prMap[normKey];
        if (!prev || e1rm > prev.e1rm || (e1rm === prev.e1rm && l.d > prev.date)) {
          prMap[normKey] = {
            name: formatExerciseDisplayName(normKey),
            e1rm,
            weight: Math.round(st.w * 100) / 100,
            reps: st.r,
            date: l.d
          };
        }
      });
    });
  });

  const sortedPRs = Object.entries(prMap).sort((a, b) => {
    if (b[1].e1rm !== a[1].e1rm) return b[1].e1rm - a[1].e1rm;
    if (b[1].date !== a[1].date) return b[1].date.localeCompare(a[1].date);
    return a[0].localeCompare(b[0]);
  });
  const topPRs = {};
  sortedPRs.slice(0, 50).forEach(([k, v]) => {
    topPRs[k] = v;
  });

  let lastWorkoutAt = 0;
  if (latestDate) {
    const sess = state?.sessions?.[latestDate];
    if (Number(sess?.completedAt) > 0) lastWorkoutAt = Math.trunc(Number(sess.completedAt));
    else if (Number(sess?.startedAt) > 0) lastWorkoutAt = Math.trunc(Number(sess.startedAt));
    else {
      const parsedMs = new Date(`${latestDate}T12:00:00`).getTime();
      lastWorkoutAt = Number.isFinite(parsedMs) ? Math.trunc(parsedMs) : 0;
    }
  }

  const goal = Math.min(7, Math.max(1, Math.round(Number(detailPrefs?.weeklyGoal) || 1)));
  const currentStreak = Math.max(0, Math.round(Number(computeStreakStats(goal)?.current) || 0));

  return {
    displayName: profile.displayName || squadAuth.user?.displayName || 'Lifter',
    avatarColor: profile.avatarColor || getSquadAvatarColor(),
    weeklyVolume: Math.max(0, Math.round(weeklyVolume * 10) / 10),
    weeklySets: Math.max(0, Math.round(weeklySets)),
    weeklyWorkouts: weekDates.size,
    currentStreak,
    totalWorkouts: allDates.size,
    topPRs,
    weekKey,
    lastWorkoutAt
  };
}

function formatSquadWeightKg(kg, decimals = 1) {
  const val = toDisplayWeight(kg);
  const rounded = decimals === 0 ? Math.round(val) : Math.round(val * 10) / 10;
  return `${decimals === 0 ? rounded.toLocaleString() : rounded.toFixed(1)} ${unitLabel()}`;
}

function formatSquadDeltaKg(myKg, friendKg) {
  const rawDiff = Math.round((toDisplayWeight(myKg) - toDisplayWeight(friendKg)) * 10) / 10;
  const diffDisp = rawDiff === 0 ? 0 : rawDiff;
  const sign = diffDisp > 0 ? '+' : '';
  return { text: `${sign}${diffDisp.toFixed(1)} ${unitLabel()}`, diff: diffDisp };
}

// --- Section 3 Leaderboard Ranking & Comparison Helpers ---
function formatRelativeTrained(lastWorkoutAt, nowMs = Date.now()) {
  const ts = Number(lastWorkoutAt) || 0;
  if (ts <= 0) return 'No workouts yet';
  const diffMs = Math.max(0, nowMs - ts);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays >= 1) return `Last trained: ${diffDays}d ago`;
  if (diffHours >= 1) return `Last trained: ${diffHours}h ago`;
  return 'Last trained: Today';
}

function formatLastSynced(ts, nowMs = Date.now()) {
  const v = Number(ts) || 0;
  if (v <= 0) return 'Not synced yet';
  const diffSec = Math.floor(Math.max(0, nowMs - v) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec >= 86400) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getSquadPRExercises(members) {
  const counts = {};
  (members || []).forEach((m) => {
    const prs = m?.topPRs && typeof m.topPRs === 'object' ? m.topPRs : {};
    Object.entries(prs).forEach(([key, pr]) => {
      if (!pr || !(Number(pr.e1rm) > 0)) return;
      if (!counts[key]) counts[key] = { key, name: pr.name || toTitleCase(key), count: 0 };
      counts[key].count += 1;
    });
  });
  return Object.values(counts).sort((a, b) => {
    const aShared = a.count >= 2 ? 1 : 0;
    const bShared = b.count >= 2 ? 1 : 0;
    if (bShared !== aShared) return bShared - aShared;
    return a.name.localeCompare(b.name);
  });
}

function rankSquadMembers(members, metric, prKey = '', currentWeekKey = getISOWeekKey(today())) {
  const list = Array.isArray(members) ? members : [];
  if (metric === 'prs') {
    const withPR = [];
    const withoutPR = [];
    list.forEach((m) => {
      const pr = prKey ? m?.topPRs?.[prKey] : null;
      const eff = getEffectiveWeeklyStats(m, currentWeekKey);
      if (pr && Number(pr.e1rm) > 0) {
        withPR.push({ member: m, eff, pr, value: Number(pr.e1rm) || 0 });
      } else {
        withoutPR.push({ member: m, eff, pr: null, rank: null, value: 0 });
      }
    });
    withPR.sort((a, b) => {
      if (b.pr.e1rm !== a.pr.e1rm) return b.pr.e1rm - a.pr.e1rm;
      if (b.pr.weight !== a.pr.weight) return b.pr.weight - a.pr.weight;
      if (a.pr.date !== b.pr.date) return String(a.pr.date).localeCompare(String(b.pr.date));
      return String(a.member.displayName).localeCompare(String(b.member.displayName));
    });
    withoutPR.sort((a, b) => String(a.member.displayName).localeCompare(String(b.member.displayName)));
    return {
      ranked: withPR.map((item, idx) => ({ ...item, rank: idx + 1 })),
      unranked: withoutPR
    };
  }

  const enriched = list.map((m) => {
    const eff = getEffectiveWeeklyStats(m, currentWeekKey);
    const value = metric === 'streak' ? (Number(m?.currentStreak) || 0) : eff.weeklyVolume;
    return { member: m, eff, pr: null, value };
  });
  enriched.sort((a, b) => {
    if (metric === 'streak') {
      if (b.member.currentStreak !== a.member.currentStreak) return b.member.currentStreak - a.member.currentStreak;
      if (b.eff.weeklyWorkouts !== a.eff.weeklyWorkouts) return b.eff.weeklyWorkouts - a.eff.weeklyWorkouts;
      if (b.member.totalWorkouts !== a.member.totalWorkouts) return b.member.totalWorkouts - a.member.totalWorkouts;
    } else {
      if (b.eff.weeklyVolume !== a.eff.weeklyVolume) return b.eff.weeklyVolume - a.eff.weeklyVolume;
      if (b.eff.weeklySets !== a.eff.weeklySets) return b.eff.weeklySets - a.eff.weeklySets;
      if (b.eff.weeklyWorkouts !== a.eff.weeklyWorkouts) return b.eff.weeklyWorkouts - a.eff.weeklyWorkouts;
    }
    return String(a.member.displayName).localeCompare(String(b.member.displayName));
  });
  return {
    ranked: enriched.map((item, idx) => ({ ...item, rank: idx + 1 })),
    unranked: []
  };
}

function computeHeadToHead(myMember, friendMember, currentWeekKey = getISOWeekKey(today())) {
  const myEff = getEffectiveWeeklyStats(myMember, currentWeekKey);
  const frEff = getEffectiveWeeklyStats(friendMember, currentWeekKey);
  const cmp = (a, b) => (a > b ? 'me' : b > a ? 'friend' : 'tie');
  const metrics = [
    { key: 'weeklyVolume', label: 'Weekly Volume', kind: 'weight0', me: myEff.weeklyVolume, friend: frEff.weeklyVolume, leader: cmp(myEff.weeklyVolume, frEff.weeklyVolume) },
    { key: 'weeklySets', label: 'Weekly Sets', kind: 'int', me: myEff.weeklySets, friend: frEff.weeklySets, leader: cmp(myEff.weeklySets, frEff.weeklySets) },
    { key: 'weeklyWorkouts', label: 'Weekly Workouts', kind: 'int', me: myEff.weeklyWorkouts, friend: frEff.weeklyWorkouts, leader: cmp(myEff.weeklyWorkouts, frEff.weeklyWorkouts) },
    { key: 'currentStreak', label: 'Current Streak', kind: 'weeks', me: Number(myMember?.currentStreak) || 0, friend: Number(friendMember?.currentStreak) || 0, leader: cmp(Number(myMember?.currentStreak) || 0, Number(friendMember?.currentStreak) || 0) },
    { key: 'totalWorkouts', label: 'Total Workouts', kind: 'int', me: Number(myMember?.totalWorkouts) || 0, friend: Number(friendMember?.totalWorkouts) || 0, leader: cmp(Number(myMember?.totalWorkouts) || 0, Number(friendMember?.totalWorkouts) || 0) }
  ];

  const myPRs = myMember?.topPRs || {};
  const frPRs = friendMember?.topPRs || {};
  const sharedPRs = [];
  Object.keys(myPRs).forEach((key) => {
    const a = myPRs[key];
    const b = frPRs[key];
    if (!a || !b || !(a.e1rm > 0) || !(b.e1rm > 0)) return;
    sharedPRs.push({
      key,
      name: a.name || b.name || toTitleCase(key),
      me: a,
      friend: b,
      deltaKg: Math.round((a.e1rm - b.e1rm) * 10) / 10
    });
  });
  sharedPRs.sort((a, b) => {
    const topDiff = Math.max(b.me.e1rm, b.friend.e1rm) - Math.max(a.me.e1rm, a.friend.e1rm);
    if (topDiff !== 0) return topDiff;
    return a.name.localeCompare(b.name);
  });

  return { metrics, sharedPRs };
}

function getEffectiveSquadMembers() {
  const uid = squadAuth.user?.uid;
  const list = [...(squadAuth.members || [])];
  if (uid) {
    const idx = list.findIndex((m) => m.uid === uid);
    if (idx < 0 || squadAuth.pendingSync) {
      const localStats = computeSquadMemberStats({ displayName: squadAuth.user.displayName, avatarColor: getSquadAvatarColor() });
      const selfEntry = { uid, ...localStats, updatedAt: squadAuth.lastSyncedAt || 0 };
      if (idx < 0) list.push(selfEntry);
      else list[idx] = selfEntry;
    }
  }
  return list;
}

function getSquadConnState() {
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  if (!online || squadAuth.membersError) return 'offline';
  if (squadAuth.membersLoaded && !squadAuth.membersFromCache) return 'live';
  return 'connecting';
}

function isSquadLive() {
  return getSquadConnState() === 'live';
}

function refreshSquadPanelOnly() {
  const root = $('#squad-root');
  if (root && ui.tab === 'squad') {
    root.innerHTML = viewSquadContent();
  }
}

function clearSquadProbeTimer() {
  if (squadAuth.membersProbeTimer) {
    clearTimeout(squadAuth.membersProbeTimer);
    squadAuth.membersProbeTimer = null;
  }
}

function refreshSquadLivePillDOM() {
  const connState = getSquadConnState();
  const connLabel = connState === 'live' ? 'Live' : connState === 'connecting' ? 'Connecting' : 'Offline';
  const connCls = connState === 'live' ? '' : connState === 'connecting' ? 'is-connecting' : 'is-offline';
  document.querySelectorAll('#squad-root .squad-live-pill').forEach((el) => {
    el.classList.remove('is-offline', 'is-connecting');
    if (connCls) el.classList.add(connCls);
    el.innerHTML = `<span class="squad-live-dot" aria-hidden="true"></span>${connLabel}`;
  });
}

function scheduleSquadServerProbe(code) {
  clearSquadProbeTimer();
  const fb = getSquadFirebase();
  const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
  if (!fb || !fb.ready || !fb.fetchGroupMembersFromServer || !isOnline || !code) return;
  squadAuth.membersProbeTimer = setTimeout(async () => {
    squadAuth.membersProbeTimer = null;
    if (!isSquadScreenActive() || squadAuth.groupCode !== code || !squadAuth.user) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (getSquadConnState() !== 'connecting' || squadAuth.membersProbeInFlight) return;

    squadAuth.membersProbeInFlight = true;
    try {
      const members = await fb.fetchGroupMembersFromServer(code);
      if (squadAuth.groupCode !== code || !squadAuth.user) return;
      squadAuth.members = members;
      squadAuth.membersLoaded = true;
      squadAuth.membersFromCache = false;
      squadAuth.membersError = '';
      squadAuth.membersErrorCode = '';
      const me = members.find((m) => m.uid === squadAuth.user?.uid);
      if (me?.updatedAt > squadAuth.lastSyncedAt) {
        squadAuth.lastSyncedAt = me.updatedAt;
        saveSquadCache();
      }
      refreshSquadLivePillDOM();
      if (ui.modal === 'detail' && (ui.detail?.type === 'squad-friend' || ui.detail?.type === 'squad-settings')) {
        const activeInSettings = document.activeElement?.closest?.('#squad-profile-form');
        if (!activeInSettings) render();
      } else if (ui.tab === 'squad') {
        const activeInInput = document.activeElement?.closest?.('#squad-create-form, #squad-join-form, #squad-profile-input, #squad-pr-ex-select');
        if (!activeInInput) refreshSquadPanelOnly();
      }
    } catch (err) {
      if (squadAuth.groupCode !== code || !squadAuth.user) return;
      console.error('Squad server probe error:', err?.code, err?.message);
      squadAuth.membersErrorCode = String(err?.code || err?.message || 'probe-failed').slice(0, 48);
      squadAuth.membersError = fb.mapFirestoreError ? fb.mapFirestoreError(err) : 'Live updates paused.';
      squadAuth.membersFromCache = true;
      refreshSquadLivePillDOM();
      if (ui.modal === 'detail' && ui.detail?.type === 'squad-settings') render();
      else if (ui.tab === 'squad') refreshSquadPanelOnly();
    } finally {
      squadAuth.membersProbeInFlight = false;
    }
  }, 5000);
}

function stopSquadMembersListener(clearMembers = true) {
  clearSquadProbeTimer();
  if (squadAuth.membersUnsub) {
    try { squadAuth.membersUnsub(); } catch { /* ignore */ }
    squadAuth.membersUnsub = null;
  }
  squadAuth.membersForCode = null;
  if (clearMembers) {
    squadAuth.membersCacheCode = null;
    squadAuth.members = [];
    squadAuth.membersLoaded = false;
    squadAuth.membersFromCache = false;
    squadAuth.membersError = '';
    squadAuth.membersErrorCode = '';
  }
}

function ensureSquadMembersListener(code) {
  const fb = getSquadFirebase();
  if (!fb || !fb.ready || !fb.subscribeGroupMembers || !squadAuth.user || !code) return;
  if (!isSquadScreenActive()) return;
  if (squadAuth.membersUnsub && squadAuth.membersForCode === code) {
    if (getSquadConnState() === 'connecting' && !squadAuth.membersProbeTimer) {
      scheduleSquadServerProbe(code);
    }
    return;
  }
  const switchingGroup = squadAuth.membersCacheCode !== code;
  stopSquadMembersListener(switchingGroup);
  squadAuth.membersForCode = code;
  squadAuth.membersCacheCode = code;
  try {
    squadAuth.membersUnsub = fb.subscribeGroupMembers(
      code,
      (members, fromCache) => {
        if (squadAuth.groupCode !== code) return;
        squadAuth.members = members;
        squadAuth.membersLoaded = true;
        squadAuth.membersFromCache = Boolean(fromCache);
        squadAuth.membersError = '';
        squadAuth.membersErrorCode = '';
        if (!fromCache) {
          clearSquadProbeTimer();
        } else {
          scheduleSquadServerProbe(code);
        }
        const me = members.find((m) => m.uid === squadAuth.user?.uid);
        if (me?.updatedAt > squadAuth.lastSyncedAt) {
          squadAuth.lastSyncedAt = me.updatedAt;
          saveSquadCache();
        }
        if (ui.modal === 'detail' && (ui.detail?.type === 'squad-friend' || ui.detail?.type === 'squad-settings')) {
          const activeInSettings = document.activeElement?.closest?.('#squad-profile-form');
          if (!activeInSettings) render();
        } else if (ui.tab === 'squad') {
          const activeInInput = document.activeElement?.closest?.('#squad-create-form, #squad-join-form, #squad-profile-input, #squad-pr-ex-select');
          if (!activeInInput) refreshSquadPanelOnly();
        }
      },
      (err) => {
        if (squadAuth.groupCode !== code) return;
        clearSquadProbeTimer();
        console.error('Squad listener error:', err?.code, err?.message);
        squadAuth.membersErrorCode = String(err?.code || err?.message || 'listener-error').slice(0, 48);
        squadAuth.membersError = fb.mapFirestoreError ? fb.mapFirestoreError(err) : 'Live updates paused.';
        squadAuth.membersFromCache = true;
        refreshSquadLivePillDOM();
        if (ui.modal === 'detail' && ui.detail?.type === 'squad-settings') render();
        else if (ui.tab === 'squad') refreshSquadPanelOnly();
      }
    );
    scheduleSquadServerProbe(code);
  } catch (err) {
    clearSquadProbeTimer();
    squadAuth.membersErrorCode = String(err?.code || err?.message || 'subscribe-failed').slice(0, 48);
    squadAuth.membersError = fb.mapFirestoreError ? fb.mapFirestoreError(err) : 'Live updates unavailable.';
    squadAuth.membersFromCache = true;
    refreshSquadLivePillDOM();
  }
}

function resetSquadGroupState() {
  stopSquadMembersListener(true);
  if (squadAuth.reconnectTimer) {
    clearTimeout(squadAuth.reconnectTimer);
    squadAuth.reconnectTimer = null;
  }
  squadAuth.pointerForUid = null;
  squadAuth.pointerLoaded = false;
  squadAuth.pointerLoading = false;
  squadAuth.pointerError = '';
  squadAuth.avatarColor = null;
  squadAuth.profileDraftName = null;
  squadAuth.profileDraftColor = null;
  squadAuth.confirmLeave = false;
  squadAuth.groupCode = null;
  squadAuth.group = null;
  squadAuth.createError = '';
  squadAuth.joinError = '';
  squadAuth.squadError = '';
  squadAuth.squadNotice = '';
  squadAuth.settingsError = '';
  squadAuth.settingsNotice = '';
  squadAuth.lastSyncedAt = 0;
  squadAuth.pendingSync = false;
  squadAuth.editingHistoryDate = null;
  squadAuth.editingHistorySnapshot = '';
  squadAuth.selectedPREx = '';
}

function hydrateSquadFromCache(user) {
  const cached = loadSquadCache(user?.uid);
  if (!cached) return false;
  if (cached.avatarColor) {
    squadAuth.avatarColor = cached.avatarColor;
    squadAuth.profileDraftColor = cached.avatarColor;
  }
  if (cached.displayName) {
    squadAuth.user = { ...squadAuth.user, displayName: cached.displayName };
    squadAuth.profileDraftName = cached.displayName;
  }
  if (cached.groupCode) {
    squadAuth.groupCode = cached.groupCode;
    squadAuth.group = {
      name: cached.groupName || cached.groupCode,
      code: cached.groupCode,
      createdBy: cached.groupCreatedBy || '',
      createdAt: cached.groupCreatedAt || 0
    };
  }
  squadAuth.pendingSync = Boolean(cached.pendingSync);
  squadAuth.lastSyncedAt = Number(cached.lastSyncedAt) || 0;
  squadAuth.pointerLoaded = true;
  return true;
}

async function loadSquadPointer(user, force = false) {
  const fb = getSquadFirebase();
  if (!fb || !fb.ready || !user || squadAuth.pointerLoading) return;
  if (!force && squadAuth.pointerForUid === user.uid && squadAuth.pointerLoaded) return;

  const hadCache = hydrateSquadFromCache(user);
  if (hadCache) syncSquadListenerLifecycle();
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    squadAuth.pointerForUid = user.uid;
    squadAuth.pointerLoaded = true;
    squadAuth.pointerError = hadCache ? '' : 'Offline — connect to load or join a squad.';
    if (ui.tab === 'squad') refreshSquadPanelOnly();
    return;
  }

  squadAuth.pointerLoading = true;
  squadAuth.pointerError = '';
  squadAuth.pointerForUid = user.uid;
  if (!hadCache && ui.tab === 'squad') {
    const activeInForm = document.activeElement?.closest?.('#squad-create-form, #squad-join-form, #squad-profile-input');
    if (!activeInForm) refreshSquadPanelOnly();
  }

  try {
    const pointer = await fb.getUserPointer(user.uid);
    if (squadAuth.user?.uid !== user.uid) return;
    const defaultAccent = (getActiveAccentHex() || '#F97316').toUpperCase();
    squadAuth.avatarColor = pointer?.avatarColor || squadAuth.avatarColor || defaultAccent;
    squadAuth.profileDraftColor = squadAuth.avatarColor;
    if (pointer?.displayName) {
      squadAuth.user = { ...squadAuth.user, displayName: pointer.displayName };
      squadAuth.profileDraftName = pointer.displayName;
    } else if (!squadAuth.profileDraftName) {
      squadAuth.profileDraftName = user.displayName || '';
    }
    if (pointer?.groupCode) {
      const group = await fb.getGroup(pointer.groupCode);
      if (squadAuth.user?.uid !== user.uid) return;
      if (group) {
        squadAuth.groupCode = group.code;
        squadAuth.group = group;
        squadAuth.squadNotice = '';
        saveSquadCache();
        syncSquadListenerLifecycle();
        // On sign-in/restore, sync fresh stats once if the user has local workouts (or pending offline sync)
        if (hasLocalWorkouts() || squadAuth.pendingSync) {
          triggerSquadAutoSync('sign-in');
        }
      } else {
        stopSquadMembersListener(true);
        squadAuth.groupCode = null;
        squadAuth.group = null;
        squadAuth.pendingSync = false;
        squadAuth.squadNotice = 'Your previous squad is no longer available. Create or join a squad below.';
        saveSquadCache();
      }
    } else {
      stopSquadMembersListener(true);
      squadAuth.groupCode = null;
      squadAuth.group = null;
      squadAuth.pendingSync = false;
      saveSquadCache();
    }
    squadAuth.pointerLoaded = true;
  } catch (err) {
    if (squadAuth.user?.uid !== user.uid) return;
    // Keep cached squad intact if offline; show quiet indicator instead of breaking local use
    if (!hadCache) {
      squadAuth.pointerError = fb.mapFirestoreError ? fb.mapFirestoreError(err) : 'Could not load squad status.';
    }
    squadAuth.pointerLoaded = true;
  } finally {
    if (squadAuth.pointerForUid === user.uid) {
      squadAuth.pointerLoading = false;
    }
    if (ui.modal === 'detail' && ui.detail?.type === 'squad-settings') render();
    else if (ui.tab === 'squad') {
      const activeInForm = document.activeElement?.closest?.('#squad-create-form, #squad-join-form, #squad-profile-input');
      if (!activeInForm) refreshSquadPanelOnly();
    }
  }
}

function initSquadAuth() {
  const fb = getSquadFirebase();
  if (!fb) {
    squadAuth.authReady = true;
    return;
  }
  if (squadAuth.unsubscribe) {
    squadAuth.unsubscribe();
    squadAuth.unsubscribe = null;
  }
  squadAuth.unsubscribe = fb.onAuthChange((user) => {
    const wasReady = squadAuth.authReady;
    const prevUid = squadAuth.user?.uid || null;
    const nextUid = user?.uid || null;
    squadAuth.user = user;
    squadAuth.authReady = true;

    if (!user) {
      if (prevUid) clearSquadCache();
      resetSquadGroupState();
      resetCloudBackupSessionState();
    } else if (prevUid !== nextUid) {
      resetSquadGroupState();
      ensureCloudBackupStateForUid(nextUid);
      loadSquadPointer(user);
      scheduleEmptyDataWipeGuard(user);
    }

    if (ui.modal === 'detail' && ui.detail?.type === 'squad-settings') {
      if (!user) closeModalSmooth();
      else render();
    } else if (ui.tab === 'squad' && (!wasReady || prevUid !== nextUid)) {
      const activeInForm = document.activeElement?.closest?.('#squad-auth-form');
      if (!activeInForm || prevUid !== nextUid) {
        refreshSquadPanelOnly();
      }
    }
  });
  const syncOnlineBadges = () => {
    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    document.querySelectorAll('#squad-root .squad-status-pill, .detail-modal .squad-status-pill').forEach((el) => {
      el.classList.toggle('is-offline', !isOnline);
      const isSignedInPill = el.textContent.includes('Signed in');
      const label = isSignedInPill
        ? (isOnline ? 'Signed in · Online' : 'Signed in · Offline')
        : (isOnline ? 'Online' : 'Offline');
      el.innerHTML = `<span class="squad-status-dot" aria-hidden="true"></span>${label}`;
    });
    refreshSquadLivePillDOM();
    refreshSquadOfflineNoteDOM();
    if (isOnline && squadAuth.membersError && squadAuth.user && squadAuth.groupCode && isSquadScreenActive()) {
      squadAuth.membersError = '';
      squadAuth.membersErrorCode = '';
      stopSquadMembersListener(false);
    }
    if (isOnline && squadAuth.pendingSync && squadAuth.user && squadAuth.groupCode) {
      clearTimeout(squadAuth.reconnectTimer);
      squadAuth.reconnectTimer = setTimeout(() => {
        squadAuth.reconnectTimer = null;
        triggerSquadAutoSync('reconnect');
      }, 800);
    }
    if (isOnline && squadAuth.user && squadAuth.pointerError && !squadAuth.pointerLoading) {
      loadSquadPointer(squadAuth.user, true);
    }
    if (isOnline) {
      syncSquadListenerLifecycle();
      if (isSquadScreenActive() && getSquadConnState() === 'connecting' && squadAuth.groupCode) {
        scheduleSquadServerProbe(squadAuth.groupCode);
      }
      refreshSquadLivePillDOM();
    }
  };
  window.addEventListener('online', syncOnlineBadges);
  window.addEventListener('offline', syncOnlineBadges);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      flushHistoryEditSyncIfChanged();
      stopSquadMembersListener(false);
    } else {
      if (navigator.onLine !== false && squadAuth.membersError && squadAuth.groupCode) {
        squadAuth.membersError = '';
        squadAuth.membersErrorCode = '';
      }
      syncSquadListenerLifecycle();
      if (navigator.onLine !== false && isSquadScreenActive() && getSquadConnState() === 'connecting' && squadAuth.groupCode) {
        scheduleSquadServerProbe(squadAuth.groupCode);
      }
      refreshSquadLivePillDOM();
      if (navigator.onLine !== false && squadAuth.pendingSync && squadAuth.user && squadAuth.groupCode) {
        triggerSquadAutoSync('resume');
      }
    }
  });
  window.addEventListener('beforeunload', () => {
    stopSquadMembersListener(false);
  });
}

function viewSquadAuthCard() {
  const isSignup = squadAuth.mode === 'signup';
  const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
  const fb = getSquadFirebase();
  const sdkUnavailable = !fb || !fb.ready;
  return `
    <div class="card squad-card">
      <div class="squad-card-head">
        <div class="row" style="align-items:center">
          <div class="squad-card-title">Friends Leaderboard</div>
          <span class="squad-status-pill ${isOnline ? '' : 'is-offline'}"><span class="squad-status-dot" aria-hidden="true"></span>${isOnline ? 'Online' : 'Offline'}</span>
        </div>
        <p class="muted">Compare weekly volume, streaks, and PRs live with your gym squad</p>
      </div>

      <div class="squad-seg" role="tablist" aria-label="Authentication mode">
        <button type="button" role="tab" aria-selected="${!isSignup}" class="squad-seg-btn ${!isSignup ? 'active' : ''}" data-action="squad-auth-mode" data-mode="signin" ${squadAuth.busy ? 'disabled' : ''}>Sign In</button>
        <button type="button" role="tab" aria-selected="${isSignup}" class="squad-seg-btn ${isSignup ? 'active' : ''}" data-action="squad-auth-mode" data-mode="signup" ${squadAuth.busy ? 'disabled' : ''}>Create Account</button>
      </div>

      <form id="squad-auth-form" class="squad-form" novalidate>
        ${isSignup ? `
          <div class="squad-field">
            <label for="squad-display-name">Display Name (optional)</label>
            <input id="squad-display-name" type="text" maxlength="30" autocomplete="name" placeholder="Defaults to email prefix" value="${esc(squadAuth.displayName)}" ${squadAuth.busy ? 'disabled' : ''}>
            <span class="squad-field-hint">Max 30 characters. Leave blank to use your email prefix.</span>
          </div>
        ` : ''}

        <div class="squad-field">
          <label for="squad-email">Email</label>
          <input id="squad-email" type="email" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="email" placeholder="you@example.com" value="${esc(squadAuth.email)}" ${squadAuth.busy ? 'disabled' : ''}>
        </div>

        <div class="squad-field">
          <label for="squad-password">Password</label>
          <div class="squad-pw-wrap">
            <input id="squad-password" type="${squadAuth.showPassword ? 'text' : 'password'}" autocomplete="${isSignup ? 'new-password' : 'current-password'}" placeholder="${isSignup ? 'At least 6 characters' : 'Enter password'}" value="${esc(squadAuth.password)}" ${squadAuth.busy ? 'disabled' : ''}>
            <button type="button" class="squad-pw-toggle" data-action="squad-toggle-pw" aria-label="${squadAuth.showPassword ? 'Hide password' : 'Show password'}">${squadAuth.showPassword ? 'Hide' : 'Show'}</button>
          </div>
        </div>

        ${sdkUnavailable ? `<div class="squad-alert is-error" role="alert">Cloud sign-in is unavailable right now. Local workout logging still works normally.</div>` : ''}
        <div id="squad-auth-feedback">${squadAuth.error ? `<div class="squad-alert is-error" role="alert">${esc(squadAuth.error)}</div>` : squadAuth.notice ? `<div class="squad-alert is-notice" role="status">${esc(squadAuth.notice)}</div>` : ''}</div>

        <button type="submit" class="primary squad-submit-btn" ${squadAuth.busy || sdkUnavailable ? 'disabled' : ''}>
          ${squadAuth.busy ? `<span class="squad-btn-inner"><span class="squad-spinner" aria-hidden="true"></span>${isSignup ? 'Creating Account...' : 'Signing In...'}</span>` : (isSignup ? 'Create Account' : 'Sign In')}
        </button>

        ${!isSignup ? `
          <div class="squad-auth-foot">
            <button type="button" class="squad-link-btn" data-action="squad-forgot-pw" ${squadAuth.busy || sdkUnavailable ? 'disabled' : ''}>Forgot Password?</button>
          </div>
        ` : ''}
      </form>

      <div class="squad-local-note">Offline-first: local workout logging, PRs, and backups always work signed out.</div>
    </div>
  `;
}

function renderSquadSwatchRow(selectedHex, disabled = false) {
  const sel = String(selectedHex || '').toUpperCase();
  return `
    <div class="squad-swatch-row" role="group" aria-label="Avatar color">
      ${getSquadColorSwatches().map((hex) => `
        <button type="button" class="squad-swatch ${sel === hex ? 'is-selected' : ''}" data-action="squad-pick-color" data-hex="${hex}" style="--swatch:${hex}" aria-label="Avatar color ${hex}" aria-pressed="${sel === hex}" ${disabled ? 'disabled' : ''}></button>
      `).join('')}
    </div>
  `;
}

function formatSquadMetricValue(item, metric) {
  if (metric === 'streak') return `${item.member.currentStreak}w`;
  if (metric === 'prs') {
    return item.pr ? formatSquadWeightKg(item.pr.e1rm, 1) : '—';
  }
  return formatSquadWeightKg(item.eff.weeklyVolume, 0);
}

function viewSquadPodium(ranked, metric) {
  if (!ranked.length) return '';
  const top = ranked.slice(0, 3);
  const medalMeta = {
    1: { cls: 'is-gold', label: '#1' },
    2: { cls: 'is-silver', label: '#2' },
    3: { cls: 'is-bronze', label: '#3' }
  };
  const ordered = top.length === 3 ? [top[1], top[0], top[2]] : top;
  const colsCls = top.length === 1 ? 'is-one' : top.length === 2 ? 'is-two' : 'is-three';

  return `
    <div class="squad-podium ${colsCls}">
      ${ordered.map((item) => {
        const m = item.member;
        const meta = medalMeta[item.rank];
        const isMe = m.uid === squadAuth.user?.uid;
        const initials = getSquadInitials(m.displayName, m.uid);
        const fg = getContrastColor(m.avatarColor);
        const tagOpen = isMe
          ? `<div class="squad-podium-card ${meta.cls} is-me">`
          : `<button type="button" class="squad-podium-card ${meta.cls}" data-action="open-detail" data-detail="squad-friend" data-uid="${esc(m.uid)}" aria-label="Compare with ${esc(m.displayName)}">`;
        const tagClose = isMe ? '</div>' : '</button>';
        return `
          ${tagOpen}
            <span class="squad-medal-badge num">${meta.label}</span>
            <div class="squad-podium-avatar" style="background:${esc(m.avatarColor)};color:${esc(fg)}" aria-hidden="true">${esc(initials)}</div>
            <div class="squad-podium-name">${esc(m.displayName)}</div>
            <div class="squad-podium-val num">${esc(formatSquadMetricValue(item, metric))}</div>
          ${tagClose}
        `;
      }).join('')}
    </div>
  `;
}

function viewSquadLeaderboard() {
  const user = squadAuth.user;
  const group = squadAuth.group;
  const connState = getSquadConnState();
  const connLabel = connState === 'live' ? 'Live' : connState === 'connecting' ? 'Connecting' : 'Offline';
  const connCls = connState === 'live' ? '' : connState === 'connecting' ? 'is-connecting' : 'is-offline';
  const metric = squadAuth.rankMetric || 'volume';
  const curWk = getISOWeekKey(today());
  const members = getEffectiveSquadMembers();
  const prExercises = getSquadPRExercises(members);

  let selectedPRKey = squadAuth.selectedPREx;
  if (metric === 'prs' && prExercises.length && !prExercises.some((x) => x.key === selectedPRKey)) {
    selectedPRKey = prExercises[0].key;
    squadAuth.selectedPREx = selectedPRKey;
  }

  const { ranked, unranked } = rankSquadMembers(members, metric, selectedPRKey, curWk);
  const allRows = [...ranked, ...unranked];

  const sharedEx = prExercises.filter((x) => x.count >= 2);
  const singleEx = prExercises.filter((x) => x.count < 2);

  return `
    <div class="card squad-lb-header">
      <div class="row" style="align-items:center;gap:10px">
        <div class="squad-lb-title-wrap">
          <div class="squad-lb-title">${esc(group.name)}</div>
          <div class="squad-lb-meta-row">
            <span class="squad-live-pill ${connCls}"><span class="squad-live-dot" aria-hidden="true"></span>${connLabel}</span>
            <span class="muted num" style="font-size:11.5px">${members.length} ${members.length === 1 ? 'member' : 'members'} · ${esc(curWk)}</span>
          </div>
        </div>
        <button type="button" class="squad-code-chip num fixed" data-action="squad-copy-code" title="Copy invite code" aria-label="Copy invite code ${esc(group.code)}">${esc(group.code)}</button>
        <button type="button" class="icon-btn ghost squad-gear-btn fixed" data-action="open-detail" data-detail="squad-settings" aria-label="Squad settings" title="Squad settings">${SQUAD_SETTINGS_GEAR_SVG}</button>
      </div>
      <div id="squad-offline-sync-note" class="squad-offline-note" ${(typeof navigator !== 'undefined' && navigator.onLine === false) || squadAuth.pendingSync ? '' : 'hidden'}>${(typeof navigator !== 'undefined' && navigator.onLine === false) ? 'Offline — will sync when connected' : 'Pending sync — will sync when connected'}</div>
      ${squadAuth.membersError ? `<div class="squad-alert is-error" role="alert" style="margin-top:8px">${esc(squadAuth.membersError)}</div>` : ''}
      ${squadAuth.squadError ? `<div class="squad-alert is-error" role="alert" style="margin-top:8px">${esc(squadAuth.squadError)}</div>` : ''}
      ${squadAuth.squadNotice ? `<div class="squad-alert is-notice" role="status" style="margin-top:8px">${esc(squadAuth.squadNotice)}</div>` : ''}
    </div>

    <div class="squad-seg is-3" role="tablist" aria-label="Leaderboard ranking metric" style="margin-bottom:12px">
      <button type="button" role="tab" aria-selected="${metric === 'volume'}" class="squad-seg-btn ${metric === 'volume' ? 'active' : ''}" data-action="squad-rank-metric" data-metric="volume">Weekly Volume</button>
      <button type="button" role="tab" aria-selected="${metric === 'streak'}" class="squad-seg-btn ${metric === 'streak' ? 'active' : ''}" data-action="squad-rank-metric" data-metric="streak">Streak</button>
      <button type="button" role="tab" aria-selected="${metric === 'prs'}" class="squad-seg-btn ${metric === 'prs' ? 'active' : ''}" data-action="squad-rank-metric" data-metric="prs">PRs</button>
    </div>

    ${metric === 'prs' ? `
      <div class="card squad-pr-picker-card">
        ${prExercises.length ? `
          <label class="squad-field-lbl" for="squad-pr-ex-select">Exercise (Est. 1RM · ${unitLabel()})</label>
          <select id="squad-pr-ex-select" style="width:100%;margin-top:6px">
            ${sharedEx.length ? `<optgroup label="Shared (2+ members)">${sharedEx.map((x) => `<option value="${esc(x.key)}" ${x.key === selectedPRKey ? 'selected' : ''}>${esc(x.name)} (${x.count})</option>`).join('')}</optgroup>` : ''}
            ${singleEx.length ? `<optgroup label="${sharedEx.length ? 'Other Exercises' : 'Exercises'}">${singleEx.map((x) => `<option value="${esc(x.key)}" ${x.key === selectedPRKey ? 'selected' : ''}>${esc(x.name)} (${x.count})</option>`).join('')}</optgroup>` : ''}
          </select>
        ` : `<p class="muted">No PRs logged in this squad yet. Sync a workout with weighted sets to start ranking.</p>`}
      </div>
    ` : ''}

    ${metric === 'prs' && !ranked.length ? '' : viewSquadPodium(ranked, metric)}

    <div class="card squad-list-card">
      <div class="squad-list-head">
        <span>Rankings</span>
        <span class="muted num">${metric === 'volume' ? `kg stored · ${unitLabel()} shown` : metric === 'streak' ? 'Current weeks' : `Epley 1RM (${unitLabel()})`}</span>
      </div>
      <div class="squad-rank-list">
        ${allRows.map((item) => {
          const m = item.member;
          const isMe = m.uid === user.uid;
          const fg = getContrastColor(m.avatarColor);
          const initials = getSquadInitials(m.displayName, m.uid);
          const valLabel = formatSquadMetricValue(item, metric);
          const subText = metric === 'prs' && !item.pr
            ? 'No PR logged for this exercise'
            : metric === 'prs' && item.pr
              ? `${toDisplayWeight(item.pr.weight)}×${item.pr.reps} · ${item.pr.date}`
              : formatRelativeTrained(m.lastWorkoutAt);
          const rowInner = `
            <span class="squad-rank-num num ${item.rank === 1 ? 'is-r1' : item.rank === 2 ? 'is-r2' : item.rank === 3 ? 'is-r3' : ''}">${item.rank ? `#${item.rank}` : '—'}</span>
            <span class="squad-avatar is-sm" style="background:${esc(m.avatarColor)};color:${esc(fg)}" aria-hidden="true">${esc(initials)}</span>
            <span class="squad-row-meta">
              <span class="squad-row-name-line">
                <span class="squad-row-name">${esc(m.displayName)}</span>
                ${isMe ? '<span class="squad-you-pill">You</span>' : ''}
              </span>
              <span class="squad-row-sub">${esc(subText)}</span>
            </span>
            <span class="squad-row-val num">${esc(valLabel)}</span>
            ${isMe ? '' : '<span class="drill-hint" aria-hidden="true">›</span>'}
          `;
          if (isMe) {
            return `<div class="squad-rank-row is-me">${rowInner}</div>`;
          }
          return `<button type="button" class="squad-rank-row is-clickable" data-action="open-detail" data-detail="squad-friend" data-uid="${esc(m.uid)}" aria-label="Compare You vs ${esc(m.displayName)}">${rowInner}</button>`;
        }).join('')}
      </div>
    </div>
  `;
}

function viewSquadOnboarding() {
  const user = squadAuth.user;
  const draftName = getSquadDraftName();
  const draftColor = getSquadDraftColor();
  const draftFg = getContrastColor(draftColor);
  const initials = getSquadInitials(draftName || user.displayName, user.email);
  const busy = squadAuth.squadBusy;

  return `
    <div class="card squad-card">
      <div class="squad-profile-row">
        <div class="squad-avatar" id="squad-onboard-avatar" style="background:${esc(draftColor)};color:${esc(draftFg)}" aria-hidden="true">${esc(initials)}</div>
        <div class="squad-field" style="flex:1;min-width:0">
          <label for="squad-profile-input">Display Name</label>
          <input id="squad-profile-input" type="text" maxlength="30" autocomplete="name" placeholder="Your display name" value="${esc(draftName)}" ${busy ? 'disabled' : ''}>
        </div>
        <button type="button" class="icon-btn ghost squad-gear-btn fixed" data-action="open-detail" data-detail="squad-settings" aria-label="Squad settings" title="Squad settings">${SQUAD_SETTINGS_GEAR_SVG}</button>
      </div>
      ${renderSquadSwatchRow(draftColor, busy)}
      ${squadAuth.pointerError ? `<div class="squad-alert is-error" role="alert">${esc(squadAuth.pointerError)} <button type="button" class="squad-inline-retry" data-action="squad-retry-pointer">Retry</button></div>` : ''}
      ${squadAuth.squadNotice ? `<div class="squad-alert is-notice" role="status">${esc(squadAuth.squadNotice)}</div>` : ''}
    </div>

    <div class="card squad-card">
      <div class="squad-card-head">
        <div class="squad-card-title">Create a Squad</div>
        <p class="muted">Start a private gym squad with a 6-character invite code.</p>
      </div>
      <form id="squad-create-form" class="squad-form" novalidate>
        <div class="squad-field">
          <label for="squad-create-name">Squad Name</label>
          <input id="squad-create-name" type="text" maxlength="40" placeholder="e.g. Iron Squad" value="${esc(squadAuth.createName)}" ${busy ? 'disabled' : ''}>
        </div>
        <div id="squad-create-feedback">${squadAuth.createError ? `<div class="squad-alert is-error" role="alert">${esc(squadAuth.createError)}</div>` : ''}</div>
        <button type="submit" class="primary squad-submit-btn" ${busy ? 'disabled' : ''}>
          ${busy && squadAuth.squadBusyAction === 'create' ? '<span class="squad-btn-inner"><span class="squad-spinner" aria-hidden="true"></span>Creating Squad...</span>' : 'Create Squad'}
        </button>
      </form>
    </div>

    <div class="card squad-card">
      <div class="squad-card-head">
        <div class="squad-card-title">Join a Squad</div>
        <p class="muted">Enter a friend's 6-character invite code (auto-uppercased).</p>
      </div>
      <form id="squad-join-form" class="squad-form" novalidate>
        <div class="squad-field">
          <label for="squad-join-code">Invite Code</label>
          <input id="squad-join-code" class="squad-code-input num" type="text" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="BARK42" value="${esc(squadAuth.joinCode)}" ${busy ? 'disabled' : ''}>
        </div>
        <div id="squad-join-feedback">${squadAuth.joinError ? `<div class="squad-alert is-error" role="alert">${esc(squadAuth.joinError)}</div>` : ''}</div>
        <button type="submit" class="tonal squad-submit-btn" ${busy ? 'disabled' : ''}>
          ${busy && squadAuth.squadBusyAction === 'join' ? '<span class="squad-btn-inner"><span class="squad-spinner" aria-hidden="true"></span>Joining Squad...</span>' : 'Join Squad'}
        </button>
      </form>
    </div>
  `;
}

function viewSquadSignedIn() {
  if (squadAuth.pointerLoading && !squadAuth.pointerLoaded) {
    return `
      <div class="card squad-empty-card">
        <b>Restoring squad...</b>
        <p class="muted">Checking your saved squad pointer on Firestore.</p>
      </div>
    `;
  }
  if (squadAuth.group) return viewSquadLeaderboard();
  return viewSquadOnboarding();
}

function viewSquadContent() {
  if (!squadAuth.authReady) {
    return `
      <div class="card squad-empty-card">
        <b>Checking account status...</b>
        <p class="muted">Local IronLog tracking remains fully available while connecting.</p>
      </div>
    `;
  }
  return squadAuth.user ? viewSquadSignedIn() : viewSquadAuthCard();
}

function viewSquad() {
  return `
    <h2>Squad</h2>
    <div id="squad-root">${viewSquadContent()}</div>
  `;
}

function renderSquadSettingsSheet() {
  const user = squadAuth.user;
  const draftName = getSquadDraftName();
  const draftColor = getSquadDraftColor();
  const busy = squadAuth.busy || squadAuth.squadBusy;
  const body = user ? `
    <div class="detail-section">
      <div class="detail-section-title">Profile</div>
      <form id="squad-profile-form" class="squad-form" novalidate>
        <div class="squad-field">
          <label for="squad-settings-name">Display Name</label>
          <input id="squad-settings-name" type="text" maxlength="30" placeholder="Your display name" value="${esc(draftName)}" ${busy ? 'disabled' : ''}>
        </div>
        <div class="squad-field">
          <label>Avatar Color</label>
          ${renderSquadSwatchRow(draftColor, busy)}
        </div>
        <button type="submit" class="primary squad-submit-btn" ${busy ? 'disabled' : ''}>
          ${squadAuth.squadBusy && squadAuth.squadBusyAction === 'save-profile' ? '<span class="squad-btn-inner"><span class="squad-spinner" aria-hidden="true"></span>Saving & Syncing...</span>' : 'Save & Sync'}
        </button>
      </form>
    </div>

    ${squadAuth.group ? `
      <div class="detail-section">
        <div class="detail-section-title">Squad</div>
        <div class="card squad-settings-kv" style="margin-bottom:10px">
          <div class="squad-kv-row">
            <span class="label">Name</span>
            <span class="val">${esc(squadAuth.group.name)}</span>
          </div>
          <div class="squad-kv-row">
            <span class="label">Invite Code</span>
            <span class="val num">${esc(squadAuth.group.code)}</span>
          </div>
          <div class="squad-kv-row">
            <span class="label">Last synced</span>
            <span class="val num">${esc(formatLastSynced(squadAuth.lastSyncedAt))}</span>
          </div>
        </div>
        <div class="squad-sheet-actions">
          <button type="button" class="tonal" data-action="squad-copy-code" ${busy ? 'disabled' : ''}>Copy Invite Code</button>
          <button type="button" class="tonal" data-action="squad-sync-now" ${busy ? 'disabled' : ''}>${squadAuth.squadBusy && squadAuth.squadBusyAction === 'sync' ? 'Syncing...' : 'Sync Now'}</button>
        </div>
      </div>
    ` : ''}

    ${squadAuth.membersErrorCode ? `<div class="squad-alert is-error" role="alert" style="margin-bottom:10px">Live status error: <span class="num">${esc(squadAuth.membersErrorCode)}</span></div>` : ''}
    ${squadAuth.settingsError ? `<div class="squad-alert is-error" role="alert" style="margin-bottom:10px">${esc(squadAuth.settingsError)}</div>` : ''}
    ${squadAuth.settingsNotice ? `<div class="squad-alert is-notice" role="status" style="margin-bottom:10px">${esc(squadAuth.settingsNotice)}</div>` : ''}

    <div class="detail-section">
      <div class="detail-section-title">Account</div>
      <div class="squad-email-label">Signed in as <b>${esc(user.email)}</b></div>
      <button type="button" class="danger squad-submit-btn" data-action="squad-sign-out" ${busy ? 'disabled' : ''}>${squadAuth.busy ? 'Signing Out...' : 'Sign Out'}</button>
      <p class="muted" style="margin-top:8px;font-size:12px">Signing out keeps all local workout data, PRs, and backups safe on this device.</p>
    </div>

    ${squadAuth.group ? `
      <div class="detail-section">
        ${!squadAuth.confirmLeave ? `
          <button type="button" class="ghost squad-submit-btn" data-action="squad-leave-prompt" ${busy ? 'disabled' : ''}>Leave Squad</button>
        ` : `
          <div class="squad-confirm-box">
            <div style="font-size:13.5px;font-weight:700;margin-bottom:4px">Leave ${esc(squadAuth.group.name)}?</div>
            <p class="muted" style="font-size:12px;margin-bottom:10px">You can rejoin later with invite code <span class="num">${esc(squadAuth.group.code)}</span>. Local workouts stay untouched.</p>
            <div class="squad-sheet-actions">
              <button type="button" class="ghost" data-action="squad-leave-cancel" ${busy ? 'disabled' : ''}>Cancel</button>
              <button type="button" class="danger" data-action="squad-leave" ${busy ? 'disabled' : ''}>${squadAuth.squadBusy && squadAuth.squadBusyAction === 'leave' ? 'Leaving...' : 'Confirm Leave'}</button>
            </div>
          </div>
        `}
      </div>
    ` : ''}
  ` : `
    <div class="detail-section">
      <p class="muted">You are currently signed out. Local workouts stay stored safely on this device.</p>
    </div>
  `;
  return renderDetailModalShell('Squad Settings', squadAuth.group ? squadAuth.group.name : 'Firebase Email / Password', body);
}

function renderSquadFriendSheet(d) {
  const members = getEffectiveSquadMembers();
  const me = members.find((m) => m.uid === squadAuth.user?.uid) || {
    uid: squadAuth.user?.uid || '',
    displayName: squadAuth.user?.displayName || 'You',
    avatarColor: getSquadAvatarColor(),
    ...computeSquadMemberStats({ displayName: squadAuth.user?.displayName, avatarColor: getSquadAvatarColor() })
  };
  const friend = members.find((m) => m.uid === d.uid);
  if (!friend) {
    return renderDetailModalShell('Squad Member', '', '<div class="detail-section"><p class="muted">This member is no longer in the squad.</p></div>');
  }

  const curWk = getISOWeekKey(today());
  const { metrics, sharedPRs } = computeHeadToHead(me, friend, curWk);
  const fmtMetric = (val, kind) => {
    if (kind === 'weight0') return formatSquadWeightKg(val, 0);
    if (kind === 'weeks') return `${val}w`;
    return String(val);
  };

  const body = `
    <div class="detail-section">
      <div class="squad-vs-avatars">
        <div class="squad-vs-side">
          <div class="squad-avatar" style="background:${esc(me.avatarColor)};color:${esc(getContrastColor(me.avatarColor))}">${esc(getSquadInitials(me.displayName, 'YOU'))}</div>
          <div class="squad-vs-name">${esc(me.displayName)} <span class="squad-you-pill">You</span></div>
        </div>
        <span class="squad-vs-badge">VS</span>
        <div class="squad-vs-side">
          <div class="squad-avatar" style="background:${esc(friend.avatarColor)};color:${esc(getContrastColor(friend.avatarColor))}">${esc(getSquadInitials(friend.displayName, friend.uid))}</div>
          <div class="squad-vs-name">${esc(friend.displayName)}</div>
        </div>
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section-title">Head-to-Head · ${esc(curWk)}</div>
      <div class="squad-h2h-list">
        ${metrics.map((m) => `
          <div class="squad-h2h-row">
            <div class="squad-h2h-val num ${m.leader === 'me' ? 'is-lead' : ''}">${esc(fmtMetric(m.me, m.kind))}</div>
            <div class="squad-h2h-label">${esc(m.label)}</div>
            <div class="squad-h2h-val num is-right ${m.leader === 'friend' ? 'is-lead' : ''}">${esc(fmtMetric(m.friend, m.kind))}</div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section-title">Shared Top PRs (${sharedPRs.length})</div>
      ${sharedPRs.length ? `
        <div class="squad-shared-pr-list">
          ${sharedPRs.map((sp) => {
            const delta = formatSquadDeltaKg(sp.me.e1rm, sp.friend.e1rm);
            const deltaCls = delta.diff > 0 ? 'is-ahead' : delta.diff < 0 ? 'is-behind' : '';
            return `
              <div class="squad-shared-pr-card">
                <div class="row" style="align-items:center;margin-bottom:6px">
                  <b class="squad-shared-pr-name">${esc(sp.name)}</b>
                  <span class="squad-delta-pill num ${deltaCls}">${esc(delta.text)}</span>
                </div>
                <div class="squad-shared-pr-grid">
                  <div class="squad-shared-pr-col ${delta.diff > 0 ? 'is-lead' : ''}">
                    <span class="muted">You</span>
                    <span class="num val">${esc(formatSquadWeightKg(sp.me.e1rm, 1))}</span>
                    <span class="muted num" style="font-size:11.5px">${toDisplayWeight(sp.me.weight)}×${sp.me.reps}</span>
                  </div>
                  <div class="squad-shared-pr-col is-right ${delta.diff < 0 ? 'is-lead' : ''}">
                    <span class="muted">${esc(friend.displayName)}</span>
                    <span class="num val">${esc(formatSquadWeightKg(sp.friend.e1rm, 1))}</span>
                    <span class="muted num" style="font-size:11.5px">${toDisplayWeight(sp.friend.weight)}×${sp.friend.reps}</span>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `<p class="muted">No shared exercises logged yet. Log the same lift as ${esc(friend.displayName)} to compare Est. 1RM side by side.</p>`}
    </div>
  `;
  return renderDetailModalShell(`You vs. ${friend.displayName}`, `${squadAuth.group?.name || 'Squad'} · ${formatRelativeTrained(friend.lastWorkoutAt)}`, body);
}

function clearSquadAuthFeedbackDOM() {
  if (!squadAuth.error && !squadAuth.notice) return;
  squadAuth.error = '';
  squadAuth.notice = '';
  const box = $('#squad-auth-feedback');
  if (box) box.innerHTML = '';
}

async function handleSquadAuthSubmit() {
  if (squadAuth.busy) return;
  const fb = getSquadFirebase();
  if (!fb || !fb.ready) {
    squadAuth.error = 'Cloud sign-in is unavailable right now. Local workout logging still works normally.';
    refreshSquadPanelOnly();
    return;
  }
  const emailInp = $('#squad-email');
  const pwInp = $('#squad-password');
  const nameInp = $('#squad-display-name');
  if (emailInp) squadAuth.email = emailInp.value;
  if (pwInp) squadAuth.password = pwInp.value;
  if (nameInp) squadAuth.displayName = nameInp.value;

  const email = squadAuth.email.trim();
  const password = squadAuth.password;
  if (!email) {
    squadAuth.error = 'Please enter your email address.';
    squadAuth.notice = '';
    refreshSquadPanelOnly();
    $('#squad-email')?.focus();
    return;
  }
  if (!password) {
    squadAuth.error = 'Please enter your password.';
    squadAuth.notice = '';
    refreshSquadPanelOnly();
    $('#squad-password')?.focus();
    return;
  }

  squadAuth.busy = true;
  squadAuth.error = '';
  squadAuth.notice = '';
  refreshSquadPanelOnly();
  try {
    const user = squadAuth.mode === 'signup'
      ? await fb.signUp(email, password, squadAuth.displayName, getActiveAccentHex())
      : await fb.signIn(email, password);
    squadAuth.user = user;
    if (user.avatarColor && !squadAuth.avatarColor) {
      squadAuth.avatarColor = user.avatarColor;
      squadAuth.profileDraftColor = user.avatarColor;
    }
    squadAuth.authReady = true;
    squadAuth.password = '';
    squadAuth.showPassword = false;
    squadAuth.busy = false;
    if (squadAuth.pointerForUid !== user.uid) {
      resetSquadGroupState();
      loadSquadPointer(user);
    }
    refreshSquadPanelOnly();
    toast(squadAuth.mode === 'signup' ? 'Account created & signed in' : 'Signed in');
  } catch (err) {
    squadAuth.busy = false;
    squadAuth.error = fb.mapAuthError(err);
    refreshSquadPanelOnly();
  }
}

async function handleSquadForgotPassword() {
  if (squadAuth.busy) return;
  const fb = getSquadFirebase();
  if (!fb || !fb.ready) {
    squadAuth.error = 'Cloud sign-in is unavailable right now.';
    refreshSquadPanelOnly();
    return;
  }
  const emailInp = $('#squad-email');
  if (emailInp) squadAuth.email = emailInp.value;
  const email = squadAuth.email.trim();
  if (!email) {
    squadAuth.error = 'Please enter your email address first, then tap Forgot Password.';
    squadAuth.notice = '';
    refreshSquadPanelOnly();
    $('#squad-email')?.focus();
    return;
  }

  squadAuth.busy = true;
  squadAuth.error = '';
  squadAuth.notice = '';
  refreshSquadPanelOnly();
  try {
    await fb.resetPassword(email);
    squadAuth.busy = false;
    squadAuth.notice = `Password reset email sent to ${email}. Check your inbox (and spam folder).`;
    refreshSquadPanelOnly();
  } catch (err) {
    squadAuth.busy = false;
    squadAuth.error = fb.mapAuthError(err);
    refreshSquadPanelOnly();
  }
}

async function handleSquadSignOut() {
  if (squadAuth.busy) return;
  const fb = getSquadFirebase();
  if (!fb) return;
  squadAuth.busy = true;
  squadAuth.settingsError = '';
  render();
  try {
    await fb.logout();
    squadAuth.user = null;
    squadAuth.password = '';
    squadAuth.showPassword = false;
    squadAuth.error = '';
    squadAuth.notice = '';
    squadAuth.settingsError = '';
    squadAuth.busy = false;
    clearSquadCache();
    resetSquadGroupState();
    closeModalSmooth();
    refreshSquadPanelOnly();
    toast('Signed out. Local workouts stay on this device.');
  } catch (err) {
    squadAuth.busy = false;
    squadAuth.settingsError = fb.mapAuthError(err);
    render();
  }
}

async function handleSquadCreate() {
  if (squadAuth.squadBusy || !squadAuth.user) return;
  const fb = getSquadFirebase();
  if (!fb || !fb.ready) return;
  const inp = $('#squad-create-name');
  if (inp) squadAuth.createName = inp.value;
  const nameInp = $('#squad-profile-input');
  if (nameInp) squadAuth.profileDraftName = nameInp.value;
  const name = fb.normalizeGroupName(squadAuth.createName);
  if (!name) {
    squadAuth.createError = 'Please enter a squad name (1–40 characters).';
    refreshSquadPanelOnly();
    $('#squad-create-name')?.focus();
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    squadAuth.createError = 'You appear to be offline. Connect to the internet to create a squad.';
    refreshSquadPanelOnly();
    return;
  }

  squadAuth.squadBusy = true;
  squadAuth.squadBusyAction = 'create';
  squadAuth.createError = '';
  squadAuth.joinError = '';
  squadAuth.squadNotice = '';
  refreshSquadPanelOnly();
  try {
    const profile = {
      displayName: fb.normalizeDisplayName(getSquadDraftName(), squadAuth.user.email),
      avatarColor: getSquadDraftColor()
    };
    const stats = computeSquadMemberStats(profile);
    const res = await fb.createGroup(name, stats, profile);
    squadAuth.user = { ...squadAuth.user, displayName: profile.displayName };
    squadAuth.profileDraftName = profile.displayName;
    squadAuth.avatarColor = res.userPointer.avatarColor;
    squadAuth.profileDraftColor = res.userPointer.avatarColor;
    squadAuth.group = res.group;
    squadAuth.groupCode = res.group.code;
    squadAuth.pointerLoaded = true;
    squadAuth.pointerForUid = squadAuth.user.uid;
    squadAuth.createName = '';
    squadAuth.lastSyncedAt = res.member.updatedAt;
    squadAuth.pendingSync = false;
    squadAuth.squadBusy = false;
    squadAuth.squadBusyAction = '';
    saveSquadCache();
    syncSquadListenerLifecycle();
    refreshSquadPanelOnly();
    toast(`Squad created! Code: ${res.group.code}`);
  } catch (err) {
    squadAuth.squadBusy = false;
    squadAuth.squadBusyAction = '';
    squadAuth.createError = fb.mapFirestoreError(err);
    refreshSquadPanelOnly();
  }
}

async function handleSquadJoin() {
  if (squadAuth.squadBusy || !squadAuth.user) return;
  const fb = getSquadFirebase();
  if (!fb || !fb.ready) return;
  const inp = $('#squad-join-code');
  if (inp) squadAuth.joinCode = fb.normalizeGroupCode(inp.value).slice(0, 6);
  const nameInp = $('#squad-profile-input');
  if (nameInp) squadAuth.profileDraftName = nameInp.value;
  const code = squadAuth.joinCode;
  if (!code) {
    squadAuth.joinError = 'Please enter a 6-character invite code.';
    refreshSquadPanelOnly();
    $('#squad-join-code')?.focus();
    return;
  }
  if (!fb.isValidGroupCode(code)) {
    squadAuth.joinError = 'No squad found with that code';
    refreshSquadPanelOnly();
    $('#squad-join-code')?.focus();
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    squadAuth.joinError = 'You appear to be offline. Connect to the internet to join a squad.';
    refreshSquadPanelOnly();
    return;
  }

  squadAuth.squadBusy = true;
  squadAuth.squadBusyAction = 'join';
  squadAuth.joinError = '';
  squadAuth.createError = '';
  squadAuth.squadNotice = '';
  refreshSquadPanelOnly();
  try {
    const profile = {
      displayName: fb.normalizeDisplayName(getSquadDraftName(), squadAuth.user.email),
      avatarColor: getSquadDraftColor()
    };
    const stats = computeSquadMemberStats(profile);
    const res = await fb.joinGroup(code, stats, profile);
    squadAuth.user = { ...squadAuth.user, displayName: profile.displayName };
    squadAuth.profileDraftName = profile.displayName;
    squadAuth.avatarColor = res.userPointer.avatarColor;
    squadAuth.profileDraftColor = res.userPointer.avatarColor;
    squadAuth.group = res.group;
    squadAuth.groupCode = res.group.code;
    squadAuth.pointerLoaded = true;
    squadAuth.pointerForUid = squadAuth.user.uid;
    squadAuth.joinCode = '';
    squadAuth.lastSyncedAt = res.member.updatedAt;
    squadAuth.pendingSync = false;
    squadAuth.squadBusy = false;
    squadAuth.squadBusyAction = '';
    saveSquadCache();
    syncSquadListenerLifecycle();
    refreshSquadPanelOnly();
    toast(`Joined ${res.group.name}`);
  } catch (err) {
    squadAuth.squadBusy = false;
    squadAuth.squadBusyAction = '';
    squadAuth.joinError = err?.code === 'squad/group-not-found' ? 'No squad found with that code' : fb.mapFirestoreError(err);
    refreshSquadPanelOnly();
  }
}

async function handleSquadSaveProfile() {
  if (squadAuth.squadBusy || !squadAuth.user) return;
  const fb = getSquadFirebase();
  if (!fb || !fb.ready) return;
  const nameInp = $('#squad-settings-name');
  const rawDraft = nameInp ? nameInp.value : getSquadDraftName();
  squadAuth.profileDraftName = rawDraft;
  const profile = {
    displayName: fb.normalizeDisplayName(rawDraft, squadAuth.user.email),
    avatarColor: getSquadDraftColor()
  };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    squadAuth.settingsError = 'You appear to be offline. Connect to the internet to save & sync your profile.';
    squadAuth.settingsNotice = '';
    render();
    return;
  }

  squadAuth.squadBusy = true;
  squadAuth.squadBusyAction = 'save-profile';
  squadAuth.settingsError = '';
  squadAuth.settingsNotice = '';
  render();
  try {
    const stats = squadAuth.groupCode ? computeSquadMemberStats(profile) : null;
    const res = await fb.updateUserSquadProfile(profile, squadAuth.groupCode, stats);
    squadAuth.user = { ...squadAuth.user, displayName: res.userPointer.displayName };
    squadAuth.profileDraftName = res.userPointer.displayName;
    squadAuth.avatarColor = res.userPointer.avatarColor;
    squadAuth.profileDraftColor = res.userPointer.avatarColor;
    if (res.member?.updatedAt) {
      squadAuth.lastSyncedAt = res.member.updatedAt;
      squadAuth.pendingSync = false;
      const ownIdx = squadAuth.members.findIndex((m) => m.uid === squadAuth.user.uid);
      if (ownIdx >= 0) squadAuth.members[ownIdx] = res.member;
    }
    saveSquadCache();
    squadAuth.squadBusy = false;
    squadAuth.squadBusyAction = '';
    squadAuth.settingsNotice = squadAuth.groupCode ? 'Profile saved & stats synced.' : 'Profile saved.';
    render();
    toast(squadAuth.groupCode ? 'Profile saved & synced' : 'Profile saved');
  } catch (err) {
    squadAuth.squadBusy = false;
    squadAuth.squadBusyAction = '';
    squadAuth.settingsError = fb.mapFirestoreError(err);
    render();
  }
}

async function handleSquadSyncNow() {
  if (squadAuth.squadBusy || !squadAuth.user || !squadAuth.groupCode) return;
  const fb = getSquadFirebase();
  if (!fb || !fb.ready) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    squadAuth.pendingSync = true;
    saveSquadCache();
    refreshSquadOfflineNoteDOM();
    squadAuth.settingsNotice = '';
    const msg = 'Offline — will sync when connected.';
    if (ui.modal === 'detail' && ui.detail?.type === 'squad-settings') {
      squadAuth.settingsError = msg;
      render();
    } else {
      squadAuth.squadError = msg;
      refreshSquadPanelOnly();
    }
    return;
  }
  squadAuth.squadBusy = true;
  squadAuth.squadBusyAction = 'sync';
  squadAuth.squadError = '';
  squadAuth.squadNotice = '';
  squadAuth.settingsError = '';
  squadAuth.settingsNotice = '';
  if (ui.modal === 'detail' && ui.detail?.type === 'squad-settings') render();
  else refreshSquadPanelOnly();
  try {
    const profile = { displayName: squadAuth.user.displayName, avatarColor: getSquadAvatarColor() };
    const stats = computeSquadMemberStats(profile);
    const member = await fb.syncMemberStats(squadAuth.groupCode, stats, profile);
    squadAuth.lastSyncedAt = member.updatedAt;
    squadAuth.pendingSync = false;
    saveSquadCache();
    squadAuth.squadBusy = false;
    squadAuth.squadBusyAction = '';
    squadAuth.settingsNotice = 'Stats synced just now.';
    if (ui.modal === 'detail' && ui.detail?.type === 'squad-settings') render();
    else refreshSquadPanelOnly();
    toast('Stats synced to squad');
  } catch (err) {
    squadAuth.squadBusy = false;
    squadAuth.squadBusyAction = '';
    squadAuth.pendingSync = true;
    saveSquadCache();
    const msg = (typeof navigator !== 'undefined' && navigator.onLine === false)
      ? 'Offline — will sync when connected.'
      : fb.mapFirestoreError(err);
    if (ui.modal === 'detail' && ui.detail?.type === 'squad-settings') {
      squadAuth.settingsError = msg;
      render();
    } else {
      squadAuth.squadError = msg;
      refreshSquadPanelOnly();
    }
  }
}

async function handleSquadLeave() {
  if (squadAuth.squadBusy || !squadAuth.user || !squadAuth.groupCode) return;
  const fb = getSquadFirebase();
  if (!fb || !fb.ready) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    squadAuth.settingsError = 'You appear to be offline. Connect to the internet to leave the squad.';
    render();
    return;
  }
  squadAuth.squadBusy = true;
  squadAuth.squadBusyAction = 'leave';
  squadAuth.settingsError = '';
  render();
  try {
    const profile = { displayName: squadAuth.user.displayName, avatarColor: getSquadAvatarColor() };
    const prevCode = squadAuth.groupCode;
    stopSquadMembersListener(false);
    await fb.leaveGroup(prevCode, profile);
    stopSquadMembersListener(true);
    squadAuth.groupCode = null;
    squadAuth.group = null;
    squadAuth.confirmLeave = false;
    squadAuth.lastSyncedAt = 0;
    squadAuth.pendingSync = false;
    squadAuth.squadError = '';
    squadAuth.squadNotice = '';
    squadAuth.settingsError = '';
    squadAuth.settingsNotice = '';
    squadAuth.squadBusy = false;
    squadAuth.squadBusyAction = '';
    saveSquadCache();
    closeModalSmooth();
    refreshSquadPanelOnly();
    toast('Left squad. Local workouts stay on this device.');
  } catch (err) {
    squadAuth.squadBusy = false;
    squadAuth.squadBusyAction = '';
    squadAuth.settingsError = fb.mapFirestoreError(err);
    syncSquadListenerLifecycle();
    render();
  }
}

function viewProgress() {
  if (ui.progressSub === 'squad') ui.progressSub = 'charts';
  const sub = ui.progressSub;
  const subNav = `
    <div class="pill-bar" data-glide-id="prog-sub" style="margin-bottom:8px">
      <button class="pill ${sub === 'charts' ? 'active' : ''}" data-action="prog-sub" data-sub="charts">Charts</button>
      <button class="pill ${sub === 'prs' ? 'active' : ''}" data-action="prog-sub" data-sub="prs">PR Wall</button>
      <button class="pill ${sub === 'muscle' ? 'active' : ''}" data-action="prog-sub" data-sub="muscle">Muscle Sets</button>
      <button class="pill ${sub === 'body' ? 'active' : ''}" data-action="prog-sub" data-sub="body">Body Log</button>
    </div>
  `;

  if (sub === 'prs') {
    return `
      <div class="row" style="margin-top:16px;margin-bottom:10px">
        <h2 style="margin:0">Personal Records</h2>
        ${renderSearchExpand('pr', 'Search PRs...', ui.prSearch)}
      </div>
      ${subNav}
      <div id="pr-wall-list">${renderPRWallList()}</div>
    `;
  }

  if (sub === 'muscle') {
    const wkStart = ui.muscleWeek;
    const wkEnd = shiftDays(wkStart, 6);
    const counts = {};
    MUSCLES.forEach((m) => { counts[m] = 0; });
    state.logs.forEach((l) => {
      if (l.d < wkStart || l.d > wkEnd) return;
      const m = getMuscle(l.ex);
      if (!m) return;
      const working = l.sets.filter((s) => !isWarmupSet(s)).length;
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
        <p class="muted" style="margin-bottom:10px">Tap any muscle to inspect weekly breakdown &amp; customize its target zone (warmups excluded).</p>
        ${Object.entries(counts).map(([m, c]) => {
          const tgt = getMuscleTarget(m);
          const pct = Math.min(100, (c / Math.max(1, tgt.max)) * 100);
          const inZone = c >= tgt.min && c <= tgt.max;
          const isHigh = c > tgt.max;
          return `
            <div class="mv-row is-drilldown" role="button" tabindex="0" data-action="open-detail" data-detail="muscle-volume" data-muscle="${esc(m)}" aria-label="Inspect ${esc(m)} weekly volume">
              <div class="row" style="margin-bottom:4px">
                <span style="font-weight:600">${esc(m)}</span>
                <span style="display:inline-flex;align-items:center;gap:6px;flex:none">
                  <span class="num" style="color:${inZone ? 'var(--success)' : isHigh ? 'var(--warning)' : 'var(--muted)'};font-size:13px">${c} / ${tgt.min}–${tgt.max} sets</span>
                  <span class="drill-hint" aria-hidden="true">›</span>
                </span>
              </div>
              <div class="mv-track"><div class="mv-fill ${inZone ? 'in-zone' : ''}" style="width:${pct}%${isHigh ? ';background:var(--warning)' : ''}"></div></div>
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
        <div class="row body-measure-row" style="margin-bottom:8px">
          <input id="bl-waist" type="number" inputmode="decimal" step="0.5" placeholder="Waist cm">
          <input id="bl-chest" type="number" inputmode="decimal" step="0.5" placeholder="Chest cm">
          <input id="bl-arms" type="number" inputmode="decimal" step="0.5" placeholder="Arms cm">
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
          <div class="swipe-row body-swipe" data-swipe-type="body" data-date="${esc(b.d)}">
            <div class="swipe-actions">
              <button type="button" class="swipe-act-btn del" data-action="del-body-log" data-date="${esc(b.d)}" data-idx="${i}">Del</button>
            </div>
            <div class="swipe-content row">
              <div>
                <b class="num">${esc(b.d)}</b>
                ${b.weightKg ? `<span class="num" style="margin-left:8px">${toDisplayWeight(b.weightKg)} ${u}</span>` : ''}
                <div class="muted num" style="font-size:12px">
                  ${[b.waistCm ? `Waist ${b.waistCm}cm` : '', b.chestCm ? `Chest ${b.chestCm}cm` : '', b.armsCm ? `Arms ${b.armsCm}cm` : '', b.note ? esc(b.note) : ''].filter(Boolean).join(' · ') || '—'}
                </div>
              </div>
              <button class="danger sm fixed" data-action="del-body-log" data-date="${esc(b.d)}" data-idx="${i}">×</button>
            </div>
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
    <div class="pill-bar" data-glide-id="chart-mode" style="margin-bottom:10px">
      <button class="pill ${mode === '1rm' ? 'active' : ''}" data-action="chart-mode" data-mode="1rm">Est. 1RM (${u})</button>
      <button class="pill ${mode === 'top' ? 'active' : ''}" data-action="chart-mode" data-mode="top">Top Set (${u})</button>
      <button class="pill ${mode === 'vol' ? 'active' : ''}" data-action="chart-mode" data-mode="vol">Volume (${u})</button>
      <button class="pill ${mode === 'pct' ? 'active' : ''}" data-action="chart-mode" data-mode="pct">% Gain</button>
    </div>
    ${groupCards || '<div class="card muted">No working sets logged yet. Log a workout to see muscle group charts.</div>'}
  `;
}

// --- Hybrid Half-Year Archive & 3-Slot Cloud Backup (Firestore Spark $0) ---
const CLOUD_BACKUP_PREFS_KEY = 'ironlog_cloud_backup_prefs_v1';
const CLOUD_BACKUP_STATE_KEY = 'ironlog_cloud_backup_state_v1';
const VALID_TRIGGER_MODES = new Set(['both', 'finish', 'start']);

function loadCloudBackupPrefs() {
  try {
    const raw = localStorage.getItem(CLOUD_BACKUP_PREFS_KEY);
    if (!raw) return { includeTheme: false, autoEnabled: true, triggerMode: 'both', lastCloudBackupAt: 0, lastPeriodKey: '' };
    const parsed = JSON.parse(raw);
    const mode = VALID_TRIGGER_MODES.has(parsed?.triggerMode) ? parsed.triggerMode : 'both';
    return {
      includeTheme: Boolean(parsed?.includeTheme),
      autoEnabled: parsed?.autoEnabled !== false,
      triggerMode: mode,
      lastCloudBackupAt: Number(parsed?.lastCloudBackupAt) || 0,
      lastPeriodKey: typeof parsed?.lastPeriodKey === 'string' ? parsed.lastPeriodKey : ''
    };
  } catch {
    return { includeTheme: false, autoEnabled: true, triggerMode: 'both', lastCloudBackupAt: 0, lastPeriodKey: '' };
  }
}

function formatCloudBytes(bytes) {
  const b = Math.max(0, Number(bytes) || 0);
  if (b < 1024) return `${Math.round(b)} B`;
  const kb = b / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatCloudDateTime(ms) {
  const n = Number(ms) || 0;
  if (!n) return 'Never';
  return new Date(n).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function summarizeBackupMeta(m) {
  if (!m || typeof m !== 'object') return null;
  return {
    periodKey: String(m.periodKey || ''),
    workoutCount: Math.max(0, Math.round(Number(m.workoutCount) || 0)),
    prCount: Math.max(0, Math.round(Number(m.prCount) || 0)),
    lastWorkoutDate: String(m.lastWorkoutDate || ''),
    byteSize: Math.max(0, Math.round(Number(m.byteSize) || 0)),
    rawByteSize: Math.max(0, Math.round(Number(m.rawByteSize) || 0)),
    encoding: String(m.encoding || 'json'),
    chunked: Boolean(m.chunked),
    chunkCount: Math.max(0, Math.round(Number(m.chunkCount) || 0)),
    createdAt: Number(m.createdAt) || 0,
    updatedAt: Number(m.updatedAt) || 0,
    hash: String(m.hash || ''),
    remoteHash: String(m.hash || m.remoteHash || '')
  };
}

function getTotalCloudBytesUsed() {
  let total = 0;
  Object.values(cloudBackupState.cachedSlotMeta || {}).forEach((m) => {
    total += Math.max(0, Number(m?.byteSize) || 0);
  });
  Object.values(cloudBackupState.archiveMeta || {}).forEach((m) => {
    total += Math.max(0, Number(m?.byteSize) || 0);
  });
  return total;
}

function hasAnyCachedCloudBackup() {
  const slots = cloudBackupState.cachedSlotMeta || {};
  const archs = cloudBackupState.archiveMeta || {};
  return Boolean(
    (slots.latest && slots.latest.workoutCount > 0) ||
    Object.values(archs).some((a) => (Number(a?.workoutCount) || 0) > 0) ||
    cloudBackupUI.wipeGuard.summary?.hasAnyWorkoutData
  );
}

function emptyCloudBackupState(uid = '') {
  return {
    uid: String(uid || ''),
    archiveHashes: {},
    archiveDrift: {},
    archiveMeta: {},
    cachedSlotMeta: {},
    pendingBackup: false,
    cloudBackupCheckedForUid: '',
    lastRolloverCheckAt: 0,
    lastKnownTotalWorkouts: 0
  };
}

function loadCloudBackupState() {
  try {
    const raw = localStorage.getItem(CLOUD_BACKUP_STATE_KEY);
    if (!raw) return emptyCloudBackupState();
    const parsed = JSON.parse(raw);
    return {
      uid: typeof parsed?.uid === 'string' ? parsed.uid : '',
      archiveHashes: parsed?.archiveHashes && typeof parsed.archiveHashes === 'object' ? parsed.archiveHashes : {},
      archiveDrift: parsed?.archiveDrift && typeof parsed.archiveDrift === 'object' ? parsed.archiveDrift : {},
      archiveMeta: parsed?.archiveMeta && typeof parsed.archiveMeta === 'object' ? parsed.archiveMeta : {},
      cachedSlotMeta: parsed?.cachedSlotMeta && typeof parsed.cachedSlotMeta === 'object' ? parsed.cachedSlotMeta : {},
      pendingBackup: Boolean(parsed?.pendingBackup),
      cloudBackupCheckedForUid: typeof parsed?.cloudBackupCheckedForUid === 'string' ? parsed.cloudBackupCheckedForUid : '',
      lastRolloverCheckAt: Number(parsed?.lastRolloverCheckAt) || 0,
      lastKnownTotalWorkouts: Math.max(0, Math.round(Number(parsed?.lastKnownTotalWorkouts) || 0))
    };
  } catch {
    return emptyCloudBackupState();
  }
}

const cloudBackupPrefs = loadCloudBackupPrefs();
let cloudBackupState = loadCloudBackupState();
const cloudBackupUI = {
  busy: false,
  autoInFlight: false,
  autoFollowup: null,
  rewritingPeriod: '',
  rolloverInFlight: false,
  rolloverDoneForUid: null,
  rolloverTimer: null,
  catchupTimer: null,
  settingsMetaFetchedForUid: null,
  settingsMetaInFlight: false,
  statusMsg: '',
  errorMsg: '',
  wipeGuard: {
    checking: false,
    blocked: false,
    summary: null,
    error: '',
    restoring: false,
    timer: null
  }
};

function saveCloudBackupPrefs() {
  try {
    localStorage.setItem(CLOUD_BACKUP_PREFS_KEY, JSON.stringify(cloudBackupPrefs));
  } catch { /* ignore */ }
}

function saveCloudBackupState() {
  try {
    localStorage.setItem(CLOUD_BACKUP_STATE_KEY, JSON.stringify(cloudBackupState));
  } catch { /* ignore */ }
}

function ensureCloudBackupStateForUid(uid) {
  const safeUid = String(uid || '');
  if (!safeUid) return;
  if (cloudBackupState.uid !== safeUid) {
    cloudBackupState = emptyCloudBackupState(safeUid);
    saveCloudBackupState();
  }
}

function resetCloudBackupSessionState() {
  clearTimeout(cloudBackupUI.rolloverTimer);
  clearTimeout(cloudBackupUI.catchupTimer);
  clearTimeout(cloudBackupUI.wipeGuard.timer);
  cloudBackupUI.rolloverTimer = null;
  cloudBackupUI.catchupTimer = null;
  cloudBackupUI.wipeGuard.timer = null;
  cloudBackupUI.rolloverDoneForUid = null;
  cloudBackupUI.settingsMetaFetchedForUid = null;
  cloudBackupUI.settingsMetaInFlight = false;
  cloudBackupUI.autoFollowup = null;
  cloudBackupUI.rewritingPeriod = '';
  cloudBackupUI.statusMsg = '';
  cloudBackupUI.errorMsg = '';
  cloudBackupUI.wipeGuard.checking = false;
  cloudBackupUI.wipeGuard.blocked = false;
  cloudBackupUI.wipeGuard.summary = null;
  cloudBackupUI.wipeGuard.error = '';
  cloudBackupUI.wipeGuard.restoring = false;
}

function getCloudBackupAPI() {
  return window.IronLogCloudBackup || null;
}

function isNetworkBackupError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code.includes('unavailable') ||
    code.includes('network') ||
    code.includes('deadline-exceeded') ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch')
  );
}

function getTotalLocalWorkoutCount() {
  const dates = new Set();
  (state?.logs || []).forEach((l) => {
    if (l?.d && Array.isArray(l.sets) && l.sets.length) dates.add(l.d);
  });
  return dates.size;
}

function isWipeGuardBlocking(uid = squadAuth.user?.uid) {
  if (!uid) return false;
  if (cloudBackupUI.wipeGuard.blocked) return true;
  if (getTotalLocalWorkoutCount() === 0 && cloudBackupState.cloudBackupCheckedForUid !== uid) {
    return true;
  }
  return false;
}

function passesCloudBackupWipeGuard() {
  const uid = squadAuth.user?.uid;
  if (uid && isWipeGuardBlocking(uid)) return false;
  const localCount = getTotalLocalWorkoutCount();
  if (localCount > 0) {
    if (localCount > (cloudBackupState.lastKnownTotalWorkouts || 0)) {
      cloudBackupState.lastKnownTotalWorkouts = localCount;
      saveCloudBackupState();
    }
    return true;
  }
  return Boolean(uid && cloudBackupState.cloudBackupCheckedForUid === uid);
}

function getActiveDraftWorkoutDates(explicitActiveSessionId = null) {
  const activeDates = new Set();
  if (explicitActiveSessionId && typeof explicitActiveSessionId === 'string') {
    activeDates.add(explicitActiveSessionId);
  }
  const sessions = state?.sessions;
  if (sessions && typeof sessions === 'object') {
    Object.entries(sessions).forEach(([dt, sess]) => {
      if (sess && sess.activeStart) activeDates.add(dt);
    });
  }
  return activeDates;
}

function filterDateMapByPeriod(obj, periodKey, api, excludedDates = null) {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  Object.entries(obj).forEach(([dt, val]) => {
    if (api.getHalfYearPeriod(dt) !== periodKey) return;
    if (excludedDates && excludedDates.has(dt)) return;
    out[dt] = val;
  });
  return out;
}

function buildCloudPeriodPayload(periodKey, opts = {}) {
  const api = getCloudBackupAPI();
  const isCurrent = periodKey === api.getCurrentHalfYearPeriod();
  const excludeActiveDraft = opts.excludeActiveDraft !== undefined ? Boolean(opts.excludeActiveDraft) : isCurrent;
  const excludedDates = excludeActiveDraft ? getActiveDraftWorkoutDates(opts.activeSessionId || null) : null;

  const logs = (state?.logs || []).filter((l) => {
    if (!l || api.getHalfYearPeriod(l.d) !== periodKey) return false;
    if (excludedDates && excludedDates.has(l.d)) return false;
    return true;
  });
  const workoutDates = new Set();
  const workingExercises = new Set();
  let lastWorkoutDate = '';
  logs.forEach((l) => {
    if (!Array.isArray(l.sets) || !l.sets.length) return;
    workoutDates.add(l.d);
    if (l.d > lastWorkoutDate) lastWorkoutDate = l.d;
    if (l.sets.some((s) => s && !isWarmupSet(s))) {
      workingExercises.add(normalizeExerciseKey(l.ex));
    }
  });
  const dataObj = {
    periodKey,
    logs,
    sessions: filterDateMapByPeriod(state?.sessions, periodKey, api, excludedDates),
    exOrder: filterDateMapByPeriod(state?.exOrder, periodKey, api, excludedDates),
    supersets: filterDateMapByPeriod(state?.supersets, periodKey, api, excludedDates),
    hiddenEx: filterDateMapByPeriod(state?.hiddenEx, periodKey, api, excludedDates),
    swappedEx: filterDateMapByPeriod(state?.swappedEx, periodKey, api, excludedDates),
    dayTags: filterDateMapByPeriod(state?.dayTags, periodKey, api, excludedDates),
    bodyLogs: (state?.bodyLogs || []).filter((b) => b && api.getHalfYearPeriod(b.d) === periodKey),
    proteinLogs: filterDateMapByPeriod(state?.protein?.logs, periodKey, api, null)
  };
  return {
    docType: opts.docType || 'slot',
    periodKey,
    dataObj,
    workoutCount: workoutDates.size,
    prCount: workingExercises.size,
    lastWorkoutDate
  };
}

function buildCloudConfigPayload() {
  const includeTheme = Boolean(cloudBackupPrefs.includeTheme);
  const dataObj = {
    sp: Array.isArray(state?.sp) ? state.sp : [],
    ex: Array.isArray(state?.ex) ? state.ex : [],
    exNotes: state?.exNotes && typeof state.exNotes === 'object' ? state.exNotes : {},
    muscleTargets: detailPrefs?.muscleTargets && typeof detailPrefs.muscleTargets === 'object' ? detailPrefs.muscleTargets : {},
    weeklyGoal: Math.min(7, Math.max(1, Math.round(Number(detailPrefs?.weeklyGoal) || 1))),
    protein: {
      target: Number(state?.protein?.target) || 150,
      presets: Array.isArray(state?.protein?.presets) ? state.protein.presets : []
    },
    unit: state?.unit === 'lbs' ? 'lbs' : 'kg',
    restSeconds: Number(state?.restSeconds) || 90,
    keepAwake: Boolean(state?.keepAwake),
    autoRestOnComplete: detailPrefs?.autoRestOnComplete !== false,
    restAlertEnabled: detailPrefs?.restAlertEnabled !== false,
    compactPill: Boolean(detailPrefs?.compactPill),
    hidePillOnScroll: Boolean(detailPrefs?.hidePillOnScroll)
  };
  if (includeTheme) {
    dataObj.themeSettings = {
      mode: state?.theme === 'light' ? 'light' : 'dark',
      darkAccent: accentPrefs?.dark || DEFAULT_ACCENTS.dark,
      lightAccent: accentPrefs?.light || DEFAULT_ACCENTS.light
    };
  }
  return {
    docType: 'config',
    periodKey: 'global',
    dataObj,
    workoutCount: 0,
    prCount: 0,
    lastWorkoutDate: ''
  };
}

function getAllClosedPeriods(currentPeriod, includeKnownSynced = false) {
  const api = getCloudBackupAPI();
  const periods = new Set();
  (state?.logs || []).forEach((l) => {
    const p = api.getHalfYearPeriod(l?.d);
    if (p && p < currentPeriod) periods.add(p);
  });
  (state?.bodyLogs || []).forEach((b) => {
    const p = api.getHalfYearPeriod(b?.d);
    if (p && p < currentPeriod) periods.add(p);
  });
  if (includeKnownSynced) {
    Object.keys(cloudBackupState.archiveHashes || {}).forEach((p) => {
      if (api.isValidPeriodKey(p) && p < currentPeriod) periods.add(p);
    });
    Object.keys(cloudBackupState.archiveMeta || {}).forEach((p) => {
      if (api.isValidPeriodKey(p) && p < currentPeriod) periods.add(p);
    });
  }
  return [...periods].sort();
}

function applyClosedArchiveSyncResults(results) {
  let created = 0;
  let drifted = 0;
  (results || []).forEach((r) => {
    if (!r?.periodKey) return;
    const prevMeta = cloudBackupState.archiveMeta[r.periodKey] || {};
    cloudBackupState.archiveMeta[r.periodKey] = summarizeBackupMeta(r.meta) || prevMeta;
    if (r.status === 'created') {
      cloudBackupState.archiveHashes[r.periodKey] = r.localHash;
      delete cloudBackupState.archiveDrift[r.periodKey];
      created += 1;
    } else if (r.status === 'synced') {
      cloudBackupState.archiveHashes[r.periodKey] = r.remoteHash;
      delete cloudBackupState.archiveDrift[r.periodKey];
    } else if (r.status === 'drift') {
      cloudBackupState.archiveDrift[r.periodKey] = true;
      drifted += 1;
    }
  });
  saveCloudBackupState();
  return { created, drifted };
}

function scheduleCloudBackupRolloverCheck(reason = 'app-open') {
  const uid = squadAuth.user?.uid;
  if (!uid || cloudBackupUI.rolloverDoneForUid === uid) return;
  clearTimeout(cloudBackupUI.rolloverTimer);
  cloudBackupUI.rolloverTimer = setTimeout(() => {
    cloudBackupUI.rolloverTimer = null;
    checkCloudBackupRolloverAndArchives(reason);
  }, 1200);
}

async function checkCloudBackupRolloverAndArchives(reason = 'app-open') {
  const api = getCloudBackupAPI();
  const uid = squadAuth.user?.uid;
  if (!api || !uid || !state) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (cloudBackupUI.rolloverInFlight || cloudBackupUI.busy) return;
  ensureCloudBackupStateForUid(uid);
  if (!passesCloudBackupWipeGuard()) return;

  cloudBackupUI.rolloverInFlight = true;
  try {
    const now = Date.now();
    const curPeriod = api.getCurrentHalfYearPeriod(new Date(now));
    const closedPeriods = getAllClosedPeriods(curPeriod, true);
    const specs = closedPeriods
      .map((p) => buildCloudPeriodPayload(p, { docType: 'archive', excludeActiveDraft: false }))
      .filter((s) => s.workoutCount > 0 || s.dataObj.bodyLogs.length > 0 || Boolean(cloudBackupState.archiveHashes[s.periodKey]));

    if (specs.length) {
      const results = await api.runClosedArchiveSync({
        currentPeriodKey: curPeriod,
        closedPeriodSpecs: specs,
        now
      });
      if (squadAuth.user?.uid !== uid) return;
      applyClosedArchiveSyncResults(results);
    }

    cloudBackupState.lastRolloverCheckAt = now;
    saveCloudBackupState();
    cloudBackupUI.rolloverDoneForUid = uid;
    if (ui.tab === 'settings' && !ui.settingsSub) render();
  } catch {
    // Silent on app open; never block workout logging or show intrusive popups
  } finally {
    cloudBackupUI.rolloverInFlight = false;
  }
}

async function markCloudArchiveDriftForDate(dt) {
  const api = getCloudBackupAPI();
  const uid = squadAuth.user?.uid;
  if (!api || !dt || !state) return;
  const periodKey = api.getHalfYearPeriod(dt);
  if (!periodKey || periodKey >= api.getCurrentHalfYearPeriod()) return;
  if (uid) ensureCloudBackupStateForUid(uid);
  const syncedHash = cloudBackupState.archiveHashes?.[periodKey];
  if (!syncedHash) return;

  try {
    const spec = buildCloudPeriodPayload(periodKey, { docType: 'archive', excludeActiveDraft: false });
    const localHash = await api.computeBackupHash(spec.dataObj);
    if (localHash !== syncedHash) {
      cloudBackupState.archiveDrift[periodKey] = true;
    } else {
      delete cloudBackupState.archiveDrift[periodKey];
    }
    saveCloudBackupState();
    if (ui.tab === 'settings' && !ui.settingsSub) render();
  } catch {
    // Non-fatal
  }
}

async function rewriteCloudArchive(periodKey) {
  if (cloudBackupUI.busy || cloudBackupUI.rewritingPeriod) return;
  const api = getCloudBackupAPI();
  if (!api || !squadAuth.user) {
    cloudBackupUI.errorMsg = 'Sign in on the Squad tab first.';
    render();
    return;
  }
  if (!api.isValidPeriodKey(periodKey)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    cloudBackupUI.errorMsg = 'You are offline. Local data is safe — try again when connected.';
    render();
    return;
  }
  const spec = buildCloudPeriodPayload(periodKey, { docType: 'archive', excludeActiveDraft: false });
  if (!confirm(`Rewrite cloud archive ${periodKey} (${spec.workoutCount} workouts) with your current local data?`)) {
    return;
  }

  ensureCloudBackupStateForUid(squadAuth.user.uid);
  cloudBackupUI.rewritingPeriod = periodKey;
  cloudBackupUI.errorMsg = '';
  cloudBackupUI.statusMsg = `Rewriting archive ${periodKey}...`;
  render();
  try {
    const now = Date.now();
    const savedMeta = await api.saveArchivePeriod(periodKey, {
      ...spec,
      docType: 'archive',
      createdAt: now,
      updatedAt: now
    });
    cloudBackupState.archiveHashes[periodKey] = savedMeta.hash;
    delete cloudBackupState.archiveDrift[periodKey];
    cloudBackupState.archiveMeta[periodKey] = summarizeBackupMeta(savedMeta);
    saveCloudBackupState();
    cloudBackupUI.rewritingPeriod = '';
    cloudBackupUI.statusMsg = `Rewrote archive ${periodKey}`;
    toast(`Archive ${periodKey} updated`);
    render();
  } catch (err) {
    cloudBackupUI.rewritingPeriod = '';
    cloudBackupUI.statusMsg = '';
    const fb = getSquadFirebase();
    cloudBackupUI.errorMsg = fb?.mapFirestoreError ? fb.mapFirestoreError(err) : (err?.message || 'Failed to rewrite archive.');
    render();
  }
}

async function runManualCloudBackup() {
  if (cloudBackupUI.busy || cloudBackupUI.rewritingPeriod) return;
  const api = getCloudBackupAPI();
  if (!api || !squadAuth.user) {
    cloudBackupUI.errorMsg = 'Sign in on the Squad tab first.';
    render();
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    cloudBackupUI.errorMsg = 'You are offline. Local data is safe — try again when connected.';
    render();
    return;
  }
  ensureCloudBackupStateForUid(squadAuth.user.uid);
  if (!passesCloudBackupWipeGuard()) {
    cloudBackupUI.errorMsg = 'Backup paused: local workout history is empty while previous backups exist.';
    render();
    return;
  }

  cloudBackupUI.busy = true;
  cloudBackupUI.errorMsg = '';
  cloudBackupUI.statusMsg = 'Checking changes & uploading...';
  render();
  try {
    const now = Date.now();
    const curPeriod = api.getCurrentHalfYearPeriod(new Date(now));
    const periodSpec = buildCloudPeriodPayload(curPeriod, { docType: 'slot', excludeActiveDraft: true });
    const configSpec = buildCloudConfigPayload();

    const slotResult = await api.runSmartBackup({
      currentPeriodKey: curPeriod,
      periodSpec,
      configSpec,
      now,
      ensureClosedArchive: async (oldPeriodKey) => {
        const localOld = buildCloudPeriodPayload(oldPeriodKey, { docType: 'archive', excludeActiveDraft: false });
        if (localOld.workoutCount > 0 || localOld.dataObj.bodyLogs.length > 0) {
          const saved = await api.saveArchivePeriod(oldPeriodKey, { ...localOld, docType: 'archive', createdAt: now, updatedAt: now });
          cloudBackupState.archiveHashes[oldPeriodKey] = saved.hash;
          delete cloudBackupState.archiveDrift[oldPeriodKey];
          cloudBackupState.archiveMeta[oldPeriodKey] = summarizeBackupMeta(saved);
          saveCloudBackupState();
          return true;
        }
        return false; // Let runSmartSlotBackup copy the stale latest doc safely
      }
    });

    const closedPeriods = getAllClosedPeriods(curPeriod, true);
    const closedSpecs = closedPeriods
      .map((p) => buildCloudPeriodPayload(p, { docType: 'archive', excludeActiveDraft: false }))
      .filter((s) => s.workoutCount > 0 || s.dataObj.bodyLogs.length > 0 || Boolean(cloudBackupState.archiveHashes[s.periodKey]));
    let archSummary = { created: 0, drifted: 0 };
    if (closedSpecs.length) {
      const archResults = await api.runClosedArchiveSync({
        currentPeriodKey: curPeriod,
        closedPeriodSpecs: closedSpecs,
        now
      });
      archSummary = applyClosedArchiveSyncResults(archResults);
    }

    cloudBackupPrefs.lastCloudBackupAt = now;
    cloudBackupPrefs.lastPeriodKey = curPeriod;
    saveCloudBackupPrefs();

    // Refresh slot/archive metadata cache so sizes & rows stay accurate
    try {
      const fresh = await api.listBackupMetadata();
      cacheMetadataSummary(fresh);
      cloudBackupUI.settingsMetaFetchedForUid = squadAuth.user.uid;
    } catch {
      if (slotResult.latestMeta) cloudBackupState.cachedSlotMeta.latest = summarizeBackupMeta(slotResult.latestMeta);
      if (slotResult.configMeta) cloudBackupState.cachedSlotMeta.config = summarizeBackupMeta(slotResult.configMeta);
      saveCloudBackupState();
    }
    cloudBackupState.pendingBackup = false;
    saveCloudBackupState();

    const parts = [];
    if (slotResult.slotAction === 'skipped-unchanged') parts.push('Already up to date');
    else if (slotResult.promotedAnchor) parts.push(`Backed up ${curPeriod} (rotated previous & anchor)`);
    else if (slotResult.promotedPrevious) parts.push(`Backed up ${curPeriod} (saved previous)`);
    else if (slotResult.archivedRollover) parts.push(`Rolled over to ${curPeriod} (archived ${slotResult.archivedRollover})`);
    else parts.push(`Backed up ${curPeriod}`);
    if (slotResult.configAction === 'written') parts.push('config updated');
    if (archSummary.created > 0) parts.push(`${archSummary.created} archive${archSummary.created === 1 ? '' : 's'} created`);
    if (archSummary.drifted > 0) parts.push(`${archSummary.drifted} archive${archSummary.drifted === 1 ? '' : 's'} out of sync`);

    cloudBackupUI.busy = false;
    cloudBackupUI.statusMsg = parts.join(' · ');
    toast(slotResult.slotAction === 'skipped-unchanged' && slotResult.configAction !== 'written' ? 'Already up to date' : 'Cloud backup saved');
    render();
  } catch (err) {
    cloudBackupUI.busy = false;
    cloudBackupUI.statusMsg = '';
    const fb = getSquadFirebase();
    cloudBackupUI.errorMsg = fb?.mapFirestoreError ? fb.mapFirestoreError(err) : (err?.message || 'Cloud backup failed.');
    render();
  }
}

function cacheMetadataSummary(summary) {
  if (!summary) return;
  if (summary.backups && typeof summary.backups === 'object') {
    cloudBackupState.cachedSlotMeta = {};
    Object.entries(summary.backups).forEach(([slot, m]) => {
      const s = summarizeBackupMeta(m);
      if (s) cloudBackupState.cachedSlotMeta[slot] = s;
    });
    const latestUpd = Number(summary.backups.latest?.updatedAt) || 0;
    if (latestUpd > (cloudBackupPrefs.lastCloudBackupAt || 0)) {
      cloudBackupPrefs.lastCloudBackupAt = latestUpd;
      saveCloudBackupPrefs();
    }
  }
  if (summary.archives && typeof summary.archives === 'object') {
    const nextArchives = {};
    Object.entries(summary.archives).forEach(([p, m]) => {
      const s = summarizeBackupMeta(m);
      if (s) nextArchives[p] = s;
    });
    cloudBackupState.archiveMeta = nextArchives;
  }
  saveCloudBackupState();
}

function scheduleEmptyDataWipeGuard(user) {
  if (!user?.uid) return;
  ensureCloudBackupStateForUid(user.uid);
  clearTimeout(cloudBackupUI.wipeGuard.timer);

  if (getTotalLocalWorkoutCount() > 0) {
    cloudBackupUI.wipeGuard.blocked = false;
    cloudBackupUI.wipeGuard.checking = false;
    cloudBackupUI.wipeGuard.summary = null;
    if (cloudBackupState.cloudBackupCheckedForUid !== user.uid) {
      cloudBackupState.cloudBackupCheckedForUid = user.uid;
      saveCloudBackupState();
    }
    scheduleCloudBackupRolloverCheck('auth-ready');
    if (cloudBackupState.pendingBackup && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      setTimeout(() => triggerCloudAutoBackup('offline-retry'), 1600);
    }
    return;
  }

  // Empty local history!
  if (cloudBackupState.cloudBackupCheckedForUid === user.uid) {
    cloudBackupUI.wipeGuard.blocked = false;
    if (cloudBackupState.pendingBackup && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      setTimeout(() => triggerCloudAutoBackup('offline-retry'), 1600);
    }
    return;
  }

  // Block ALL auto-backups, auto-archiving, and offline retries until verified
  cloudBackupUI.wipeGuard.blocked = true;
  cloudBackupUI.wipeGuard.checking = true;
  cloudBackupUI.wipeGuard.error = '';
  cloudBackupUI.wipeGuard.timer = setTimeout(() => {
    cloudBackupUI.wipeGuard.timer = null;
    runEmptyDataWipeGuardCheck(user.uid, true);
  }, 500);
}

async function runEmptyDataWipeGuardCheck(uid = squadAuth.user?.uid, openModalOnFound = true) {
  const api = getCloudBackupAPI();
  if (!api || !uid || !state) return;
  ensureCloudBackupStateForUid(uid);

  if (getTotalLocalWorkoutCount() > 0) {
    cloudBackupUI.wipeGuard.blocked = false;
    cloudBackupUI.wipeGuard.checking = false;
    cloudBackupState.cloudBackupCheckedForUid = uid;
    saveCloudBackupState();
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    cloudBackupUI.wipeGuard.checking = false;
    cloudBackupUI.wipeGuard.blocked = true;
    cloudBackupUI.wipeGuard.error = 'Offline — auto-backup paused until cloud history can be checked.';
    if (ui.tab === 'settings' && !ui.settingsSub) render();
    return;
  }

  cloudBackupUI.wipeGuard.checking = true;
  cloudBackupUI.wipeGuard.blocked = true;
  cloudBackupUI.wipeGuard.error = '';
  try {
    const summary = await api.listBackupMetadata();
    if (squadAuth.user?.uid !== uid) return;
    cacheMetadataSummary(summary);
    cloudBackupUI.wipeGuard.checking = false;
    cloudBackupUI.wipeGuard.summary = summary;
    cloudBackupUI.settingsMetaFetchedForUid = uid;

    if (summary.hasAnyWorkoutData) {
      cloudBackupUI.wipeGuard.blocked = true;
      if (openModalOnFound && ui.modal !== 'detail') {
        openDetailModal({ type: 'cloud-wipe-guard', confirmFresh: false });
      } else if (ui.tab === 'settings' && !ui.settingsSub) {
        render();
      }
    } else {
      cloudBackupUI.wipeGuard.blocked = false;
      cloudBackupState.cloudBackupCheckedForUid = uid;
      saveCloudBackupState();
      if (cloudBackupState.pendingBackup) {
        triggerCloudAutoBackup('offline-retry');
      }
      if (ui.tab === 'settings' && !ui.settingsSub) render();
    }
  } catch (err) {
    if (squadAuth.user?.uid !== uid) return;
    cloudBackupUI.wipeGuard.checking = false;
    cloudBackupUI.wipeGuard.blocked = true;
    cloudBackupUI.wipeGuard.error = isNetworkBackupError(err)
      ? 'Offline — auto-backup paused until cloud history can be checked.'
      : (err?.message || 'Could not check cloud backups.');
    if (ui.tab === 'settings' && !ui.settingsSub) render();
  }
}

function mergeDateMapEntries(target, src) {
  const out = target && typeof target === 'object' ? { ...target } : {};
  if (!src || typeof src !== 'object') return out;
  Object.entries(src).forEach(([k, v]) => { out[k] = v; });
  return out;
}

function applyRestoredCloudConfig(cfgData) {
  if (!cfgData || typeof cfgData !== 'object') return false;
  if (Array.isArray(cfgData.sp)) state.sp = cfgData.sp;
  if (Array.isArray(cfgData.ex)) state.ex = cfgData.ex;
  if (cfgData.exNotes && typeof cfgData.exNotes === 'object') state.exNotes = cfgData.exNotes;
  if (cfgData.unit === 'lbs' || cfgData.unit === 'kg') state.unit = cfgData.unit;
  if (Number(cfgData.restSeconds) > 0) state.restSeconds = Number(cfgData.restSeconds);
  if (typeof cfgData.keepAwake === 'boolean') state.keepAwake = cfgData.keepAwake;
  if (cfgData.protein && typeof cfgData.protein === 'object') {
    state.protein = state.protein || { target: 150, logs: {}, presets: DEFAULT_PROTEIN_PRESETS.map((p) => ({ ...p })) };
    if (Number(cfgData.protein.target) > 0) state.protein.target = Number(cfgData.protein.target);
    if (Array.isArray(cfgData.protein.presets)) state.protein.presets = cfgData.protein.presets;
  }
  if (cfgData.muscleTargets && typeof cfgData.muscleTargets === 'object') {
    detailPrefs.muscleTargets = cfgData.muscleTargets;
  }
  if (Number(cfgData.weeklyGoal) >= 1) {
    detailPrefs.weeklyGoal = Math.min(7, Math.max(1, Math.round(Number(cfgData.weeklyGoal))));
  }
  if (typeof cfgData.autoRestOnComplete === 'boolean') detailPrefs.autoRestOnComplete = cfgData.autoRestOnComplete;
  if (typeof cfgData.restAlertEnabled === 'boolean') detailPrefs.restAlertEnabled = cfgData.restAlertEnabled;
  if (typeof cfgData.compactPill === 'boolean') detailPrefs.compactPill = cfgData.compactPill;
  if (typeof cfgData.hidePillOnScroll === 'boolean') detailPrefs.hidePillOnScroll = cfgData.hidePillOnScroll;
  saveDetailPrefs();

  if (cfgData.themeSettings && typeof cfgData.themeSettings === 'object' && cloudBackupPrefs.includeTheme) {
    const ts = cfgData.themeSettings;
    if (ts.mode === 'light' || ts.mode === 'dark') state.theme = ts.mode;
    if (typeof ts.darkAccent === 'string') accentPrefs.dark = ts.darkAccent;
    if (typeof ts.lightAccent === 'string') accentPrefs.light = ts.lightAccent;
    if (typeof saveAccentPrefs === 'function') saveAccentPrefs();
    applyAccentTheme(state.theme);
    return true;
  }
  return false;
}

function replaceLocalPeriodData(periodKey, d) {
  const api = getCloudBackupAPI();
  const safePeriod = String(periodKey || '');
  const src = d && typeof d === 'object' ? d : {};
  const keepLogs = (state.logs || []).filter((l) => l && api.getHalfYearPeriod(l.d) !== safePeriod);
  const newLogs = (Array.isArray(src.logs) ? src.logs : []).filter((l) => l && api.getHalfYearPeriod(l.d) === safePeriod);
  state.logs = [...keepLogs, ...newLogs];

  const keepBody = (state.bodyLogs || []).filter((b) => b && api.getHalfYearPeriod(b.d) !== safePeriod);
  const newBody = (Array.isArray(src.bodyLogs) ? src.bodyLogs : []).filter((b) => b && api.getHalfYearPeriod(b.d) === safePeriod);
  state.bodyLogs = [...keepBody, ...newBody].sort((a, b) => a.d.localeCompare(b.d));

  const replaceDateMap = (existingMap, incomingMap) => {
    const out = {};
    Object.entries(existingMap || {}).forEach(([dt, val]) => {
      if (api.getHalfYearPeriod(dt) !== safePeriod) out[dt] = val;
    });
    Object.entries(incomingMap || {}).forEach(([dt, val]) => {
      if (api.getHalfYearPeriod(dt) === safePeriod) out[dt] = val;
    });
    return out;
  };
  state.sessions = replaceDateMap(state.sessions, src.sessions);
  state.exOrder = replaceDateMap(state.exOrder, src.exOrder);
  state.supersets = replaceDateMap(state.supersets, src.supersets);
  state.hiddenEx = replaceDateMap(state.hiddenEx, src.hiddenEx);
  state.swappedEx = replaceDateMap(state.swappedEx, src.swappedEx);
  state.dayTags = replaceDateMap(state.dayTags, src.dayTags);
  state.protein = state.protein || { target: 150, logs: {}, presets: DEFAULT_PROTEIN_PRESETS.map((p) => ({ ...p })) };
  state.protein.logs = replaceDateMap(state.protein.logs, src.proteinLogs);
}

async function restoreFullHistoryFromCloud(fromSettings = false) {
  const api = getCloudBackupAPI();
  const uid = squadAuth.user?.uid;
  if (!api || !uid || cloudBackupUI.wipeGuard.restoring) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    cloudBackupUI.wipeGuard.error = 'You are offline. Connect to restore from cloud.';
    cloudBackupUI.errorMsg = cloudBackupUI.wipeGuard.error;
    render();
    return;
  }
  if (fromSettings && getTotalLocalWorkoutCount() > 0) {
    if (!confirm('Restore full history from cloud? A local safety backup will be saved first before merging your archives and latest snapshot.')) {
      return;
    }
  }

  cloudBackupUI.wipeGuard.restoring = true;
  cloudBackupUI.wipeGuard.error = '';
  cloudBackupUI.errorMsg = '';
  cloudBackupUI.statusMsg = 'Downloading & verifying cloud backup...';
  render();
  try {
    const restored = await api.restoreFullCloudBackup(fromSettings ? null : (cloudBackupUI.wipeGuard.summary || null), 'latest');
    if (squadAuth.user?.uid !== uid) return;

    const badDoc = restored.periods.find((p) => !p.hashValid) || (restored.config && !restored.config.hashValid ? restored.config : null);
    if (badDoc) {
      throw new Error('Cloud backup integrity check failed (SHA-256 mismatch). Nothing was overwritten.');
    }

    // Mandatory local safety snapshot before mutating local state
    await runAutoBackupNow(true);

    const logMap = new Map();
    const logTsMap = new Map();
    const bodyMap = new Map();
    let nextSessions = { ...(state.sessions || {}) };
    let nextExOrder = { ...(state.exOrder || {}) };
    let nextSupersets = { ...(state.supersets || {}) };
    let nextHiddenEx = { ...(state.hiddenEx || {}) };
    let nextSwappedEx = { ...(state.swappedEx || {}) };
    let nextDayTags = { ...(state.dayTags || {}) };
    let nextProteinLogs = { ...(state.protein?.logs || {}) };

    restored.periods.forEach((p) => {
      const d = p.data || {};
      const docUpdatedAt = Number(p.meta?.updatedAt) || 0;
      (Array.isArray(d.logs) ? d.logs : []).forEach((l) => {
        if (!l?.d || !l?.ex) return;
        const key = `${l.d}|${l.ex}`;
        const ts = Number(l.updatedAt) || docUpdatedAt;
        if (!logMap.has(key) || ts >= (logTsMap.get(key) || 0)) {
          logMap.set(key, l);
          logTsMap.set(key, ts);
        }
      });
      (Array.isArray(d.bodyLogs) ? d.bodyLogs : []).forEach((b) => {
        if (b?.d) bodyMap.set(b.d, b);
      });
      nextSessions = mergeDateMapEntries(nextSessions, d.sessions);
      nextExOrder = mergeDateMapEntries(nextExOrder, d.exOrder);
      nextSupersets = mergeDateMapEntries(nextSupersets, d.supersets);
      nextHiddenEx = mergeDateMapEntries(nextHiddenEx, d.hiddenEx);
      nextSwappedEx = mergeDateMapEntries(nextSwappedEx, d.swappedEx);
      nextDayTags = mergeDateMapEntries(nextDayTags, d.dayTags);
      nextProteinLogs = mergeDateMapEntries(nextProteinLogs, d.proteinLogs);

      if (p.docType === 'archive' && p.meta?.hash) {
        cloudBackupState.archiveHashes[p.periodKey] = String(p.meta.hash);
        delete cloudBackupState.archiveDrift[p.periodKey];
      }
    });

    (state.logs || []).forEach((l) => {
      if (l?.d && l?.ex && !logMap.has(`${l.d}|${l.ex}`)) logMap.set(`${l.d}|${l.ex}`, l);
    });
    (state.bodyLogs || []).forEach((b) => {
      if (b?.d && !bodyMap.has(b.d)) bodyMap.set(b.d, b);
    });

    state.logs = [...logMap.values()];
    state.bodyLogs = [...bodyMap.values()].sort((a, b) => a.d.localeCompare(b.d));
    state.sessions = nextSessions;
    state.exOrder = nextExOrder;
    state.supersets = nextSupersets;
    state.hiddenEx = nextHiddenEx;
    state.swappedEx = nextSwappedEx;
    state.dayTags = nextDayTags;
    state.protein = state.protein || { target: 150, logs: {}, presets: DEFAULT_PROTEIN_PRESETS.map((p) => ({ ...p })) };
    state.protein.logs = nextProteinLogs;

    if (restored.config?.data) {
      applyRestoredCloudConfig(restored.config.data);
    }

    state = migrateState(state);
    await DB.set(state);
    cacheMetadataSummary(restored.metaSummary);
    cloudBackupState.lastKnownTotalWorkouts = getTotalLocalWorkoutCount();
    cloudBackupState.cloudBackupCheckedForUid = uid;
    cloudBackupState.pendingBackup = false;
    saveCloudBackupState();

    cloudBackupUI.wipeGuard.restoring = false;
    cloudBackupUI.wipeGuard.blocked = false;
    cloudBackupUI.wipeGuard.summary = null;
    cloudBackupUI.wipeGuard.error = '';
    cloudBackupUI.statusMsg = `Restored ${getTotalLocalWorkoutCount()} workouts from cloud`;
    if (squadAuth.groupCode) triggerSquadAutoSync('cloud-restore');
    if (ui.modal === 'detail' && ui.detail?.type === 'cloud-wipe-guard') closeModalSmooth();
    toast('Full history restored from cloud');
    render();
  } catch (err) {
    cloudBackupUI.wipeGuard.restoring = false;
    const fb = getSquadFirebase();
    const msg = fb?.mapFirestoreError ? fb.mapFirestoreError(err) : (err?.message || 'Restore failed.');
    cloudBackupUI.wipeGuard.error = msg;
    cloudBackupUI.errorMsg = msg;
    cloudBackupUI.statusMsg = '';
    render();
  }
}

function confirmStartFreshWithoutRestore() {
  const uid = squadAuth.user?.uid;
  if (!uid) return;
  ensureCloudBackupStateForUid(uid);
  cloudBackupState.cloudBackupCheckedForUid = uid;
  cloudBackupState.lastKnownTotalWorkouts = getTotalLocalWorkoutCount();
  saveCloudBackupState();
  cloudBackupUI.wipeGuard.blocked = false;
  cloudBackupUI.wipeGuard.summary = null;
  cloudBackupUI.wipeGuard.error = '';
  cloudBackupUI.statusMsg = 'Starting fresh — auto-backups unlocked';
  closeModalSmooth();
  toast('Auto-backups unlocked');
  render();
}

async function refreshCloudBackupMetadataOnOpen() {
  const api = getCloudBackupAPI();
  const uid = squadAuth.user?.uid;
  if (!api || !uid) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (cloudBackupUI.settingsMetaInFlight || cloudBackupUI.settingsMetaFetchedForUid === uid) return;
  ensureCloudBackupStateForUid(uid);
  cloudBackupUI.settingsMetaInFlight = true;
  try {
    const summary = await api.listBackupMetadata();
    if (squadAuth.user?.uid !== uid) return;
    cacheMetadataSummary(summary);
    cloudBackupUI.settingsMetaFetchedForUid = uid;
    if (getTotalLocalWorkoutCount() === 0 && cloudBackupState.cloudBackupCheckedForUid !== uid && summary.hasAnyWorkoutData) {
      cloudBackupUI.wipeGuard.blocked = true;
      cloudBackupUI.wipeGuard.summary = summary;
    }
    if (ui.tab === 'settings' && !ui.settingsSub) render();
  } catch {
    // Keep cached metadata silently
  } finally {
    cloudBackupUI.settingsMetaInFlight = false;
  }
}

function scheduleCloudCatchupSync(reason = 'catchup', dateStr = null) {
  const uid = squadAuth.user?.uid;
  if (!uid || !getCloudBackupAPI()) return;
  if (dateStr) {
    const api = getCloudBackupAPI();
    const p = api.getHalfYearPeriod(dateStr);
    if (p && p < api.getCurrentHalfYearPeriod()) return; // Past periods use drift badge, never silent overwrite
  }
  if (isWipeGuardBlocking(uid)) return;
  clearTimeout(cloudBackupUI.catchupTimer);
  cloudBackupUI.catchupTimer = setTimeout(() => {
    cloudBackupUI.catchupTimer = null;
    triggerCloudAutoBackup('catchup', { source: reason });
  }, 2000);
}

// Fire-and-forget automatic backup obeying triggerMode, wipe guard, and offline retry
async function triggerCloudAutoBackup(reason = 'finish-workout', opts = {}) {
  const api = getCloudBackupAPI();
  const uid = squadAuth.user?.uid;
  if (!api || !uid || !state) return;
  if (!cloudBackupPrefs.autoEnabled && reason !== 'offline-retry') return;

  const mode = VALID_TRIGGER_MODES.has(cloudBackupPrefs.triggerMode) ? cloudBackupPrefs.triggerMode : 'both';
  if (reason === 'start-workout' && mode === 'finish') return;
  if (reason === 'finish-workout' && mode === 'start') return;

  ensureCloudBackupStateForUid(uid);
  // Empty-data wipe guard: never overwrite cloud data while unresolved
  if (isWipeGuardBlocking(uid)) return;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    cloudBackupState.pendingBackup = true;
    saveCloudBackupState();
    return;
  }

  if (cloudBackupUI.autoInFlight || cloudBackupUI.busy) {
    cloudBackupUI.autoFollowup = { reason, opts };
    return;
  }

  cloudBackupUI.autoInFlight = true;
  try {
    const now = Date.now();
    const curPeriod = api.getCurrentHalfYearPeriod(new Date(now));
    const periodSpec = buildCloudPeriodPayload(curPeriod, {
      docType: 'slot',
      excludeActiveDraft: true,
      activeSessionId: opts.activeSessionId || null
    });
    const configSpec = buildCloudConfigPayload();
    const slotResult = await api.runSmartBackup({
      currentPeriodKey: curPeriod,
      periodSpec,
      configSpec,
      now,
      ensureClosedArchive: async (oldPeriodKey) => {
        const localOld = buildCloudPeriodPayload(oldPeriodKey, { docType: 'archive', excludeActiveDraft: false });
        if (localOld.workoutCount > 0 || localOld.dataObj.bodyLogs.length > 0) {
          const saved = await api.saveArchivePeriod(oldPeriodKey, { ...localOld, docType: 'archive', createdAt: now, updatedAt: now });
          cloudBackupState.archiveHashes[oldPeriodKey] = saved.hash;
          delete cloudBackupState.archiveDrift[oldPeriodKey];
          cloudBackupState.archiveMeta[oldPeriodKey] = summarizeBackupMeta(saved);
          saveCloudBackupState();
          return true;
        }
        return false;
      }
    });
    if (squadAuth.user?.uid !== uid) return;

    if (slotResult.latestMeta) {
      cloudBackupState.cachedSlotMeta.latest = summarizeBackupMeta(slotResult.latestMeta);
    }
    if (slotResult.configMeta) {
      cloudBackupState.cachedSlotMeta.config = summarizeBackupMeta(slotResult.configMeta);
    }
    cloudBackupState.pendingBackup = false;
    cloudBackupState.lastKnownTotalWorkouts = Math.max(cloudBackupState.lastKnownTotalWorkouts || 0, getTotalLocalWorkoutCount());
    saveCloudBackupState();
    cloudBackupPrefs.lastCloudBackupAt = now;
    cloudBackupPrefs.lastPeriodKey = curPeriod;
    saveCloudBackupPrefs();
    if (ui.tab === 'settings' && !ui.settingsSub) render();
  } catch (err) {
    if (squadAuth.user?.uid !== uid) return;
    if (isNetworkBackupError(err)) {
      cloudBackupState.pendingBackup = true;
      saveCloudBackupState();
    }
  } finally {
    cloudBackupUI.autoInFlight = false;
    if (cloudBackupUI.autoFollowup && squadAuth.user?.uid === uid) {
      const next = cloudBackupUI.autoFollowup;
      cloudBackupUI.autoFollowup = null;
      triggerCloudAutoBackup(next.reason, next.opts);
    }
  }
}

function initCloudBackupLifecycle() {
  window.addEventListener('online', () => {
    const uid = squadAuth.user?.uid;
    if (!uid) return;
    if (isWipeGuardBlocking(uid) && getTotalLocalWorkoutCount() === 0) {
      runEmptyDataWipeGuardCheck(uid, true);
      return;
    }
    if (cloudBackupState.pendingBackup) {
      triggerCloudAutoBackup('offline-retry');
    }
    if (cloudBackupUI.rolloverDoneForUid !== uid) {
      scheduleCloudBackupRolloverCheck('reconnect');
    }
  });
}

function renderCloudWipeGuardSheet(d) {
  const summary = cloudBackupUI.wipeGuard.summary || {};
  const total = Math.max(0, Math.round(Number(summary.totalCloudWorkouts) || 0));
  const lastDate = summary.lastWorkoutDate || '—';
  const archiveCount = Math.max(0, Math.round(Number(summary.archiveCount) || 0));
  const restoring = Boolean(cloudBackupUI.wipeGuard.restoring);
  const errHtml = cloudBackupUI.wipeGuard.error
    ? `<div class="squad-alert is-error" role="alert" style="margin-top:8px">${esc(cloudBackupUI.wipeGuard.error)}</div>`
    : '';

  if (d?.confirmFresh) {
    const body = `
      <div class="detail-section">
        <p style="margin:0 0 12px">Start fresh on this device? Automatic backups will unlock and back up your new workouts going forward. Existing closed half-year archives remain safe in Firestore until you explicitly rewrite them.</p>
        ${errHtml}
        <div class="cb-modal-actions">
          <button type="button" class="ghost" data-action="cb-wipe-cancel-fresh" ${restoring ? 'disabled' : ''}>Go Back</button>
          <button type="button" class="danger" data-action="cb-wipe-confirm-fresh" ${restoring ? 'disabled' : ''}>Confirm Start Fresh</button>
        </div>
      </div>
    `;
    return renderDetailModalShell('Confirm Start Fresh', 'Unlocks automatic cloud backups', body);
  }

  const body = `
    <div class="detail-section">
      <p class="muted" style="margin:0 0 12px">Your device has no local workouts yet, but we found an existing IronLog cloud backup. Automatic backups are paused so nothing is overwritten.</p>
      <div class="cb-wipe-stats">
        <div class="cb-wipe-stat">
          <div class="cb-wipe-stat-label">Cloud Workouts</div>
          <div class="cb-wipe-stat-val num">${esc(total)}</div>
        </div>
        <div class="cb-wipe-stat">
          <div class="cb-wipe-stat-label">Last Workout</div>
          <div class="cb-wipe-stat-val num">${esc(lastDate)}</div>
        </div>
        <div class="cb-wipe-stat">
          <div class="cb-wipe-stat-label">Archives</div>
          <div class="cb-wipe-stat-val num">${esc(archiveCount)}</div>
        </div>
      </div>
      ${errHtml}
      <div class="cb-modal-actions is-stacked" style="margin-top:14px">
        <button type="button" class="primary" data-action="cb-wipe-restore" ${restoring ? 'disabled' : ''}>${restoring ? 'Restoring Full History...' : 'Restore Full History'}</button>
        <button type="button" class="ghost" data-action="cb-wipe-start-fresh" ${restoring ? 'disabled' : ''}>Start Fresh Instead</button>
      </div>
    </div>
  `;
  return renderDetailModalShell('Restore from Cloud?', `${total} workout${total === 1 ? '' : 's'} found in your account`, body);
}

async function downloadCloudSnapshotJson(kind, id) {
  const api = getCloudBackupAPI();
  if (!api || !squadAuth.user || !ui.detail) return;
  ui.detail.busy = true;
  ui.detail.error = '';
  render();
  try {
    const loaded = kind === 'archive' ? await api.loadArchivePeriod(id) : await api.loadBackupSlot(id);
    if (!loaded) throw new Error('Snapshot not found in cloud.');
    if (!loaded.hashValid) throw new Error('Snapshot integrity check failed (SHA-256 mismatch).');
    const d = loaded.data || {};
    const exportObj = {
      ...state,
      logs: Array.isArray(d.logs) ? d.logs : [],
      bodyLogs: Array.isArray(d.bodyLogs) ? d.bodyLogs : [],
      sessions: d.sessions && typeof d.sessions === 'object' ? d.sessions : {},
      exOrder: d.exOrder && typeof d.exOrder === 'object' ? d.exOrder : {},
      supersets: d.supersets && typeof d.supersets === 'object' ? d.supersets : {},
      hiddenEx: d.hiddenEx && typeof d.hiddenEx === 'object' ? d.hiddenEx : {},
      swappedEx: d.swappedEx && typeof d.swappedEx === 'object' ? d.swappedEx : {},
      dayTags: d.dayTags && typeof d.dayTags === 'object' ? d.dayTags : {},
      protein: {
        target: Number(state?.protein?.target) || 150,
        presets: Array.isArray(state?.protein?.presets) ? state.protein.presets : [],
        logs: d.proteinLogs && typeof d.proteinLogs === 'object' ? d.proteinLogs : {}
      }
    };
    const fname = `ironlog-${kind === 'archive' ? 'archive' : 'slot'}-${id}-${d.periodKey || id}.json`;
    const ok = await exportFile(JSON.stringify(exportObj, null, 2), fname, 'application/json');
    if (ui.detail) ui.detail.busy = false;
    if (ok) toast('Snapshot JSON ready');
    render();
  } catch (err) {
    if (ui.detail) {
      ui.detail.busy = false;
      ui.detail.error = err?.message || 'Could not download snapshot.';
    }
    render();
  }
}

async function restoreCloudSnapshot(kind, id, restoreConfig = false) {
  const api = getCloudBackupAPI();
  const uid = squadAuth.user?.uid;
  if (!api || !uid || !ui.detail) return;
  ui.detail.busy = true;
  ui.detail.error = '';
  render();
  try {
    const loaded = kind === 'archive' ? await api.loadArchivePeriod(id) : await api.loadBackupSlot(id);
    if (!loaded) throw new Error('Snapshot not found in cloud.');
    if (!loaded.hashValid) throw new Error('Snapshot integrity check failed (SHA-256 mismatch).');

    const periodKey = String(loaded.meta?.periodKey || loaded.data?.periodKey || id);
    if (!api.isValidPeriodKey(periodKey)) throw new Error('Invalid snapshot period key.');

    // Mandatory local safety snapshot before mutating local state
    await runAutoBackupNow(true);

    replaceLocalPeriodData(periodKey, loaded.data);

    if (kind === 'slot' && restoreConfig) {
      const cfgLoaded = await api.loadBackupSlot('config');
      if (cfgLoaded && cfgLoaded.hashValid && cfgLoaded.data) {
        applyRestoredCloudConfig(cfgLoaded.data);
      }
    }

    state = migrateState(state);
    await DB.set(state);
    if (kind === 'archive' && loaded.meta?.hash) {
      cloudBackupState.archiveHashes[periodKey] = String(loaded.meta.hash);
      delete cloudBackupState.archiveDrift[periodKey];
    }
    cloudBackupState.lastKnownTotalWorkouts = getTotalLocalWorkoutCount();
    cloudBackupState.cloudBackupCheckedForUid = uid;
    cloudBackupState.pendingBackup = false;
    saveCloudBackupState();

    if (squadAuth.groupCode) triggerSquadAutoSync('cloud-restore');
    cloudBackupUI.statusMsg = `Restored ${periodKey} from ${kind === 'archive' ? 'archive' : id}`;
    closeModalSmooth();
    toast(`Restored ${periodKey}`);
    render();
  } catch (err) {
    if (ui.detail) {
      ui.detail.busy = false;
      const fb = getSquadFirebase();
      ui.detail.error = fb?.mapFirestoreError ? fb.mapFirestoreError(err) : (err?.message || 'Restore failed.');
    }
    render();
  }
}

async function deleteCloudSnapshot(kind, id) {
  const api = getCloudBackupAPI();
  const uid = squadAuth.user?.uid;
  if (!api || !uid || !ui.detail) return;
  ui.detail.busy = true;
  ui.detail.error = '';
  render();
  try {
    if (kind === 'archive') {
      await api.deleteArchivePeriod(id);
      delete cloudBackupState.archiveMeta[id];
      delete cloudBackupState.archiveHashes[id];
      delete cloudBackupState.archiveDrift[id];
    } else {
      await api.deleteBackupSlot(id);
      delete cloudBackupState.cachedSlotMeta[id];
    }
    saveCloudBackupState();
    cloudBackupUI.statusMsg = `Deleted ${kind === 'archive' ? `archive ${id}` : `${id} snapshot`}`;
    closeModalSmooth();
    toast('Snapshot deleted');
    render();
  } catch (err) {
    if (ui.detail) {
      ui.detail.busy = false;
      const fb = getSquadFirebase();
      ui.detail.error = fb?.mapFirestoreError ? fb.mapFirestoreError(err) : (err?.message || 'Delete failed.');
    }
    render();
  }
}

function getCloudSnapshotDisplayMeta(kind, id) {
  if (kind === 'archive') return cloudBackupState.archiveMeta?.[id] || null;
  return cloudBackupState.cachedSlotMeta?.[id] || null;
}

function getCloudSlotLabel(id) {
  if (id === 'latest') return 'Latest';
  if (id === 'previous') return 'Previous';
  if (id === 'anchor') return 'Weekly Anchor';
  return id;
}

function renderCloudSnapshotSheet(d) {
  const kind = d.kind === 'archive' ? 'archive' : 'slot';
  const id = String(d.id || '');
  const meta = getCloudSnapshotDisplayMeta(kind, id) || {};
  const label = kind === 'archive' ? `Archive ${id}` : `${getCloudSlotLabel(id)} Snapshot`;
  const periodKey = kind === 'archive' ? id : (meta.periodKey || '—');
  const busy = Boolean(d.busy);
  const encLabel = meta.encoding === 'gzip-base64' ? 'gzip' : 'json';
  const sizeStr = formatCloudBytes(meta.byteSize || 0);
  const rawStr = formatCloudBytes(meta.rawByteSize || 0);
  const subtitle = `${periodKey} · ${formatCloudDateTime(meta.createdAt || meta.updatedAt)}`;
  const errHtml = d.error ? `<div class="squad-alert is-error" role="alert" style="margin-top:8px">${esc(d.error)}</div>` : '';

  if (d.confirmMode === 'restore') {
    const body = `
      <div class="detail-section">
        <p style="margin:0 0 10px">Replace local workouts in <b>${esc(periodKey)}</b> with this snapshot? Other half-year periods stay untouched, and a local safety backup is saved first.</p>
        ${kind === 'slot' ? `
          <div class="cb-toggle-row" style="margin-bottom:12px">
            <div>
              <div class="cb-toggle-title">Also restore cloud config</div>
              <div class="muted" style="font-size:12px">Splits, exercises &amp; goals${cloudBackupPrefs.includeTheme ? ' + theme' : ''}</div>
            </div>
            <button type="button" class="sm fixed ${d.restoreConfig ? 'active' : 'ghost'}" data-action="cb-snap-toggle-cfg" aria-pressed="${Boolean(d.restoreConfig)}">${d.restoreConfig ? 'ON' : 'OFF'}</button>
          </div>
        ` : ''}
        ${errHtml}
        <div class="cb-modal-actions">
          <button type="button" class="ghost" data-action="cb-snap-cancel" ${busy ? 'disabled' : ''}>Cancel</button>
          <button type="button" class="primary" data-action="cb-snap-restore-confirm" ${busy ? 'disabled' : ''}>${busy ? 'Restoring...' : 'Confirm Restore'}</button>
        </div>
      </div>
    `;
    return renderDetailModalShell(`Restore ${label}`, subtitle, body);
  }

  if (d.confirmMode === 'delete') {
    const body = `
      <div class="detail-section">
        <p style="margin:0 0 12px">Permanently delete <b>${esc(label)}</b> and any stored chunks from Firestore? Local workouts on this device are not affected.</p>
        ${errHtml}
        <div class="cb-modal-actions">
          <button type="button" class="ghost" data-action="cb-snap-cancel" ${busy ? 'disabled' : ''}>Cancel</button>
          <button type="button" class="danger" data-action="cb-snap-delete-confirm" ${busy ? 'disabled' : ''}>${busy ? 'Deleting...' : 'Confirm Delete'}</button>
        </div>
      </div>
    `;
    return renderDetailModalShell(`Delete ${label}`, subtitle, body);
  }

  const body = `
    <div class="detail-section">
      <div class="cb-snap-grid">
        <div class="cb-wipe-stat">
          <div class="cb-wipe-stat-label">Workouts</div>
          <div class="cb-wipe-stat-val num">${esc(meta.workoutCount || 0)}</div>
        </div>
        <div class="cb-wipe-stat">
          <div class="cb-wipe-stat-label">Exercises</div>
          <div class="cb-wipe-stat-val num">${esc(meta.prCount || 0)}</div>
        </div>
        <div class="cb-wipe-stat">
          <div class="cb-wipe-stat-label">Last Logged</div>
          <div class="cb-wipe-stat-val num" style="font-size:13px">${esc(meta.lastWorkoutDate || '—')}</div>
        </div>
        <div class="cb-wipe-stat">
          <div class="cb-wipe-stat-label">Encoding</div>
          <div class="cb-wipe-stat-val">${esc(encLabel)}${meta.chunked ? ` · ${meta.chunkCount}c` : ''}</div>
        </div>
        <div class="cb-wipe-stat">
          <div class="cb-wipe-stat-label">Compressed</div>
          <div class="cb-wipe-stat-val num">${esc(sizeStr)}</div>
        </div>
        <div class="cb-wipe-stat">
          <div class="cb-wipe-stat-label">Raw Size</div>
          <div class="cb-wipe-stat-val num">${esc(rawStr)}</div>
        </div>
      </div>
      ${errHtml}
      <div class="cb-modal-actions is-stacked" style="margin-top:14px">
        <button type="button" class="primary" data-action="cb-snap-restore-ask" ${busy ? 'disabled' : ''}>Restore ${esc(periodKey)}</button>
        <button type="button" class="tonal" data-action="cb-snap-download" ${busy ? 'disabled' : ''}>${busy ? 'Preparing...' : 'Download JSON'}</button>
        <button type="button" class="danger" data-action="cb-snap-delete-ask" ${busy ? 'disabled' : ''}>Delete Snapshot</button>
      </div>
    </div>
  `;
  return renderDetailModalShell(label, subtitle, body);
}

function viewSettingsCloudBackupCard() {
  const api = getCloudBackupAPI();
  const curPeriod = api ? api.getCurrentHalfYearPeriod() : '';
  const signedIn = Boolean(squadAuth.user);
  const email = squadAuth.user?.email || '';
  const triggerMode = VALID_TRIGGER_MODES.has(cloudBackupPrefs.triggerMode) ? cloudBackupPrefs.triggerMode : 'both';
  const wipeBlocked = signedIn && isWipeGuardBlocking(squadAuth.user.uid);
  const isSyncing = cloudBackupUI.busy || cloudBackupUI.autoInFlight || Boolean(cloudBackupUI.rewritingPeriod) || cloudBackupUI.wipeGuard.checking || cloudBackupUI.wipeGuard.restoring;
  const totalUsedStr = formatCloudBytes(getTotalCloudBytesUsed());
  const lastStr = formatCloudDateTime(cloudBackupPrefs.lastCloudBackupAt);

  let statusLabel = 'Synced';
  let statusCls = 'is-synced';
  if (isSyncing) { statusLabel = 'Syncing...'; statusCls = ''; }
  else if (wipeBlocked) { statusLabel = 'Backup Paused — Restore Pending'; statusCls = 'is-drift'; }
  else if (cloudBackupState.pendingBackup) { statusLabel = 'Pending Retry'; statusCls = 'is-drift'; }

  const slotRows = signedIn ? ['latest', 'previous', 'anchor'].map((slot) => {
    const meta = cloudBackupState.cachedSlotMeta?.[slot] || null;
    const label = getCloudSlotLabel(slot);
    if (!meta) {
      return `
        <div class="cb-archive-row is-empty">
          <div class="cb-archive-info">
            <div class="cb-archive-period">${esc(label)}</div>
            <div class="muted" style="font-size:11.5px">Empty</div>
          </div>
        </div>
      `;
    }
    const wc = `${meta.workoutCount} workout${meta.workoutCount === 1 ? '' : 's'}`;
    return `
      <button type="button" class="cb-archive-row is-tappable" data-action="cb-open-snapshot" data-kind="slot" data-id="${esc(slot)}">
        <div class="cb-archive-info">
          <div class="cb-archive-head">
            <span class="cb-archive-period">${esc(label)}</span>
            <span class="muted num" style="font-size:11.5px">${esc(formatCloudDateTime(meta.createdAt || meta.updatedAt))}</span>
          </div>
          <div class="muted num" style="font-size:11.5px">${esc(wc)} · ${esc(formatCloudBytes(meta.byteSize))}</div>
        </div>
        <span class="drill-hint" aria-hidden="true">›</span>
      </button>
    `;
  }).join('') : '';

  const closedPeriods = signedIn && api ? getAllClosedPeriods(curPeriod, true).reverse() : [];
  const archiveRows = closedPeriods.map((p) => {
    const hasLocal = buildCloudPeriodPayload(p, { docType: 'archive', excludeActiveDraft: false });
    const meta = cloudBackupState.archiveMeta?.[p] || null;
    const isSynced = Boolean(cloudBackupState.archiveHashes?.[p] || meta);
    const isDrift = Boolean(cloudBackupState.archiveDrift?.[p]);
    const isRewriting = cloudBackupUI.rewritingPeriod === p;
    const countLabel = `${hasLocal.workoutCount} workout${hasLocal.workoutCount === 1 ? '' : 's'}`;
    const sizePart = meta?.byteSize ? ` · ${formatCloudBytes(meta.byteSize)}` : '';
    const badgeHtml = isDrift
      ? `<span class="cb-archive-badge is-drift">Out of sync</span>`
      : isSynced
        ? `<span class="cb-archive-badge is-synced">Synced</span>`
        : `<span class="cb-archive-badge">Pending</span>`;
    return `
      <div class="cb-archive-row-wrap">
        <button type="button" class="cb-archive-row is-tappable" data-action="cb-open-snapshot" data-kind="archive" data-id="${esc(p)}" ${!meta ? 'disabled' : ''}>
          <div class="cb-archive-info">
            <div class="cb-archive-head">
              <span class="cb-archive-period num">${esc(p)}</span>
              ${badgeHtml}
            </div>
            <div class="muted num" style="font-size:11.5px">${esc(countLabel + sizePart)}</div>
          </div>
          ${meta ? '<span class="drill-hint" aria-hidden="true">›</span>' : ''}
        </button>
        ${isDrift ? `<button type="button" class="tonal sm fixed" data-action="cb-rewrite-archive" data-period="${esc(p)}" ${cloudBackupUI.busy || cloudBackupUI.rewritingPeriod ? 'disabled' : ''}>${isRewriting ? 'Saving...' : 'Rewrite'}</button>` : ''}
      </div>
    `;
  }).join('');

  return `
    <div class="card cloud-backup-card">
      <div class="row" style="align-items:flex-start;margin-bottom:8px;gap:8px">
        <div style="min-width:0">
          <div class="cb-card-head">
            <b>Cloud Backup</b>
            ${signedIn ? `<span class="cb-archive-badge ${statusCls}">${esc(statusLabel)}</span>` : ''}
          </div>
          ${signedIn
            ? `<div class="muted" style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(email)}</div>
               <div class="muted num" style="font-size:11.5px">Last: ${esc(lastStr)} · ${esc(totalUsedStr)} used</div>`
            : `<div class="muted">Compressed half-year backups via Firebase</div>`
          }
        </div>
      </div>
      ${signedIn ? `
        ${wipeBlocked ? `
          <div class="cb-wipe-banner">
            <div style="min-width:0">
              <div class="cb-toggle-title">Restore pending</div>
              <div class="muted" style="font-size:12px">${esc(cloudBackupUI.wipeGuard.error || 'Verify existing cloud history before overwriting.')}</div>
            </div>
            <button type="button" class="tonal sm fixed" data-action="cb-check-cloud" ${cloudBackupUI.wipeGuard.checking ? 'disabled' : ''}>${cloudBackupUI.wipeGuard.checking ? 'Checking...' : 'Check Cloud'}</button>
          </div>
        ` : ''}
        <div class="cb-toggle-row" style="margin-bottom:8px">
          <div>
            <div class="cb-toggle-title">Auto-Backup</div>
            <div class="muted" style="font-size:12px">Fire-and-forget background cloud saves</div>
          </div>
          <button type="button" class="sm fixed ${cloudBackupPrefs.autoEnabled ? 'active' : 'ghost'}" data-action="cb-toggle-auto" aria-pressed="${cloudBackupPrefs.autoEnabled}">${cloudBackupPrefs.autoEnabled ? 'ON' : 'OFF'}</button>
        </div>
        <div class="cb-trigger-section">
          <div class="cb-toggle-title" style="margin-bottom:6px">Backup Trigger</div>
          <div class="dm-tabs" role="group" aria-label="Auto-backup trigger mode">
            <button type="button" class="dm-tab-btn ${triggerMode === 'both' ? 'active' : ''}" data-action="cb-trigger-mode" data-mode="both" aria-pressed="${triggerMode === 'both'}">Both</button>
            <button type="button" class="dm-tab-btn ${triggerMode === 'finish' ? 'active' : ''}" data-action="cb-trigger-mode" data-mode="finish" aria-pressed="${triggerMode === 'finish'}">After Finish</button>
            <button type="button" class="dm-tab-btn ${triggerMode === 'start' ? 'active' : ''}" data-action="cb-trigger-mode" data-mode="start" aria-pressed="${triggerMode === 'start'}">On New Workout</button>
          </div>
        </div>
        <div class="cb-toggle-row">
          <div>
            <div class="cb-toggle-title">Include theme &amp; accent colors</div>
            <div class="muted" style="font-size:12px">Off by default so other devices keep their own look</div>
          </div>
          <button type="button" class="sm fixed ${cloudBackupPrefs.includeTheme ? 'active' : 'ghost'}" data-action="cb-toggle-theme" aria-pressed="${cloudBackupPrefs.includeTheme}">${cloudBackupPrefs.includeTheme ? 'ON' : 'OFF'}</button>
        </div>
        <div class="cb-modal-actions" style="margin-top:10px">
          <button type="button" class="tonal sm" data-action="cb-backup-now" ${cloudBackupUI.busy || cloudBackupUI.rewritingPeriod || wipeBlocked ? 'disabled' : ''}>${cloudBackupUI.busy ? 'Saving...' : 'Backup Now'}</button>
          <button type="button" class="primary sm" data-action="cb-restore-full" ${cloudBackupUI.wipeGuard.restoring || cloudBackupUI.busy || !hasAnyCachedCloudBackup() ? 'disabled' : ''}>${cloudBackupUI.wipeGuard.restoring ? 'Restoring...' : 'Restore Full History'}</button>
        </div>
        <div class="cb-archives-section">
          <div class="cb-archives-title">Active Rolling Slots (Current: ${esc(curPeriod || '—')})</div>
          ${slotRows}
        </div>
        ${archiveRows ? `
          <div class="cb-archives-section">
            <div class="cb-archives-title">6-Month Archives</div>
            ${archiveRows}
          </div>
        ` : ''}
        ${cloudBackupUI.statusMsg ? `<div class="squad-alert is-notice" role="status" style="margin-top:8px">${esc(cloudBackupUI.statusMsg)}</div>` : ''}
        ${cloudBackupUI.errorMsg ? `<div class="squad-alert is-error" role="alert" style="margin-top:8px">${esc(cloudBackupUI.errorMsg)}</div>` : ''}
      ` : `
        <p class="muted" style="margin-bottom:10px">Cloud backup uses your Squad account to store compressed half-year snapshots and config in Firestore. Local tracking always works offline.</p>
        <button type="button" class="tonal sm" data-action="cb-go-squad" style="width:100%">Go to Squad Sign In</button>
      `}
    </div>
  `;
}

function viewSettings() {
  if (ui.settingsSub === 'splits') {
    return `<div class="settings-view">${viewSplits()}</div>`;
  }
  const isNative = Boolean(getCapPlugin('Filesystem'));
  const splitCount = Array.isArray(state?.sp) ? state.sp.length : 0;
  const exCount = Array.isArray(state?.ex) ? state.ex.length : 0;
  return `
    <div class="settings-view">
      <h2>Settings</h2>
      <button type="button" class="card settings-nav-card" data-action="open-settings-splits">
        <div class="settings-nav-card-meta">
          <b>Splits &amp; Exercise Library</b>
          <div class="muted num">${splitCount} ${splitCount === 1 ? 'split' : 'splits'} · ${exCount} ${exCount === 1 ? 'exercise' : 'exercises'}</div>
        </div>
        <span class="drill-hint" aria-hidden="true">›</span>
      </button>
      <div class="card">
        <div class="row">
          <div><b>Weight Unit</b><div class="muted">Used for logging & charts</div></div>
          <div class="row fixed" style="width:auto;gap:6px">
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
        <button class="tonal" data-action="toggle-theme" style="width:100%">
          Switch to ${state.theme === 'dark' ? 'Light' : 'Dark'} Mode
        </button>
      </div>

      ${(() => {
        const editMode = ui.accentEditMode || (state.theme === 'light' ? 'light' : 'dark');
        const currentHex = accentPrefs[editMode];
        const isDefault = accentPrefs.dark === DEFAULT_ACCENTS.dark && accentPrefs.light === DEFAULT_ACCENTS.light && !accentPrefs.sync;
        return `
          <div class="card accent-card">
            <div class="accent-card-head">
              <div>
                <b>Accent Color</b>
                <div class="muted num">${accentPrefs.sync ? 'Synced for Dark & Light' : editMode === 'dark' ? 'Dark Mode accent' : 'Light Mode accent'} · <span id="accent-active-label">${currentHex.toUpperCase()}</span></div>
              </div>
              <button class="ghost xs fixed" data-action="accent-reset" ${isDefault ? 'disabled' : ''}>Reset</button>
            </div>
            <div class="accent-mode-bar">
              <div class="accent-seg-group" role="tablist" aria-label="Theme mode for accent color">
                <button type="button" class="accent-seg-btn ${editMode === 'dark' ? 'active' : ''}" data-action="accent-edit-mode" data-mode="dark">
                  <span class="accent-mode-dot" data-mode="dark" style="background:${accentPrefs.dark}"></span>Dark
                </button>
                <button type="button" class="accent-seg-btn ${editMode === 'light' ? 'active' : ''}" data-action="accent-edit-mode" data-mode="light">
                  <span class="accent-mode-dot" data-mode="light" style="background:${accentPrefs.light}"></span>Light
                </button>
              </div>
              <button type="button" class="${accentPrefs.sync ? 'active' : 'ghost'} xs fixed" data-action="accent-sync" aria-pressed="${accentPrefs.sync}">
                ${accentPrefs.sync ? 'Synced' : 'Sync Both'}
              </button>
            </div>
            <div class="accent-swatches" role="group" aria-label="Preset accent colors">
              ${ACCENT_PRESETS.map((p) => `
                <button type="button" class="accent-swatch ${currentHex === p.hex ? 'is-selected' : ''}" data-action="accent-preset" data-hex="${p.hex}" style="--swatch:${p.hex}" title="${esc(p.name)}" aria-label="${esc(p.name)}"></button>
              `).join('')}
            </div>
            <div class="accent-custom-row">
              <label class="accent-native-wrap" title="Pick custom color">
                <input id="accent-color-picker" class="accent-native-input" type="color" value="${currentHex}" aria-label="Custom accent color picker">
              </label>
              <input id="accent-hex-input" class="accent-hex-input" type="text" maxlength="7" spellcheck="false" autocomplete="off" value="${currentHex.toUpperCase()}" placeholder="#D8FF3E" aria-label="Custom accent hex code">
            </div>
          </div>
        `;
      })()}

      <div class="card">
        <div class="row" style="margin-bottom:8px">
          <div>
            <b>Backups</b>
            <div class="muted">Last backup: ${state.lastBackup ? new Date(state.lastBackup).toDateString() : 'Never'}</div>
          </div>
          ${isNative ? `<button class="sm fixed ${state.autoBackup ? 'active' : 'ghost'}" data-action="toggle-autobackup">Auto: ${state.autoBackup ? 'ON' : 'OFF'}</button>` : ''}
        </div>
        <div class="backup-grid">
          <button class="tonal" data-action="export-json">Export JSON</button>
          <button class="tonal" data-action="export-csv">Export CSV</button>
          <button class="tonal" data-action="import-json">Import JSON</button>
          <button class="tonal" data-action="import-csv">Import CSV</button>
          ${isNative ? `
            <button class="tonal" data-action="run-autobackup">Save Backup</button>
            <button class="tonal" data-action="restore-autobackup">Restore Backup</button>
          ` : ''}
        </div>
        <input id="file-import" type="file" accept=".json" hidden>
        <input id="file-csv-import" type="file" accept=".csv,text/csv" hidden>
      </div>

      ${viewSettingsCloudBackupCard()}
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

function renderSwapItems() {
  const fromEx = ui.swapEx || '';
  const fromMuscle = getMuscle(fromEx);
  const q = (ui.swapSearch || '').trim().toLowerCase();
  const candidates = state.ex.filter((e) => e.n !== fromEx && (!q || e.n.toLowerCase().includes(q) || e.m.toLowerCase().includes(q)));
  candidates.sort((a, b) => {
    const aSame = a.m === fromMuscle ? 0 : 1;
    const bSame = b.m === fromMuscle ? 0 : 1;
    return aSame - bSame || a.n.localeCompare(b.n);
  });
  const html = candidates.slice(0, 40).map((e) => `
    <button class="picker-item" data-action="do-swap-ex" data-ex="${esc(e.n)}">
      <span><b>${esc(e.n)}</b>${e.m === fromMuscle ? ' <span class="overload-pill">Same muscle</span>' : ''}</span>
      <span class="muted">${esc(e.m)}</span>
    </button>
  `).join('');
  return html || '<p class="muted" style="padding:10px 0">No matching exercises. Type a custom name above to swap.</p>';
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
              ${MUSCLES.map((m) => `<option ${editing && editing.m === m ? 'selected' : ''}>${m}</option>`).join('')}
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
            ${renderSearchExpand('ex-picker', 'Search...', ui.exPickerSearch)}
            <button class="ghost sm fixed" data-action="open-new-ex">+ New</button>
          </div>
          <div class="pill-bar" data-glide-id="picker-muscle" style="margin:4px 0 8px">
            <button class="pill ${ui.exPickerMuscle === 'ALL' ? 'active' : ''}" data-action="picker-muscle" data-m="ALL">All</button>
            ${MUSCLES.map((m) => `<button class="pill ${ui.exPickerMuscle === m ? 'active' : ''}" data-action="picker-muscle" data-m="${m}">${m}</button>`).join('')}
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
    const u = unitLabel();
    const volDelta = s.prevSession ? Math.round((s.volume - s.prevSession.volume) * 10) / 10 : null;
    const volPct = s.prevSession && s.prevSession.volume > 0 ? Math.round(((s.volume - s.prevSession.volume) / s.prevSession.volume) * 100) : null;
    const setsDelta = s.prevSession ? s.workingSets - s.prevSession.workingSets : null;
    const durMins = Math.round((s.durationSec || 0) / 60);

    const body = `
      <div class="dm-kpi-grid">
        <button type="button" class="dm-kpi is-drilldown" data-action="summary-edit-dur" style="border:0;text-align:left">
          <div class="dm-kpi-label">Duration ✎</div>
          <div class="dm-kpi-val is-accent">${formatDur(s.durationSec)}</div>
          <div class="dm-kpi-sub">tap to edit</div>
        </button>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Sets</div>
          <div class="dm-kpi-val">${s.workingSets}</div>
          <div class="dm-kpi-sub">${s.exerciseCount} ex</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Volume</div>
          <div class="dm-kpi-val">${Math.round(s.volume).toLocaleString()}</div>
          <div class="dm-kpi-sub">${u}</div>
        </div>
      </div>

      ${ui.editingSummaryDur ? `
        <div class="detail-section">
          <div class="detail-section-title">Adjust Duration (Minutes)</div>
          <div class="row">
            <input id="summary-dur-mins" type="number" inputmode="numeric" min="0" max="600" value="${durMins}">
            <button type="button" class="primary sm fixed" data-action="summary-save-dur">Save</button>
          </div>
        </div>
      ` : ''}

      ${s.prevSession ? `
        <div class="detail-section">
          <div class="detail-section-title">vs. Last ${esc(s.splitName || 'Session')} (${esc(s.prevSession.date)})</div>
          <div class="dm-kpi-grid cols-2">
            <div class="dm-kpi" style="background:var(--surface)">
              <div class="dm-kpi-label">Volume Delta</div>
              <div class="dm-kpi-val" style="font-size:16px;color:${volDelta > 0 ? 'var(--success)' : volDelta < 0 ? 'var(--danger)' : 'var(--text)'}">${volDelta >= 0 ? '+' : ''}${Math.round(volDelta)} ${u}</div>
              ${volPct != null ? `<div class="dm-kpi-sub">${volPct >= 0 ? '+' : ''}${volPct}%</div>` : ''}
            </div>
            <div class="dm-kpi" style="background:var(--surface)">
              <div class="dm-kpi-label">Sets Delta</div>
              <div class="dm-kpi-val" style="font-size:16px;color:${setsDelta > 0 ? 'var(--success)' : setsDelta < 0 ? 'var(--danger)' : 'var(--text)'}">${setsDelta >= 0 ? '+' : ''}${setsDelta} sets</div>
              <div class="dm-kpi-sub">Prev: ${s.prevSession.workingSets} sets</div>
            </div>
          </div>
        </div>
      ` : ''}

      ${s.prs.length ? `
        <div class="pr-hero-banner">
          <div class="detail-section-title" style="color:var(--accent);opacity:0.95;margin-bottom:6px">🏆 New PRs Achieved (${s.prs.length})</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">
            ${s.prs.map((ex) => `<span class="dm-status-badge is-trained" style="text-transform:capitalize">${esc(toTitleCase(ex))}</span>`).join('')}
          </div>
        </div>
      ` : `<div class="detail-section muted">Solid session logged — keep stacking progressive overload!</div>`}

      <button type="button" class="primary" data-action="close-modal" style="width:100%">Done</button>
    `;
    return renderDetailModalShell('Workout Complete', `${esc(s.date)}${s.splitName ? ` · ${esc(s.splitName)}` : ''}`, body);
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
                <div class="num muted" style="font-size:13px">${l.sets.map((s) => formatSetHtml(s, kind, true)).join(' · ')}</div>
                ${l.note ? `<div class="muted" style="font-size:12px;margin-top:4px">${esc(l.note)}</div>` : ''}
              </div>
            `).join('') : '<p class="muted">No logged sessions yet for this exercise.</p>'}
          </div>
          <button class="ghost" data-action="close-modal" style="width:100%;margin-top:10px">Close</button>
        </div>
      </div>
    `;
  }
  if (ui.modal === 'swap-ex' && ui.swapEx) {
    const fromEx = ui.swapEx;
    const fromMuscle = getMuscle(fromEx);
    return `
      <div class="modal-backdrop is-sheet" data-sheet-backdrop="1">
        <div class="modal-sheet">
          <div class="sheet-grabber"></div>
          <div class="row" style="margin-bottom:8px">
            <div>
              <h2 style="margin:0">Swap Exercise</h2>
              <div class="muted" style="font-size:12px">Today only · replacing <b>${esc(fromEx)}</b>${fromMuscle ? ` (${esc(fromMuscle)})` : ''}</div>
            </div>
            <button class="ghost sm fixed" data-action="close-modal">Close</button>
          </div>
          <div class="row" style="margin-bottom:10px">
            <input id="swap-search" type="search" placeholder="Search or type custom exercise..." data-search="swap-ex" value="${esc(ui.swapSearch)}">
            <button class="primary sm fixed" data-action="do-swap-custom">Use Custom</button>
          </div>
          <div id="swap-list" class="picker-list">${renderSwapItems()}</div>
        </div>
      </div>
    `;
  }
  if (ui.modal === 'protein') {
    const date = today();
    const pTarget = state.protein?.target || 150;
    const pToday = state.protein?.logs?.[date] || 0;
    const pPct = Math.min(100, Math.round((pToday / Math.max(1, pTarget)) * 100));
    const presets = Array.isArray(state.protein?.presets) ? state.protein.presets : DEFAULT_PROTEIN_PRESETS;
    return `
      <div class="modal-backdrop is-sheet" data-sheet-backdrop="1">
        <div class="modal-sheet">
          <div class="sheet-grabber"></div>
          <div class="row" style="margin-bottom:10px">
            <div>
              <h2 style="margin:0">Daily Protein</h2>
              <div class="muted num" style="font-size:12px">${esc(date)}</div>
            </div>
            <div class="row fixed" style="gap:6px">
              <button class="ghost sm fixed" data-action="toggle-protein-manage">${ui.proteinManage ? 'Done' : 'Presets'}</button>
              <button class="ghost sm fixed" data-action="close-modal">×</button>
            </div>
          </div>
          <div class="card" style="margin-bottom:12px;background:var(--surface-elevated)">
            <div class="row" style="margin-bottom:10px;align-items:baseline">
              <div class="num" style="font-size:32px;font-weight:800;letter-spacing:-0.03em;line-height:1">${pToday}g <span class="muted" style="font-size:15px;font-weight:600;letter-spacing:0">/ <button class="inline-link num" data-action="edit-protein-target">${pTarget}g</button></span></div>
              <span class="num muted fixed" style="font-weight:700">${pPct}%</span>
            </div>
            <div class="mv-track"><div class="mv-fill ${pToday >= pTarget ? 'in-zone' : ''}" style="width:${pPct}%"></div></div>
          </div>
          ${ui.proteinManage ? `
            <div class="card" style="margin-bottom:12px">
              <div class="muted" style="font-size:12px;margin-bottom:8px">Add or remove quick-add presets</div>
              <div class="row" style="margin-bottom:8px">
                <input id="preset-name" type="text" placeholder="Food name (e.g. Whey)">
                <input id="preset-g" type="number" inputmode="numeric" placeholder="g" style="max-width:74px">
                <button class="primary sm fixed" data-action="add-protein-preset">+</button>
              </div>
              ${presets.length ? presets.map((p, i) => `
                <div class="preset-manage-row">
                  <span><b>${esc(p.name)}</b> <span class="muted num">+${p.g}g</span></span>
                  <button class="danger xs fixed" data-action="del-protein-preset" data-idx="${i}">×</button>
                </div>
              `).join('') : '<p class="muted" style="font-size:12px">No presets yet.</p>'}
            </div>
          ` : `
            <div class="preset-grid">
              ${presets.map((p) => `
                <button type="button" class="preset-card" data-action="add-protein" data-g="${p.g}" data-label="${esc(p.name)}">
                  <span class="preset-g num">+${p.g}g</span>
                  <span class="preset-name">${esc(p.name)}</span>
                </button>
              `).join('')}
            </div>
          `}
          <div class="row" style="margin-bottom:12px">
            <button type="button" class="ghost sm fixed num" data-action="step-protein-custom" data-delta="-5">-5</button>
            <input id="protein-custom" type="number" inputmode="numeric" value="25" placeholder="Custom g">
            <button type="button" class="ghost sm fixed num" data-action="step-protein-custom" data-delta="5">+5</button>
            <button type="button" class="primary sm fixed" data-action="add-protein-custom">Add</button>
          </div>
          <div class="row">
            ${pToday > 0 ? `<button type="button" class="danger sm fixed" data-action="reset-protein">Reset Today</button>` : '<span></span>'}
            <button type="button" class="ghost sm fixed" data-action="close-modal">Close</button>
          </div>
        </div>
      </div>
    `;
  }
  if (ui.modal === 'detail' && ui.detail) {
    return renderActiveDetailModal();
  }
  return '';
}

// --- Reusable DetailModal & 6 Drill-Down Views ---
function renderDetailModalShell(title, subtitle, bodyHtml) {
  return `
    <div class="modal-backdrop is-detail" data-sheet-backdrop="1">
      <div class="detail-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="detail-drag-zone" data-detail-drag="1">
          <div class="sheet-grabber"></div>
          <div class="detail-header">
            <div class="detail-header-text">
              <div class="detail-title">${esc(title)}</div>
              ${subtitle ? `<div class="detail-subtitle">${subtitle}</div>` : ''}
            </div>
            <button type="button" class="detail-close-btn" data-action="close-modal" aria-label="Close modal">×</button>
          </div>
        </div>
        <div class="detail-body">${bodyHtml}</div>
      </div>
    </div>
  `;
}

function buildWorkoutsListHtml(sessions, splitFilter, searchQ) {
  const q = (searchQ || '').trim().toLowerCase();
  const filtered = sessions.filter((s) => {
    if (splitFilter && splitFilter !== 'ALL' && s.split !== splitFilter) return false;
    if (q && !s.exercises.some((ex) => ex.toLowerCase().includes(q)) && !s.split.toLowerCase().includes(q) && !s.date.includes(q)) return false;
    return true;
  });
  if (!filtered.length) {
    return '<div class="muted" style="text-align:center;padding:18px 0">No matching workouts found.</div>';
  }
  const u = unitLabel();
  return filtered.map((s) => `
    <button type="button" class="dm-list-row" data-action="dm-jump-date" data-date="${esc(s.date)}">
      <div class="dm-row-main">
        <div class="dm-row-title">${esc(s.split)} <span class="muted num" style="font-size:12px;font-weight:500">· ${esc(s.date)}</span></div>
        <div class="dm-row-meta">${s.exerciseCount} ex · ${s.workingSets} sets · ${s.volume.toLocaleString()} ${u}${s.durationSec ? ` · ${formatDur(s.durationSec)}` : ''}</div>
      </div>
      <span class="drill-hint" aria-hidden="true">›</span>
    </button>
  `).join('');
}

function renderExpandedChartSection(d, groupData, activeMode, timeframe, hiddenSet, activeTip) {
  const u = unitLabel();
  const visibleSeries = groupData.series.filter((s) => !hiddenSet.has(s.ex));
  const dates = [...new Set(visibleSeries.flatMap((s) => s.pts.map((p) => p.date)))].sort();
  const W = 340, H = 220, padL = 46, padR = 16, padT = 18, padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  if (!visibleSeries.length || !dates.length) {
    return {
      svg: '<div class="muted" style="text-align:center;padding:34px 0">No working sets in this timeframe yet.</div>',
      tip: '',
      stats: { best: '—', bestDate: '—', latest: '—', trend: '—', trendCls: '' },
      rows: [],
      ptsCache: []
    };
  }

  const allVals = visibleSeries.flatMap((s) => s.pts.map((p) => p.val));
  let minV = Math.min(...allVals);
  let maxV = Math.max(...allVals);
  if (activeMode === 'pct') {
    minV = Math.min(0, minV);
    maxV = Math.max(0, maxV);
  }
  if (minV === maxV) {
    const pad = activeMode === 'pct' ? 10 : activeMode === 'vol' ? 50 : 5;
    minV = activeMode === 'pct' ? minV - pad : Math.max(0, minV - pad);
    maxV = maxV + pad;
  } else {
    const m = (maxV - minV) * 0.14;
    minV = activeMode === 'pct' ? minV - m : Math.max(0, minV - m);
    maxV = maxV + m;
  }
  const span = maxV - minV || 1;
  const X = (dt) => (dates.length === 1 ? padL + plotW / 2 : padL + (dates.indexOf(dt) * plotW) / (dates.length - 1));
  const Y = (v) => padT + plotH - ((v - minV) / span) * plotH;
  const fmtVal = (v) => {
    const n = Math.round(v * 10) / 10;
    return activeMode === 'pct' ? `${n > 0 ? '+' : ''}${n}%` : `${n} ${u}`;
  };
  const fmtTick = (v) => {
    const n = Math.round(v * 10) / 10;
    return activeMode === 'pct' ? `${n > 0 ? '+' : ''}${n}%` : `${n}`;
  };

  // Pick tooltip point
  let tipPt = null;
  if (activeTip) {
    const sMatch = visibleSeries.find((s) => s.ex === activeTip.ex);
    const pMatch = sMatch?.pts.find((p) => p.date === activeTip.date);
    if (sMatch && pMatch) tipPt = { ...pMatch, ex: sMatch.ex, color: sMatch.color };
  }
  if (!tipPt) {
    // Default to latest point across visible series
    let latestPt = null;
    visibleSeries.forEach((s) => {
      const p = s.pts[s.pts.length - 1];
      if (p && (!latestPt || p.date >= latestPt.date)) latestPt = { ...p, ex: s.ex, color: s.color };
    });
    tipPt = latestPt;
  }

  const yTicks = [minV, (minV + maxV) / 2, maxV];
  const zeroY = activeMode === 'pct' && minV <= 0 && maxV >= 0 ? Y(0) : null;
  const xLabelIdx = dates.length <= 4 ? dates.map((_, i) => i) : [0, Math.floor((dates.length - 1) / 2), dates.length - 1];

  const svg = `
    <svg viewBox="0 0 ${W} ${H}" class="dm-chart-svg" id="dm-expanded-svg">
      ${yTicks.map((v) => {
        const y = Y(v);
        return `
          <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 3"/>
          <text x="${padL - 6}" y="${y + 3}" text-anchor="end" style="font-size:10px">${fmtTick(v)}</text>
        `;
      }).join('')}
      ${zeroY != null ? `<line x1="${padL}" y1="${zeroY}" x2="${W - padR}" y2="${zeroY}" stroke="var(--border-strong)" stroke-width="1"/>` : ''}
      ${tipPt ? `<line x1="${X(tipPt.date)}" y1="${padT}" x2="${X(tipPt.date)}" y2="${padT + plotH}" stroke="${tipPt.color}" stroke-opacity="0.35" stroke-dasharray="3 3"/>` : ''}
      ${visibleSeries.map((s) => {
        const linePts = s.pts.map((p) => `${X(p.date)},${Y(p.val)}`).join(' ');
        return `
          <g>
            ${s.pts.length > 1 ? `<polyline fill="none" stroke="${s.color}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="${linePts}"/>` : ''}
            ${s.pts.map((p) => {
              const cx = X(p.date);
              const cy = Y(p.val);
              const isSel = tipPt && tipPt.ex === s.ex && tipPt.date === p.date;
              return `
                ${isSel ? `<circle cx="${cx}" cy="${cy}" r="9" fill="${s.color}" opacity="0.2"/><circle cx="${cx}" cy="${cy}" r="6" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>` : `<circle cx="${cx}" cy="${cy}" r="4.2" fill="${s.color}" stroke="var(--surface)" stroke-width="1.5"/>`}
                <circle cx="${cx}" cy="${cy}" r="14" fill="transparent" class="chart-dot-hit" data-action="dm-chart-dot" data-ex="${esc(s.ex)}" data-date="${esc(p.date)}"/>
              `;
            }).join('')}
          </g>
        `;
      }).join('')}
      ${xLabelIdx.map((idx, pos) => {
        const anchor = xLabelIdx.length === 1 ? 'middle' : pos === 0 ? 'start' : pos === xLabelIdx.length - 1 ? 'end' : 'middle';
        return `<text x="${X(dates[idx])}" y="${H - 8}" text-anchor="${anchor}" style="font-size:10px">${dates[idx].slice(5)}</text>`;
      }).join('')}
    </svg>
  `;

  const tip = tipPt ? `
    <div class="chart-tooltip" id="dm-chart-tip" style="margin-bottom:8px">
      <div class="row" style="margin-bottom:2px">
        <span style="display:flex;align-items:center;gap:6px;min-width:0">
          <span class="legend-dot" style="background:${tipPt.color}"></span>
          <b style="text-transform:capitalize;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(tipPt.ex)}</b>
        </span>
        <span class="num muted fixed" style="font-size:11px">${esc(tipPt.date)}</span>
      </div>
      <div class="num muted" style="font-size:12px">
        <b style="color:var(--text)">${fmtVal(tipPt.val)}</b> · Best Set: <b>${tipPt.topWDisp} ${u} × ${tipPt.topReps}</b>
      </div>
    </div>
  ` : '';

  // Quick stats across visible points
  const allPts = visibleSeries.flatMap((s) => s.pts.map((p) => ({ ...p, ex: s.ex }))).sort((a, b) => (a.date < b.date ? -1 : 1));
  let bestPt = allPts[0];
  allPts.forEach((p) => { if (p.val > bestPt.val) bestPt = p; });
  const latestPt = allPts[allPts.length - 1];
  const firstPt = allPts[0];
  const delta = latestPt.val - firstPt.val;
  const trendText = allPts.length < 2
    ? '—'
    : activeMode === 'pct'
      ? `${delta >= 0 ? '+' : ''}${Math.round(delta * 10) / 10}%`
      : `${delta >= 0 ? '+' : ''}${Math.round(delta * 10) / 10} ${u}`;
  const trendCls = allPts.length < 2 ? '' : delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : '';

  // Session rows sorted newest first
  const rows = [...allPts].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return {
    svg,
    tip,
    stats: {
      best: fmtVal(bestPt.val),
      bestDate: bestPt.date,
      latest: fmtVal(latestPt.val),
      trend: trendText,
      trendCls
    },
    rows,
    ptsCache: visibleSeries.flatMap((s) => s.pts.map((p) => ({
      ex: s.ex,
      date: p.date,
      x: X(p.date),
      y: Y(p.val),
      color: s.color,
      val: p.val,
      topWDisp: p.topWDisp,
      topReps: p.topReps
    })))
  };
}

function renderHeroBreakdownSheet(d) {
  const date = d.date || ui.activeDate;
  const list = getOrderedWorkoutList(date);
  const bd = getHeroSessionBreakdown(date, list);
  const sess = state.sessions?.[date];
  const isRunning = Boolean(sess?.activeStart);
  const elapsed = getSessionElapsedSec(date);
  const title = getEffectiveSessionTitle(date, list);

  const statusLabel = bd.totalPlanned > 0 && bd.totalDone === bd.totalPlanned
    ? 'Completed'
    : isRunning
      ? 'In Progress'
      : (elapsed > 0 || bd.totalDone > 0)
        ? 'Logged'
        : 'Planned';
  const statusCls = statusLabel === 'Completed'
    ? 'is-optimal'
    : statusLabel === 'In Progress'
      ? 'is-trained'
      : 'is-rest';

  const ringR = 30;
  const ringCirc = 2 * Math.PI * ringR;
  const offset = ringCirc * (1 - bd.pct / 100);
  const maxMuscleSets = Math.max(1, ...bd.muscleBreakdown.map((m) => m.sets));

  const body = `
    <div class="detail-section hero-bd-top">
      <div class="hero-bd-ring">
        <svg viewBox="0 0 74 74" aria-hidden="true">
          <circle class="hero-ring-track" cx="37" cy="37" r="${ringR}"/>
          <circle class="hero-ring-fill" cx="37" cy="37" r="${ringR}" stroke-dasharray="${ringCirc.toFixed(2)}" style="stroke-dashoffset:${offset.toFixed(2)}px;transition:none"/>
        </svg>
        <div class="hero-ring-center">
          <span class="hero-pct">${bd.pct}%</span>
        </div>
      </div>
      <div class="hero-bd-summary">
        <div class="hero-bd-status-row">
          <span class="dm-status-badge ${statusCls}">${statusLabel}</span>
        </div>
        <div class="hero-bd-sets num"><b>${bd.workingDone}</b> / ${bd.workingPlanned} <span class="muted">working sets</span></div>
        ${bd.warmupPlanned > 0 ? `<div class="muted" style="font-size:12px">+ ${bd.warmupDone}/${bd.warmupPlanned} warm-up sets</div>` : `<div class="muted" style="font-size:12px">${bd.exercises.length} exercise${bd.exercises.length === 1 ? '' : 's'} in session</div>`}
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section-title">Muscle Groups Hit Today</div>
      ${bd.muscleBreakdown.length ? bd.muscleBreakdown.map((m) => `
        <div class="dm-dist-row">
          <div class="dm-dist-top">
            <span>${esc(m.muscle)}</span>
            <span class="num muted">${m.sets} set${m.sets === 1 ? '' : 's'} · ${m.pct}%</span>
          </div>
          <div class="dm-track">
            <div class="dm-track-fill" style="width:${Math.max(6, Math.round((m.sets / maxMuscleSets) * 100))}%"></div>
          </div>
        </div>
      `).join('') : '<div class="muted" style="font-size:13px">Add sets to see today\'s muscle group distribution.</div>'}
    </div>

    <div class="detail-section">
      <div class="detail-section-title">Exercise Jump Checklist</div>
      ${bd.exercises.length ? `
        <div class="hero-ex-checklist">
          ${bd.exercises.map((ex) => `
            <button type="button" class="dm-list-row hero-jump-row" data-action="hero-jump-ex" data-ex="${esc(ex.exName)}">
              <div class="dm-row-main">
                <div class="dm-row-title">${esc(ex.exName)}</div>
                <div class="dm-row-meta hero-jump-meta">
                  ${musclePillHtml(ex.muscle)}
                  ${ex.bestSetLabel !== '—' ? `<span class="num">Best: ${esc(ex.bestSetLabel)}</span>` : '<span class="muted">No completed sets</span>'}
                </div>
              </div>
              <div class="hero-jump-right fixed">
                <span class="ex-badge ${ex.count ? 'has-sets' : ''} ${ex.isAllDone ? 'all-done' : ''}">${ex.isAllDone ? '✓ ' : ''}${ex.done}/${ex.count}</span>
                <span class="drill-hint" aria-hidden="true">›</span>
              </div>
            </button>
          `).join('')}
        </div>
      ` : '<div class="muted" style="font-size:13px">No exercises in this session yet.</div>'}
    </div>

    <button type="button" class="ghost" data-action="hero-view-summary" style="width:100%">View Full Summary</button>
  `;
  return renderDetailModalShell('Session Breakdown', `${esc(date)} · ${esc(title)}`, body);
}

function renderHeroDetailsSheet(d) {
  const date = d.date || ui.activeDate;
  const list = getOrderedWorkoutList(date);
  const sess = state.sessions?.[date] || {};
  const defaultTitle = getDefaultSplitTitle(date, list);
  const currentTitle = sess.title != null ? sess.title : defaultTitle;
  const activeMode = sess.mode || 'normal';
  const activeRpe = sess.rpe ?? null;
  const activeTags = Array.isArray(sess.tags) ? sess.tags : [];
  const u = unitLabel();
  const bwLog = (state.bodyLogs || []).find((b) => b.d === date);
  const bwVal = bwLog?.weightKg != null ? toDisplayWeight(bwLog.weightKg) : '';
  const modeMeta = SESSION_MODES.find((m) => m.id === activeMode) || SESSION_MODES[0];

  const body = `
    <div class="detail-section">
      <div class="detail-section-title">Session Title</div>
      <input id="hero-title-input" type="text" maxlength="60" placeholder="${esc(defaultTitle)}" value="${esc(currentTitle)}">
      <div class="row" style="justify-content:space-between;margin-top:8px">
        <span class="muted" style="font-size:11px">Default: ${esc(defaultTitle)}</span>
        <button type="button" class="ghost xs fixed" data-action="hero-reset-title">Reset to Split Name</button>
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section-title">Workout Mode</div>
      <div class="dm-pill-row wrap">
        ${SESSION_MODES.map((m) => `
          <button type="button" class="dm-pill ${activeMode === m.id ? 'active' : ''}" data-action="hero-set-mode" data-mode="${m.id}">${esc(m.label)}</button>
        `).join('')}
      </div>

      <div class="detail-section-title" style="margin-top:14px;display:flex;justify-content:space-between;align-items:center">
        <span>Session RPE</span>
        <span class="hero-rpe-helper" id="hero-rpe-helper">${activeRpe != null ? `${activeRpe} — ${SESSION_RPE_LABELS[activeRpe] || ''}` : 'Tap 1–10'}</span>
      </div>
      <div class="hero-rpe-grid">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `
          <button type="button" class="dm-goal-btn hero-rpe-pill ${activeRpe === n ? 'active' : ''}" data-action="hero-set-rpe" data-rpe="${n}">${n}</button>
        `).join('')}
      </div>

      <div class="detail-section-title" style="margin-top:14px">Session Tags</div>
      <div class="dm-pill-row wrap">
        ${SESSION_TAGS.map((tag) => `
          <button type="button" class="dm-pill ${activeTags.includes(tag) ? 'active' : ''}" data-action="hero-toggle-tag" data-tag="${esc(tag)}">${esc(tag)}</button>
        `).join('')}
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section-title">Body Weight (${u}) · Optional</div>
      <div class="row">
        <input id="hero-bw-input" type="number" inputmode="decimal" step="0.1" min="0" placeholder="Today's weight (${u})" value="${bwVal === '' ? '' : esc(bwVal)}">
        <span class="muted fixed" style="font-size:12px" id="hero-bw-status">${bwVal !== '' ? 'Saved ✓' : u}</span>
      </div>
    </div>

    <div class="detail-section">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div class="detail-section-title" style="margin:0">Session Notes</div>
        <span class="muted" style="font-size:11px" id="hero-notes-status">Auto-saved</span>
      </div>
      <textarea id="hero-notes-input" class="hero-notes-area" rows="3" placeholder="Sleep, energy, joint feel, cues...">${esc(sess.notes || '')}</textarea>
    </div>

    <div class="detail-section">
      <div class="detail-section-title">Quick Actions</div>
      <div class="hero-action-stack">
        <button type="button" class="ghost" data-action="hero-toggle-save-split" style="width:100%">Save as Custom Split</button>
        ${d.savingSplit ? `
          <div class="hero-inline-panel">
            <input id="hero-new-split-name" type="text" maxlength="50" placeholder="Split template name" value="${esc(d.newSplitName ?? getEffectiveSessionTitle(date, list))}">
            <div class="row" style="margin-top:8px">
              <button type="button" class="ghost sm" data-action="hero-toggle-save-split">Cancel</button>
              <button type="button" class="primary sm" data-action="hero-confirm-save-split">Save Split</button>
            </div>
          </div>
        ` : ''}
        <button type="button" class="ghost" data-action="hero-toggle-dup" style="width:100%">Duplicate to Another Date</button>
        ${d.duplicating ? `
          <div class="hero-inline-panel">
            <label class="muted" style="font-size:11px;display:block;margin-bottom:4px">Target date</label>
            <input id="hero-dup-date" type="date" value="${esc(d.dupDate || shiftDays(date, 1))}">
            <div class="row" style="margin-top:8px">
              <button type="button" class="ghost sm" data-action="hero-toggle-dup">Cancel</button>
              <button type="button" class="primary sm" data-action="hero-confirm-dup">Copy Exercises</button>
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;
  return renderDetailModalShell('Session Details', `${esc(date)} · ${esc(modeMeta.label)}`, body);
}

function renderHeroTimerSheet(d) {
  const date = d.date || ui.activeDate;
  const sess = state.sessions?.[date] || {};
  const isRunning = Boolean(sess.activeStart);
  const elapsed = getSessionElapsedSec(date);
  const hh = Math.floor(elapsed / 3600);
  const mm = Math.floor((elapsed % 3600) / 60);
  const ss = elapsed % 60;
  const bd = getHeroSessionBreakdown(date);
  const workCount = bd.workingDone || bd.workingPlanned;
  const avgPace = (elapsed > 0 && workCount > 0) ? `${formatPace(elapsed / workCount)} / set` : '—';
  const startLabel = sess.startedAt
    ? new Date(sess.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '—';
  const rtActive = timer.remaining > 0;
  const rtMins = String(Math.floor(Math.max(0, timer.remaining) / 60)).padStart(2, '0');
  const rtSecs = String(Math.max(0, timer.remaining) % 60).padStart(2, '0');
  const rtPct = rtActive ? Math.max(0, Math.min(100, (timer.remaining / Math.max(1, timer.total)) * 100)) : 0;
  const statusText = isRunning ? 'Running' : elapsed > 0 ? 'Paused' : 'Not Started';

  const body = `
    <div class="detail-section hero-clock-card">
      <div class="hero-clock-status">
        ${isRunning ? '<span class="hero-live-dot" aria-hidden="true"></span>' : ''}
        <span>${statusText}</span>
      </div>
      <div id="dm-hero-clock" class="hero-clock-display num">${formatDurHMS(elapsed)}</div>
      <div class="row" style="margin-top:10px">
        <button type="button" class="primary" data-action="hero-timer-toggle">${isRunning ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start'}</button>
        <button type="button" class="danger fixed" data-action="hero-timer-reset">Reset</button>
      </div>
    </div>

    <div class="dm-kpi-grid cols-2">
      <div class="dm-kpi">
        <div class="dm-kpi-label">Start Time</div>
        <div class="dm-kpi-val" style="font-size:16px">${esc(startLabel)}</div>
        <div class="dm-kpi-sub">${sess.startedAt ? 'tracked' : 'not started'}</div>
      </div>
      <div class="dm-kpi">
        <div class="dm-kpi-label">Avg Pace</div>
        <div class="dm-kpi-val" id="dm-hero-pace" style="font-size:15px">${esc(avgPace)}</div>
        <div class="dm-kpi-sub">${workCount} working set${workCount === 1 ? '' : 's'}</div>
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section-title">Quick Duration Adjusters</div>
      <div class="hero-hms-grid">
        <div class="hero-hms-col">
          <span class="muted">Hours</span>
          <div class="dm-stepper">
            <button type="button" data-action="hero-dur-delta" data-delta="-3600">−</button>
            <input id="hero-dur-h" type="number" inputmode="numeric" min="0" max="23" value="${hh}" aria-label="Hours">
            <button type="button" data-action="hero-dur-delta" data-delta="3600">+</button>
          </div>
        </div>
        <div class="hero-hms-col">
          <span class="muted">Min</span>
          <div class="dm-stepper">
            <button type="button" data-action="hero-dur-delta" data-delta="-60">−</button>
            <input id="hero-dur-m" type="number" inputmode="numeric" min="0" max="59" value="${mm}" aria-label="Minutes">
            <button type="button" data-action="hero-dur-delta" data-delta="60">+</button>
          </div>
        </div>
        <div class="hero-hms-col">
          <span class="muted">Sec</span>
          <div class="dm-stepper">
            <button type="button" data-action="hero-dur-delta" data-delta="-15">−</button>
            <input id="hero-dur-s" type="number" inputmode="numeric" min="0" max="59" value="${ss}" aria-label="Seconds">
            <button type="button" data-action="hero-dur-delta" data-delta="15">+</button>
          </div>
        </div>
      </div>
      <div class="dm-quick-chips" style="margin-top:10px">
        ${[-600, -300, 300, 600].map((sec) => `
          <button type="button" class="dm-quick-chip num" data-action="hero-dur-delta" data-delta="${sec}">${sec > 0 ? `+${sec / 60}m` : `${sec / 60}m`}</button>
        `).join('')}
      </div>
      <div class="dm-pill-row wrap" style="margin-top:8px">
        ${[30, 45, 60, 75, 90].map((m) => `
          <button type="button" class="dm-pill num ${Math.round(elapsed / 60) === m ? 'active' : ''}" data-action="hero-dur-preset" data-mins="${m}">${m}m</button>
        `).join('')}
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section-title">Integrated Rest Timer</div>
      <div class="dm-quick-chips">
        ${[{ s: 45, l: '45s' }, { s: 60, l: '60s' }, { s: 90, l: '90s' }, { s: 120, l: '2m' }, { s: 180, l: '3m' }].map((c) => `
          <button type="button" class="dm-quick-chip num" data-action="hero-rest-start" data-sec="${c.s}">${c.l}</button>
        `).join('')}
      </div>
      <div class="row" style="margin-top:8px">
        <input id="hero-rest-custom" type="number" inputmode="numeric" min="5" max="900" placeholder="Custom sec (e.g. 75)" value="${esc(d.customRest || '')}">
        <button type="button" class="primary sm fixed" data-action="hero-rest-custom-start">Start</button>
      </div>

      <div id="dm-rest-active" class="hero-rest-active" ${rtActive ? '' : 'hidden'}>
        <div class="hero-rest-head">
          <span class="muted" style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em">Countdown</span>
          <span id="dm-rest-time" class="num hero-rest-clock">${rtMins}:${rtSecs}</span>
        </div>
        <div class="dm-track" style="margin:8px 0 10px">
          <div id="dm-rest-bar" class="dm-track-fill" style="width:${rtPct}%"></div>
        </div>
        <div class="hero-rest-controls">
          <button type="button" class="ghost sm" data-action="hero-rest-adjust" data-delta="-15">-15s</button>
          <button type="button" class="ghost sm" id="dm-rest-pause-btn" data-action="rt-pause">${timer.paused ? 'Resume' : 'Pause'}</button>
          <button type="button" class="ghost sm" data-action="hero-rest-adjust" data-delta="15">+15s</button>
          <button type="button" class="danger sm" data-action="rt-skip">Skip</button>
        </div>
      </div>

      <div class="hero-toggle-list">
        <button type="button" class="hero-toggle-row" data-action="hero-toggle-pref" data-pref="autoRestOnComplete" role="switch" aria-checked="${detailPrefs.autoRestOnComplete !== false}">
          <span>Auto-start rest on set complete</span>
          <span class="hero-switch ${detailPrefs.autoRestOnComplete !== false ? 'is-on' : ''}" aria-hidden="true"></span>
        </button>
        <button type="button" class="hero-toggle-row" data-action="hero-toggle-pref" data-pref="restAlertEnabled" role="switch" aria-checked="${detailPrefs.restAlertEnabled !== false}">
          <span>Sound / Vibration on finish</span>
          <span class="hero-switch ${detailPrefs.restAlertEnabled !== false ? 'is-on' : ''}" aria-hidden="true"></span>
        </button>
      </div>
    </div>
  `;
  return renderDetailModalShell('Timer & Rest Controls', `${esc(date)} · ${statusText}`, body);
}

function renderHeroSetManagerSheet(d) {
  const date = d.date || ui.activeDate;
  const list = getOrderedWorkoutList(date);
  const bd = getHeroSessionBreakdown(date, list);
  const title = getEffectiveSessionTitle(date, list);

  const body = `
    <div class="dm-kpi-grid">
      <div class="dm-kpi">
        <div class="dm-kpi-label">Working Sets</div>
        <div class="dm-kpi-val is-accent">${bd.workingDone}/${bd.workingPlanned}</div>
        <div class="dm-kpi-sub">completed</div>
      </div>
      <div class="dm-kpi">
        <div class="dm-kpi-label">Warm-Up Sets</div>
        <div class="dm-kpi-val">${bd.warmupDone}/${bd.warmupPlanned}</div>
        <div class="dm-kpi-sub">logged</div>
      </div>
      <div class="dm-kpi">
        <div class="dm-kpi-label">Remaining</div>
        <div class="dm-kpi-val">${bd.remainingSets}</div>
        <div class="dm-kpi-sub">to check</div>
      </div>
    </div>

    <div class="detail-section">
      <div class="detail-section-title">Per-Exercise Planned Sets</div>
      ${bd.exercises.length ? `
        <div class="hero-set-mgr-list">
          ${bd.exercises.map((ex) => `
            <div class="hero-set-mgr-row">
              <div class="dm-row-main">
                <div class="dm-row-title">${esc(ex.exName)}</div>
                <div class="dm-row-meta hero-jump-meta">
                  ${musclePillHtml(ex.muscle)}
                  <span class="num">${ex.done} / ${ex.count} done</span>
                </div>
              </div>
              <div class="dm-stepper hero-set-stepper fixed">
                <button type="button" data-action="hero-ex-set-minus" data-ex="${esc(ex.exName)}" ${ex.count === 0 ? 'disabled' : ''} aria-label="Remove set from ${esc(ex.exName)}">−</button>
                <span class="num">${ex.count}</span>
                <button type="button" data-action="hero-ex-set-plus" data-ex="${esc(ex.exName)}" aria-label="Add set to ${esc(ex.exName)}">+</button>
              </div>
            </div>
          `).join('')}
        </div>
      ` : '<div class="muted" style="font-size:13px">No exercises in this session yet.</div>'}
    </div>

    <button type="button" class="primary" data-action="hero-add-exercise" style="width:100%">+ Add Exercise</button>
    <div class="row">
      <button type="button" class="ghost sm" data-action="hero-complete-remaining" ${bd.remainingSets === 0 ? 'disabled' : ''}>Complete Remaining Sets</button>
      <button type="button" class="danger sm" data-action="hero-uncheck-all" ${bd.totalDone === 0 ? 'disabled' : ''}>Uncheck All Sets</button>
    </div>
  `;
  return renderDetailModalShell('Set Manager', `${esc(date)} · ${esc(title)}`, body);
}

function renderActiveDetailModal() {
  const d = ui.detail;
  if (!d) return '';
  const u = unitLabel();

  if (d.type === 'hero-breakdown') return renderHeroBreakdownSheet(d);
  if (d.type === 'hero-details') return renderHeroDetailsSheet(d);
  if (d.type === 'hero-timer') return renderHeroTimerSheet(d);
  if (d.type === 'hero-sets') return renderHeroSetManagerSheet(d);
  if (d.type === 'squad-settings') return renderSquadSettingsSheet();
  if (d.type === 'squad-friend') return renderSquadFriendSheet(d);
  if (d.type === 'cloud-wipe-guard') return renderCloudWipeGuardSheet(d);
  if (d.type === 'cloud-snapshot') return renderCloudSnapshotSheet(d);

  // A) WEEK STREAK CARD
  if (d.type === 'streak') {
    const goal = detailPrefs.weeklyGoal;
    const st = computeStreakStats(goal);
    const todayStr = today();
    const curWk = weekStart(todayStr);
    const dayTags = state.dayTags || {};
    const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weekRows = names.map((nm, idx) => {
      const ds = shiftDays(curWk, idx);
      const dayLogs = (state.logs || []).filter((l) => l.d === ds && l.sets && l.sets.length);
      const tag = dayTags[ds] || '';
      const trained = dayLogs.length > 0;
      const splitName = trained ? inferSessionSplit(dayLogs) : '';
      let badgeCls = '';
      let badgeText = ds > todayStr ? 'Upcoming' : ds === todayStr ? 'Today' : 'Rest';
      if (trained) {
        badgeCls = 'is-trained';
        badgeText = `${splitName} · ${dayLogs.length} ex`;
      } else if (tag === 'deload') {
        badgeCls = 'is-deload';
        badgeText = 'Deload';
      } else if (tag === 'rest') {
        badgeCls = 'is-rest';
        badgeText = 'Rest Day';
      }
      const rowInner = `
        <div class="dm-row-main">
          <div class="dm-row-title">${nm} <span class="muted num" style="font-size:12px;font-weight:500">· ${ds.slice(5)}</span></div>
        </div>
        <span class="dm-status-badge ${badgeCls}">${esc(badgeText)}</span>
      `;
      return trained
        ? `<button type="button" class="dm-list-row" data-action="dm-jump-date" data-date="${ds}">${rowInner}</button>`
        : `<div class="dm-list-row">${rowInner}</div>`;
    }).join('');

    const body = `
      <div class="dm-kpi-grid">
        <div class="dm-kpi">
          <div class="dm-kpi-label">Current</div>
          <div class="dm-kpi-val is-accent">${st.current}w</div>
          <div class="dm-kpi-sub">streak</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Longest</div>
          <div class="dm-kpi-val">${st.longest}w</div>
          <div class="dm-kpi-sub">all-time</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Rate</div>
          <div class="dm-kpi-val">${st.completionPct}%</div>
          <div class="dm-kpi-sub">weekly</div>
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Weekly Goal (Sessions / Week)</div>
        <div class="dm-goal-grid">
          ${[1, 2, 3, 4, 5, 6, 7].map((n) => `
            <button type="button" class="dm-goal-btn ${goal === n ? 'active' : ''}" data-action="dm-set-goal" data-goal="${n}">${n}</button>
          `).join('')}
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">This Week (Mon–Sun)</div>
        ${weekRows}
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Recent 12 Weeks</div>
        <div class="dm-streak-strip">
          ${st.history12.map((w) => `
            <div class="dm-week-cell ${w.met ? 'is-met' : ''}" title="Week of ${w.weekStart}">
              <div class="wk-ratio">${w.count}/${w.goal}</div>
              <div class="wk-lbl">${w.isCurrent ? 'Now' : w.label}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
    return renderDetailModalShell('Streak & Consistency', `Goal: ${goal} session${goal === 1 ? '' : 's'} / week`, body);
  }

  // B) TOTAL WORKOUTS CARD
  if (d.type === 'workouts') {
    const sessions = getAllSessionsMeta();
    const totalWorkouts = sessions.length;
    const totalWorkingSets = sessions.reduce((a, s) => a + s.workingSets, 0);
    const totalVol = sessions.reduce((a, s) => a + s.volume, 0);
    const avgSets = totalWorkouts ? Math.round((totalWorkingSets / totalWorkouts) * 10) / 10 : 0;
    const timed = sessions.filter((s) => s.durationSec > 0);
    const avgDur = timed.length ? formatDur(Math.round(timed.reduce((a, s) => a + s.durationSec, 0) / timed.length)) : '—';

    const muscleTotals = {};
    const splitTotals = {};
    sessions.forEach((s) => {
      splitTotals[s.split] = (splitTotals[s.split] || 0) + 1;
      Object.entries(s.muscles).forEach(([m, c]) => { muscleTotals[m] = (muscleTotals[m] || 0) + c; });
    });
    const topMuscle = Object.entries(muscleTotals).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';
    const topSplit = Object.entries(splitTotals).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';

    const splitOptions = ['ALL', ...new Set(sessions.map((s) => s.split))];
    const curSplit = d.splitFilter || 'ALL';
    const curQ = d.search || '';

    const body = `
      <div class="dm-kpi-grid cols-2">
        <div class="dm-kpi">
          <div class="dm-kpi-label">Total Workouts</div>
          <div class="dm-kpi-val is-accent">${totalWorkouts}</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Working Sets</div>
          <div class="dm-kpi-val">${totalWorkingSets}</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Lifetime Volume</div>
          <div class="dm-kpi-val">${totalVol.toLocaleString()}</div>
          <div class="dm-kpi-sub">${u} lifted</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Avg Sets / Session</div>
          <div class="dm-kpi-val">${avgSets}</div>
          <div class="dm-kpi-sub">Avg dur: ${avgDur}</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Top Muscle</div>
          <div class="dm-kpi-val" style="font-size:16px">${esc(topMuscle)}</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Top Split</div>
          <div class="dm-kpi-val" style="font-size:16px">${esc(topSplit)}</div>
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">All-Time Sessions</div>
        <div class="dm-pill-row" style="margin-bottom:8px">
          ${splitOptions.map((sp) => `
            <button type="button" class="dm-pill ${curSplit === sp ? 'active' : ''}" data-action="dm-workout-split" data-split="${esc(sp)}">${esc(sp === 'ALL' ? 'All' : sp)}</button>
          `).join('')}
        </div>
        <input id="dm-workouts-search" type="search" placeholder="Search by exercise name..." value="${esc(curQ)}" style="margin-bottom:8px">
        <div id="dm-workouts-list">${buildWorkoutsListHtml(sessions, curSplit, curQ)}</div>
      </div>
    `;
    return renderDetailModalShell('All-Time Overview', `${totalWorkouts} workout${totalWorkouts === 1 ? '' : 's'} logged`, body);
  }

  // C) THIS MONTH CARD
  if (d.type === 'month') {
    const ym = d.month || ui.calMonth || today().slice(0, 7);
    const prevYm = shiftMonthStr(ym, -1);
    const [yr, mo] = ym.split('-').map(Number);
    const moLabel = new Date(yr, mo - 1, 1).toLocaleString('en', { month: 'long', year: 'numeric' });
    const allSessions = getAllSessionsMeta();
    const curSessions = allSessions.filter((s) => s.date.startsWith(ym));
    const prevSessions = allSessions.filter((s) => s.date.startsWith(prevYm));

    const curW = curSessions.length;
    const prevW = prevSessions.length;
    const wDelta = curW - prevW;
    const wDeltaHtml = prevW === 0 && curW === 0
      ? '<span class="dm-delta">—</span>'
      : `<span class="dm-delta ${wDelta > 0 ? 'is-up' : wDelta < 0 ? 'is-down' : ''}">${wDelta >= 0 ? '+' : ''}${wDelta} vs last mo</span>`;

    const curVol = curSessions.reduce((a, s) => a + s.volume, 0);
    const prevVol = prevSessions.reduce((a, s) => a + s.volume, 0);
    let volDeltaHtml = '<span class="dm-delta">—</span>';
    if (prevVol > 0) {
      const pct = Math.round(((curVol - prevVol) / prevVol) * 100);
      volDeltaHtml = `<span class="dm-delta ${pct > 0 ? 'is-up' : pct < 0 ? 'is-down' : ''}">${pct >= 0 ? '+' : ''}${pct}% vs last mo</span>`;
    } else if (curVol > 0) {
      volDeltaHtml = '<span class="dm-delta is-up">New vs last mo</span>';
    }

    const curSets = curSessions.reduce((a, s) => a + s.workingSets, 0);
    const curPRs = getMonthPRCount(ym);

    const mCounts = {};
    curSessions.forEach((s) => {
      Object.entries(s.muscles).forEach(([m, c]) => { mCounts[m] = (mCounts[m] || 0) + c; });
    });
    const ranked = Object.entries(mCounts).sort((a, b) => b[1] - a[1]);

    const body = `
      <div class="row" style="margin-bottom:2px">
        <button type="button" class="ghost sm fixed" data-action="dm-month-shift" data-delta="-1" aria-label="Previous month">←</button>
        <div style="text-align:center;font-weight:800;font-size:15px">${esc(moLabel)}</div>
        <button type="button" class="ghost sm fixed" data-action="dm-month-shift" data-delta="1" aria-label="Next month">→</button>
      </div>

      <div class="dm-kpi-grid cols-2">
        <div class="dm-kpi">
          <div class="dm-kpi-label">Workouts</div>
          <div class="dm-kpi-val is-accent">${curW}</div>
          ${wDeltaHtml}
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Monthly Volume</div>
          <div class="dm-kpi-val">${curVol.toLocaleString()}</div>
          <div class="dm-kpi-sub">${u}</div>
          ${volDeltaHtml}
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Working Sets</div>
          <div class="dm-kpi-val">${curSets}</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">PRs Set</div>
          <div class="dm-kpi-val is-accent">${curPRs}</div>
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Muscle Distribution</div>
        ${ranked.length ? ranked.map(([m, c]) => {
          const share = curSets > 0 ? Math.round((c / curSets) * 100) : 0;
          return `
            <div class="dm-dist-row">
              <div class="dm-dist-top">
                <span style="font-weight:600">${esc(m)}</span>
                <span class="muted num">${c} sets (${share}%)</span>
              </div>
              <div class="dm-track"><div class="dm-track-fill" style="width:${share}%"></div></div>
            </div>
          `;
        }).join('') : '<div class="muted">No working sets logged this month.</div>'}
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Sessions Logged (${curW})</div>
        ${curSessions.length ? curSessions.map((s) => `
          <button type="button" class="dm-list-row" data-action="dm-jump-date" data-date="${esc(s.date)}">
            <div class="dm-row-main">
              <div class="dm-row-title">${esc(s.split)} <span class="muted num" style="font-size:12px;font-weight:500">· ${esc(s.date)}</span></div>
              <div class="dm-row-meta">${s.exerciseCount} ex · ${s.workingSets} sets · ${s.volume.toLocaleString()} ${u}</div>
            </div>
            <span class="drill-hint" aria-hidden="true">›</span>
          </button>
        `).join('') : '<div class="muted">No workouts logged in this month yet.</div>'}
      </div>
    `;
    return renderDetailModalShell('Monthly Summary', esc(moLabel), body);
  }

  // D) CALENDAR MONTH & YEAR JUMP PICKER
  if (d.type === 'cal-jump') {
    const year = Number(d.year) || Number(ui.calMonth.slice(0, 4));
    const realMonth = today().slice(0, 7);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const uniqueDates = [...new Set((state.logs || []).filter((l) => l.sets && l.sets.length).map((l) => l.d))];
    const countByYm = {};
    uniqueDates.forEach((ds) => {
      const ym = ds.slice(0, 7);
      countByYm[ym] = (countByYm[ym] || 0) + 1;
    });

    const body = `
      <div class="row" style="margin-bottom:4px">
        <button type="button" class="ghost sm fixed" data-action="dm-jump-year" data-delta="-1" aria-label="Previous year">←</button>
        <div class="num" style="text-align:center;font-weight:800;font-size:20px;letter-spacing:-0.02em">${year}</div>
        <button type="button" class="ghost sm fixed" data-action="dm-jump-year" data-delta="1" aria-label="Next year">→</button>
      </div>
      <div class="dm-month-grid">
        ${months.map((lbl, idx) => {
          const ym = `${year}-${String(idx + 1).padStart(2, '0')}`;
          const cnt = countByYm[ym] || 0;
          const isSel = ui.calMonth === ym;
          const isCur = realMonth === ym;
          return `
            <button type="button" class="dm-month-cell ${isSel ? 'active' : ''} ${isCur ? 'is-current' : ''}" data-action="dm-pick-month" data-ym="${ym}">
              <span class="mo-name">${lbl}</span>
              <span class="mo-cnt">${cnt ? `${cnt} log${cnt === 1 ? '' : 's'}` : ''}</span>
            </button>
          `;
        }).join('')}
      </div>
      <button type="button" class="tonal" data-action="dm-jump-today" style="width:100%;margin-top:4px">Jump to Today</button>
    `;
    return renderDetailModalShell('Jump to Month', `Currently viewing ${ui.calMonth}`, body);
  }

  // E) EXPANDED MUSCLE ANALYTICS
  if (d.type === 'muscle-chart') {
    const grp = CHART_MUSCLE_GROUPS.find((g) => g.name === d.group);
    if (!grp) return '';
    const mode = d.mode || ui.chartMode || '1rm';
    const tf = d.timeframe || 'ALL';
    const fullData = buildMuscleGroupData(grp, mode) || { name: grp.name, series: [] };

    // Filter series by timeframe
    const cutoff = (() => {
      if (tf === 'ALL') return '';
      const days = tf === '1M' ? 30 : tf === '3M' ? 90 : tf === '6M' ? 180 : 365;
      return shiftDays(today(), -days);
    })();
    const filteredSeries = fullData.series.map((s) => ({
      ...s,
      pts: cutoff ? s.pts.filter((p) => p.date >= cutoff) : s.pts
    })).filter((s) => s.pts.length > 0);

    const hiddenSet = new Set(d.hiddenEx || []);
    const chartData = renderExpandedChartSection(d, { name: grp.name, series: filteredSeries }, mode, tf, hiddenSet, d.tip || null);
    window.__dmChartPts = chartData.ptsCache;

    const body = `
      <div class="dm-pill-row">
        ${[['1rm', `Est. 1RM`], ['top', 'Top Set'], ['vol', 'Volume'], ['pct', '% Gain']].map(([k, lbl]) => `
          <button type="button" class="dm-pill ${mode === k ? 'active' : ''}" data-action="dm-chart-mode" data-mode="${k}">${lbl}</button>
        `).join('')}
      </div>
      <div class="dm-pill-row">
        ${[['1M', '1M'], ['3M', '3M'], ['6M', '6M'], ['1Y', '1Y'], ['ALL', 'All']].map(([k, lbl]) => `
          <button type="button" class="dm-pill ${tf === k ? 'active' : ''}" data-action="dm-chart-tf" data-tf="${k}">${lbl}</button>
        `).join('')}
      </div>

      ${filteredSeries.length ? `
        <div class="dm-pill-row wrap">
          ${hiddenSet.size > 0 ? `<button type="button" class="dm-pill" data-action="dm-chart-show-all">All</button>` : ''}
          ${filteredSeries.map((s) => {
            const isHidden = hiddenSet.has(s.ex);
            return `
              <button type="button" class="legend-pill ${isHidden ? 'is-hidden' : ''}" data-action="dm-chart-toggle-ex" data-ex="${esc(s.ex)}">
                <span class="legend-dot" style="background:${s.color}"></span>
                <span style="text-transform:capitalize">${esc(toTitleCase(s.ex))}</span>
              </button>
            `;
          }).join('')}
        </div>
      ` : ''}

      <div class="detail-section">
        ${chartData.tip}
        <div class="dm-chart-wrap" id="dm-chart-scrub">${chartData.svg}</div>
      </div>

      <div class="dm-kpi-grid">
        <div class="dm-kpi">
          <div class="dm-kpi-label">Best (PR)</div>
          <div class="dm-kpi-val is-accent" style="font-size:15px">${esc(chartData.stats.best)}</div>
          <div class="dm-kpi-sub">${esc(chartData.stats.bestDate)}</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Latest</div>
          <div class="dm-kpi-val" style="font-size:15px">${esc(chartData.stats.latest)}</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Trend</div>
          <div class="dm-kpi-val" style="font-size:15px;color:${chartData.stats.trendCls === 'is-up' ? 'var(--success)' : chartData.stats.trendCls === 'is-down' ? 'var(--danger)' : 'var(--text)'}">${esc(chartData.stats.trend)}</div>
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Session History (${chartData.rows.length})</div>
        ${chartData.rows.length ? `
          <div class="dm-session-table">
            <div class="dm-table-head">
              <span>Date</span><span>Exercise</span><span>Top Set</span><span style="text-align:right">e1RM / Vol</span>
            </div>
            ${chartData.rows.slice(0, 40).map((r) => `
              <div class="dm-table-row">
                <span class="muted num">${esc(r.date.slice(2))}</span>
                <span class="dm-table-ex">${esc(toTitleCase(r.ex))}</span>
                <span class="num">${r.topWDisp}×${r.topReps}</span>
                <span class="num" style="text-align:right;line-height:1.2"><b>${r.max1RM}</b><div class="muted" style="font-size:9.5px">${Math.round(r.maxVol)} vol</div></span>
              </div>
            `).join('')}
          </div>
        ` : '<div class="muted">No entries in this timeframe.</div>'}
      </div>
    `;
    return renderDetailModalShell(grp.name, `${fullData.series.length} exercise${fullData.series.length === 1 ? '' : 's'} tracked`, body);
  }

  // F) WEEKLY MUSCLE VOLUME BREAKDOWN
  if (d.type === 'muscle-volume') {
    const muscle = d.muscle;
    const wkStart = ui.muscleWeek;
    const wkEnd = shiftDays(wkStart, 6);
    const tgt = getMuscleTarget(muscle);

    // Gather this week's contributions by exercise
    const byEx = {};
    let totalWorking = 0;
    let lastTrained = '';
    (state.logs || []).forEach((l) => {
      if (getMuscle(l.ex) !== muscle) return;
      const working = (l.sets || []).filter((s) => !isWarmupSet(s));
      if (working.length && l.d > lastTrained) lastTrained = l.d;
      if (l.d < wkStart || l.d > wkEnd) return;
      if (!byEx[l.ex]) byEx[l.ex] = { ex: l.ex, working: 0, warmups: 0, vol: 0, bestSet: null, dates: new Set() };
      const rec = byEx[l.ex];
      rec.dates.add(l.d);
      (l.sets || []).forEach((s) => {
        if (isWarmupSet(s)) {
          rec.warmups += 1;
          return;
        }
        rec.working += 1;
        totalWorking += 1;
        rec.vol += calcSetVolumeDisp(s);
        getSetStages(s).forEach((st) => {
          const wD = toDisplayWeight(st.w || 0);
          const r = Number(st.r) || 0;
          if (r <= 0) return;
          const score = calc1RM(wD, r);
          if (!rec.bestSet || score > rec.bestSet.score) {
            rec.bestSet = { wD, r, score, label: formatSetShort(s, getExKind(l.ex)) };
          }
        });
      });
    });

    const pct = Math.min(100, (totalWorking / Math.max(1, tgt.max)) * 100);
    const statusCls = totalWorking < tgt.min ? 'is-below' : totalWorking <= tgt.max ? 'is-optimal' : 'is-high';
    const statusText = totalWorking < tgt.min ? 'Below Target' : totalWorking <= tgt.max ? 'Optimal Zone' : 'High Volume';

    // 4-week mini bar chart ending at selected week
    const weeks4 = [];
    let maxBar = Math.max(tgt.max, 10);
    for (let i = 3; i >= 0; i--) {
      const ws = shiftDays(wkStart, -7 * i);
      const we = shiftDays(ws, 6);
      let cnt = 0;
      (state.logs || []).forEach((l) => {
        if (l.d < ws || l.d > we || getMuscle(l.ex) !== muscle) return;
        cnt += (l.sets || []).filter((s) => !isWarmupSet(s)).length;
      });
      if (cnt > maxBar) maxBar = cnt;
      weeks4.push({ label: i === 0 ? 'Selected' : ws.slice(5), cnt, isSel: i === 0 });
    }

    const exList = Object.values(byEx).sort((a, b) => b.working - a.working);
    const editingTgt = Boolean(d.editingTarget);

    const body = `
      <div class="detail-section">
        <div class="row" style="margin-bottom:8px">
          <span class="dm-status-badge ${statusCls}">${statusText}</span>
          <button type="button" class="ghost xs fixed" data-action="dm-toggle-edit-target">${editingTgt ? 'Done' : 'Edit Target'}</button>
        </div>
        <div class="row" style="align-items:baseline;margin-bottom:6px">
          <span class="num" style="font-size:28px;font-weight:800;letter-spacing:-0.03em">${totalWorking} <span class="muted" style="font-size:13px;font-weight:600">working sets</span></span>
          <span class="num muted fixed" style="font-size:12px">Goal ${tgt.min}–${tgt.max}</span>
        </div>
        <div class="dm-track" style="height:9px">
          <div class="dm-track-fill ${statusCls}" style="width:${pct}%"></div>
        </div>
        ${editingTgt ? `
          <div class="dm-stepper-grid">
            <div>
              <div class="dm-kpi-label" style="margin-bottom:4px">Min Sets</div>
              <div class="dm-stepper">
                <button type="button" class="ghost" data-action="dm-step-target" data-bound="min" data-delta="-1">−</button>
                <span>${tgt.min}</span>
                <button type="button" class="ghost" data-action="dm-step-target" data-bound="min" data-delta="1">+</button>
              </div>
            </div>
            <div>
              <div class="dm-kpi-label" style="margin-bottom:4px">Max Sets</div>
              <div class="dm-stepper">
                <button type="button" class="ghost" data-action="dm-step-target" data-bound="max" data-delta="-1">−</button>
                <span>${tgt.max}</span>
                <button type="button" class="ghost" data-action="dm-step-target" data-bound="max" data-delta="1">+</button>
              </div>
            </div>
          </div>
        ` : ''}
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Exercise Contribution</div>
        ${exList.length ? exList.map((e) => `
          <div class="dm-list-row">
            <div class="dm-row-main">
              <div class="dm-row-title">${esc(toTitleCase(e.ex))}</div>
              <div class="dm-row-meta">${e.bestSet ? `Best: ${esc(e.bestSet.label)}` : '—'} · Vol: ${Math.round(e.vol).toLocaleString()} ${u} · ${[...e.dates].sort().map((x) => x.slice(5)).join(', ')}</div>
            </div>
            <div style="text-align:right;flex:none">
              <div class="num" style="font-weight:800;font-size:13px">${e.working} sets</div>
              ${e.warmups ? `<div class="muted num" style="font-size:10.5px">+${e.warmups} warmup</div>` : ''}
            </div>
          </div>
        `).join('') : `
          <div class="muted" style="text-align:center;padding:12px 0">
            No working sets logged for <b>${esc(muscle)}</b> this week.
            ${lastTrained ? `<div style="margin-top:6px;font-size:12px">Last trained: <b class="num">${esc(lastTrained)}</b></div>` : ''}
          </div>
        `}
      </div>

      <div class="detail-section">
        <div class="detail-section-title">4-Week Volume Trend</div>
        <div class="dm-bars-4w">
          ${weeks4.map((w) => {
            const hPct = Math.max(w.cnt > 0 ? 8 : 0, Math.round((w.cnt / maxBar) * 100));
            return `
              <div class="dm-bar-col ${w.isSel ? 'is-sel' : ''}">
                <span class="dm-bar-val">${w.cnt}</span>
                <div class="dm-bar-track"><div class="dm-bar-fill" style="height:${hPct}%"></div></div>
                <span class="dm-bar-lbl">${esc(w.label)}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
    return renderDetailModalShell(muscle, `${wkStart} – ${wkEnd} · ${totalWorking} working sets`, body);
  }

  // G) PR DEEP-DIVE & STRENGTH CALCULATOR
  if (d.type === 'pr-deep') {
    const ex = d.ex;
    const kind = getExKind(ex);
    const muscle = getMuscle(ex) || 'Custom';
    const exLogs = [...(state.logs || [])]
      .filter((l) => l.ex === ex && l.sets && l.sets.length)
      .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));

    let best1RM = 0;
    let bestSet = null;
    let bestDate = '';
    const timeline = [];
    let runningBest = 0;

    exLogs.forEach((l) => {
      let dayBest = 0;
      let daySet = null;
      l.sets.forEach((s) => {
        if (isWarmupSet(s)) return;
        if (kind === 'timed') {
          const val = Number(s.sec ?? s.r) || 0;
          if (val > dayBest) { dayBest = val; daySet = s; }
          return;
        }
        getSetStages(s).forEach((st) => {
          const r = Number(st.r) || 0;
          if (r <= 0) return;
          const val = calc1RM(Number(st.w) || 0, r);
          if (val > dayBest) { dayBest = val; daySet = s; }
        });
      });
      if (dayBest > runningBest && daySet) {
        const delta = runningBest > 0 ? dayBest - runningBest : 0;
        runningBest = dayBest;
        best1RM = dayBest;
        bestSet = daySet;
        bestDate = l.d;
        timeline.push({ date: l.d, val: dayBest, delta, set: daySet });
      }
    });

    const bestDisp = kind === 'timed' ? `${best1RM}s` : `${Math.round(toDisplayWeight(best1RM) * 10) / 10} ${u}`;
    const stepUnit = state.unit === 'lbs' ? 10 : 5;
    const curDispVal = toDisplayWeight(best1RM);
    const nextMilestone = curDispVal > 0 ? Math.ceil((curDispVal + 0.01) / stepUnit) * stepUnit : stepUnit;
    const prevMilestone = Math.max(0, nextMilestone - stepUnit);
    const away = Math.max(0, Math.round((nextMilestone - curDispVal) * 10) / 10);
    const msPct = kind === 'timed' ? 0 : Math.min(100, Math.round(((curDispVal - prevMilestone) / stepUnit) * 100));

    const repMaxes = kind === 'timed' ? [] : [1, 3, 5, 8, 10, 12].map((r) => {
      const estKg = r === 1 ? best1RM : best1RM / (1 + r / 30);
      return { r, w: Math.round(toDisplayWeight(estKg) * 10) / 10 };
    });

    const body = `
      <div class="pr-hero-banner">
        <div class="row" style="align-items:center">
          ${musclePillHtml(muscle)}
          <span class="muted num" style="font-size:11px;flex:none">${esc(bestDate || '—')}</span>
        </div>
        <div class="pr-hero-val">${esc(bestDisp)}</div>
        <div class="muted num" style="font-size:12px;margin-top:4px">
          ${bestSet ? `Winning set: <b style="color:var(--text)">${formatSetHtml(bestSet, kind, false)}</b>` : 'No working sets recorded yet.'}
        </div>
      </div>

      ${kind !== 'timed' && best1RM > 0 ? `
        <div class="detail-section">
          <div class="detail-section-title">Next Milestone</div>
          <div class="row" style="margin-bottom:6px;font-size:12.5px">
            <span class="num"><b style="color:var(--accent)">${away} ${u}</b> away from <b>${nextMilestone} ${u}</b> Est. 1RM</span>
            <span class="muted num fixed">${msPct}%</span>
          </div>
          <div class="dm-track" style="height:8px"><div class="dm-track-fill" style="width:${msPct}%"></div></div>
        </div>

        <div class="detail-section">
          <div class="detail-section-title">Rep-Max Estimates (Epley)</div>
          <div class="rm-grid">
            ${repMaxes.map((x) => `
              <div class="rm-pill">
                <div class="rm-lbl">${x.r}RM</div>
                <div class="rm-wt">${x.w} ${u}</div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="detail-section">
        <div class="detail-section-title">PR Progression Timeline</div>
        ${timeline.length <= 1 ? `
          <div class="muted" style="font-size:12.5px">
            ${timeline.length === 1 ? `First recorded PR (${esc(bestDate)} — ${esc(formatSetShort(bestSet, kind))}). Log a heavier set to start your progression timeline.` : 'No PRs recorded yet.'}
          </div>
        ` : `
          <div class="dm-timeline">
            ${[...timeline].reverse().map((t) => {
              const valStr = kind === 'timed' ? `${t.val}s` : `${Math.round(toDisplayWeight(t.val) * 10) / 10} ${u}`;
              const dStr = t.delta > 0 ? (kind === 'timed' ? `+${t.delta}s` : `+${Math.round(toDisplayWeight(t.delta) * 10) / 10} ${u}`) : 'First PR';
              return `
                <div class="dm-tl-item">
                  <div class="dm-row-main">
                    <div class="dm-row-title num">${valStr} <span class="muted" style="font-size:11.5px;font-weight:500">· ${formatSetHtml(t.set, kind, false)}</span></div>
                    <div class="dm-row-meta">${esc(t.date)}</div>
                  </div>
                  <span class="dm-status-badge ${t.delta > 0 ? 'is-trained' : ''}">${esc(dStr)}</span>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;
    return renderDetailModalShell(toTitleCase(ex), `${muscle} · PR Deep-Dive`, body);
  }

  // H) EXERCISE HUB (3 TABS: History, Warm-Up, Notes)
  if (d.type === 'ex-hub') {
    const ex = d.ex;
    const tab = d.tab || 'history';
    const kind = getExKind(ex);
    const muscle = getMuscle(ex) || 'Custom';
    const exLogs = [...(state.logs || [])]
      .filter((l) => l.ex === ex && l.sets && l.sets.length)
      .sort((a, b) => (a.d < b.d ? 1 : -1));

    let bestW = 0; let best1RM = 0; let bestSetVol = 0;
    exLogs.forEach((l) => l.sets.forEach((s) => {
      if (isWarmupSet(s)) return;
      const setVol = calcSetVolumeDisp(s);
      if (setVol > bestSetVol) bestSetVol = setVol;
      getSetStages(s).forEach((st) => {
        const wD = toDisplayWeight(st.w || 0);
        const r = Number(st.r) || 0;
        if (wD > bestW) bestW = wD;
        const e1 = calc1RM(wD, r);
        if (e1 > best1RM) best1RM = e1;
      });
    }));

    const barDisp = state.unit === 'lbs' ? 45 : 20;
    const step = state.unit === 'lbs' ? 5 : 2.5;
    const roundTo = (v) => Math.max(0, Math.round(v / step) * step);
    const defaultTarget = d.warmupWt != null ? Number(d.warmupWt) : (bestW > 0 ? bestW : (state.unit === 'lbs' ? 135 : 60));
    const showPlates = d.showPlates !== false;

    let tabBody = '';
    if (tab === 'history') {
      tabBody = `
        <div class="dm-kpi-grid">
          <div class="dm-kpi">
            <div class="dm-kpi-label">Best Weight</div>
            <div class="dm-kpi-val is-accent" style="font-size:16px">${bestW > 0 ? `${bestW}${u}` : '—'}</div>
          </div>
          <div class="dm-kpi">
            <div class="dm-kpi-label">Best e1RM</div>
            <div class="dm-kpi-val" style="font-size:16px">${best1RM > 0 ? `${Math.round(best1RM * 10) / 10}${u}` : '—'}</div>
          </div>
          <div class="dm-kpi">
            <div class="dm-kpi-label">Top Set Vol</div>
            <div class="dm-kpi-val" style="font-size:16px">${bestSetVol > 0 ? `${Math.round(bestSetVol)}` : '—'}</div>
          </div>
        </div>
        <div class="detail-section">
          <div class="detail-section-title">Last 5 Sessions</div>
          ${exLogs.length ? exLogs.slice(0, 5).map((l) => {
            const working = l.sets.filter((s) => !isWarmupSet(s));
            const vol = Math.round(working.reduce((a, s) => a + calcSetVolumeDisp(s), 0));
            return `
              <div class="dm-list-row" style="flex-direction:column;align-items:flex-start;gap:4px">
                <div class="row" style="width:100%">
                  <b class="num">${esc(l.d)}</b>
                  <span class="muted num fixed" style="font-size:11px">Vol: ${vol} ${u}</span>
                </div>
                <div class="muted num" style="font-size:12px">${working.map((s) => formatSetHtml(s, kind, true)).join(' · ') || 'Warm-ups only'}</div>
              </div>
            `;
          }).join('') : '<div class="muted">No logged sessions for this exercise yet.</div>'}
        </div>
      `;
    } else if (tab === 'warmup') {
      const ramp = kind === 'weighted' ? [
        { lbl: 'Warm-up 1 (Bar)', w: Math.min(barDisp, defaultTarget), r: 10, work: false },
        { lbl: 'Warm-up 2 (50%)', w: roundTo(defaultTarget * 0.5), r: 8, work: false },
        { lbl: 'Warm-up 3 (70%)', w: roundTo(defaultTarget * 0.7), r: 5, work: false },
        { lbl: 'Warm-up 4 (85%)', w: roundTo(defaultTarget * 0.85), r: 2, work: false },
        { lbl: 'Working Set', w: defaultTarget, r: 'Target', work: true }
      ] : [
        { lbl: 'Warm-up 1', w: 0, r: 6, work: false },
        { lbl: 'Warm-up 2', w: 0, r: 10, work: false },
        { lbl: 'Working Set', w: defaultTarget, r: 'Target', work: true }
      ];
      const plateInfo = kind === 'weighted' ? calculatePlates(defaultTarget, barDisp, state.unit) : null;
      tabBody = `
        <div class="detail-section">
          <div class="detail-section-title">Target Working Weight (${u})</div>
          <div class="row">
            <input id="dm-warmup-wt" type="number" inputmode="decimal" step="${step}" value="${defaultTarget}">
            ${kind === 'weighted' ? `<button type="button" class="${showPlates ? 'active' : 'ghost'} sm fixed" data-action="dm-toggle-plates">Plates</button>` : ''}
          </div>
        </div>
        <div class="detail-section" id="dm-warmup-list">
          <div class="detail-section-title">Progressive Warm-Up Ramp</div>
          ${ramp.map((st) => `
            <div class="dm-warmup-step ${st.work ? 'is-work' : ''}">
              <div>
                <div style="font-weight:700;font-size:13px">${st.lbl}</div>
                ${showPlates && kind === 'weighted' && st.w > barDisp ? `<div class="muted num" style="font-size:11px">Side: ${calculatePlates(st.w, barDisp, state.unit).perSideList.map((x) => `${x.count}×${x.p}`).join(' + ') || 'Bar'}</div>` : ''}
              </div>
              <b class="num">${kind === 'weighted' ? `${st.w} ${u}` : 'BW'} × ${st.r}</b>
            </div>
          `).join('')}
        </div>
        ${showPlates && plateInfo && kind === 'weighted' ? `
          <div class="detail-section">
            <div class="detail-section-title">Working Weight Plates (${barDisp}${u} Bar)</div>
            ${renderPlateResultHtml(defaultTarget, barDisp)}
          </div>
        ` : ''}
      `;
    } else {
      const note = state.exNotes?.[ex] || '';
      const groupObj = CHART_MUSCLE_GROUPS.find((g) => g.muscles.includes(muscle));
      tabBody = `
        <div class="detail-section">
          <div class="row" style="margin-bottom:8px">
            <span class="detail-section-title" style="margin:0">Form Cues &amp; Notes</span>
            <span class="muted fixed" id="dm-cue-status" style="font-size:11px">Auto-saved</span>
          </div>
          <textarea id="dm-ex-notes-area" rows="5" data-ex-hub-note="${esc(ex)}" placeholder="Seat pin, pause cue, grip width, tempo...">${esc(note)}</textarea>
        </div>
        <div class="detail-section">
          <div class="detail-section-title">Muscle Tag</div>
          <div class="row">
            ${musclePillHtml(muscle)}
            ${groupObj ? `<button type="button" class="tonal sm fixed" data-action="dm-jump-prog-chart" data-group="${esc(groupObj.name)}" data-ex="${esc(ex)}">View Chart ↗</button>` : ''}
          </div>
        </div>
      `;
    }

    const body = `
      <div class="dm-tabs" role="tablist">
        <button type="button" class="dm-tab-btn ${tab === 'history' ? 'active' : ''}" data-action="dm-ex-tab" data-tab="history">History</button>
        <button type="button" class="dm-tab-btn ${tab === 'warmup' ? 'active' : ''}" data-action="dm-ex-tab" data-tab="warmup">Warm-Up</button>
        <button type="button" class="dm-tab-btn ${tab === 'notes' ? 'active' : ''}" data-action="dm-ex-tab" data-tab="notes">Notes</button>
      </div>
      ${tabBody}
    `;
    return renderDetailModalShell(toTitleCase(ex), `${muscle} · Exercise Hub`, body);
  }

  // I) DAILY PROTEIN / MACRO TRACKER
  if (d.type === 'protein-detail') {
    const date = today();
    const pTarget = state.protein?.target || 150;
    const pToday = state.protein?.logs?.[date] || 0;
    const rem = Math.max(0, pTarget - pToday);
    const pct = Math.min(100, Math.round((pToday / Math.max(1, pTarget)) * 100));
    const entries = detailPrefs.proteinEntries?.[date] || [];

    const days7 = [];
    let maxBar = Math.max(pTarget, 20);
    for (let i = 6; i >= 0; i--) {
      const ds = shiftDays(date, -i);
      const val = state.protein?.logs?.[ds] || 0;
      if (val > maxBar) maxBar = val;
      days7.push({ label: i === 0 ? 'Now' : new Date(ds + 'T00:00').toLocaleDateString('en', { weekday: 'short' }).slice(0, 2), val, hit: val >= pTarget });
    }

    const body = `
      <div class="pr-hero-banner">
        <div class="row" style="align-items:baseline">
          <div class="pr-hero-val" style="margin-top:0">${pToday}g <span class="muted" style="font-size:15px;font-weight:600">/ ${pTarget}g</span></div>
          <span class="dm-status-badge ${pToday >= pTarget ? 'is-optimal' : 'is-trained'} fixed">${pct}%</span>
        </div>
        <div class="muted num" style="font-size:12px;margin:4px 0 8px">${rem > 0 ? `${rem}g remaining today` : 'Daily goal hit!'}</div>
        <div class="dm-track" style="height:9px"><div class="dm-track-fill ${pToday >= pTarget ? 'is-optimal' : ''}" style="width:${pct}%"></div></div>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Quick Add</div>
        <div class="dm-quick-chips" style="margin-bottom:10px">
          ${[5, 10, 20, 25, 30].map((g) => `<button type="button" class="dm-quick-chip" data-action="dm-pro-add" data-g="${g}">+${g}g</button>`).join('')}
        </div>
        <div class="row" style="margin-bottom:8px">
          <input id="dm-pro-label" type="text" placeholder="Optional label (e.g. Whey Shake)">
        </div>
        <div class="row">
          <input id="dm-pro-custom" type="number" inputmode="numeric" value="25" placeholder="Grams" style="max-width:100px">
          <button type="button" class="primary" data-action="dm-pro-add-custom">Add Protein</button>
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Today's Entries (${entries.length})</div>
        ${entries.length ? entries.map((en) => `
          <div class="dm-list-row">
            <div class="dm-row-main">
              <div class="dm-row-title">${esc(en.label || 'Protein')}</div>
              <div class="dm-row-meta">${esc(en.ts || '')}</div>
            </div>
            <span class="num" style="font-weight:800;color:var(--accent)">+${en.g}g</span>
            <button type="button" class="muted-del-btn fixed" data-action="dm-pro-del" data-id="${esc(en.id)}" aria-label="Delete entry">×</button>
          </div>
        `).join('') : `<div class="muted" style="font-size:12px">${pToday > 0 ? `${pToday}g logged today (no itemized entries yet).` : 'Nothing logged today yet.'}</div>`}
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Daily Goal</div>
        <div class="dm-stepper">
          <button type="button" class="ghost" data-action="dm-pro-goal" data-delta="-10">−</button>
          <span>${pTarget}g</span>
          <button type="button" class="ghost" data-action="dm-pro-goal" data-delta="10">+</button>
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">7-Day Consistency</div>
        <div class="dm-bars-7d">
          ${days7.map((x) => {
            const hPct = Math.max(x.val > 0 ? 8 : 0, Math.round((x.val / maxBar) * 100));
            return `
              <div class="dm-bar-col ${x.hit ? 'is-hit' : ''}">
                <span class="dm-bar-val" style="font-size:9.5px">${x.val}</span>
                <div class="dm-bar-track"><div class="dm-bar-fill" style="height:${hPct}%"></div></div>
                <span class="dm-bar-lbl">${x.label}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Floating Pill Options</div>
        <div class="dm-list-row" style="border-top:0;padding-top:0">
          <span style="font-size:13px;font-weight:600">Compact pill mode</span>
          <button type="button" class="${detailPrefs.compactPill ? 'active' : 'ghost'} xs fixed" data-action="dm-toggle-pill-opt" data-opt="compactPill">${detailPrefs.compactPill ? 'ON' : 'OFF'}</button>
        </div>
        <div class="dm-list-row">
          <span style="font-size:13px;font-weight:600">Hide pill while scrolling</span>
          <button type="button" class="${detailPrefs.hidePillOnScroll ? 'active' : 'ghost'} xs fixed" data-action="dm-toggle-pill-opt" data-opt="hidePillOnScroll">${detailPrefs.hidePillOnScroll ? 'ON' : 'OFF'}</button>
        </div>
      </div>
    `;
    return renderDetailModalShell('Daily Protein', `${date} · ${pct}% of goal`, body);
  }

  // J) FULL SESSION INSPECTOR
  if (d.type === 'session') {
    const date = d.date;
    const dayLogs = (state.logs || []).filter((l) => l.d === date && l.sets && l.sets.length);
    const splitName = inferSessionSplit(dayLogs);
    const durSec = Number(state.sessions?.[date]?.durationSec) || 0;
    const durMins = Math.round(durSec / 60);
    let workingSets = 0; let volume = 0; let prCount = 0;
    const muscles = {};
    dayLogs.forEach((l) => {
      const m = getMuscle(l.ex) || 'Custom';
      l.sets.forEach((s) => {
        if (isWarmupSet(s)) return;
        workingSets += 1;
        muscles[m] = (muscles[m] || 0) + 1;
        volume += calcSetVolumeDisp(s);
        if (checkPRs(l.ex, s, l)) prCount += 1;
      });
    });
    const sessionNote = dayLogs[0]?.note || '';

    const body = `
      <div class="dm-kpi-grid">
        <button type="button" class="dm-kpi is-drilldown" data-action="dm-sess-edit-dur" style="border:0;text-align:left">
          <div class="dm-kpi-label">Duration ✎</div>
          <div class="dm-kpi-val is-accent" style="font-size:17px">${formatDur(durSec)}</div>
        </button>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Working Sets</div>
          <div class="dm-kpi-val" style="font-size:17px">${workingSets}</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Volume</div>
          <div class="dm-kpi-val" style="font-size:17px">${Math.round(volume).toLocaleString()}</div>
          <div class="dm-kpi-sub">${u}${prCount ? ` · ${prCount} PR` : ''}</div>
        </div>
      </div>

      ${d.editingDur ? `
        <div class="detail-section">
          <div class="detail-section-title">Edit Session Duration (Minutes)</div>
          <div class="row">
            <input id="dm-sess-dur-mins" type="number" inputmode="numeric" min="0" max="600" value="${durMins}">
            <button type="button" class="primary sm fixed" data-action="dm-sess-save-dur" data-date="${esc(date)}">Save</button>
          </div>
        </div>
      ` : ''}

      <div class="dm-pill-row wrap">
        ${Object.entries(muscles).sort((a, b) => b[1] - a[1]).map(([m, c]) => `<span class="muscle-pill mg-${esc(m.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}">${esc(m)} ${c}</span>`).join('')}
      </div>

      ${dayLogs.map((l) => {
        const kind = getExKind(l.ex);
        let top1RM = 0;
        l.sets.forEach((s) => {
          if (isWarmupSet(s)) return;
          getSetStages(s).forEach((st) => {
            top1RM = Math.max(top1RM, calc1RM(toDisplayWeight(st.w || 0), Number(st.r) || 0));
          });
        });
        return `
          <div class="detail-section">
            <div class="row" style="margin-bottom:8px">
              <b style="text-transform:capitalize">${esc(toTitleCase(l.ex))}</b>
              <span class="muted num fixed" style="font-size:11px">${top1RM > 0 ? `e1RM ${Math.round(top1RM * 10) / 10}${u}` : ''}</span>
            </div>
            ${l.sets.map((s, idx) => {
              const isW = isWarmupSet(s);
              const isPR = !isW && checkPRs(l.ex, s, l);
              return `
                <div class="dm-list-row" style="padding:7px 0">
                  <span class="muted num" style="width:42px;flex:none">${isW ? 'W' : `Set ${idx + 1}`}</span>
                  <span class="num" style="flex:1;font-weight:700">${formatSetHtml(s, kind, true)}</span>
                  ${isPR ? '<span class="dm-status-badge is-trained">PR</span>' : isW ? '<span class="dm-status-badge">Warmup</span>' : ''}
                </div>
              `;
            }).join('')}
          </div>
        `;
      }).join('')}

      ${dayLogs.length ? `
        <div class="detail-section">
          <div class="detail-section-title">Session Note</div>
          <textarea id="dm-sess-note" rows="2" placeholder="How did this session feel?">${esc(sessionNote)}</textarea>
          <button type="button" class="tonal sm" data-action="dm-sess-save-note" data-date="${esc(date)}" style="margin-top:8px;width:100%">Save Note</button>
        </div>
      ` : ''}

      <div class="detail-section" style="display:flex;flex-direction:column;gap:8px">
        <button type="button" class="primary" data-action="dm-repeat-session" data-date="${esc(date)}">Repeat This Workout</button>
        <div class="cloud-grid" style="margin-top:0">
          <button type="button" class="tonal" data-action="edit-history-day" data-date="${esc(date)}">Edit Session</button>
          <button type="button" class="danger" data-action="dm-delete-session" data-date="${esc(date)}">Delete Session</button>
        </div>
      </div>
    `;
    return renderDetailModalShell(splitName, `${date}${prCount ? ` · ${prCount} PR${prCount === 1 ? '' : 's'}` : ''}`, body);
  }

  // K) SPLIT BLUEPRINT MODAL
  if (d.type === 'split-blueprint') {
    const [si, di] = String(d.sd || '').split(':').map(Number);
    const sp = state.sp?.[si];
    const day = sp?.days?.[di];
    if (!day) return '';

    const muscles = [...new Set(day.e.map((x) => getMuscle(x)).filter(Boolean))];
    const matchingRuns = getAllSessionsMeta().filter((s) => s.split === day.n);
    const lastRun = matchingRuns[0]?.date || '—';
    const avgVol = matchingRuns.length ? Math.round(matchingRuns.reduce((a, s) => a + s.volume, 0) / matchingRuns.length) : 0;

    const body = `
      <div class="dm-kpi-grid cols-2">
        <div class="dm-kpi">
          <div class="dm-kpi-label">Last Performed</div>
          <div class="dm-kpi-val" style="font-size:16px">${esc(lastRun)}</div>
        </div>
        <div class="dm-kpi">
          <div class="dm-kpi-label">Avg Volume</div>
          <div class="dm-kpi-val is-accent" style="font-size:16px">${avgVol ? `${avgVol.toLocaleString()} ${u}` : '—'}</div>
        </div>
      </div>

      ${muscles.length ? `
        <div class="dm-pill-row wrap">
          ${muscles.map((m) => musclePillHtml(m)).join('')}
        </div>
      ` : ''}

      <div class="detail-section">
        <div class="detail-section-title">Default Exercises (${day.e.length})</div>
        ${day.e.map((ex, i) => `
          <div class="dm-list-row">
            <div class="dm-row-main">
              <div class="dm-row-title">${esc(toTitleCase(ex))}</div>
              <div class="dm-row-meta">${esc(getMuscle(ex) || 'Custom')}</div>
            </div>
            <button type="button" class="ghost xs fixed" data-action="dm-bp-move" data-sd="${esc(d.sd)}" data-idx="${i}" data-dir="-1" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="ghost xs fixed" data-action="dm-bp-move" data-sd="${esc(d.sd)}" data-idx="${i}" data-dir="1" ${i === day.e.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="muted-del-btn fixed" data-action="dm-bp-del" data-sd="${esc(d.sd)}" data-idx="${i}">×</button>
          </div>
        `).join('')}
      </div>

      <div class="detail-section">
        <div class="detail-section-title">Add Exercise to Split</div>
        <div class="row">
          <select id="dm-bp-add-select">
            ${state.ex.filter((e) => !day.e.includes(e.n)).map((e) => `<option value="${esc(e.n)}">${esc(e.n)} (${esc(e.m)})</option>`).join('')}
          </select>
          <button type="button" class="primary sm fixed" data-action="dm-bp-add" data-sd="${esc(d.sd)}">Add</button>
        </div>
      </div>
    `;
    return renderDetailModalShell(day.n, `${sp.n} · Split Blueprint`, body);
  }

  return '';
}

const NAV_ITEMS = [
  ['workout', 'Workout', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/></svg>'],
  ['history', 'History', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>'],
  ['squad', 'Squad', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>'],
  ['progress', 'Progress', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>'],
  ['settings', 'Settings', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>']
];

function renderNavBadge(key) {
  const badge = ui.navBadges?.[key];
  if (!badge) return '';
  if (badge === true) return '<span class="nav-badge" aria-hidden="true"></span>';
  return `<span class="nav-badge is-count" aria-hidden="true">${esc(badge)}</span>`;
}

function render(resetScroll = false, animateTab = false) {
  if (!TAB_ORDER.includes(ui.tab)) ui.tab = 'workout';
  if (ui.progressSub === 'squad') ui.progressSub = 'charts';
  document.documentElement.classList.toggle('light', state.theme === 'light');
  applyAccentTheme(state.theme);

  const views = {
    workout: viewWorkout,
    history: viewHistory,
    squad: viewSquad,
    progress: viewProgress,
    settings: viewSettings
  };

  // Snapshot horizontal scroll of every pill-bar before rebuilding panels
  document.querySelectorAll('.pill-bar[data-glide-id]').forEach((bar) => {
    const gid = bar.dataset.glideId;
    if (gid && !bar.closest('#modal')) {
      motion.glideScrolls[gid] = bar.scrollLeft;
    }
  });

  const track = $('#tab-track');
  if (track) {
    const prevScrolls = {};
    TAB_ORDER.forEach((tab) => {
      const panel = getTabPanel(tab);
      if (panel) {
        prevScrolls[tab] = (resetScroll && tab === ui.tab) ? 0 : panel.scrollTop;
        panel.innerHTML = views[tab]();
        panel.scrollLeft = 0;
        panel.scrollTop = prevScrolls[tab];
      }
    });
    syncPanelA11y();
    syncTabTrack(animateTab, 0);
  } else {
    const appEl = $('#app');
    if (appEl) appEl.innerHTML = views[ui.tab]();
  }

  const modalEl = $('#modal');
  const modalChanged = ui.modal !== motion.lastModal;
  const prevBackdrop = !modalChanged ? modalEl.querySelector('.modal-backdrop') : null;
  const prevModalScroll = prevBackdrop ? prevBackdrop.scrollTop : 0;
  const prevDetailBodyScroll = !modalChanged ? (modalEl.querySelector('.detail-body')?.scrollTop || 0) : 0;
  const prevPickerScroll = !modalChanged ? (modalEl.querySelector('.picker-list')?.scrollTop || 0) : 0;
  const prevChipScrolls = !modalChanged ? [...modalEl.querySelectorAll('.chips')].map((el) => el.scrollTop) : [];

  modalEl.innerHTML = viewModal();
  const nextBackdrop = modalEl.querySelector('.modal-backdrop');
  const card = modalEl.querySelector('.modal-card');
  if (card) {
    card.style.setProperty('--ox', `${motion.modalOrigin.x}%`);
    card.style.setProperty('--oy', `${motion.modalOrigin.y}%`);
  }
  if (nextBackdrop && !modalChanged) {
    nextBackdrop.classList.add('is-static');
    nextBackdrop.scrollTop = prevModalScroll;
    const db = modalEl.querySelector('.detail-body');
    if (db) db.scrollTop = prevDetailBodyScroll;
    const pl = modalEl.querySelector('.picker-list');
    if (pl) pl.scrollTop = prevPickerScroll;
    modalEl.querySelectorAll('.chips').forEach((el, i) => {
      if (prevChipScrolls[i] != null) el.scrollTop = prevChipScrolls[i];
    });
  }
  motion.lastModal = ui.modal;

  const pTarget = state.protein?.target || 150;
  const pDate = today();
  const pToday = state.protein?.logs?.[pDate] || 0;
  const pDone = pToday >= pTarget;
  const pRatio = Math.min(1, pTarget > 0 ? pToday / pTarget : 0);
  const pPctStr = `${Math.round(pRatio * 100)}%`;
  const bubbleEl = $('#protein-bubble');
  let fabEl = bubbleEl.querySelector('.protein-fab');
  if (!fabEl) {
    bubbleEl.innerHTML = `
      <button class="protein-fab ${pDone ? 'done' : ''} ${detailPrefs.compactPill ? 'is-compact' : ''}" data-action="open-protein" title="Daily Protein Counter" style="--p-pct:${pPctStr};--p-ratio:${pRatio.toFixed(3)}">
        <span class="protein-fab-fill" aria-hidden="true"></span>
        <span class="protein-fab-label"><span class="protein-fab-dot" aria-hidden="true"></span><span class="num protein-fab-text">${pToday}/${pTarget}g</span></span>
      </button>
    `;
    fabEl = bubbleEl.querySelector('.protein-fab');
  } else {
    fabEl.classList.toggle('done', pDone);
    fabEl.classList.toggle('is-compact', Boolean(detailPrefs.compactPill));
    fabEl.style.setProperty('--p-pct', pPctStr);
    fabEl.style.setProperty('--p-ratio', pRatio.toFixed(3));
    const textEl = fabEl.querySelector('.protein-fab-text');
    if (textEl) textEl.textContent = `${pToday}/${pTarget}g`;
    if (motion.lastProteinVal != null && pToday > motion.lastProteinVal) {
      fabEl.classList.remove('is-bumped');
      void fabEl.offsetWidth;
      fabEl.classList.add('is-bumped');
    }
  }
  motion.lastProteinVal = pToday;
  motion.lastProteinPct = pRatio * 100;

  // Smoothly animate hero completion ring & segmented bar when percentage changes
  const ringFill = document.getElementById('hero-ring-fill');
  const segFills = [...document.querySelectorAll('.hero-seg-fill[data-target-width]')];
  if (ringFill || segFills.length) {
    requestAnimationFrame(() => {
      if (ringFill && ringFill.dataset.targetOffset != null) {
        ringFill.style.strokeDashoffset = `${ringFill.dataset.targetOffset}px`;
      }
      segFills.forEach((el) => {
        if (el.dataset.targetWidth != null && el.style.width !== el.dataset.targetWidth) {
          el.style.width = el.dataset.targetWidth;
        }
      });
    });
  }
  const activeList = getOrderedWorkoutList(ui.activeDate);
  let totalSetsNow = 0;
  let doneSetsNow = 0;
  const nextSegPcts = {};
  activeList.forEach((exName) => {
    const l = state.logs.find((x) => x.d === ui.activeDate && x.ex === exName);
    const c = l ? l.sets.length : 0;
    const d = l ? l.sets.filter((s) => s.done).length : 0;
    totalSetsNow += c;
    doneSetsNow += d;
    nextSegPcts[exName] = c > 0 ? Math.round((d / c) * 100) : 0;
  });
  motion.lastWorkoutPct = totalSetsNow > 0 ? Math.round((doneSetsNow / totalSetsNow) * 100) : 0;
  motion.lastWorkoutDone = doneSetsNow;
  motion.lastSegPcts = nextSegPcts;

  const navEl = $('#nav');
  if (navEl && !navEl.querySelector('.dock-pill')) {
    const dockItems = NAV_ITEMS.slice(0, 4);
    const [settingsKey, settingsLabel, settingsIcon] = NAV_ITEMS[4];
    navEl.innerHTML = `
      <div class="dock-pill">
        <div class="nav-glide"></div>
        ${dockItems.map(([key, label, icon]) =>
          `<button data-action="tab" data-tab="${key}" class="dock-btn ${ui.tab === key ? 'active' : ''}" aria-label="${label}" title="${label}">${icon}${renderNavBadge(key)}</button>`
        ).join('')}
      </div>
      <button data-action="tab" data-tab="${settingsKey}" class="dock-circle-btn ${ui.tab === settingsKey ? 'active' : ''}" aria-label="${settingsLabel}" title="${settingsLabel}">${settingsIcon}${renderNavBadge(settingsKey)}</button>
    `;
  } else if (navEl) {
    // Update persistent #nav in place so .nav-glide never tears down or jumps
    NAV_ITEMS.forEach(([key]) => {
      const btn = navEl.querySelector(`button[data-tab="${key}"]`);
      if (!btn) return;
      btn.classList.toggle('active', ui.tab === key);
      const oldBadge = btn.querySelector('.nav-badge');
      const nextBadgeHtml = renderNavBadge(key);
      if (!nextBadgeHtml && oldBadge) oldBadge.remove();
      else if (nextBadgeHtml && !oldBadge) btn.insertAdjacentHTML('beforeend', nextBadgeHtml);
      else if (nextBadgeHtml && oldBadge && oldBadge.outerHTML !== nextBadgeHtml) {
        oldBadge.outerHTML = nextBadgeHtml;
      }
    });
  }

  if (motion.squashAction) {
    const target = document.querySelector(motion.squashAction);
    if (target) triggerSquash(target);
    motion.squashAction = null;
  }
  motion.lastCheckedKey = null;
  motion.lastPRKey = null;

  updateWakeButton();
  syncStatusBar();
  syncSessionTicker();
  syncMiniBar();
  syncHeaderScrollState();
  syncGlideIndicators();
  const appEl = $('#app');
  if (appEl && appEl.scrollLeft !== 0) appEl.scrollLeft = 0;
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
}

let lastStatusBarTheme = null;
async function syncStatusBar() {
  if (lastStatusBarTheme === state.theme) return;
  const StatusBar = getCapPlugin('StatusBar');
  if (!StatusBar) return;
  try {
    const isLight = state.theme === 'light';
    await StatusBar.setStyle({ style: isLight ? 'LIGHT' : 'DARK' });
    await StatusBar.setBackgroundColor({ color: isLight ? '#f3f5f8' : '#060708' });
    lastStatusBarTheme = state.theme;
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
  const rows = [['Date', 'Exercise', 'Set', 'Reps/Sec', 'Weight (kg)', 'Type', 'RPE', 'Note', 'Drops']];
  state.logs.forEach((l) => {
    const kind = getExKind(l.ex);
    l.sets.forEach((s, i) => {
      const val2 = kind === 'timed' ? (s.sec ?? s.r ?? 0) : s.r;
      const drops = getSetDrops(s);
      const dropStr = drops.length ? drops.map((d) => `${Number(d.w) || 0}x${Number(d.r) || 0}`).join(' -> ') : '';
      rows.push([
        l.d,
        `"${l.ex.replace(/"/g, '""')}"`,
        i + 1,
        val2,
        s.w,
        s.type || 'working',
        s.rpe ?? '',
        `"${(l.note || '').replace(/"/g, '""')}"`,
        `"${dropStr.replace(/"/g, '""')}"`
      ]);
    });
  });
  const csv = rows.map((r) => r.join(',')).join('\n');
  const ok = await exportFile(csv, `ironlog-export-${today()}.csv`, 'text/csv');
  if (ok) toast('CSV exported');
  return ok;
}

function buildWorkoutSummary(date) {
  const dayLogs = state.logs.filter((l) => l.d === date && l.sets.length);
  let workingSets = 0;
  let volume = 0;
  const prs = [];
  dayLogs.forEach((l) => {
    l.sets.forEach((s) => {
      if (isWarmupSet(s)) return;
      workingSets += 1;
      volume += calcSetVolumeDisp(s);
      if (checkPRs(l.ex, s, l) && !prs.includes(l.ex)) prs.push(l.ex);
    });
  });
  const splitName = inferSessionSplit(dayLogs);
  const prevSession = getAllSessionsMeta().find((s) => s.date < date && s.split === splitName) || null;
  ui.editingSummaryDur = false;
  return {
    date,
    splitName,
    durationSec: getSessionElapsedSec(date),
    exerciseCount: dayLogs.length,
    workingSets,
    volume: Math.round(volume * 10) / 10,
    prs,
    prevSession
  };
}

// --- Event Listeners ---
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    tickRestTimer();
    syncWakeLock();
    syncMiniBar();
    // Auto-refresh macro pill if local date rolled over past midnight
    const pTarget = state?.protein?.target || 150;
    const pToday = state?.protein?.logs?.[today()] || 0;
    const fab = document.querySelector('.protein-fab');
    if (fab) {
      const pRatio = Math.min(1, pTarget > 0 ? pToday / pTarget : 0);
      fab.classList.toggle('done', pToday >= pTarget);
      fab.style.setProperty('--p-pct', `${Math.round(pRatio * 100)}%`);
      fab.style.setProperty('--p-ratio', pRatio.toFixed(3));
      const span = fab.querySelector('.protein-fab-text') || fab.querySelector('span');
      if (span) span.textContent = `${pToday}/${pTarget}g`;
    }
  }
});

function selectActiveSetRow(rowEl) {
  if (!rowEl) return;
  const idx = Number(rowEl.dataset.selectSet);
  const exName = rowEl.dataset.ex;
  if (!Number.isInteger(idx) || idx < 0) return;
  ui.activeSetIdx = idx;
  const panel = rowEl.closest('.ex-panel');
  if (!panel) return;
  panel.querySelectorAll('.set-row').forEach((r) => {
    r.classList.toggle('target-row', Number(r.dataset.selectSet) === idx);
  });
  panel.querySelectorAll('[data-action="step-set"]').forEach((b) => {
    b.dataset.idx = String(idx);
  });
  const plateBtn = panel.querySelector('[data-action="open-plate-calc"]');
  if (plateBtn && exName) {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    const w = log?.sets?.[idx]?.w;
    plateBtn.dataset.weight = String(w > 0 ? toDisplayWeight(w) : (state.unit === 'lbs' ? 135 : 60));
  }
}

document.addEventListener('focusin', (e) => {
  const row = e.target.closest('[data-select-set]');
  if (row) selectActiveSetRow(row);
});

document.addEventListener('click', async (e) => {
  const toastAct = e.target.closest('[data-toast-action]');
  if (toastAct && motion.undoFn) {
    const fn = motion.undoFn;
    motion.undoFn = null;
    clearTimeout(motion.toastTimer);
    const t = $('#toast');
    if (t) t.remove();
    haptic(12);
    await fn();
    return;
  }

  // Close open swipe row if tapping outside it
  if (motion.openSwipe && !e.target.closest('.swipe-row.is-open')) {
    const sc = motion.openSwipe.querySelector('.swipe-content');
    if (sc) sc.style.transform = '';
    motion.openSwipe.classList.remove('is-open');
    motion.openSwipe = null;
  }

  if (Date.now() < motion.skipClickUntil) {
    e.preventDefault();
    e.stopPropagation();
    return;
  }

  const btn = e.target.closest('[data-action]');
  if (!btn) {
    if (e.target.dataset?.sheetBackdrop) {
      closeModalSmooth();
      return;
    }
    const row = e.target.closest('[data-select-set]');
    if (row) selectActiveSetRow(row);
    return;
  }

  const action = btn.dataset.action;
  if (action === 'open-hero-sheet' && e.target.closest('input, select, textarea')) return;
  const idx = Number(btn.dataset.idx);
  const exName = btn.dataset.ex;

  // Hold-to-confirm guard: short taps give a helpful hint instead of instant destructive delete
  if (btn.dataset.hold && !btn.dataset.holdConfirmed) {
    const hint = btn.dataset.holdLabel || 'Hold to confirm';
    triggerSquash(btn);
    toast(hint, { duration: 1500 });
    return;
  }
  if (btn.dataset.holdConfirmed) delete btn.dataset.holdConfirmed;

  if (action === 'toggle-search') {
    const key = btn.dataset.key;
    const wrap = btn.closest('.search-expand');
    const inp = wrap?.querySelector('input[type="search"]');
    const isOpen = wrap?.classList.contains('is-open');
    if (isOpen && (!inp || !inp.value)) {
      motion.searchOpen[key] = false;
      wrap?.classList.remove('is-open');
      inp?.blur();
    } else {
      motion.searchOpen[key] = true;
      wrap?.classList.add('is-open');
      setTimeout(() => inp?.focus(), 60);
    }
    return;
  }
  if (action === 'clear-search') {
    const key = btn.dataset.key;
    const wrap = btn.closest('.search-expand');
    const inp = wrap?.querySelector('input[type="search"]');
    if (inp) inp.value = '';
    wrap?.classList.remove('has-value');
    if (key === 'pr') {
      ui.prSearch = '';
      const box = $('#pr-wall-list');
      if (box) box.innerHTML = renderPRWallList();
    } else if (key === 'ex-lib') {
      ui.exLibSearch = '';
      const box = $('#ex-lib-list');
      if (box) box.innerHTML = renderExLibraryRows();
    } else if (key === 'ex-picker') {
      ui.exPickerSearch = '';
      const box = $('#ex-picker-list');
      if (box) box.innerHTML = renderExPickerItems();
    }
    inp?.focus();
    return;
  }

  if (action === 'tab') {
    switchTab(btn.dataset.tab, true);
    return;
  }
  if (action === 'toggle-theme') {
    triggerSquash(btn);
    toggleThemeWithWipe(btn);
    return;
  }
  if (action === 'accent-edit-mode') {
    haptic(6);
    ui.accentEditMode = btn.dataset.mode === 'light' ? 'light' : 'dark';
    render();
    return;
  }
  if (action === 'accent-sync') {
    haptic(8);
    accentPrefs.sync = !accentPrefs.sync;
    if (accentPrefs.sync) {
      const mode = ui.accentEditMode || (state.theme === 'light' ? 'light' : 'dark');
      const hex = accentPrefs[mode];
      accentPrefs.dark = hex;
      accentPrefs.light = hex;
    }
    saveAccentPrefs();
    applyAccentTheme(state.theme);
    render();
    return;
  }
  if (action === 'accent-preset') {
    haptic(8);
    const mode = ui.accentEditMode || (state.theme === 'light' ? 'light' : 'dark');
    if (setAccentForMode(mode, btn.dataset.hex)) {
      if (state.theme !== mode && !accentPrefs.sync) {
        toast(`Saved for ${mode === 'dark' ? 'Dark' : 'Light'} Mode`);
      }
      render();
    }
    return;
  }
  if (action === 'accent-reset') {
    haptic(10);
    accentPrefs = { ...DEFAULT_ACCENTS };
    saveAccentPrefs();
    applyAccentTheme(state.theme);
    toast('Accents reset to default');
    render();
    return;
  }
  if (action === 'toggle-wake') {
    haptic(10);
    motion.squashAction = '#wake-btn';
    state.keepAwake = !state.keepAwake;
    await syncWakeLock();
    toast(state.keepAwake ? 'Screen will stay awake' : 'Screen sleep restored');
    await save();
    return;
  }
  if (action === 'open-plate-calc') {
    recordModalOrigin(btn);
    ui.plateTargetDisp = btn.dataset.weight ? Number(btn.dataset.weight) : (state.unit === 'lbs' ? 135 : 60);
    ui.plateBarDisp = state.unit === 'lbs' ? 45 : 20;
    ui.modal = 'plates';
    render();
    return;
  }
  if (action === 'start-workout') {
    haptic(12);
    if (isWipeGuardBlocking()) {
      ensureSessionStarted(ui.activeDate);
      await save();
      if (cloudBackupUI.wipeGuard.summary?.hasAnyWorkoutData) {
        openDetailModal({ type: 'cloud-wipe-guard', confirmFresh: false });
      } else {
        toast('Auto-backup paused until cloud check finishes');
      }
      return;
    }
    ensureSessionStarted(ui.activeDate);
    await save();
    triggerCloudAutoBackup('start-workout', { activeSessionId: ui.activeDate });
    return;
  }
  if (action === 'reset-workout') {
    haptic([15, 25, 15]);
    resetSessionTimerOnly(ui.activeDate);
    toast('Workout timer reset');
    await save();
    return;
  }
  if (action === 'finish-workout') {
    haptic([15, 40, 20]);
    const sess = state.sessions[ui.activeDate] || {};
    if (sess.activeStart) {
      sess.durationSec = (sess.durationSec || 0) + Math.max(0, Math.floor((Date.now() - sess.activeStart) / 1000));
      delete sess.activeStart;
      state.sessions[ui.activeDate] = sess;
    }
    openSummaryModal(ui.activeDate, btn);
    await save();
    squadAuth.editingHistoryDate = null;
    squadAuth.editingHistorySnapshot = '';
    triggerSquadAutoSync('finish-workout');
    markCloudArchiveDriftForDate(ui.activeDate);
    triggerCloudAutoBackup('finish-workout');
    return;
  }
  if (action === 'open-summary') {
    openSummaryModal(ui.activeDate, btn);
    render();
    return;
  }
  if (action === 'open-hero-sheet') {
    const sheetType = btn.dataset.sheet;
    if (!sheetType) return;
    recordModalOrigin(btn);
    openDetailModal({ type: sheetType, date: ui.activeDate });
    return;
  }
  if (action === 'hero-jump-ex') {
    const targetEx = btn.dataset.ex;
    if (!targetEx) return;
    haptic(8);
    ui.openEx = targetEx;
    ui.activeSetIdx = null;
    closeModalSmooth();
    setTimeout(() => {
      const escSel = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v.replace(/(["\\])/g, '\\$1'));
      const card = document.querySelector(`.ex-card[data-ex-card="${escSel(targetEx)}"]`);
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.remove('is-jump-highlight');
        void card.offsetWidth;
        card.classList.add('is-jump-highlight');
        setTimeout(() => card.classList.remove('is-jump-highlight'), 900);
      }
    }, 220);
    return;
  }
  if (action === 'hero-view-summary') {
    haptic(8);
    const dt = ui.detail?.date || ui.activeDate;
    ui.detail = null;
    openSummaryModal(dt, btn);
    render();
    return;
  }
  if (action === 'hero-reset-title') {
    const dt = ui.detail?.date || ui.activeDate;
    if (state.sessions?.[dt]) {
      const next = { ...state.sessions[dt] };
      delete next.title;
      if (hasSessionMeta(next) || next.durationSec || next.activeStart || next.startedAt) state.sessions[dt] = next;
      else delete state.sessions[dt];
    }
    const defTitle = getDefaultSplitTitle(dt);
    const inp = $('#hero-title-input');
    if (inp) inp.value = defTitle;
    toast('Title reset to split name');
    await save();
    return;
  }
  if (action === 'hero-set-mode') {
    haptic(6);
    const dt = ui.detail?.date || ui.activeDate;
    const mode = btn.dataset.mode || 'normal';
    state.sessions = state.sessions || {};
    const next = { ...(state.sessions[dt] || {}) };
    if (mode === 'normal') delete next.mode;
    else next.mode = mode;
    if (hasSessionMeta(next) || next.durationSec || next.activeStart || next.startedAt) state.sessions[dt] = next;
    else delete state.sessions[dt];
    await save();
    return;
  }
  if (action === 'hero-set-rpe') {
    haptic(6);
    const dt = ui.detail?.date || ui.activeDate;
    const rpeVal = Number(btn.dataset.rpe);
    state.sessions = state.sessions || {};
    const next = { ...(state.sessions[dt] || {}) };
    next.rpe = next.rpe === rpeVal ? null : rpeVal;
    if (next.rpe == null) delete next.rpe;
    if (hasSessionMeta(next) || next.durationSec || next.activeStart || next.startedAt) state.sessions[dt] = next;
    else delete state.sessions[dt];
    await save();
    return;
  }
  if (action === 'hero-toggle-tag') {
    haptic(6);
    const dt = ui.detail?.date || ui.activeDate;
    const tag = btn.dataset.tag;
    if (!tag) return;
    state.sessions = state.sessions || {};
    const next = { ...(state.sessions[dt] || {}) };
    const tags = Array.isArray(next.tags) ? [...next.tags] : [];
    const pos = tags.indexOf(tag);
    if (pos >= 0) tags.splice(pos, 1);
    else tags.push(tag);
    if (tags.length) next.tags = tags;
    else delete next.tags;
    if (hasSessionMeta(next) || next.durationSec || next.activeStart || next.startedAt) state.sessions[dt] = next;
    else delete state.sessions[dt];
    await save();
    return;
  }
  if (action === 'hero-toggle-save-split') {
    haptic(6);
    if (ui.detail) {
      ui.detail.savingSplit = !ui.detail.savingSplit;
      if (ui.detail.savingSplit) ui.detail.duplicating = false;
      render();
    }
    return;
  }
  if (action === 'hero-confirm-save-split') {
    const dt = ui.detail?.date || ui.activeDate;
    const list = getOrderedWorkoutList(dt);
    if (!list.length) return toast('Add at least one exercise first');
    const name = ($('#hero-new-split-name')?.value || '').trim();
    if (!name) return toast('Enter a split name');
    state.sp = state.sp || [];
    state.sp.push({ n: name, days: [{ n: name, e: [...list] }] });
    if (ui.detail) {
      ui.detail.savingSplit = false;
      ui.detail.newSplitName = '';
    }
    haptic([12, 30, 16]);
    toast(`Saved split "${name}"`);
    await save();
    scheduleCloudCatchupSync('save-split');
    return;
  }
  if (action === 'hero-toggle-dup') {
    haptic(6);
    if (ui.detail) {
      ui.detail.duplicating = !ui.detail.duplicating;
      if (ui.detail.duplicating) ui.detail.savingSplit = false;
      render();
    }
    return;
  }
  if (action === 'hero-confirm-dup') {
    const dt = ui.detail?.date || ui.activeDate;
    const targetDate = ($('#hero-dup-date')?.value || '').trim();
    if (!targetDate) return toast('Choose a target date');
    if (targetDate === dt) return toast('Pick a different date');
    const list = getOrderedWorkoutList(dt);
    if (!list.length) return toast('No exercises to duplicate');
    let copied = 0;
    state.hiddenEx = state.hiddenEx || {};
    state.hiddenEx[targetDate] = (state.hiddenEx[targetDate] || []).filter((x) => !list.includes(x));
    list.forEach((ex) => {
      const srcLog = state.logs.find((l) => l.d === dt && l.ex === ex);
      const existing = state.logs.find((l) => l.d === targetDate && l.ex === ex);
      if (existing && existing.sets.length) return;
      const dstLog = getOrCreateLog(targetDate, ex);
      if (srcLog && srcLog.sets.length) {
        dstLog.sets = srcLog.sets.map(cloneSetForCopy);
      } else if (!dstLog.sets.length) {
        const kind = getExKind(ex);
        dstLog.sets = [{ ...(kind === 'timed' ? { sec: 30, r: 1, w: 0 } : { r: 8, w: kind === 'bodyweight' ? 0 : 20 }), type: 'working', done: false }];
      }
      const ss = state.supersets?.[dt]?.[ex];
      if (ss) {
        state.supersets[targetDate] = state.supersets[targetDate] || {};
        state.supersets[targetDate][ex] = ss;
      }
      copied += 1;
    });
    if (!state.exOrder[targetDate]?.length) {
      state.exOrder[targetDate] = [...list];
    }
    if (ui.detail) ui.detail.duplicating = false;
    haptic([12, 24]);
    toast(copied ? `Copied ${copied} exercise${copied === 1 ? '' : 's'} to ${targetDate}` : `Exercises already exist on ${targetDate}`);
    await save();
    return;
  }
  if (action === 'hero-timer-toggle') {
    const dt = ui.detail?.date || ui.activeDate;
    state.sessions = state.sessions || {};
    const sess = { ...(state.sessions[dt] || {}) };
    if (sess.activeStart) {
      sess.durationSec = (sess.durationSec || 0) + Math.max(0, Math.floor((Date.now() - sess.activeStart) / 1000));
      delete sess.activeStart;
      state.sessions[dt] = sess;
      haptic(8);
    } else {
      if (!sess.startedAt) sess.startedAt = Date.now();
      sess.activeStart = Date.now();
      state.sessions[dt] = sess;
      haptic(12);
    }
    await save();
    return;
  }
  if (action === 'hero-timer-reset') {
    const dt = ui.detail?.date || ui.activeDate;
    const elapsed = getSessionElapsedSec(dt);
    if (elapsed > 0 && !confirm('Reset workout timer to 00:00:00?')) return;
    haptic([15, 25, 15]);
    resetSessionTimerOnly(dt);
    toast('Workout timer reset');
    await save();
    return;
  }
  if (action === 'hero-dur-delta') {
    const dt = ui.detail?.date || ui.activeDate;
    const delta = Number(btn.dataset.delta) || 0;
    haptic(6);
    setSessionDurationExact(dt, getSessionElapsedSec(dt) + delta);
    await save();
    return;
  }
  if (action === 'hero-dur-preset') {
    const dt = ui.detail?.date || ui.activeDate;
    const mins = Number(btn.dataset.mins) || 0;
    haptic(8);
    setSessionDurationExact(dt, mins * 60);
    toast(`Duration set to ${mins}m`);
    await save();
    return;
  }
  if (action === 'hero-rest-start') {
    const sec = Math.max(5, Number(btn.dataset.sec) || 60);
    haptic(10);
    startRest(sec);
    updateLiveRestSheetDOM();
    return;
  }
  if (action === 'hero-rest-custom-start') {
    const sec = Math.round(Number($('#hero-rest-custom')?.value) || 0);
    if (sec < 5) return toast('Enter at least 5 seconds');
    if (ui.detail) ui.detail.customRest = sec;
    haptic(10);
    startRest(Math.min(900, sec));
    updateLiveRestSheetDOM();
    return;
  }
  if (action === 'hero-rest-adjust') {
    const delta = Number(btn.dataset.delta) || 0;
    if (timer.remaining <= 0) return;
    haptic(6);
    if (timer.paused) {
      timer.remaining = Math.max(0, timer.remaining + delta);
      if (timer.remaining <= 0) {
        finishRestTimer(true);
        return;
      }
    } else {
      timer.endAt += delta * 1000;
      if (timer.endAt <= Date.now()) {
        finishRestTimer(true);
        return;
      }
      if (delta > 0) timer.remaining = Math.ceil((timer.endAt - Date.now()) / 1000);
      else tickRestTimer();
      scheduleRestNotification(timer.endAt);
    }
    if (delta > 0) timer.total = Math.max(timer.total, timer.remaining);
    updateRestUI();
    return;
  }
  if (action === 'hero-toggle-pref') {
    const pref = btn.dataset.pref;
    if (pref !== 'autoRestOnComplete' && pref !== 'restAlertEnabled') return;
    haptic(6);
    detailPrefs[pref] = detailPrefs[pref] === false ? true : false;
    saveDetailPrefs();
    render();
    return;
  }
  if (action === 'hero-ex-set-plus') {
    const dt = ui.detail?.date || ui.activeDate;
    const targetEx = btn.dataset.ex;
    if (!targetEx) return;
    haptic(6);
    const log = getOrCreateLog(dt, targetEx);
    const kind = getExKind(targetEx);
    const last = log.sets[log.sets.length - 1];
    const newSet = kind === 'timed'
      ? { sec: last ? (last.sec ?? last.r ?? 30) : 30, r: 1, w: last ? last.w : 0, type: 'working', done: false }
      : { r: last ? last.r : 8, w: last ? last.w : (kind === 'bodyweight' ? 0 : 20), type: 'working', done: false };
    log.sets.push(newSet);
    await save();
    return;
  }
  if (action === 'hero-ex-set-minus') {
    const dt = ui.detail?.date || ui.activeDate;
    const targetEx = btn.dataset.ex;
    if (!targetEx) return;
    const log = state.logs.find((l) => l.d === dt && l.ex === targetEx);
    if (!log || !log.sets.length) return;
    let remIdx = -1;
    for (let i = log.sets.length - 1; i >= 0; i--) {
      if (!log.sets[i].done) { remIdx = i; break; }
    }
    if (remIdx < 0) {
      if (!confirm(`Remove the last completed set from ${targetEx}?`)) return;
      remIdx = log.sets.length - 1;
    }
    haptic(6);
    log.sets.splice(remIdx, 1);
    if (!log.sets.length && !log.note) state.logs.splice(state.logs.indexOf(log), 1);
    Object.keys(motion.rowPRBadges).forEach((k) => {
      if (k.startsWith(`${dt}|${targetEx}|`)) delete motion.rowPRBadges[k];
    });
    await save();
    return;
  }
  if (action === 'hero-add-exercise') {
    haptic(8);
    if (history.state?.ironlogDetail) {
      try { history.back(); } catch { /* ignore */ }
    }
    ui.detail = null;
    unlockModalScroll();
    recordModalOrigin(btn);
    ui.exPickerSearch = '';
    ui.exPickerMuscle = 'ALL';
    delete motion.glideRects['picker-muscle'];
    delete motion.glideScrolls['picker-muscle'];
    motion.searchOpen['ex-picker'] = false;
    ui.modal = 'ex-picker';
    render();
    return;
  }
  if (action === 'hero-complete-remaining') {
    const dt = ui.detail?.date || ui.activeDate;
    const list = getOrderedWorkoutList(dt);
    let pending = 0;
    list.forEach((ex) => {
      const log = state.logs.find((l) => l.d === dt && l.ex === ex);
      if (log) pending += log.sets.filter((s) => !s.done).length;
    });
    if (!pending) return;
    if (!confirm(`Mark all ${pending} remaining set${pending === 1 ? '' : 's'} as completed?`)) return;
    haptic([12, 24]);
    list.forEach((ex) => {
      const log = state.logs.find((l) => l.d === dt && l.ex === ex);
      if (log) log.sets.forEach((s) => { s.done = true; });
    });
    toast(`Completed ${pending} remaining set${pending === 1 ? '' : 's'}`);
    await save();
    return;
  }
  if (action === 'hero-uncheck-all') {
    const dt = ui.detail?.date || ui.activeDate;
    const list = getOrderedWorkoutList(dt);
    let checked = 0;
    list.forEach((ex) => {
      const log = state.logs.find((l) => l.d === dt && l.ex === ex);
      if (log) checked += log.sets.filter((s) => s.done).length;
    });
    if (!checked) return;
    if (!confirm(`Uncheck all ${checked} completed set${checked === 1 ? '' : 's'}?`)) return;
    haptic([12, 20]);
    list.forEach((ex) => {
      const log = state.logs.find((l) => l.d === dt && l.ex === ex);
      if (log) log.sets.forEach((s) => { s.done = false; });
      Object.keys(motion.rowPRBadges).forEach((k) => {
        if (k.startsWith(`${dt}|${ex}|`)) delete motion.rowPRBadges[k];
      });
    });
    toast(`Unchecked ${checked} set${checked === 1 ? '' : 's'}`);
    await save();
    return;
  }
  if (action === 'pick-split') {
    haptic(6);
    ui.splitDay = btn.dataset.sd;
    ui.openEx = null;
    render();
    return;
  }
  if (action === 'toggle-ex') {
    haptic(6);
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
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    let nextLetter = alphabet.find((l) => !used.has(l));
    if (!nextLetter) {
      let n = 1;
      while (used.has(`S${n}`)) n += 1;
      nextLetter = `S${n}`;
    }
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
    const cardEl = btn.closest('.ex-card');
    const doRemove = async () => {
      const log = state.logs.find((l) => l.d === date && l.ex === exName);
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
      haptic([12, 20]);
      toast(`Removed ${exName}`);
      await save();
    };
    collapseAndRemove(cardEl, doRemove);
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
      log.sets = prevLog.sets.map(cloneSetForCopy);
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
      log.sets.push(cloneSetForCopy(s));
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
      set.r = Math.max(0, (parseInt(set.r, 10) || 0) + parseInt(delta, 10));
    } else if (field === 'sec') {
      set.sec = Math.max(5, (Number(set.sec ?? set.r) || 0) + delta);
    }
    ui.activeSetIdx = idx;
    await save();
    return;
  }
  if (action === 'resume-workout') {
    haptic(8);
    switchTab('workout', true);
    return;
  }
  if (action === 'toggle-ex-note') {
    haptic(6);
    ui.openNoteEx = ui.openNoteEx === exName ? null : exName;
    render();
    if (ui.openNoteEx) {
      setTimeout(() => {
        const escSel = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v.replace(/(["\\])/g, '\\$1'));
        document.querySelector(`[data-ex-cue="${escSel(ui.openNoteEx)}"]`)?.focus();
      }, 40);
    }
    return;
  }
  if (action === 'open-swap-ex') {
    recordModalOrigin(btn);
    ui.swapEx = exName;
    ui.swapSearch = '';
    ui.modal = 'swap-ex';
    render();
    return;
  }
  if (action === 'do-swap-ex' || action === 'do-swap-custom') {
    const fromEx = ui.swapEx;
    if (!fromEx) return;
    let toEx = action === 'do-swap-ex' ? exName : ($('#swap-search')?.value || '').trim();
    if (!toEx) return toast('Enter a custom exercise name');
    if (toEx.toLowerCase() === fromEx.toLowerCase()) return toast('Pick a different exercise');

    // If custom one-off exercise doesn't exist in library, add it under same muscle group
    const existingDef = state.ex.find((e) => e.n.toLowerCase() === toEx.toLowerCase());
    if (existingDef) {
      toEx = existingDef.n;
    } else {
      const m = getMuscle(fromEx) || guessMuscle(toEx);
      state.ex.push({ n: toEx, m, kind: DEFAULT_BODYWEIGHT.has(toEx) ? 'bodyweight' : 'weighted', restSec: null });
    }

    const date = ui.activeDate;
    const list = getOrderedWorkoutList(date);
    const pos = list.indexOf(fromEx);

    // Swap strictly for this session date (never mutates state.sp templates)
    state.hiddenEx[date] = state.hiddenEx[date] || [];
    if (!state.hiddenEx[date].includes(fromEx)) state.hiddenEx[date].push(fromEx);
    state.hiddenEx[date] = state.hiddenEx[date].filter((x) => x !== toEx);

    const newOrder = list.filter((x) => x !== toEx);
    if (pos >= 0) newOrder[pos] = toEx;
    else newOrder.push(toEx);
    state.exOrder[date] = newOrder;

    state.swappedEx = state.swappedEx || {};
    state.swappedEx[date] = state.swappedEx[date] || {};
    const origFrom = state.swappedEx[date][fromEx] || fromEx;
    delete state.swappedEx[date][fromEx];
    state.swappedEx[date][toEx] = origFrom;

    if (!ui.extraEx.includes(toEx)) ui.extraEx.push(toEx);
    if (ui.openEx === fromEx) ui.openEx = toEx;
    ui.activeSetIdx = null;
    ui.swapEx = null;
    ui.swapSearch = '';
    haptic([10, 20]);
    toast(`Swapped ${fromEx} → ${toEx} (today only)`);
    closeModalSmooth();
    await DB.set(state);
    scheduleAutoBackup();
    markCloudArchiveDriftForDate(date);
    return;
  }
  if (action === 'toggle-done') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (!log || !log.sets[idx]) return;
    const set = log.sets[idx];
    const rowKey = `${ui.activeDate}|${exName}|${idx}`;
    set.done = !set.done;
    if (set.done) {
      motion.lastCheckedKey = rowKey;
      if (ui.activeDate === today()) {
        ensureSessionStarted(ui.activeDate);
      }
      const prDetail = checkPRDetail(exName, set, log);
      if (prDetail?.isPR) {
        motion.lastPRKey = rowKey;
        motion.rowPRBadges[rowKey] = { label: `NEW PR · ${prDetail.type}`, isBaseline: false };
        haptic([40, 30, 60]);
        triggerPRConfetti(btn);
        toast(prDetail.msg, { isPR: true, duration: 3400 });
      } else if (prDetail?.type === 'Baseline Set') {
        motion.rowPRBadges[rowKey] = { label: 'Baseline Set', isBaseline: true };
        haptic([12, 24]);
      } else {
        delete motion.rowPRBadges[rowKey];
        haptic([12, 24]);
      }
      if (ui.activeDate === today() && detailPrefs.autoRestOnComplete !== false) startRest(getExRest(exName));
    } else {
      delete motion.rowPRBadges[rowKey];
      haptic(6);
    }
    await save();
    return;
  }
  if (action === 'cycle-type') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (!log || !log.sets[idx]) return;
    haptic(6);
    const escSel = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v.replace(/(["\\])/g, '\\$1'));
    motion.squashAction = `[data-action="cycle-type"][data-ex="${escSel(exName)}"][data-idx="${idx}"]`;
    const cur = normalizeSetType(log.sets[idx].type);
    const next = SET_TYPES[(SET_TYPES.indexOf(cur) + 1) % SET_TYPES.length];
    log.sets[idx].type = next;
    const rowKey = `${ui.activeDate}|${exName}|${idx}`;
    if (next === 'warmup' || !log.sets[idx].done) {
      delete motion.rowPRBadges[rowKey];
    } else {
      const prDetail = checkPRDetail(exName, log.sets[idx], log);
      if (prDetail?.isPR) motion.rowPRBadges[rowKey] = { label: `NEW PR · ${prDetail.type}`, isBaseline: false };
      else if (prDetail?.type === 'Baseline Set') motion.rowPRBadges[rowKey] = { label: 'Baseline Set', isBaseline: true };
      else delete motion.rowPRBadges[rowKey];
    }
    await save();
    return;
  }
  if (action === 'cycle-rpe') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (!log || !log.sets[idx]) return;
    haptic(6);
    const escSel = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v.replace(/(["\\])/g, '\\$1'));
    motion.squashAction = `[data-action="cycle-rpe"][data-ex="${escSel(exName)}"][data-idx="${idx}"]`;
    const cur = log.sets[idx].rpe ?? null;
    log.sets[idx].rpe = RPE_STEPS[(RPE_STEPS.indexOf(cur) + 1) % RPE_STEPS.length];
    await save();
    return;
  }
  if (action === 'dup-set') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (!log || !log.sets[idx]) return;
    const clone = cloneSetForCopy(log.sets[idx]);
    log.sets.splice(idx + 1, 0, clone);
    ui.activeSetIdx = idx + 1;
    haptic(10);
    toast('Set duplicated', { duration: 1500 });
    await save();
    return;
  }
  if (action === 'add-drop') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (!log || !log.sets[idx]) return;
    const s = log.sets[idx];
    s.type = 'drop';
    s.drops = Array.isArray(s.drops) ? s.drops : [];
    s.drops.push(getNextDropStage(s));
    if (s.done) {
      const rowKey = `${ui.activeDate}|${exName}|${idx}`;
      const prDetail = checkPRDetail(exName, s, log);
      if (prDetail?.isPR) motion.rowPRBadges[rowKey] = { label: `NEW PR · ${prDetail.type}`, isBaseline: false };
      else if (prDetail?.type === 'Baseline Set') motion.rowPRBadges[rowKey] = { label: 'Baseline Set', isBaseline: true };
      else delete motion.rowPRBadges[rowKey];
    }
    haptic(6);
    await save();
    return;
  }
  if (action === 'del-drop') {
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    const di = Number(btn.dataset.di);
    if (!log || !log.sets[idx] || !Array.isArray(log.sets[idx].drops)) return;
    if (di >= 0 && di < log.sets[idx].drops.length) {
      log.sets[idx].drops.splice(di, 1);
      if (!log.sets[idx].drops.length) delete log.sets[idx].drops;
      const rowKey = `${ui.activeDate}|${exName}|${idx}`;
      if (log.sets[idx].done) {
        const prDetail = checkPRDetail(exName, log.sets[idx], log);
        if (prDetail?.isPR) motion.rowPRBadges[rowKey] = { label: `NEW PR · ${prDetail.type}`, isBaseline: false };
        else if (prDetail?.type === 'Baseline Set') motion.rowPRBadges[rowKey] = { label: 'Baseline Set', isBaseline: true };
        else delete motion.rowPRBadges[rowKey];
      }
      haptic(6);
      await save();
    }
    return;
  }
  if (action === 'del-set') {
    const date = ui.activeDate;
    const rowEl = btn.closest('.swipe-row');
    const initLog = state.logs.find((l) => l.d === date && l.ex === exName);
    const targetRef = initLog?.sets?.[idx];
    if (!targetRef) return;
    const doDel = async () => {
      const log = state.logs.find((l) => l.d === date && l.ex === exName);
      if (!log) return;
      const curIdx = log.sets.indexOf(targetRef);
      if (curIdx < 0) return;
      const removedSet = { ...targetRef };
      const savedNote = log.note || '';
      log.sets.splice(curIdx, 1);
      if (!log.sets.length && !log.note) state.logs.splice(state.logs.indexOf(log), 1);
      Object.keys(motion.rowPRBadges).forEach((k) => {
        if (k.startsWith(`${date}|${exName}|`)) delete motion.rowPRBadges[k];
      });
      ui.activeSetIdx = null;
      motion.openSwipe = null;
      haptic(10);
      toast('Set deleted', {
        actionLabel: 'Undo',
        duration: 4200,
        onAction: async () => {
          const targetLog = getOrCreateLog(date, exName);
          if (!targetLog.note && savedNote) targetLog.note = savedNote;
          targetLog.sets.splice(Math.min(curIdx, targetLog.sets.length), 0, removedSet);
          await save();
        }
      });
      await save();
    };
    collapseAndRemove(rowEl, doDel);
    return;
  }
  if (action === 'rt-minus') {
    const delta = -15;
    if (timer.paused) {
      timer.remaining = Math.max(0, timer.remaining + delta);
      if (timer.remaining <= 0) {
        finishRestTimer(true);
        return;
      }
    } else {
      timer.endAt += delta * 1000;
      if (timer.endAt <= Date.now()) {
        finishRestTimer(true);
        return;
      }
      tickRestTimer();
      scheduleRestNotification(timer.endAt);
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
      if (!timer.interval) timer.interval = setInterval(() => tickRestTimer(), 500);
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
    const targetDate = btn.dataset.date;
    ui.activeDate = targetDate;
    squadAuth.editingHistoryDate = targetDate;
    squadAuth.editingHistorySnapshot = buildDayLogsFingerprint(targetDate);
    if (state.logs.some((l) => l.d === targetDate && l.sets && l.sets.length)) {
      ui.splitDay = '';
    }
    ui.extraEx = [];
    ui.openEx = null;
    ui.activeSetIdx = null;
    switchTab('workout', true, true);
    return;
  }
  if (action === 'open-ex-picker') {
    recordModalOrigin(btn);
    ui.exPickerSearch = '';
    ui.exPickerMuscle = 'ALL';
    delete motion.glideRects['picker-muscle'];
    delete motion.glideScrolls['picker-muscle'];
    motion.searchOpen['ex-picker'] = false;
    ui.modal = 'ex-picker';
    render();
    return;
  }
  if (action === 'picker-muscle') {
    haptic(6);
    ui.exPickerMuscle = btn.dataset.m;
    const bar = btn.closest('.pill-bar');
    if (bar) {
      bar.querySelectorAll('.pill').forEach((p) => p.classList.toggle('active', p.dataset.m === ui.exPickerMuscle));
    }
    const listBox = $('#ex-picker-list');
    if (listBox) {
      listBox.innerHTML = renderExPickerItems();
      listBox.scrollTop = 0;
      syncGlideIndicators();
    } else {
      render();
    }
    return;
  }
  if (action === 'pick-ex-today') {
    if (!ui.extraEx.includes(exName)) ui.extraEx.push(exName);
    if (state.hiddenEx?.[ui.activeDate]) {
      state.hiddenEx[ui.activeDate] = state.hiddenEx[ui.activeDate].filter((x) => x !== exName);
    }
    ui.openEx = exName;
    ui.activeSetIdx = null;
    haptic(10);
    closeModalSmooth();
    await DB.set(state);
    scheduleAutoBackup();
    markCloudArchiveDriftForDate(ui.activeDate);
    return;
  }
  if (action === 'open-new-ex') {
    recordModalOrigin(btn);
    ui.editExIdx = null;
    ui.modal = 'ex';
    render();
    return;
  }
  if (action === 'edit-ex') {
    recordModalOrigin(btn);
    ui.editExIdx = idx;
    ui.modal = 'ex';
    render();
    return;
  }
  if (action === 'del-ex') {
    const rowEl = btn.closest('.ex-lib-row');
    const targetEx = state.ex[idx];
    if (!targetEx) return;
    collapseAndRemove(rowEl, async () => {
      const curIdx = state.ex.indexOf(targetEx);
      if (curIdx < 0) return;
      const name = targetEx.n;
      state.ex.splice(curIdx, 1);
      state.sp.forEach((sp) => sp.days.forEach((d) => {
        d.e = d.e.filter((x) => x !== name);
      }));
      Object.keys(state.exOrder || {}).forEach((dt) => {
        state.exOrder[dt] = state.exOrder[dt].filter((x) => x !== name);
      });
      Object.keys(state.hiddenEx || {}).forEach((dt) => {
        state.hiddenEx[dt] = state.hiddenEx[dt].filter((x) => x !== name);
      });
      Object.keys(state.supersets || {}).forEach((dt) => {
        if (state.supersets[dt][name] != null) {
          const grp = state.supersets[dt][name];
          delete state.supersets[dt][name];
          const rem = Object.keys(state.supersets[dt]).filter((k) => state.supersets[dt][k] === grp);
          if (rem.length <= 1) rem.forEach((k) => delete state.supersets[dt][k]);
        }
      });
      Object.keys(ui.hiddenChartEx).forEach((k) => {
        if (k.endsWith(`:${name}`)) delete ui.hiddenChartEx[k];
      });
      if (ui.chartTooltip?.ex === name) ui.chartTooltip = null;
      if (state.exNotes?.[name] != null) delete state.exNotes[name];
      ui.extraEx = ui.extraEx.filter((x) => x !== name);
      if (ui.openEx === name) ui.openEx = null;
      if (ui.openNoteEx === name) ui.openNoteEx = null;
      if (ui.historyEx === name) ui.historyEx = null;
      haptic([12, 20]);
      toast(`Deleted ${name}`);
      await save();
      scheduleCloudCatchupSync('del-ex');
    });
    return;
  }
  if (action === 'save-ex') {
    const name = $('#ex-name').value.trim();
    const muscle = normalizeMuscleGroup($('#ex-muscle').value);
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
        Object.keys(ui.hiddenChartEx).forEach((k) => {
          if (k.endsWith(`:${oldName}`)) {
            const grp = k.slice(0, -(oldName.length + 1));
            ui.hiddenChartEx[`${grp}:${name}`] = ui.hiddenChartEx[k];
            delete ui.hiddenChartEx[k];
          }
        });
        if (ui.chartTooltip?.ex === oldName) ui.chartTooltip.ex = name;
        if (state.exNotes?.[oldName] != null) {
          state.exNotes[name] = state.exNotes[oldName];
          delete state.exNotes[oldName];
        }
        ui.extraEx = ui.extraEx.map((x) => (x === oldName ? name : x));
        if (ui.openEx === oldName) ui.openEx = name;
        if (ui.openNoteEx === oldName) ui.openNoteEx = name;
        if (ui.historyEx === oldName) ui.historyEx = name;
      }
    } else {
      if (state.ex.some((x) => x.n.toLowerCase() === name.toLowerCase())) return toast('Exercise already exists');
      state.ex.push({ n: name, m: muscle, kind, restSec });
      if (ui.tab === 'workout' && !ui.extraEx.includes(name)) ui.extraEx.push(name);
    }
    ui.editExIdx = null;
    ui.modal = null;
    await save();
    scheduleCloudCatchupSync('save-ex');
    return;
  }
  if (action === 'new-split') {
    recordModalOrigin(btn);
    ui.editSplitIdx = null;
    ui.splitSearch = '';
    ui.draftSplit = { n: '', days: [{ n: '', e: [] }] };
    ui.modal = 'split';
    render();
    return;
  }
  if (action === 'edit-split') {
    recordModalOrigin(btn);
    ui.editSplitIdx = idx;
    ui.splitSearch = '';
    ui.draftSplit = JSON.parse(JSON.stringify(state.sp[idx]));
    ui.modal = 'split';
    render();
    return;
  }
  if (action === 'del-split') {
    const cardEl = btn.closest('.split-card');
    const targetSplit = state.sp[idx];
    if (!targetSplit) return;
    collapseAndRemove(cardEl, async () => {
      const curIdx = state.sp.indexOf(targetSplit);
      if (curIdx < 0) return;
      state.sp.splice(curIdx, 1);
      if (ui.splitDay) {
        const [si, di] = ui.splitDay.split(':').map(Number);
        if (si === curIdx) ui.splitDay = '';
        else if (si > curIdx) ui.splitDay = `${si - 1}:${di}`;
      }
      haptic([12, 20]);
      toast('Split deleted');
      await save();
      scheduleCloudCatchupSync('del-split');
    });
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
    if (!sp) return;
    if (sp.days.some((d) => !d.n.trim() && d.e.length)) {
      return toast('Give every day with exercises a name');
    }
    const validDays = sp.days.filter((d) => d.n.trim() && d.e.length);
    if (!sp.n.trim() || !validDays.length) return toast('Add a split name and at least one day');
    const clean = { n: sp.n.trim(), days: validDays.map((d) => ({ n: d.n.trim(), e: d.e })) };
    if (ui.editSplitIdx != null) state.sp[ui.editSplitIdx] = clean;
    else state.sp.push(clean);
    if (ui.splitDay) {
      const [si, di] = ui.splitDay.split(':').map(Number);
      if (!state.sp[si] || !state.sp[si].days[di]) ui.splitDay = '';
    }
    ui.editSplitIdx = null;
    ui.draftSplit = null;
    ui.modal = null;
    await save();
    scheduleCloudCatchupSync('save-split');
    return;
  }
  if (action === 'close-modal') {
    closeModalSmooth();
    return;
  }
  if (action === 'open-detail') {
    e.stopPropagation();
    const kind = btn.dataset.detail;
    if (kind === 'streak') openDetailModal({ type: 'streak' });
    else if (kind === 'workouts') openDetailModal({ type: 'workouts', splitFilter: 'ALL', search: '' });
    else if (kind === 'month') openDetailModal({ type: 'month', month: ui.calMonth });
    else if (kind === 'cal-jump') openDetailModal({ type: 'cal-jump', year: Number(ui.calMonth.slice(0, 4)) });
    else if (kind === 'muscle-chart') openDetailModal({ type: 'muscle-chart', group: btn.dataset.group, mode: ui.chartMode, timeframe: 'ALL', hiddenEx: [], tip: null });
    else if (kind === 'muscle-volume') openDetailModal({ type: 'muscle-volume', muscle: btn.dataset.muscle, editingTarget: false });
    else if (kind === 'pr-deep') openDetailModal({ type: 'pr-deep', ex: btn.dataset.ex });
    else if (kind === 'ex-hub') openDetailModal({ type: 'ex-hub', ex: btn.dataset.ex, tab: 'history', showPlates: true });
    else if (kind === 'session') openDetailModal({ type: 'session', date: btn.dataset.date, editingDur: false });
    else if (kind === 'split-blueprint') openDetailModal({ type: 'split-blueprint', sd: btn.dataset.sd });
    else if (kind === 'squad-settings') { squadAuth.settingsError = ''; squadAuth.settingsNotice = ''; squadAuth.confirmLeave = false; squadAuth.profileDraftName = squadAuth.user?.displayName || ''; squadAuth.profileDraftColor = getSquadAvatarColor(); openDetailModal({ type: 'squad-settings' }); }
    else if (kind === 'squad-friend') { openDetailModal({ type: 'squad-friend', uid: btn.dataset.uid }); }
    return;
  }
  if (action === 'summary-edit-dur') {
    ui.editingSummaryDur = !ui.editingSummaryDur;
    render();
    return;
  }
  if (action === 'summary-save-dur') {
    const mins = Math.max(0, Math.min(600, Math.round(Number($('#summary-dur-mins')?.value) || 0)));
    const dt = ui.summaryData?.date;
    if (dt) {
      setSessionDurationExact(dt, mins * 60);
      ui.editingSummaryDur = false;
      toast(`Duration set to ${mins}m`);
      await save();
    }
    return;
  }
  if (action === 'dm-ex-tab') {
    haptic(6);
    if (ui.detail) ui.detail.tab = btn.dataset.tab;
    render();
    return;
  }
  if (action === 'dm-toggle-plates') {
    haptic(6);
    if (ui.detail) ui.detail.showPlates = ui.detail.showPlates === false ? true : false;
    render();
    return;
  }
  if (action === 'dm-jump-prog-chart') {
    const grp = btn.dataset.group;
    const ex = btn.dataset.ex;
    closeModalSmooth();
    ui.progressSub = 'charts';
    switchTab('progress', true, true);
    setTimeout(() => {
      openDetailModal({ type: 'muscle-chart', group: grp, mode: ui.chartMode, timeframe: 'ALL', hiddenEx: [], tip: { ex, date: '' } });
    }, 220);
    return;
  }
  if (action === 'dm-pro-add') {
    haptic(8);
    const g = Math.round(Number(btn.dataset.g) || 0);
    const lbl = ($('#dm-pro-label')?.value || '').trim() || `Quick +${g}g`;
    if (g > 0) {
      const dt = today();
      state.protein = state.protein || { target: 150, logs: {}, presets: [...DEFAULT_PROTEIN_PRESETS] };
      state.protein.logs[dt] = Math.max(0, (state.protein.logs[dt] || 0) + g);
      detailPrefs.proteinEntries = detailPrefs.proteinEntries || {};
      detailPrefs.proteinEntries[dt] = detailPrefs.proteinEntries[dt] || [];
      detailPrefs.proteinEntries[dt].unshift({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), g, label: lbl, ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
      saveDetailPrefs();
      toast(`+${g}g logged`);
      await save();
    }
    return;
  }
  if (action === 'dm-pro-add-custom') {
    const g = Math.round(Number($('#dm-pro-custom')?.value) || 0);
    if (g <= 0) return toast('Enter grams to add');
    const lbl = ($('#dm-pro-label')?.value || '').trim() || `${g}g protein`;
    haptic(8);
    const dt = today();
    state.protein = state.protein || { target: 150, logs: {}, presets: [...DEFAULT_PROTEIN_PRESETS] };
    state.protein.logs[dt] = Math.max(0, (state.protein.logs[dt] || 0) + g);
    detailPrefs.proteinEntries = detailPrefs.proteinEntries || {};
    detailPrefs.proteinEntries[dt] = detailPrefs.proteinEntries[dt] || [];
    detailPrefs.proteinEntries[dt].unshift({ id: String(Date.now()) + Math.random().toString(36).slice(2, 6), g, label: lbl, ts: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
    saveDetailPrefs();
    toast(`+${g}g (${lbl})`);
    await save();
    return;
  }
  if (action === 'dm-pro-del') {
    haptic(8);
    const id = btn.dataset.id;
    const dt = today();
    const list = detailPrefs.proteinEntries?.[dt] || [];
    const idxE = list.findIndex((x) => x.id === id);
    if (idxE >= 0) {
      const removed = list.splice(idxE, 1)[0];
      state.protein = state.protein || { target: 150, logs: {}, presets: [...DEFAULT_PROTEIN_PRESETS] };
      state.protein.logs[dt] = Math.max(0, (state.protein.logs[dt] || 0) - (removed.g || 0));
      if (!state.protein.logs[dt]) delete state.protein.logs[dt];
      saveDetailPrefs();
      toast(`Removed ${removed.g}g`, {
        actionLabel: 'Undo',
        duration: 3500,
        onAction: async () => {
          detailPrefs.proteinEntries[dt].splice(idxE, 0, removed);
          state.protein.logs[dt] = (state.protein.logs[dt] || 0) + (removed.g || 0);
          saveDetailPrefs();
          await save();
        }
      });
      await save();
    }
    return;
  }
  if (action === 'dm-pro-goal') {
    haptic(6);
    const delta = Number(btn.dataset.delta) || 0;
    state.protein = state.protein || { target: 150, logs: {}, presets: [...DEFAULT_PROTEIN_PRESETS] };
    state.protein.target = Math.max(20, Math.min(500, (state.protein.target || 150) + delta));
    await save();
    return;
  }
  if (action === 'dm-toggle-pill-opt') {
    haptic(6);
    const opt = btn.dataset.opt;
    if (opt === 'compactPill' || opt === 'hidePillOnScroll') {
      detailPrefs[opt] = !detailPrefs[opt];
      saveDetailPrefs();
      const fab = document.querySelector('.protein-fab');
      if (fab && opt === 'compactPill') fab.classList.toggle('is-compact', detailPrefs.compactPill);
      if (fab && opt === 'hidePillOnScroll' && !detailPrefs.hidePillOnScroll) fab.classList.remove('is-scroll-hidden');
      render();
    }
    return;
  }
  if (action === 'dm-sess-edit-dur') {
    if (ui.detail) ui.detail.editingDur = !ui.detail.editingDur;
    render();
    return;
  }
  if (action === 'dm-sess-save-dur') {
    const dt = btn.dataset.date;
    const mins = Math.max(0, Math.min(600, Math.round(Number($('#dm-sess-dur-mins')?.value) || 0)));
    setSessionDurationExact(dt, mins * 60);
    if (ui.detail) ui.detail.editingDur = false;
    toast(`Duration updated (${mins}m)`);
    await save();
    return;
  }
  if (action === 'dm-sess-save-note') {
    const dt = btn.dataset.date;
    const val = ($('#dm-sess-note')?.value || '').trim();
    const firstLog = (state.logs || []).find((l) => l.d === dt && l.sets && l.sets.length);
    if (firstLog) {
      firstLog.note = val;
      toast('Session note saved');
      await save();
    }
    return;
  }
  if (action === 'dm-repeat-session') {
    const dt = btn.dataset.date;
    const tod = today();
    const hasTodayActive = Boolean(state.sessions?.[tod]?.activeStart || state.logs.some((l) => l.d === tod && l.sets.length));
    if (hasTodayActive && !confirm('You already have a workout logged/active today. Add these exercises to today?')) return;
    const srcEx = [...new Set(state.logs.filter((l) => l.d === dt && l.sets.length).map((l) => l.ex))];
    ui.activeDate = tod;
    ui.splitDay = '';
    srcEx.forEach((ex) => { if (!ui.extraEx.includes(ex)) ui.extraEx.push(ex); });
    ui.openEx = srcEx[0] || null;
    closeModalSmooth();
    switchTab('workout', true, true);
    toast(`Loaded ${srcEx.length} exercises for today`);
    return;
  }
  if (action === 'dm-delete-session') {
    const dt = btn.dataset.date;
    if (!confirm(`Delete all logged sets on ${dt}?`)) return;
    state.logs = state.logs.filter((l) => l.d !== dt);
    if (state.sessions?.[dt]) delete state.sessions[dt];
    if (state.exOrder?.[dt]) delete state.exOrder[dt];
    closeModalSmooth();
    toast(`Deleted session (${dt})`);
    await save();
    triggerSquadAutoSync('history-delete');
    markCloudArchiveDriftForDate(dt);
    scheduleCloudCatchupSync('history-delete', dt);
    return;
  }
  if (action === 'dm-bp-move') {
    const [si, di] = String(btn.dataset.sd || '').split(':').map(Number);
    const day = state.sp?.[si]?.days?.[di];
    const idx = Number(btn.dataset.idx);
    const tgt = idx + Number(btn.dataset.dir);
    if (day && tgt >= 0 && tgt < day.e.length) {
      const [item] = day.e.splice(idx, 1);
      day.e.splice(tgt, 0, item);
      await save();
    }
    return;
  }
  if (action === 'dm-bp-del') {
    const [si, di] = String(btn.dataset.sd || '').split(':').map(Number);
    const day = state.sp?.[si]?.days?.[di];
    const idx = Number(btn.dataset.idx);
    if (day && day.e[idx] != null) {
      day.e.splice(idx, 1);
      await save();
    }
    return;
  }
  if (action === 'dm-bp-add') {
    const [si, di] = String(btn.dataset.sd || '').split(':').map(Number);
    const day = state.sp?.[si]?.days?.[di];
    const ex = $('#dm-bp-add-select')?.value;
    if (day && ex && !day.e.includes(ex)) {
      day.e.push(ex);
      toast(`Added ${ex}`);
      await save();
    }
    return;
  }
  if (action === 'dm-jump-date') {
    const targetDate = btn.dataset.date;
    ui.selectedHistoryDate = targetDate;
    ui.calMonth = targetDate.slice(0, 7);
    closeModalSmooth();
    if (ui.tab !== 'history') switchTab('history', false);
    return;
  }
  if (action === 'dm-set-goal') {
    haptic(8);
    detailPrefs.weeklyGoal = Math.min(7, Math.max(1, Number(btn.dataset.goal) || 1));
    saveDetailPrefs();
    scheduleCloudCatchupSync('weekly-goal');
    render();
    return;
  }
  if (action === 'dm-workout-split') {
    haptic(6);
    if (ui.detail) ui.detail.splitFilter = btn.dataset.split || 'ALL';
    render();
    return;
  }
  if (action === 'dm-month-shift') {
    haptic(6);
    if (ui.detail) ui.detail.month = shiftMonthStr(ui.detail.month || ui.calMonth, Number(btn.dataset.delta) || 0);
    render();
    return;
  }
  if (action === 'dm-jump-year') {
    haptic(6);
    if (ui.detail) ui.detail.year = (Number(ui.detail.year) || Number(ui.calMonth.slice(0, 4))) + (Number(btn.dataset.delta) || 0);
    render();
    return;
  }
  if (action === 'dm-pick-month') {
    haptic(8);
    ui.calMonth = btn.dataset.ym;
    closeModalSmooth();
    return;
  }
  if (action === 'dm-jump-today') {
    haptic(8);
    const tod = today();
    ui.selectedHistoryDate = tod;
    ui.calMonth = tod.slice(0, 7);
    closeModalSmooth();
    return;
  }
  if (action === 'dm-chart-mode') {
    haptic(6);
    if (ui.detail) {
      ui.detail.mode = btn.dataset.mode;
      ui.detail.tip = null;
    }
    render();
    return;
  }
  if (action === 'dm-chart-tf') {
    haptic(6);
    if (ui.detail) {
      ui.detail.timeframe = btn.dataset.tf;
      ui.detail.tip = null;
    }
    render();
    return;
  }
  if (action === 'dm-chart-toggle-ex') {
    haptic(6);
    if (ui.detail) {
      const ex = btn.dataset.ex;
      const list = new Set(ui.detail.hiddenEx || []);
      if (list.has(ex)) list.delete(ex);
      else list.add(ex);
      ui.detail.hiddenEx = [...list];
      ui.detail.tip = null;
    }
    render();
    return;
  }
  if (action === 'dm-chart-show-all') {
    haptic(6);
    if (ui.detail) {
      ui.detail.hiddenEx = [];
      ui.detail.tip = null;
    }
    render();
    return;
  }
  if (action === 'dm-chart-dot') {
    e.stopPropagation();
    if (ui.detail) ui.detail.tip = { ex: btn.dataset.ex, date: btn.dataset.date };
    render();
    return;
  }
  if (action === 'dm-toggle-edit-target') {
    haptic(6);
    if (ui.detail) ui.detail.editingTarget = !ui.detail.editingTarget;
    render();
    return;
  }
  if (action === 'dm-step-target') {
    haptic(6);
    if (ui.detail && ui.detail.muscle) {
      const m = ui.detail.muscle;
      const cur = getMuscleTarget(m);
      const delta = Number(btn.dataset.delta) || 0;
      if (btn.dataset.bound === 'min') {
        cur.min = Math.max(0, Math.min(cur.max - 1, cur.min + delta));
      } else {
        cur.max = Math.max(cur.min + 1, Math.min(60, cur.max + delta));
      }
      detailPrefs.muscleTargets[m] = cur;
      saveDetailPrefs();
      scheduleCloudCatchupSync('muscle-target');
      render();
    }
    return;
  }
  if (action === 'open-settings-splits') {
    haptic(6);
    ui.settingsSub = 'splits';
    try {
      if (!history.state?.ironlogSettingsSub) {
        history.pushState({ ironlogSettingsSub: 'splits' }, '');
      }
    } catch { /* ignore */ }
    render(true);
    return;
  }
  if (action === 'settings-back') {
    haptic(6);
    if (history.state?.ironlogSettingsSub) {
      try { history.back(); } catch { ui.settingsSub = null; render(true); }
    } else {
      ui.settingsSub = null;
      render(true);
    }
    return;
  }
  if (action === 'prog-sub') {
    haptic(6);
    ui.progressSub = btn.dataset.sub;
    render(true);
    syncSquadListenerLifecycle();
    return;
  }
  if (action === 'squad-auth-mode') {
    if (squadAuth.busy) return;
    haptic(6);
    squadAuth.mode = btn.dataset.mode === 'signup' ? 'signup' : 'signin';
    squadAuth.error = '';
    squadAuth.notice = '';
    refreshSquadPanelOnly();
    return;
  }
  if (action === 'squad-toggle-pw') {
    haptic(4);
    squadAuth.showPassword = !squadAuth.showPassword;
    const inp = $('#squad-password');
    if (inp) {
      inp.type = squadAuth.showPassword ? 'text' : 'password';
      btn.textContent = squadAuth.showPassword ? 'Hide' : 'Show';
      btn.setAttribute('aria-label', squadAuth.showPassword ? 'Hide password' : 'Show password');
    }
    return;
  }
  if (action === 'squad-forgot-pw') {
    haptic(6);
    await handleSquadForgotPassword();
    return;
  }
  if (action === 'squad-sign-out') {
    haptic(10);
    await handleSquadSignOut();
    return;
  }
  if (action === 'squad-pick-color') {
    haptic(6);
    const hex = String(btn.dataset.hex || '').toUpperCase();
    if (/^#[0-9A-F]{6}$/.test(hex)) {
      squadAuth.profileDraftColor = hex;
      if (ui.modal === 'detail' && ui.detail?.type === 'squad-settings') {
        document.querySelectorAll('.detail-modal .squad-swatch').forEach((sw) => {
          const match = sw.dataset.hex === hex;
          sw.classList.toggle('is-selected', match);
          sw.setAttribute('aria-pressed', String(match));
        });
      } else {
        document.querySelectorAll('#squad-root .squad-swatch').forEach((sw) => {
          const match = sw.dataset.hex === hex;
          sw.classList.toggle('is-selected', match);
          sw.setAttribute('aria-pressed', String(match));
        });
        const av = $('#squad-onboard-avatar');
        if (av) {
          av.style.background = hex;
          av.style.color = getContrastColor(hex);
        }
      }
    }
    return;
  }
  if (action === 'squad-rank-metric') {
    haptic(6);
    const next = btn.dataset.metric;
    if (next === 'volume' || next === 'streak' || next === 'prs') {
      squadAuth.rankMetric = next;
      refreshSquadPanelOnly();
    }
    return;
  }
  if (action === 'squad-retry-pointer') {
    haptic(6);
    if (squadAuth.user) await loadSquadPointer(squadAuth.user, true);
    return;
  }
  if (action === 'squad-sync-now') {
    haptic(8);
    await handleSquadSyncNow();
    return;
  }
  if (action === 'squad-leave-prompt') {
    haptic(8);
    squadAuth.confirmLeave = true;
    render();
    return;
  }
  if (action === 'squad-leave-cancel') {
    haptic(6);
    squadAuth.confirmLeave = false;
    render();
    return;
  }
  if (action === 'squad-leave') {
    haptic(10);
    await handleSquadLeave();
    return;
  }
  if (action === 'squad-copy-code') {
    haptic(6);
    const code = squadAuth.group?.code;
    if (code) {
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(code);
          copied = true;
        }
      } catch { /* fallback below */ }
      if (!copied) {
        try {
          const ta = document.createElement('textarea');
          ta.value = code;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          copied = document.execCommand('copy');
          ta.remove();
        } catch { /* ignore */ }
      }
      toast(copied ? 'Copied!' : `Code: ${code}`);
    }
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
  if (action === 'toggle-mg-collapse') {
    e.stopPropagation();
    const grp = btn.dataset.group;
    ui.collapsedGroups[grp] = !ui.collapsedGroups[grp];
    render();
    return;
  }
  if (action === 'select-chart-ex') {
    e.stopPropagation();
    const grp = btn.dataset.group;
    const ex = btn.dataset.ex;
    haptic(6);
    ui.selectedChartEx[grp] = ui.selectedChartEx[grp] === ex ? '' : ex;
    if (ui.chartTooltip?.group === grp && ui.selectedChartEx[grp] && ui.chartTooltip.ex !== ui.selectedChartEx[grp]) {
      ui.chartTooltip = null;
    }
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
    e.stopPropagation();
    const nextTip = { group: btn.dataset.group, ex: btn.dataset.ex, date: btn.dataset.date };
    const same = ui.chartTooltip && ui.chartTooltip.group === nextTip.group && ui.chartTooltip.ex === nextTip.ex && ui.chartTooltip.date === nextTip.date;
    ui.chartTooltip = same ? null : nextTip;
    render();
    return;
  }
  if (action === 'close-chart-tip') {
    e.stopPropagation();
    ui.chartTooltip = null;
    render();
    return;
  }
  if (action === 'save-body-log') {
    const d = $('#bl-date').value || today();
    const wStr = $('#bl-weight').value.trim();
    const waistStr = $('#bl-waist').value.trim();
    const chestStr = $('#bl-chest').value.trim();
    const armsStr = $('#bl-arms').value.trim();
    const wRaw = Number(wStr);
    const waistRaw = Number(waistStr);
    const chestRaw = Number(chestStr);
    const armsRaw = Number(armsStr);
    const note = $('#bl-note').value.trim();
    state.bodyLogs = state.bodyLogs || [];
    const existingIdx = state.bodyLogs.findIndex((b) => b.d === d);
    const prev = existingIdx >= 0 ? state.bodyLogs[existingIdx] : null;
    const weightKg = wStr ? (wRaw > 0 ? fromDisplayWeight(wRaw) : null) : (prev?.weightKg ?? null);
    const waistCm = waistStr ? (waistRaw > 0 ? waistRaw : null) : (prev?.waistCm ?? null);
    const chestCm = chestStr ? (chestRaw > 0 ? chestRaw : null) : (prev?.chestCm ?? null);
    const armsCm = armsStr ? (armsRaw > 0 ? armsRaw : null) : (prev?.armsCm ?? null);
    const finalNote = note || prev?.note || '';
    if (!weightKg && !waistCm && !chestCm && !armsCm) return toast('Enter a positive weight or measurement');
    const entry = { d, weightKg, waistCm, chestCm, armsCm, note: finalNote };
    if (existingIdx >= 0) state.bodyLogs[existingIdx] = entry;
    else state.bodyLogs.push(entry);
    toast(prev ? 'Body log updated' : 'Body log saved');
    await save();
    markCloudArchiveDriftForDate(d);
    return;
  }
  if (action === 'del-body-log') {
    const targetDate = btn.dataset.date;
    const rowEl = btn.closest('.swipe-row');
    collapseAndRemove(rowEl, async () => {
      state.bodyLogs = (state.bodyLogs || []).filter((b) => b.d !== targetDate);
      motion.openSwipe = null;
      haptic(10);
      await save();
      markCloudArchiveDriftForDate(targetDate);
    });
    return;
  }
  if (action === 'set-unit') {
    haptic(8);
    motion.squashAction = `[data-action="set-unit"][data-unit="${btn.dataset.unit}"]`;
    state.unit = btn.dataset.unit;
    await save();
    scheduleCloudCatchupSync('unit');
    return;
  }
  if (action === 'toggle-autobackup') {
    haptic(8);
    motion.squashAction = '[data-action="toggle-autobackup"]';
    state.autoBackup = !state.autoBackup;
    await save();
    return;
  }
  if (action === 'run-autobackup') {
    await runWithBtnProgress(btn, async () => {
      const ok = await runAutoBackupNow(false);
      if (!ok) toast('Could not write auto-backup');
      else render();
      return ok;
    }, 'Saved');
    return;
  }
  if (action === 'restore-autobackup') {
    await runWithBtnProgress(btn, async () => restoreFromAutoBackup(), 'Restored');
    return;
  }
  if (action === 'export-json') {
    await runWithBtnProgress(btn, async () => {
      const ok = await exportFile(JSON.stringify(state), `ironlog-backup-${today()}.json`, 'application/json');
      if (ok) {
        state.lastBackup = Date.now();
        await DB.set(state);
        scheduleAutoBackup();
        const lbEl = btn.closest('.card')?.querySelector('.muted');
        if (lbEl) lbEl.textContent = `Last backup: ${new Date(state.lastBackup).toDateString()}`;
        toast('Backup exported');
      }
      return ok;
    }, 'Exported');
    return;
  }
  if (action === 'export-csv') {
    await runWithBtnProgress(btn, async () => {
      const ok = await exportCSV();
      return ok !== false;
    }, 'Exported');
    return;
  }
  if (action === 'open-ex-history') {
    recordModalOrigin(btn);
    ui.historyEx = exName;
    ui.modal = 'ex-history';
    render();
    return;
  }
  if (action === 'toggle-day-tag') {
    haptic(8);
    const d = btn.dataset.date;
    const tag = btn.dataset.tag;
    motion.squashAction = `[data-action="toggle-day-tag"][data-tag="${tag}"]`;
    state.dayTags = state.dayTags || {};
    state.dayTags[d] = state.dayTags[d] === tag ? '' : tag;
    if (!state.dayTags[d]) delete state.dayTags[d];
    await save();
    return;
  }
  if (action === 'open-protein') {
    e.stopPropagation();
    openDetailModal({ type: 'protein-detail' });
    return;
  }
  if (action === 'toggle-protein-manage') {
    ui.proteinManage = !ui.proteinManage;
    render();
    return;
  }
  if (action === 'add-protein-preset') {
    const name = ($('#preset-name')?.value || '').trim();
    const g = Math.round(Number($('#preset-g')?.value) || 0);
    if (!name || g <= 0) return toast('Enter food name and grams');
    state.protein = state.protein || { target: 150, logs: {}, presets: [...DEFAULT_PROTEIN_PRESETS] };
    state.protein.presets = Array.isArray(state.protein.presets) ? state.protein.presets : [...DEFAULT_PROTEIN_PRESETS];
    state.protein.presets.push({ name, g });
    toast(`Added ${name} (+${g}g)`);
    await save();
    return;
  }
  if (action === 'del-protein-preset') {
    state.protein.presets = Array.isArray(state.protein?.presets) ? state.protein.presets : [...DEFAULT_PROTEIN_PRESETS];
    if (state.protein.presets[idx]) {
      state.protein.presets.splice(idx, 1);
      await save();
    }
    return;
  }
  if (action === 'step-protein-custom') {
    const inp = $('#protein-custom');
    if (inp) {
      const delta = Number(btn.dataset.delta) || 0;
      inp.value = String(Math.max(1, (Number(inp.value) || 0) + delta));
    }
    return;
  }
  if (action === 'add-protein') {
    haptic(8);
    const g = Math.round(Number(btn.dataset.g) || 0);
    const label = btn.dataset.label || `${g}g`;
    const date = today();
    state.protein = state.protein || { target: 150, logs: {}, presets: [...DEFAULT_PROTEIN_PRESETS] };
    state.protein.logs[date] = Math.max(0, (state.protein.logs[date] || 0) + g);
    toast(`+${g}g (${label})`, {
      actionLabel: 'Undo',
      duration: 3800,
      onAction: async () => {
        state.protein.logs[date] = Math.max(0, (state.protein.logs[date] || 0) - g);
        if (!state.protein.logs[date]) delete state.protein.logs[date];
        await save();
      }
    });
    await save();
    return;
  }
  if (action === 'add-protein-custom') {
    const inp = $('#protein-custom');
    const g = Math.round(Number(inp?.value) || 0);
    if (g <= 0) return toast('Enter grams to add');
    haptic(8);
    const date = today();
    state.protein = state.protein || { target: 150, logs: {}, presets: [...DEFAULT_PROTEIN_PRESETS] };
    state.protein.logs[date] = Math.max(0, (state.protein.logs[date] || 0) + g);
    toast(`+${g}g protein logged`, {
      actionLabel: 'Undo',
      duration: 3800,
      onAction: async () => {
        state.protein.logs[date] = Math.max(0, (state.protein.logs[date] || 0) - g);
        if (!state.protein.logs[date]) delete state.protein.logs[date];
        await save();
      }
    });
    await save();
    return;
  }
  if (action === 'reset-protein') {
    haptic([12, 20]);
    const date = today();
    const prevVal = state.protein?.logs?.[date] || 0;
    if (state.protein?.logs) delete state.protein.logs[date];
    toast('Protein reset to 0g', {
      actionLabel: prevVal > 0 ? 'Undo' : undefined,
      duration: 3800,
      onAction: prevVal > 0 ? async () => {
        state.protein.logs[date] = prevVal;
        await save();
      } : undefined
    });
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
  if (action === 'cb-backup-now') {
    haptic(8);
    await runManualCloudBackup();
    return;
  }
  if (action === 'cb-toggle-theme') {
    haptic(6);
    cloudBackupPrefs.includeTheme = !cloudBackupPrefs.includeTheme;
    saveCloudBackupPrefs();
    render();
    return;
  }
  if (action === 'cb-rewrite-archive') {
    haptic(8);
    await rewriteCloudArchive(btn.dataset.period);
    return;
  }
  if (action === 'cb-trigger-mode') {
    haptic(6);
    const nextMode = btn.dataset.mode;
    if (VALID_TRIGGER_MODES.has(nextMode)) {
      cloudBackupPrefs.triggerMode = nextMode;
      saveCloudBackupPrefs();
      render();
    }
    return;
  }
  if (action === 'cb-check-cloud') {
    haptic(8);
    if (squadAuth.user?.uid) {
      await runEmptyDataWipeGuardCheck(squadAuth.user.uid, true);
    }
    return;
  }
  if (action === 'cb-wipe-restore') {
    haptic(10);
    await restoreFullHistoryFromCloud(false);
    return;
  }
  if (action === 'cb-restore-full') {
    haptic(10);
    await restoreFullHistoryFromCloud(true);
    return;
  }
  if (action === 'cb-toggle-auto') {
    haptic(6);
    cloudBackupPrefs.autoEnabled = !cloudBackupPrefs.autoEnabled;
    saveCloudBackupPrefs();
    render();
    return;
  }
  if (action === 'cb-open-snapshot') {
    haptic(6);
    const kind = btn.dataset.kind === 'archive' ? 'archive' : 'slot';
    const id = btn.dataset.id;
    if (!id) return;
    recordModalOrigin(btn);
    openDetailModal({ type: 'cloud-snapshot', kind, id, restoreConfig: kind === 'slot', confirmMode: null, busy: false, error: '' });
    return;
  }
  if (action === 'cb-snap-toggle-cfg') {
    haptic(6);
    if (ui.detail?.type === 'cloud-snapshot') {
      ui.detail.restoreConfig = !ui.detail.restoreConfig;
      render();
    }
    return;
  }
  if (action === 'cb-snap-download') {
    haptic(8);
    if (ui.detail?.type === 'cloud-snapshot') {
      await downloadCloudSnapshotJson(ui.detail.kind, ui.detail.id);
    }
    return;
  }
  if (action === 'cb-snap-restore-ask') {
    haptic(6);
    if (ui.detail?.type === 'cloud-snapshot') {
      ui.detail.confirmMode = 'restore';
      ui.detail.error = '';
      render();
    }
    return;
  }
  if (action === 'cb-snap-delete-ask') {
    haptic(6);
    if (ui.detail?.type === 'cloud-snapshot') {
      ui.detail.confirmMode = 'delete';
      ui.detail.error = '';
      render();
    }
    return;
  }
  if (action === 'cb-snap-cancel') {
    haptic(6);
    if (ui.detail?.type === 'cloud-snapshot') {
      ui.detail.confirmMode = null;
      ui.detail.error = '';
      render();
    }
    return;
  }
  if (action === 'cb-snap-restore-confirm') {
    haptic(10);
    if (ui.detail?.type === 'cloud-snapshot') {
      await restoreCloudSnapshot(ui.detail.kind, ui.detail.id, Boolean(ui.detail.restoreConfig));
    }
    return;
  }
  if (action === 'cb-snap-delete-confirm') {
    haptic(10);
    if (ui.detail?.type === 'cloud-snapshot') {
      await deleteCloudSnapshot(ui.detail.kind, ui.detail.id);
    }
    return;
  }
  if (action === 'cb-wipe-start-fresh') {
    haptic(6);
    if (ui.detail?.type === 'cloud-wipe-guard') {
      ui.detail.confirmFresh = true;
      render();
    }
    return;
  }
  if (action === 'cb-wipe-cancel-fresh') {
    haptic(6);
    if (ui.detail?.type === 'cloud-wipe-guard') {
      ui.detail.confirmFresh = false;
      render();
    }
    return;
  }
  if (action === 'cb-wipe-confirm-fresh') {
    haptic(10);
    confirmStartFreshWithoutRestore();
    return;
  }
  if (action === 'cb-go-squad') {
    haptic(6);
    switchTab('squad', true);
    return;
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

function guessMuscle(exName) {
  const n = String(exName || '').toLowerCase();
  if (/romanian|rdl|leg curl|hamstring|good morning|hip thrust|glute|calf|squat|leg press|leg ext|lunge|quad/.test(n)) return 'Legs';
  if (/crunch|plank|ab |abs|abdominal|oblique|leg raise|sit-up|situp|core/.test(n)) return 'Core';
  if (/curl/.test(n)) return 'Biceps';
  if (/tricep|pushdown|skull|dip/.test(n)) return 'Triceps';
  if (/overhead|ohp|lateral|rear delt|shoulder|face pull|military/.test(n)) return 'Shoulders';
  if (/deadlift|row|pull-up|pullup|pulldown|lat |chin-up|chinup|shrug/.test(n)) return 'Back';
  if (/bench|chest|fly|pec|push-up|pushup/.test(n)) return 'Chest';
  return 'Chest';
}

function importStrongHevyCsv(text) {
  const cleanText = String(text || '').replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return 0;
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idxDate = headers.findIndex((h) => h === 'date' || h === 'start_time');
  const idxEx = headers.findIndex((h) => h === 'exercise name' || h === 'exercise' || h === 'title');
  const idxW = headers.findIndex((h) => h.startsWith('weight'));
  const idxR = headers.findIndex((h) => h === 'reps' || h === 'reps/sec');
  const idxSec = headers.findIndex((h) => h === 'seconds' || h === 'duration_seconds');
  const idxType = headers.findIndex((h) => h === 'type' || h === 'set_type');
  const idxRpe = headers.findIndex((h) => h === 'rpe');
  const idxNote = headers.findIndex((h) => h === 'notes' || h === 'note' || h === 'exercise_notes');
  const idxDrops = headers.findIndex((h) => h === 'drops' || h === 'drop_stages');
  if (idxDate < 0 || idxEx < 0) return -1;

  const isLbs = idxW >= 0 && headers[idxW].includes('lb');
  let addedSets = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const rawDate = (cols[idxDate] || '').slice(0, 10);
    const exName = (cols[idxEx] || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate) || !exName) continue;

    let exDef = state.ex.find((e) => e.n.toLowerCase() === exName.toLowerCase());
    if (!exDef) {
      const inferredKind = idxSec >= 0 && Number(cols[idxSec]) > 0 && !(Number(cols[idxR]) > 0)
        ? 'timed'
        : (DEFAULT_BODYWEIGHT.has(exName) ? 'bodyweight' : 'weighted');
      exDef = { n: exName, m: guessMuscle(exName), kind: inferredKind, restSec: null };
      state.ex.push(exDef);
    }
    const canonicalName = exDef.n;
    const rawW = idxW >= 0 ? Math.max(0, Number(cols[idxW]) || 0) : 0;
    const wKg = isLbs ? Math.round((rawW / KG_TO_LB) * 100) / 100 : rawW;
    const reps = idxR >= 0 ? parseStoredIntReps(cols[idxR]) : 0;
    const sec = idxSec >= 0 ? Math.max(0, Number(cols[idxSec]) || 0) : 0;
    const rawType = idxType >= 0 ? (cols[idxType] || '').toLowerCase() : 'normal';
    const setType = ['normal', 'working', 'warmup', 'drop', 'dropset', 'failure'].includes(rawType)
      ? normalizeSetType(rawType)
      : 'normal';
    const rpeVal = idxRpe >= 0 && cols[idxRpe] !== '' ? Number(cols[idxRpe]) : NaN;
    const rpe = Number.isFinite(rpeVal) && rpeVal >= 1 && rpeVal <= 10 ? rpeVal : null;
    const rawDrops = idxDrops >= 0 ? (cols[idxDrops] || '').trim() : '';
    const parsedDrops = rawDrops
      ? rawDrops.split(/\s*(?:->|→|,)\s*/).map((part) => {
          const m = part.match(/^\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+)\s*$/i);
          if (!m) return null;
          const dw = Number(m[1]);
          const wDropKg = isLbs ? Math.round((dw / KG_TO_LB) * 100) / 100 : dw;
          return { w: Math.max(0, wDropKg), r: parseStoredIntReps(m[2]) };
        }).filter(Boolean)
      : [];
    const log = getOrCreateLog(rawDate, canonicalName);
    if (exDef.kind === 'timed' && idxSec < 0 && reps > 0) {
      log.sets.push({ sec: reps, r: 1, w: wKg, type: setType, rpe, done: true });
    } else if (sec > 0 && reps === 0) {
      log.sets.push({ sec, r: 1, w: wKg, type: setType, rpe, done: true });
    } else {
      const entry = { r: reps, w: wKg, type: setType, rpe, done: true };
      if (parsedDrops.length) {
        entry.type = 'drop';
        entry.drops = parsedDrops;
      }
      log.sets.push(entry);
    }
    if (idxNote >= 0 && cols[idxNote] && !log.note) log.note = cols[idxNote];
    addedSets += 1;
  }
  return addedSets;
}

document.addEventListener('change', async (e) => {
  if (e.target.id === 'squad-pr-ex-select') {
    squadAuth.selectedPREx = e.target.value;
    refreshSquadPanelOnly();
    return;
  }
  if (e.target.dataset?.setField === 'r' || e.target.dataset?.dropField === 'r') {
    const clean = sanitizeRepsInput(e.target.value);
    if (e.target.value !== clean) e.target.value = clean;
  }
  if (e.target.id === 'hero-dup-date' && ui.detail) {
    ui.detail.dupDate = e.target.value;
    return;
  }
  if (e.target.id === 'hero-dur-h' || e.target.id === 'hero-dur-m' || e.target.id === 'hero-dur-s') {
    const dt = ui.detail?.date || ui.activeDate;
    const h = Math.max(0, Math.min(23, Math.round(Number($('#hero-dur-h')?.value) || 0)));
    const m = Math.max(0, Math.min(59, Math.round(Number($('#hero-dur-m')?.value) || 0)));
    const s = Math.max(0, Math.min(59, Math.round(Number($('#hero-dur-s')?.value) || 0)));
    setSessionDurationExact(dt, h * 3600 + m * 60 + s);
    await save();
    return;
  }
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
      if (!isValidBackup(data)) throw new Error('Invalid');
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
    scheduleCloudCatchupSync('rest-seconds');
  } else if (ch === 'ex-lib-muscle') {
    ui.exLibMuscle = e.target.value;
    const box = $('#ex-lib-list');
    if (box) box.innerHTML = renderExLibraryRows();
  }
});

document.addEventListener('submit', async (e) => {
  if (!e.target) return;
  if (e.target.id === 'squad-auth-form') {
    e.preventDefault();
    await handleSquadAuthSubmit();
  } else if (e.target.id === 'squad-create-form') {
    e.preventDefault();
    await handleSquadCreate();
  } else if (e.target.id === 'squad-join-form') {
    e.preventDefault();
    await handleSquadJoin();
  } else if (e.target.id === 'squad-profile-form') {
    e.preventDefault();
    await handleSquadSaveProfile();
  }
});

document.addEventListener('input', async (e) => {
  if (e.target.id === 'squad-email') {
    squadAuth.email = e.target.value;
    clearSquadAuthFeedbackDOM();
    return;
  }
  if (e.target.id === 'squad-password') {
    squadAuth.password = e.target.value;
    clearSquadAuthFeedbackDOM();
    return;
  }
  if (e.target.id === 'squad-display-name') {
    squadAuth.displayName = e.target.value.slice(0, 30);
    if (e.target.value.length > 30) e.target.value = squadAuth.displayName;
    clearSquadAuthFeedbackDOM();
    return;
  }
  if (e.target.id === 'squad-profile-input' || e.target.id === 'squad-settings-name') {
    const clean = e.target.value.slice(0, 30);
    squadAuth.profileDraftName = clean;
    if (e.target.value.length > 30) e.target.value = clean;
    const av = $('#squad-onboard-avatar');
    if (av && e.target.id === 'squad-profile-input') {
      av.textContent = getSquadInitials(clean || squadAuth.user?.displayName, squadAuth.user?.email);
    }
    return;
  }
  if (e.target.id === 'squad-create-name') {
    squadAuth.createName = e.target.value.slice(0, 40);
    if (e.target.value.length > 40) e.target.value = squadAuth.createName;
    if (squadAuth.createError) {
      squadAuth.createError = '';
      const box = $('#squad-create-feedback');
      if (box) box.innerHTML = '';
    }
    return;
  }
  if (e.target.id === 'squad-join-code') {
    const clean = String(e.target.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    squadAuth.joinCode = clean;
    if (e.target.value !== clean) e.target.value = clean;
    if (squadAuth.joinError) {
      squadAuth.joinError = '';
      const box = $('#squad-join-feedback');
      if (box) box.innerHTML = '';
    }
    return;
  }
  if (e.target.id === 'hero-title-input') {
    const dt = ui.detail?.date || ui.activeDate;
    const val = e.target.value;
    state.sessions = state.sessions || {};
    const next = { ...(state.sessions[dt] || {}) };
    if (val.trim()) next.title = val;
    else delete next.title;
    if (hasSessionMeta(next) || next.durationSec || next.activeStart || next.startedAt) state.sessions[dt] = next;
    else delete state.sessions[dt];
    const titleEl = document.querySelector('.hero-split-title');
    if (titleEl) titleEl.textContent = getEffectiveSessionTitle(dt);
    await DB.set(state);
    scheduleAutoBackup();
    markCloudArchiveDriftForDate(dt);
    return;
  }
  if (e.target.id === 'hero-notes-input') {
    const dt = ui.detail?.date || ui.activeDate;
    const val = e.target.value;
    state.sessions = state.sessions || {};
    const next = { ...(state.sessions[dt] || {}) };
    if (val.trim()) next.notes = val;
    else delete next.notes;
    if (hasSessionMeta(next) || next.durationSec || next.activeStart || next.startedAt) state.sessions[dt] = next;
    else delete state.sessions[dt];
    const st = $('#hero-notes-status');
    if (st) st.textContent = 'Saving...';
    await DB.set(state);
    scheduleAutoBackup();
    if (st) st.textContent = 'Saved ✓';
    return;
  }
  if (e.target.id === 'hero-bw-input') {
    const dt = ui.detail?.date || ui.activeDate;
    const rawStr = e.target.value.trim();
    state.bodyLogs = state.bodyLogs || [];
    const idx = state.bodyLogs.findIndex((b) => b.d === dt);
    const prev = idx >= 0 ? state.bodyLogs[idx] : null;
    if (!rawStr) {
      if (prev) {
        if (prev.waistCm || prev.chestCm || prev.armsCm || prev.note) {
          state.bodyLogs[idx] = { ...prev, weightKg: null };
        } else {
          state.bodyLogs.splice(idx, 1);
        }
      }
      const st = $('#hero-bw-status');
      if (st) st.textContent = unitLabel();
      await DB.set(state);
      scheduleAutoBackup();
      markCloudArchiveDriftForDate(dt);
      return;
    }
    const num = Number(rawStr);
    if (!Number.isFinite(num) || num <= 0) return;
    const weightKg = fromDisplayWeight(num);
    const entry = prev
      ? { ...prev, weightKg }
      : { d: dt, weightKg, waistCm: null, chestCm: null, armsCm: null, note: '' };
    if (idx >= 0) state.bodyLogs[idx] = entry;
    else state.bodyLogs.push(entry);
    const st = $('#hero-bw-status');
    if (st) st.textContent = 'Saved ✓';
    await DB.set(state);
    scheduleAutoBackup();
    markCloudArchiveDriftForDate(dt);
    return;
  }
  if (e.target.id === 'hero-new-split-name' && ui.detail) {
    ui.detail.newSplitName = e.target.value;
    return;
  }
  if (e.target.id === 'hero-rest-custom' && ui.detail) {
    ui.detail.customRest = e.target.value;
    return;
  }
  if (e.target.dataset?.exHubNote) {
    const ex = e.target.dataset.exHubNote;
    state.exNotes = state.exNotes || {};
    state.exNotes[ex] = e.target.value;
    const stEl = $('#dm-cue-status');
    if (stEl) stEl.textContent = 'Saving...';
    await DB.set(state);
    scheduleAutoBackup();
    if (stEl) stEl.textContent = 'Saved ✓';
    return;
  }
  if (e.target.id === 'dm-warmup-wt') {
    if (ui.detail && ui.detail.type === 'ex-hub') {
      const val = Number(e.target.value);
      if (Number.isFinite(val) && val >= 0) {
        ui.detail.warmupWt = val;
        const barDisp = state.unit === 'lbs' ? 45 : 20;
        const step = state.unit === 'lbs' ? 5 : 2.5;
        const roundTo = (v) => Math.max(0, Math.round(v / step) * step);
        const u = unitLabel();
        const kind = getExKind(ui.detail.ex);
        const showPlates = ui.detail.showPlates !== false;
        const listEl = $('#dm-warmup-list');
        if (listEl && kind === 'weighted') {
          const ramp = [
            { lbl: 'Warm-up 1 (Bar)', w: Math.min(barDisp, val), r: 10, work: false },
            { lbl: 'Warm-up 2 (50%)', w: roundTo(val * 0.5), r: 8, work: false },
            { lbl: 'Warm-up 3 (70%)', w: roundTo(val * 0.7), r: 5, work: false },
            { lbl: 'Warm-up 4 (85%)', w: roundTo(val * 0.85), r: 2, work: false },
            { lbl: 'Working Set', w: val, r: 'Target', work: true }
          ];
          listEl.innerHTML = `<div class="detail-section-title">Progressive Warm-Up Ramp</div>` + ramp.map((st) => `
            <div class="dm-warmup-step ${st.work ? 'is-work' : ''}">
              <div>
                <div style="font-weight:700;font-size:13px">${st.lbl}</div>
                ${showPlates && st.w > barDisp ? `<div class="muted num" style="font-size:11px">Side: ${calculatePlates(st.w, barDisp, state.unit).perSideList.map((x) => `${x.count}×${x.p}`).join(' + ') || 'Bar'}</div>` : ''}
              </div>
              <b class="num">${st.w} ${u} × ${st.r}</b>
            </div>
          `).join('');
        }
      }
    }
    return;
  }
  if (e.target.id === 'dm-workouts-search') {
    if (ui.detail && ui.detail.type === 'workouts') {
      ui.detail.search = e.target.value;
      const box = $('#dm-workouts-list');
      if (box) box.innerHTML = buildWorkoutsListHtml(getAllSessionsMeta(), ui.detail.splitFilter || 'ALL', ui.detail.search);
    }
    return;
  }
  if (e.target.id === 'accent-color-picker') {
    const mode = ui.accentEditMode || (state.theme === 'light' ? 'light' : 'dark');
    if (setAccentForMode(mode, e.target.value)) {
      syncAccentPickerDOM('color');
      refreshProgressChartsIfMounted();
    }
    return;
  }
  if (e.target.id === 'accent-hex-input') {
    const norm = normalizeHex(e.target.value);
    if (norm) {
      const mode = ui.accentEditMode || (state.theme === 'light' ? 'light' : 'dark');
      setAccentForMode(mode, norm);
      syncAccentPickerDOM('hex');
      refreshProgressChartsIfMounted();
    }
    return;
  }
  if (e.target.id === 'plate-target') {
    ui.plateTargetDisp = Number(e.target.value) || 0;
    const resEl = $('#plate-result');
    if (resEl) resEl.innerHTML = renderPlateResultHtml(ui.plateTargetDisp, ui.plateBarDisp ?? (state.unit === 'lbs' ? 45 : 20));
    return;
  }

  const search = e.target.dataset.search;
  if (search) {
    const wrap = e.target.closest('.search-expand');
    if (wrap) wrap.classList.toggle('has-value', Boolean(e.target.value));
  }
  if (search === 'swap-ex') {
    ui.swapSearch = e.target.value;
    const box = $('#swap-list');
    if (box) box.innerHTML = renderSwapItems();
    return;
  }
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
    if (ui.draftSplit) {
      ui.draftSplit.days.forEach((_, di) => {
        const box = $(`#split-chips-${di}`);
        if (box) box.innerHTML = renderSplitChips(di);
      });
    }
    return;
  }

  const inp = e.target.dataset.input;
  if (inp === 'split-name' && ui.draftSplit) ui.draftSplit.n = e.target.value;
  if (inp === 'day-name' && ui.draftSplit?.days[Number(e.target.dataset.idx)]) {
    ui.draftSplit.days[Number(e.target.dataset.idx)].n = e.target.value;
  }

  const dropField = e.target.dataset.dropField;
  if (dropField) {
    const exName = e.target.dataset.ex;
    const idx = Number(e.target.dataset.idx);
    const di = Number(e.target.dataset.di);
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (log && log.sets[idx] && Array.isArray(log.sets[idx].drops) && log.sets[idx].drops[di]) {
      if (dropField === 'w') log.sets[idx].drops[di].w = Math.max(0, fromDisplayWeight(e.target.value));
      if (dropField === 'r') {
        const clean = sanitizeRepsInput(e.target.value);
        if (e.target.value !== clean) e.target.value = clean;
        log.sets[idx].drops[di].r = Math.max(0, parseInt(clean, 10) || 0);
        syncHighRepWarningDOM(exName, idx, log.sets[idx]);
      }
      const escSel = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v.replace(/(["\\])/g, '\\$1'));
      const volEl = document.querySelector(`[data-drop-vol="${escSel(`${exName}|${idx}`)}"]`);
      if (volEl) volEl.textContent = `Total: ${Math.round(calcSetVolumeDisp(log.sets[idx])).toLocaleString()} ${unitLabel()}`;
      await DB.set(state);
      scheduleAutoBackup();
    }
    return;
  }

  const setField = e.target.dataset.setField;
  if (setField) {
    const exName = e.target.dataset.ex;
    const idx = Number(e.target.dataset.idx);
    const log = state.logs.find((l) => l.d === ui.activeDate && l.ex === exName);
    if (log && log.sets[idx]) {
      if (setField === 'w') log.sets[idx].w = Math.max(0, fromDisplayWeight(e.target.value));
      if (setField === 'r') {
        const clean = sanitizeRepsInput(e.target.value);
        if (e.target.value !== clean) e.target.value = clean;
        log.sets[idx].r = Math.max(0, parseInt(clean, 10) || 0);
        syncHighRepWarningDOM(exName, idx, log.sets[idx]);
      }
      if (setField === 'sec') log.sets[idx].sec = Math.max(0, Number(e.target.value) || 0);
      if (isDropSet(log.sets[idx]) && getSetDrops(log.sets[idx]).length) {
        const escSel = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v.replace(/(["\\])/g, '\\$1'));
        const volEl = document.querySelector(`[data-drop-vol="${escSel(`${exName}|${idx}`)}"]`);
        if (volEl) volEl.textContent = `Total: ${Math.round(calcSetVolumeDisp(log.sets[idx])).toLocaleString()} ${unitLabel()}`;
      }
      await DB.set(state);
      scheduleAutoBackup();
    }
  }

  const cueEx = e.target.dataset.exCue;
  if (cueEx) {
    const val = e.target.value;
    state.exNotes = state.exNotes || {};
    if (val.trim()) state.exNotes[cueEx] = val;
    else delete state.exNotes[cueEx];
    const escSel = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v.replace(/(["\\])/g, '\\$1'));
    const pillBtn = document.querySelector(`[data-action="toggle-ex-note"][data-ex="${escSel(cueEx)}"]`);
    if (pillBtn) pillBtn.classList.toggle('has-note', Boolean(val.trim()));
    await DB.set(state);
    scheduleAutoBackup();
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

function isValidBackup(data) {
  return Boolean(data && typeof data === 'object' && Array.isArray(data.ex) && Array.isArray(data.logs) && Array.isArray(data.sp));
}

function migrateState(s) {
  if (!s.theme) s.theme = 'dark';
  if (!s.unit) s.unit = 'kg';
  if (!s.restSeconds) s.restSeconds = 90;
  if (!s.created) s.created = Date.now();
  if (s.lastBackup == null) s.lastBackup = 0;
  if (s.keepAwake == null) s.keepAwake = false;
  if (s.autoBackup == null) s.autoBackup = true;
  if (!Array.isArray(s.logs)) s.logs = [];
  if (!Array.isArray(s.sp)) s.sp = defaultSplits();
  if (!Array.isArray(s.bodyLogs)) s.bodyLogs = [];
  if (!s.sessions) s.sessions = {};
  if (!s.exOrder) s.exOrder = {};
  if (!s.supersets) s.supersets = {};
  if (!s.hiddenEx) s.hiddenEx = {};
  if (!s.exNotes || typeof s.exNotes !== 'object') s.exNotes = {};
  if (!s.swappedEx || typeof s.swappedEx !== 'object') s.swappedEx = {};
  if (!s.dayTags) s.dayTags = {};
  if (!s.protein || typeof s.protein !== 'object') s.protein = { target: 150, logs: {}, presets: DEFAULT_PROTEIN_PRESETS.map((p) => ({ ...p })) };
  if (!(Number(s.protein.target) > 0)) s.protein.target = 150;
  if (!s.protein.logs || typeof s.protein.logs !== 'object') s.protein.logs = {};
  if (!Array.isArray(s.protein.presets)) s.protein.presets = DEFAULT_PROTEIN_PRESETS.map((p) => ({ ...p }));
  if (!s.cloudSync || typeof s.cloudSync !== 'object') s.cloudSync = { url: '' };
  s.logs = s.logs.filter((l) => l && typeof l.d === 'string' && typeof l.ex === 'string').map((l) => {
    const out = {
      ...l,
      sets: Array.isArray(l.sets) ? l.sets.filter((st) => st && typeof st === 'object').map((st) => {
        const copy = { ...st };
        if (copy.r != null) copy.r = Math.max(0, parseInt(copy.r, 10) || 0);
        if (!Array.isArray(st.drops)) return copy;
        const cleanDrops = st.drops.map(normalizeDropStage).filter(Boolean);
        if (cleanDrops.length) copy.drops = cleanDrops;
        else delete copy.drops;
        return copy;
      }) : [],
      note: typeof l.note === 'string' ? l.note : ''
    };
    if (typeof out.m === 'string' && out.m.trim()) out.m = normalizeMuscleGroup(out.m);
    if (typeof out.muscle === 'string' && out.muscle.trim()) out.muscle = normalizeMuscleGroup(out.muscle);
    return out;
  });
  s.sp = s.sp.filter((sp) => sp && typeof sp.n === 'string').map((sp) => ({
    ...sp,
    days: Array.isArray(sp.days) ? sp.days.filter((d) => d && typeof d.n === 'string').map((d) => ({
      ...d,
      e: Array.isArray(d.e) ? d.e : []
    })) : []
  }));
  s.ex = (Array.isArray(s.ex) ? s.ex : []).filter((e) => e && typeof e.n === 'string' && e.n.trim()).map((e) => {
    const next = {
      ...e,
      m: normalizeMuscleGroup(e.m || guessMuscle(e.n)),
      kind: e.kind || (DEFAULT_BODYWEIGHT.has(e.n) ? 'bodyweight' : 'weighted'),
      restSec: e.restSec ?? null
    };
    if (Array.isArray(e.secondaryMuscles)) {
      next.secondaryMuscles = [...new Set(e.secondaryMuscles.map(normalizeMuscleGroup).filter((m) => m && m !== next.m))];
    }
    return next;
  });
  if (typeof ui !== 'undefined') {
    if (ui.exLibMuscle && ui.exLibMuscle !== 'ALL' && !CANONICAL_MUSCLE_SET.has(ui.exLibMuscle)) ui.exLibMuscle = normalizeMuscleGroup(ui.exLibMuscle);
    if (ui.exPickerMuscle && ui.exPickerMuscle !== 'ALL' && !CANONICAL_MUSCLE_SET.has(ui.exPickerMuscle)) ui.exPickerMuscle = normalizeMuscleGroup(ui.exPickerMuscle);
  }
  migrateMuscleTargets();
  return s;
}

function setupFluidInteractions() {
  // 1. Header translucent blur on active panel scroll + clamp horizontal drift
  document.addEventListener('scroll', (e) => {
    const target = e.target;
    if (target === $('#app')) {
      if (target.scrollLeft !== 0) target.scrollLeft = 0;
      return;
    }
    if (target?.classList?.contains('tab-panel')) {
      if (target.scrollLeft !== 0) target.scrollLeft = 0;
      if (target.dataset.tabPanel === ui.tab) syncHeaderScrollState();
      if (detailPrefs.hidePillOnScroll) {
        const fab = document.querySelector('.protein-fab');
        if (fab) {
          fab.classList.add('is-scroll-hidden');
          clearTimeout(motion.pillScrollTimer);
          motion.pillScrollTimer = setTimeout(() => fab.classList.remove('is-scroll-hidden'), 420);
        }
      }
    } else if (target?.classList?.contains('pill-bar') && target.dataset?.glideId) {
      motion.glideScrolls[target.dataset.glideId] = target.scrollLeft;
    }
  }, { passive: true, capture: true });
  syncHeaderScrollState();

  // Keep glide indicators and tab track snapped on orientation/window resize
  window.addEventListener('resize', () => {
    requestAnimationFrame(() => {
      syncTabTrack(false, 0);
      syncGlideIndicators({ snapOnly: true });
    });
  }, { passive: true });

  // 2. Keyboard QoL: Escape closes modal, Enter submits custom protein, block non-digit keys in rep inputs
  document.addEventListener('keydown', (e) => {
    if (e.target.matches?.('[data-set-field="r"], [data-drop-field="r"]') && ['.', ',', '-', '+', 'e', 'E'].includes(e.key)) {
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape' && ui.modal) {
      closeModalSmooth();
    } else if (e.key === 'Enter' && e.target.id === 'protein-custom') {
      const addBtn = $('[data-action="add-protein-custom"]');
      if (addBtn) addBtn.click();
    }
  });

  // 2a. Strip non-digits when pasting into integer-only rep inputs
  document.addEventListener('paste', (e) => {
    if (!e.target.matches?.('[data-set-field="r"], [data-drop-field="r"]')) return;
    e.preventDefault();
    const raw = (e.clipboardData || window.clipboardData)?.getData('text') || '';
    const digits = sanitizeRepsInput(raw);
    const input = e.target;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.value = sanitizeRepsInput(input.value.slice(0, start) + digits + input.value.slice(end));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  // 2b. Browser popstate closes open DetailModal / Summary sheet or Settings sub-page instead of leaving app
  window.addEventListener('popstate', () => {
    if (ui.modal === 'detail' || ui.modal === 'summary') {
      closeModalSmooth(true);
      return;
    }
    if (ui.tab === 'settings' && ui.settingsSub === 'splits') {
      ui.settingsSub = null;
      render(true);
    }
  });

  // 2c. Keyboard activation (Enter/Space) for clickable bento, volume & hero zone cards
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-action="open-detail"], [role="button"][data-action="open-hero-sheet"]')) {
      e.preventDefault();
      e.target.click();
    }
  });

  // 2d. Swipe-down gesture on DetailModal header to dismiss smoothly
  let dmDrag = null;
  document.addEventListener('pointerdown', (e) => {
    const zone = e.target.closest('[data-detail-drag]');
    if (!zone || e.target.closest('button')) return;
    const sheet = zone.closest('.detail-modal');
    if (!sheet) return;
    dmDrag = { sheet, startY: e.clientY, curY: 0, startTime: Date.now() };
    sheet.style.transition = 'none';
  });
  document.addEventListener('pointermove', (e) => {
    if (!dmDrag) return;
    const dy = Math.max(0, e.clientY - dmDrag.startY);
    dmDrag.curY = dy;
    dmDrag.sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
  });
  const endDmDrag = () => {
    if (!dmDrag) return;
    const { sheet, curY, startTime } = dmDrag;
    dmDrag = null;
    const velocity = curY / Math.max(1, Date.now() - startTime);
    if (curY > 72 || velocity > 0.55) {
      sheet.style.transition = 'transform 0.2s ease, opacity 0.2s ease';
      sheet.style.transform = 'translate3d(0, 100%, 0)';
      sheet.style.opacity = '0';
      setTimeout(() => closeModalSmooth(), 160);
    } else {
      sheet.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)';
      sheet.style.transform = '';
    }
  };
  document.addEventListener('pointerup', endDmDrag);
  document.addEventListener('pointercancel', endDmDrag);

  // 2e. Interactive drag/scrub tooltip on Expanded Muscle Analytics chart
  let chartScrubbing = false;
  const scrubChartAt = (clientX, clientY) => {
    const svg = $('#dm-expanded-svg');
    const pts = window.__dmChartPts;
    if (!svg || !pts || !pts.length || !ui.detail || ui.detail.type !== 'muscle-chart') return;
    const r = svg.getBoundingClientRect();
    if (!r.width) return;
    const vx = ((clientX - r.left) / r.width) * 340;
    const vy = ((clientY - r.top) / r.height) * 220;
    let best = null;
    let bestD = Infinity;
    pts.forEach((p) => {
      const dist = Math.hypot(p.x - vx, (p.y - vy) * 0.45);
      if (dist < bestD) { bestD = dist; best = p; }
    });
    if (best && (!ui.detail.tip || ui.detail.tip.ex !== best.ex || ui.detail.tip.date !== best.date)) {
      ui.detail.tip = { ex: best.ex, date: best.date };
      const tipEl = $('#dm-chart-tip');
      const u = unitLabel();
      const activeMode = ui.detail.mode || ui.chartMode || '1rm';
      const valStr = activeMode === 'pct'
        ? `${best.val > 0 ? '+' : ''}${Math.round(best.val * 10) / 10}%`
        : `${Math.round(best.val * 10) / 10} ${u}`;
      if (tipEl) {
        tipEl.innerHTML = `
          <div class="row" style="margin-bottom:2px">
            <span style="display:flex;align-items:center;gap:6px;min-width:0">
              <span class="legend-dot" style="background:${best.color}"></span>
              <b style="text-transform:capitalize;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(best.ex)}</b>
            </span>
            <span class="num muted fixed" style="font-size:11px">${esc(best.date)}</span>
          </div>
          <div class="num muted" style="font-size:12px">
            <b style="color:var(--text)">${valStr}</b> · Best Set: <b>${best.topWDisp} ${u} × ${best.topReps}</b>
          </div>
        `;
      }
    }
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#dm-chart-scrub')) {
      chartScrubbing = true;
      scrubChartAt(e.clientX, e.clientY);
    }
  });
  document.addEventListener('pointermove', (e) => {
    if (chartScrubbing) scrubChartAt(e.clientX, e.clientY);
  });
  document.addEventListener('pointerup', () => { chartScrubbing = false; });
  document.addEventListener('pointercancel', () => { chartScrubbing = false; });

  // 2f. Long-press on split pill opens Split Blueprint modal
  let splitPressTimer = null;
  document.addEventListener('pointerdown', (e) => {
    const pill = e.target.closest('.pill-bar[data-glide-id="split-day"] .pill[data-sd]');
    if (!pill || !pill.dataset.sd) return;
    clearTimeout(splitPressTimer);
    splitPressTimer = setTimeout(() => {
      motion.skipClickUntil = Date.now() + 350;
      haptic(14);
      openDetailModal({ type: 'split-blueprint', sd: pill.dataset.sd });
    }, 520);
  });
  const cancelSplitPress = () => { clearTimeout(splitPressTimer); splitPressTimer = null; };
  document.addEventListener('pointerup', cancelSplitPress);
  document.addEventListener('pointercancel', cancelSplitPress);
  document.addEventListener('pointermove', cancelSplitPress);

  // 3. Hold-to-confirm on destructive buttons ([data-hold])
  let holdTimer = null;
  let holdTarget = null;
  const HOLD_MS = 620;
  const cancelHold = () => {
    clearTimeout(holdTimer);
    holdTimer = null;
    if (holdTarget) {
      holdTarget.classList.remove('is-holding');
      holdTarget.style.removeProperty('--hold-dur');
      holdTarget = null;
    }
  };
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-hold]');
    if (!btn || btn.disabled) return;
    if (e.button != null && e.button !== 0) return;
    cancelHold();
    holdTarget = btn;
    btn.style.setProperty('--hold-dur', `${HOLD_MS}ms`);
    void btn.offsetWidth;
    btn.classList.add('is-holding');
    haptic(6);
    holdTimer = setTimeout(() => {
      const target = holdTarget;
      cancelHold();
      if (!target || !target.isConnected) return;
      haptic([16, 20]);
      target.dataset.holdConfirmed = '1';
      target.click();
      motion.skipClickUntil = Date.now() + 450;
    }, HOLD_MS);
  });
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('[data-hold]')) e.preventDefault();
  });
  document.addEventListener('pointerup', cancelHold);
  document.addEventListener('pointercancel', cancelHold);
  document.addEventListener('pointerleave', (e) => {
    if (holdTarget && e.target === holdTarget) cancelHold();
  }, true);

  // 4. Drag-Lift reordering for workout exercise cards (.drag-handle)
  let drag = null;
  const cleanupDrag = () => {
    if (!drag) return;
    drag.cards.forEach((c) => {
      c.classList.remove('is-dragging');
      c.style.transform = '';
      c.style.transition = '';
    });
    drag = null;
  };
  document.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('[data-drag-handle]');
    if (!handle) return;
    const container = $('#workout-ex-list');
    const card = handle.closest('.ex-card');
    if (!container || !card) return;
    const cards = [...container.querySelectorAll('.ex-card')];
    if (cards.length < 2) return;
    e.preventDefault();
    const startIdx = cards.indexOf(card);
    if (startIdx < 0) return;
    const rects = cards.map((c) => c.getBoundingClientRect());
    drag = {
      handle,
      card,
      cards,
      rects,
      startIdx,
      curIdx: startIdx,
      startY: e.clientY,
      pointerId: e.pointerId,
      dragH: rects[startIdx].height + 10
    };
    try { handle.setPointerCapture(e.pointerId); } catch {}
    card.classList.add('is-dragging');
    card.style.transform = 'translate3d(0, 0, 0) scale(1.03)';
    haptic(14);
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    e.preventDefault();
    const dy = e.clientY - drag.startY;
    drag.card.style.transform = `translate3d(0, ${dy}px, 0) scale(1.03)`;
    const dragMid = drag.rects[drag.startIdx].top + drag.rects[drag.startIdx].height / 2 + dy;
    let nextIdx = drag.startIdx;
    for (let i = 0; i < drag.rects.length; i++) {
      if (i === drag.startIdx) continue;
      const mid = drag.rects[i].top + drag.rects[i].height / 2;
      if (i < drag.startIdx && dragMid < mid) { nextIdx = Math.min(nextIdx, i); }
      if (i > drag.startIdx && dragMid > mid) { nextIdx = Math.max(nextIdx, i); }
    }
    if (nextIdx !== drag.curIdx) {
      drag.curIdx = nextIdx;
      haptic(6);
    }
    drag.cards.forEach((c, i) => {
      if (i === drag.startIdx) return;
      let shift = 0;
      if (drag.startIdx < drag.curIdx && i > drag.startIdx && i <= drag.curIdx) shift = -drag.dragH;
      else if (drag.startIdx > drag.curIdx && i >= drag.curIdx && i < drag.startIdx) shift = drag.dragH;
      c.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : '';
    });
  }, { passive: false });
  const finishDrag = async (e) => {
    if (!drag || (e && e.pointerId !== drag.pointerId)) return;
    const { startIdx, curIdx, cards } = drag;
    const names = cards.map((c) => c.dataset.exCard);
    motion.skipClickUntil = Date.now() + 180;
    cleanupDrag();
    if (startIdx !== curIdx) {
      const [moved] = names.splice(startIdx, 1);
      names.splice(curIdx, 0, moved);
      state.exOrder[ui.activeDate] = names;
      haptic(10);
      await save();
    }
  };
  document.addEventListener('pointerup', finishDrag);
  document.addEventListener('pointercancel', finishDrag);
  window.addEventListener('blur', cleanupDrag);

  // 5. Swipe Actions (.swipe-row) & 6. Swipe to Change Tabs (#app)
  let swipe = null;
  let tabSwipe = null;

  document.addEventListener('touchstart', (e) => {
    if (drag || e.touches.length !== 1) return;
    const t = e.touches[0];

    // Priority A: Swipe Action Row
    const row = e.target.closest('.swipe-row');
    if (row && !e.target.closest('input, button[data-action="dup-set"], button[data-action="del-set"], button[data-action="del-body-log"]')) {
      const content = row.querySelector('.swipe-content');
      const actions = row.querySelector('.swipe-actions');
      if (content && actions) {
        if (motion.openSwipe && motion.openSwipe !== row) {
          const prevC = motion.openSwipe.querySelector('.swipe-content');
          if (prevC) prevC.style.transform = '';
          motion.openSwipe.classList.remove('is-open');
          motion.openSwipe = null;
        }
        swipe = {
          row,
          content,
          maxReveal: actions.offsetWidth || 104,
          startX: t.clientX,
          startY: t.clientY,
          baseX: row.classList.contains('is-open') ? -(actions.offsetWidth || 104) : 0,
          dx: 0,
          locked: null
        };
        return;
      }
    }

    // Priority B: Swipe to Change Tabs (only inside active .tab-panel)
    if (ui.modal) return;
    const panel = e.target.closest('.tab-panel');
    if (!panel || panel.dataset.tabPanel !== ui.tab) return;
    if (e.target.closest('.pill-bar, .swipe-row, .drag-handle, [data-hold], input, select, textarea, svg, .plate-visual')) return;
    tabSwipe = {
      startX: t.clientX,
      startY: t.clientY,
      startTime: Date.now(),
      dx: 0,
      locked: null
    };
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];

    if (swipe) {
      const dx = t.clientX - swipe.startX;
      const dy = t.clientY - swipe.startY;
      if (!swipe.locked) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        swipe.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (swipe.locked === 'x') swipe.row.classList.add('is-swiping');
      }
      if (swipe.locked !== 'x') return;
      let next = swipe.baseX + dx;
      if (next > 0) next = next * 0.22; // rubber band right
      if (next < -swipe.maxReveal) next = -swipe.maxReveal + (next + swipe.maxReveal) * 0.28; // rubber band left
      swipe.dx = next;
      swipe.content.style.transform = `translate3d(${next}px, 0, 0)`;
      return;
    }

    if (tabSwipe) {
      const dx = t.clientX - tabSwipe.startX;
      const dy = t.clientY - tabSwipe.startY;
      if (!tabSwipe.locked) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        tabSwipe.locked = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'x' : 'y';
      }
      if (tabSwipe.locked !== 'x') return;
      const curIdx = TAB_ORDER.indexOf(ui.tab);
      const atEdge = (curIdx === 0 && dx > 0) || (curIdx === TAB_ORDER.length - 1 && dx < 0);
      const viewportW = $('#app')?.clientWidth || window.innerWidth || 360;
      tabSwipe.dx = atEdge ? dx * 0.22 : Math.max(-viewportW, Math.min(viewportW, dx));
      syncTabTrack(false, tabSwipe.dx);
    }
  }, { passive: true });

  const endTouch = () => {
    if (swipe) {
      const { row, content, maxReveal, dx, locked } = swipe;
      row.classList.remove('is-swiping');
      if (locked === 'x') {
        motion.skipClickUntil = Date.now() + 180;
        if (dx < -maxReveal * 0.42) {
          content.style.transform = `translate3d(${-maxReveal}px, 0, 0)`;
          row.classList.add('is-open');
          motion.openSwipe = row;
          haptic(6);
        } else {
          content.style.transform = '';
          row.classList.remove('is-open');
          if (motion.openSwipe === row) motion.openSwipe = null;
        }
      }
      swipe = null;
    }

    if (tabSwipe) {
      const { dx, locked, startTime } = tabSwipe;
      tabSwipe = null;
      if (locked === 'x') {
        const dt = Math.max(1, Date.now() - startTime);
        const viewportW = $('#app')?.clientWidth || window.innerWidth || 360;
        const fast = Math.abs(dx) > 36 && Math.abs(dx) / dt > 0.35;
        const far = Math.abs(dx) > viewportW * 0.22;
        const curIdx = TAB_ORDER.indexOf(ui.tab);
        if ((far || fast) && dx < 0 && curIdx < TAB_ORDER.length - 1) {
          motion.skipClickUntil = Date.now() + 180;
          switchTab(TAB_ORDER[curIdx + 1], true);
          return;
        }
        if ((far || fast) && dx > 0 && curIdx > 0) {
          motion.skipClickUntil = Date.now() + 180;
          switchTab(TAB_ORDER[curIdx - 1], true);
          return;
        }
      }
      syncTabTrack(true, 0);
    }
  };
  document.addEventListener('touchend', endTouch, { passive: true });
  document.addEventListener('touchcancel', endTouch, { passive: true });
  window.addEventListener('blur', () => {
    if (tabSwipe) {
      tabSwipe = null;
      syncTabTrack(true, 0);
    }
  });
}

(async () => {
  try {
    applyAccentTheme();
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
        exNotes: {},
        swappedEx: {},
        dayTags: {},
        protein: { target: 150, logs: {}, presets: DEFAULT_PROTEIN_PRESETS.map((p) => ({ ...p })) },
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
    setupFluidInteractions();
    initSquadAuth();
    initCloudBackupLifecycle();
    await syncWakeLock();
    render();
  } catch (err) {
    const target = getTabPanel('workout') || $('#app');
    if (target) {
      target.innerHTML = `<div class="card" style="margin-top:24px"><h2 style="margin-top:0">Storage Error</h2><p class="muted">Could not open IronLog database (${esc(err?.message || 'unknown error')}). Please restart the app.</p></div>`;
    }
  }
})();
