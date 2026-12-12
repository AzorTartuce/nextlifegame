import { describe, expect, it } from 'vitest';
import { CRIMES, crimeById } from '../data/crime';
import { OPS } from '../data/crimeops';
import { choose, newGame, advance } from '../game';
import { runAction } from '../systems/actions';
import { arrest, crimeTick, serveSentence } from '../systems/crime';
import { crimeOpsTick, launder, opMonthly } from '../systems/crimeops';
import { ensureLife } from '../systems/lifestate';
import type { Company, GameState } from '../types';

function adult(seed = 77, age = 30): GameState {
  const g = newGame({ firstName: 'Bia', lastName: 'T', gender: 'f', attraction: 'm', seed, country: 'br' });
  g.player.birth = g.t - age * 12;
  g.money = 300_000;
  g.livesWithParents = false;
  return g;
}
const fakeCompany = (): Company => ({ name: 'Fachada', sector: 'cafe' as never, founded: 0, cash: 0, quality: 50, price: 1, marketing: 0, awareness: 0, employees: 1, branches: 1, reputation: 50, manager: false, salaryDraw: 0, negativeMonths: 0, last: null, history: [] });

describe('novos crimes', () => {
  it('há crimes novos de vários tipos; golpes online a partir de 14 e sequestro com pena altíssima', () => {
    expect(CRIMES.length).toBeGreaterThanOrEqual(18);
    expect(crimeById('golpe_online').minAge).toBe(14);
    expect(crimeById('sequestro').years[0]).toBeGreaterThanOrEqual(20);
    expect(crimeById('ciberataque').kind).toBe('fraude');
    expect(new Set(CRIMES.map((c) => c.id)).size).toBe(CRIMES.length);
  });

  it('crime que dá certo vira dinheiro sujo; nunca passa do saldo', () => {
    const g = adult();
    g.money = 0;
    let ok = false;
    for (let i = 0; i < 40 && !ok; i++) {
      const h = adult(100 + i); h.money = 0;
      runAction(h, 'act_crime_golpe');
      if (!h.life.crime.trial) { expect(h.life.crime.ext.dirty).toBeGreaterThan(0); expect(h.life.crime.ext.dirty).toBeLessThanOrEqual(h.money + 1); ok = true; }
    }
    expect(ok).toBe(true);
  });
});

describe('negócios ilegais', () => {
  it('montar custa dinheiro, rende todo mês, atrai calor e gera dinheiro sujo', () => {
    const g = adult();
    const before = g.money;
    expect(runAction(g, 'act_op_jogo')).toBe('');
    expect(g.life.crime.ext.ops.length).toBe(1);
    expect(g.money).toBeLessThan(before);
    expect(opMonthly(g, 'op_jogo')).toBeGreaterThan(0);
    let gain = 0;
    for (let i = 0; i < 12; i++) { const m = g.money; crimeOpsTick(g, {}); if (g.life.crime.ext.ops.length) gain += g.money - m; if (!g.life.crime.ext.ops.length) break; }
    expect(gain).toBeGreaterThan(0);
    expect(g.life.crime.heat).toBeGreaterThan(0);
    expect(g.life.crime.ext.dirty).toBeGreaterThan(0);
  });

  it('limite de 4 negócios, nível máximo e exigência de inteligência', () => {
    const g = adult();
    g.player.stats.inteligencia = 10;
    expect(runAction(g, 'act_op_ciber')).toMatch(/intelig|intelligence/i);
    for (const id of ['act_op_revenda', 'act_op_jogo', 'act_op_contrabando', 'act_op_receptacao']) expect(runAction(g, id)).toBe('');
    expect(runAction(g, 'act_op_golpes')).not.toBe('');
    for (let i = 0; i < 3; i++) runAction(g, 'act_op_revenda');
    expect(g.life.crime.ext.ops.find((o) => o.id === 'op_revenda')!.level).toBe(3);
  });

  it('simulação de 15 anos com negócios: sem NaN, dinheiro sujo coerente, calor limitado e a lei alcança o jogador', () => {
    let arrested = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = adult(seed);
      g.money = 100_000;
      for (const id of ['act_op_revenda', 'act_op_jogo', 'act_op_falsificacao']) runAction(g, id);
      let wasPrison = false;
      for (let m = 0; m < 180; m++) {
        if (g.life.crime.trial) g.life.crime.trial = null;
        crimeTick(g, {}); crimeOpsTick(g, {});
        if (g.life.crime.prison) wasPrison = true;
        if (g.life.crime.heat > 15 && !g.life.crime.prison) { /* a polícia age em crimeTick */ }
        expect(Number.isFinite(g.money)).toBe(true);
        expect(g.life.crime.ext.dirty).toBeGreaterThanOrEqual(0);
        expect(g.life.crime.ext.dirty).toBeLessThanOrEqual(Math.max(0, g.money) + 1);
        expect(g.life.crime.heat).toBeLessThanOrEqual(100);
        if (g.pending) g.pending = null;
      }
      if (wasPrison || g.life.crime.ext.ops.length < 3) arrested++;
    }
    expect(arrested).toBeGreaterThanOrEqual(8);
  });
});

describe('dinheiro sujo, lavagem e confisco', () => {
  it('lavar exige empresa, cobra taxa e reduz o sujo', () => {
    const g = adult();
    g.life.crime.ext.dirty = 50_000;
    expect(runAction(g, 'act_lavar')).toMatch(/empresa|company/i);
    g.company = fakeCompany();
    const before = g.money;
    let r = '';
    for (let seed = 0; seed < 5; seed++) { const h = adult(seed + 1); h.company = fakeCompany(); h.life.crime.ext.dirty = 50_000; const m = h.money; launder(h, 0.22); r = String(h.life.crime.ext.laundered); expect(h.life.crime.ext.dirty).toBeLessThan(50_000); expect(h.money).toBeLessThan(m); }
    expect(r).not.toBe('0');
    void before;
  });

  it('a condenação confisca metade do dinheiro sujo; a fiança protege', () => {
    const g = adult();
    g.life.crime.ext.dirty = 100_000;
    const m = g.money;
    serveSentence(g, 12, 'golpe');
    expect(g.money).toBe(m - 50_000);
    expect(g.life.crime.ext.seized).toBe(50_000);
    const h = adult();
    h.life.crime.ext.dirty = 100_000; h.life.crime.ext.bail = true;
    serveSentence(h, 12, 'golpe');
    expect(h.money).toBe(300_000);
    expect(h.life.crime.ext.bail).toBe(false);
  });
});

describe('corrupção, advogado e delação', () => {
  it('suborno de policial: custa, baixa o calor ou dá errado', () => {
    let down = 0, worse = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const g = adult(seed);
      g.life.crime.heat = 50;
      const m = g.money;
      runAction(g, 'act_propina_policial');
      expect(g.money).toBeLessThan(m);
      if (g.life.crime.ext.cop > 0) { down++; expect(g.life.crime.heat).toBeLessThan(50); } else worse++;
    }
    expect(down).toBeGreaterThan(10);
    expect(worse).toBeGreaterThan(5);
  });

  it('o julgamento ganha opções extras só com advogado e/ou grupo', () => {
    const g = adult();
    arrest(g, 'golpe');
    expect(g.pending!.choices.length).toBe(4);
    const h = adult();
    runAction(h, 'act_advogado_contratar');
    expect(h.life.crime.ext.lawyer).toBe(true);
    h.life.crime.ext.crew = 2;
    arrest(h, 'golpe');
    expect(h.pending!.choices.length).toBe(7);
    const idx = h.pending!.choices.findIndex((c) => /delação|plea/i.test(c.label));
    const next = choose(h, idx);
    expect(next.life.crime.informant).toBe(true);
    expect(next.life.crime.ext.crew).toBe(0);
    expect(next.life.crime.prison).not.toBeNull();
  });

  it('advogado cobra mensalidade e vai embora se faltar dinheiro', () => {
    const g = adult();
    runAction(g, 'act_advogado_contratar');
    const m = g.money;
    crimeOpsTick(g, {});
    expect(g.money).toBeLessThan(m);
    g.money = 10;
    crimeOpsTick(g, {});
    expect(g.life.crime.ext.lawyer).toBe(false);
  });
});

describe('juventude e saves antigos', () => {
  it('menores vão ao reformatório com pena curta, ficha selada aos 18', () => {
    const g = adult(5, 15);
    g.money = 5000;
    serveSentence(g, 400, 'golpe_online');
    expect(g.life.crime.record).toBe(0);
    expect(g.life.crime.ext.juvRecord).toBe(1);
    expect(g.life.crime.ext.reform).toBe(true);
    const e = adult(6, 15);
    arrest(e, 'sequestro');
    expect(e.life.crime.trial!.months).toBeLessThanOrEqual(36);
    // aos 18, ficha juvenil some (reincidente com 3 vira condenação)
    const k = adult(7, 18);
    k.life.crime.ext.juvRecord = 1;
    crimeOpsTick(k, {});
    expect(k.life.crime.ext.juvRecord).toBe(0);
    expect(k.life.crime.record).toBe(0);
    const r = adult(8, 18);
    r.life.crime.ext.juvRecord = 3;
    crimeOpsTick(r, {});
    expect(r.life.crime.record).toBe(1);
  });

  it('soltura de adulto dá condicional; saves sem ext ganham os padrões', () => {
    const g = adult();
    serveSentence(g, 1, 'golpe');
    crimeTick(g, {});
    expect(g.life.crime.prison).toBeNull();
    expect(g.life.crime.ext.probation).toBe(12);
    const old = adult();
    delete (old.life.crime as { ext?: unknown }).ext;
    ensureLife(old);
    expect(old.life.crime.ext.ops).toEqual([]);
    expect(old.life.crime.ext.lastLaunder).toBe(-999);
  });

  it('todos os negócios e ações novas têm tradução', async () => {
    const { hasEn } = await import('../../i18n');
    for (const o of OPS) expect(hasEn(o.name), o.name).toBe(true);
    void advance;
  });
});
