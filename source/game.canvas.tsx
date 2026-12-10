import { useState, useEffect, useRef, useGrokTheme } from "grok/canvas";
import type { CSSProperties, PointerEvent, ChangeEvent, ReactNode } from "grok/canvas";

/* ===== LOGIC-START (pure game logic: no DOM, tested on its own) ===== */
type Word = { units: string[]; emoji: string; blank: number; wrong: string[] };
const WORDS: Word[] = [
  { units: ["كِ", "تَ", "ا", "ب"], emoji: "📖", blank: 1, wrong: ["ن", "م"] },
  { units: ["دَ", "فْ", "تَ", "ر"], emoji: "📒", blank: 1, wrong: ["ل", "م"] },
  { units: ["حِ", "صَ", "ا", "ن"], emoji: "🐴", blank: 1, wrong: ["ب", "م"] },
  { units: ["أَ", "رْ", "نَ", "ب"], emoji: "🐰", blank: 2, wrong: ["ل", "س"] },
  { units: ["وَ", "رْ", "دَ", "ة"], emoji: "🌹", blank: 1, wrong: ["ب", "ل"] },
  { units: ["سَ", "مَ", "كَ", "ة"], emoji: "🐟", blank: 2, wrong: ["ن", "ح"] },
  { units: ["شَ", "جَ", "رَ", "ة"], emoji: "🌳", blank: 1, wrong: ["م", "ب"] },
  { units: ["شُ", "بَّ", "ا", "ك"], emoji: "🪟", blank: 1, wrong: ["م", "ل"] },
  { units: ["سَ", "ا", "عَ", "ة"], emoji: "🕐", blank: 2, wrong: ["ك", "م"] },
  { units: ["نَ", "حْ", "لَ", "ة"], emoji: "🐝", blank: 2, wrong: ["ر", "م"] },
  { units: ["بَ", "قَ", "رَ", "ة"], emoji: "🐄", blank: 1, wrong: ["ل", "م"] },
  { units: ["مَ", "وْ", "زَ", "ة"], emoji: "🍌", blank: 2, wrong: ["ن", "ل"] },
  { units: ["حَ", "لِ", "ي", "ب"], emoji: "🥛", blank: 1, wrong: ["م", "ك"] },
  { units: ["كُ", "رْ", "سِ", "يّ"], emoji: "🪑", blank: 1, wrong: ["ل", "ن"] },
  { units: ["جَ", "زَ", "رَ", "ة"], emoji: "🥕", blank: 1, wrong: ["ن", "م"] },
  { units: ["تُ", "فَّ", "ا", "ح"], emoji: "🍎", blank: 1, wrong: ["ل", "م"] },
  { units: ["بَ", "طِّ", "ي", "خ"], emoji: "🍉", blank: 1, wrong: ["ل", "م"] },
  { units: ["ثَ", "عْ", "لَ", "ب"], emoji: "🦊", blank: 1, wrong: ["م", "ن"] },
  { units: ["نَ", "جْ", "مَ", "ة"], emoji: "⭐", blank: 2, wrong: ["ل", "ك"] },
  { units: ["غَ", "يْ", "مَ", "ة"], emoji: "☁️", blank: 2, wrong: ["ك", "ل"] },
  { units: ["زَ", "هْ", "رَ", "ة"], emoji: "🌸", blank: 1, wrong: ["ك", "ن"] },
  { units: ["قِ", "طَ", "ا", "ر"], emoji: "🚂", blank: 1, wrong: ["ل", "م"] },
  { units: ["بُ", "و", "مَ", "ة"], emoji: "🦉", blank: 2, wrong: ["ك", "ل"] },
  { units: ["هَ", "ا", "تِ", "ف"], emoji: "📱", blank: 2, wrong: ["ل", "م"] },
  { units: ["كَ", "عْ", "كَ", "ة"], emoji: "🎂", blank: 1, wrong: ["م", "ن"] },
  { units: ["بَ", "يْ", "ضَ", "ة"], emoji: "🥚", blank: 2, wrong: ["م", "ل"] },
  { units: ["قَ", "مِ", "ي", "ص"], emoji: "👕", blank: 1, wrong: ["ل", "ن"] },
  { units: ["شُ", "و", "كَ", "ة"], emoji: "🍴", blank: 2, wrong: ["م", "ل"] },
];
const N = WORDS.length;
const letterOf = (u: string): string => u.charAt(0);
const wordText = (w: Word): string => w.units.join("");
const POOL = "ابتثجحخدذرزسشصضطعغفقكلمنهوية".split("");

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffleR<T>(a: T[], r: () => number): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const t = b[i];
    b[i] = b[j];
    b[j] = t;
  }
  return b;
}
/* n letters that are not `correct`, not in `exclude`, all different; the word's own "wrong" letters first */
function distractors(correct: string, exclude: string[], prefer: string[], n: number, r: () => number): string[] {
  const out: string[] = [];
  for (const c of [...prefer, ...shuffleR(POOL, r)]) {
    if (out.length >= n) break;
    if (c !== correct && exclude.indexOf(c) < 0 && out.indexOf(c) < 0) out.push(c);
  }
  return out;
}
/* the next letter must be picked in order; anything else is a gentle "not yet" */
function collect(w: Word, got: number, letter: string): { ok: boolean; got: number; done: boolean } {
  if (got >= w.units.length) return { ok: false, got, done: true };
  if (letter === letterOf(w.units[got])) {
    const g = got + 1;
    return { ok: true, got: g, done: g === w.units.length };
  }
  return { ok: false, got, done: false };
}

/* village layout: every word unlocks a 3D model placed somewhere that makes sense */
type ItemAt = { at: [number, number, number, number, number][]; col: number; focus: [number, number, number]; fd: number; vy: number };
const TABLE_Y = 0.93;
const tableAt = (x: number, z: number, yaw: number, s: number): [number, number, number, number, number][] => [[x, TABLE_Y, z, yaw, s]];
const tableItem = (x: number, z: number, yaw: number, s: number): ItemAt => ({ at: tableAt(x, z, yaw, s), col: 0, focus: [x, 1.3, z], fd: 3.6, vy: 0.35 });
const ROSES: [number, number][] = [[-7.8, 5.4], [-8.0, 6.7], [-7.1, 7.8], [-7.0, 4.3], [-6.9, 6.1]];
const FLOWERS: [number, number][] = [[-4.2, 5.4], [-4.0, 6.7], [-4.9, 7.8], [-5.0, 4.3], [-5.1, 6.1]];
const TREES: [number, number][] = [[-6.5, -9], [4, -9.2], [10.5, 1.5], [-11, 1]];
const POND: [number, number] = [5, 6];
const GARDEN: [number, number] = [-6, 6];
const TRACK: [number, number, number] = [0, 13.5, 2.8];
const CARROTS: [number, number] = [9, 13];
const ITEMS: ItemAt[] = [
  { at: [[-3.8, 1.5, -6.6, 0, 1.3]], col: 0, focus: [-3.8, 1.75, -6.6], fd: 3.6, vy: 0.15 },
  { at: [[-2.95, 1.5, -6.6, 0.2, 1.2]], col: 0, focus: [-3.0, 1.7, -6.6], fd: 3.6, vy: 0.15 },
  { at: [[14.5, 0, 4.5, -Math.PI / 2, 1]], col: 1.3, focus: [14.5, 1.6, 4.5], fd: 7, vy: -1.2 },
  { at: [[CARROTS[0], 0, CARROTS[1], 0, 1]], col: 0, focus: [CARROTS[0], 0.7, CARROTS[1]], fd: 6, vy: -0.6 },
  { at: ROSES.map(([x, z]): [number, number, number, number, number] => [x, 0.07, z, x * 3, 1.3]), col: 0, focus: [-7.4, 1.0, 6], fd: 5, vy: 0.2 },
  { at: [[POND[0], 0, POND[1], 0, 1]], col: 0, focus: [POND[0], 0.8, POND[1]], fd: 6.5, vy: 0.3 },
  { at: TREES.map(([x, z]): [number, number, number, number, number] => [x, 0, z, x, 1]), col: 0.7, focus: [10.5, 2.6, 1.5], fd: 9, vy: -0.6 },
  { at: [[-8.3, 1.7, -1.95, 0, 1], [-5.7, 1.7, -1.95, 0, 1], [-4.45, 1.7, -5.4, Math.PI / 2, 1]], col: 0, focus: [-7, 1.8, -2], fd: 7.5, vy: 0.25 },
  { at: [[0, 0.3, -9, 0, 1]], col: 0, focus: [0, 3.6, -9], fd: 10, vy: 0 },
  { at: [[GARDEN[0], 0, GARDEN[1], 0, 1]], col: 0, focus: [GARDEN[0], 1.8, GARDEN[1]], fd: 6, vy: 0.2 },
  { at: [[13, 0, 9.5, -Math.PI / 2 - 0.4, 1]], col: 1.4, focus: [13, 1.3, 9.5], fd: 7, vy: -2.4 },
  tableItem(-14.15, 9.5, 0.3, 1.1),
  tableItem(-11.95, 8.5, 0, 0.9),
  { at: [[-12.5, 0, 10.9, Math.PI, 1]], col: 0.6, focus: [-12.5, 1.0, 10.9], fd: 4.5, vy: 0.3 },
  { at: [[CARROTS[0], 0, CARROTS[1], 0, 1]], col: 0, focus: [CARROTS[0], 0.6, CARROTS[1]], fd: 5, vy: -0.6 },
  tableItem(-10.85, 8.5, 0, 0.9),
  tableItem(-14.15, 8.5, 0.4, 0.8),
  { at: [[-8.6, 0, -10.6, 0.6, 1]], col: 0.7, focus: [-8.6, 0.9, -10.6], fd: 5, vy: 0.5 },
  { at: [[0, 4.6, TRACK[1], 0, 1]], col: 0, focus: [0, 4.6, TRACK[1]], fd: 7, vy: 0 },
  { at: [[-6, 5.8, 6, 0, 1]], col: 0, focus: [-6, 4.6, 6], fd: 10, vy: 0.2 },
  { at: FLOWERS.map(([x, z]): [number, number, number, number, number] => [x, 0.07, z, x * 5, 1.3]), col: 0, focus: [-4.6, 1.0, 6], fd: 5, vy: 0.2 },
  { at: [[TRACK[0], 0, TRACK[1], 0, 1]], col: 0, focus: [TRACK[0], 1.0, TRACK[1]], fd: 7, vy: -0.6 },
  { at: [[-5.2, 3.23, -2.6, 0.3, 1]], col: 0, focus: [-5.2, 3.8, -2.6], fd: 5, vy: 0.3 },
  tableItem(-10.85, 9.5, 0, 0.8),
  tableItem(-13.05, 8.5, 0, 0.85),
  tableItem(-13.05, 9.5, 0, 0.9),
  { at: [[-12.8, 0, -5, Math.PI / 2, 1]], col: 0, focus: [-12.8, 1.6, -5], fd: 6.2, vy: -1.3 },
  tableItem(-11.95, 9.5, 0.2, 1.1),
];
const PALMS: [number, number][] = [0, 1, 2, 3, 4, 8, 9, 10, 11].map((k): [number, number] => [21 * Math.sin((k * Math.PI) / 6), 21 * Math.cos((k * Math.PI) / 6)]);
const PORTALS: [number, number][] = [-0.75, -0.25, 0.25, 0.75].map((b): [number, number] => [-18 * Math.sin(b), -18 * Math.cos(b)]);
/* always-there obstacles (the player bumps into these) */
const COLLIDERS: [number, number, number][] = [
  [-7, -4, 3.2],
  [7, -4, 2.4],
  [0, -3, 1.0],
  [1.8, -3.2, 0.6],
  [0, -9, 1.4],
  [-3.6, -6.6, 1.0],
  [-13.6, 9, 1.4],
  [-11.4, 9, 1.4],
  ...PALMS.map(([x, z]): [number, number, number] => [x, z, 0.6]),
];
/* unlocked models that block walking */
function itemColliders(done: number[], riding: boolean): [number, number, number][] {
  const out: [number, number, number][] = [];
  ITEMS.forEach((it, i) => {
    if (!done[i] || it.col <= 0 || (i === 2 && riding)) return;
    for (const a of it.at) out.push([a[0], a[2], it.col]);
  });
  return out;
}
/* coins keep away from every model spot, locked or not, and from the train track and rabbit field */
const AVOID: [number, number, number][] = [
  ...COLLIDERS,
  ...TREES.map(([x, z]): [number, number, number] => [x, z, 0.7]),
  [14.5, 4.5, 1.3],
  [13, 9.5, 1.4],
  [CARROTS[0], CARROTS[1], 2.6],
  [TRACK[0], TRACK[1], 3.3],
  [-8.6, -10.6, 0.7],
  [-12.5, 10.9, 0.6],
  [-12.8, -5, 1.9],
  [GARDEN[0], GARDEN[1], 1.9],
  [POND[0], POND[1], 1.4],
];

type CoinSpec = { x: number; z: number; letter: string; need: number };
/* 4 letters of the word + 4 distractors, placed on free grass; same layout every time for a given word */
function questCoins(wi: number): CoinSpec[] {
  const w = WORDS[wi];
  const r = rng(1009 + wi * 7919);
  const ls = w.units.map(letterOf);
  const specs = [...ls.map((l, i) => ({ letter: l, need: i })), ...distractors("", ls, w.wrong, 4, r).map((l) => ({ letter: l, need: -1 }))];
  const out: CoinSpec[] = [];
  for (const s of specs) {
    let x = 0;
    let z = 0;
    for (let k = 0; k < 300; k++) {
      const a = r() * Math.PI * 2;
      const d = 4 + r() * 13;
      x = Math.sin(a) * d;
      z = Math.cos(a) * d;
      const okC = AVOID.every(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) > cr + 1.4);
      const okO = out.every((o) => Math.hypot(x - o.x, z - o.z) > 3);
      const okS = Math.hypot(x, z - 4) > 2.5;
      if (okC && okO && okS) break;
    }
    out.push({ x, z, letter: s.letter, need: s.need });
  }
  return out;
}

/* parkour courses: strip (checkpoint) → row of letter platforms → strip → … → finish */
type PSpec = { x: number; y: number; z: number; w: number; d: number; kind: number; letter: string; ok: boolean; row: number; amp: number; spd: number; ph: number };
const COURSES = [
  { words: 2, opts: 2, rise: 0, amp: 0, every: 0 },
  { words: 3, opts: 3, rise: 0, amp: 0, every: 0 },
  { words: 3, opts: 3, rise: 0.35, amp: 0.8, every: 2 },
  { words: 4, opts: 4, rise: 0.45, amp: 1.0, every: 1 },
];
const STEP = 6.6;
const RUN_MUL = 1.75; // ground speed while running (gallop when riding)
const AIR_RUN_MUL = 1.0; // horizontal speed in the air while running (same as walking: parkour jumps stay landable)
function makeCourse(k: number, seed: number): { words: number[]; plats: PSpec[]; rows: number } {
  const C = COURSES[k];
  const r = rng(seed);
  const words = shuffleR(WORDS.map((_, i) => i), r).slice(0, C.words);
  const n = C.opts;
  const sp = 2.9;
  const stripW = (n - 1) * sp + 3.4;
  const total = C.words * 4;
  const plats: PSpec[] = [{ x: 0, y: 0, z: 0, w: stripW, d: 2.4, kind: 0, letter: "", ok: true, row: 0, amp: 0, spd: 0, ph: 0 }];
  let row = 0;
  for (const wi of words) {
    const w = WORDS[wi];
    w.units.forEach((u, li) => {
      const correct = letterOf(u);
      const ds = distractors(correct, [], w.wrong, n - 1, r);
      const okAt = Math.floor(r() * n);
      const moving = C.every > 0 && row % C.every === 0;
      const ph = r() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        plats.push({
          x: (i - (n - 1) / 2) * sp,
          y: (2 * row + 1) * C.rise,
          z: -(row * STEP + STEP / 2),
          w: 2.2,
          d: 2.2,
          kind: 1,
          letter: i === okAt ? correct : ds[i < okAt ? i : i - 1],
          ok: i === okAt,
          row,
          amp: moving ? C.amp : 0,
          spd: 1.1,
          ph,
        });
      }
      row++;
      const last = row === total;
      plats.push({ x: 0, y: 2 * row * C.rise, z: -row * STEP, w: last ? 4.4 : stripW, d: last ? 3.2 : 2.4, kind: last ? 2 : li === 3 ? 3 : 0, letter: "", ok: true, row, amp: 0, spd: 0, ph: 0 });
    });
  }
  return { words, plats, rows: total };
}

/* ---- saved progress: localStorage + cookie + window.name (each read back), and a progress code ---- */
type Save = { done: number[]; quest: number; got: number; troph: number[]; cos: number[]; ride: boolean; mute: boolean; ts: number };
type Backend = { name: string; read: () => string | null; write: (s: string) => void };
type Wrote = { name: string; ok: boolean };
const SAVE_KEY = "saad-world-v1";
const NAME_TAG = "ALAHRUF1:";
const HEAD = [0, 2, 3];
const clampN = (v: unknown, lo: number, hi: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : lo;
};
const clampI = (v: unknown, lo: number, hi: number): number => Math.round(clampN(v, lo, hi));
const zeros = (n: number): number[] => new Array<number>(n).fill(0);
const emptySave = (): Save => ({ done: zeros(N), quest: 0, got: 0, troph: zeros(4), cos: zeros(4), ride: false, mute: false, ts: 0 });
const cloneSave = (s: Save): Save => ({ ...s, done: s.done.slice(), troph: s.troph.slice(), cos: s.cos.slice() });
function nextQuest(done: number[]): number {
  for (let i = 0; i < N; i++) if (!done[i]) return i;
  return -1;
}
function bitsOf(v: unknown, n: number): number[] {
  const out = zeros(n);
  if (Array.isArray(v)) for (let i = 0; i < n; i++) out[i] = v[i] === 1 || v[i] === true ? 1 : 0;
  return out;
}
/* only one thing on the head at a time (cap, ghutra, crown); the cape goes with anything */
function headFix(cos: number[], prefer: number): number[] {
  const out = cos.slice();
  let keep = HEAD.indexOf(prefer) >= 0 && out[prefer] ? prefer : -1;
  if (keep < 0) for (const h of HEAD) if (out[h]) keep = h;
  for (const h of HEAD) if (h !== keep) out[h] = 0;
  return out;
}
function cleanSave(d: unknown): Save | null {
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  if (!Array.isArray(o.done)) return null;
  const done = bitsOf(o.done, N);
  const troph = bitsOf(o.troph, 4);
  const cos = headFix(bitsOf(o.cos, 4).map((c, i) => (troph[i] ? c : 0)), -1);
  let quest = clampI(o.quest, -1, N - 1);
  let got = clampI(o.got, 0, 3);
  if (quest < 0 || done[quest]) {
    quest = nextQuest(done);
    got = 0;
  }
  return { done, quest, got, troph, cos, ride: o.ride === true && done[2] === 1, mute: o.mute === true, ts: clampN(o.ts, 0, 9e15) };
}
function decodeSave(raw: string): Save | null {
  try {
    return cleanSave(JSON.parse(raw));
  } catch (err) {
    return null;
  }
}
function makeBackends(w: Window): Backend[] {
  return [
    { name: "localStorage", read: () => w.localStorage.getItem(SAVE_KEY), write: (s: string) => w.localStorage.setItem(SAVE_KEY, s) },
    {
      name: "cookie",
      read: () => {
        const hit = w.document.cookie.split(";").map((c) => c.trim()).find((c) => c.indexOf(SAVE_KEY + "=") === 0);
        return hit ? decodeURIComponent(hit.slice(SAVE_KEY.length + 1)) : null;
      },
      write: (s: string) => {
        w.document.cookie = SAVE_KEY + "=" + encodeURIComponent(s) + "; max-age=31536000; path=/; SameSite=Lax";
      },
    },
    {
      name: "window.name",
      read: () => (w.name.indexOf(NAME_TAG) === 0 ? w.name.slice(NAME_TAG.length) : null),
      write: (s: string) => {
        if (w.name !== "" && w.name.indexOf(NAME_TAG) !== 0) throw new Error("window.name is in use");
        w.name = NAME_TAG + s;
      },
    },
  ];
}
function loadBest(bs: Backend[]): Save | null {
  let best: Save | null = null;
  for (const b of bs) {
    try {
      const raw = b.read();
      const s = raw ? decodeSave(raw) : null;
      if (s && (!best || s.ts >= best.ts)) best = s;
    } catch (err) {
      /* this layer is blocked */
    }
  }
  return best;
}
function saveAll(bs: Backend[], s: Save): Wrote[] {
  const text = JSON.stringify(s);
  return bs.map((b) => {
    try {
      b.write(text);
      return { name: b.name, ok: b.read() === text };
    } catch (err) {
      return { name: b.name, ok: false };
    }
  });
}
/* progress code: SW1-<words as 7 hex>-<trophies>-<costumes>-<check> */
const codeSum = (body: string): number => {
  let c = 0;
  for (let i = 0; i < body.length; i++) c = (c * 31 + body.charCodeAt(i)) % 9973;
  return c;
};
const toBits = (a: number[]): number => a.reduce((acc, v, i) => acc + (v ? Math.pow(2, i) : 0), 0);
const fromBits = (v: number, n: number): number[] => Array.from({ length: n }, (_, i) => (Math.floor(v / Math.pow(2, i)) % 2 === 1 ? 1 : 0));
function makeCode(s: Save): string {
  const body = ["SW1", ("0000000" + toBits(s.done).toString(16).toUpperCase()).slice(-7), toBits(s.troph).toString(16).toUpperCase(), toBits(s.cos).toString(16).toUpperCase()].join("-");
  return body + "-" + codeSum(body);
}
function parseCode(text: string): { done: number[]; troph: number[]; cos: number[] } | null {
  const t = text
    .replace(/[٠-٩]/g, (d: string) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, "")
    .toUpperCase();
  const m = /^(SW1-([0-9A-F]{7})-([0-9A-F])-([0-9A-F]))-(\d{1,4})$/.exec(t);
  if (!m || codeSum(m[1]) !== Number(m[5])) return null;
  const mask = parseInt(m[2], 16);
  if (mask >= Math.pow(2, N)) return null;
  const troph = fromBits(parseInt(m[3], 16), 4);
  return { done: fromBits(mask, N), troph, cos: headFix(fromBits(parseInt(m[4], 16), 4).map((c, i) => (troph[i] ? c : 0)), -1) };
}
/* ===== LOGIC-END ===== */

/* ---------- tiny WebGL engine (the kit has no 3D library, so this is hand-rolled and kept light) ---------- */
type V3 = [number, number, number];
type M4 = Float32Array;
type Prim = { t: V3[]; c: V3 };
type Mesh = { b: WebGLBuffer | null; n: number };
const I4 = (): M4 => {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
};
function mul(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}
const T = (x: number, y: number, z: number): M4 => {
  const m = I4();
  m[12] = x;
  m[13] = y;
  m[14] = z;
  return m;
};
const Sc = (x: number, y: number, z: number): M4 => {
  const m = I4();
  m[0] = x;
  m[5] = y;
  m[10] = z;
  return m;
};
const Ry = (a: number): M4 => {
  const m = I4();
  const c = Math.cos(a);
  const s = Math.sin(a);
  m[0] = c;
  m[2] = -s;
  m[8] = s;
  m[10] = c;
  return m;
};
const Rx = (a: number): M4 => {
  const m = I4();
  const c = Math.cos(a);
  const s = Math.sin(a);
  m[5] = c;
  m[6] = s;
  m[9] = -s;
  m[10] = c;
  return m;
};
const Cm = (...ms: M4[]): M4 => ms.reduce((a, b) => mul(a, b));
function place(x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number): M4 {
  const m = new Float32Array(16);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  m[0] = c * sx;
  m[2] = -s * sx;
  m[5] = sy;
  m[8] = s * sz;
  m[10] = c * sz;
  m[12] = x;
  m[13] = y;
  m[14] = z;
  m[15] = 1;
  return m;
}
function persp(fov: number, asp: number, n: number, f: number): M4 {
  const m = new Float32Array(16);
  const t = 1 / Math.tan(fov / 2);
  m[0] = t / asp;
  m[5] = t;
  m[10] = (f + n) / (n - f);
  m[11] = -1;
  m[14] = (2 * f * n) / (n - f);
  return m;
}
function lookAt(e: V3, c: V3): M4 {
  let zx = e[0] - c[0];
  let zy = e[1] - c[1];
  let zz = e[2] - c[2];
  const zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl;
  zy /= zl;
  zz /= zl;
  let xx = zz;
  let xz = -zx;
  const xl = Math.hypot(xx, xz) || 1;
  xx /= xl;
  xz /= xl;
  const yx = zy * xz;
  const yy = zz * xx - zx * xz;
  const yz = -zy * xx;
  const m = new Float32Array(16);
  m[0] = xx;
  m[1] = yx;
  m[2] = zx;
  m[4] = 0;
  m[5] = yy;
  m[6] = zy;
  m[8] = xz;
  m[9] = yz;
  m[10] = zz;
  m[12] = -(xx * e[0] + xz * e[2]);
  m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
  m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
  m[15] = 1;
  return m;
}
const tf = (M: M4, p: V3): V3 => [
  M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12],
  M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13],
  M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14],
];
const hx = (h: string): V3 => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
function quad(o: V3[], a: V3, b: V3, c: V3, d: V3): void {
  o.push(a, b, c, a, c, d);
}
function boxP(): Prim {
  const o: V3[] = [];
  const P = (x: number, y: number, z: number): V3 => [x * 0.5, y * 0.5, z * 0.5];
  quad(o, P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1));
  quad(o, P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1));
  quad(o, P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1));
  quad(o, P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1));
  quad(o, P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1));
  quad(o, P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1));
  return { t: o, c: [0, 0, 0] };
}
function cylP(n: number): Prim {
  const o: V3[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const x0 = 0.5 * Math.cos(a0);
    const z0 = 0.5 * Math.sin(a0);
    const x1 = 0.5 * Math.cos(a1);
    const z1 = 0.5 * Math.sin(a1);
    quad(o, [x0, 0, z0], [x1, 0, z1], [x1, 1, z1], [x0, 1, z0]);
    o.push([0, 1, 0], [x0, 1, z0], [x1, 1, z1]);
    o.push([0, 0, 0], [x1, 0, z1], [x0, 0, z0]);
  }
  return { t: o, c: [0, 0.5, 0] };
}
function coneP(n: number): Prim {
  const o: V3[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const b0: V3 = [0.5 * Math.cos(a0), 0, 0.5 * Math.sin(a0)];
    const b1: V3 = [0.5 * Math.cos(a1), 0, 0.5 * Math.sin(a1)];
    o.push([0, 1, 0], b0, b1);
    o.push([0, 0, 0], b1, b0);
  }
  return { t: o, c: [0, 0.3, 0] };
}
function sphP(): Prim {
  const o: V3[] = [];
  const p = (th: number, ph: number): V3 => [0.5 * Math.sin(th) * Math.cos(ph), 0.5 * Math.cos(th), 0.5 * Math.sin(th) * Math.sin(ph)];
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 8; j++) {
      const t0 = (i / 6) * Math.PI;
      const t1 = ((i + 1) / 6) * Math.PI;
      const p0 = (j / 8) * Math.PI * 2;
      const p1 = ((j + 1) / 8) * Math.PI * 2;
      quad(o, p(t0, p0), p(t1, p0), p(t1, p1), p(t0, p1));
    }
  return { t: o, c: [0, 0, 0] };
}
const PBOX = boxP();
const PCYL = cylP(10);
const PCYL16 = cylP(18);
const PCONE = coneP(8);
const PCONE4 = coneP(4);
const PSPH = sphP();
/* flat-shaded triangles, normal always facing away from the shape's centre */
function addTris(out: number[], pr: Prim, M: M4, col: V3): void {
  const cc = tf(M, pr.c);
  for (let i = 0; i + 2 < pr.t.length; i += 3) {
    const a = tf(M, pr.t[i]);
    const b = tf(M, pr.t[i + 1]);
    const c = tf(M, pr.t[i + 2]);
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) continue;
    nx /= l;
    ny /= l;
    nz /= l;
    const d = nx * ((a[0] + b[0] + c[0]) / 3 - cc[0]) + ny * ((a[1] + b[1] + c[1]) / 3 - cc[1]) + nz * ((a[2] + b[2] + c[2]) / 3 - cc[2]);
    if (d < -1e-6 || (Math.abs(d) <= 1e-6 && ny < 0)) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    for (const p of [a, b, c]) out.push(p[0], p[1], p[2], nx, ny, nz, col[0], col[1], col[2]);
  }
}

function buildWorld(): number[] {
  const o: number[] = [];
  const add = (pr: Prim, M: M4, c: string) => addTris(o, pr, M, hx(c));
  add(PBOX, place(0, -0.35, 0, 0, 420, 0.2, 420), "#2B9BD6");
  add(PCYL16, place(0, -0.45, 0, 0, 48, 0.45, 48), "#F1D9A0");
  add(PCYL16, place(0, -0.44, 0, 0, 39, 0.46, 39), "#8BC34A");
  // palms
  PALMS.forEach(([x, z], k) => {
    const lx = -x / 21;
    const lz = -z / 21;
    let top: V3 = [x, 0, z];
    for (let j = 0; j < 5; j++) {
      const ox = x + lx * j * j * 0.09;
      const oz = z + lz * j * j * 0.09;
      add(PCYL, place(ox, j * 0.85, oz, 0, 0.45 - j * 0.03, 0.9, 0.45 - j * 0.03), j % 2 ? "#8B5E3C" : "#A0703F");
      top = [ox, (j + 1) * 0.85, oz];
    }
    for (let q = 0; q < 6; q++) add(PBOX, Cm(T(top[0], top[1], top[2]), Ry((q * Math.PI) / 3 + k), Rx(0.32), T(0, 0, 1.05), Sc(0.55, 0.09, 2.2)), q % 2 ? "#3FA34D" : "#2E8B3E");
    for (let q = 0; q < 3; q++) add(PSPH, place(top[0] + 0.25 * Math.cos(q * 2.1), top[1] - 0.25, top[2] + 0.25 * Math.sin(q * 2.1), 0, 0.3, 0.3, 0.3), "#6B4423");
  });
  // the house (flat Kuwaiti roof with a parapet)
  add(PBOX, place(-7, 1.5, -4, 0, 5, 3, 4), "#F2D7A6");
  add(PBOX, place(-7, 3.1, -4, 0, 5.3, 0.25, 4.3), "#E0B97E");
  add(PBOX, place(-4.47, 0.95, -4, 0, 0.08, 1.9, 1.1), "#8B5E3C");
  add(PBOX, place(-4.42, 0.95, -3.62, 0, 0.06, 0.12, 0.12), "#FFD23F");
  // tent
  add(PCONE4, Cm(T(7, 0, -4), Ry(Math.PI / 4), Sc(4.8, 3, 4.8)), "#F6E7C8");
  add(PBOX, Cm(T(7, 0.7, -2.65), Rx(-0.52), Sc(1.0, 1.4, 0.08)), "#C0392B");
  add(PBOX, place(7, 3.05, -4, 0, 0.12, 0.5, 0.12), "#8B5E3C");
  // quest board
  add(PBOX, place(-1.05, 0.9, -3, 0, 0.18, 1.8, 0.18), "#8B5E3C");
  add(PBOX, place(1.05, 0.9, -3, 0, 0.18, 1.8, 0.18), "#8B5E3C");
  add(PBOX, place(0, 1.85, -3, 0, 2.4, 1.3, 0.15), "#C8945A");
  add(PBOX, place(0, 1.85, -2.91, 0, 2.0, 1.0, 0.03), "#FFF4D6");
  // clock-tower plot, bookshelf, pond, garden
  add(PBOX, place(0, 0.15, -9, 0, 2.6, 0.3, 2.6), "#BFB6A8");
  add(PBOX, place(-3.6, 0.75, -6.6, 0, 1.8, 1.5, 0.6), "#A0522D");
  add(PBOX, place(-3.6, 0.75, -6.28, 0, 1.6, 0.06, 0.04), "#6B3A1E");
  add(PCYL16, place(5, 0, 6, 0, 5.4, 0.06, 5.4), "#B0A99F");
  add(PCYL16, place(5, 0, 6, 0, 4.8, 0.09, 4.8), "#4FC3F7");
  add(PCYL16, place(-6, 0, 6, 0, 5.2, 0.07, 5.2), "#8D6E63");
  // picnic table (fruit, cake, milk... appear on it)
  add(PBOX, place(-12.5, 0.8, 9, 0, 4.6, 0.12, 2.2), "#C8945A");
  add(PBOX, place(-12.5, 0.875, 9, 0, 4.4, 0.03, 2.0), "#FFFFFF");
  for (let q = 0; q < 6; q++) add(PBOX, place(-14.4 + q * 0.76, 0.885, 9, 0, 0.34, 0.03, 2.02), "#EF5350");
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(PBOX, place(-12.5 + sx * 2.0, 0.37, 9 + sz * 0.85, 0, 0.16, 0.74, 0.16), "#8B5E3C");
  // portals: a ring of cubes per course
  const PC = ["#2EC27E", "#3B82F6", "#A855F7", "#F97316"];
  PORTALS.forEach(([x, z], k) => {
    const d = Math.hypot(x, z);
    const tx = -z / d;
    const tz = x / d;
    add(PCYL, place(x, 0, z, 0, 3.6, 0.15, 3.6), "#9E9E9E");
    for (let q = 0; q < 16; q++) {
      const a = (q / 16) * Math.PI * 2;
      add(PBOX, place(x + tx * Math.cos(a) * 1.7, 1.9 + Math.sin(a) * 1.7, z + tz * Math.cos(a) * 1.7, 0, 0.5, 0.5, 0.5), PC[k]);
    }
  });
  // clouds
  for (let q = 0; q < 9; q++) {
    const a = q * 0.7;
    const cx = Math.sin(a) * (45 + (q % 3) * 15);
    const cz = Math.cos(a) * (45 + (q % 3) * 15);
    for (let j = 0; j < 3; j++) add(PBOX, place(cx + j * 2.5, 22 + (q % 4) + (j % 2), cz, 0, 4 - j, 1.6, 3), "#FFFFFF");
  }
  return o;
}
/* ---------- 3D models for the 28 words (low-poly, one merged buffer per model) ---------- */
const Rz = (a: number): M4 => {
  const m = I4();
  const c = Math.cos(a);
  const s = Math.sin(a);
  m[0] = c;
  m[1] = s;
  m[4] = -s;
  m[5] = c;
  return m;
};
/* a convex polygon (x,y) pushed out along z from -0.5 to 0.5 */
function prismP(pts: [number, number][]): Prim {
  const o: V3[] = [];
  const n = pts.length;
  let cx = 0;
  let cy = 0;
  for (const [x, y] of pts) {
    cx += x / n;
    cy += y / n;
  }
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % n];
    o.push([cx, cy, 0.5], [x0, y0, 0.5], [x1, y1, 0.5]);
    o.push([cx, cy, -0.5], [x1, y1, -0.5], [x0, y0, -0.5]);
    quad(o, [x0, y0, -0.5], [x1, y1, -0.5], [x1, y1, 0.5], [x0, y0, 0.5]);
  }
  return { t: o, c: [cx, cy, 0] };
}
type Kit = {
  box: (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string, rx?: number, ry?: number, rz?: number) => void;
  sph: (x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string, rx?: number, ry?: number, rz?: number) => void;
  cyl: (x: number, y: number, z: number, d: number, h: number, c: string, rx?: number, rz?: number, ry?: number) => void;
  cone: (x: number, y: number, z: number, d: number, h: number, c: string, rx?: number, rz?: number, ry?: number) => void;
  prism: (pts: [number, number][], x: number, y: number, z: number, depth: number, c: string, rx?: number, ry?: number, rz?: number, s?: number) => void;
};
function model(f: (k: Kit) => void): number[] {
  const o: number[] = [];
  const R = (x: number, y: number, z: number, rx: number, ry: number, rz: number): M4 => Cm(T(x, y, z), Ry(ry), Rx(rx), Rz(rz));
  const k: Kit = {
    box: (x, y, z, sx, sy, sz, c, rx = 0, ry = 0, rz = 0) => addTris(o, PBOX, mul(R(x, y, z, rx, ry, rz), Sc(sx, sy, sz)), hx(c)),
    sph: (x, y, z, sx, sy, sz, c, rx = 0, ry = 0, rz = 0) => addTris(o, PSPH, mul(R(x, y, z, rx, ry, rz), Sc(sx, sy, sz)), hx(c)),
    cyl: (x, y, z, d, h, c, rx = 0, rz = 0, ry = 0) => addTris(o, PCYL, mul(R(x, y, z, rx, ry, rz), Sc(d, h, d)), hx(c)),
    cone: (x, y, z, d, h, c, rx = 0, rz = 0, ry = 0) => addTris(o, PCONE, mul(R(x, y, z, rx, ry, rz), Sc(d, h, d)), hx(c)),
    prism: (pts, x, y, z, depth, c, rx = 0, ry = 0, rz = 0, s = 1) => addTris(o, prismP(pts), mul(R(x, y, z, rx, ry, rz), Sc(s, s, depth)), hx(c)),
  };
  f(k);
  return o;
}
const ring = (n: number, r: number, a0 = 0): [number, number][] => Array.from({ length: n }, (_, i): [number, number] => [Math.cos(a0 + (i / n) * Math.PI * 2) * r, Math.sin(a0 + (i / n) * Math.PI * 2) * r]);
const HORSE = "#B5651D";
const HORSE_D = "#4E2A12";
const MODEL_FNS: ((k: Kit) => void)[] = [
  /* 0 book (the front cover is a separate moving part) */
  (k) => {
    k.box(0, 0.03, 0, 0.8, 0.06, 0.6, "#C62828");
    k.box(0.01, 0.11, 0, 0.74, 0.1, 0.56, "#FFF8E1");
    for (let i = 0; i < 5; i++) k.box(0.05, 0.162, -0.18 + i * 0.09, 0.55, 0.006, 0.025, "#90A4AE");
    k.box(-0.4, 0.09, 0, 0.05, 0.18, 0.6, "#B71C1C");
  },
  /* 1 spiral notebook + pencil */
  (k) => {
    k.box(0, 0.02, 0, 0.55, 0.04, 0.7, "#1E88E5");
    k.box(0.01, 0.07, 0, 0.52, 0.06, 0.68, "#FFFFFF");
    k.box(0, 0.115, 0, 0.55, 0.03, 0.7, "#1E88E5");
    k.box(0.03, 0.133, 0.05, 0.3, 0.01, 0.18, "#FFFFFF");
    for (let i = 0; i < 6; i++) k.cyl(-0.28, 0, -0.28 + i * 0.112, 0.07, 0.17, "#B0BEC5");
    k.box(0.05, 0.155, -0.24, 0.42, 0.05, 0.05, "#FFC107");
    k.cone(0.26, 0.155, -0.24, 0.06, 0.1, "#F5CBA7", 0, -Math.PI / 2);
    k.box(-0.18, 0.155, -0.24, 0.06, 0.05, 0.05, "#F48FB1");
  },
  /* 2 horse body (legs move separately) */
  (k) => {
    k.box(0, 1.35, 0, 0.9, 0.8, 2.0, HORSE);
    k.box(0, 1.95, 0.9, 0.5, 1.0, 0.55, HORSE, 0.45);
    k.box(0, 2.45, 1.3, 0.5, 0.5, 0.85, HORSE);
    k.box(0, 2.33, 1.78, 0.46, 0.38, 0.3, "#8D5524");
    k.box(0, 2.5, 1.73, 0.14, 0.3, 0.02, "#FFFFFF");
    for (const s of [-1, 1]) {
      k.box(s * 0.1, 2.36, 1.935, 0.06, 0.06, 0.02, "#3E2723");
      k.box(s * 0.255, 2.55, 1.4, 0.03, 0.13, 0.13, "#1A1A1A");
      k.box(s * 0.27, 2.58, 1.43, 0.01, 0.05, 0.05, "#FFFFFF");
      k.cone(s * 0.15, 2.68, 1.05, 0.16, 0.3, HORSE);
    }
    k.box(0, 2.2, 0.72, 0.14, 1.0, 0.35, HORSE_D, 0.45);
    k.box(0, 2.72, 1.22, 0.16, 0.12, 0.3, HORSE_D);
    k.box(0, 1.25, -1.15, 0.2, 0.95, 0.25, HORSE_D, 0.35);
    k.box(0, 1.79, -0.05, 1.0, 0.06, 1.0, "#FFC857");
    k.box(0, 1.86, -0.05, 0.8, 0.12, 0.7, "#C0392B");
    k.box(0, 1.98, 0.25, 0.14, 0.14, 0.1, "#8D6E63");
  },
  /* 3 rabbit */
  (k) => {
    const W = "#FAFAFA";
    k.sph(0, 0.4, -0.05, 0.65, 0.6, 0.8, W);
    k.sph(0, 0.82, 0.32, 0.5, 0.46, 0.46, W);
    for (const s of [-1, 1]) {
      k.box(s * 0.11, 1.25, 0.25, 0.12, 0.5, 0.08, W, 0, 0, -s * 0.15);
      k.box(s * 0.11, 1.25, 0.295, 0.06, 0.38, 0.01, "#F8BBD0", 0, 0, -s * 0.15);
      k.sph(s * 0.13, 0.88, 0.53, 0.08, 0.1, 0.06, "#212121");
      k.sph(s * 0.17, 0.76, 0.5, 0.1, 0.06, 0.04, "#F8BBD0");
      k.sph(s * 0.16, 0.08, 0.18, 0.18, 0.14, 0.34, W);
    }
    k.sph(0, 0.8, 0.56, 0.08, 0.06, 0.05, "#EC407A");
    k.sph(0, 0.45, -0.45, 0.25, 0.25, 0.25, W);
  },
  /* 4 rose */
  (k) => {
    k.cyl(0, 0, 0, 0.06, 0.85, "#2E7D32");
    k.sph(0.12, 0.4, 0, 0.22, 0.05, 0.12, "#43A047", 0, 0, 0.4);
    k.sph(-0.12, 0.55, 0, 0.22, 0.05, 0.12, "#43A047", 0, 0, -0.4);
    k.cone(0, 0.78, 0, 0.2, 0.12, "#2E7D32");
    k.sph(0, 0.95, 0, 0.32, 0.3, 0.32, "#D32F2F");
    for (const [x, z] of ring(5, 0.13)) k.sph(x, 0.93, z, 0.2, 0.24, 0.2, "#E53935");
    k.sph(0, 1.06, 0, 0.14, 0.1, 0.14, "#B71C1C");
  },
  /* 5 fish (clownfish) */
  (k) => {
    const O = "#FF8F00";
    k.sph(0, 0, 0, 0.36, 0.5, 0.85, O);
    k.sph(0, 0, 0.2, 0.37, 0.51, 0.1, "#FFFFFF");
    k.sph(0, 0, -0.2, 0.33, 0.44, 0.1, "#FFFFFF");
    k.box(0, 0.13, -0.52, 0.06, 0.32, 0.22, O, -0.7);
    k.box(0, -0.13, -0.52, 0.06, 0.32, 0.22, O, 0.7);
    k.box(0, 0.27, 0, 0.05, 0.16, 0.35, O);
    for (const s of [-1, 1]) {
      k.sph(s * 0.15, 0.07, 0.28, 0.1, 0.12, 0.1, "#FFFFFF");
      k.sph(s * 0.19, 0.07, 0.31, 0.05, 0.07, 0.05, "#111111");
    }
  },
  /* 6 tree */
  (k) => {
    k.cyl(0, 0, 0, 0.5, 2.3, "#7B4F2C");
    k.sph(0, 2.7, 0, 2.6, 2.2, 2.6, "#43A047");
    k.sph(0.5, 3.5, -0.3, 1.7, 1.5, 1.7, "#66BB6A");
    k.sph(-0.7, 3.0, 0.5, 1.4, 1.2, 1.4, "#4CAF50");
  },
  /* 7 window with shutters and a flower pot */
  (k) => {
    k.box(0, 0, 0, 1.05, 1.05, 0.12, "#FFFFFF");
    k.box(0, 0, 0.03, 0.85, 0.85, 0.1, "#64B5F6");
    k.box(0, 0, 0.085, 0.07, 0.85, 0.03, "#FFFFFF");
    k.box(0, 0, 0.085, 0.85, 0.07, 0.03, "#FFFFFF");
    k.box(0, -0.58, 0.12, 1.25, 0.1, 0.28, "#C8945A");
    for (const s of [-1, 1]) {
      k.box(s * 0.75, 0, 0.06, 0.4, 1.05, 0.06, "#2E7D32");
      for (const y of [-0.3, 0, 0.3]) k.box(s * 0.75, y, 0.095, 0.3, 0.03, 0.01, "#1B5E20");
    }
    k.cyl(0.3, -0.53, 0.14, 0.18, 0.15, "#D84315");
    k.sph(0.3, -0.33, 0.14, 0.2, 0.16, 0.2, "#F06292");
  },
  /* 8 clock tower (hands move separately) */
  (k) => {
    k.box(0, 2.5, 0, 1.8, 5, 1.8, "#E8C48A");
    k.box(0, 5.05, 0, 2.0, 0.15, 2.0, "#C8945A");
    k.box(0, 0.1, 0, 2.0, 0.2, 2.0, "#C8945A");
    k.cone(0, 5.1, 0, 2.6, 1.5, "#C0392B", 0, 0, Math.PI / 8);
    k.box(0, 0.65, 0.91, 0.7, 1.1, 0.04, "#8B5E3C");
    k.box(0, 2.3, 0.91, 0.4, 0.6, 0.04, "#64B5F6");
    k.cyl(0, 3.9, 0.88, 1.5, 0.06, "#FFC107", Math.PI / 2);
    k.cyl(0, 3.9, 0.92, 1.3, 0.06, "#FFFFFF", Math.PI / 2);
    for (const [x, y] of ring(4, 0.52)) k.box(x, 3.9 + y, 0.99, 0.08, 0.08, 0.02, "#37474F");
    k.cyl(0, 6.3, 0, 0.05, 0.9, "#795548");
    k.box(0.32, 7.08, 0, 0.5, 0.08, 0.02, "#007A3D");
    k.box(0.32, 7.0, 0, 0.5, 0.08, 0.02, "#FFFFFF");
    k.box(0.32, 6.92, 0, 0.5, 0.08, 0.02, "#CE1126");
    k.box(0.1, 7.0, 0, 0.08, 0.24, 0.025, "#000000");
  },
  /* 9 bee (wings flap separately) */
  (k) => {
    k.sph(0, 0, 0, 0.55, 0.5, 0.7, "#FFC107");
    k.sph(0, 0, -0.05, 0.57, 0.52, 0.1, "#212121");
    k.sph(0, 0, -0.22, 0.48, 0.44, 0.08, "#212121");
    k.sph(0, 0.04, 0.36, 0.42, 0.4, 0.36, "#FFCA28");
    for (const s of [-1, 1]) {
      k.sph(s * 0.11, 0.1, 0.52, 0.09, 0.12, 0.06, "#212121");
      k.sph(s * 0.15, -0.02, 0.5, 0.07, 0.05, 0.03, "#F48FB1");
      k.box(s * 0.09, 0.33, 0.42, 0.03, 0.25, 0.03, "#212121", 0.4, 0, -s * 0.3);
      k.sph(s * 0.14, 0.45, 0.48, 0.07, 0.07, 0.07, "#212121");
    }
    k.cone(0, 0, -0.33, 0.12, 0.18, "#212121", -Math.PI / 2);
  },
  /* 10 cow */
  (k) => {
    const W = "#FFFFFF";
    const B = "#263238";
    k.box(0, 1.15, 0, 1.05, 0.85, 1.9, W);
    k.box(0.53, 1.25, 0.35, 0.04, 0.45, 0.55, B);
    k.box(-0.53, 1.05, -0.45, 0.04, 0.5, 0.6, B);
    k.box(-0.53, 1.35, 0.5, 0.04, 0.3, 0.3, B);
    k.box(0.2, 1.58, -0.4, 0.5, 0.03, 0.6, B);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        k.box(sx * 0.33, 0.37, sz * 0.7, 0.24, 0.74, 0.24, W);
        k.box(sx * 0.33, 0.06, sz * 0.7, 0.27, 0.12, 0.27, "#4E342E");
      }
    k.box(0, 1.6, 1.15, 0.7, 0.62, 0.6, W);
    k.box(0, 1.45, 1.5, 0.62, 0.34, 0.22, "#F8BBD0");
    k.box(0.18, 1.8, 1.455, 0.25, 0.2, 0.01, B);
    for (const s of [-1, 1]) {
      k.box(s * 0.13, 1.48, 1.615, 0.08, 0.08, 0.01, "#AD1457");
      k.box(s * 0.2, 1.72, 1.455, 0.09, 0.11, 0.01, "#111111");
      k.cone(s * 0.24, 1.88, 1.1, 0.12, 0.25, "#FFF8E1", 0, -s * 0.4);
      k.box(s * 0.45, 1.72, 1.05, 0.25, 0.1, 0.15, W);
    }
    k.sph(0, 1.2, 1.33, 0.2, 0.2, 0.2, "#FFC107");
    k.sph(0, 0.68, -0.35, 0.42, 0.28, 0.42, "#F8BBD0");
    k.box(0, 0.95, -0.97, 0.06, 0.65, 0.06, W, 0.25);
    k.sph(0, 0.62, -1.06, 0.14, 0.2, 0.14, B);
  },
  /* 11 banana bunch */
  (k) => {
    for (const b of [-1, 0, 1]) {
      const p = (a: number): [number, number] => [0.45 * Math.sin(a), 0.45 * (1 - Math.cos(a)) + 0.08];
      const n = 4;
      for (let i = 0; i < n; i++) {
        const [x0, y0] = p(-0.85 + (1.7 * i) / n);
        const [x1, y1] = p(-0.85 + (1.7 * (i + 1)) / n);
        k.box((x0 + x1) / 2, (y0 + y1) / 2 + Math.abs(b) * 0.02, b * 0.13, Math.hypot(x1 - x0, y1 - y0) + 0.04, 0.13, 0.13, b === 0 ? "#FFE082" : "#FFD54F", 0, 0, Math.atan2(y1 - y0, x1 - x0));
      }
      const [ex, ey] = p(0.85);
      k.box(ex + 0.03, ey + 0.03, b * 0.13, 0.08, 0.08, 0.08, "#6D4C41");
      const [sx, sy] = p(-0.85);
      k.box(sx - 0.02, sy + 0.04, b * 0.13, 0.06, 0.1, 0.06, "#827717");
    }
  },
  /* 12 milk bottle + glass of milk */
  (k) => {
    k.cyl(0, 0, 0, 0.42, 0.6, "#FAFAFA");
    k.cyl(0, 0.6, 0, 0.32, 0.1, "#FAFAFA");
    k.cyl(0, 0.7, 0, 0.24, 0.18, "#FAFAFA");
    k.cyl(0, 0.88, 0, 0.28, 0.08, "#1E88E5");
    k.cyl(0, 0.18, 0, 0.44, 0.22, "#1E88E5");
    k.box(0, 0.29, 0.222, 0.12, 0.06, 0.01, "#FFFFFF");
    k.cyl(0.42, 0, 0.12, 0.28, 0.36, "#FFFFFF");
    k.cyl(0.42, 0.36, 0.12, 0.3, 0.04, "#CFD8DC");
  },
  /* 13 chair */
  (k) => {
    const Wd = "#A1693B";
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) k.box(sx * 0.32, 0.4, sz * 0.32, 0.09, 0.8, 0.09, Wd);
    k.box(0, 0.83, 0, 0.8, 0.1, 0.8, Wd);
    k.box(0, 0.91, 0.02, 0.68, 0.08, 0.66, "#E53935");
    for (const s of [-1, 1]) k.box(s * 0.34, 1.35, -0.36, 0.09, 1.0, 0.09, Wd);
    k.box(0, 1.75, -0.36, 0.78, 0.16, 0.08, Wd);
    k.box(0, 1.35, -0.36, 0.7, 0.1, 0.06, Wd);
  },
  /* 14 carrot patch */
  (k) => {
    k.cyl(0, 0, 0, 2.2, 0.08, "#6D4C41");
    for (const [x, z] of [[-0.55, -0.45], [0.55, -0.45], [0, 0], [-0.55, 0.45], [0.55, 0.45]] as [number, number][]) {
      k.cone(x, 0.28, z, 0.32, 0.7, "#FB8C00", Math.PI);
      k.sph(x, 0.28, z, 0.32, 0.08, 0.32, "#FB8C00");
      k.box(x, 0.55, z, 0.07, 0.5, 0.14, "#43A047", 0, 0, 0.35);
      k.box(x, 0.55, z, 0.07, 0.5, 0.14, "#43A047", 0, 0, -0.35);
      k.box(x, 0.58, z, 0.07, 0.5, 0.14, "#66BB6A", 0.35);
    }
    k.cone(-0.1, 0.18, 0.95, 0.32, 0.8, "#FB8C00", 0, -Math.PI / 2);
    k.box(-0.3, 0.2, 0.95, 0.4, 0.06, 0.12, "#43A047", 0, 0.3, 0.2);
    k.box(-0.3, 0.2, 0.95, 0.4, 0.06, 0.12, "#66BB6A", 0, -0.3, 0.2);
  },
  /* 15 apple */
  (k) => {
    k.sph(0, 0.3, 0, 0.62, 0.56, 0.62, "#E53935");
    k.sph(0, 0.56, 0, 0.2, 0.06, 0.2, "#C62828");
    k.cyl(0, 0.5, 0, 0.05, 0.2, "#5D4037", 0, 0.2);
    k.sph(0.12, 0.65, 0, 0.22, 0.04, 0.11, "#43A047", 0, 0, 0.4);
    k.sph(-0.17, 0.4, 0.2, 0.12, 0.12, 0.06, "#FFCDD2");
  },
  /* 16 watermelon + a slice */
  (k) => {
    k.sph(-0.15, 0.3, -0.05, 0.8, 0.6, 0.6, "#388E3C");
    for (const a of [-0.8, 0, 0.8]) k.sph(-0.15, 0.3, -0.05, 0.82, 0.62, 0.1, "#1B5E20", a);
    const HALF: [number, number][] = [[-0.4, 0], [0.4, 0], [0.34, 0.2], [0.2, 0.34], [0, 0.4], [-0.2, 0.34], [-0.34, 0.2]];
    k.prism(HALF, 0.45, 0, 0.4, 0.1, "#43A047", 0, 0, 0, 1.12);
    k.prism(HALF, 0.45, 0, 0.4, 0.13, "#EF5350");
    for (const [x, y] of [[-0.14, 0.14], [0, 0.22], [0.14, 0.14], [-0.05, 0.07], [0.07, 0.06]] as [number, number][]) k.box(0.45 + x, y, 0.47, 0.035, 0.06, 0.01, "#212121");
  },
  /* 17 fox (sitting) */
  (k) => {
    const O = "#F57C00";
    const W = "#FFFFFF";
    k.sph(0, 0.5, -0.05, 0.62, 0.85, 0.62, O, -0.15);
    k.sph(0, 0.55, 0.15, 0.42, 0.6, 0.35, W);
    k.sph(0, 1.12, 0.1, 0.58, 0.5, 0.52, O);
    k.cone(0, 1.02, 0.3, 0.26, 0.35, W, Math.PI / 2);
    k.sph(0, 1.03, 0.65, 0.09, 0.08, 0.08, "#212121");
    for (const s of [-1, 1]) {
      k.sph(s * 0.15, 1.02, 0.27, 0.25, 0.2, 0.2, W);
      k.sph(s * 0.14, 1.2, 0.33, 0.08, 0.11, 0.06, "#212121");
      k.cone(s * 0.18, 1.3, 0.05, 0.22, 0.36, O, 0, -s * 0.25);
      k.cone(s * 0.18, 1.33, 0.1, 0.12, 0.24, "#4E342E", 0, -s * 0.25);
      k.box(s * 0.15, 0.22, 0.25, 0.12, 0.44, 0.12, "#4E342E");
      k.sph(s * 0.27, 0.1, 0, 0.2, 0.16, 0.4, O);
    }
    k.sph(0.42, 0.22, -0.25, 0.32, 0.3, 0.85, O, 0, 0.9);
    k.sph(0.75, 0.22, 0.02, 0.22, 0.22, 0.25, W);
  },
  /* 18 star with a smile */
  (k) => {
    const R = 0.9;
    const r = 0.38;
    const P = (a: number, d: number): [number, number] => [Math.cos(a) * d, Math.sin(a) * d];
    const tips = Array.from({ length: 5 }, (_, i) => Math.PI / 2 + (i * Math.PI * 2) / 5);
    k.prism(tips.map((a) => P(a + Math.PI / 5, r)), 0, 0, 0, 0.3, "#FFD23F");
    for (const a of tips) k.prism([P(a - Math.PI / 5, r), P(a, R), P(a + Math.PI / 5, r)], 0, 0, 0, 0.3, "#FFD23F");
    for (const s of [-1, 1]) {
      k.box(s * 0.13, 0.08, 0.16, 0.07, 0.13, 0.02, "#5D4037");
      k.box(s * 0.24, -0.06, 0.155, 0.1, 0.05, 0.01, "#FF8A80");
    }
    k.box(0, -0.1, 0.16, 0.14, 0.035, 0.02, "#5D4037");
  },
  /* 19 happy cloud */
  (k) => {
    const W = "#FFFFFF";
    k.sph(0, 0, 0, 2.0, 1.3, 1.3, W);
    k.sph(-1.0, -0.15, 0, 1.3, 1.0, 1.1, W);
    k.sph(1.0, -0.1, 0, 1.4, 1.05, 1.1, W);
    k.sph(0.3, 0.55, 0, 1.3, 1.1, 1.1, W);
    k.sph(-0.45, 0.45, 0.05, 1.0, 0.9, 0.9, W);
    for (const s of [-1, 1]) {
      k.box(s * 0.3, 0.05, 0.64, 0.1, 0.18, 0.06, "#37474F");
      k.box(s * 0.5, -0.12, 0.6, 0.16, 0.07, 0.05, "#F8BBD0");
    }
    k.box(0, -0.2, 0.63, 0.24, 0.05, 0.05, "#37474F");
  },
  /* 20 pink flower */
  (k) => {
    k.cyl(0, 0, 0, 0.06, 0.8, "#2E7D32");
    k.sph(0.12, 0.35, 0, 0.22, 0.05, 0.11, "#43A047", 0, 0, 0.4);
    for (const [x, z] of ring(5, 0.17)) k.sph(x, 0.85, z, 0.22, 0.06, 0.22, "#F48FB1");
    k.sph(0, 0.88, 0, 0.16, 0.1, 0.16, "#FFEB3B");
  },
  /* 21 train engine (wagon and track are separate) */
  (k) => {
    k.box(0, 0.35, 0, 0.95, 0.2, 1.9, "#37474F");
    k.cyl(0, 0.78, -0.15, 0.8, 1.15, "#E53935", Math.PI / 2);
    k.cyl(0, 0.78, 0.98, 0.7, 0.06, "#424242", Math.PI / 2);
    k.sph(0, 0.95, 1.05, 0.2, 0.2, 0.12, "#FFEB3B");
    k.box(0, 1.0, -0.6, 0.95, 1.1, 0.7, "#1E88E5");
    k.box(0, 1.6, -0.6, 1.1, 0.1, 0.9, "#263238");
    k.cyl(0, 1.1, 0.65, 0.24, 0.5, "#263238");
    k.cyl(0, 1.55, 0.65, 0.36, 0.1, "#263238");
    k.box(0, 0.3, 1.05, 0.8, 0.25, 0.25, "#FFC107", 0.6);
    for (const s of [-1, 1]) {
      k.box(s * 0.48, 1.2, -0.6, 0.02, 0.35, 0.4, "#BBDEFB");
      for (const z of [-0.6, 0.05, 0.65]) {
        k.cyl(s * 0.5 + (s > 0 ? 0.05 : 0.05), 0.3, z, 0.5, 0.1, "#212121", 0, Math.PI / 2);
        k.cyl(s * 0.52 + 0.05, 0.3, z, 0.2, 0.1, "#FFC107", 0, Math.PI / 2);
      }
    }
  },
  /* 22 owl */
  (k) => {
    k.sph(0, 0.55, 0, 0.8, 1.0, 0.72, "#8D6E63");
    k.sph(0, 0.48, 0.18, 0.55, 0.72, 0.42, "#D7CCC8");
    for (const s of [-1, 1]) {
      k.cyl(s * 0.18, 0.78, 0.26, 0.34, 0.08, "#FFFFFF", Math.PI / 2);
      k.cyl(s * 0.18, 0.78, 0.33, 0.18, 0.04, "#FFB300", Math.PI / 2);
      k.cyl(s * 0.18, 0.78, 0.36, 0.09, 0.03, "#111111", Math.PI / 2);
      k.cone(s * 0.24, 0.98, 0, 0.16, 0.3, "#6D4C41", 0, -s * 0.35);
      k.sph(s * 0.38, 0.5, -0.02, 0.2, 0.62, 0.48, "#6D4C41");
      k.box(s * 0.13, 0.04, 0.2, 0.16, 0.06, 0.14, "#FFA000");
    }
    k.cone(0, 0.72, 0.36, 0.12, 0.18, "#FFA000", Math.PI);
  },
  /* 23 phone on a stand */
  (k) => {
    k.box(0, 0.06, -0.08, 0.5, 0.12, 0.3, "#90A4AE");
    k.box(0, 0.6, 0, 0.52, 1.0, 0.07, "#212121");
    k.box(0, 0.62, 0.036, 0.45, 0.8, 0.01, "#29B6F6");
    const C = ["#EF5350", "#66BB6A", "#FFCA28", "#AB47BC", "#FF7043", "#26C6DA", "#EC407A", "#9CCC65", "#5C6BC0"];
    for (let i = 0; i < 9; i++) k.box(-0.13 + (i % 3) * 0.13, 0.88 - Math.floor(i / 3) * 0.15, 0.043, 0.09, 0.09, 0.01, C[i]);
    k.box(0, 1.05, 0.036, 0.12, 0.02, 0.01, "#555555");
    k.sph(0, 0.17, 0.036, 0.08, 0.08, 0.02, "#424242");
  },
  /* 24 birthday cake */
  (k) => {
    k.cyl(0, 0, 0, 1.1, 0.05, "#FFFFFF");
    k.cyl(0, 0.05, 0, 0.9, 0.35, "#F8BBD0");
    k.cyl(0, 0.38, 0, 0.94, 0.06, "#FFFFFF");
    k.cyl(0, 0.4, 0, 0.6, 0.28, "#F48FB1");
    k.cyl(0, 0.66, 0, 0.64, 0.05, "#FFFFFF");
    for (const [x, z] of ring(6, 0.38, 0.3)) k.sph(x, 0.46, z, 0.1, 0.1, 0.1, "#E53935");
    const CC = ["#42A5F5", "#66BB6A", "#FFCA28"];
    ring(3, 0.15).forEach(([x, z], i) => {
      k.cyl(x, 0.7, z, 0.06, 0.25, CC[i]);
      k.sph(x, 1.0, z, 0.08, 0.13, 0.08, "#FF9800");
    });
  },
  /* 25 eggs in a nest */
  (k) => {
    k.cyl(0, 0, 0, 0.95, 0.14, "#8D6E63");
    for (const [x, z] of ring(10, 0.43)) k.sph(x, 0.14, z, 0.22, 0.14, 0.22, "#795548");
    k.sph(-0.13, 0.3, 0.03, 0.26, 0.36, 0.26, "#FFF8E1", 0, 0, 0.3);
    k.sph(0.13, 0.3, -0.05, 0.26, 0.36, 0.26, "#FFF8E1", 0, 0, -0.3);
    k.sph(0, 0.28, 0.17, 0.26, 0.36, 0.26, "#FFFDE7", 0.4);
  },
  /* 26 shirt on a clothesline */
  (k) => {
    const G = "#26A69A";
    for (const s of [-1, 1]) {
      k.cyl(s * 1.8, 0, 0, 0.12, 2.3, "#8D6E63");
      k.box(s * 0.55, 1.88, 0, 0.45, 0.3, 0.06, G, 0, 0, -s * 0.45);
      k.box(s * 0.3, 2.12, 0.04, 0.05, 0.14, 0.05, "#FFCA28");
    }
    k.box(0, 2.15, 0, 3.6, 0.025, 0.025, "#ECEFF1");
    k.box(0, 1.6, 0, 0.8, 0.95, 0.06, G);
    k.box(0, 2.05, 0.03, 0.32, 0.08, 0.03, "#FFFFFF");
    for (const y of [1.85, 1.6, 1.35]) k.box(0, y, 0.035, 0.05, 0.05, 0.01, "#FFFFFF");
    k.box(0.22, 1.8, 0.035, 0.16, 0.16, 0.01, "#00897B");
  },
  /* 27 fork on a plate */
  (k) => {
    const S = "#B0BEC5";
    k.cyl(0, 0, 0, 0.75, 0.03, "#ECEFF1");
    k.cyl(0, 0.03, 0, 0.95, 0.03, "#FFFFFF");
    k.box(0, 0.08, -0.2, 0.1, 0.04, 0.55, S);
    k.sph(0, 0.08, -0.48, 0.14, 0.05, 0.12, S);
    k.box(0, 0.08, 0.12, 0.16, 0.04, 0.12, S);
    k.box(0, 0.08, 0.22, 0.3, 0.04, 0.1, S);
    for (const x of [-0.12, -0.04, 0.04, 0.12]) k.box(x, 0.08, 0.38, 0.045, 0.04, 0.25, S);
  },
];
/* moving parts */
const PART_FNS = {
  cover: (k: Kit) => {
    k.box(0.4, 0.02, 0, 0.8, 0.04, 0.6, "#E53935");
    k.box(0.4, 0.045, 0, 0.4, 0.01, 0.25, "#FFD23F");
    k.box(0.38, -0.02, 0, 0.74, 0.02, 0.56, "#FFF8E1");
    for (let i = 0; i < 5; i++) k.box(0.36, -0.032, -0.18 + i * 0.09, 0.55, 0.006, 0.025, "#90A4AE");
  },
  leg: (k: Kit) => {
    k.box(0, -0.45, 0, 0.26, 0.9, 0.28, HORSE);
    k.box(0, -0.95, 0, 0.3, 0.12, 0.32, "#3E2723");
  },
  wing: (k: Kit) => {
    k.sph(0.22, 0, 0, 0.44, 0.04, 0.3, "#E3F2FD");
  },
  wagon: (k: Kit) => {
    k.box(0, 0.35, 0, 0.9, 0.2, 1.3, "#37474F");
    k.box(0, 0.85, 0, 0.9, 0.8, 1.2, "#FFC107");
    k.box(0, 1.28, 0, 0.95, 0.08, 1.25, "#FF8F00");
    for (const s of [-1, 1]) {
      k.box(s * 0.46, 0.9, 0, 0.02, 0.3, 0.6, "#FF7043");
      for (const z of [-0.4, 0.4]) k.cyl(s * 0.5 + 0.05, 0.3, z, 0.45, 0.1, "#212121", 0, Math.PI / 2);
    }
  },
  track: (k: Kit) => {
    const R = TRACK[2];
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      k.box(R * Math.sin(a), 0.03, R * Math.cos(a), 1.1, 0.06, 0.2, "#8D6E63", 0, a - Math.PI / 2);
      for (const d of [-0.35, 0.35]) k.box((R + d) * Math.sin(a + Math.PI / n), 0.09, (R + d) * Math.cos(a + Math.PI / n), (2 * Math.PI * (R + d)) / n + 0.05, 0.08, 0.08, "#90A4AE", 0, a + Math.PI / n);
    }
  },
};
const MODEL_DATA: number[][] = MODEL_FNS.map((f) => model(f));
const FLOATING = [18, 19];
/* bounding box of each model (for album pictures and the parkour trophies) */
const BOUNDS: { lo: V3; hi: V3 }[] = MODEL_DATA.map((d, i) => {
  const lo: V3 = [1e9, 1e9, 1e9];
  const hi: V3 = [-1e9, -1e9, -1e9];
  for (let v = 0; v < d.length; v += 9)
    for (let a = 0; a < 3; a++) {
      lo[a] = Math.min(lo[a], d[v + a]);
      hi[a] = Math.max(hi[a], d[v + a]);
    }
  if (FLOATING.indexOf(i) < 0) lo[1] = Math.min(lo[1], 0);
  return { lo, hi };
});

function buildSky(): number[] {
  const o: number[] = [];
  addTris(o, PBOX, place(0, -30, -60, 0, 500, 1, 500), hx("#3FA9E0"));
  for (let q = 0; q < 14; q++) {
    const x = (q % 2 ? 1 : -1) * (14 + (q % 5) * 6);
    const z = 10 - q * 12;
    for (let j = 0; j < 3; j++) addTris(o, PBOX, place(x + j * 2.4, -8 + (q % 4) * 5 + (j % 2), z, 0, 4 - j, 1.5, 3), hx("#FFFFFF"));
  }
  return o;
}

const VS_M = "attribute vec3 aP;attribute vec3 aN;attribute vec3 aC;uniform mat4 uVP;uniform mat4 uM;uniform vec3 uT;uniform vec3 uE;varying vec3 vC;varying float vF;void main(){vec4 w=uM*vec4(aP,1.0);vec3 n=normalize((uM*vec4(aN,0.0)).xyz);float l=max(dot(n,normalize(vec3(0.4,0.85,0.3))),0.0);vC=aC*uT*(0.52+0.6*l);vF=clamp((distance(w.xyz,uE)-45.0)/80.0,0.0,0.85);gl_Position=uVP*w;}";
const FS_M = "precision mediump float;varying vec3 vC;varying float vF;uniform vec3 uF;uniform float uA;void main(){gl_FragColor=vec4(mix(vC,uF,vF),uA);}";
const VS_S = "attribute vec2 aQ;uniform mat4 uVP;uniform vec3 uP;uniform vec2 uS;uniform vec3 uR;varying vec2 vU;void main(){vec3 w=uP+uR*(aQ.x*uS.x)+vec3(0.0,aQ.y*uS.y,0.0);vU=vec2(aQ.x+0.5,0.5-aQ.y);gl_Position=uVP*vec4(w,1.0);}";
const FS_S = "precision mediump float;varying vec2 vU;uniform sampler2D uX;uniform float uA;void main(){vec4 c=texture2D(uX,vU);if(c.a<0.08)discard;gl_FragColor=vec4(c.rgb,c.a*uA);}";

function mkProg(gl: WebGLRenderingContext, vs: string, fs: string): WebGLProgram | null {
  const sh = (type: number, src: string): WebGLShader | null => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const v = sh(gl.VERTEX_SHADER, vs);
  const f = sh(gl.FRAGMENT_SHADER, fs);
  const p = gl.createProgram();
  if (!v || !f || !p) return null;
  gl.attachShader(p, v);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
}

/* ---------- sound: tiny WebAudio blips ---------- */
class Sfx {
  ctx: AudioContext | null = null;
  muted = false;
  init(): void {
    try {
      if (this.ctx) {
        if (this.ctx.state === "suspended") void this.ctx.resume();
        return;
      }
      const W = window as unknown as { webkitAudioContext?: typeof AudioContext };
      const Ctor = window.AudioContext || W.webkitAudioContext;
      if (Ctor) this.ctx = new Ctor();
    } catch (err) {
      this.ctx = null;
    }
  }
  tone(f: number, d: number, type: OscillatorType, v: number, f2 = 0, delay = 0): void {
    const c = this.ctx;
    if (!c || this.muted) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    g.gain.setValueAtTime(v, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + d);
    o.connect(g);
    g.connect(c.destination);
    o.start(t0);
    o.stop(t0 + d + 0.03);
  }
  coin(): void {
    this.tone(880, 0.12, "triangle", 0.22);
    this.tone(1320, 0.2, "triangle", 0.2, 0, 0.09);
  }
  wrong(): void {
    this.tone(260, 0.28, "sine", 0.2, 170);
  }
  jump(): void {
    this.tone(320, 0.16, "square", 0.05, 640);
  }
  win(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.35, "triangle", 0.18, 0, i * 0.11));
  }
  crumble(): void {
    const c = this.ctx;
    if (!c || this.muted) return;
    const len = Math.floor(c.sampleRate * 0.35);
    const b = c.createBuffer(1, len, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource();
    s.buffer = b;
    const g = c.createGain();
    g.gain.value = 0.22;
    s.connect(g);
    g.connect(c.destination);
    s.start();
  }
}

/* ---------- the game ---------- */
type Overlay = "intro" | "none" | "menu" | "celebrate" | "portal" | "courseWin";
type Hud = { mode: "world" | "course"; wi: number; got: number; hint: boolean; practice: boolean; course: number; cw: number[]; rows: number; msg: string; mk: number; running: boolean; runBtn: boolean };
type Cb = { save: (s: Save) => void; hud: (h: Partial<Hud>) => void; overlay: (o: Overlay, n: number) => void };
type Api = {
  input: { jx: number; jy: number };
  jump: () => void;
  cam: (dx: number, dy?: number) => void;
  pause: (b: boolean) => void;
  audio: () => void;
  cont: () => void;
  enterCourse: (k: number) => void;
  closePortal: () => void;
  exitCourse: () => void;
  setRide: (b: boolean) => void;
  setMute: (b: boolean) => void;
  equip: (i: number) => void;
  load: (p: { done: number[]; troph: number[]; cos: number[] }) => void;
  reset: () => void;
  destroy: () => void;
  look: (i: number) => void;
  thumbs: () => string[];
  perf: () => { ms: number; calls: number; frames: number };
  setRun: (b: boolean) => void;
  setJoyRun: (b: boolean) => void;
  dbg: () => { x: number; z: number; y: number; run: boolean; ride: boolean; mute: boolean; mode: string; show: { i: number; look: boolean; sent: boolean } | null; paused: boolean; camYaw: number; pitchOff: number; tgt: number[] };
  dbgComplete: () => void;
  clearInput: () => void;
  setNavEl: (el: HTMLDivElement | null) => void;
  resume: () => void;
  goHome: () => void;
  cheatAll: () => void;
  dbgWin: () => void;
  dbgPortal: (k: number) => void;
};
type Coin = CoinSpec & { got: boolean; cool: number; shake: number };
type Plat = PSpec & { cx: number; px: number; crumble: number; dead: boolean; fall: number };
type Run = { k: number; words: number[]; plats: Plat[]; rows: number; done: number; cp: number };
type Look = { shirt: V3; pants: V3; arm: V3; skin: V3 };
const PLAT_COL = ["#FF9E7D", "#7EE0C3", "#A5B4FF", "#F8A5C2"].map(hx);
const PORTAL_COL = ["#2EC27E", "#3B82F6", "#A855F7", "#F97316"];
const PLAYER: Look = { shirt: hx("#3B82F6"), pants: hx("#1F2937"), arm: hx("#F2C9A0"), skin: hx("#F2C9A0") };
const NPC: Look = { shirt: hx("#FAFAFA"), pants: hx("#F0F0F0"), arm: hx("#FAFAFA"), skin: hx("#D9A47C") };
const ARD = "٠١٢٣٤٥٦٧٨٩";
const ar = (n: number): string => String(n).replace(/\d/g, (d: string) => ARD.charAt(Number(d)));

function createGame(canvas: HTMLCanvasElement, init: Save, cb: Cb): Api | null {
  const gl0 = (canvas.getContext("webgl", { antialias: true, alpha: false }) || canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
  if (!gl0) return null;
  const gl: WebGLRenderingContext = gl0;
  const pm = mkProg(gl, VS_M, FS_M);
  const ps = mkProg(gl, VS_S, FS_S);
  if (!pm || !ps) return null;
  const am = { p: gl.getAttribLocation(pm, "aP"), n: gl.getAttribLocation(pm, "aN"), c: gl.getAttribLocation(pm, "aC") };
  const um = { vp: gl.getUniformLocation(pm, "uVP"), m: gl.getUniformLocation(pm, "uM"), t: gl.getUniformLocation(pm, "uT"), e: gl.getUniformLocation(pm, "uE"), f: gl.getUniformLocation(pm, "uF"), a: gl.getUniformLocation(pm, "uA") };
  const as = gl.getAttribLocation(ps, "aQ");
  const us = { vp: gl.getUniformLocation(ps, "uVP"), p: gl.getUniformLocation(ps, "uP"), s: gl.getUniformLocation(ps, "uS"), r: gl.getUniformLocation(ps, "uR"), x: gl.getUniformLocation(ps, "uX"), a: gl.getUniformLocation(ps, "uA") };
  const upload = (data: number[]): Mesh => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return { b, n: data.length / 9 };
  };
  const unit = (pr: Prim): Mesh => {
    const d: number[] = [];
    addTris(d, pr, I4(), [1, 1, 1]);
    return upload(d);
  };
  const BOX = unit(PBOX);
  const CYL = unit(PCYL);
  const CONE = unit(PCONE);
  const SPH = unit(PSPH);
  const DISK = unit(PCYL16);
  const WORLD = upload(buildWorld());
  const SKY = upload(buildSky());
  const MESH: Mesh[] = MODEL_DATA.map((d) => upload(d));
  const PART = {
    cover: upload(model(PART_FNS.cover)),
    leg: upload(model(PART_FNS.leg)),
    wing: upload(model(PART_FNS.wing)),
    wagon: upload(model(PART_FNS.wagon)),
    track: upload(model(PART_FNS.track)),
  };
  const quadB = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadB);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5]), gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  /* textures drawn with the 2D canvas (handles Arabic shaping and colour emoji) */
  const texCache = new Map<string, WebGLTexture | null>();
  const getTex = (key: string, paint: (c: CanvasRenderingContext2D) => void, tw = 128, th = 128): WebGLTexture | null => {
    const hit = texCache.get(key);
    if (hit !== undefined) return hit;
    const cv = document.createElement("canvas");
    cv.width = tw;
    cv.height = th;
    const c = cv.getContext("2d");
    let tex: WebGLTexture | null = null;
    if (c) {
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.direction = "rtl";
      paint(c);
      tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    texCache.set(key, tex);
    return tex;
  };
  const AF = '"Noto Naskh Arabic","Noto Sans Arabic","Geeza Pro",Tahoma,sans-serif';
  const EF = '"Noto Color Emoji","Apple Color Emoji","Segoe UI Emoji",sans-serif';
  const emojiT = (e: string) =>
    getTex("e" + e, (c: CanvasRenderingContext2D) => {
      c.font = "96px " + EF;
      c.fillText(e, 64, 70);
    });
  const coinT = (l: string) =>
    getTex("c" + l, (c: CanvasRenderingContext2D) => {
      const g = c.createRadialGradient(50, 46, 8, 64, 64, 60);
      g.addColorStop(0, "#FFF6C8");
      g.addColorStop(0.6, "#FFD23F");
      g.addColorStop(1, "#F4A100");
      c.fillStyle = g;
      c.beginPath();
      c.arc(64, 64, 58, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 7;
      c.strokeStyle = "#B7791F";
      c.stroke();
      c.fillStyle = "#4A2C00";
      c.font = "bold 78px " + AF;
      c.fillText(l, 64, 66);
    });
  const tileT = (l: string, k: number) =>
    getTex("t" + l + k, (c: CanvasRenderingContext2D) => {
      c.fillStyle = "#FFFFFF";
      c.beginPath();
      c.moveTo(24, 6);
      c.arcTo(122, 6, 122, 122, 22);
      c.arcTo(122, 122, 6, 122, 22);
      c.arcTo(6, 122, 6, 6, 22);
      c.arcTo(6, 6, 122, 6, 22);
      c.fill();
      c.lineWidth = 8;
      c.strokeStyle = ["#E0603A", "#2FB38C", "#5A6FE0", "#D9558C"][k % 4];
      c.stroke();
      c.fillStyle = "#23223A";
      c.font = "bold 80px " + AF;
      c.fillText(l, 64, 66);
    });
  /* wide pill label, e.g. the requirement floating over a locked parkour portal */
  const pillT = (text: string, bg: string) =>
    getTex(
      "p" + text + bg,
      (c: CanvasRenderingContext2D) => {
        c.fillStyle = bg;
        c.beginPath();
        c.moveTo(60, 8);
        c.lineTo(452, 8);
        c.arc(452, 64, 56, -Math.PI / 2, Math.PI / 2);
        c.lineTo(60, 120);
        c.arc(60, 64, 56, Math.PI / 2, -Math.PI / 2);
        c.closePath();
        c.fill();
        c.lineWidth = 8;
        c.strokeStyle = "#FFFFFF";
        c.stroke();
        c.fillStyle = "#FFFFFF";
        c.font = "bold 52px " + AF + "," + EF;
        c.fillText(text, 256, 68);
      },
      512,
      128,
    );
  const arrowT = () =>
    getTex("navArrow", (c: CanvasRenderingContext2D) => {
      c.fillStyle = "#FFD23F";
      c.strokeStyle = "#7A4B00";
      c.lineWidth = 8;
      c.beginPath();
      c.moveTo(64, 8);
      c.lineTo(116, 70);
      c.lineTo(86, 70);
      c.lineTo(86, 120);
      c.lineTo(42, 120);
      c.lineTo(42, 70);
      c.lineTo(12, 70);
      c.closePath();
      c.fill();
      c.stroke();
    });
  const labelT = (text: string, bg: string) =>
    getTex("l" + text + bg, (c: CanvasRenderingContext2D) => {
      c.fillStyle = bg;
      c.beginPath();
      c.arc(64, 64, 52, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 6;
      c.strokeStyle = "#FFFFFF";
      c.stroke();
      c.fillStyle = "#FFFFFF";
      c.font = "bold 64px " + AF + "," + EF;
      c.fillText(text, 64, 68);
    });

  /* ---- state ---- */
  let S: Save = cloneSave(init);
  let mode: "world" | "course" = "world";
  let px = 0;
  let py = 0;
  let pz = 4;
  let vy = 0;
  let yaw = Math.PI;
  let kx = 0;
  let kz = 0;
  let coyote = 0;
  let walk = 0;
  let moveAmt = 0;
  let camYaw = 0;
  let tgt: V3 = [0, 1.4, 4];
  let t = 0;
  let paused = true;
  let jumpBuf = 0;
  /* run / sprint */
  let runToggle = false; // touch button or double-tap W
  let wasMoving = false;
  let joyRun = false; // joystick pushed past 90%
  let runOn = false;
  let runBtn = false;
  let wTapT = -9;
  let dustT = 0;
  let dust: { x: number; y: number; z: number; vx: number; vz: number; life: number; max: number }[] = [];
  let inPortal = -1;
  let coins: Coin[] = [];
  let wi = 0;
  let got = 0;
  let wrong = 0;
  let practice = false;
  let run: Run | null = null;
  let ground = -1;
  let mk = 0;
  const ut = new Array<number>(N).fill(-99);
  const keys = new Set<string>();
  const input = { jx: 0, jy: 0 };
  const sfx = new Sfx();
  sfx.muted = S.mute;
  let VP = I4();
  let eye: V3 = [0, 5, 12];
  let camR: V3 = [1, 0, 0];
  let lastDt = 0.016;
  /* unlock show: the camera flies to the new model while it pops in */
  let show: { i: number; t0: number; sent: boolean; look: boolean; conf: boolean } | null = null;
  type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; c: V3; r: number; life: number };
  let bits: Bit[] = [];
  let portalToast = ""; // shown when the player returns to the island after winning a course
  const PORTAL_NAME = ["بَارْكُور ١", "بَارْكُور ٢", "بَارْكُور ٣", "بَارْكُور ٤"];
  const CONF_COL = ["#FFC857", "#7EE0C3", "#A5B4FF", "#FF9E7D", "#F8A5C2", "#E53935"].map(hx);
  let cy = 0;
  let cdist = 9;
  let cpitch = 0.42;
  let pitchOff = 0;
  let bookOpen = 0;
  let perfMs = 0;
  let perfN = 0;
  let calls = 0;
  let lastCalls = 0;
  let thumbCache: string[] | null = null;

  const commit = () => {
    S.ts = Date.now();
    cb.save(cloneSave(S));
  };
  const pushHud = () => cb.hud({ mode, wi, got, hint: wrong >= 2, practice, course: run ? run.k : 0, cw: run ? run.words : [], rows: run ? run.done : 0, running: runOn, runBtn });
  const toast = (msg: string) => cb.hud({ msg, mk: ++mk });

  function startQuest(q: number, g: number) {
    practice = q < 0;
    wi = practice ? Math.floor(Math.random() * N) : q;
    got = practice ? 0 : Math.min(3, g);
    wrong = 0;
    coins = questCoins(wi).map((c) => ({ ...c, got: false, cool: 0, shake: 0 }));
    for (let i = 0; i < got; i++) {
      const c = coins.find((k) => !k.got && k.need === i);
      if (c) c.got = true;
    }
    pushHud();
  }
  function completeQuest() {
    sfx.win();
    input.jx = 0;
    input.jy = 0;
    keys.clear();
    if (S.ride && wi === 2) S.ride = false;
    if (!practice) {
      S.done[wi] = 1;
      ut[wi] = t + 0.6;
      S.quest = nextQuest(S.done);
      S.got = 0;
      commit();
    }
    show = { i: wi, t0: t, sent: false, look: false, conf: false };
    pushHud();
  }
  /* fly the camera to a model for a few seconds (album "show me") */
  function lookAtItem(i: number) {
    if (mode !== "world" || !S.done[i]) return;
    show = { i, t0: t, sent: true, look: true, conf: true };
  }
  function burst(x: number, y: number, z: number) {
    bits = [];
    for (let q = 0; q < 40; q++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 2.5;
      bits.push({ x, y, z, vx: Math.cos(a) * sp, vy: 4 + Math.random() * 4, vz: Math.sin(a) * sp, c: CONF_COL[q % CONF_COL.length], r: Math.random() * 6, life: 2.4 + Math.random() * 0.8 });
    }
  }
  function hitCoin(c: Coin) {
    const w = WORDS[wi];
    const r = collect(w, got, c.letter);
    if (r.ok) {
      c.got = true;
      got = r.got;
      sfx.coin();
      if (!practice) {
        S.got = got;
        commit();
      }
      pushHud();
      if (r.done) completeQuest();
      else toast("أَحْسَنْتَ! ⭐");
      return;
    }
    c.cool = 1.0;
    c.shake = 0.6;
    const dx = px - c.x;
    const dz = pz - c.z;
    const d = Math.hypot(dx, dz) || 1;
    kx = (dx / d) * 8;
    kz = (dz / d) * 8;
    vy = 5;
    wrong++;
    sfx.wrong();
    const need = letterOf(w.units[got]);
    const later = w.units.slice(got + 1).map(letterOf).indexOf(c.letter) >= 0;
    toast(wrong >= 2 ? "ابْحَثْ عَنْ حَرْفِ «" + need + "» ✨" : later ? "هَذَا الْحَرْفُ يَأْتِي بَعْدَ قَلِيلٍ 😉" : "لَيْسَ هَذَا الْحَرْفَ، جَرِّبْ غَيْرَهُ 🙂");
    pushHud();
  }

  function enterCourse(k: number) {
    if (k > 0 && !S.troph[k - 1]) return;
    const c = makeCourse(k, (Date.now() % 1000000) + k * 17);
    run = { k, words: c.words, rows: c.rows, done: 0, cp: 0, plats: c.plats.map((p) => ({ ...p, cx: p.x, px: p.x, crumble: 0, dead: false, fall: 0 })) };
    mode = "course";
    px = 0;
    pz = 0;
    py = 0;
    vy = 0;
    kx = 0;
    kz = 0;
    ground = -1;
    camYaw = 0;
    yaw = Math.PI;
    tgt = [0, 1.4, 0];
    pushHud();
    toast("اقْفِزْ عَلَى الْحَرْفِ الصَّحِيحِ! ⬆️");
  }
  function exitCourse() {
    const k = run ? run.k : 0;
    run = null;
    mode = "world";
    ground = -1;
    const [x, z] = PORTALS[k];
    const d = Math.hypot(x, z);
    px = x - (x / d) * 3.2;
    pz = z - (z / d) * 3.2;
    py = 0;
    vy = 0;
    camYaw = Math.atan2(x, z);
    yaw = Math.atan2(-x, -z);
    tgt = [px, 1.4, pz];
    inPortal = -1;
    pushHud();
    if (portalToast) {
      toast(portalToast);
      portalToast = "";
    }
  }
  function winCourse() {
    if (!run) return;
    paused = true;
    const k = run.k;
    S.troph[k] = 1;
    S.cos[k] = 1;
    S.cos = headFix(S.cos, k);
    commit();
    sfx.win();
    if (k + 1 < PORTALS.length) portalToast = "🎉 فُتِحَتْ بَوَّابَةُ " + PORTAL_NAME[k + 1] + "! 🎉";
    cb.overlay("courseWin", k);
  }
  function respawn() {
    if (!run) return;
    const p = run.plats[run.cp];
    px = p.cx;
    pz = p.z;
    py = p.y + 0.6;
    vy = 0;
    kx = 0;
    kz = 0;
    ground = -1;
    sfx.wrong();
    toast("حَاوِلْ مَرَّةً ثَانِيَةً 💪");
  }
  function onLand(i: number) {
    if (!run) return;
    const R = run;
    const p = R.plats[i];
    /* jumped over a row: go back gently so every letter is stepped on in order */
    if ((p.kind === 1 && p.ok && p.row > R.done) || (p.kind !== 1 && p.row > R.done)) {
      respawn();
      toast("اقْفِزْ عَلَى كُلِّ حَرْفٍ بِالتَّرْتِيبِ 😉");
      return;
    }
    if (p.kind === 1) {
      if (p.ok) {
        if (p.row === R.done) {
          R.done++;
          sfx.coin();
          if (R.done % 4 === 0) {
            const w = WORDS[R.words[R.done / 4 - 1]];
            toast("أَحْسَنْتَ! " + wordText(w) + " " + w.emoji);
          } else toast("صَحِيحٌ! ⭐");
          pushHud();
        }
      } else if (p.crumble === 0 && !p.dead) {
        p.crumble = 0.45;
        sfx.crumble();
        toast("أُوه! لَيْسَ هَذَا الْحَرْفَ 🙂");
      }
    } else if (p.kind === 2) {
      if (R.done >= R.rows) winCourse();
    } else if (p.row <= R.done) R.cp = i;
  }

  function step(dt: number) {
    t += dt;
    let ix = input.jx;
    let iy = input.jy;
    if (keys.has("ArrowLeft") || keys.has("KeyA")) ix -= 1;
    if (keys.has("ArrowRight") || keys.has("KeyD")) ix += 1;
    if (keys.has("ArrowUp") || keys.has("KeyW")) iy -= 1;
    if (keys.has("ArrowDown") || keys.has("KeyS")) iy += 1;
    if (keys.has("KeyQ")) camYaw += dt * 2;
    if (keys.has("KeyC")) camYaw -= dt * 2;
    const il = Math.hypot(ix, iy);
    if (il > 1) {
      ix /= il;
      iy /= il;
    }
    const fx = -Math.sin(camYaw);
    const fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw);
    const rz = -Math.sin(camYaw);
    const mx = rx * ix - fx * iy;
    const mz = rz * ix - fz * iy;
    const mag = Math.hypot(mx, mz);
    const base = mode === "world" && S.ride ? 8.5 : 5.5;
    const moving = mag > 0.08;
    if (!moving && wasMoving) runToggle = false; // running stops when movement stops (a toggle pressed while standing stays armed)
    wasMoving = moving;
    const wantRun = moving && (runToggle || joyRun || keys.has("ShiftLeft") || keys.has("ShiftRight"));
    const btnOn = runToggle || joyRun || keys.has("ShiftLeft") || keys.has("ShiftRight");
    if (wantRun !== runOn || btnOn !== runBtn) {
      runOn = wantRun;
      runBtn = btnOn;
      pushHud();
    }
    const grounded = mode === "world" ? py <= 0.02 : ground >= 0;
    /* in the air a running jump is only ~12% longer, so parkour gaps stay landable */
    const spd = base * (runOn ? (grounded ? RUN_MUL : AIR_RUN_MUL) : 1);
    if (moving) {
      let d = Math.atan2(mx, mz) - yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      yaw += d * Math.min(1, dt * 12);
      walk += dt * (runOn ? 16 : 10) * mag;
    }
    /* dust puffs behind the feet while running on the ground */
    dustT -= dt;
    if (runOn && grounded && dustT <= 0 && dust.length < 10) {
      dustT = 0.14;
      const bx = px - Math.sin(yaw) * 0.45;
      const bz = pz - Math.cos(yaw) * 0.45;
      dust.push({ x: bx, y: py + 0.15, z: bz, vx: -Math.sin(yaw) * 0.8 + (Math.random() - 0.5), vz: -Math.cos(yaw) * 0.8 + (Math.random() - 0.5), life: 0.5, max: 0.5 });
    }
    moveAmt += ((mag > 0.08 ? 1 : 0) - moveAmt) * Math.min(1, dt * 10);
    px += (mx * spd + kx) * dt;
    pz += (mz * spd + kz) * dt;
    const dk = Math.exp(-5 * dt);
    kx *= dk;
    kz *= dk;
    const crumbling = mode === "course" && !!run && ground >= 0 && run.plats[ground].crumble > 0;
    if (jumpBuf > 0) {
      jumpBuf -= dt;
      if (coyote > 0 && !crumbling) {
        vy = 9.2;
        coyote = 0;
        jumpBuf = 0;
        sfx.jump();
      }
    }
    const prevY = py;
    vy = Math.max(-30, vy - 24 * dt);
    py += vy * dt;
    if (mode === "world") worldStep(dt);
    else courseStep(dt, prevY);
  }
  function worldStep(dt: number) {
    for (const [cx, cz, cr] of [...COLLIDERS, ...itemColliders(S.done, S.ride)]) {
      const dx = px - cx;
      const dz = pz - cz;
      const d = Math.hypot(dx, dz);
      const m = cr + 0.35;
      if (d < m && d > 1e-4) {
        px = cx + (dx / d) * m;
        pz = cz + (dz / d) * m;
      }
    }
    const d0 = Math.hypot(px, pz);
    if (d0 > 22.5) {
      px *= 22.5 / d0;
      pz *= 22.5 / d0;
    }
    if (py <= 0) {
      py = 0;
      vy = 0;
      coyote = 0.12;
    } else coyote -= dt;
    for (const c of coins) {
      if (c.cool > 0) c.cool -= dt;
      if (c.shake > 0) c.shake -= dt;
      if (c.got || c.cool > 0) continue;
      if (Math.hypot(px - c.x, pz - c.z) < 1.05 && py < 2.4) {
        hitCoin(c);
        if (paused || show) return;
      }
    }
    let near = -1;
    for (let k = 0; k < PORTALS.length; k++) if (Math.hypot(px - PORTALS[k][0], pz - PORTALS[k][1]) < 1.5) near = k;
    if (near >= 0 && near !== inPortal) {
      inPortal = near;
      paused = true;
      keys.clear();
      cb.overlay("portal", near);
    } else if (near < 0) inPortal = -1;
  }
  function courseStep(dt: number, prevY: number) {
    if (!run) return;
    const R = run;
    for (const p of R.plats) {
      p.px = p.cx;
      p.cx = p.x + (p.amp ? p.amp * Math.sin(t * p.spd + p.ph) : 0);
      if (p.crumble > 0) {
        p.crumble -= dt;
        if (p.crumble <= 0) {
          p.crumble = 0;
          p.dead = true;
        }
      }
      if (p.dead) p.fall += dt;
    }
    if (ground >= 0) px += R.plats[ground].cx - R.plats[ground].px;
    let landed = -1;
    if (vy <= 0)
      for (let i = 0; i < R.plats.length; i++) {
        const p = R.plats[i];
        if (p.dead) continue;
        if (Math.abs(px - p.cx) <= p.w / 2 + 0.25 && Math.abs(pz - p.z) <= p.d / 2 + 0.25 && prevY >= p.y - 0.06 && py <= p.y) {
          landed = i;
          break;
        }
      }
    if (landed >= 0) {
      py = R.plats[landed].y;
      vy = 0;
      coyote = 0.12;
      if (landed !== ground) {
        ground = landed;
        onLand(landed);
      }
    } else {
      ground = -1;
      coyote -= dt;
    }
    if (py < R.plats[R.cp].y - 12) respawn();
  }

  /* ---- drawing ---- */
  const draw = (m: Mesh, M: M4, c: V3, a = 1) => {
    calls++;
    gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
    gl.vertexAttribPointer(am.p, 3, gl.FLOAT, false, 36, 0);
    gl.vertexAttribPointer(am.n, 3, gl.FLOAT, false, 36, 12);
    gl.vertexAttribPointer(am.c, 3, gl.FLOAT, false, 36, 24);
    gl.uniformMatrix4fv(um.m, false, M);
    gl.uniform3f(um.t, c[0], c[1], c[2]);
    gl.uniform1f(um.a, a);
    gl.drawArrays(gl.TRIANGLES, 0, m.n);
  };
  const meshPass = (fog: V3) => {
    gl.useProgram(pm);
    if (as >= 0 && as !== am.p && as !== am.n && as !== am.c) gl.disableVertexAttribArray(as);
    gl.enableVertexAttribArray(am.p);
    gl.enableVertexAttribArray(am.n);
    gl.enableVertexAttribArray(am.c);
    gl.uniformMatrix4fv(um.vp, false, VP);
    gl.uniform3f(um.e, eye[0], eye[1], eye[2]);
    gl.uniform3f(um.f, fog[0], fog[1], fog[2]);
  };
  const spritePass = () => {
    gl.useProgram(ps);
    for (const l of [am.p, am.n, am.c]) if (l >= 0 && l !== as) gl.disableVertexAttribArray(l);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadB);
    gl.enableVertexAttribArray(as);
    gl.vertexAttribPointer(as, 2, gl.FLOAT, false, 8, 0);
    gl.uniformMatrix4fv(us.vp, false, VP);
    gl.uniform3f(us.r, camR[0], camR[1], camR[2]);
    gl.uniform1i(us.x, 0);
    gl.activeTexture(gl.TEXTURE0);
  };
  const sprite = (tex: WebGLTexture | null, x: number, y: number, z: number, w: number, h: number, a = 1) => {
    if (!tex) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform3f(us.p, x, y, z);
    gl.uniform2f(us.s, w, h);
    gl.uniform1f(us.a, a);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };
  const grow = (i: number): number => Math.max(0, Math.min(1, (t - ut[i]) / 1.1));
  const elastic = (g: number): number => (g <= 0 ? 0 : g >= 1 ? 1 : 1 - Math.cos(g * Math.PI * 2.5) * Math.pow(1 - g, 2));

  function drawChar(x: number, y: number, z: number, ry: number, wk: number, amt: number, L: Look, cos: number[], sit = false, lean = 0) {
    const B = Cm(T(x, y, z), Ry(ry), Rx(lean));
    const sw = Math.sin(wk) * (lean > 0 ? 1.0 : 0.7) * amt;
    const P = (m: M4, c: V3, mesh: Mesh = BOX) => draw(mesh, mul(B, m), c);
    P(Cm(T(-0.22, 0.8, 0), sit ? Cm(Rz(-0.55), Rx(-0.6)) : Rx(sw), T(0, -0.4, 0), Sc(0.38, 0.8, 0.42)), L.pants);
    P(Cm(T(0.22, 0.8, 0), sit ? Cm(Rz(0.55), Rx(-0.6)) : Rx(-sw), T(0, -0.4, 0), Sc(0.38, 0.8, 0.42)), L.pants);
    P(Cm(T(0, 1.25, 0), Sc(0.92, 0.9, 0.5)), L.shirt);
    P(Cm(T(-0.6, 1.62, 0), Rx(sit ? -0.9 : -sw), T(0, -0.37, 0), Sc(0.28, 0.78, 0.32)), L.arm);
    P(Cm(T(0.6, 1.62, 0), Rx(sit ? -0.9 : sw), T(0, -0.37, 0), Sc(0.28, 0.78, 0.32)), L.arm);
    P(Cm(T(0, 2.02, 0), Sc(0.62, 0.6, 0.6)), L.skin);
    P(Cm(T(-0.13, 2.07, 0.305), Sc(0.09, 0.13, 0.02)), [0.1, 0.1, 0.15]);
    P(Cm(T(0.13, 2.07, 0.305), Sc(0.09, 0.13, 0.02)), [0.1, 0.1, 0.15]);
    P(Cm(T(0, 1.9, 0.305), Sc(0.22, 0.05, 0.02)), [0.6, 0.2, 0.2]);
    if (cos[1]) P(Cm(T(0, 1.65, -0.28), Rx(0.15 + 0.3 * amt), T(0, -0.52, 0), Sc(0.86, 1.04, 0.06)), hx("#8E24AA"));
    if (cos[0]) {
      P(Cm(T(0, 2.37, 0), Sc(0.66, 0.16, 0.66)), hx("#E53935"));
      P(Cm(T(0, 2.33, 0.4), Sc(0.62, 0.06, 0.34)), hx("#E53935"));
    }
    if (cos[2]) {
      const wh = hx("#FFFFFF");
      P(Cm(T(0, 2.37, -0.02), Sc(0.7, 0.14, 0.7)), wh);
      P(Cm(T(0, 2.0, -0.33), Sc(0.72, 0.78, 0.08)), wh);
      P(Cm(T(-0.345, 2.05, -0.06), Sc(0.07, 0.62, 0.6)), wh);
      P(Cm(T(0.345, 2.05, -0.06), Sc(0.07, 0.62, 0.6)), wh);
      P(Cm(T(0, 2.46, 0), Sc(0.62, 0.08, 0.62)), [0.08, 0.08, 0.08]);
    }
    if (cos[3]) {
      const gd = hx("#FFC107");
      P(Cm(T(0, 2.32, 0), Sc(0.6, 0.24, 0.6)), gd, CYL);
      for (let j = 0; j < 5; j++) {
        const a = (j / 5) * Math.PI * 2;
        P(Cm(T(Math.cos(a) * 0.24, 2.55, Math.sin(a) * 0.24), Sc(0.14, 0.22, 0.14)), gd, CONE);
      }
    }
  }

  function resize() {
    const cw = canvas.clientWidth || 1;
    const ch = canvas.clientHeight || 1;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (cw * ch * dpr * dpr > 1800000) dpr = Math.sqrt(1800000 / (cw * ch));
    const w = Math.max(1, Math.round(cw * dpr));
    const h = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  const WHITE: V3 = [1, 1, 1];
  const tm = (a: V3, b: V3): V3 => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
  /* one model; B = where it stands; a/amt = walking phase for the horse's legs */
  function drawModel(i: number, B: M4, tt: number, tint: V3, a = 0, amt = 0) {
    draw(MESH[i], B, tint);
    if (i === 0) draw(PART.cover, Cm(B, T(-0.4, 0.18, 0), Rz(bookOpen * (Math.PI - 0.15))), tint);
    else if (i === 2) {
      const sw = Math.sin(a) * (runOn ? 0.95 : 0.6) * amt;
      const LEGS: [number, number, number][] = [[-0.3, 0.75, 1], [0.3, 0.75, -1], [-0.3, -0.75, -1], [0.3, -0.75, 1]];
      for (const [lx, lz, s] of LEGS) draw(PART.leg, Cm(B, T(lx, 1.0, lz), Rx(sw * s)), tint);
    } else if (i === 8) {
      const dark = tm(tint, [0.15, 0.15, 0.2]);
      draw(BOX, Cm(B, T(0, 3.9, 0.99), Rz(-tt * 0.9), T(0, 0.27, 0), Sc(0.07, 0.54, 0.03)), dark);
      draw(BOX, Cm(B, T(0, 3.9, 1.0), Rz(-tt * 0.075), T(0, 0.17, 0), Sc(0.1, 0.34, 0.03)), dark);
      draw(SPH, Cm(B, T(0, 3.9, 1.02), Sc(0.12, 0.12, 0.05)), tm(tint, hx("#C0392B")));
    } else if (i === 9) {
      const f = Math.sin(tt * 40) * 0.6;
      draw(PART.wing, Cm(B, T(0.12, 0.26, -0.02), Rz(0.3 + f)), tint, 0.85);
      draw(PART.wing, Cm(B, T(-0.12, 0.26, -0.02), Sc(-1, 1, 1), Rz(0.3 + f)), tint, 0.85);
    }
  }
  /* a model scaled to fit a given size (parkour trophies) */
  function drawFit(i: number, x: number, y: number, z: number, size: number, rot: number) {
    const b = BOUNDS[i];
    const s = size / Math.max(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]);
    drawModel(i, Cm(T(x, y - b.lo[1] * s, z), Ry(rot), Sc(s, s, s), T(-(b.lo[0] + b.hi[0]) / 2, 0, -(b.lo[2] + b.hi[2]) / 2)), t, WHITE);
  }
  /* every unlocked model in its place, with small cheap animations */
  function drawItems() {
    const near = Math.hypot(px + 3.4, pz + 6.6) < 4.2 || (!!show && show.i === 0);
    bookOpen += ((near ? 1 : 0) - bookOpen) * Math.min(1, lastDt * 3);
    for (let i = 0; i < N; i++) {
      if (!S.done[i]) continue;
      const g = elastic(grow(i));
      if (g <= 0.01) continue;
      const it = ITEMS[i];
      const [x0, y0, z0, w0] = it.at[0];
      if (i === 2) {
        if (!S.ride) drawModel(2, place(x0, y0, z0, w0 + Math.sin(t * 0.5) * 0.12, g, g, g), t, WHITE, t * 1.5, 0.15);
      } else if (i === 3) {
        const ang = t * 0.55;
        const hop = Math.abs(Math.sin(t * 5));
        const rs = 1.4 * g;
        drawModel(3, place(CARROTS[0] + Math.sin(ang) * 2.1, hop * 0.55, CARROTS[1] + Math.cos(ang) * 2.1, Math.atan2(Math.cos(ang), -Math.sin(ang)), rs, rs * (0.9 + 0.15 * hop), rs), t, WHITE);
      } else if (i === 5) {
        const a1 = t * 0.8;
        const fs = 1.6 * g;
        drawModel(5, place(x0 + Math.sin(a1) * 1.4, 0.06, z0 + Math.cos(a1) * 1.4, Math.atan2(Math.cos(a1), -Math.sin(a1)), fs, fs, fs), t, WHITE);
        const u = (t * 0.33) % 1;
        if (u < 0.4) {
          const v = u / 0.4;
          const s = -1.5 + 3 * v;
          drawModel(5, Cm(T(x0 + Math.sin(1) * s, -0.3 + Math.sin(Math.PI * v) * 1.6, z0 + Math.cos(1) * s), Ry(1), Rx(-0.9 * Math.cos(Math.PI * v)), Sc(fs, fs, fs)), t, WHITE);
        }
      } else if (i === 9) {
        const ang = t * 0.9;
        const s = 1.4 * g;
        drawModel(9, place(GARDEN[0] + Math.sin(ang) * 2.2, 1.7 + Math.sin(t * 3) * 0.25, GARDEN[1] + Math.cos(ang) * 2.2, Math.atan2(Math.cos(ang), -Math.sin(ang)), s, s, s), t, WHITE);
      } else if (i === 10 || i === 17 || i === 22) {
        const sway = i === 10 ? Math.sin(t * 0.4) * 0.12 : i === 17 ? Math.sin(t * 0.8) * 0.2 : Math.sin(t * 0.7) * 0.4;
        drawModel(i, place(x0, y0, z0, w0 + sway, g, g, g), t, WHITE);
      } else if (i === 18) {
        drawModel(18, Cm(T(x0, y0 + Math.sin(t * 1.5) * 0.25, z0), Ry(t * 0.8), Sc(g, g, g)), t, WHITE);
      } else if (i === 19) {
        const cx = x0 + Math.sin(t * 0.3) * 0.8;
        drawModel(19, place(cx, y0 + Math.sin(t * 0.9) * 0.15, z0, w0, g, g, g), t, WHITE);
        if (g > 0.98)
          for (let q = 0; q < 6; q++) {
            const u = (t * 0.9 + q / 6) % 1;
            draw(BOX, place(cx - 1.0 + (q % 3) * 1.0, y0 - 0.6 - u * 5.2, z0 - 0.3 + (q > 2 ? 0.6 : 0), 0, 0.07, 0.22, 0.07), hx("#4FC3F7"));
          }
      } else if (i === 21) {
        draw(PART.track, place(TRACK[0], 0, TRACK[1], 0, g, 1, g), WHITE);
        for (const [off, eng] of [[0, true], [-0.72, false]] as [number, boolean][]) {
          const th = t * 0.45 + off;
          const B = place(TRACK[0] + Math.sin(th) * TRACK[2] * g, 0, TRACK[1] + Math.cos(th) * TRACK[2] * g, Math.atan2(Math.cos(th), -Math.sin(th)), g, g, g);
          if (eng) drawModel(21, B, t, WHITE);
          else draw(PART.wagon, B, WHITE);
        }
      } else for (const [x, y, z, w, s] of it.at) drawModel(i, place(x, y, z, w, s * g, s * g, s * g), t, WHITE);
    }
  }
  /* album pictures: each model rendered once by this same renderer (colour + dark silhouette) */
  function makeThumbs(): string[] {
    if (thumbCache) return thumbCache;
    const SZ = 160;
    const fb = gl.createFramebuffer();
    const tex = gl.createTexture();
    const rb = gl.createRenderbuffer();
    const cv = document.createElement("canvas");
    cv.width = SZ;
    cv.height = SZ;
    const c2 = cv.getContext("2d");
    if (!fb || !tex || !rb || !c2) return [];
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SZ, SZ, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SZ, SZ);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    const pix = new Uint8Array(SZ * SZ * 4);
    const img = c2.createImageData(SZ, SZ);
    const keepVP = VP;
    const keepEye = eye;
    const keepBook = bookOpen;
    bookOpen = 0.6;
    const out: string[] = [];
    for (let pass = 0; pass < 2; pass++)
      for (let i = 0; i < N; i++) {
        gl.viewport(0, 0, SZ, SZ);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const b = BOUNDS[i];
        const c: V3 = [(b.lo[0] + b.hi[0]) / 2, (b.lo[1] + b.hi[1]) / 2, (b.lo[2] + b.hi[2]) / 2];
        const r = 0.5 * Math.hypot(b.hi[0] - b.lo[0], b.hi[1] - b.lo[1], b.hi[2] - b.lo[2]);
        const d = (r / Math.sin(0.4)) * 0.95;
        const ya = 0.55;
        const pi = 0.38;
        eye = [c[0] + Math.sin(ya) * Math.cos(pi) * d, c[1] + Math.sin(pi) * d, c[2] + Math.cos(ya) * Math.cos(pi) * d];
        VP = mul(persp(0.8, 1, 0.05, 200), lookAt(eye, c));
        meshPass([1, 1, 1]);
        drawModel(i, I4(), 1.3, pass ? [0, 0, 0] : WHITE, 0, 0);
        gl.readPixels(0, 0, SZ, SZ, gl.RGBA, gl.UNSIGNED_BYTE, pix);
        for (let y = 0; y < SZ; y++) img.data.set(pix.subarray((SZ - 1 - y) * SZ * 4, (SZ - y) * SZ * 4), y * SZ * 4);
        c2.putImageData(img, 0, 0);
        out.push(cv.toDataURL("image/png"));
      }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteFramebuffer(fb);
    gl.deleteTexture(tex);
    gl.deleteRenderbuffer(rb);
    VP = keepVP;
    eye = keepEye;
    bookOpen = keepBook;
    thumbCache = out;
    return out;
  }

  /* screen-edge arrow pointing to the nearest open parkour portal */
  let navEl: HTMLDivElement | null = null;
  function updateNav() {
    const el = navEl;
    if (!el) return;
    const hide = () => {
      if (el.style.display !== "none") el.style.display = "none";
    };
    if (mode !== "world" || show) return hide();
    let best = -1;
    let bd = 1e9;
    PORTALS.forEach(([x, z], k) => {
      if (!(k === 0 || S.troph[k - 1])) return;
      const d = Math.hypot(px - x, pz - z);
      if (d < bd) {
        bd = d;
        best = k;
      }
    });
    if (best < 0 || bd < 7) return hide();
    const [x, z] = PORTALS[best];
    const m = VP;
    const cx = m[0] * x + m[4] * 2.2 + m[8] * z + m[12];
    const cyw = m[1] * x + m[5] * 2.2 + m[9] * z + m[13];
    const cw = m[3] * x + m[7] * 2.2 + m[11] * z + m[15];
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    let sx = cx / cw;
    let sy = -cyw / cw;
    if (cw <= 0) {
      sx = -sx;
      sy = -sy;
      const l = Math.hypot(sx, sy) || 1;
      sx = (sx / l) * 4;
      sy = (sy / l) * 4;
    }
    const pad = 0.2;
    const inside = Math.abs(sx) < 1 - pad && Math.abs(sy) < 1 - pad;
    if (inside) return hide();
    const sc = Math.min((1 - pad) / Math.max(1e-6, Math.abs(sx)), (1 - pad) / Math.max(1e-6, Math.abs(sy)));
    sx *= sc;
    sy *= sc;
    const lxp = ((sx + 1) / 2) * W;
    const lyp = ((sy + 1) / 2) * H;
    const ang = (Math.atan2(sx * (W / H), -sy) * 180) / Math.PI;
    el.style.display = "flex";
    el.style.transform = "translate(" + Math.round(lxp) + "px," + Math.round(lyp) + "px) translate(-50%,-50%)";
    const a = el.firstElementChild as HTMLElement | null;
    if (a) a.style.transform = "rotate(" + Math.round(ang) + "deg)";
    const lab = el.lastElementChild as HTMLElement | null;
    if (lab) {
      const txt = "🌀 " + PORTAL_NAME[best] + " · " + ar(Math.round(bd)) + " م";
      if (lab.textContent !== txt) lab.textContent = txt;
    }
  }
  function render() {
    resize();
    gl.viewport(0, 0, canvas.width, canvas.height);
    const fog: V3 = mode === "world" ? [0.56, 0.83, 0.97] : [0.66, 0.82, 1.0];
    gl.clearColor(fog[0], fog[1], fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const ride = mode === "world" && S.ride;
    let want: V3 = [px, py + (ride ? 2.2 : 1.4), pz];
    let wYaw = camYaw;
    let wDist = mode === "world" ? (ride ? 10 : 9) : 9.5;
    let wPitch = (mode === "world" ? 0.42 : 0.5) + pitchOff;
    const framing = !!show && mode === "world";
    if (show && framing) {
      const it = ITEMS[show.i];
      want = [it.focus[0], it.focus[1], it.focus[2]];
      wYaw = it.vy;
      wDist = it.fd;
      wPitch = 0.36;
    }
    const k = 1 - Math.exp(-(framing ? 3 : 8) * lastDt);
    tgt = [tgt[0] + (want[0] - tgt[0]) * k, tgt[1] + (want[1] - tgt[1]) * k, tgt[2] + (want[2] - tgt[2]) * k];
    let dYaw = wYaw - cy;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    const k2 = 1 - Math.exp(-(framing ? 3 : 14) * lastDt);
    cy += dYaw * k2;
    cdist += (wDist - cdist) * k2;
    cpitch += (wPitch - cpitch) * k2;
    eye = [tgt[0] + Math.sin(cy) * Math.cos(cpitch) * cdist, tgt[1] + Math.sin(cpitch) * cdist, tgt[2] + Math.cos(cy) * Math.cos(cpitch) * cdist];
    VP = mul(persp(0.95, canvas.width / canvas.height, 0.2, 420), lookAt(eye, tgt));
    camR = [Math.cos(cy), 0, -Math.sin(cy)];

    meshPass(fog);
    let shadowY = mode === "world" ? 0.04 : -999;
    if (mode === "world") {
      draw(WORLD, I4(), [1, 1, 1]);
      drawChar(1.8, 0, -3.2, Math.sin(t * 0.7) * 0.4, 0, 0, NPC, [0, 0, 1, 0]);
      drawItems();
      if (show && !show.conf && t - show.t0 > 0.6) {
        show.conf = true;
        const f = ITEMS[show.i].focus;
        burst(f[0], f[1] + 0.4, f[2]);
      }
      bits = bits.filter((b) => (b.life -= lastDt) > 0);
      for (const b of bits) {
        b.vy -= 9 * lastDt;
        b.x += b.vx * lastDt;
        b.y += b.vy * lastDt;
        b.z += b.vz * lastDt;
        b.r += lastDt * 8;
        draw(BOX, Cm(T(b.x, b.y, b.z), Ry(b.r), Rx(b.r * 0.7), Sc(0.16, 0.16, 0.03)), b.c);
      }
    } else if (run) {
      draw(SKY, I4(), [1, 1, 1]);
      const gold = hx("#FFD23F");
      const strip = hx("#90A4C8");
      for (const p of run.plats) {
        if (p.dead && p.fall > 1.6) continue;
        const yo = p.dead ? -p.fall * p.fall * 9 : 0;
        const sh = p.crumble > 0 ? Math.sin(t * 70) * 0.09 : 0;
        const col = p.kind === 1 ? PLAT_COL[Math.round(p.x / 2.9 + 2) % 4] : p.kind === 2 ? hx("#2EC27E") : p.kind === 3 ? gold : strip;
        draw(BOX, place(p.cx + sh, p.y - 0.3 + yo, p.z, 0, p.w, 0.6, p.d), p.crumble > 0 ? [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7] : col, p.dead ? Math.max(0, 1 - p.fall / 1.6) : 1);
        if (p.kind === 2) {
          draw(CYL, place(p.cx + 1.4, p.y, p.z, 0, 0.14, 3.2, 0.14), [1, 1, 1]);
          draw(BOX, place(p.cx + 1.85, p.y + 2.8, p.z, 0, 0.9, 0.6, 0.06), hx("#E53935"));
        }
      }
      for (const p of run.plats) if (!p.dead && (p.kind !== 1 || true) && p.z < pz + 1 && pz - p.z < 60 && Math.abs(p.y - py) < 3 && Math.abs(px - p.cx) <= p.w / 2 + 0.3 && Math.abs(pz - p.z) <= p.d / 2 + 0.3 && p.y <= py + 0.05) shadowY = Math.max(shadowY, p.y + 0.03);
    }
    if (mode === "course" && run) for (const p of run.plats) if (p.kind === 3 && run.done >= p.row) drawFit(run.words[p.row / 4 - 1], p.cx - 2.3, p.y, p.z, 1.6, t * 0.8);
    if (mode === "world" && S.ride) {
      const bob = Math.abs(Math.sin(walk)) * (runOn ? 0.14 : 0.08) * moveAmt;
      drawModel(2, place(px, py + bob, pz, yaw, 1, 1, 1), t, WHITE, walk, moveAmt);
      drawChar(px, py + 1.12 + bob, pz - 0.05 * Math.cos(yaw), yaw, walk, 0, PLAYER, S.cos, true);
    } else drawChar(px, py, pz, yaw, walk, moveAmt, PLAYER, S.cos, false, runOn ? 0.2 * moveAmt : 0);

    // soft shadows and coin glows (transparent, no depth write)
    gl.depthMask(false);
    if (shadowY > -900) draw(DISK, place(px, shadowY, pz, 0, 0.95, 0.02, 0.95), [0, 0, 0], 0.28);
    if (mode === "world") {
      draw(DISK, place(1.8, 0.04, -3.2, 0, 0.9, 0.02, 0.9), [0, 0, 0], 0.22);
      for (const c of coins) if (!c.got) draw(DISK, place(c.x, 0.05, c.z, 0, 1.2, 0.02, 1.2), hx("#FFD23F"), 0.4);
    }
    if (dust.length > 0) {
      dust = dust.filter((d) => (d.life -= lastDt) > 0);
      for (const d of dust) {
        d.x += d.vx * lastDt;
        d.z += d.vz * lastDt;
        d.y += 0.5 * lastDt;
        const k = d.life / d.max;
        const sz = 0.2 + (1 - k) * 0.4;
        draw(SPH, Cm(T(d.x, d.y, d.z), Sc(sz, sz * 0.8, sz)), [0.95, 0.9, 0.8], 0.6 * k);
      }
    }
    gl.depthMask(true);

    spritePass();
    if (mode === "world") {
      const w = WORDS[wi];
      const need = got < 4 ? letterOf(w.units[got]) : "";
      sprite(emojiT(w.emoji), 0, 3.5 + Math.sin(t * 2) * 0.12, -3, 1.6, 1.6);
      for (const c of coins) {
        if (c.got) continue;
        const big = wrong >= 2 && c.letter === need ? 1.4 + Math.sin(t * 8) * 0.12 : 1.15;
        const sx = c.shake > 0 ? Math.sin(t * 60) * 0.12 : 0;
        sprite(coinT(c.letter), c.x + sx, 1.2 + Math.sin(t * 2.4 + c.x) * 0.15, c.z, big * (0.86 + 0.14 * Math.cos(t * 3 + c.z)), big);
      }
      /* a small "?" marks where each locked model will appear */
      for (let i = 0; i < N; i++) {
        if (S.done[i] && !(show && show.i === i && grow(i) <= 0)) continue;
        const f = ITEMS[i].focus;
        const sz = ITEMS[i].fd < 4 ? 0.42 : 0.75;
        sprite(labelT("؟", "#B0A99F"), f[0], f[1] + (ITEMS[i].fd < 4 ? 0.1 : 0), f[2], sz, sz, 0.75);
      }
      PORTALS.forEach(([x, z], k) => {
        const open = k === 0 || !!S.troph[k - 1];
        sprite(labelT(open ? (S.troph[k] ? "🏆" : ar(k + 1)) : "🔒", PORTAL_COL[k]), x, 1.9, z, 1.5, 1.5);
        if (!open) sprite(pillT("🔒 أَنْهِ " + PORTAL_NAME[k - 1] + " لِتَفْتَحَ", "#3A3550"), x, 0.95, z, 4.4, 1.1);
      });
      updateNav();
    } else if (run) {
      for (const p of run.plats) {
        if (p.kind === 1 && !(p.dead && p.fall > 0.5)) sprite(tileT(p.letter, Math.round(p.x / 2.9 + 2)), p.cx, p.y + 1.25 - (p.dead ? p.fall * p.fall * 9 : 0), p.z, 1.35, 1.35);
        if (p.kind === 2) sprite(emojiT("🏆"), p.cx, p.y + 1.6 + Math.sin(t * 2) * 0.15, p.z, 1.6, 1.6);
      }
    }
  }

  /* ---- loop + input ---- */
  let raf = 0;
  let last = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    lastDt = dt;
    if (show) {
      if (!show.sent && t - show.t0 > 2.6) {
        show.sent = true;
        cb.overlay("celebrate", show.i);
      }
      if (show.look && t - show.t0 > 3.4) show = null;
    }
    if (!paused && !show) step(dt);
    else t += dt;
    calls = 0;
    const r0 = performance.now();
    render();
    perfMs += performance.now() - r0;
    perfN++;
    lastCalls = calls;
  };
  const kd = (e: KeyboardEvent) => {
    keys.add(e.code);
    if (e.code === "AltLeft" || e.code === "AltRight") e.preventDefault();
    if ((e.code === "KeyW" || e.code === "ArrowUp") && !e.repeat) {
      if (t - wTapT < 0.32) runToggle = true; // double-tap W = run until movement stops
      wTapT = t;
    }
    if (e.code === "Escape" && document.pointerLockElement) {
      try {
        document.exitPointerLock();
      } catch (err) {
        /* ignore */
      }
    }
    if (e.code === "Space") {
      jumpBuf = 0.15;
      e.preventDefault();
    }
    if (e.code === "KeyF" && !e.repeat) {
      try {
        if (document.fullscreenElement) void Promise.resolve(document.exitFullscreen()).catch(() => undefined);
        else void Promise.resolve(document.documentElement.requestFullscreen()).catch(() => undefined);
      } catch (err) {
        /* fullscreen not available here */
      }
    }
  };
  const ku = (e: KeyboardEvent) => {
    keys.delete(e.code);
  };
  const clearInput = () => {
    keys.clear();
    input.jx = 0;
    input.jy = 0;
    joyRun = false;
    jumpBuf = 0;
  };
  const blur = () => clearInput();
  const onVis = () => {
    if (document.hidden) clearInput();
  };
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("keydown", kd);
  window.addEventListener("keyup", ku);
  window.addEventListener("blur", blur);
  startQuest(S.quest, S.got);
  raf = requestAnimationFrame(frame);

  /* put the camera right behind the player (used after menus and respawn) */
  function recenterCam() {
    camYaw = yaw + Math.PI;
    pitchOff = 0;
    cy = camYaw;
    cpitch = mode === "world" ? 0.42 : 0.5;
    const ride = mode === "world" && S.ride;
    tgt = [px, py + (ride ? 2.2 : 1.4), pz];
    cdist = mode === "world" ? (ride ? 10 : 9) : 9.5;
  }
  /* end a leftover unlock showcase / album look; start the next quest if its celebration was skipped */
  function endShow() {
    if (show && !show.look) startQuest(S.quest, 0);
    show = null;
  }
  /* «ارجع للبيت»: back to the spawn point in front of the house, on the island */
  function goHome() {
    endShow();
    if (mode === "course") {
      run = null;
      mode = "world";
    }
    px = 0;
    py = 0;
    pz = 4;
    vy = 0;
    kx = 0;
    kz = 0;
    yaw = Math.PI;
    ground = -1;
    inPortal = -1;
    clearInput();
    recenterCam();
    pushHud();
  }
  /* parent cheat: everything done */
  function cheatAll() {
    endShow();
    bits = [];
    S.done = S.done.map(() => 1);
    S.troph = S.troph.map(() => 1);
    S.quest = -1;
    S.got = 0;
    ut.fill(t - 5);
    if (mode === "course") {
      run = null;
      mode = "world";
    }
    startQuest(-1, 0);
    commit();
    pushHud();
  }

  return {
    input,
    jump: () => {
      jumpBuf = 0.15;
    },
    cam: (dx: number, dy = 0) => {
      camYaw -= dx * 0.008;
      pitchOff = Math.max(-0.24, Math.min(0.55, pitchOff + dy * 0.004));
    },
    pause: (b: boolean) => {
      paused = b;
      if (b) clearInput();
    },
    audio: () => sfx.init(),
    cont: () => {
      show = null;
      startQuest(S.quest, 0);
      paused = false;
    },
    look: (i: number) => lookAtItem(i),
    thumbs: () => makeThumbs(),
    perf: () => {
      const r = { ms: perfN ? perfMs / perfN : 0, calls: lastCalls, frames: perfN };
      perfMs = 0;
      perfN = 0;
      return r;
    },
    enterCourse: (k: number) => {
      enterCourse(k);
      paused = false;
    },
    closePortal: () => {
      paused = false;
    },
    exitCourse: () => {
      exitCourse();
      paused = false;
    },
    setRide: (b: boolean) => {
      S.ride = b && !!S.done[2];
      commit();
    },
    setMute: (b: boolean) => {
      S.mute = b;
      sfx.muted = b;
      commit();
    },
    equip: (i: number) => {
      if (!S.troph[i]) return;
      const c = S.cos.slice();
      c[i] = c[i] ? 0 : 1;
      S.cos = headFix(c, c[i] ? i : -1);
      commit();
    },
    load: (p: { done: number[]; troph: number[]; cos: number[] }) => {
      S.done = S.done.map((v, i) => (v || p.done[i] ? 1 : 0));
      S.troph = S.troph.map((v, i) => (v || p.troph[i] ? 1 : 0));
      S.cos = headFix(p.cos.map((c, i) => (S.troph[i] ? c : 0)), -1);
      S.quest = nextQuest(S.done);
      S.got = 0;
      S.ride = S.ride && !!S.done[2];
      startQuest(S.quest, 0);
      commit();
    },
    reset: () => {
      show = null;
      bits = [];
      const m = S.mute;
      S = emptySave();
      S.mute = m;
      ut.fill(-99);
      run = null;
      mode = "world";
      px = 0;
      py = 0;
      pz = 4;
      vy = 0;
      camYaw = 0;
      yaw = Math.PI;
      startQuest(0, 0);
      commit();
    },
    setRun: (b: boolean) => {
      runToggle = b;
    },
    setJoyRun: (b: boolean) => {
      joyRun = b;
    },
    dbg: () => ({ x: px, z: pz, y: py, run: runOn, ride: S.ride, mute: S.mute, mode, show: show ? { i: show.i, look: show.look, sent: show.sent } : null, paused, camYaw, pitchOff, tgt: [tgt[0], tgt[1], tgt[2]] }),
    dbgComplete: () => completeQuest(),
    resume: () => {
      endShow();
      clearInput();
      recenterCam();
    },
    goHome: () => goHome(),
    cheatAll: () => cheatAll(),
    dbgWin: () => winCourse(),
    dbgPortal: (k: number) => {
      const [x, z] = PORTALS[k];
      const d = Math.hypot(x, z);
      px = x - (x / d) * 3.5;
      pz = z - (z / d) * 3.5;
    },
    clearInput: () => clearInput(),
    setNavEl: (el: HTMLDivElement | null) => {
      navEl = el;
    },
    destroy: () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
      window.removeEventListener("blur", blur);
      document.removeEventListener("visibilitychange", onVis);
      if (sfx.ctx) void sfx.ctx.close();
    },
  };
}

/* ---------- React shell: HUD, controls, menus ---------- */
function useView(): { w: number; h: number } {
  const [v, setV] = useState({ w: 1024, h: 600 });
  useEffect(() => {
    const read = () => setV({ w: window.innerWidth, h: window.innerHeight });
    read();
    window.addEventListener("resize", read);
    window.addEventListener("orientationchange", read);
    return () => {
      window.removeEventListener("resize", read);
      window.removeEventListener("orientationchange", read);
    };
  }, []);
  return v;
}

const INK = "#23223A";
const COURSE_NAME = ["بَارْكُور ١ 🟢", "بَارْكُور ٢ 🔵", "بَارْكُور ٣ 🟣", "بَارْكُور ٤ 🟠"];
const COURSE_DESC = ["حَرْفَانِ فِي كُلِّ صَفٍّ، كَلِمَتَانِ", "ثَلَاثَةُ حُرُوفٍ فِي كُلِّ صَفٍّ", "مَنَصَّاتٌ تَتَحَرَّكُ وَتَصْعَدُ", "أَرْبَعَةُ حُرُوفٍ وَكُلُّهَا تَتَحَرَّكُ 🔥"];
const COSTUME = ["قُبَّعَةٌ حَمْرَاءُ 🧢", "عَبَاءَةُ الْبَطَلِ 🦸", "غُتْرَةٌ وَعِقَالٌ 🤍", "تَاجٌ ذَهَبِيٌّ 👑"];
const BACKEND_AR: Record<string, string> = { localStorage: "ذَاكِرَةُ الْمُتَصَفِّحِ", cookie: "الْكُوكِيز", "window.name": "ذَاكِرَةُ الصَّفْحَةِ (مُؤَقَّتَةٌ)" };
/* the author can paste a progress code here to restore progress even if the browser keeps nothing */
const BAKED = "";
const CSS = `
.sw-btn{transition:transform .08s;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;touch-action:none}
.sw-btn:active{transform:scale(.93)}
@keyframes swPop{0%{transform:scale(.4);opacity:0}70%{transform:scale(1.12);opacity:1}100%{transform:scale(1)}}
@keyframes swFall{0%{transform:translateY(-30px) rotate(0)}100%{transform:translateY(110vh) rotate(720deg)}}
@keyframes swBob{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
html,body,#root,#root *{-webkit-touch-callout:none}
.sw-pop{animation:swPop .45s ease-out both}
.sw-bob{animation:swBob 1.2s ease-in-out infinite}
.sw-fall{position:absolute;top:-20px;border-radius:3px;animation:swFall linear infinite}
`;

export default function App() {
  const theme = useGrokTheme();
  const view = useView();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<Api | null>(null);
  const joyId = useRef(-1);
  const joyC = useRef({ x: 0, y: 0 });
  const camId = useRef(-1);
  const camX = useRef(0);
  const codeRef = useRef<HTMLInputElement>(null);
  const [bs] = useState<Backend[]>(() => makeBackends(window));
  const [init] = useState<Save>(() => {
    const s = loadBest(bs);
    if (s) return s;
    const e = emptySave();
    const b = BAKED ? parseCode(BAKED) : null;
    if (b) {
      e.done = b.done;
      e.troph = b.troph;
      e.cos = b.cos;
      e.quest = nextQuest(b.done);
    }
    return e;
  });
  const [save, setSave] = useState<Save>(init);
  const [wrote, setWrote] = useState<Wrote[]>([]);
  const [hud, setHud] = useState<Hud>({ mode: "world", wi: Math.max(0, init.quest), got: init.got, hint: false, practice: init.quest < 0, course: 0, cw: [], rows: 0, msg: "", mk: 0, running: false, runBtn: false });
  const [ov, setOv] = useState<{ kind: Overlay; n: number }>({ kind: "intro", n: 0 });
  const [tab, setTab] = useState<"album" | "cos" | "parent">("album");
  const [noGL, setNoGL] = useState(false);
  const [rotOk, setRotOk] = useState(false);
  const [guard, setGuard] = useState<"" | "cheat" | "reset">("");
  const [guardAns, setGuardAns] = useState("");
  const [guardErr, setGuardErr] = useState(false);
  const [parentMsg, setParentMsg] = useState("");
  const [codeIn, setCodeIn] = useState("");
  const [codeMsg, setCodeMsg] = useState("");
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [desk, setDesk] = useState(false);
  const [locked, setLocked] = useState(false);
  const [lockFail, setLockFail] = useState(false);
  const lockedRef = useRef(false);
  const desktop = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: fine)").matches && window.matchMedia("(hover: hover)").matches;
  useEffect(() => {
    if (ov.kind !== "menu" || thumbs.length > 0) return;
    const a = apiRef.current;
    if (a) setThumbs(a.thumbs());
  }, [ov.kind]);

  useEffect(() => {
    setWrote(saveAll(bs, { ...save, ts: save.ts || Date.now() }));
  }, [save]);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return undefined;
    const api = createGame(c, init, {
      save: (s: Save) => setSave(s),
      hud: (h: Partial<Hud>) => setHud((o) => ({ ...o, ...h })),
      overlay: (k: Overlay, n: number) => setOv({ kind: k, n }),
    });
    if (!api) {
      setNoGL(true);
      return undefined;
    }
    apiRef.current = api;
    (window as unknown as { __swApi?: Api }).__swApi = api;
    return () => {
      api.destroy();
      apiRef.current = null;
    };
  }, []);
  useEffect(() => {
    setDesk(desktop());
    const inField = (t: EventTarget | null) => t instanceof Element && !!t.closest("input, textarea");
    const noMenu = (e: Event) => {
      if (!inField(e.target)) e.preventDefault();
    };
    const noSelect = (e: Event) => {
      if (!inField(e.target)) e.preventDefault();
    };
    const noDrag = (e: Event) => e.preventDefault();
    const noMiddle = (e: MouseEvent) => {
      if (e.button === 1) e.preventDefault(); // no autoscroll
    };
    const opts: AddEventListenerOptions = { capture: true };
    document.addEventListener("contextmenu", noMenu, opts);
    document.addEventListener("selectstart", noSelect, opts);
    document.addEventListener("dragstart", noDrag, opts);
    document.addEventListener("mousedown", noMiddle, opts);
    document.addEventListener("auxclick", noMiddle, opts);
    return () => {
      document.removeEventListener("contextmenu", noMenu, opts);
      document.removeEventListener("selectstart", noSelect, opts);
      document.removeEventListener("dragstart", noDrag, opts);
      document.removeEventListener("mousedown", noMiddle, opts);
      document.removeEventListener("auxclick", noMiddle, opts);
    };
  }, []);
  const isLocked = () => !!document.pointerLockElement && document.pointerLockElement === canvasRef.current;
  const lockPtr = () => {
    if (!desktop() || isLocked()) return;
    const c = canvasRef.current;
    if (!c || typeof c.requestPointerLock !== "function") {
      setLockFail(true);
      return;
    }
    const isPromise = (r: unknown): r is Promise<void> => !!r && typeof (r as Promise<void>).then === "function";
    const plain = () => {
      try {
        const r = c.requestPointerLock() as unknown;
        if (isPromise(r)) r.then(() => undefined, () => lockRejected());
      } catch (err) {
        lockRejected();
      }
    };
    try {
      const r = c.requestPointerLock({ unadjustedMovement: true } as PointerLockOptions) as unknown;
      if (isPromise(r)) {
        r.then(() => undefined, (err: unknown) => {
          if (err instanceof DOMException && err.name === "NotSupportedError") plain();
          else lockRejected();
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "NotSupportedError") plain();
      else lockRejected();
    }
  };
  const lockRejected = () => {
    if (isLocked()) return;
    setLockFail(true);
  };
  const suppressPause = useRef(false);
  const unlockPtr = (quiet = false) => {
    if (quiet && document.pointerLockElement) suppressPause.current = true;
    try {
      if (document.pointerLockElement) document.exitPointerLock();
    } catch (err) {
      /* ignore */
    }
  };
  useEffect(() => {
    const onChange = () => {
      const now = isLocked();
      const was = lockedRef.current;
      lockedRef.current = now;
      setLocked(now);
      if (now) {
        setLockFail(false);
      }
      if (was && !now) {
        const a = apiRef.current;
        if (a) a.clearInput();
        const quiet = suppressPause.current;
        suppressPause.current = false;
        if (!quiet) setOv((o) => (o.kind === "none" ? { kind: "menu", n: 0 } : o));
      }
    };

    const onMove = (e: MouseEvent) => {
      if (!lockedRef.current) return;
      const a = apiRef.current;
      if (a) a.cam(e.movementX, e.movementY);
    };
    document.addEventListener("pointerlockchange", onChange);
    document.addEventListener("mousemove", onMove);
    return () => {
      document.removeEventListener("pointerlockchange", onChange);
      document.removeEventListener("mousemove", onMove);
    };
  }, []);
  const ovRef = useRef(ov);
  ovRef.current = ov;
  const saveRef = useRef(save);
  saveRef.current = save;
  const hudRef = useRef(hud);
  hudRef.current = hud;
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const code = e.code;
      if (code === "Tab") e.preventDefault(); // keep focus inside the game
      if (e.repeat) return;
      const tgt = e.target as HTMLElement | null;
      if (tgt && (tgt.tagName === "INPUT" || tgt.tagName === "TEXTAREA")) return;
      const o = ovRef.current.kind;
      const a = apiRef.current;
      if (code === "AltLeft" || code === "AltRight") {
        e.preventDefault();
        unlockPtr(true); // free the mouse for the HUD buttons, no pause menu
        return;
      }
      if (code === "Tab") {
        unlockPtr(true);
        if (o === "none") {
          setTab("album");
          setOv({ kind: "menu", n: 0 });
        } else if (o === "menu") setOv({ kind: "none", n: 0 });
        else if (o === "celebrate") {
          setTab("album");
          setOv({ kind: "menu", n: 0 });
        }
        return;
      }
      if (code === "KeyM") {
        unlockPtr(true);
        if (o === "none") {
          setTab("album");
          setOv({ kind: "menu", n: 0 });
        } else if (o === "menu") setOv({ kind: "none", n: 0 });
        else if (o === "celebrate") {
          setTab("album");
          setOv({ kind: "menu", n: 0 });
        }
        return;
      }
      if (e.ctrlKey && e.shiftKey && code === "KeyU") {
        e.preventDefault();
        unlockPtr(true);
        setGuard("cheat");
        setGuardAns("");
        setGuardErr(false);
        return;
      }
      if (o === "celebrate" && a && (code === "Space" || code === "Enter")) {
        a.cont();
        a.resume();
        setOv({ kind: "none", n: 0 });
        return;
      }
      if (o === "menu" && a && code === "KeyH") {
        a.goHome();
        a.resume();
        setOv({ kind: "none", n: 0 });
        lockPtr();
        return;
      }
      if (o !== "none" || !a) return;
      if (code === "KeyH") {
        a.goHome();
        a.resume();
        return;
      }
      if (code === "KeyE") {
        // ride / dismount the horse, or leave a parkour course
        if (hudRef.current.mode === "course") a.exitCourse();
        else if (saveRef.current.done[2]) a.setRide(!saveRef.current.ride);
      } else if (code === "KeyN") {
        a.audio();
        a.setMute(!saveRef.current.mute);
      } else if (code === "KeyR") {
        a.setRun(!hudRef.current.runBtn);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const portrait = view.h > view.w * 1.05 && !rotOk;
  useEffect(() => {
    if (apiRef.current) apiRef.current.pause(ov.kind !== "none" || portrait);
  }, [ov.kind, portrait]);
  /* back to play after a menu / celebration: drop any leftover showcase and put the camera behind the player */
  const prevOv = useRef(ov.kind);
  useEffect(() => {
    const was = prevOv.current;
    prevOv.current = ov.kind;
    if (ov.kind === "none" && (was === "menu" || was === "celebrate" || was === "courseWin")) {
      const a = apiRef.current;
      if (a) a.resume();
    }
  }, [ov.kind]);
  useEffect(() => {
    if (!hud.msg) return undefined;
    const id = setTimeout(() => setHud((o) => ({ ...o, msg: "" })), 2600);
    return () => clearTimeout(id);
  }, [hud.mk]);

  const api = () => apiRef.current;
  const persistOk = wrote.some((w) => (w.name === "localStorage" || w.name === "cookie") && w.ok);
  const code = makeCode(save);
  const doneN = save.done.reduce((a, b) => a + b, 0);
  const trophN = save.troph.reduce((a, b) => a + b, 0);
  const short = view.h < 680;
  const font = theme.font.family;

  /* joystick + jump + camera drag */
  const R = short ? 58 : 70;
  const joyDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      /* optional */
    }
    joyId.current = e.pointerId;
    const r = e.currentTarget.getBoundingClientRect();
    joyC.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    joyMove(e);
  };
  const joyMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyId.current) return;
    let dx = e.clientX - joyC.current.x;
    let dy = e.clientY - joyC.current.y;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx * R) / d;
      dy = (dy * R) / d;
    }
    const a = api();
    if (a) {
      a.input.jx = dx / R;
      a.input.jy = dy / R;
      a.setJoyRun(Math.hypot(dx, dy) / R > 0.9);
    }
    if (knobRef.current) knobRef.current.style.transform = "translate(" + dx + "px," + dy + "px)";
  };
  const joyUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joyId.current) return;
    joyId.current = -1;
    const a = api();
    if (a) {
      a.input.jx = 0;
      a.input.jy = 0;
      a.setJoyRun(false);
    }
    if (knobRef.current) knobRef.current.style.transform = "translate(0px,0px)";
  };
  const camDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) {
      e.preventDefault();
      return;
    }
    if (e.pointerType === "mouse" && desktop() && ov.kind === "none") {
      if (lockedRef.current) {
        const a = api();
        if (a) a.jump();
        return;
      }
      lockPtr(); // if the browser refuses (e.g. embedded frame), drag-to-look below still works
    }
    if (camId.current >= 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      /* optional */
    }
    camId.current = e.pointerId;
    camX.current = e.clientX;
  };
  const camMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (lockedRef.current || e.pointerId !== camId.current) return;
    const a = api();
    if (a) a.cam(e.clientX - camX.current);
    camX.current = e.clientX;
  };
  const camUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerId === camId.current) camId.current = -1;
  };

  const copyCode = () => {
    const ok = () => setCodeMsg("تَمَّ النَّسْخُ ✅");
    const manual = () => {
      try {
        if (codeRef.current) codeRef.current.select();
        setCodeMsg(document.execCommand("copy") ? "تَمَّ النَّسْخُ ✅" : "اضْغَطْ مُطَوَّلًا عَلَى الرَّمْزِ ثُمَّ انْسَخْهُ");
      } catch (err) {
        setCodeMsg("اضْغَطْ مُطَوَّلًا عَلَى الرَّمْزِ ثُمَّ انْسَخْهُ");
      }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(ok, manual);
      else manual();
    } catch (err) {
      manual();
    }
  };
  const openGuard = (g: "cheat" | "reset") => {
    unlockPtr(true);
    setGuard(g);
    setGuardAns("");
    setGuardErr(false);
  };
  const guardOk = () => {
    const v = guardAns.trim().replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
    if (v !== "19") {
      setGuardErr(true);
      return;
    }
    const a = api();
    if (guard === "cheat") {
      if (a) a.cheatAll();
      setParentMsg("🎉 تَمَّ فَتْحُ كُلِّ شَيْءٍ: ٢٨ كَلِمَةً وَ٤ بَارْكُور وَالْمَلَابِسُ ✅");
    } else if (guard === "reset") {
      if (a) a.reset();
      setParentMsg("🗑️ تَمَّ مَسْحُ التَّقَدُّمِ");
    }
    setGuard("");
    setGuardAns("");
  };
  const importCode = () => {
    const p = parseCode(codeIn);
    const a = api();
    if (!p || !a) {
      setCodeMsg("الرَّمْزُ غَيْرُ صَحِيحٍ، تَأَكَّدْ مِنْهُ ❌");
      return;
    }
    a.load(p);
    setCodeIn("");
    setCodeMsg("تَمَّتِ الِاسْتِعَادَةُ ✅");
  };

  /* styles */
  const card: CSSProperties = { background: "rgba(255,255,255,0.94)", color: INK, borderRadius: 22, boxShadow: "0 6px 18px rgba(0,0,0,0.18)" };
  const round = (size: number, bg: string): CSSProperties => ({ width: size, height: size, borderRadius: "50%", border: "4px solid rgba(255,255,255,0.9)", background: bg, color: INK, fontSize: size * 0.42, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 5px 0 rgba(0,0,0,0.25)", cursor: "pointer", pointerEvents: "auto", fontFamily: "inherit", padding: 0, lineHeight: 1 });
  const keyTag = (k: string) =>
    desk ? (
      <span style={{ position: "absolute", top: -8, left: -6, background: "#23223A", color: "#fff", borderRadius: 8, padding: "0 6px", fontSize: 13, fontWeight: 800, lineHeight: "20px", border: "2px solid #fff", pointerEvents: "none", direction: "ltr" }}>{k}</span>
    ) : null;
  const btn = (bg: string, fg = INK): CSSProperties => ({ minHeight: 60, padding: "0 22px", borderRadius: 20, border: "3px solid rgba(0,0,0,0.12)", background: bg, color: fg, fontSize: 24, fontWeight: 800, fontFamily: "inherit", cursor: "pointer", boxShadow: "0 5px 0 rgba(0,0,0,0.2)", lineHeight: 1.5 });
  const inputStyle: CSSProperties = { flex: "1 1 240px", minHeight: 50, fontSize: 20, padding: "0 12px", borderRadius: 14, border: "2px solid #9E9E9E", background: "#FFFFFF", color: INK, fontFamily: "monospace", direction: "ltr", textAlign: "center", boxSizing: "border-box" };

  /* quest / course word card */
  let cardWord: Word = WORDS[Math.max(0, Math.min(N - 1, hud.wi))];
  let cardGot = hud.got;
  let cardSub = hud.practice ? "تَدْرِيبٌ 🌟" : "الْمُهِمَّةُ " + ar(doneN + 1) + " مِنْ " + ar(N);
  if (hud.mode === "course" && hud.cw.length > 0) {
    const idx = Math.min(Math.floor(hud.rows / 4), hud.cw.length - 1);
    cardWord = WORDS[hud.cw[idx]];
    cardGot = Math.min(4, hud.rows - idx * 4);
    cardSub = COURSE_NAME[hud.course] + " · كَلِمَةٌ " + ar(idx + 1) + "/" + ar(hud.cw.length);
  }
  const slot = short ? 42 : 50;
  const hintOn = hud.mode === "world" && hud.hint;

  let overlay: ReactNode = null;
  const backdrop = (children: ReactNode, wide = false) => (
    <div style={{ position: "absolute", inset: 0, background: "rgba(10,20,40,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 12, zIndex: 30, pointerEvents: "auto" }}>
      <div className="sw-pop" style={{ ...card, padding: "16px 20px", width: wide ? "min(860px, 96vw)" : "min(560px, 94vw)", maxHeight: "92vh", overflow: "auto", textAlign: "center", position: "relative", touchAction: "pan-y" }}>{children}</div>
    </div>
  );
  const confetti = (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      {Array.from({ length: 30 }, (_, i) => (
        <div key={i} className="sw-fall" style={{ left: ((i * 31) % 100) + "%", width: 9, height: 14, background: ["#FFC857", "#7EE0C3", "#A5B4FF", "#FF9E7D", "#F8A5C2"][i % 5], animationDelay: (i % 8) * 0.3 + "s", animationDuration: 2.6 + (i % 4) * 0.5 + "s" }} />
      ))}
    </div>
  );
  if (ov.kind === "intro") {
    overlay = backdrop(
      <>
        <div className="sw-bob" style={{ fontSize: 64 }}>🏝️</div>
        <div style={{ fontSize: 40, fontWeight: 900, lineHeight: 1.6 }}>عَالَمُ الْأَحْرُفِ</div>
        <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.7 }}>اجْمَعِ الْحُرُوفَ بِالتَّرْتِيبِ، وَابْنِ جَزِيرَتَكَ! 🌴</div>
        <div style={{ fontSize: 18, lineHeight: 1.8, color: "#555" }}>🕹️ حَرِّكْ شَخْصِيَّتَكَ · 🏃 اُرْكُضْ: ⇧ Shift أَوْ زِرُّ اُرْكُضْ · ⬆️ اقْفِزْ · 👆 اسْحَبِ الشَّاشَةَ لِتُدِيرَ الْكَامِيرَا · 🌀 الْبَوَّابَاتُ = بَارْكُورُ الْحُرُوفِ</div>
        <button className="sw-btn" style={{ ...btn("#2EC27E", "#08301C"), marginTop: 10, minHeight: 72, fontSize: 30 }} onClick={() => { const a = api(); if (a) a.audio(); setOv({ kind: "none", n: 0 }); lockPtr(); }}>▶ الْعَبْ</button>
      </>,
    );
  } else if (ov.kind === "celebrate") {
    const w = WORDS[ov.n];
    overlay = (
      <>
        {confetti}
        {/* the card sits low so the new 3D model stays in view above it */}
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 10, display: "flex", justifyContent: "center", zIndex: 30, pointerEvents: "none", padding: "0 150px" }}>
          <div className="sw-pop" style={{ ...card, padding: "8px 18px", display: "flex", alignItems: "center", gap: 14, pointerEvents: "auto", flexWrap: "wrap", justifyContent: "center" }}>
            <div style={{ fontSize: 40, fontWeight: 900, lineHeight: 1.4 }}>{wordText(w)} <span style={{ fontSize: 28 }}>{w.emoji}</span></div>
            <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.6 }}>
              {hud.practice ? "أَحْسَنْتَ! 🌟" : "رَائِعٌ! صَارَ عِنْدَكَ " + wordText(w) + " 🎉"}
              {ov.n === 2 && !hud.practice && <div style={{ fontSize: 18 }}>اضْغَطْ زِرَّ 🐴 لِتَرْكَبَ الْحِصَانَ!</div>}
            </div>
            <button className="sw-btn" style={btn("#2EC27E", "#08301C")} onClick={() => { const a = api(); if (a) a.cont(); setOv({ kind: "none", n: 0 }); lockPtr(); }}>تَابِعْ ▶</button>
          </div>
        </div>
      </>
    );
  } else if (ov.kind === "portal") {
    const k = ov.n;
    const open = k === 0 || !!save.troph[k - 1];
    overlay = backdrop(
      <>
        <div style={{ fontSize: 56 }}>🌀</div>
        <div style={{ fontSize: 32, fontWeight: 900, lineHeight: 1.6 }}>بَارْكُورُ الْحُرُوفِ · {COURSE_NAME[k]}</div>
        {open ? (
          <>
            <div style={{ fontSize: 21, lineHeight: 1.7 }}>{COURSE_DESC[k]}</div>
            <div style={{ fontSize: 20, lineHeight: 1.7 }}>اقْفِزْ عَلَى الْحَرْفِ الصَّحِيحِ مِنَ الْكَلِمَةِ ⬆️</div>
            <div style={{ fontSize: 20, lineHeight: 1.7 }}>الْجَائِزَةُ: {COSTUME[k]} {save.troph[k] ? "✅" : ""}</div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap", marginTop: 10 }}>
              <button className="sw-btn" style={btn("#2EC27E", "#08301C")} onClick={() => { const a = api(); if (a) a.enterCourse(k); setOv({ kind: "none", n: 0 }); lockPtr(); }}>هَيَّا! ▶</button>
              <button className="sw-btn" style={btn("#E7E9FF")} onClick={() => { const a = api(); if (a) a.closePortal(); setOv({ kind: "none", n: 0 }); lockPtr(); }}>لَيْسَ الْآنَ</button>
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 22, lineHeight: 1.7 }}>🔒 أَنْهِ {COURSE_NAME[k - 1]} أَوَّلًا</div>
            <button className="sw-btn" style={{ ...btn("#E7E9FF"), marginTop: 10 }} onClick={() => { const a = api(); if (a) a.closePortal(); setOv({ kind: "none", n: 0 }); lockPtr(); }}>حَسَنًا</button>
          </>
        )}
      </>,
    );
  } else if (ov.kind === "courseWin") {
    overlay = (
      <>
        {confetti}
        {backdrop(
          <>
            <div className="sw-bob" style={{ fontSize: 90 }}>🏆</div>
            <div style={{ fontSize: 34, fontWeight: 900, lineHeight: 1.6 }}>أَنْهَيْتَ {COURSE_NAME[ov.n]}!</div>
            <div style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.7 }}>رَبِحْتَ: {COSTUME[ov.n]}</div>
            <div style={{ fontSize: 18, lineHeight: 1.7, color: "#555" }}>تَجِدُهَا فِي ☰ ← 👕 مَلَابِسِي</div>
            <button className="sw-btn" style={{ ...btn("#2EC27E", "#08301C"), marginTop: 10 }} onClick={() => { const a = api(); if (a) a.exitCourse(); setOv({ kind: "none", n: 0 }); lockPtr(); }}>رُجُوعٌ لِلْجَزِيرَةِ 🏝️</button>
          </>,
        )}
      </>
    );
  } else if (ov.kind === "menu") {
    const tabBtn = (id: "album" | "cos" | "parent", label: string) => (
      <button className="sw-btn" onClick={() => setTab(id)} style={{ ...btn(tab === id ? "#FFD23F" : "#EEF0FF"), minHeight: 52, fontSize: 20, padding: "0 14px", boxShadow: "none" }}>{label}</button>
    );
    overlay = backdrop(
      <>
        <div style={{ fontSize: 28, fontWeight: 900, lineHeight: 1.6 }}>⏸️ اسْتِرَاحَةٌ</div>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", margin: "6px 0 12px" }}>
          <button className="sw-btn" onClick={() => { setOv({ kind: "none", n: 0 }); lockPtr(); }} style={{ ...btn("#2EC27E", "#08301C"), minHeight: 52, fontSize: 20, padding: "0 16px" }}>▶ تَابِعْ</button>
          {tabBtn("album", "📚 أَلْبُومِي " + ar(doneN) + "/" + ar(N))}
          {tabBtn("cos", "👕 مَلَابِسِي")}
          {tabBtn("parent", "⚙️ لِلْوَالِدَيْنِ")}
        </div>
        <div style={{ display: "flex", justifyContent: "center", margin: "0 0 10px" }}>
          <button className="sw-btn" aria-label="ارجع للبيت" onClick={() => { const a = api(); if (a) { a.goHome(); a.resume(); } setOv({ kind: "none", n: 0 }); lockPtr(); }} style={{ ...btn("#BDE7FF"), minHeight: 52, fontSize: 20, padding: "0 16px", position: "relative" }}>🏠 ارْجِعْ لِلْبَيْتِ{keyTag("H")}</button>
        </div>
        <div style={{ fontSize: 17, lineHeight: 1.8, color: "#555", margin: "-4px 0 10px" }}>🏃 لِلرَّكْضِ: اضْغَطْ ⇧ Shift مَعَ الْحَرَكَةِ، أَوِ انْقُرْ W مَرَّتَيْنِ، أَوْ زِرَّ اُرْكُضْ 🏃
          <div>⌨️ Space = قَفْز · E = الْحِصَان · M / Tab = الْقَائِمَة · H = ارْجِعْ لِلْبَيْتِ · N = الصَّوْت · F = مِلْءُ الشَّاشَةِ · Esc = تَوَقُّف · Alt = تَحْرِيرُ الْمَاوس</div>
        </div>
        {tab === "album" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(104px, 1fr))", gap: 8 }}>
            {WORDS.map((w, i) => {
              const pic = save.done[i] ? thumbs[i] : thumbs[N + i];
              return (
                <button
                  key={i}
                  className="sw-btn"
                  aria-label={save.done[i] ? wordText(w) : "؟"}
                  onClick={() => {
                    if (!save.done[i] || hud.mode !== "world") return;
                    const a = api();
                    if (a) a.look(i);
                    setOv({ kind: "none", n: 0 }); lockPtr();
                  }}
                  style={{ borderRadius: 16, padding: "4px", background: save.done[i] ? "#FFF4C2" : "#EEEEEE", border: "2px solid " + (save.done[i] ? "#FFC857" : "#DDDDDD"), fontFamily: "inherit", cursor: save.done[i] ? "pointer" : "default", color: INK, touchAction: "pan-y" }}
                >
                  {pic ? (
                    <img src={pic} alt="" style={{ width: 84, height: 84, display: "block", margin: "0 auto", opacity: save.done[i] ? 1 : 0.22 }} />
                  ) : (
                    <div style={{ fontSize: 34, lineHeight: "84px", opacity: save.done[i] ? 1 : 0.35 }}>{save.done[i] ? w.emoji : "❔"}</div>
                  )}
                  <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.5, color: save.done[i] ? INK : "#9E9E9E" }}>{save.done[i] ? wordText(w) : "؟"}</div>
                </button>
              );
            })}
          </div>
        )}
        {tab === "cos" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))", gap: 10 }}>
            {COSTUME.map((c, i) => (
              <div key={i} style={{ borderRadius: 16, padding: 10, background: save.troph[i] ? "#F3E8FF" : "#EEEEEE", display: "flex", flexDirection: "column", gap: 6, alignItems: "center" }}>
                <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.6 }}>{c}</div>
                {save.troph[i] ? (
                  <button className="sw-btn" onClick={() => { const a = api(); if (a) a.equip(i); }} style={{ ...btn(save.cos[i] ? "#2EC27E" : "#FFFFFF", save.cos[i] ? "#08301C" : INK), minHeight: 52, fontSize: 20 }}>{save.cos[i] ? "✅ أَلْبَسُهَا" : "الْبَسْهَا"}</button>
                ) : (
                  <div style={{ fontSize: 18, color: "#777", lineHeight: 1.6 }}>🔒 اِرْبَحْهَا فِي {COURSE_NAME[i]}</div>
                )}
              </div>
            ))}
          </div>
        )}
        {tab === "parent" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "center" }}>
            <div style={{ fontSize: 18, lineHeight: 1.8 }}>
              حَالَةُ الْحِفْظِ:{" "}
              {wrote.map((w) => (
                <span key={w.name} style={{ display: "inline-block", margin: "0 6px" }}>{w.ok ? "✅" : "❌"} {BACKEND_AR[w.name] || w.name}</span>
              ))}
            </div>
            {!persistOk && wrote.length > 0 && <div style={{ background: "#FFE9B8", border: "2px solid #FFC857", borderRadius: 14, padding: "6px 12px", fontSize: 18, fontWeight: 700, lineHeight: 1.7 }}>⚠️ هَذَا الْمُتَصَفِّحُ لَا يَحْفَظُ بَعْدَ إِغْلَاقِ الصَّفْحَةِ. احْفَظِ الرَّمْزَ وَالْصِقْهُ عِنْدَ الْعَوْدَةِ.</div>}
            <div style={{ fontSize: 18, fontWeight: 700 }}>رَمْزُ التَّقَدُّمِ (الْكَلِمَاتُ وَالْكُؤُوسُ وَالْمَلَابِسُ):</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", width: "100%" }}>
              <input ref={codeRef} readOnly value={code} onFocus={() => { if (codeRef.current) codeRef.current.select(); }} style={inputStyle} aria-label="رمز التقدم" />
              <button className="sw-btn" onClick={copyCode} style={{ ...btn("#BDE7FF"), minHeight: 50, fontSize: 20 }}>📋 نَسْخٌ</button>
            </div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>لِلِاسْتِعَادَةِ الْصِقِ الرَّمْزَ هُنَا:</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", width: "100%" }}>
              <input value={codeIn} onChange={(e: ChangeEvent<HTMLInputElement>) => setCodeIn(e.target.value)} placeholder="SW1-..." style={inputStyle} aria-label="الصق رمز التقدم" />
              <button className="sw-btn" onClick={importCode} style={{ ...btn("#C9F0B0"), minHeight: 50, fontSize: 20 }}>⬇️ اسْتِعَادَةٌ</button>
            </div>
            {codeMsg !== "" && <div style={{ fontSize: 20, fontWeight: 800 }}>{codeMsg}</div>}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 4 }}>
              <button className="sw-btn" onClick={() => openGuard("cheat")} style={{ ...btn("#FFD23F"), minHeight: 52, fontSize: 20 }}>🔓 افْتَحِ الْكُلَّ (لِلْوَالِدَيْنِ)</button>
              <button className="sw-btn" onClick={() => openGuard("reset")} style={{ ...btn("#EEEEEE", "#555"), minHeight: 52, fontSize: 19, boxShadow: "none" }}>🗑️ مَسْحُ التَّقَدُّمِ</button>
            </div>
            {parentMsg !== "" && <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.6 }}>{parentMsg}</div>}
            <div style={{ fontSize: 15, color: "#777" }}>⌨️ Ctrl + Shift + U = افْتَحِ الْكُلَّ</div>
          </div>
        )}
      </>,
      true,
    );
  }

  return (
    <div dir="rtl" lang="ar" style={{ position: "relative", width: "100%", height: view.h, overflow: "hidden", background: "#8FD3F5", fontFamily: font, userSelect: "none", WebkitUserSelect: "none", touchAction: "none" }}>
      <style>{CSS}</style>
      <canvas ref={canvasRef} onPointerDown={camDown} onPointerMove={camMove} onPointerUp={camUp} onPointerCancel={camUp} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", touchAction: "none" }} />
      {noGL && (
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div style={{ ...card, padding: 20, fontSize: 22, fontWeight: 700, textAlign: "center", lineHeight: 1.7 }}>هَذَا الْمُتَصَفِّحُ لَا يَدْعَمُ الرُّسُومَ ثُلَاثِيَّةَ الْأَبْعَادِ (WebGL) 😔</div>
        </div>
      )}
      {desk && locked && ov.kind === "none" && (
        <div style={{ position: "absolute", left: "50%", bottom: 18, transform: "translateX(-50%)", zIndex: 20, pointerEvents: "none", background: "rgba(35,34,58,0.72)", color: "#fff", borderRadius: 18, padding: "6px 16px", fontSize: 17, fontWeight: 800, whiteSpace: "nowrap" }}>
          🖱️ Alt أَو Tab = الماوس · Space = قفز · Shift = ركض · E = حصان · M = قائمة · Esc = توقف · F = ملء الشاشة
        </div>
      )}
      {desk && ov.kind === "none" && !locked && (
        <div style={{ position: "absolute", left: "50%", bottom: 18, transform: "translateX(-50%)", zIndex: 20, pointerEvents: "none", background: "rgba(35,34,58,0.72)", color: "#fff", borderRadius: 18, padding: "8px 18px", fontSize: 20, fontWeight: 800, whiteSpace: "nowrap" }}>
          {lockFail ? "🖱️ اسْحَبِ الْفَأْرَةَ لِتُدِيرَ الْكَامِيرَا" : "🖱️ اضْغَطْ لِلَّعِبِ — Esc لِلْخُرُوجِ"}
        </div>
      )}
      {/* HUD */}
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 10 }}>
        <div style={{ position: "absolute", top: 10, left: 10, display: "flex", gap: 8 }}>
          <button className="sw-btn" aria-label="القائمة" onClick={() => { unlockPtr(); setTab("album"); setOv({ kind: "menu", n: 0 }); }} style={{ ...round(short ? 54 : 62, "#FFFFFF"), position: "relative" }}>☰{keyTag("M")}</button>
          <button className="sw-btn" aria-label="الصوت" onClick={() => { const a = api(); if (a) { a.audio(); a.setMute(!save.mute); } }} style={{ ...round(short ? 54 : 62, "#FFFFFF"), position: "relative" }}>{save.mute ? "🔇" : "🔊"}{keyTag("N")}</button>
          {hud.mode === "course" && (
            <button className="sw-btn" aria-label="رجوع للجزيرة" onClick={() => { const a = api(); if (a) a.exitCourse(); }} style={{ ...round(short ? 54 : 62, "#FFE08A"), position: "relative" }}>🏝️{keyTag("E")}</button>
          )}
        </div>
        <div style={{ position: "absolute", top: 10, right: 10, display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
          <div style={{ ...card, padding: "4px 12px", fontSize: 20, fontWeight: 800 }}>🌟 {ar(doneN)}/{ar(N)}</div>
          {trophN > 0 && <div style={{ ...card, padding: "4px 12px", fontSize: 20, fontWeight: 800 }}>🏆 {ar(trophN)}</div>}
        </div>
        <div style={{ position: "absolute", top: 8, left: "50%", transform: "translateX(-50%)", ...card, padding: short ? "4px 12px" : "6px 16px", display: "flex", alignItems: "center", gap: 12, maxWidth: "62vw" }}>
          <div style={{ fontSize: short ? 40 : 48, lineHeight: 1.1 }}>{cardWord.emoji}</div>
          <div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, justifyContent: "center" }}>
              <span style={{ fontSize: short ? 24 : 28, fontWeight: 900, lineHeight: 1.5 }}>{wordText(cardWord)}</span>
              <span style={{ fontSize: 14, fontWeight: 700, color: "#666" }}>{cardSub}</span>
            </div>
            <div style={{ display: "flex", gap: 6, justifyContent: "center" }}>
              {cardWord.units.map((u, i) => (
                <div key={i} style={{ width: slot, height: slot, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", fontSize: slot * 0.6, fontWeight: 800, background: i < cardGot ? "#FFD23F" : "#F2F2F2", border: i === cardGot ? "3px solid #F4A100" : "3px dashed #BDBDBD", boxSizing: "border-box", lineHeight: 1 }}>
                  {i < cardGot ? <span className="sw-pop">{u}</span> : hintOn && i === cardGot ? <span style={{ opacity: 0.35 }}>{letterOf(u)}</span> : ""}
                </div>
              ))}
            </div>
          </div>
        </div>
        {hud.msg !== "" && (
          <div key={hud.mk} className="sw-pop" style={{ position: "absolute", top: short ? 112 : 132, left: "50%", transform: "translateX(-50%)", ...card, padding: "6px 18px", fontSize: short ? 20 : 24, fontWeight: 800, whiteSpace: "nowrap" }}>{hud.msg}</div>
        )}
        {/* joystick (bottom-left) */}
        <div onPointerDown={joyDown} onPointerMove={joyMove} onPointerUp={joyUp} onPointerCancel={joyUp} style={{ position: "absolute", left: 14, bottom: 14, width: R * 2 + 60, height: R * 2 + 60, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "auto", touchAction: "none" }}>
          <div style={{ width: R * 2 + 20, height: R * 2 + 20, borderRadius: "50%", background: "rgba(255,255,255,0.35)", border: "4px solid rgba(255,255,255,0.85)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div ref={knobRef} style={{ width: R * 0.95, height: R * 0.95, borderRadius: "50%", background: "#FFFFFF", boxShadow: "0 4px 10px rgba(0,0,0,0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: R * 0.4 }}>🕹️</div>
          </div>
        </div>
        {/* jump + run + ride (bottom-right) */}
        <div style={{ position: "absolute", right: 22, bottom: 22, display: "flex", flexDirection: "row-reverse", alignItems: "flex-end", gap: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
          {hud.mode === "world" && !!save.done[2] && (
            <button className="sw-btn" aria-label="اركب الحصان" onClick={() => { const a = api(); if (a) a.setRide(!save.ride); }} style={{ ...round(short ? 62 : 72, save.ride ? "#FFD23F" : "#FFFFFF"), position: "relative" }}>🐴{keyTag("E")}</button>
          )}
          <button
            className="sw-btn"
            aria-label="اقفز"
            onPointerDown={(e: PointerEvent<HTMLButtonElement>) => { e.preventDefault(); const a = api(); if (a) { a.audio(); a.jump(); } }}
            style={{ ...round(short ? 104 : 124, "#2EC27E"), position: "relative", flexDirection: "column", color: "#08301C", fontSize: short ? 22 : 26 }}
          >
            {keyTag("Space")}
            <span style={{ fontSize: short ? 34 : 42, lineHeight: 1 }}>⬆️</span>
            <span>اقْفِزْ</span>
          </button>
          </div>
          <button
            className="sw-btn"
            aria-label="اركض"
            aria-pressed={hud.runBtn}
            onPointerDown={(e: PointerEvent<HTMLButtonElement>) => { e.preventDefault(); const a = api(); if (a) { a.audio(); a.setRun(!hud.runBtn); } }}
            style={{ ...round(short ? 80 : 96, hud.runBtn ? "#FF9F1C" : "#FFFFFF"), position: "relative", flexDirection: "column", color: hud.runBtn ? "#4A2500" : INK, fontSize: short ? 18 : 22, boxShadow: hud.runBtn ? "0 0 0 6px rgba(255,159,28,0.45), 0 6px 14px rgba(0,0,0,0.25)" : undefined }}
          >
            {keyTag("Shift")}
            <span style={{ fontSize: short ? 28 : 34, lineHeight: 1 }}>🏃</span>
            <span>اُرْكُضْ</span>
          </button>
        </div>
      </div>
      {overlay}
      {/* portal direction arrow (positioned by the engine every frame) */}
      <div
        ref={(el: HTMLDivElement | null) => {
          const a = api();
          if (a) a.setNavEl(el);
        }}
        aria-hidden="true"
        style={{ position: "absolute", left: 0, top: 0, zIndex: 12, display: "none", pointerEvents: "none", flexDirection: "column", alignItems: "center", gap: 2 }}
      >
        <div style={{ fontSize: short ? 40 : 50, lineHeight: 1, filter: "drop-shadow(0 3px 3px rgba(0,0,0,0.35))" }}>⬆️</div>
        <div style={{ background: "rgba(35,34,58,0.78)", color: "#fff", borderRadius: 14, padding: "2px 10px", fontSize: short ? 15 : 17, fontWeight: 800, whiteSpace: "nowrap" }} />
      </div>
      {guard !== "" && (
        <div style={{ position: "absolute", inset: 0, zIndex: 60, background: "rgba(10,20,40,0.7)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onPointerDown={(e: PointerEvent<HTMLDivElement>) => e.stopPropagation()}>
          <div style={{ ...card, padding: 20, textAlign: "center", maxWidth: 460 }}>
            <div style={{ fontSize: 26, fontWeight: 900, lineHeight: 1.6 }}>⚙️ لِلْوَالِدَيْنِ فَقَطْ</div>
            <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.7 }}>
              {guard === "cheat" ? "لِفَتْحِ كُلِّ الْكَلِمَاتِ وَالْبَارْكُورِ وَالْمَلَابِسِ:" : "لِمَسْحِ كُلِّ التَّقَدُّمِ:"}
            </div>
            <div style={{ fontSize: 34, fontWeight: 900, margin: "6px 0" }}>١٢ + ٧ = ؟</div>
            <input
              autoFocus
              inputMode="numeric"
              value={guardAns}
              aria-label="جواب السؤال"
              onChange={(e: ChangeEvent<HTMLInputElement>) => {
                setGuardAns(e.target.value);
                setGuardErr(false);
              }}
              onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                if (e.key === "Enter") guardOk();
                if (e.key === "Escape") setGuard("");
              }}
              style={{ ...inputStyle, width: 140, textAlign: "center", fontSize: 28 }}
            />
            {guardErr && <div style={{ color: "#C62828", fontSize: 18, fontWeight: 800, marginTop: 6 }}>الْجَوَابُ غَيْرُ صَحِيحٍ، حَاوِلْ مَرَّةً أُخْرَى</div>}
            <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 12 }}>
              <button className="sw-btn" onClick={guardOk} style={{ ...btn(guard === "cheat" ? "#2EC27E" : "#FFC6D9"), minHeight: 52, fontSize: 20 }}>{guard === "cheat" ? "🔓 افْتَحِ الْكُلَّ" : "🗑️ امْسَحْ"}</button>
              <button className="sw-btn" onClick={() => setGuard("")} style={{ ...btn("#E7E9FF"), minHeight: 52, fontSize: 20 }}>إِلْغَاءٌ</button>
            </div>
          </div>
        </div>
      )}
      {portrait && (
        <div style={{ position: "absolute", inset: 0, zIndex: 40, background: "rgba(10,20,40,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ ...card, padding: 22, textAlign: "center" }}>
            <div className="sw-bob" style={{ fontSize: 70 }}>📱↻</div>
            <div style={{ fontSize: 26, fontWeight: 900, lineHeight: 1.7 }}>أَدِرِ الْجِهَازَ لِلْعَرْضِ الْأُفُقِيِّ</div>
            <button className="sw-btn" style={{ ...btn("#E7E9FF"), marginTop: 10 }} onClick={() => setRotOk(true)}>الْعَبْ هَكَذَا</button>
          </div>
        </div>
      )}
    </div>
  );
}


