// Two-phase Rubik's Cube solver (Kociemba-style), written from scratch.
// Node 22, no dependencies. Reads /input/<id>/cube.txt for every instance
// directory and writes /output/<id>/solution.txt with a solution in the
// half-turn metric. Deterministic: the search is bounded by node counts,
// never by the clock.

import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";

// ------------------------------------------------------------ cubie cube
// Corners: 0 URF, 1 UFL, 2 ULB, 3 UBR, 4 DFR, 5 DLF, 6 DBL, 7 DRB
// Edges:   0 UR, 1 UF, 2 UL, 3 UB, 4 DR, 5 DF, 6 DL, 7 DB,
//          8 FR, 9 FL, 10 BL, 11 BR
// cp[i] / ep[i] = cubie sitting at position i; co[i] / eo[i] its twist.

const MOVE_CP = [
  [3, 0, 1, 2, 4, 5, 6, 7], // U
  [4, 1, 2, 0, 7, 5, 6, 3], // R
  [1, 5, 2, 3, 0, 4, 6, 7], // F
  [0, 1, 2, 3, 5, 6, 7, 4], // D
  [0, 2, 6, 3, 4, 1, 5, 7], // L
  [0, 1, 3, 7, 4, 5, 2, 6], // B
];
const MOVE_CO = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];
const MOVE_EP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], // U
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], // R
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], // F
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], // D
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], // L
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], // B
];
const MOVE_EO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

// The 18 moves: index = face * 3 + power, power 0 = clockwise quarter,
// 1 = half turn, 2 = counter-clockwise quarter. Faces: 0 U 1 R 2 F 3 D 4 L 5 B.
const CUBIE_MOVES = []; // per move: {cp, co, ep, eo} of the moved solved cube

function composeMove(a, b) {
  // The cube you get by first doing a, then b, both given as moved-solved
  // states: result.cp[i] = a.cp[b.cp[i]] etc. (Kociemba's multiply).
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    cp[i] = a.cp[b.cp[i]];
    co[i] = (a.co[b.cp[i]] + b.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    ep[i] = a.ep[b.ep[i]];
    eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2;
  }
  return { cp, co, ep, eo };
}

function buildCubieMoves() {
  for (let f = 0; f < 6; f++) {
    const base = {
      cp: MOVE_CP[f], co: MOVE_CO[f], ep: MOVE_EP[f], eo: MOVE_EO[f],
    };
    const half = composeMove(base, base);
    const ccw = composeMove(half, base);
    CUBIE_MOVES.push(base, half, ccw);
  }
}

function applyMove(state, move) {
  const m = CUBIE_MOVES[move];
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    cp[i] = state.cp[m.cp[i]];
    co[i] = (state.co[m.cp[i]] + m.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    ep[i] = state.ep[m.ep[i]];
    eo[i] = (state.eo[m.ep[i]] + m.eo[i]) % 2;
  }
  return { cp, co, ep, eo };
}

function solvedState() {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

function invertState(s) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) cp[s.cp[i]] = i;
  for (let i = 0; i < 12; i++) ep[s.ep[i]] = i;
  for (let i = 0; i < 8; i++) co[i] = (3 - s.co[cp[i]]) % 3;
  for (let i = 0; i < 12; i++) eo[i] = s.eo[ep[i]];
  return { cp, co, ep, eo };
}

// ------------------------------------------------- facelet string -> cubie

const CORNER_FACELET = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLORS = [
  ["U", "R", "F"], ["U", "F", "L"], ["U", "L", "B"], ["U", "B", "R"],
  ["D", "F", "R"], ["D", "L", "F"], ["D", "B", "L"], ["D", "R", "B"],
];
const EDGE_COLORS = [
  ["U", "R"], ["U", "F"], ["U", "L"], ["U", "B"],
  ["D", "R"], ["D", "F"], ["D", "L"], ["D", "B"],
  ["F", "R"], ["F", "L"], ["B", "L"], ["B", "R"],
];

function sameSet(a, b) {
  const sa = [...a].sort().join(""), sb = [...b].sort().join("");
  return sa === sb;
}

function faceletToCubie(facelets) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let pos = 0; pos < 8; pos++) {
    const cols = CORNER_FACELET[pos].map((idx) => facelets[idx]);
    let cubie = -1;
    for (let j = 0; j < 8; j++) {
      if (sameSet(cols, CORNER_COLORS[j])) { cubie = j; break; }
    }
    let ori = 0;
    for (let k = 0; k < 3; k++) {
      if (cols[k] === CORNER_COLORS[cubie][0]) { ori = k; break; }
    }
    cp[pos] = cubie;
    co[pos] = ori;
  }
  for (let pos = 0; pos < 12; pos++) {
    const cols = EDGE_FACELET[pos].map((idx) => facelets[idx]);
    let cubie = -1;
    for (let j = 0; j < 12; j++) {
      if (sameSet(cols, EDGE_COLORS[j])) { cubie = j; break; }
    }
    ep[pos] = cubie;
    eo[pos] = cols[0] === EDGE_COLORS[cubie][0] ? 0 : 1;
  }
  return { cp, co, ep, eo };
}


// ------------------------------------------------------------ coordinates

const BINOM = [];
for (let n = 0; n <= 12; n++) {
  BINOM.push([]);
  for (let k = 0; k <= 12; k++) {
    if (k > n) BINOM[n].push(0);
    else if (k === 0 || k === n) BINOM[n].push(1);
    else BINOM[n].push(BINOM[n - 1][k - 1] + BINOM[n - 1][k]);
  }
}
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function getTwist(s) {
  let a = 0;
  for (let i = 0; i < 7; i++) a = a * 3 + s.co[i];
  return a;
}
function setTwist(s, coord) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    s.co[i] = coord % 3;
    sum += s.co[i];
    coord = (coord / 3) | 0;
  }
  s.co[7] = (3 - (sum % 3)) % 3;
}

function getFlip(s) {
  let a = 0;
  for (let i = 0; i < 11; i++) a = a * 2 + s.eo[i];
  return a;
}
function setFlip(s, coord) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    s.eo[i] = coord % 2;
    sum += s.eo[i];
    coord = (coord / 2) | 0;
  }
  s.eo[11] = (2 - (sum % 2)) % 2;
}

// FRtoBR: rank of the positions + permutation of the four middle-layer
// edges (cubies 8..11). coord = combinationRank * 24 + permutationRank.
function slicePositions(ep) {
  const pos = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) pos.push(i);
  return pos;
}
function combRank(pos) {
  // pos ascending, length 4: C(p4,4)+C(p3,3)+C(p2,2)+C(p1,1)
  return BINOM[pos[3]][4] + BINOM[pos[2]][3] + BINOM[pos[1]][2] + BINOM[pos[0]][1];
}
function permRank(values) {
  // values: a permutation of 0..n-1; Lehmer rank.
  let rank = 0;
  const used = new Array(values.length).fill(false);
  for (let i = 0; i < values.length; i++) {
    let smaller = 0;
    for (let v = 0; v < values[i]; v++) if (!used[v]) smaller++;
    rank += smaller * FACT[values.length - 1 - i];
    used[values[i]] = true;
  }
  return rank;
}
function permUnrank(rank, n) {
  const avail = [];
  for (let i = 0; i < n; i++) avail.push(i);
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const f = FACT[i];
    const idx = (rank / f) | 0;
    rank -= idx * f;
    out.push(avail.splice(idx, 1)[0]);
  }
  return out;
}
function getFRtoBR(s) {
  const pos = slicePositions(s.ep);
  const perm = pos.map((p) => s.ep[p] - 8);
  return combRank(pos) * 24 + permRank(perm);
}
function setFRtoBR(s, coord) {
  const comb = (coord / 24) | 0;
  const perm = permUnrank(coord % 24, 4);
  // unrank the combination: largest p4 with C(p4,4) <= comb, and so on
  const pos = new Array(4);
  let rest = comb;
  let hi = 11;
  for (let k = 4; k >= 1; k--) {
    let n = hi;
    while (BINOM[n][k] > rest) n--;
    pos[k - 1] = n;
    rest -= BINOM[n][k];
    hi = n - 1;
  }
  const inSlice = new Array(12).fill(false);
  for (const p of pos) inSlice[p] = true;
  let fill = 0;
  for (let i = 0; i < 12; i++) {
    if (inSlice[i]) continue;
    s.ep[i] = fill++;
  }
  pos.forEach((p, i) => { s.ep[p] = 8 + perm[i]; });
}
function getSlice(s) {
  return combRank(slicePositions(s.ep));
}

function permCoord(values) {
  return permRank(values);
}
function getCornerPerm(s) {
  return permRank(s.cp);
}
function getUDEdgePerm(s) {
  return permRank(s.ep.slice(0, 8));
}
function getSliceSorted(s) {
  return permRank(s.ep.slice(8, 12).map((v) => v - 8));
}
function setCornerPerm(s, coord) {
  s.cp = permUnrank(coord, 8);
}
function setUDEdgePerm(s, coord) {
  const p = permUnrank(coord, 8);
  for (let i = 0; i < 8; i++) s.ep[i] = p[i];
}
function setSliceSorted(s, coord) {
  const p = permUnrank(coord, 4);
  for (let i = 0; i < 4; i++) s.ep[8 + i] = 8 + p[i];
}

// ------------------------------------------------- coordinate move tables

const N_TWIST = 2187, N_FLIP = 2048, N_SLICE = 495, N_FRTOBR = 11880;
const N_CPERM = 40320, N_EPERM = 40320, N_SS = 24;

let twistMove, flipMove, sliceMove, frtobrMove;
let cpermMove, epermMove, ssMove;

function buildCoordTables() {
  const all = [];
  for (let m = 0; m < 18; m++) all.push(m);
  const blank = () => ({
    cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  });
  const mk = (size, getCoord, setCoord, moves) => {
    const table = new Uint16Array(size * moves.length);
    for (let c = 0; c < size; c++) {
      const s = blank();
      setCoord(s, c);
      for (let i = 0; i < moves.length; i++) {
        table[c * moves.length + i] = getCoord(applyMove(s, moves[i]));
      }
    }
    return table;
  };
  twistMove = mk(N_TWIST, getTwist, setTwist, all);
  flipMove = mk(N_FLIP, getFlip, setFlip, all);
  sliceMove = mk(N_SLICE, getSlice, (s, c) => setFRtoBR(s, c * 24), all);
  frtobrMove = mk(N_FRTOBR, getFRtoBR, setFRtoBR, all);
  const p2 = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16]; // U U2 U' D D2 D' R2 L2 F2 B2
  cpermMove = mk(N_CPERM, getCornerPerm, setCornerPerm, p2);
  epermMove = mk(N_EPERM, getUDEdgePerm, setUDEdgePerm, p2);
  ssMove = mk(N_SS, getSliceSorted, setSliceSorted, p2);
  return p2;
}


// ------------------------------------------------------------ pruning BFS

function bfsPruning(size, start, moveCount, next) {
  const dist = new Int8Array(size).fill(-1);
  const queue = new Int32Array(size);
  let head = 0, tail = 0;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const d = dist[cur] + 1;
    for (let m = 0; m < moveCount; m++) {
      const nx = next(cur, m);
      if (dist[nx] === -1) {
        dist[nx] = d;
        queue[tail++] = nx;
      }
    }
  }
  return dist;
}

let sliceFlipPrun, sliceTwistPrun, cpermSsPrun, epermSsPrun;
const SLICE_SOLVED = 494; // combination rank of positions {8,9,10,11}

function buildPruning() {
  sliceFlipPrun = bfsPruning(N_SLICE * N_FLIP, SLICE_SOLVED * N_FLIP, 18,
    (idx, m) => {
      const slice = (idx / N_FLIP) | 0, flip = idx % N_FLIP;
      return sliceMove[slice * 18 + m] * N_FLIP + flipMove[flip * 18 + m];
    });
  sliceTwistPrun = bfsPruning(N_SLICE * N_TWIST, SLICE_SOLVED * N_TWIST, 18,
    (idx, m) => {
      const slice = (idx / N_TWIST) | 0, twist = idx % N_TWIST;
      return sliceMove[slice * 18 + m] * N_TWIST + twistMove[twist * 18 + m];
    });
  cpermSsPrun = bfsPruning(N_CPERM * N_SS, 0, 10,
    (idx, i) => {
      const cp = (idx / N_SS) | 0, ss = idx % N_SS;
      return cpermMove[cp * 10 + i] * N_SS + ssMove[ss * 10 + i];
    });
  epermSsPrun = bfsPruning(N_EPERM * N_SS, 0, 10,
    (idx, i) => {
      const ep = (idx / N_SS) | 0, ss = idx % N_SS;
      return epermMove[ep * 10 + i] * N_SS + ssMove[ss * 10 + i];
    });
}

// ------------------------------------------------------------ the search

const FACE_LETTER = "URFDLB";
const POWER_SUFFIX = ["", "2", "'"];
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];
const NODE_BUDGET = 6000000; // per cube, across both orientations

function faceOf(m) { return (m / 3) | 0; }

function skipMove(face, lastFace) {
  if (lastFace < 0) return false;
  if (face === lastFace) return true;
  // opposite faces commute: keep only one canonical order
  if (face === (lastFace + 3) % 6 && face < lastFace) return true;
  return false;
}

function hPhase1(twist, flip, slice) {
  const a = sliceFlipPrun[slice * N_FLIP + flip];
  const b = sliceTwistPrun[slice * N_TWIST + twist];
  return a > b ? a : b;
}
function hPhase2(cp, ep, ss) {
  const a = cpermSsPrun[cp * N_SS + ss];
  const b = epermSsPrun[ep * N_SS + ss];
  return a > b ? a : b;
}

// Enumerate phase-1 solutions of exactly depthLeft moves; cb(moves) may
// return true to stop early. ctx.used counts nodes across the whole solve.
function dfsPhase1(twist, flip, fr, depthLeft, lastFace, path, ctx, cb) {
  if (ctx.used > ctx.budget) return true;
  ctx.used++;
  const slice = (fr / 24) | 0;
  const h = hPhase1(twist, flip, slice);
  if (h > depthLeft) return false;
  if (depthLeft === 0) return cb(path);
  for (let m = 0; m < 18; m++) {
    const f = faceOf(m);
    if (skipMove(f, lastFace)) continue;
    path.push(m);
    const stop = dfsPhase1(
      twistMove[twist * 18 + m], flipMove[flip * 18 + m],
      frtobrMove[fr * 18 + m], depthLeft - 1, f, path, ctx, cb);
    path.pop();
    if (stop) return true;
  }
  return false;
}

// IDA* on phase 2: shortest solution with length <= limit, or null.
function dfsPhase2(cp, ep, ss, depthLeft, lastFace, path, ctx) {
  if (ctx.used > ctx.budget) return false;
  ctx.used++;
  const h = hPhase2(cp, ep, ss);
  if (h > depthLeft) return false;
  if (depthLeft === 0) return true;
  for (let i = 0; i < 10; i++) {
    const m = P2_MOVES[i];
    const f = faceOf(m);
    if (skipMove(f, lastFace)) continue;
    path.push(m);
    if (dfsPhase2(cpermMove[cp * 10 + i], epermMove[ep * 10 + i],
                  ssMove[ss * 10 + i], depthLeft - 1, f, path, ctx)) {
      return true;
    }
    path.pop();
  }
  return false;
}

function idaPhase2(cp, ep, ss, limit, ctx) {
  const lb = hPhase2(cp, ep, ss);
  for (let d = lb; d <= limit; d++) {
    const path = [];
    if (dfsPhase2(cp, ep, ss, d, -1, path, ctx)) return path;
    if (ctx.used > ctx.budget) return null;
  }
  return null;
}

function searchVariant(state, ctx) {
  const tw = getTwist(state), fl = getFlip(state), fr = getFRtoBR(state);
  const slice = (fr / 24) | 0;
  const lb1 = hPhase1(tw, fl, slice);
  for (let d1 = lb1; d1 <= 12 && d1 < ctx.bestLen; d1++) {
    let seen = 0;
    const path = [];
    dfsPhase1(tw, fl, fr, d1, -1, path, ctx, (p1) => {
      seen++;
      let st = state;
      for (const m of p1) st = applyMove(st, m);
      const cp = getCornerPerm(st), ep = getUDEdgePerm(st), ss = getSliceSorted(st);
      const lb2 = hPhase2(cp, ep, ss);
      if (d1 + lb2 < ctx.bestLen) {
        const p2 = idaPhase2(cp, ep, ss, ctx.bestLen - d1 - 1, ctx);
        if (p2) {
          ctx.bestLen = d1 + p2.length;
          ctx.best = [...p1, ...p2];
        }
      }
      return seen >= 400 || ctx.used > ctx.budget;
    });
    if (ctx.used > ctx.budget) break;
  }
}

function invertMove(m) {
  const f = faceOf(m), p = m % 3;
  return f * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1);
}

function isSolved(s) {
  for (let i = 0; i < 8; i++) if (s.cp[i] !== i || s.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (s.ep[i] !== i || s.eo[i] !== 0) return false;
  return true;
}

function solveState(state) {
  if (isSolved(state)) return [];
  const ctx = { used: 0, budget: NODE_BUDGET, bestLen: 27, best: null };
  searchVariant(state, ctx);
  if (ctx.best) {
    // keep improving on the inverse cube with whatever budget remains
    const inv = invertState(state);
    const before = ctx.bestLen;
    searchVariant(inv, ctx);
    if (ctx.bestLen < before) {
      return ctx.best.slice().reverse().map(invertMove);
    }
    // ctx.best still holds the direct solution when the inverse did worse;
    // but searchVariant overwrote it only on improvement, and an inverse
    // improvement was converted above. If the inverse search improved, we
    // already returned. Otherwise ctx.best is the direct solution.
    return ctx.best;
  }
  // Fallback (should not happen): inverse only.
  const inv = invertState(state);
  searchVariant(inv, ctx);
  if (ctx.best) return ctx.best.slice().reverse().map(invertMove);
  return null;
}

function movesToString(moves) {
  return moves.map((m) => FACE_LETTER[faceOf(m)] + POWER_SUFFIX[m % 3]).join(" ");
}

// ------------------------------------------------------------ entry point

function main() {
  buildCubieMoves();
  buildCoordTables();
  buildPruning();
  const ids = readdirSync("/input", { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  for (const id of ids) {
    const raw = readFileSync(`/input/${id}/cube.txt`, "utf8").replace(/\s+/g, "");
    const state = faceletToCubie(raw);
    const solution = solveState(state);
    mkdirSync(`/output/${id}`, { recursive: true });
    writeFileSync(`/output/${id}/solution.txt`,
      solution ? movesToString(solution) + "\n" : "\n");
  }
}

main();
