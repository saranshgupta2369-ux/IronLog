import {
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  collection
} from "firebase/firestore";

export const CHUNK_MAX_BYTES = 650_000;
export const MAX_CHUNKS = 20;
export const BACKUP_SCHEMA_VERSION = 1;
export const ANCHOR_MIN_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
export const BACKUP_SLOTS = ["latest", "previous", "anchor"];
export const VALID_BACKUP_DOC_IDS = new Set(["latest", "previous", "anchor", "config"]);
export const PERIOD_KEY_REGEX = /^[0-9]{4}-H[12]$/;

const textEncoder = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;
const textDecoder = typeof TextDecoder !== "undefined" ? new TextDecoder() : null;

export function utf8ByteLength(str) {
  const s = String(str || "");
  if (textEncoder) return textEncoder.encode(s).length;
  let bytes = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code <= 0x7f) bytes += 1;
    else if (code <= 0x7ff) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

export function utf8Encode(str) {
  if (textEncoder) return textEncoder.encode(String(str || ""));
  const s = String(str || "");
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const next = s.charCodeAt(++i);
      const cp = 0x10000 + (((c & 0x3ff) << 10) | (next & 0x3ff));
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    } else {
      out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
  }
  return new Uint8Array(out);
}

export function utf8Decode(bytes) {
  if (textDecoder) return textDecoder.decode(bytes);
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    const b1 = bytes[i];
    if (b1 < 0x80) out += String.fromCharCode(b1);
    else if (b1 < 0xe0) out += String.fromCharCode(((b1 & 0x1f) << 6) | (bytes[++i] & 0x3f));
    else if (b1 < 0xf0) out += String.fromCharCode(((b1 & 0x0f) << 12) | ((bytes[++i] & 0x3f) << 6) | (bytes[++i] & 0x3f));
    else {
      const cp = ((b1 & 0x07) << 18) | ((bytes[++i] & 0x3f) << 12) | ((bytes[++i] & 0x3f) << 6) | (bytes[++i] & 0x3f);
      const off = cp - 0x10000;
      out += String.fromCharCode(0xd800 + (off >> 10), 0xdc00 + (off & 0x3ff));
    }
  }
  return out;
}

export function getHalfYearPeriod(dateStr) {
  const m = String(dateStr || "").match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return `${m[1]}-${month <= 6 ? "H1" : "H2"}`;
}

export function getCurrentHalfYearPeriod(now = new Date()) {
  const y = now.getFullYear();
  const h = now.getMonth() < 6 ? "H1" : "H2";
  return `${y}-${h}`;
}

export function isValidPeriodKey(key) {
  return PERIOD_KEY_REGEX.test(String(key || ""));
}

// Deterministic canonical JSON: sorted object keys, undefined object props omitted
export function canonicalizeValue(val) {
  if (val === null || typeof val !== "object") return val;
  if (Array.isArray(val)) return val.map(canonicalizeValue);
  const out = {};
  const keys = Object.keys(val).sort();
  for (const k of keys) {
    const v = val[k];
    if (v === undefined) continue;
    out[k] = canonicalizeValue(v);
  }
  return out;
}

export function canonicalStringify(val) {
  return JSON.stringify(canonicalizeValue(val));
}

// Pure-JS SHA-256 fallback (used only if crypto.subtle is unavailable in an older WebView)
function sha256FallbackHex(bytes) {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  const len = bytes.length;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[len] = 0x80;
  const view = new DataView(padded.buffer);
  const bitLen = len * 8;
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let i = 0; i < paddedLen; i += 64) {
    for (let j = 0; j < 16; j++) w[j] = view.getUint32(i + j * 4, false);
    for (let j = 16; j < 64; j++) {
      const s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
      const s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
      w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let j = 0; j < 64; j++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[j] + w[j]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, "0"))
    .join("");
}

export async function computeSha256Hex(utf8Bytes) {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle && typeof crypto.subtle.digest === "function") {
      const digest = await crypto.subtle.digest("SHA-256", utf8Bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // Fall back to pure-JS SHA-256 below
  }
  return sha256FallbackHex(utf8Bytes);
}

function bytesToBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(String(b64 || ""));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function readStreamBytes(stream) {
  const reader = stream.getReader();
  const parts = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    total += value.byteLength;
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    merged.set(p, offset);
    offset += p.byteLength;
  }
  return merged;
}

export async function encodePayload(canonicalJson) {
  const rawBytes = utf8Encode(canonicalJson);
  if (typeof CompressionStream === "function") {
    try {
      const cs = new CompressionStream("gzip");
      const writer = cs.writable.getWriter();
      const writePromise = writer.write(rawBytes).then(() => writer.close());
      const readPromise = readStreamBytes(cs.readable);
      const [, compressed] = await Promise.all([writePromise, readPromise]);
      return {
        encoding: "gzip-base64",
        encoded: bytesToBase64(compressed),
        rawByteSize: rawBytes.length
      };
    } catch {
      // Fall back to plain JSON if CompressionStream fails on this WebView
    }
  }
  return {
    encoding: "json",
    encoded: canonicalJson,
    rawByteSize: rawBytes.length
  };
}

export async function decodePayload(encoded, encoding) {
  if (encoding === "gzip-base64") {
    if (typeof DecompressionStream !== "function") {
      const err = new Error("This device WebView does not support gzip decompression.");
      err.code = "backup/decompression-unsupported";
      throw err;
    }
    const compressed = base64ToBytes(encoded);
    const ds = new DecompressionStream("gzip");
    const writer = ds.writable.getWriter();
    const writePromise = writer.write(compressed).then(() => writer.close());
    const readPromise = readStreamBytes(ds.readable);
    const [, rawBytes] = await Promise.all([writePromise, readPromise]);
    return utf8Decode(rawBytes);
  }
  return String(encoded || "");
}

// Split string strictly by UTF-8 byte budget without ever splitting a UTF-16 surrogate pair
export function splitIntoUtf8Chunks(str, maxBytes = CHUNK_MAX_BYTES) {
  const s = String(str || "");
  const totalBytes = utf8ByteLength(s);
  if (totalBytes <= maxBytes) return { chunked: false, chunks: [], byteSize: totalBytes };

  const chunks = [];
  let start = 0;
  while (start < s.length) {
    let bytes = 0;
    let end = start;
    while (end < s.length) {
      const code = s.charCodeAt(end);
      let charLen = 1;
      let charBytes = 1;
      if (code <= 0x7f) {
        charBytes = 1;
      } else if (code <= 0x7ff) {
        charBytes = 2;
      } else if (code >= 0xd800 && code <= 0xdbff && end + 1 < s.length) {
        charLen = 2;
        charBytes = 4;
      } else {
        charBytes = 3;
      }
      if (bytes + charBytes > maxBytes) break;
      bytes += charBytes;
      end += charLen;
    }
    if (end === start) {
      const err = new Error("Single character exceeds chunk byte limit.");
      err.code = "backup/chunk-error";
      throw err;
    }
    chunks.push(s.slice(start, end));
    start = end;
  }

  if (chunks.length > MAX_CHUNKS) {
    const err = new Error(`Backup exceeds the ${MAX_CHUNKS}-chunk Firestore limit.`);
    err.code = "backup/too-large";
    throw err;
  }
  return { chunked: true, chunks, byteSize: totalBytes };
}

export async function prepareBackupDoc({
  docType,
  periodKey,
  dataObj,
  workoutCount = 0,
  prCount = 0,
  lastWorkoutDate = "",
  createdAt = Date.now(),
  updatedAt = Date.now()
}) {
  const canonicalJson = canonicalStringify(dataObj);
  const rawBytes = utf8Encode(canonicalJson);
  const hash = await computeSha256Hex(rawBytes);
  const { encoding, encoded, rawByteSize } = await encodePayload(canonicalJson);
  const { chunked, chunks, byteSize } = splitIntoUtf8Chunks(encoded, CHUNK_MAX_BYTES);

  return {
    docData: {
      docType,
      periodKey: String(periodKey || ""),
      encoding,
      hash: String(hash).slice(0, 128),
      byteSize: Math.max(0, Math.trunc(byteSize)),
      rawByteSize: Math.max(0, Math.trunc(rawByteSize)),
      chunked,
      chunkCount: chunked ? chunks.length : 0,
      payload: chunked ? "" : encoded,
      workoutCount: Math.max(0, Math.round(Number(workoutCount) || 0)),
      prCount: Math.max(0, Math.round(Number(prCount) || 0)),
      lastWorkoutDate: String(lastWorkoutDate || ""),
      schemaVersion: BACKUP_SCHEMA_VERSION,
      createdAt: Math.trunc(Number(createdAt) || Date.now()),
      updatedAt: Math.trunc(Number(updatedAt) || Date.now())
    },
    chunks
  };
}

// Writes new chunks -> parent doc -> deletes leftover old chunks >= newChunkCount
export async function writeBackupDoc(db, parentRef, prepared, knownOldChunkCount = null) {
  const { docData, chunks } = prepared;
  let oldChunkCount = knownOldChunkCount;
  if (oldChunkCount == null) {
    try {
      const prevSnap = await getDoc(parentRef);
      oldChunkCount = prevSnap.exists() ? (Number(prevSnap.data()?.chunkCount) || 0) : 0;
    } catch {
      oldChunkCount = 0;
    }
  }

  // 1) Write new chunks first so parent doc never points at missing chunks
  if (docData.chunked && chunks.length) {
    for (let i = 0; i < chunks.length; i++) {
      await setDoc(doc(parentRef, "chunks", String(i)), { index: i, data: chunks[i] });
    }
  }

  // 2) Write parent metadata/payload doc
  await setDoc(parentRef, docData);

  // 3) Clean up any obsolete chunks where i >= newChunkCount
  const newCount = docData.chunked ? chunks.length : 0;
  for (let i = newCount; i < oldChunkCount; i++) {
    try {
      await deleteDoc(doc(parentRef, "chunks", String(i)));
    } catch {
      // Non-fatal: leftover chunk is unreferenced by parent doc
    }
  }

  return docData;
}

export async function readBackupDoc(parentRef) {
  const snap = await getDoc(parentRef);
  if (!snap.exists()) return null;
  const meta = snap.data() || {};
  let encoded = "";
  if (meta.chunked) {
    const count = Math.max(0, Math.min(MAX_CHUNKS, Math.round(Number(meta.chunkCount) || 0)));
    const parts = [];
    for (let i = 0; i < count; i++) {
      const cSnap = await getDoc(doc(parentRef, "chunks", String(i)));
      if (!cSnap.exists()) {
        const err = new Error(`Missing backup chunk ${i} of ${count}.`);
        err.code = "backup/missing-chunk";
        throw err;
      }
      parts.push(String(cSnap.data()?.data || ""));
    }
    encoded = parts.join("");
  } else {
    encoded = String(meta.payload || "");
  }

  const json = await decodePayload(encoded, meta.encoding || "json");
  const actualHash = await computeSha256Hex(utf8Encode(json));
  return {
    meta,
    json,
    data: JSON.parse(json),
    hashValid: !meta.hash || actualHash === meta.hash,
    actualHash
  };
}

export function getBackupSlotRef(db, uid, slot) {
  if (!VALID_BACKUP_DOC_IDS.has(slot)) {
    const err = new Error(`Invalid backup doc id: ${slot}`);
    err.code = "backup/invalid-slot";
    throw err;
  }
  return doc(db, "users", uid, "backups", slot);
}

export function getArchiveRef(db, uid, periodKey) {
  if (!isValidPeriodKey(periodKey)) {
    const err = new Error(`Invalid archive period key: ${periodKey}`);
    err.code = "backup/invalid-period";
    throw err;
  }
  return doc(db, "users", uid, "archives", periodKey);
}

export async function computeBackupHash(dataObj) {
  const canonicalJson = canonicalStringify(dataObj);
  return computeSha256Hex(utf8Encode(canonicalJson));
}

// Copies a Firestore backup doc and all its chunks preserving createdAt by default.
export async function copyBackupDoc(db, srcRef, dstRef, srcMeta = null, dstOldChunkCount = null, overrides = {}) {
  let meta = srcMeta;
  if (!meta) {
    const srcSnap = await getDoc(srcRef);
    if (!srcSnap.exists()) {
      const err = new Error("Source backup document does not exist.");
      err.code = "backup/missing-source";
      throw err;
    }
    meta = srcSnap.data() || {};
  }

  const chunks = [];
  if (meta.chunked) {
    const count = Math.max(0, Math.min(MAX_CHUNKS, Math.round(Number(meta.chunkCount) || 0)));
    for (let i = 0; i < count; i++) {
      const cSnap = await getDoc(doc(srcRef, "chunks", String(i)));
      if (!cSnap.exists()) {
        const err = new Error(`Missing source backup chunk ${i} of ${count}.`);
        err.code = "backup/missing-chunk";
        throw err;
      }
      chunks.push(String(cSnap.data()?.data || ""));
    }
  }

  const copiedDocData = {
    ...meta,
    ...overrides,
    chunked: Boolean(meta.chunked),
    chunkCount: meta.chunked ? chunks.length : 0,
    payload: meta.chunked ? "" : String(meta.payload || ""),
    createdAt: Math.trunc(Number(overrides.createdAt ?? meta.createdAt) || Date.now()),
    updatedAt: Math.trunc(Number(overrides.updatedAt ?? meta.updatedAt ?? meta.createdAt) || Date.now())
  };

  return writeBackupDoc(db, dstRef, { docData: copiedDocData, chunks }, dstOldChunkCount);
}

// Deletes all chunk subdocs (if any) and then the parent backup doc.
export async function deleteBackupDocWithChunks(db, parentRef, knownChunkCount = null) {
  let count = knownChunkCount;
  if (count == null) {
    const snap = await getDoc(parentRef);
    if (!snap.exists()) return false;
    const d = snap.data() || {};
    count = d.chunked ? Math.max(0, Math.min(MAX_CHUNKS, Math.round(Number(d.chunkCount) || 0))) : 0;
  }
  for (let i = 0; i < count; i++) {
    try {
      await deleteDoc(doc(parentRef, "chunks", String(i)));
    } catch {
      // Continue deleting remaining chunks and parent
    }
  }
  await deleteDoc(parentRef);
  return true;
}

// Section 2A: Smart Safety 3-Slot Retention (latest -> previous -> anchor) + dedup + rollover safety + config sync
export async function runSmartSlotBackup(db, uid, {
  currentPeriodKey,
  periodSpec,
  configSpec = null,
  now = Date.now(),
  ensureClosedArchive = null
}) {
  if (!isValidPeriodKey(currentPeriodKey)) {
    const err = new Error(`Invalid current period key: ${currentPeriodKey}`);
    err.code = "backup/invalid-period";
    throw err;
  }

  const latestRef = getBackupSlotRef(db, uid, "latest");
  const prevRef = getBackupSlotRef(db, uid, "previous");
  const anchorRef = getBackupSlotRef(db, uid, "anchor");
  const configRef = getBackupSlotRef(db, uid, "config");

  const preparedLatest = await prepareBackupDoc({
    ...periodSpec,
    docType: "slot",
    periodKey: currentPeriodKey,
    createdAt: now,
    updatedAt: now
  });

  const latestSnap = await getDoc(latestRef);
  const existingLatest = latestSnap.exists() ? (latestSnap.data() || null) : null;

  const result = {
    periodKey: currentPeriodKey,
    slotAction: "written",
    promotedPrevious: false,
    promotedAnchor: false,
    archivedRollover: null,
    clearedStaleSlots: [],
    configAction: "skipped",
    latestMeta: existingLatest,
    configMeta: null,
    latestHash: preparedLatest.docData.hash,
    configHash: ""
  };

  // Change-only deduplication for active slot
  if (
    existingLatest &&
    existingLatest.periodKey === currentPeriodKey &&
    existingLatest.hash === preparedLatest.docData.hash
  ) {
    result.slotAction = "skipped-unchanged";
    result.latestMeta = existingLatest;
  } else if (existingLatest && existingLatest.periodKey !== currentPeriodKey) {
    // Rollover: DO NOT promote stale half-year doc into new cycle's previous/anchor!
    const oldPeriodKey = String(existingLatest.periodKey || "");
    let archiveConfirmed = false;
    if (isValidPeriodKey(oldPeriodKey)) {
      const oldArchRef = getArchiveRef(db, uid, oldPeriodKey);
      const oldArchSnap = await getDoc(oldArchRef);
      if (oldArchSnap.exists()) {
        archiveConfirmed = true;
      } else {
        let customHandled = false;
        if (typeof ensureClosedArchive === "function") {
          customHandled = Boolean(await ensureClosedArchive(oldPeriodKey, existingLatest));
        }
        if (!customHandled) {
          // Safety fallback: copy stale latest slot directly into closed archive doc
          await copyBackupDoc(db, latestRef, oldArchRef, existingLatest, 0, {
            docType: "archive",
            periodKey: oldPeriodKey,
            updatedAt: now
          });
        }
        const verifySnap = await getDoc(oldArchRef);
        archiveConfirmed = verifySnap.exists();
        if (archiveConfirmed) result.archivedRollover = oldPeriodKey;
      }
    }

    // Write new latest cleanly for currentPeriodKey
    const oldLatestChunkCount = existingLatest.chunked ? (Number(existingLatest.chunkCount) || 0) : 0;
    result.latestMeta = await writeBackupDoc(db, latestRef, preparedLatest, oldLatestChunkCount);

    // Clear stale previous/anchor slots ONLY after closed archive is confirmed saved
    if (archiveConfirmed) {
      for (const [slotName, slotRef] of [["previous", prevRef], ["anchor", anchorRef]]) {
        const sSnap = await getDoc(slotRef);
        if (!sSnap.exists()) continue;
        const sMeta = sSnap.data() || {};
        if (sMeta.periodKey !== currentPeriodKey) {
          const sChunks = sMeta.chunked ? (Number(sMeta.chunkCount) || 0) : 0;
          await deleteBackupDocWithChunks(db, slotRef, sChunks);
          result.clearedStaleSlots.push(slotName);
        }
      }
    }
  } else {
    // Either no existing latest, or existing latest is in the SAME currentPeriodKey
    if (existingLatest && existingLatest.periodKey === currentPeriodKey) {
      const prevSnap = await getDoc(prevRef);
      const existingPrev = prevSnap.exists() ? (prevSnap.data() || null) : null;
      const prevOldChunks = existingPrev?.chunked ? (Number(existingPrev.chunkCount) || 0) : 0;

      if (existingPrev && existingPrev.periodKey === currentPeriodKey) {
        const anchorSnap = await getDoc(anchorRef);
        const existingAnchor = anchorSnap.exists() ? (anchorSnap.data() || null) : null;
        const anchorOldChunks = existingAnchor?.chunked ? (Number(existingAnchor.chunkCount) || 0) : 0;

        const prevCreated = Number(existingPrev.createdAt) || 0;
        const anchorCreated = Number(existingAnchor?.createdAt) || 0;
        const shouldPromoteAnchor =
          !existingAnchor ||
          existingAnchor.periodKey !== currentPeriodKey ||
          (prevCreated - anchorCreated) >= ANCHOR_MIN_INTERVAL_MS;

        if (shouldPromoteAnchor) {
          await copyBackupDoc(db, prevRef, anchorRef, existingPrev, anchorOldChunks, {
            docType: "slot",
            periodKey: currentPeriodKey
          });
          result.promotedAnchor = true;
        }
      }

      // Promote latest -> previous preserving latest.createdAt
      await copyBackupDoc(db, latestRef, prevRef, existingLatest, prevOldChunks, {
        docType: "slot",
        periodKey: currentPeriodKey
      });
      result.promotedPrevious = true;
    }

    const oldLatestChunks = existingLatest?.chunked ? (Number(existingLatest.chunkCount) || 0) : 0;
    result.latestMeta = await writeBackupDoc(db, latestRef, preparedLatest, oldLatestChunks);
  }

  // Config sync: separately hash and write users/{uid}/backups/config only when hash changed
  if (configSpec) {
    const preparedConfig = await prepareBackupDoc({
      ...configSpec,
      docType: "config",
      periodKey: "global",
      workoutCount: 0,
      prCount: 0,
      lastWorkoutDate: "",
      createdAt: now,
      updatedAt: now
    });
    result.configHash = preparedConfig.docData.hash;
    const cfgSnap = await getDoc(configRef);
    const existingCfg = cfgSnap.exists() ? (cfgSnap.data() || null) : null;
    if (existingCfg && existingCfg.hash === preparedConfig.docData.hash) {
      result.configAction = "skipped-unchanged";
      result.configMeta = existingCfg;
    } else {
      const oldCfgChunks = existingCfg?.chunked ? (Number(existingCfg.chunkCount) || 0) : 0;
      result.configMeta = await writeBackupDoc(db, configRef, preparedConfig, oldCfgChunks);
      result.configAction = "written";
    }
  }

  return result;
}

// Section 2B: Auto-finalize missing closed archives & detect retroactive drift without overwriting
export async function syncClosedArchives(db, uid, {
  currentPeriodKey,
  closedPeriodSpecs = [],
  now = Date.now()
}) {
  const results = [];
  for (const spec of closedPeriodSpecs) {
    const periodKey = String(spec?.periodKey || "");
    if (!isValidPeriodKey(periodKey) || periodKey >= currentPeriodKey) continue;

    const prepared = await prepareBackupDoc({
      ...spec,
      docType: "archive",
      periodKey,
      createdAt: now,
      updatedAt: now
    });
    const archRef = getArchiveRef(db, uid, periodKey);
    const snap = await getDoc(archRef);
    if (!snap.exists()) {
      const savedMeta = await writeBackupDoc(db, archRef, prepared, 0);
      results.push({
        periodKey,
        status: "created",
        localHash: prepared.docData.hash,
        remoteHash: savedMeta.hash,
        meta: savedMeta
      });
    } else {
      const remoteMeta = snap.data() || {};
      const match = remoteMeta.hash === prepared.docData.hash;
      results.push({
        periodKey,
        status: match ? "synced" : "drift",
        localHash: prepared.docData.hash,
        remoteHash: String(remoteMeta.hash || ""),
        meta: remoteMeta
      });
    }
  }
  return results;
}

// Section 3B: Fetch all backup + archive metadata once (for Empty-Data Wipe Guard & Settings refresh)
export async function listCloudBackupMetadata(db, uid) {
  const [backupsSnap, archivesSnap] = await Promise.all([
    getDocs(collection(db, "users", uid, "backups")),
    getDocs(collection(db, "users", uid, "archives"))
  ]);

  const backups = {};
  backupsSnap.forEach((docSnap) => {
    const id = docSnap.id;
    if (VALID_BACKUP_DOC_IDS.has(id)) {
      backups[id] = docSnap.data() || null;
    }
  });

  const archives = {};
  archivesSnap.forEach((docSnap) => {
    const id = docSnap.id;
    if (isValidPeriodKey(id)) {
      archives[id] = docSnap.data() || null;
    }
  });

  let totalCloudWorkouts = 0;
  let lastWorkoutDate = "";
  Object.entries(archives).forEach(([, meta]) => {
    const wc = Math.max(0, Math.round(Number(meta?.workoutCount) || 0));
    totalCloudWorkouts += wc;
    const lw = String(meta?.lastWorkoutDate || "");
    if (lw && lw > lastWorkoutDate) lastWorkoutDate = lw;
  });

  const latest = backups.latest || null;
  if (latest) {
    const lp = String(latest.periodKey || "");
    if (!archives[lp]) {
      totalCloudWorkouts += Math.max(0, Math.round(Number(latest.workoutCount) || 0));
    }
    const lw = String(latest.lastWorkoutDate || "");
    if (lw && lw > lastWorkoutDate) lastWorkoutDate = lw;
  }

  const hasAnyArchiveWorkouts = Object.values(archives).some((m) => (Number(m?.workoutCount) || 0) > 0);
  const hasLatestWorkouts = Boolean(latest && (Number(latest.workoutCount) || 0) > 0);

  return {
    backups,
    archives,
    archiveCount: Object.keys(archives).length,
    totalCloudWorkouts,
    lastWorkoutDate,
    hasAnyWorkoutData: totalCloudWorkouts > 0 || hasAnyArchiveWorkouts || hasLatestWorkouts
  };
}

// Section 3B/4C: Download & hash-verify config + chosen active slot (default 'latest') + all closed archives
export async function loadFullCloudBackup(db, uid, preloadedMeta = null, activeSlot = "latest") {
  const metaSummary = preloadedMeta || await listCloudBackupMetadata(db, uid);
  const archiveKeys = Object.keys(metaSummary.archives || {}).sort();
  const slotName = BACKUP_SLOTS.includes(activeSlot) ? activeSlot : "latest";

  const periods = [];
  for (const periodKey of archiveKeys) {
    const loaded = await readBackupDoc(getArchiveRef(db, uid, periodKey));
    if (!loaded) continue;
    periods.push({
      periodKey,
      docType: "archive",
      ...loaded
    });
  }

  const slotMeta = metaSummary.backups?.[slotName] || null;
  if (slotMeta && isValidPeriodKey(slotMeta.periodKey)) {
    const loadedSlot = await readBackupDoc(getBackupSlotRef(db, uid, slotName));
    if (loadedSlot) {
      periods.push({
        periodKey: String(slotMeta.periodKey),
        docType: "slot",
        slotName,
        ...loadedSlot
      });
    }
  }

  let config = null;
  if (metaSummary.backups?.config) {
    config = await readBackupDoc(getBackupSlotRef(db, uid, "config"));
  }

  return {
    metaSummary,
    periods,
    config
  };
}
