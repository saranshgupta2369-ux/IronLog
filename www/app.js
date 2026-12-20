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
  accentEditMode: null // null follows current theme; 'dark' | 'light' when user explicitly picks
};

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

const TAB_ORDER = ['workout', 'history', 'splits', 'progress', 'settings'];
const CHECK_SVG = '<svg class="check-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l4.5 4.5L19 7"/></svg>';
const SEARCH_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>';

const motion = {
  modalOrigin: { x: 50, y: 50 }, // viewport %
  tabDir: null, // 'right' | 'left' | null
  navRect: null,
  glideRects: {},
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

function closeModalSmooth() {
  if (!ui.modal || motion.modalClosing) return;
  const resetTransient = () => {
    ui.modal = null;
    ui.editExIdx = null;
    ui.editSplitIdx = null;
    ui.draftSplit = null;
    ui.swapEx = null;
    ui.swapSearch = '';
    ui.proteinManage = false;
  };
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
  if (!TAB_ORDER.includes(nextTab)) return;
  if (nextTab === ui.tab && !needsRender) {
    syncTabTrack(animate, 0);
    return;
  }
  if (motion.openSwipe) {
    const sc = motion.openSwipe.querySelector('.swipe-content');
    if (sc) sc.style.transform = '';
    motion.openSwipe.classList.remove('is-open');
    motion.openSwipe = null;
  }
  ui.tab = nextTab;
  haptic(8);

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

function syncGlideIndicators() {
  // Floating Dock Active Pill Glide (inside .dock-pill only)
  const dockPill = document.querySelector('#nav .dock-pill');
  if (dockPill) {
    let glide = dockPill.querySelector('.nav-glide');
    if (!glide) {
      glide = document.createElement('div');
      glide.className = 'nav-glide';
      dockPill.prepend(glide);
    }
    const activeBtn = dockPill.querySelector('button.dock-btn.active');
    if (activeBtn) {
      const targetX = activeBtn.offsetLeft;
      const targetW = activeBtn.offsetWidth;
      if (motion.navRect && (motion.navRect.x !== targetX || motion.navRect.w !== targetW)) {
        glide.style.transition = 'none';
        glide.style.transform = `translate3d(${motion.navRect.x}px, 0, 0)`;
        glide.style.width = `${motion.navRect.w}px`;
        void glide.offsetWidth;
        glide.style.transition = '';
      }
      glide.style.opacity = '1';
      glide.style.transform = `translate3d(${targetX}px, 0, 0)`;
      glide.style.width = `${targetW}px`;
      motion.navRect = { x: targetX, w: targetW };
    } else {
      glide.style.opacity = '0';
      motion.navRect = null;
    }
  }

  // Pill Bar Glides
  document.querySelectorAll('.pill-bar[data-glide-id]').forEach((bar) => {
    const gid = bar.dataset.glideId;
    const activePill = bar.querySelector('.pill.active');
    if (!activePill) return;
    bar.classList.add('has-glide');
    let glide = bar.querySelector('.pill-glide');
    if (!glide) {
      glide = document.createElement('div');
      glide.className = 'pill-glide';
      bar.prepend(glide);
    }
    const targetX = activePill.offsetLeft;
    const targetW = activePill.offsetWidth;
    const prev = motion.glideRects[gid];
    if (prev && (prev.x !== targetX || prev.w !== targetW)) {
      glide.style.transition = 'none';
      glide.style.transform = `translate3d(${prev.x}px, 0, 0)`;
      glide.style.width = `${prev.w}px`;
      void glide.offsetWidth;
      glide.style.transition = '';
    } else if (!prev) {
      glide.style.transition = 'none';
    }
    glide.style.transform = `translate3d(${targetX}px, 0, 0)`;
    glide.style.width = `${targetW}px`;
    if (!prev) {
      void glide.offsetWidth;
      glide.style.transition = '';
    }
    motion.glideRects[gid] = { x: targetX, w: targetW };
    // Keep active pill scrolled into view on overflow bars
    if (bar.scrollWidth > bar.clientWidth + 4) {
      const viewLeft = bar.scrollLeft;
      const viewRight = viewLeft + bar.clientWidth;
      if (targetX < viewLeft || targetX + targetW > viewRight) {
        bar.scrollTo({ left: Math.max(0, targetX - bar.clientWidth / 2 + targetW / 2), behavior: 'smooth' });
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
  const pastSets = state.logs
    .filter((l) => l.ex === exName && l !== excludeLog && (!targetDate || l.d <= targetDate))
    .flatMap((l) => l.sets)
    .filter((s) => !isWarmupSet(s));

  if (kind === 'timed') {
    const sec = Number(setObj.sec ?? setObj.r) || 0;
    if (sec <= 0) return null;
    if (!pastSets.length) return { type: 'Baseline Set', isPR: false, msg: 'Baseline Set logged' };
    const maxSec = Math.max(0, ...pastSets.map((s) => Number(s.sec ?? s.r) || 0));
    if (sec > maxSec) return { type: 'Duration PR', isPR: true, msg: `New Duration PR: ${sec}s!` };
    return null;
  }

  const weightKg = Number(setObj.w) || 0;
  const reps = Number(setObj.r) || 0;
  if (reps <= 0 || (kind === 'weighted' && weightKg <= 0)) return null;
  if (!pastSets.length) return { type: 'Baseline Set', isPR: false, msg: 'Baseline Set logged' };

  const eps = 1e-4;
  const maxW = Math.max(0, ...pastSets.map((s) => Number(s.w) || 0));
  const max1RM = Math.max(0, ...pastSets.map((s) => calc1RM(Number(s.w) || 0, Number(s.r) || 0)));
  const maxRepsAtWeight = Math.max(0, ...pastSets.filter((s) => (Number(s.w) || 0) + eps >= weightKg).map((s) => Number(s.r) || 0));
  const est1RM = calc1RM(weightKg, reps);
  const dispW = toDisplayWeight(weightKg);
  const dispMaxW = toDisplayWeight(maxW);
  const disp1RM = toDisplayWeight(est1RM);
  const dispMax1RM = toDisplayWeight(max1RM);

  if (weightKg > maxW + eps && dispW > dispMaxW) {
    return { type: 'Weight PR', isPR: true, msg: `New Weight PR: ${kind === 'bodyweight' ? 'BW+' : ''}${dispW} ${unitLabel()}!` };
  }
  if (reps > maxRepsAtWeight && maxRepsAtWeight > 0) {
    const wLabel = kind === 'bodyweight' && weightKg === 0 ? 'BW' : `${dispW} ${unitLabel()}`;
    return { type: 'Rep PR', isPR: true, msg: `New Rep PR: ${reps} reps @ ${wLabel}!` };
  }
  if (est1RM > max1RM + eps && disp1RM > dispMax1RM && weightKg > 0) {
    return { type: '1RM PR', isPR: true, msg: `New Est. 1RM PR: ${disp1RM} ${unitLabel()}!` };
  }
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
            <span class="muted" style="display:inline-flex;align-items:center;gap:6px">${musclePillHtml(muscle || 'Custom')}${kindTag}</span>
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
          <span class="muted" style="display:inline-flex;align-items:center;gap:6px">${musclePillHtml(muscle || 'Custom')}${kindTag}</span>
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
          return `
            <div class="swipe-row" data-swipe-type="set" data-ex="${esc(exName)}" data-idx="${idx}">
              <div class="swipe-actions">
                <button type="button" class="swipe-act-btn dup" data-action="dup-set" data-ex="${esc(exName)}" data-idx="${idx}">Dup</button>
                <button type="button" class="swipe-act-btn del" data-action="del-set" data-ex="${esc(exName)}" data-idx="${idx}">Del</button>
              </div>
              <div class="swipe-content set-grid set-row ${s.done ? 'done' : ''} ${isTarget ? 'target-row' : ''} ${drawCls ? 'is-just-checked' : ''} ${prCls}" data-select-set="${idx}" data-ex="${esc(exName)}">
                <button class="set-type-btn ${sType}" data-action="cycle-type" data-ex="${esc(exName)}" data-idx="${idx}" title="Tap to cycle set type (1 / W / D / F)">${setBtnText}</button>
                <span class="num muted prev-cell">${prevSet}</span>
                <input type="number" inputmode="decimal" step="0.5" data-set-field="w" data-ex="${esc(exName)}" data-idx="${idx}" value="${toDisplayWeight(s.w)}">
                <input type="number" inputmode="numeric" data-set-field="${kind === 'timed' ? 'sec' : 'r'}" data-ex="${esc(exName)}" data-idx="${idx}" value="${val2}">
                <button class="rpe-btn ${s.rpe >= 9 ? 'high' : ''}" data-action="cycle-rpe" data-ex="${esc(exName)}" data-idx="${idx}" title="Cycle RPE">${rpeLabel}</button>
                <button class="check-btn ${s.done ? 'checked' : ''} ${drawCls}" data-action="toggle-done" data-ex="${esc(exName)}" data-idx="${idx}" aria-label="Complete set">${CHECK_SVG}</button>
                <button class="del-set-btn" data-action="del-set" data-ex="${esc(exName)}" data-idx="${idx}" aria-label="Delete set">×</button>
              </div>
              ${rowPR ? `<div class="set-pr-strip"><span class="pr-row-badge ${rowPR.isBaseline ? 'is-baseline' : ''}">${esc(rowPR.label)}</span></div>` : ''}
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

  const splitTitle = (() => {
    if (ui.splitDay) {
      const [si, di] = ui.splitDay.split(':').map(Number);
      const d = state.sp[si]?.days?.[di];
      if (d?.n) return d.n;
    }
    return list.length ? 'Free Session' : 'Ready to Train';
  })();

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
    <div class="workout-hero">
      <div class="hero-top">
        <div class="hero-title-wrap">
          <div class="hero-kicker">
            ${isRunning ? '<span class="hero-live-dot" aria-hidden="true"></span>' : ''}
            <span>${isToday ? (isRunning ? 'Today · Active Session' : elapsed > 0 ? 'Today · Logged' : 'Today · Split') : 'Editing Past Day'}</span>
          </div>
          <div class="hero-split-title">${esc(splitTitle)}</div>
          <div class="hero-date-row">
            <span class="hero-date-text">${esc(prettyDate)}</span>
            <input class="hero-date-input" type="date" data-change="active-date" value="${date}" max="${today()}" aria-label="Active workout date">
          </div>
        </div>
        <div class="hero-ring-wrap" aria-label="Workout completion ${workoutPct} percent">
          <svg class="hero-ring-svg" viewBox="0 0 66 66">
            <circle class="hero-ring-track" cx="33" cy="33" r="${ringR}"/>
            <circle class="hero-ring-fill" id="hero-ring-fill" cx="33" cy="33" r="${ringR}" stroke-dasharray="${ringCirc.toFixed(2)}" style="stroke-dashoffset:${startOffset.toFixed(2)}px" data-target-offset="${targetOffset.toFixed(2)}"/>
          </svg>
          <div class="hero-ring-center">
            <span class="hero-pct ${heroBumped ? 'is-bumped' : ''}">${workoutPct}%</span>
            <span class="hero-pct-sub">Done</span>
          </div>
        </div>
      </div>

      <div class="hero-controls">
        <div class="hero-timer-block">
          <span id="session-elapsed" class="hero-timer">${formatDur(elapsed)}</span>
          <span class="hero-sets-meta">${doneSets}/${totalSets} sets</span>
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

      <div class="hero-segments" aria-hidden="true">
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
  const activeDates = [...new Set([...uniqueDates, ...Object.keys(dayTags).filter((d) => dayTags[d])])];

  const loggedWeeks = new Set(activeDates.map(weekStart));
  let streak = 0;
  let cursor = weekStart(today());
  if (!loggedWeeks.has(cursor)) {
    cursor = shiftDays(cursor, -7);
  }
  while (loggedWeeks.has(cursor)) {
    streak += 1;
    cursor = shiftDays(cursor, -7);
  }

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
      <div class="bento-card bento-streak">
        <div>
          <div class="bento-label">Week Streak</div>
          <div class="bento-val num">${streak}w</div>
          <div class="bento-sub num">${weekLoggedCount} session${weekLoggedCount === 1 ? '' : 's'} this week</div>
        </div>
        <div class="week-dots" aria-label="Current week activity">${weekDots}</div>
      </div>
      <div class="bento-card bento-compact">
        <div class="bento-label">Workouts</div>
        <div class="bento-val num">${totalWorkouts}</div>
      </div>
      <div class="bento-card bento-compact">
        <div class="bento-label">This Month</div>
        <div class="bento-val num">${monthWorkouts}</div>
      </div>
    </div>

    <div class="card">
      <div class="row" style="margin-bottom:12px">
        <button class="ghost sm fixed" data-action="cal-prev">←</button>
        <div style="text-align:center;font-weight:800;letter-spacing:-0.015em">${monthName}</div>
        <button class="ghost sm fixed" data-action="cal-next">→</button>
      </div>
      <div class="cal-grid cal-weekdays">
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
          return `<div class="history-ex-row"><b class="history-ex-name">${esc(l.ex)}</b><div class="muted num">${l.sets.map((s) => `${formatSetShort(s, kind)}${s.rpe ? ` @${s.rpe}` : ''}`).join(' · ')}</div>${l.note ? `<div class="history-ex-note">${esc(l.note)}</div>` : ''}</div>`;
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
    <div class="row ex-lib-row">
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
    <div class="row" style="margin-top:12px">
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
        ${[...MUSCLES, 'Deadlift'].map((m) => `<option value="${m}" ${ui.exLibMuscle === m ? 'selected' : ''}>${m}</option>`).join('')}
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
  { name: 'Back', muscles: ['Back', 'Deadlift'] },
  { name: 'Shoulders', muscles: ['Shoulders'] },
  { name: 'Legs', muscles: ['Quads', 'Hamstrings', 'Glutes', 'Calves'] },
  { name: 'Biceps', muscles: ['Biceps'] },
  { name: 'Triceps', muscles: ['Triceps'] },
  { name: 'Core', muscles: ['Abs'] }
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
    const working = l.sets.filter((s) => !isWarmupSet(s) && (Number(s.r) || 0) > 0);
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
      let topSet = sets[0];
      let max1RM = 0;
      let maxVol = 0;
      sets.forEach((s) => {
        const wDisp = toDisplayWeight(s.w);
        const r = Number(s.r) || 0;
        const est = calc1RM(wDisp, r);
        const vol = wDisp * r;
        if (est > max1RM) max1RM = est;
        if (vol > maxVol) maxVol = vol;
        if ((Number(s.w) || 0) > (Number(topSet.w) || 0) || ((Number(s.w) || 0) === (Number(topSet.w) || 0) && r > (Number(topSet.r) || 0))) {
          topSet = s;
        }
      });
      return {
        date: d,
        topWDisp: toDisplayWeight(topSet.w),
        topReps: Number(topSet.r) || 0,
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
    <div class="card muscle-chart-card">
      <button type="button" class="mg-head-btn ${isCollapsed ? 'is-collapsed' : ''}" data-action="toggle-mg-collapse" data-group="${esc(groupData.name)}" style="margin-bottom:${isCollapsed ? '0' : '8px'}">
        <span style="display:flex;align-items:center;gap:8px">
          <b style="font-size:15px">${esc(groupData.name)}</b>
          <span class="muted" style="font-size:12px">${groupData.series.length} exercise${groupData.series.length > 1 ? 's' : ''}</span>
        </span>
        <span class="mg-chevron">▾</span>
      </button>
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

function viewProgress() {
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
    [...MUSCLES, 'Deadlift'].forEach((m) => { counts[m] = 0; });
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

function viewSettings() {
  const isNative = Boolean(getCapPlugin('Filesystem'));
  return `
    <div class="settings-view">
      <h2>Settings</h2>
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

      <div class="card">
        <div style="margin-bottom:8px">
          <b>Optional Cloud Sync</b>
          <div class="muted">Sync JSON backup to a Firebase RTDB URL (e.g. <code>https://.../ironlog.json</code>)</div>
        </div>
        <input id="cloud-url" type="url" placeholder="https://your-project.firebaseio.com/ironlog.json" value="${esc(state.cloudSync?.url || '')}" style="margin-bottom:8px">
        <div class="cloud-grid" style="margin-top:0">
          <button class="tonal sm" data-action="cloud-push">Push to Cloud</button>
          <button class="tonal sm" data-action="cloud-pull">Pull from Cloud</button>
        </div>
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
            ${renderSearchExpand('ex-picker', 'Search...', ui.exPickerSearch)}
            <button class="ghost sm fixed" data-action="open-new-ex">+ New</button>
          </div>
          <div class="pill-bar" data-glide-id="picker-muscle" style="margin:4px 0 8px">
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
  return '';
}

const NAV_ITEMS = [
  ['workout', 'Workout', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/></svg>'],
  ['history', 'History', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>'],
  ['splits', 'Splits', '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>'],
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
  document.documentElement.classList.toggle('light', state.theme === 'light');
  applyAccentTheme(state.theme);

  const views = {
    workout: viewWorkout,
    history: viewHistory,
    splits: viewSplits,
    progress: viewProgress,
    settings: viewSettings
  };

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
      <button class="protein-fab ${pDone ? 'done' : ''}" data-action="open-protein" title="Daily Protein Counter" style="--p-pct:${pPctStr};--p-ratio:${pRatio.toFixed(3)}">
        <span class="protein-fab-fill" aria-hidden="true"></span>
        <span class="protein-fab-label"><span class="protein-fab-dot" aria-hidden="true"></span><span class="num protein-fab-text">${pToday}/${pTarget}g</span></span>
      </button>
    `;
    fabEl = bubbleEl.querySelector('.protein-fab');
  } else {
    fabEl.classList.toggle('done', pDone);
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

  const dockItems = NAV_ITEMS.slice(0, 4);
  const [settingsKey, settingsLabel, settingsIcon] = NAV_ITEMS[4];
  $('#nav').innerHTML = `
    <div class="dock-pill">
      <div class="nav-glide"></div>
      ${dockItems.map(([key, label, icon]) =>
        `<button data-action="tab" data-tab="${key}" class="dock-btn ${ui.tab === key ? 'active' : ''}" aria-label="${label}" title="${label}">${icon}${renderNavBadge(key)}</button>`
      ).join('')}
    </div>
    <button data-action="tab" data-tab="${settingsKey}" class="dock-circle-btn ${ui.tab === settingsKey ? 'active' : ''}" aria-label="${settingsLabel}" title="${settingsLabel}">${settingsIcon}${renderNavBadge(settingsKey)}</button>
  `;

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
    ensureSessionStarted(ui.activeDate);
    await save();
    return;
  }
  if (action === 'reset-workout') {
    haptic([15, 25, 15]);
    delete state.sessions[ui.activeDate];
    toast('Workout timer reset');
    await save();
    return;
  }
  if (action === 'finish-workout') {
    haptic([15, 40, 20]);
    recordModalOrigin(btn);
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
    recordModalOrigin(btn);
    ui.summaryData = buildWorkoutSummary(ui.activeDate);
    ui.modal = 'summary';
    render();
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
      if (ui.activeDate === today()) startRest(getExRest(exName));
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
    if (next === 'warmup') delete motion.rowPRBadges[`${ui.activeDate}|${exName}|${idx}`];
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
    const clone = { ...log.sets[idx], done: false };
    log.sets.splice(idx + 1, 0, clone);
    ui.activeSetIdx = idx + 1;
    haptic(10);
    toast('Set duplicated', { duration: 1500 });
    await save();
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
    });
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
    return;
  }
  if (action === 'close-modal') {
    closeModalSmooth();
    return;
  }
  if (action === 'prog-sub') {
    haptic(6);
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
  if (action === 'toggle-mg-collapse') {
    const grp = btn.dataset.group;
    ui.collapsedGroups[grp] = !ui.collapsedGroups[grp];
    render();
    return;
  }
  if (action === 'select-chart-ex') {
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
    });
    return;
  }
  if (action === 'set-unit') {
    haptic(8);
    motion.squashAction = `[data-action="set-unit"][data-unit="${btn.dataset.unit}"]`;
    state.unit = btn.dataset.unit;
    await save();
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
    recordModalOrigin(btn);
    ui.proteinManage = false;
    ui.modal = 'protein';
    render();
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
  if (action === 'cloud-push') {
    const url = ($('#cloud-url')?.value || state.cloudSync?.url || '').trim();
    if (!url) return toast('Enter a Cloud Sync URL first');
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Invalid');
    } catch {
      return toast('Enter a valid http(s) URL');
    }
    state.cloudSync = { url };
    await runWithBtnProgress(btn, async () => {
      try {
        const res = await fetch(url, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(state)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        state.lastBackup = Date.now();
        await DB.set(state);
        const lbEl = document.querySelector('[data-action="export-json"]')?.closest('.card')?.querySelector('.muted');
        if (lbEl) lbEl.textContent = `Last backup: ${new Date(state.lastBackup).toDateString()}`;
        toast('Synced to cloud');
        return true;
      } catch (err) {
        toast(`Cloud push failed: ${err.message}`);
        return false;
      }
    }, 'Synced');
    return;
  }
  if (action === 'cloud-pull') {
    const url = ($('#cloud-url')?.value || state.cloudSync?.url || '').trim();
    if (!url) return toast('Enter a Cloud Sync URL first');
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Invalid');
    } catch {
      return toast('Enter a valid http(s) URL');
    }
    state.cloudSync = { url };
    await runWithBtnProgress(btn, async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!isValidBackup(data)) throw new Error('Invalid backup data');
        if (!confirm('Pulling from cloud will replace your current local data. Continue?')) return false;
        state = migrateState(data);
        state.cloudSync = { url };
        toast('Pulled from cloud');
        await save();
        return true;
      } catch (err) {
        toast(`Cloud pull failed: ${err.message}`);
        return false;
      }
    }, 'Pulled');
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
  const n = exName.toLowerCase();
  if (/romanian|rdl|leg curl|hamstring|good morning/.test(n)) return 'Hamstrings';
  if (/hip thrust|glute/.test(n)) return 'Glutes';
  if (/calf/.test(n)) return 'Calves';
  if (/crunch|plank|ab |abs|leg raise|sit-up|situp/.test(n)) return 'Abs';
  if (/deadlift/.test(n)) return 'Deadlift';
  if (/squat|leg press|leg ext|lunge|quad/.test(n)) return 'Quads';
  if (/curl/.test(n)) return 'Biceps';
  if (/tricep|pushdown|skull|dip/.test(n)) return 'Triceps';
  if (/overhead|ohp|lateral|rear delt|shoulder|face pull|military/.test(n)) return 'Shoulders';
  if (/row|pull-up|pullup|pulldown|lat |chin-up|chinup|shrug/.test(n)) return 'Back';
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
    const reps = idxR >= 0 ? Math.max(0, Number(cols[idxR]) || 0) : 0;
    const sec = idxSec >= 0 ? Math.max(0, Number(cols[idxSec]) || 0) : 0;
    const rawType = idxType >= 0 ? (cols[idxType] || '').toLowerCase() : 'normal';
    const setType = ['normal', 'working', 'warmup', 'drop', 'dropset', 'failure'].includes(rawType)
      ? normalizeSetType(rawType)
      : 'normal';
    const rpeVal = idxRpe >= 0 && cols[idxRpe] !== '' ? Number(cols[idxRpe]) : NaN;
    const rpe = Number.isFinite(rpeVal) && rpeVal >= 1 && rpeVal <= 10 ? rpeVal : null;
    const log = getOrCreateLog(rawDate, canonicalName);
    if (exDef.kind === 'timed' && idxSec < 0 && reps > 0) {
      log.sets.push({ sec: reps, r: 1, w: wKg, type: setType, rpe, done: true });
    } else if (sec > 0 && reps === 0) {
      log.sets.push({ sec, r: 1, w: wKg, type: setType, rpe, done: true });
    } else {
      log.sets.push({ r: reps, w: wKg, type: setType, rpe, done: true });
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
  } else if (ch === 'ex-lib-muscle') {
    ui.exLibMuscle = e.target.value;
    const box = $('#ex-lib-list');
    if (box) box.innerHTML = renderExLibraryRows();
  }
});

document.addEventListener('input', async (e) => {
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
  s.logs = s.logs.filter((l) => l && typeof l.d === 'string' && typeof l.ex === 'string').map((l) => ({
    ...l,
    sets: Array.isArray(l.sets) ? l.sets : [],
    note: typeof l.note === 'string' ? l.note : ''
  }));
  s.sp = s.sp.filter((sp) => sp && typeof sp.n === 'string').map((sp) => ({
    ...sp,
    days: Array.isArray(sp.days) ? sp.days.filter((d) => d && typeof d.n === 'string').map((d) => ({
      ...d,
      e: Array.isArray(d.e) ? d.e : []
    })) : []
  }));
  s.ex = (Array.isArray(s.ex) ? s.ex : []).filter((e) => e && typeof e.n === 'string' && e.n.trim()).map((e) => ({
    ...e,
    m: e.m || guessMuscle(e.n),
    kind: e.kind || (DEFAULT_BODYWEIGHT.has(e.n) ? 'bodyweight' : 'weighted'),
    restSec: e.restSec ?? null
  }));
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
    }
  }, { passive: true, capture: true });
  syncHeaderScrollState();

  // Keep glide indicators and tab track snapped on orientation/window resize
  window.addEventListener('resize', () => {
    requestAnimationFrame(() => {
      syncTabTrack(false, 0);
      syncGlideIndicators();
    });
  }, { passive: true });

  // 2. Keyboard QoL: Escape closes modal, Enter submits custom protein
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ui.modal) {
      closeModalSmooth();
    } else if (e.key === 'Enter' && e.target.id === 'protein-custom') {
      const addBtn = $('[data-action="add-protein-custom"]');
      if (addBtn) addBtn.click();
    }
  });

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
    await syncWakeLock();
    render();
  } catch (err) {
    const target = getTabPanel('workout') || $('#app');
    if (target) {
      target.innerHTML = `<div class="card" style="margin-top:24px"><h2 style="margin-top:0">Storage Error</h2><p class="muted">Could not open IronLog database (${esc(err?.message || 'unknown error')}). Please restart the app.</p></div>`;
    }
  }
})();
