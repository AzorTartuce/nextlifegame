import { t } from '../../i18n';
import { ageYears, changeMoney, changeStats, clamp, formatMoney, pushFeed } from '../core';
import { CREW_COST, CREW_WAGE, LAWYER_FEE, MAX_CREW, MAX_LEVEL, MAX_TURF, opById, type OpDef } from '../data/crimeops';
import { chance, rint, rrange } from '../rng';
import type { CrimeExt, Deltas, GameState } from '../types';
import { arrest } from './crime';
import { addAddiction } from './health';
import { bump, changeKarma, queueDeath } from './lifestate';

export const ext = (g: GameState): CrimeExt => g.life.crime.ext;

/** Dinheiro de origem ilegal que entrou no bolso. */
export function addDirty(g: GameState, amount: number) {
  if (amount > 0) ext(g).dirty += amount;
}

export const ownedOp = (g: GameState, id: string) => ext(g).ops.find((o) => o.id === id) ?? null;
export const opCost = (g: GameState, def: OpDef) => {
  const o = ownedOp(g, def.id);
  return o ? Math.round(def.setup * o.level * 1.5) : def.setup;
};
const cop = (g: GameState) => ext(g).cop > 0;

/** Renda esperada (média, líquida de custos) de um negócio com os bônus atuais. */
export function opMonthly(g: GameState, id: string): number {
  const o = ownedOp(g, id);
  if (!o) return 0;
  const def = opById(id);
  return Math.round(((def.income[0] + def.income[1]) / 2) * o.level * incomeMult(g) * 0.75);
}

function incomeMult(g: GameState): number {
  const e = ext(g);
  return 1 + Math.min(0.6, e.crew * 0.08) + e.turf * 0.1 + (g.life.crime.gang ? 0.15 : 0) + e.rep / 500;
}

/** Calor mensal estimado de todos os negócios. */
export const opsHeat = (g: GameState) => ext(g).ops.reduce((s, o) => s + opById(o.id).heat * Math.pow(o.level, 0.8) * (cop(g) ? 0.5 : 1), 0);

export function buildOp(g: GameState, id: string): string {
  const def = opById(id);
  const e = ext(g);
  const o = ownedOp(g, id);
  if (o) {
    if (o.level >= MAX_LEVEL) return t('O negócio já está no nível máximo.');
    o.level += 1;
    changeKarma(g, -2);
    const msg = t('Você ampliou o negócio: {n} (nível {l}).', { n: t(def.name), l: o.level });
    pushFeed(g, def.icon, msg, 'bad');
    return msg;
  }
  e.ops.push({ id, level: 1, since: g.t });
  changeKarma(g, -5);
  bump(g, 'crimeOps');
  const msg = t('Você montou um negócio ilegal: {n}.', { n: t(def.name) });
  pushFeed(g, def.icon, msg, 'bad');
  return msg;
}

export function closeOp(g: GameState, id: string): string {
  const e = ext(g);
  e.ops = e.ops.filter((o) => o.id !== id);
  if (!e.ops.length) { e.crew = Math.min(e.crew, g.life.crime.gang ? e.crew : 0); }
  const msg = t('Você encerrou o negócio: {n}.', { n: t(opById(id).name) });
  pushFeed(g, '🚪', msg, 'info');
  return msg;
}

export function hireCrew(g: GameState): string {
  const e = ext(g);
  if (e.crew >= MAX_CREW) return t('Sua equipe já está completa.');
  if (chance(g, 0.12)) {
    changeMoney(g, -Math.round(CREW_COST * 0.4));
    const msg = t('O contratado era um informante da polícia. Você perdeu dinheiro e ganhou calor.');
    g.life.crime.heat = clamp(g.life.crime.heat + 12);
    pushFeed(g, '🐀', msg, 'bad');
    return msg;
  }
  e.crew += 1;
  const msg = t('Você recrutou um novo subordinado. Equipe: {n}.', { n: e.crew });
  pushFeed(g, '🧑‍🤝‍🧑', msg, 'info');
  return msg;
}

export function expandTurf(g: GameState): string {
  const e = ext(g);
  if (e.turf >= MAX_TURF) return t('Você já controla todo o território possível.');
  const p = clamp(0.45 + e.crew * 0.04 + g.player.stats.saude / 500 - e.turf * 0.04, 0.15, 0.85);
  g.life.crime.heat = clamp(g.life.crime.heat + 10);
  changeKarma(g, -6);
  if (chance(g, p)) {
    e.turf += 1;
    e.rep = clamp(e.rep + 5);
    const msg = t('Você tomou um novo pedaço de território. Território: {n}.', { n: e.turf });
    pushFeed(g, '🗺️', msg, 'bad');
    return msg;
  }
  changeStats(g, { saude: -rint(g, 8, 20), estresse: 10 });
  if (e.crew > 0 && chance(g, 0.5)) e.crew -= 1;
  const msg = t('A disputa por território deu errado: você apanhou e perdeu gente.');
  pushFeed(g, '👊', msg, 'bad');
  return msg;
}

export function hireLawyer(g: GameState): string {
  ext(g).lawyer = true;
  const msg = t('Você contratou um advogado criminalista de confiança.');
  pushFeed(g, '👔', msg, 'info');
  return msg;
}
export function dismissLawyer(g: GameState): string {
  ext(g).lawyer = false;
  return t('Você dispensou o advogado.');
}

/** Suborno a policiais: baixa o calor e, se der certo, rende proteção por alguns meses. */
export function bribeCop(g: GameState): string {
  const e = ext(g);
  const c = g.life.crime;
  changeKarma(g, -3);
  e.bribes += 1;
  bump(g, 'bribes');
  if (chance(g, clamp(0.62 - e.bribes * 0.01 + g.player.stats.carisma / 600, 0.3, 0.8))) {
    c.heat = clamp(c.heat - 30);
    e.cop = 6;
    const msg = t('O policial aceitou a propina: a atenção caiu e você ganhou seis meses de proteção.');
    pushFeed(g, '🚔', msg, 'bad');
    return msg;
  }
  if (chance(g, 0.3) && c.heat > 15) {
    pushFeed(g, '🚓', t('O policial era honesto e te denunciou.'), 'bad');
    arrest(g, c.last ?? 'golpe_online', 'investigacao');
    return t('O policial era honesto e te denunciou.');
  }
  c.heat = clamp(c.heat + 8);
  const msg = t('O policial pegou o dinheiro e sumiu. Você só atraiu mais atenção.');
  pushFeed(g, '🚓', msg, 'bad');
  return msg;
}

export function launderCap(g: GameState): number {
  const co = g.company;
  if (!co) return 0;
  return Math.max(8000, Math.round((co.last?.revenue ?? 0) * 1.5));
}

/** Lava dinheiro pela empresa de fachada (a do jogador, sem mexer na empresa): cobra uma taxa e pode atrair o fisco. */
export function launder(g: GameState, fee: number): string {
  const e = ext(g);
  let amount = Math.min(e.dirty, launderCap(g), g.money);
  if (amount < 500) return t('Não há dinheiro sujo suficiente para lavar.');
  if (g.money < amount * fee) amount = Math.floor(g.money / fee);
  const cost = Math.round(amount * fee);
  changeMoney(g, -cost);
  e.dirty = Math.max(0, e.dirty - amount);
  e.laundered += amount;
  e.lastLaunder = g.t;
  bump(g, 'launderedK', Math.round(amount / 1000));
  if (chance(g, clamp((0.04 + amount / 400000) * (cop(g) ? 0.6 : 1), 0.03, 0.25))) {
    const fine = Math.min(g.money, Math.round(amount * 0.15));
    changeMoney(g, -fine);
    g.life.crime.heat = clamp(g.life.crime.heat + 18);
    changeKarma(g, -2);
    const msg = t('A lavagem de {v} chamou a atenção do fisco: multa de {f} e mais calor.', { v: formatMoney(amount), f: formatMoney(fine) });
    pushFeed(g, '🧾', msg, 'bad');
    if (chance(g, 0.3)) arrest(g, 'falsificar', 'investigacao');
    return msg;
  }
  const msg = t('Você lavou {v} pela empresa de fachada, pagando {f} de taxa.', { v: formatMoney(amount), f: formatMoney(cost) });
  pushFeed(g, '🧼', msg, 'info');
  return msg;
}

/** Bônus de absolvição de ter um criminalista de confiança. */
export const lawyerEdge = (g: GameState) => (ext(g).lawyer ? 0.18 : 0);

/** Delação premiada: pena bem menor, mas o grupo e os negócios caem junto. */
export function snitchDeal(g: GameState) {
  const e = ext(g);
  const c = g.life.crime;
  c.gang = null;
  c.informant = true;
  e.ops = [];
  e.crew = 0;
  e.turf = 0;
  e.rep = 0;
  changeKarma(g, 2);
  pushFeed(g, '🐀', t('Você fez uma delação premiada: entregou o esquema em troca de uma pena menor.'), 'info');
}

// ---------- Mês a mês ----------

function bust(g: GameState, def: OpDef) {
  const e = ext(g);
  e.ops = e.ops.filter((o) => o.id !== def.id);
  const c = g.life.crime;
  const loss = Math.min(g.money, Math.round(((def.income[0] + def.income[1]) / 2) * 2));
  changeMoney(g, -loss);
  e.dirty = Math.max(0, e.dirty - loss);
  e.rep = clamp(e.rep - 10);
  if (!c.prison && !c.fugitive && !c.trial && chance(g, 0.5 + c.heat / 300)) {
    pushFeed(g, '🚨', t('A polícia estourou seu negócio: {n}.', { n: t(def.name) }), 'bad');
    arrest(g, def.crime, 'investigacao');
  } else pushFeed(g, '🚨', t('A polícia desmontou seu negócio ({n}), mas você escapou a tempo.', { n: t(def.name) }), 'bad');
}

function rivalRaid(g: GameState, acc: Deltas) {
  const e = ext(g);
  const c = g.life.crime;
  const inPrison = !!c.prison;
  const resist = clamp(0.35 + e.crew * 0.05 + e.turf * 0.03 + (inPrison ? -0.1 : g.player.stats.saude / 500), 0.1, 0.85);
  if (chance(g, resist)) {
    e.rep = clamp(e.rep + 3);
    if (!inPrison) c.heat = clamp(c.heat + 4);
    pushFeed(g, '🛡️', t('Uma gangue rival atacou seu território e sua equipe resistiu.'), 'info');
    return;
  }
  const loss = Math.min(g.money, Math.round(rrange(g, 1500, 6000) * Math.max(1, e.ops.length)));
  changeMoney(g, -loss, acc);
  e.dirty = Math.max(0, e.dirty - loss);
  if (e.crew > 0 && chance(g, 0.5)) e.crew -= 1;
  if (e.turf > 0 && chance(g, 0.35)) e.turf -= 1;
  if (!inPrison) {
    changeStats(g, { saude: -rint(g, 5, 15), estresse: 8 }, acc);
    if (chance(g, 0.02)) { queueDeath(g, 'tiroteio'); return; }
  }
  pushFeed(g, '💥', t('Uma gangue rival invadiu seu território e levou {v}.', { v: formatMoney(loss) }), 'bad');
}

export function crimeOpsTick(g: GameState, acc: Deltas) {
  const e = ext(g);
  const c = g.life.crime;

  // Menor que vira adulto: a ficha juvenil é selada, salvo reincidência.
  if (ageYears(g) >= 18 && e.juvRecord > 0) {
    if (e.juvRecord >= 3) c.record += 1;
    e.juvRecord = 0;
  }
  if (e.probation > 0 && !c.prison) e.probation -= 1;
  if (e.cop > 0) e.cop -= 1;
  e.rep = Math.max(0, e.rep - 0.4);
  if (e.lawyer) {
    if (g.money >= LAWYER_FEE) changeMoney(g, -LAWYER_FEE, acc);
    else { e.lawyer = false; pushFeed(g, '👔', t('Sem pagar a mensalidade, o advogado largou o seu caso.'), 'bad'); }
  }
  // O dinheiro gasto vira limpo: o sujo nunca passa do saldo.
  e.dirty = Math.min(e.dirty, Math.max(0, g.money));

  if (!e.ops.length) {
    if (e.crew > 0 && !c.gang) e.crew = Math.max(0, e.crew - 1);
  } else {
    if (e.crew > 0) changeMoney(g, -CREW_WAGE * e.crew, acc);
    const away = c.prison ? 0.4 : c.fugitive ? 0.5 : 1;
    let net = 0;
    for (const o of [...e.ops]) {
      const def = opById(o.id);
      let gain = Math.round(rrange(g, def.income[0], def.income[1]) * o.level * incomeMult(g) * away * 0.75);
      if (c.gang) {
        const tribute = Math.round(gain * 0.2);
        gain -= tribute;
        c.gang.loyalty = clamp(c.gang.loyalty + 0.5);
      }
      net += gain;
      if (!c.prison) c.heat = clamp(c.heat + def.heat * Math.pow(o.level, 0.8) * (cop(g) ? 0.5 : 1));
      if (def.drug && !c.prison && chance(g, 0.012)) {
        addAddiction(g, 'drogas', 6);
        pushFeed(g, '💉', t('Mexer com isso tão de perto te levou a experimentar. O vício chegou.'), 'bad');
      }
      const p = def.bust * (1 + 0.15 * (o.level - 1)) * (1 + 0.04 * e.crew) * (1 + c.heat / 100) * (cop(g) ? 0.5 : 1);
      if (chance(g, p)) bust(g, def);
    }
    if (net > 0) {
      changeMoney(g, net, acc);
      addDirty(g, net);
      e.rep = clamp(e.rep + 0.8);
    }
    if (chance(g, (0.025 + e.turf * 0.012 + e.ops.length * 0.005) * (c.prison ? 1.6 : 1))) rivalRaid(g, acc);
  }

  // Fiscalização: dinheiro sujo grande sem lavar atrai o fisco.
  if (e.dirty > 20000) {
    const p = clamp(0.01 + e.dirty / 2_000_000, 0, 0.08) * (g.t - e.lastLaunder <= 6 ? 0.4 : 1) * (cop(g) ? 0.7 : 1);
    if (chance(g, p)) {
      const fine = Math.min(g.money, Math.round(e.dirty * 0.3));
      changeMoney(g, -fine, acc);
      e.dirty -= fine;
      e.seized += fine;
      c.heat = clamp(c.heat + 8);
      pushFeed(g, '🧾', t('O fisco rastreou dinheiro sem origem e cobrou {v} de multa.', { v: formatMoney(fine) }), 'bad');
    }
  }
}

