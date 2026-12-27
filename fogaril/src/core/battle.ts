/**
 * Batalla determinista y sin azar. Con la misma configuración y las mismas órdenes da exactamente el mismo resultado
 * en cualquier motor de JS: por eso solo usa + - * / y Math.sqrt (nada de sin, pow, hypot ni exp). El navegador la
 * dibuja en vivo, manda sus órdenes y el servidor la repite para comprobar el resultado.
 *
 * Regla de los arqueros: tiran antes que nadie y desde más lejos. Si acaban con todos antes de que los toquen, no hay
 * bajas; si un solo enemigo los alcanza y no hay nadie al frente que los cubra, cunde el pánico, dejan de tirar y caen
 * todos. Por eso 50 arrasan un campamento y 49 no vuelven.
 *
 * Campo: x lateral de -18 a 18, y de avance de -36 a 36. El lado 0 sale de abajo hacia +y; el 1, al revés.
 */
import { FORMS, own, SKILLS, UNITS, type Role, type SkillId, type UnitDef } from "./data.ts";
import type { Army, FormId, LineId, UnitId } from "./types.ts";

export const TICK = 0.1;
export const FIELD_X = 18;
export const FIELD_Y = 36;

export interface DragonSnap {
  lvl: number;
  atk: number;
  hp: number;
  hpMax: number;
  /** Energía por segundo. */
  regen: number;
  line: LineId | null;
}
/** Mejoras de un ejército; 1 es sin mejora. */
export interface Mods { atk: number; tiro: number; mag: number; hp: number; mole: number; cab: number; rng: number }
export const NO_MODS: Mods = { atk: 1, tiro: 1, mag: 1, hp: 1, mole: 1, cab: 1, rng: 1 };
export interface Side {
  army: Army;
  mods: Mods;
  form: FormId;
  dragon: DragonSnap | null;
}
export interface BattleCfg {
  /** Solo para el dibujo (dónde cae cada figura); no cambia el resultado. */
  seed: number;
  sides: [Side, Side];
  wall: { side: 0 | 1; hp: number; dps: number } | null;
  /** Refuerzos del lado 1. */
  waves: { at: number; army: Army }[];
  ticks: number;
  /** Quién gana si se acaba el tiempo. */
  tie: 0 | 1;
  boss?: { hp: number; dps: number };
}
/** Orden del jugador: una habilidad de su dragona o tocar retirada. */
export interface Order { k: number; s: SkillId | "retira"; x: number; y: number; dx: number; dy: number }

export interface Squad {
  id: number;
  side: 0 | 1;
  u: UnitId;
  def: UnitDef;
  role: Role;
  n0: number;
  /** Vida de una unidad, ya con mejoras. */
  hp1: number;
  pool: number;
  max: number;
  x: number;
  y: number;
  hx: number;
  hy: number;
  r: number;
  tgt: Squad | null;
  stun: number;
  slow: number;
  burn: number;
  burnK: number;
  buff: number;
  shield: number;
  cd: number;
  dmg: number;
  /** Un tirador alcanzado cuerpo a cuerpo. */
  touch: boolean;
  /** Daño de ahogados en este instante: los que caen por él se levantan de su lado. */
  bite: number;
  biter: Squad | null;
  flank: boolean;
  fighting: boolean;
  hitK: number;
  walling: boolean;
}
export interface Drake {
  side: 0 | 1;
  s: DragonSnap;
  hp: number;
  en: number;
  st: "vuelo" | SkillId | "fuera";
  k0: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  cd: number;
  roarK: number;
  spits: number;
}
export type Ev =
  | { k: "shot"; a: number; b: number; u: UnitId | "dragon" | "muro"; side: 0 | 1; ticks: number }
  | { k: "boom"; x: number; y: number; r: number; u: UnitId | "dragon" }
  | { k: "skill"; side: 0 | 1; s: SkillId; line: LineId | null; x: number; y: number; dx: number; dy: number; chain?: [number, number][] }
  | { k: "burn"; side: 0 | 1; x: number; y: number; dx: number; dy: number; line: LineId | null }
  | { k: "wave"; n: number }
  | { k: "wallDown"; side: 0 | 1 }
  | { k: "drakeOut"; side: 0 | 1 }
  | { k: "heal"; id: number }
  | { k: "rise"; id: number; n: number; x: number; y: number }
  | { k: "panic"; side: 0 | 1 }
  | { k: "end"; win: 0 | 1 };
interface Shot { at: number; side: 0 | 1; to: Squad | null; drake: boolean; dmg: number; splash: number; u: UnitId | "dragon" | "muro" }

export const BREATH_HALF = 9;
export const BREATH_WIDE = 3.4;
export const DIVE_R = 4.8;
export const ROAR_R = 15;
/** Ticks entre la orden y cada tramo quemado. */
export const BREATH_AT = [9, 12, 15] as const;
export const DIVE_AT = 12;
const SWOOP = 26;

const splitOf = (role: Role, n: number): number => (role === "jefe" || role === "carga" ? 1 : role === "mole" || role === "aire" ? (n <= 2 ? 1 : n <= 8 ? 2 : 3) : n <= 9 ? 1 : n <= 40 ? 2 : 3);
const ROW: Record<Role, number> = { mole: 15, linea: 18, jefe: 21, apoyo: 25, tiro: 28, monta: 20, aire: 31, carga: 34 };
const ORDER: UnitId[] = ["golem", "gigante", "minotauro", "alabardero", "hachero", "recluta", "ahogado", "sargazo", "farera", "anclas", "nacar", "nigromante", "arquero", "arponero", "mago", "caballero", "sabueso", "aguila", "gargola", "porteador"];

/** Lo que vuela baja a pegar: el tiro, las alabardas y otros voladores lo alcanzan bien; el resto, solo a manotazos cuando lo tiene encima. */
const reaches = (s: Squad, e: Squad): boolean => e.role !== "aire" || s.def.rng > 4 || s.role === "aire" || s.u === "alabardero" || s.role === "jefe";
/** Parte del daño que un cuerpo a cuerpo de tierra le hace a lo que vuela. */
const SWAT = 0.45;
/** Tropa que da la cara por los que tiran de lejos. */
const covers = (r: Role): boolean => r === "linea" || r === "mole" || r === "monta" || r === "jefe";
/** Daño extra que recibe un tirador sin defensa. */
const PANIC_HURT = 2.4;
/** Desde lo alto de una muralla en pie se tira más lejos: quien ataca cruza ese trecho sin poder contestar. */
const HIGH = 1.3;
/** Cuánto les dura el susto desde el último golpe. */
const PANIC_TICKS = 60;
/** Caídos por ahogados que se levantan de su lado. */
const RISE = 0.5;
/** Cuántos pasos de más camina alguien por pegarle a su presa favorita. */
const LIKES: Partial<Record<Role | UnitId, Partial<Record<Role, number>>>> = {
  monta: { tiro: 16, apoyo: 13 },
  tiro: { aire: 7, monta: 4, jefe: 2 },
  aire: { tiro: 18, apoyo: 14, mole: 4 },
  alabardero: { monta: 12, aire: 12 },
};

export class Battle {
  cfg: BattleCfg;
  k = 0;
  squads: Squad[] = [];
  drakes: [Drake | null, Drake | null] = [null, null];
  wall: { side: 0 | 1; hp: number; max: number; dps: number; y: number; cd: number; dmg: number } | null;
  over = false;
  win: 0 | 1 = 1;
  ev: Ev[] = [];
  /** Daño hecho al jefe mundial. */
  bossDmg = 0;
  start: [number, number] = [1, 1];
  orders: Order[] = [];
  /** Si es verdadero, la dragona del lado 0 decide sola. */
  auto: boolean;
  fled = false;
  /** Pánico entre los tiradores de cada lado. */
  panic: [boolean, boolean] = [false, false];
  private panicK: [number, number] = [-1, -1];
  private shots: Shot[] = [];
  private pend: Order[] = [];
  /** Órdenes ya sabidas que faltan por aplicar (repeticiones), en orden de tick. */
  script: Order[] = [];
  private wavesLeft: BattleCfg["waves"];
  private nid = 1;

  constructor(cfg: BattleCfg, auto = true) {
    this.cfg = cfg;
    this.auto = auto;
    this.wavesLeft = [...cfg.waves].sort((a, b) => a.at - b.at);
    this.wall = cfg.wall ? { side: cfg.wall.side, hp: cfg.wall.hp, max: cfg.wall.hp, dps: cfg.wall.dps, y: cfg.wall.side === 0 ? -13 : 13, cd: 10, dmg: 0 } : null;
    for (const side of [0, 1] as const) {
      this.deploy(side, cfg.sides[side].army);
      const d = cfg.sides[side].dragon;
      if (d) this.drakes[side] = { side, s: d, hp: d.hp, en: 50, st: "vuelo", k0: 0, x: 0, y: side === 0 ? -38 : 38, dx: 0, dy: side === 0 ? 1 : -1, cd: 14, roarK: -999, spits: 0 };
    }
    this.start = [this.strength(0), this.strength(1)];
  }

  private deploy(side: 0 | 1, army: Army): void {
    const S = this.cfg.sides[side];
    const dir = side === 0 ? 1 : -1;
    const rows = new Map<number, Squad[]>();
    for (const u of ORDER) {
      const n = Math.floor(army[u] ?? 0);
      if (n <= 0) continue;
      const def = UNITS[u];
      const parts = splitOf(def.role, n);
      const melee = def.role === "linea" || def.role === "mole";
      const hpF = S.form === "cuna" ? 0.93 : S.form === "abanico" && melee ? 0.93 : 1;
      for (let i = 0; i < parts; i++) {
        const cnt = Math.floor(n / parts) + (i < n % parts ? 1 : 0);
        const hp1 = u === "nacar" && this.cfg.boss ? this.cfg.boss.hp : def.hp * S.mods.hp * hpF * (def.role === "mole" ? S.mods.mole : u === "caballero" ? S.mods.cab : 1);
        const s: Squad = {
          id: this.nid++, side, u, def, role: def.role, n0: cnt, hp1, pool: hp1 * cnt, max: hp1 * cnt,
          x: 0, y: 0, hx: 0, hy: 0, r: def.role === "jefe" ? (u === "nacar" ? 5 : 2) : Math.min(4.2, 1 + Math.sqrt(cnt) * (def.role === "mole" || def.role === "aire" ? 0.62 : 0.24)),
          tgt: null, stun: 0, slow: 0, burn: 0, burnK: 0, buff: 0, shield: 0, cd: 4 + ((this.nid * 3) % 9), dmg: 0, touch: false, bite: 0, biter: null, flank: def.role === "monta", fighting: false, hitK: -99, walling: false,
        };
        const row = ROW[def.role];
        rows.set(row, [...(rows.get(row) ?? []), s]);
        this.squads.push(s);
      }
    }
    for (const [row, list] of rows) {
      const wide = S.form === "abanico" && row === 28 ? 8.4 : S.form === "muro" && row <= 18 ? 6 : 7;
      const gap = Math.min(wide, 32 / Math.max(1, list.length - 1 || 1));
      list.forEach((s, i) => {
        const o = i - (list.length - 1) / 2;
        s.x = s.role === "monta" ? (i % 2 ? 13.5 : -13.5) + (i > 1 ? (i % 2 ? -4 : 4) : 0) : o * gap;
        let y = row;
        if (S.form === "cuna" && row <= 18) y += Math.abs(o) * 2.4 - 1.5;
        if (this.wall && this.wall.side === side && s.role !== "aire") y = s.role === "tiro" || s.role === "apoyo" ? 17 + (row - 25) * 0.6 : s.role === "carga" ? 26 : row - 9;
        s.y = -dir * y;
        s.hx = s.x;
        s.hy = s.y;
      });
    }
  }

  alive(s: Squad): number {
    return s.pool <= 0 ? 0 : Math.ceil(s.pool / s.hp1 - 1e-9);
  }
  strength(side: 0 | 1): number {
    let v = 0;
    for (const s of this.squads) if (s.side === side && s.pool > 0) v += s.pool * Math.max(1, s.def.dps);
    if (side === 1) for (const w of this.wavesLeft) for (const u in w.army) v += (w.army[u as UnitId] ?? 0) * UNITS[u as UnitId].hp * Math.max(1, UNITS[u as UnitId].dps);
    return v;
  }

  /** Pide una orden para el siguiente tick. Devuelve si se aceptó. */
  order(s: SkillId, x: number, y: number, dx: number, dy: number): boolean {
    if (!this.can(0, s) || this.over) return false;
    const l = Math.sqrt(dx * dx + dy * dy);
    const o: Order = { k: this.k + 1, s, x: Math.fround(Math.max(-FIELD_X, Math.min(FIELD_X, x))), y: Math.fround(Math.max(-FIELD_Y, Math.min(FIELD_Y, y))), dx: Math.fround(l > 0 ? dx / l : 0), dy: Math.fround(l > 0 ? dy / l : 1) };
    this.pend.push(o);
    return true;
  }
  /** Toca retirada: se pierde la batalla, pero vuelve parte de los que quedan. */
  flee(): boolean {
    if (this.over || this.pend.some((o) => o.s === "retira")) return false;
    this.pend.push({ k: this.k + 1, s: "retira", x: 0, y: 0, dx: 0, dy: 1 });
    return true;
  }
  can(side: 0 | 1, s: SkillId): boolean {
    const d = this.drakes[side];
    return !!d && d.st === "vuelo" && d.en >= SKILLS[s].cost && d.s.lvl >= SKILLS[s].lvl;
  }

  step(): void {
    if (this.over) return;
    this.ev = [];
    this.k++;
    while (this.script.length && this.script[0]!.k <= this.k) {
      const o = this.script.shift()!;
      if (o.k === this.k) this.pend.push(o);
    }
    while (this.wavesLeft.length && this.wavesLeft[0]!.at <= this.k) {
      this.deploy(1, this.wavesLeft.shift()!.army);
      this.ev.push({ k: "wave", n: this.cfg.waves.length - this.wavesLeft.length });
    }
    for (const o of this.pend) {
      if (o.k !== this.k) continue;
      if (o.s === "retira") {
        this.orders.push(o);
        this.over = this.fled = true;
        this.win = 1;
        this.ev.push({ k: "end", win: 1 });
        return;
      }
      if (this.cast(0, o)) this.orders.push(o);
    }
    this.pend = this.pend.filter((o) => o.k > this.k);
    this.fear();
    this.drakeStep(0);
    this.drakeStep(1);
    this.shotStep();
    for (const s of this.squads) if (s.pool > 0) this.squadStep(s);
    this.wallStep();
    this.settle();
    this.check();
  }

  /** Repite la batalla completa con las órdenes dadas. */
  run(orders: Order[] = []): this {
    this.script = [...orders];
    while (!this.over) this.step();
    return this;
  }

  survivors(side: 0 | 1): Army {
    const out: Army = {};
    for (const s of this.squads) if (s.side === side) out[s.u] = (out[s.u] ?? 0) + this.alive(s);
    if (side === 1) for (const w of this.wavesLeft) for (const u in w.army) out[u as UnitId] = (out[u as UnitId] ?? 0) + (w.army[u as UnitId] ?? 0);
    return out;
  }
  /** Salud final de la dragona de un lado, de 0 a 1. */
  drakeHp(side: 0 | 1): number {
    const d = this.drakes[side];
    return d ? Math.max(0, d.hp) / d.s.hpMax : 0;
  }

  /* ---------------------------------------------------------------- escuadras */

  private dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }
  /** Quién alcanzó a los que tiran, y si queda alguien al frente que los cubra. */
  private fear(): void {
    for (const side of [0, 1] as const) {
      let cover = false;
      let hit = false;
      for (const s of this.squads) {
        if (s.side !== side || s.pool <= 0) continue;
        if (covers(s.role)) cover = true;
        if (s.role !== "tiro") continue;
        s.touch = false;
        for (const e of this.squads) {
          if (e.side === side || e.pool <= 0 || e.def.rng > 4 || e.role === "carga" || e.role === "apoyo") continue;
          if (this.dist(s, e) <= e.def.rng + (s.r + e.r) * 0.6 + 0.2) {
            s.touch = true;
            hit = true;
            break;
          }
        }
      }
      if (hit && !cover) this.panicK[side] = this.k + PANIC_TICKS;
      const p = this.k < this.panicK[side] && !cover;
      if (p && !this.panic[side]) this.ev.push({ k: "panic", side });
      this.panic[side] = p;
    }
  }
  private pickTarget(s: Squad): Squad | null {
    let best: Squad | null = null;
    let bd = 1e9;
    const like = LIKES[s.u] ?? LIKES[s.role];
    for (const e of this.squads) {
      if (e.side === s.side || e.pool <= 0) continue;
      let d = this.dist(s, e) - (like?.[e.role] ?? 0) + (e.role === "carga" ? 30 : 0);
      // a lo que vuela no lo persigue quien no lo alcanza: solo se defiende si no hay nadie más cerca
      if (!reaches(s, e)) d += 14;
      if (s.u === "mago" && (e.role === "mole" || e.role === "jefe")) d -= 9;
      if (e === s.tgt) d -= 2.5;
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }
  /** A quién escoltan las alabardas: a sus tiradores, mientras quede una montura o un volador enemigo suelto. */
  private ward(s: Squad): Squad | null {
    let loose = false;
    let w: Squad | null = null;
    let bd = 1e9;
    for (const e of this.squads) {
      if (e.pool <= 0) continue;
      if (e.side !== s.side) loose ||= e.role === "monta" || e.role === "aire";
      else if (e.role === "tiro") {
        const d = Math.abs(e.x - s.hx);
        if (d < bd) {
          bd = d;
          w = e;
        }
      }
    }
    return loose ? w : null;
  }
  private mult(s: Squad, e: Squad): number {
    const S = this.cfg.sides[s.side];
    const E = this.cfg.sides[e.side];
    let m = (s.def.vs[e.role] ?? 1) * (1 - e.def.arm * (s.def.pierce ? 1 - s.def.pierce : 1));
    if (!reaches(s, e)) m *= SWAT;
    if (s.role === "tiro") m *= S.mods.tiro * (s.u === "mago" ? S.mods.mag : 1) * (S.form === "abanico" ? 1.14 : 1);
    else m *= S.mods.atk * (S.form === "cuna" ? 1.12 : 1);
    if (e.role === "tiro" && (e.touch || this.panic[e.side])) m *= PANIC_HURT;
    if (s.buff > 0) m *= 1.28;
    if (E.form === "muro" && (e.role === "linea" || e.role === "mole")) m *= 0.86;
    if (this.wall && this.wall.hp > 0 && this.wall.side === e.side && s.def.rng > 4 && (e.role === "tiro" || e.role === "apoyo")) m *= 0.6;
    return m;
  }
  private hurt(e: Squad, d: number): void {
    e.dmg += d;
    e.hitK = this.k;
  }

  private squadStep(s: Squad): void {
    s.fighting = false;
    s.walling = false;
    if (s.burnK > 0) {
      s.burnK--;
      this.hurt(s, s.burn * TICK);
    }
    if (s.buff > 0) s.buff--;
    if (s.slow > 0) s.slow--;
    if (s.cd > 0) s.cd--;
    if (s.stun > 0) {
      s.stun--;
      return;
    }
    if (s.role === "carga") return;
    if (s.role === "tiro" && (s.touch || this.panic[s.side])) {
      s.fighting = s.touch;
      return;
    }
    if (!s.tgt || s.tgt.pool <= 0 || (this.k + s.id) % 6 === 0) s.tgt = this.pickTarget(s);
    const n = this.alive(s);
    const S = this.cfg.sides[s.side];
    const dir = s.side === 0 ? 1 : -1;
    const def = s.def;
    const up = this.wall && this.wall.side === s.side && this.wall.hp > 0 && s.role === "tiro";
    const rng = def.rng * (def.rng > 4 ? S.mods.rng * (S.form === "abanico" ? 1.06 : 1) * (up ? HIGH : 1) : 1);

    if (def.heal && s.cd === 0) {
      let w: Squad | null = null;
      let low = 0.985;
      for (const f of this.squads) {
        if (f.side !== s.side || f.pool <= 0 || f.role === "jefe" || f === s) continue;
        const p = f.pool / f.max;
        if (p < low && this.dist(s, f) < 11) {
          low = p;
          w = f;
        }
      }
      if (w) {
        w.pool = Math.min(w.max, w.pool + n * def.heal);
        this.ev.push({ k: "heal", id: w.id });
      }
      s.cd = 10;
    }

    const t = s.tgt;
    let gx = s.x;
    let gy = s.y;
    let go = false;
    if (t) {
      const reach = rng + (s.r + t.r) * 0.6;
      const d = this.dist(s, t);
      if (d <= reach) {
        s.fighting = true;
        s.flank = false;
        if (def.rng > 4 && s.role !== "jefe") {
          if (s.cd === 0 && !def.heal) {
            s.cd = 12;
            const ticks = Math.max(2, Math.round(d / 2.6));
            this.shots.push({ at: this.k + ticks, side: s.side, to: t, drake: false, dmg: n * def.dps * 1.2 * this.mult(s, t), splash: def.splash ?? 0, u: s.u });
            this.ev.push({ k: "shot", a: s.id, b: t.id, u: s.u, side: s.side, ticks });
          } else if (def.heal) this.hurt(t, n * def.dps * TICK * this.mult(s, t));
        } else if (s.role === "jefe" && def.rng > 4) {
          if (s.cd === 0) {
            const every = s.u === "nacar" ? 26 : 16;
            s.cd = every;
            const dps = s.u === "nacar" && this.cfg.boss ? this.cfg.boss.dps : def.dps;
            const ticks = Math.max(3, Math.round(d / 2));
            this.shots.push({ at: this.k + ticks, side: s.side, to: t, drake: false, dmg: dps * every * TICK * this.mult(s, t), splash: def.splash ?? 0, u: s.u });
            this.ev.push({ k: "shot", a: s.id, b: t.id, u: s.u, side: s.side, ticks });
          }
        } else {
          const base = n * def.dps * TICK;
          const hit = base * this.mult(s, t);
          this.hurt(t, hit);
          if (s.u === "ahogado") {
            t.bite += hit;
            t.biter = s;
          }
          if (def.splash) for (const e of this.squads) if (e !== t && e.side !== s.side && e.pool > 0 && reaches(s, e) && this.dist(e, t) < def.splash + e.r * 0.6) this.hurt(e, base * 0.4 * this.mult(s, e));
        }
      } else {
        go = true;
        gx = t.x;
        gy = t.y;
        if (s.flank) {
          const front = (t.y - s.y) * dir;
          if (front < 7) s.flank = false;
          else {
            gx = s.hx < 0 ? -15.5 : 15.5;
            gy = t.y;
            if (Math.abs(s.x) < 12) gy = s.y + dir * 3;
          }
        }
      }
    }
    if (s.role === "apoyo") {
      let f: Squad | null = null;
      let bd = 1e9;
      for (const e of this.squads) {
        if (e.side !== s.side || e.pool <= 0 || e.role === "apoyo" || e.role === "aire" || e.role === "monta") continue;
        const d = this.dist(s, e) - (e.role === "linea" || e.role === "mole" ? 8 : 0);
        if (d < bd) {
          bd = d;
          f = e;
        }
      }
      if (f) {
        gx = f.x;
        gy = f.y - dir * 5.5;
        const dd = this.dist(s, { x: gx, y: gy });
        go = dd > 1.5;
      }
    }
    if (go && t && s.u === "alabardero") {
      const w = this.ward(s);
      if (w && this.dist(t, w) > 12) {
        gx = w.x;
        gy = w.y + dir * 4;
        go = this.dist(s, { x: gx, y: gy }) > 1;
      }
    }
    const hold = this.wall && this.wall.side === s.side && this.wall.hp > 0 && s.role !== "aire";
    if (hold && go) {
      const near = t ? this.dist(s, t) : 99;
      if (s.role === "tiro" || s.role === "apoyo" || (near > 13 && this.k - s.hitK > 12)) {
        gx = s.hx;
        gy = s.hy;
        go = this.dist(s, { x: gx, y: gy }) > 0.6;
      }
    }
    if (go) {
      const dx = gx - s.x;
      const dy = gy - s.y;
      const l = Math.sqrt(dx * dx + dy * dy);
      let sp = def.spd * TICK * (s.slow > 0 ? 0.45 : 1);
      if (S.form === "muro" && (s.role === "linea" || s.role === "mole")) sp *= 0.86;
      if (S.form === "cuna" && def.rng <= 4) sp *= 1.14;
      const m = Math.min(1, sp / (l || 1));
      s.x += dx * m;
      s.y += dy * m;
    }
    const w = this.wall;
    if (w && w.hp > 0 && w.side !== s.side && s.role !== "aire") {
      const lim = w.y - dir * (1.2 + s.r * 0.5);
      if ((s.y - lim) * dir > 0) {
        s.y = lim;
        if (!s.fighting) {
          s.walling = true;
          s.fighting = true;
          w.dmg += n * def.dps * TICK * (s.role === "mole" || s.role === "jefe" ? 1.7 : 1) * S.mods.atk;
        }
      }
    }
  }

  /* ---------------------------------------------------------------- proyectiles */

  private shotStep(): void {
    const keep: Shot[] = [];
    for (const p of this.shots) {
      if (p.at > this.k) {
        keep.push(p);
        continue;
      }
      if (p.drake) {
        const d = this.drakes[p.side === 0 ? 1 : 0];
        if (d && d.st !== "fuera") d.hp -= p.dmg;
        continue;
      }
      const t = p.to!;
      if (t.pool > 0) this.hurt(t, p.dmg);
      if (p.splash) {
        this.ev.push({ k: "boom", x: t.x, y: t.y, r: p.splash, u: p.u === "muro" ? "mago" : p.u });
        for (const e of this.squads) if (e !== t && e.side !== p.side && e.pool > 0 && this.dist(e, t) < p.splash + e.r * 0.6) this.hurt(e, p.dmg * 0.4);
      }
    }
    this.shots = keep;
  }
  private wallStep(): void {
    const w = this.wall;
    if (!w || w.hp <= 0) return;
    w.hp -= w.dmg;
    w.dmg = 0;
    if (w.hp <= 0) {
      w.hp = 0;
      this.ev.push({ k: "wallDown", side: w.side });
      return;
    }
    if (--w.cd > 0) return;
    w.cd = 15;
    let t: Squad | null = null;
    let bd = 26;
    for (const e of this.squads) {
      if (e.side === w.side || e.pool <= 0) continue;
      const d = Math.abs(e.y - w.y) - (e.role === "aire" ? 6 : 0);
      if (d < bd) {
        bd = d;
        t = e;
      }
    }
    if (t) {
      const ticks = Math.max(2, Math.round(Math.abs(t.y - w.y) / 3));
      this.shots.push({ at: this.k + ticks, side: w.side, to: t, drake: false, dmg: w.dps * 1.5 * (1 - t.def.arm), splash: 0, u: "muro" });
      this.ev.push({ k: "shot", a: 0, b: t.id, u: "muro", side: w.side, ticks });
    }
  }

  /* ------------------------------------------------------------------ dragonas */

  private cast(side: 0 | 1, o: Order): boolean {
    if (o.s === "retira" || !this.can(side, o.s)) return false;
    const d = this.drakes[side]!;
    d.en -= SKILLS[o.s].cost;
    d.st = o.s;
    d.k0 = this.k;
    d.x = o.x;
    d.y = o.y;
    d.dx = o.dx;
    d.dy = o.dy;
    this.ev.push({ k: "skill", side, s: o.s, line: d.s.line, x: o.x, y: o.y, dx: o.dx, dy: o.dy });
    if (o.s === "rugido") {
      d.roarK = this.k;
      for (const s of this.squads) {
        if (s.pool <= 0) continue;
        if (s.side !== side) {
          if (this.dist(s, d) < ROAR_R + s.r) s.stun = Math.max(s.stun, s.role === "jefe" ? 8 : 24);
        } else {
          s.buff = 65;
          if (d.s.line === "basalto") s.shield = Math.max(s.shield, d.s.atk * 1.5);
        }
      }
    }
    return true;
  }
  private drakeStep(side: 0 | 1): void {
    const d = this.drakes[side];
    if (!d || d.st === "fuera") return;
    if (d.hp <= 0) {
      d.st = "fuera";
      this.ev.push({ k: "drakeOut", side });
      return;
    }
    d.en = Math.min(100, d.en + d.s.regen * TICK);
    const a = this.k - d.k0;
    if (d.st === "aliento") {
      const i = BREATH_AT.indexOf(a as never);
      if (i >= 0) this.breath(d, i);
      if (a === BREATH_AT[1]) this.flak(d, 0.75);
      if (a >= SWOOP) d.st = "vuelo";
    } else if (d.st === "picado") {
      if (a === DIVE_AT) {
        const dmg = d.s.atk * 6.5;
        this.ev.push({ k: "boom", x: d.x, y: d.y, r: DIVE_R, u: "dragon" });
        for (const e of this.squads) {
          if (e.side === side || e.pool <= 0) continue;
          const g = this.dist(e, d);
          if (g < DIVE_R + e.r * 0.7) {
            this.hurt(e, dmg * (g < e.r + 1.5 ? 1 : 0.55) * (1 - e.def.arm * 0.5));
            if (e.role !== "jefe") e.stun = Math.max(e.stun, 12);
          }
        }
        d.hp -= d.s.hpMax * 0.05;
        this.flak(d, 1.2);
      }
      if (a >= SWOOP) d.st = "vuelo";
    } else if (d.st === "rugido") {
      if (a >= 16) d.st = "vuelo";
    }
    if (d.st === "vuelo" && --d.cd <= 0) {
      d.cd = 24;
      this.spit(d);
    }
    if ((side === 1 || this.auto) && d.st === "vuelo" && this.k % 9 === 0 && this.k > 25) this.think(d);
  }
  /** El tiro enemigo cercano castiga a la dragona cuando baja. */
  private flak(d: Drake, secs: number): void {
    for (const e of this.squads) {
      if (e.side === d.side || e.pool <= 0 || e.stun > 0) continue;
      if (e.role !== "tiro" && e.role !== "aire" && !(e.role === "jefe" && e.def.rng > 4)) continue;
      if (this.dist(e, d) < e.def.rng + 3) d.hp -= this.alive(e) * (e.u === "nacar" && this.cfg.boss ? this.cfg.boss.dps * 0.5 : e.def.dps) * secs * 0.45 * (e.role === "tiro" ? this.cfg.sides[e.side].mods.tiro : 1);
    }
    if (this.wall && this.wall.side !== d.side && this.wall.hp > 0) d.hp -= this.wall.dps * secs;
  }
  private breath(d: Drake, part: number): void {
    const L = d.s.line;
    const base = d.s.atk * 2.3 * (L === "brasa" ? 1.35 : 1);
    if (L === "tormenta") {
      if (part !== 1) return;
      const seen: Squad[] = [];
      let from: { x: number; y: number } = d;
      let f = 1.5;
      for (let j = 0; j < 5; j++) {
        let t: Squad | null = null;
        let bd = j === 0 ? 9 : 11;
        for (const e of this.squads) {
          if (e.side === d.side || e.pool <= 0 || seen.includes(e)) continue;
          const g = this.dist(e, from) - e.r * 0.5;
          if (g < bd) {
            bd = g;
            t = e;
          }
        }
        if (!t) break;
        this.hurt(t, base * f * (1 - t.def.arm * 0.4));
        t.stun = Math.max(t.stun, t.role === "jefe" ? 3 : 8);
        seen.push(t);
        from = t;
        f *= 0.82;
      }
      this.ev.push({ k: "skill", side: d.side, s: "aliento", line: L, x: d.x, y: d.y, dx: d.dx, dy: d.dy, chain: seen.map((s) => [s.x, s.y]) });
      return;
    }
    const cx = d.x + d.dx * (part - 1) * 6;
    const cy = d.y + d.dy * (part - 1) * 6;
    this.ev.push({ k: "burn", side: d.side, x: cx, y: cy, dx: d.dx, dy: d.dy, line: L });
    for (const e of this.squads) {
      if (e.side === d.side || e.pool <= 0) continue;
      const ex = e.x - cx;
      const ey = e.y - cy;
      const along = Math.abs(ex * d.dx + ey * d.dy);
      const side = Math.abs(ex * d.dy - ey * d.dx);
      if (along <= 3 + e.r * 0.45 && side <= BREATH_WIDE + e.r * 0.55) {
        this.hurt(e, base * 0.72 * (1 - e.def.arm * 0.4));
        e.burn = Math.max(e.burn, d.s.atk * 0.2 * (L === "brasa" ? 2 : 1));
        e.burnK = 35;
        if (L === "basalto") e.slow = 55;
      }
    }
  }
  private spit(d: Drake): void {
    const foe = this.drakes[d.side === 0 ? 1 : 0];
    d.spits++;
    if (foe && foe.st !== "fuera" && d.spits % 2 === 0) {
      this.shots.push({ at: this.k + 9, side: d.side, to: null, drake: true, dmg: d.s.atk * 0.8, splash: 0, u: "dragon" });
      this.ev.push({ k: "shot", a: -1, b: -1, u: "dragon", side: d.side, ticks: 9 });
      return;
    }
    let t: Squad | null = null;
    let bd = 1e9;
    for (const e of this.squads) {
      if (e.side === d.side || e.pool <= 0) continue;
      const g = d.side === 0 ? e.y : -e.y;
      if (g < bd) {
        bd = g;
        t = e;
      }
    }
    if (!t) return;
    const ticks = Math.max(4, Math.round((bd + 36) / 5));
    this.shots.push({ at: this.k + ticks, side: d.side, to: t, drake: false, dmg: d.s.atk * 0.6 * (1 - t.def.arm * 0.4), splash: 2, u: "dragon" });
    this.ev.push({ k: "shot", a: -1, b: t.id, u: "dragon", side: d.side, ticks });
  }
  /** Cabeza de la dragona cuando nadie la dirige. */
  private think(d: Drake): void {
    const foes = this.squads.filter((e) => e.side !== d.side && e.pool > 0);
    if (!foes.length) return;
    const dy = d.side === 0 ? 1 : -1;
    // las del jugador entran por la misma puerta que sus órdenes, para que el servidor las repita igual
    const go = (s: SkillId, x: number, y: number, dx: number, ddy: number): void => {
      if (d.side === 0) this.order(s, x, y, dx, ddy);
      else this.cast(1, { k: this.k, s, x, y, dx, dy: ddy });
    };
    if (this.can(d.side, "picado") && d.hp > d.s.hpMax * 0.45) {
      const big = foes.find((e) => (e.role === "jefe" || e.role === "mole") && e.pool > d.s.atk * 4);
      if (big) return go("picado", big.x, big.y, 0, dy);
    }
    if (this.can(d.side, "rugido") && this.k - d.roarK > 140) {
      const busy = foes.filter((e) => e.fighting && this.dist(e, { x: 0, y: d.side === 0 ? 2 : -2 }) < ROAR_R).length;
      if (busy >= 3 || (busy >= 2 && d.en > 85)) return go("rugido", 0, d.side === 0 ? 2 : -2, 0, dy);
    }
    if (!this.can(d.side, "aliento")) return;
    const dmg = d.s.atk * 2.3;
    let best = 0;
    let bx = 0;
    let by = 0;
    let bdx = 0;
    for (const e of foes) {
      for (const lat of [0, 1]) {
        let v = 0;
        for (const o of foes) {
          const ex = o.x - e.x;
          const ey = o.y - e.y;
          const al = lat ? Math.abs(ex) : Math.abs(ey);
          const sd = lat ? Math.abs(ey) : Math.abs(ex);
          if (al < BREATH_HALF + o.r * 0.4 && sd < BREATH_WIDE + o.r * 0.5) v += Math.min(dmg, o.pool);
        }
        if (v > best) {
          best = v;
          bx = e.x;
          by = e.y;
          bdx = lat;
        }
      }
    }
    if (best > dmg * 1.4 || d.en > 88) go("aliento", bx, by, bdx, bdx ? 0 : dy);
  }

  /* -------------------------------------------------------------------- cierre */

  private settle(): void {
    const sq = this.squads;
    for (const s of sq) {
      if (s.pool <= 0) {
        s.dmg = 0;
        s.bite = 0;
        continue;
      }
      if (s.dmg > 0) {
        let d = s.dmg;
        s.dmg = 0;
        if (s.shield > 0) {
          const a = Math.min(s.shield, d);
          s.shield -= a;
          d -= a;
        }
        if (s.u === "nacar") this.bossDmg += Math.min(d, s.pool);
        const was = s.bite > 0 ? this.alive(s) : 0;
        s.pool -= d;
        if (s.bite > 0 && s.biter && s.biter.pool > 0 && s.role !== "mole" && s.role !== "jefe" && s.role !== "aire") {
          const n = (was - this.alive(s)) * Math.min(1, s.bite / d) * RISE;
          if (n > 0) {
            const b = s.biter;
            b.pool += n * b.hp1;
            if (b.pool > b.max) b.max = b.pool;
            this.ev.push({ k: "rise", id: b.id, n, x: s.x, y: s.y });
          }
        }
        const dk = this.drakes[s.side === 0 ? 1 : 0];
        if (dk && dk.st !== "fuera") dk.en = Math.min(100, dk.en + (d / Math.max(1, s.max)) * 9);
        if (s.pool <= 0) s.pool = 0;
      }
      s.bite = 0;
    }
    for (let i = 0; i < sq.length; i++) {
      const a = sq[i]!;
      if (a.pool <= 0 || a.role === "jefe") continue;
      for (let j = i + 1; j < sq.length; j++) {
        const b = sq[j]!;
        if (b.pool <= 0 || a.side !== b.side || (a.role === "aire") !== (b.role === "aire")) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = (a.r + b.r) * 0.62;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const d = Math.sqrt(d2) || 0.01;
        const p = Math.min(0.16, (min - d) * 0.25);
        const ux = d2 > 0.0001 ? dx / d : a.id < b.id ? 1 : -1;
        const uy = d2 > 0.0001 ? dy / d : 0;
        a.x -= ux * p;
        a.y -= uy * p;
        if (b.role !== "jefe") {
          b.x += ux * p;
          b.y += uy * p;
        }
      }
      a.x = Math.max(-FIELD_X, Math.min(FIELD_X, a.x));
      a.y = Math.max(-FIELD_Y, Math.min(FIELD_Y, a.y));
    }
  }
  private check(): void {
    let a = false;
    let b = this.wavesLeft.length > 0;
    for (const s of this.squads) {
      if (s.pool <= 0 || s.role === "carga") continue;
      if (s.side === 0) a = true;
      else b = true;
    }
    if (a && b && this.k < this.cfg.ticks) return;
    this.over = true;
    this.win = a && !b ? 0 : b && !a ? 1 : !a && !b ? 0 : this.cfg.tie;
    this.ev.push({ k: "end", win: this.win });
  }
}

export interface Forecast { win: boolean; loss: number; dead: Army; secs: number; drake: number; /** Daño al jefe mundial. */ boss: number }
/** Lo que pasará si la dragona pelea sola. Como no hay azar, es exacto. */
export function forecast(cfg: BattleCfg): Forecast {
  const b = new Battle(cfg, true).run();
  const left = b.survivors(0);
  const dead: Army = {};
  let total = 0;
  let lost = 0;
  for (const u in cfg.sides[0].army) {
    const n = cfg.sides[0].army[u as UnitId] ?? 0;
    const d = b.win === 0 || cfg.boss ? n - (left[u as UnitId] ?? 0) : n;
    if (d > 0) dead[u as UnitId] = d;
    total += n * UNITS[u as UnitId].hp;
    lost += d * UNITS[u as UnitId].hp;
  }
  return { win: b.win === 0, loss: total ? lost / total : 0, dead, secs: b.k * TICK, drake: b.drakeHp(0), boss: Math.round(b.bossDmg) };
}
/** Valida las órdenes que manda un navegador antes de repetir la batalla. */
export function cleanOrders(raw: unknown): Order[] {
  if (!Array.isArray(raw)) return [];
  const out: Order[] = [];
  let last = 0;
  for (const o of raw.slice(0, 200)) {
    if (!o || typeof o !== "object") continue;
    const { k, s, x, y, dx, dy } = o as Order;
    if (!Number.isInteger(k) || k <= last || k > 6000 || !(own(SKILLS, s) || s === "retira")) continue;
    if (![x, y, dx, dy].every((v) => typeof v === "number" && Number.isFinite(v))) continue;
    if (Math.abs(x) > FIELD_X || Math.abs(y) > FIELD_Y || dx * dx + dy * dy > 1.02) continue;
    out.push({ k, s, x, y, dx, dy });
    last = k;
  }
  return out;
}
export const formName = (f: FormId): string => FORMS[f].name;
