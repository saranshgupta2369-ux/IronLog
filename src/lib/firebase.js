import { initializeApp, getApps } from "firebase/app";
import {
  getAuth,
  browserLocalPersistence,
  setPersistence,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "firebase/auth";
import {
  initializeFirestore,
  getFirestore,
  doc,
  getDoc,
  getDocsFromServer,
  setDoc,
  deleteDoc,
  collection,
  onSnapshot
} from "firebase/firestore";
import {
  CHUNK_MAX_BYTES,
  MAX_CHUNKS,
  BACKUP_SCHEMA_VERSION,
  ANCHOR_MIN_INTERVAL_MS,
  BACKUP_SLOTS,
  getHalfYearPeriod,
  getCurrentHalfYearPeriod,
  isValidPeriodKey,
  canonicalStringify,
  utf8ByteLength,
  computeSha256Hex,
  computeBackupHash,
  encodePayload,
  decodePayload,
  splitIntoUtf8Chunks,
  prepareBackupDoc,
  writeBackupDoc,
  readBackupDoc,
  copyBackupDoc,
  deleteBackupDocWithChunks,
  runSmartSlotBackup,
  syncClosedArchives,
  listCloudBackupMetadata,
  loadFullCloudBackup,
  getBackupSlotRef,
  getArchiveRef
} from "./cloudBackup.js";

const firebaseConfig = {
  apiKey: "AIzaSyDamK1vZvBbtWpRpuHlcTJIajUQqpuwGBY",
  authDomain: "ironlog-83b54.firebaseapp.com",
  projectId: "ironlog-83b54",
  storageBucket: "ironlog-83b54.firebasestorage.app",
  messagingSenderId: "351038845050",
  appId: "1:351038845050:web:07e876a632de6f3dd68bc3",
  measurementId: "G-E6ZYPWB85D"
};

let firebaseApp = null;
let auth = null;
let db = null;
let initError = null;

try {
  firebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(firebaseApp);
  try {
    db = initializeFirestore(firebaseApp, {
      experimentalAutoDetectLongPolling: true
    });
  } catch {
    db = getFirestore(firebaseApp);
  }

  // Ensure session persists across app restarts inside Android WebView / browsers
  setPersistence(auth, browserLocalPersistence).catch(() => {});
} catch (err) {
  initError = err?.message || "Firebase failed to initialize.";
}

const MAX_DISPLAY_NAME_LEN = 30;
const MAX_GROUP_NAME_LEN = 40;
const MAX_TOP_PRS = 50;
const GROUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const GROUP_CODE_LEN = 6;
const GROUP_CODE_REGEX = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const MAX_CODE_RETRIES = 5;

const AVATAR_PALETTE = [
  "#F97316",
  "#3B82F6",
  "#10B981",
  "#8B5CF6",
  "#EF4444",
  "#14B8A6",
  "#EAB308",
  "#EC4899"
];

export function pickAvatarColor(seed) {
  const s = String(seed || "ironlog");
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = ((hash << 5) - hash + s.charCodeAt(i)) | 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

function normalizeAvatarColor(color, seed) {
  const raw = String(color || "").trim();
  if (/^#[0-9a-fA-F]{6}$/.test(raw) || /^#[0-9a-fA-F]{3}$/.test(raw)) {
    return raw.toUpperCase().slice(0, 16);
  }
  return pickAvatarColor(seed);
}

export function normalizeDisplayName(raw, email) {
  const cleaned = String(raw || "").trim().replace(/\s+/g, " ");
  if (cleaned) return cleaned.slice(0, MAX_DISPLAY_NAME_LEN);
  const emailPrefix = String(email || "").split("@")[0].trim();
  return (emailPrefix || "Lifter").slice(0, MAX_DISPLAY_NAME_LEN);
}

export function normalizeGroupName(raw) {
  return String(raw || "").trim().replace(/\s+/g, " ").slice(0, MAX_GROUP_NAME_LEN);
}

export function normalizeGroupCode(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidGroupCode(code) {
  return GROUP_CODE_REGEX.test(normalizeGroupCode(code));
}

export function generateGroupCode() {
  const chars = GROUP_CODE_ALPHABET;
  const bytes = new Uint8Array(GROUP_CODE_LEN);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < GROUP_CODE_LEN; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = "";
  for (let i = 0; i < GROUP_CODE_LEN; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

function makeCodedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

export function mapAuthError(err) {
  const code = err?.code || "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "Incorrect email or password. Please check your details and try again.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/weak-password":
      return "Password is too weak. Use at least 6 characters.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your internet connection and try again.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    case "auth/missing-password":
      return "Please enter your password.";
    case "auth/missing-email":
      return "Please enter your email address.";
    default:
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return "You appear to be offline. Connect to the internet and try again.";
      }
      return "Could not complete request. Please try again.";
  }
}

export function mapFirestoreError(err) {
  const code = err?.code || "";
  switch (code) {
    case "squad/invalid-name":
      return "Please enter a squad name (1–40 characters).";
    case "squad/invalid-code":
      return "Invite code must be 6 characters (A–Z excluding O/I, digits 2–9).";
    case "squad/group-not-found":
      return "No squad found with that invite code. Double-check the 6 characters.";
    case "squad/code-collision":
      return "Could not generate a unique invite code. Please try again.";
    case "permission-denied":
      return "Permission denied by Firestore security rules. Make sure you are signed in and rules are deployed.";
    case "unavailable":
      return "Cloud database is unavailable right now. Check your connection and try again.";
    case "resource-exhausted":
      return "Request quota reached. Please try again later.";
    case "not-found":
      return "Requested squad record was not found.";
    default:
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return "You appear to be offline. Connect to the internet and try again.";
      }
      return err?.message || "Could not sync with Firestore. Please try again.";
  }
}

function assertAuthReady() {
  if (!auth) {
    throw makeCodedError("auth/network-request-failed", initError || "Firebase Auth is unavailable.");
  }
}

function assertDbReady() {
  if (!db) {
    throw makeCodedError("unavailable", initError || "Cloud Firestore is unavailable.");
  }
}

function assertSignedInUid(expectedUid) {
  assertAuthReady();
  const uid = auth.currentUser?.uid || null;
  if (!uid || (expectedUid && uid !== expectedUid)) {
    throw makeCodedError("permission-denied", "Please sign in first.");
  }
  return uid;
}

function serializeUser(user) {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email || "",
    displayName: normalizeDisplayName(user.displayName, user.email)
  };
}

function toFiniteNonNeg(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function sanitizeTopPRs(rawPRs) {
  if (!rawPRs || typeof rawPRs !== "object") return {};
  const entries = [];
  for (const [k, v] of Object.entries(rawPRs)) {
    if (!v || typeof v !== "object") continue;
    const key = String(k || "").trim().replace(/\s+/g, " ").toLowerCase();
    if (!key) continue;
    const e1rm = Math.round(toFiniteNonNeg(v.e1rm) * 10) / 10;
    const weight = Math.round(toFiniteNonNeg(v.weight) * 100) / 100;
    const rawReps = toFiniteNonNeg(v.reps);
    const reps = Math.trunc(rawReps);
    const date = typeof v.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? v.date : "";
    const name = String(v.name || key).trim().slice(0, 80);
    if (e1rm <= 0 || weight <= 0 || reps <= 0 || !date) continue;
    entries.push([key, { name, e1rm, weight, reps, date }]);
  }
  entries.sort((a, b) => {
    if (b[1].e1rm !== a[1].e1rm) return b[1].e1rm - a[1].e1rm;
    if (b[1].date !== a[1].date) return b[1].date.localeCompare(a[1].date);
    return a[0].localeCompare(b[0]);
  });
  const out = {};
  for (const [key, val] of entries.slice(0, MAX_TOP_PRS)) {
    out[key] = val;
  }
  return out;
}

function sanitizeMemberDoc(uid, memberStats, displayName, avatarColor, now) {
  const safeName = normalizeDisplayName(displayName || memberStats?.displayName, auth?.currentUser?.email);
  const safeColor = normalizeAvatarColor(avatarColor || memberStats?.avatarColor, uid);
  const weekKey = String(memberStats?.weekKey || "").trim().slice(0, 12);
  return {
    uid,
    displayName: safeName,
    avatarColor: safeColor,
    weeklyVolume: Math.round(toFiniteNonNeg(memberStats?.weeklyVolume) * 10) / 10,
    weeklySets: Math.round(toFiniteNonNeg(memberStats?.weeklySets)),
    weeklyWorkouts: Math.round(toFiniteNonNeg(memberStats?.weeklyWorkouts)),
    currentStreak: Math.round(toFiniteNonNeg(memberStats?.currentStreak)),
    totalWorkouts: Math.round(toFiniteNonNeg(memberStats?.totalWorkouts)),
    topPRs: sanitizeTopPRs(memberStats?.topPRs),
    weekKey,
    lastWorkoutAt: Math.trunc(toFiniteNonNeg(memberStats?.lastWorkoutAt)),
    updatedAt: Number.isFinite(Number(now)) && Number(now) > 0 ? Math.trunc(Number(now)) : Date.now()
  };
}

export async function signIn(email, password) {
  assertAuthReady();
  const cred = await signInWithEmailAndPassword(auth, String(email || "").trim(), String(password || ""));
  return serializeUser(cred.user);
}

export async function signUp(email, password, displayName, defaultAvatarColor) {
  assertAuthReady();
  const cleanEmail = String(email || "").trim();
  const finalName = normalizeDisplayName(displayName, cleanEmail);
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, String(password || ""));
  try {
    await updateProfile(cred.user, { displayName: finalName });
  } catch {
    // Non-fatal: keep account signed in even if profile update fails transiently
  }
  const initialColor = normalizeAvatarColor(defaultAvatarColor, cred.user.uid);
  if (db) {
    try {
      await setDoc(doc(db, "users", cred.user.uid), {
        groupCode: null,
        displayName: finalName,
        avatarColor: initialColor,
        updatedAt: Date.now()
      });
    } catch {
      // Non-fatal: pointer doc will be created on next squad create/join
    }
  }
  return {
    uid: cred.user.uid,
    email: cred.user.email || cleanEmail,
    displayName: finalName,
    avatarColor: initialColor
  };
}

export async function resetPassword(email) {
  assertAuthReady();
  await sendPasswordResetEmail(auth, String(email || "").trim());
}

export async function logout() {
  assertAuthReady();
  await signOut(auth);
}

export function onAuthChange(callback) {
  if (!auth) {
    try { callback(null); } catch { /* ignore */ }
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    callback(serializeUser(user));
  });
}

export function getCurrentUser() {
  return auth ? serializeUser(auth.currentUser) : null;
}

// --- Firestore Data Model: users/{uid}, groups/{groupCode}, groups/{groupCode}/members/{uid} ---

export async function getUserPointer(uid) {
  assertDbReady();
  const activeUid = assertSignedInUid(uid);
  const snap = await getDoc(doc(db, "users", activeUid));
  if (!snap.exists()) return null;
  const data = snap.data() || {};
  const rawCode = data.groupCode ? normalizeGroupCode(data.groupCode) : null;
  return {
    groupCode: rawCode && isValidGroupCode(rawCode) ? rawCode : null,
    displayName: normalizeDisplayName(data.displayName, auth.currentUser?.email),
    avatarColor: normalizeAvatarColor(data.avatarColor, activeUid),
    updatedAt: Number(data.updatedAt) || 0
  };
}

export async function getGroup(rawCode) {
  assertDbReady();
  assertSignedInUid();
  const code = normalizeGroupCode(rawCode);
  if (!isValidGroupCode(code)) return null;
  const snap = await getDoc(doc(db, "groups", code));
  if (!snap.exists()) return null;
  const data = snap.data() || {};
  return {
    name: normalizeGroupName(data.name || code),
    code,
    createdBy: String(data.createdBy || ""),
    createdAt: Number(data.createdAt) || 0
  };
}

export async function createGroup(rawName, memberStats, profile = {}) {
  assertDbReady();
  const uid = assertSignedInUid();
  const name = normalizeGroupName(rawName);
  if (!name) {
    throw makeCodedError("squad/invalid-name", "Please enter a squad name (1–40 characters).");
  }

  let code = "";
  let groupRef = null;
  for (let attempt = 0; attempt <= MAX_CODE_RETRIES; attempt++) {
    const candidate = generateGroupCode();
    const ref = doc(db, "groups", candidate);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      code = candidate;
      groupRef = ref;
      break;
    }
  }
  if (!code || !groupRef) {
    throw makeCodedError("squad/code-collision", "Could not generate a unique invite code. Please try again.");
  }

  const now = Date.now();
  const displayName = normalizeDisplayName(profile.displayName || auth.currentUser?.displayName, auth.currentUser?.email);
  const avatarColor = normalizeAvatarColor(profile.avatarColor, uid);
  const groupDoc = {
    name,
    code,
    createdBy: uid,
    createdAt: now
  };
  const memberDoc = sanitizeMemberDoc(uid, memberStats, displayName, avatarColor, now);
  const userDoc = {
    groupCode: code,
    displayName,
    avatarColor,
    updatedAt: now
  };

  // Sequential create order required for Firestore security rules exists() check on groups/{code}
  await setDoc(groupRef, groupDoc);
  await setDoc(doc(db, "groups", code, "members", uid), memberDoc);
  await setDoc(doc(db, "users", uid), userDoc);

  return { group: groupDoc, member: memberDoc, userPointer: userDoc };
}

export async function joinGroup(rawCode, memberStats, profile = {}) {
  assertDbReady();
  const uid = assertSignedInUid();
  const code = normalizeGroupCode(rawCode);
  if (!isValidGroupCode(code)) {
    throw makeCodedError("squad/invalid-code", "Invite code must be 6 characters (A–Z excluding O/I, digits 2–9).");
  }

  const groupRef = doc(db, "groups", code);
  const snap = await getDoc(groupRef);
  if (!snap.exists()) {
    throw makeCodedError("squad/group-not-found", `No squad found with code ${code}.`);
  }
  const groupData = snap.data() || {};
  const groupDoc = {
    name: normalizeGroupName(groupData.name || code),
    code,
    createdBy: String(groupData.createdBy || ""),
    createdAt: Number(groupData.createdAt) || 0
  };

  const now = Date.now();
  const displayName = normalizeDisplayName(profile.displayName || auth.currentUser?.displayName, auth.currentUser?.email);
  const avatarColor = normalizeAvatarColor(profile.avatarColor, uid);
  const memberDoc = sanitizeMemberDoc(uid, memberStats, displayName, avatarColor, now);
  const userDoc = {
    groupCode: code,
    displayName,
    avatarColor,
    updatedAt: now
  };

  await setDoc(doc(db, "groups", code, "members", uid), memberDoc);
  await setDoc(doc(db, "users", uid), userDoc);

  return { group: groupDoc, member: memberDoc, userPointer: userDoc };
}

export async function syncMemberStats(rawCode, memberStats, profile = {}) {
  assertDbReady();
  const uid = assertSignedInUid();
  const code = normalizeGroupCode(rawCode);
  if (!isValidGroupCode(code)) {
    throw makeCodedError("squad/invalid-code", "Invalid squad invite code.");
  }
  const now = Date.now();
  const displayName = normalizeDisplayName(profile.displayName || auth.currentUser?.displayName, auth.currentUser?.email);
  const avatarColor = normalizeAvatarColor(profile.avatarColor, uid);
  const memberDoc = sanitizeMemberDoc(uid, memberStats, displayName, avatarColor, now);
  await setDoc(doc(db, "groups", code, "members", uid), memberDoc);
  return memberDoc;
}

export async function leaveGroup(rawCode, profile = {}) {
  assertDbReady();
  const uid = assertSignedInUid();
  const code = normalizeGroupCode(rawCode);
  if (code && isValidGroupCode(code)) {
    await deleteDoc(doc(db, "groups", code, "members", uid));
  }
  const now = Date.now();
  const displayName = normalizeDisplayName(profile.displayName || auth.currentUser?.displayName, auth.currentUser?.email);
  const avatarColor = normalizeAvatarColor(profile.avatarColor, uid);
  const userDoc = {
    groupCode: null,
    displayName,
    avatarColor,
    updatedAt: now
  };
  await setDoc(doc(db, "users", uid), userDoc);
  return userDoc;
}

export async function updateUserSquadProfile(profile = {}, rawGroupCode = null, memberStats = null) {
  assertDbReady();
  const uid = assertSignedInUid();
  const now = Date.now();
  const displayName = normalizeDisplayName(profile.displayName || auth.currentUser?.displayName, auth.currentUser?.email);
  const avatarColor = normalizeAvatarColor(profile.avatarColor, uid);
  const code = rawGroupCode ? normalizeGroupCode(rawGroupCode) : null;
  const safeCode = code && isValidGroupCode(code) ? code : null;

  try {
    if (auth.currentUser) {
      await updateProfile(auth.currentUser, { displayName });
    }
  } catch {
    // Non-fatal: Firestore member/pointer docs remain authoritative for squad UI
  }

  let memberDoc = null;
  if (safeCode && memberStats) {
    memberDoc = sanitizeMemberDoc(uid, memberStats, displayName, avatarColor, now);
    await setDoc(doc(db, "groups", safeCode, "members", uid), memberDoc);
  }
  const userDoc = {
    groupCode: safeCode,
    displayName,
    avatarColor,
    updatedAt: now
  };
  await setDoc(doc(db, "users", uid), userDoc);
  return { userPointer: userDoc, member: memberDoc };
}

function mapMemberDocsFromSnapshot(snap) {
  const members = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() || {};
    const docUid = String(d.uid || docSnap.id || "");
    if (!docUid) return;
    members.push({
      uid: docUid,
      displayName: normalizeDisplayName(d.displayName, docUid),
      avatarColor: normalizeAvatarColor(d.avatarColor, docUid),
      weeklyVolume: Math.round(toFiniteNonNeg(d.weeklyVolume) * 10) / 10,
      weeklySets: Math.round(toFiniteNonNeg(d.weeklySets)),
      weeklyWorkouts: Math.round(toFiniteNonNeg(d.weeklyWorkouts)),
      currentStreak: Math.round(toFiniteNonNeg(d.currentStreak)),
      totalWorkouts: Math.round(toFiniteNonNeg(d.totalWorkouts)),
      topPRs: sanitizeTopPRs(d.topPRs),
      weekKey: String(d.weekKey || "").trim().slice(0, 12),
      lastWorkoutAt: Math.trunc(toFiniteNonNeg(d.lastWorkoutAt)),
      updatedAt: Math.trunc(toFiniteNonNeg(d.updatedAt))
    });
  });
  return members;
}

export async function fetchGroupMembersFromServer(rawCode) {
  assertDbReady();
  assertSignedInUid();
  const code = normalizeGroupCode(rawCode);
  if (!isValidGroupCode(code)) {
    throw makeCodedError("squad/invalid-code", "Invalid squad invite code.");
  }
  const snap = await getDocsFromServer(collection(db, "groups", code, "members"));
  return mapMemberDocsFromSnapshot(snap);
}

export function subscribeGroupMembers(rawCode, onData, onError) {
  assertDbReady();
  assertSignedInUid();
  const code = normalizeGroupCode(rawCode);
  if (!isValidGroupCode(code)) {
    throw makeCodedError("squad/invalid-code", "Invalid squad invite code.");
  }
  const colRef = collection(db, "groups", code, "members");
  return onSnapshot(
    colRef,
    { includeMetadataChanges: true },
    (snap) => {
      const members = mapMemberDocsFromSnapshot(snap);
      if (typeof onData === "function") onData(members, snap.metadata?.fromCache === true);
    },
    (err) => {
      if (typeof onError === "function") onError(err);
    }
  );
}

export async function saveBackupSlot(slot, payloadSpec) {
  assertDbReady();
  const uid = assertSignedInUid();
  const parentRef = getBackupSlotRef(db, uid, slot);
  const prepared = await prepareBackupDoc(payloadSpec);
  return writeBackupDoc(db, parentRef, prepared);
}

export async function loadBackupSlot(slot) {
  assertDbReady();
  const uid = assertSignedInUid();
  return readBackupDoc(getBackupSlotRef(db, uid, slot));
}

export async function getBackupSlotMeta(slot) {
  assertDbReady();
  const uid = assertSignedInUid();
  const snap = await getDoc(getBackupSlotRef(db, uid, slot));
  return snap.exists() ? (snap.data() || null) : null;
}

export async function saveArchivePeriod(periodKey, payloadSpec) {
  assertDbReady();
  const uid = assertSignedInUid();
  const parentRef = getArchiveRef(db, uid, periodKey);
  const prepared = await prepareBackupDoc({ ...payloadSpec, docType: "archive", periodKey });
  return writeBackupDoc(db, parentRef, prepared);
}

export async function loadArchivePeriod(periodKey) {
  assertDbReady();
  const uid = assertSignedInUid();
  return readBackupDoc(getArchiveRef(db, uid, periodKey));
}

export async function getArchivePeriodMeta(periodKey) {
  assertDbReady();
  const uid = assertSignedInUid();
  const snap = await getDoc(getArchiveRef(db, uid, periodKey));
  return snap.exists() ? (snap.data() || null) : null;
}

export async function runSmartBackup(options) {
  assertDbReady();
  const uid = assertSignedInUid();
  return runSmartSlotBackup(db, uid, options);
}

export async function runClosedArchiveSync(options) {
  assertDbReady();
  const uid = assertSignedInUid();
  return syncClosedArchives(db, uid, options);
}

export async function deleteBackupSlot(slot) {
  assertDbReady();
  const uid = assertSignedInUid();
  return deleteBackupDocWithChunks(db, getBackupSlotRef(db, uid, slot));
}

export async function deleteArchivePeriod(periodKey) {
  assertDbReady();
  const uid = assertSignedInUid();
  return deleteBackupDocWithChunks(db, getArchiveRef(db, uid, periodKey));
}

export async function listBackupMetadata() {
  assertDbReady();
  const uid = assertSignedInUid();
  return listCloudBackupMetadata(db, uid);
}

export async function restoreFullCloudBackup(preloadedMeta = null, activeSlot = "latest") {
  assertDbReady();
  const uid = assertSignedInUid();
  return loadFullCloudBackup(db, uid, preloadedMeta, activeSlot);
}

export { firebaseApp, auth, db };

if (typeof window !== "undefined") {
  window.IronLogCloudBackup = {
    CHUNK_MAX_BYTES,
    MAX_CHUNKS,
    BACKUP_SCHEMA_VERSION,
    ANCHOR_MIN_INTERVAL_MS,
    BACKUP_SLOTS,
    getHalfYearPeriod,
    getCurrentHalfYearPeriod,
    isValidPeriodKey,
    canonicalStringify,
    utf8ByteLength,
    computeSha256Hex,
    computeBackupHash,
    encodePayload,
    decodePayload,
    splitIntoUtf8Chunks,
    prepareBackupDoc,
    saveBackupSlot,
    loadBackupSlot,
    getBackupSlotMeta,
    deleteBackupSlot,
    saveArchivePeriod,
    loadArchivePeriod,
    getArchivePeriodMeta,
    deleteArchivePeriod,
    runSmartBackup,
    runClosedArchiveSync,
    listBackupMetadata,
    restoreFullCloudBackup
  };
  window.IronLogFirebase = {
    firebaseApp,
    auth,
    db,
    ready: Boolean(auth && db),
    initError,
    GROUP_CODE_ALPHABET,
    GROUP_CODE_LEN,
    MAX_GROUP_NAME_LEN,
    MAX_TOP_PRS,
    AVATAR_PALETTE,
    pickAvatarColor,
    normalizeDisplayName,
    normalizeGroupName,
    normalizeGroupCode,
    isValidGroupCode,
    generateGroupCode,
    mapAuthError,
    mapFirestoreError,
    signIn,
    signUp,
    resetPassword,
    logout,
    onAuthChange,
    getCurrentUser,
    getUserPointer,
    getGroup,
    createGroup,
    joinGroup,
    syncMemberStats,
    leaveGroup,
    updateUserSquadProfile,
    subscribeGroupMembers,
    fetchGroupMembersFromServer
  };
}
