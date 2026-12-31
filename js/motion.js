// Movimento: clip reali (Universal Animation Library di Quaternius, CC0) fuse con dissolvenze, strati e inerzia.
import * as THREE from 'three';
const N = 17, UP = [2, 3, 4, 5, 6, 7, 8, 9, 10], q0 = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), { min, max, floor, sin, cos, PI, exp } = Math;
export const da64 = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s).buffer; const b = atob(s), n = b.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = b.charCodeAt(i); return u.buffer; };
let DB, BUF; export async function loadClips() { const [j, b] = await Promise.all([fetch('js/clips.json').then(r => r.json()), fetch('js/clipsb.json').then(r => r.json()).then(da64)]); DB = j; BUF = b; for (const k in DB) { const c = DB[k]; c.q = new Int16Array(BUF, c.o, c.n * 68); c.h = new Int16Array(BUF, c.o + c.n * 136, c.n * 3); c.loop = /Loop|Idle$/.test(k); } }
export const dur = n => (DB[n].n - 1) / 30;
export const frame = () => ({ q: Array.from({ length: N }, () => new THREE.Quaternion()), h: new THREE.Vector3() });
export function sampleAt(n, f, out) { // f in fotogrammi (30 al secondo)
  const c = DB[n], L = c.n - 1; f = c.loop ? ((f % L) + L) % L : max(0, min(L, f)); const i = min(L - 1, floor(f)), t = f - i, a = i * 68, b = a + 68, Q = c.q; for (let j = 0; j < N; j++) { const k = j * 4; qa.set(Q[a + k], Q[a + k + 1], Q[a + k + 2], Q[a + k + 3]).normalize(); qb.set(Q[b + k], Q[b + k + 1], Q[b + k + 2], Q[b + k + 3]).normalize(); out.q[j].slerpQuaternions(qa, qb, t); } const h = c.h, x = i * 3; out.h.set(h[x] + (h[x + 3] - h[x]) * t, h[x + 1] + (h[x + 4] - h[x + 1]) * t, h[x + 2] + (h[x + 5] - h[x + 2]) * t).divideScalar(4096); return out; }
export function blendTo(a, b, t, mask) { if (mask) for (const j of mask) a.q[j].slerp(b.q[j], t); else { for (let j = 0; j < N; j++) a.q[j].slerp(b.q[j], t); a.h.lerp(b.h, t); } return a; }
const T1 = frame(), T2 = frame();
export class Motion { // stato di animazione di un personaggio
  constructor() { this.out = frame(); this.from = frame(); this.w = 1; this.fade = .15; this.key = ''; this.f = 0; this.ph = Math.random(); this.lean = 0; this.pit = 0; this.over = null; this.ow = 0; }
  // cambia clip con dissolvenza: parte dalla posa in cui si trova davvero
  cut(key, fade) { if (this.key === key) return false; this.key = key; for (let j = 0; j < N; j++) this.from.q[j].copy(this.out.q[j]); this.from.h.copy(this.out.h); this.w = 0; this.fade = fade; return true; }
  play(n, o = {}) { if (o.force) this.key = ''; if (this.cut(n + (o.id || ''), o.fade ?? .16)) this.f = o.f0 || 0; this.n = n; }
  run(dt, target) { this.w = min(1, this.w + dt / this.fade); const k = this.w * this.w * (3 - 2 * this.w), o = this.out; for (let j = 0; j < N; j++) o.q[j].slerpQuaternions(this.from.q[j], target.q[j], k); o.h.lerpVectors(this.from.h, target.h, k); return o; }
  clip(dt, sp = 1) { this.f += dt * 30 * sp; return this.run(dt, sampleAt(this.n, this.f, T1)); }
  // andatura: fermo, passo, corsa, scatto fusi in base alla velocita', con i passi in fase
  loco(dt, v, idle = 'Idle_Loop', o = {}) { this.cut('loco' + (o.id || idle), o.fade ?? .18); this.it = (this.it || 0) + dt * 30; const w = o.walk || 'Walk_Loop', S = [[0, null], [o.vw || 1.7, w], [o.vj || 4, 'Jog_Fwd_Loop'], [o.vs || 7.2, 'Sprint_Loop']]; const cyc = v < 1.7 ? 1.05 : v < 4 ? 1.05 + (v - 1.7) * .22 : 1.55 + (v - 4) * .16; this.ph = (this.ph + dt * (o.back ? -1 : 1) * max(.0, cyc) * (v > .15 ? max(.55, min(1, v / 1.4)) : 0)) % 1; if (this.ph < 0) this.ph += 1; let i = 0; while (i < 2 && v > S[i + 1][0]) i++; const t = max(0, min(1, (v - S[i][0]) / (S[i + 1][0] - S[i][0]))), g = (c, out) => c ? sampleAt(c, this.ph * (DB[c].n - 1), out) : sampleAt(idle, this.it, out); g(S[i][1], T1); g(S[i + 1][1], T2); blendTo(T1, T2, t * t * (3 - 2 * t)); return this.run(dt, T1); }
  layer(n, f, w, mask = UP) { if (w <= 0) return this.out; sampleAt(n, f, T2); return blendTo(this.out, T2, w, mask); }
}
export { UP, N as BONES };
