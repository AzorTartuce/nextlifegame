import { describe, expect, it } from 'vitest';
import { hasEn } from '../../i18n';
import '../../i18n/en';
import { setWorld } from '../core';
import { SEASONS, SECTORS } from '../data/sectors';
import { newGame } from '../game';
import {
  advisorInsights, BANKRUPT_MONTHS, canRestructure, closeCompany, companyHealth, companyTick, forecast, foundCompany, LOAN_TERM,
  loanLimit, managerCost, repayLoan, restructureCompany, runwayMonths, seasonFactor, takeLoan,
} from '../systems/company';
import type { Company, GameState, SectorId } from '../types';

const IDS = Object.keys(SECTORS) as SectorId[];
const noAcc = {} as never;

function owner(sector: SectorId, seed = 1, hours: number | null = null): GameState {
  const g = newGame({ firstName: 'Ana', lastName: 'T', gender: 'f', attraction: 'm', seed, country: 'br', city: 'Belo Horizonte' });
  g.player.birth = g.t - 30 * 12;
  g.money = 5_000_000;
  setWorld(g);
  foundCompany(g, sector, 'Teste');
  g.money = 0; // sem o dono cobrindo rombos: mede a empresa sozinha
  if (hours !== null) g.agenda.empresa = hours;
  return g;
}

type Strategy = 'bom' | 'ausente' | 'pessimo';

/** Roda a empresa mês a mês com uma "personalidade" de gestão. */
function simulate(sector: SectorId, seed: number, strat: Strategy, years: number) {
  const g = owner(sector, seed, strat === 'ausente' ? 0 : null);
  const def = SECTORS[sector];
  let months = 0;
  let profit = 0;
  let early = 0;
  while (g.company && months < years * 12) {
    const c = g.company;
    if (strat === 'pessimo') {
      c.price = 2;
      c.marketing = 0;
      c.employees = Math.max(c.employees, 6);
      c.manager = true;
    } else {
      const f = forecast(g, c);
      c.employees = Math.max(1, Math.ceil((f.demand * 1.05) / def.capPerEmployee)); // equipe adequada
      c.marketing = Math.round((def.mktScale * 0.8) / 50) * 50; // marketing moderado
    }
    g.t += 1;
    companyTick(g, noAcc);
    months += 1;
    if (g.company?.last) {
      profit += g.company.last.profit;
      if (months <= 24) early += g.company.last.profit;
    }
  }
  return { g, alive: !!g.company, months, avgProfit: profit / months, earlyProfit: early / Math.min(24, months) };
}

describe('Empresas: catálogo de setores', () => {
  it('tem pelo menos 10 setores com economia válida', () => {
    expect(IDS.length).toBeGreaterThanOrEqual(10);
    for (const id of IDS) {
      const d = SECTORS[id];
      expect(d.id).toBe(id);
      for (const k of ['startCost', 'ticket', 'market', 'capPerEmployee', 'salary', 'fixed', 'branchCost', 'mktScale', 'mgr'] as const) expect(d[k]).toBeGreaterThan(0);
      expect(d.ticket).toBeGreaterThan(d.unitCost);
      expect(d.risk).toBeGreaterThanOrEqual(0);
      expect(d.risk).toBeLessThanOrEqual(1);
      expect(d.startStaff).toBeGreaterThanOrEqual(1);
      expect(SEASONS[d.season]).toHaveLength(12);
    }
  });

  it('perfis de sazonalidade têm média próxima de 1', () => {
    for (const [id, arr] of Object.entries(SEASONS)) {
      const avg = arr.reduce((a, b) => a + b, 0) / 12;
      expect(avg, id).toBeGreaterThan(0.93);
      expect(avg, id).toBeLessThan(1.07);
    }
  });

  it('sazonalidade muda a demanda ao longo do ano (agro e varejo)', () => {
    const g = owner('agro');
    const c = g.company!;
    const demands = Array.from({ length: 12 }, (_, i) => { g.t = 120 + i; return forecast(g, c).demand; });
    expect(Math.max(...demands)).toBeGreaterThan(Math.min(...demands) * 2);
    expect(seasonFactor('eletronicos', 10)).toBeGreaterThan(seasonFactor('eletronicos', 1));
  });

  it('textos novos têm tradução para o inglês', () => {
    for (const id of IDS) {
      expect(hasEn(SECTORS[id].name), `${id} name`).toBe(true);
      expect(hasEn(SECTORS[id].pitch), `${id} pitch`).toBe(true);
      expect(hasEn(SECTORS[id].mishap), `${id} mishap`).toBe(true);
    }
  });
});

describe('Empresas: simulação de longo prazo por setor', () => {
  for (const id of IDS) {
    it(`${id}: gestão razoável sobrevive 15 anos e dá lucro`, () => {
      for (const seed of [1, 2, 3]) {
        const r = simulate(id, seed, 'bom', 15);
        expect(r.alive, `seed ${seed}`).toBe(true);
        expect(r.avgProfit, `seed ${seed}`).toBeGreaterThan(SECTORS[id].startCost * 0.05);
      }
    });

    it(`${id}: dono ocupado (sem horas, sem gerente) ainda sobrevive 10 anos`, () => {
      for (const seed of [1, 2]) {
        const r = simulate(id, seed, 'ausente', 10);
        expect(r.alive, `seed ${seed}`).toBe(true);
        expect(r.avgProfit).toBeGreaterThan(0);
      }
    });

    it(`${id}: gestão péssima quebra, mas não de surpresa`, () => {
      const r = simulate(id, 1, 'pessimo', 5);
      expect(r.alive).toBe(false);
      // Meses de prejuízo suficientes para o jogador reagir antes da falência.
      expect(r.months).toBeGreaterThanOrEqual(BANKRUPT_MONTHS);
      expect(r.g.feed.some((f) => f.kind === 'bad' && /vermelho|caixa/i.test(f.text))).toBe(true);
    });
  }

  it('o começo é viável: caixa inicial cobre meses de ramp-up sem lucro mínimo', () => {
    for (const id of IDS) {
      const g = owner(id);
      const c = g.company!;
      expect(c.cash).toBeGreaterThan(SECTORS[id].fixed * 3 * 0.9 - 1);
    }
  });
});

describe('Empresas: feedback, crédito e recuperação', () => {
  function sinking(): GameState {
    const g = owner('cafe');
    const c = g.company!;
    c.employees = 6;
    c.price = 1.9;
    return g;
  }
  const tick = (g: GameState, n = 1) => { for (let i = 0; i < n && g.company; i++) { g.t += 1; companyTick(g, noAcc); } };

  it('avisa antes de quebrar e só quebra após vários meses no vermelho', () => {
    const g = sinking();
    let neg = 0;
    while (g.company && neg < 40) {
      tick(g);
      neg += 1;
      if (g.company && g.company.cash < 0) expect(g.company.negativeMonths).toBeLessThan(BANKRUPT_MONTHS);
    }
    expect(g.company).toBeNull();
    expect(g.flags.faliu).toBe(1);
    expect(g.feed.some((f) => f.text.includes('Faltam'))).toBe(true);
  });

  it('consultor mostra o alerta de caixa em linguagem humana', () => {
    const g = sinking();
    tick(g, 3);
    const c = g.company!;
    expect(runwayMonths(c)).toBeLessThan(12);
    expect(companyHealth(c)).not.toBe('ok');
    const texts = advisorInsights(g).map((i) => i.text).join(' ');
    expect(texts).toMatch(/caixa|Prejuízo/i);
  });

  it('empréstimo entra no caixa, vira parcela e é quitado em 24 meses', () => {
    const g = owner('roupas', 2);
    tick(g, 6);
    const c = g.company!;
    const limit = loanLimit(c);
    expect(limit).toBeGreaterThan(0);
    expect(takeLoan(g, limit + 500)).toMatch(/no máximo|libera/i);
    const before = c.cash;
    takeLoan(g, 10000);
    expect(c.debt).toBe(10000);
    expect(c.cash).toBe(before + 10000);
    expect(c.debtPay).toBeGreaterThan(10000 / LOAN_TERM);
    tick(g, LOAN_TERM + 1);
    expect(g.company?.debt ?? 0).toBe(0);
  });

  it('quitar a dívida antecipadamente exige caixa', () => {
    const g = owner('barbearia');
    tick(g, 2);
    const c = g.company!;
    takeLoan(g, 5000);
    c.cash = 100;
    expect(repayLoan(g)).toMatch(/insuficiente/i);
    c.cash = 20000;
    repayLoan(g);
    expect(c.debt).toBe(0);
  });

  it('plano de recuperação enxuga custos e tem carência', () => {
    const g = sinking();
    tick(g, 3);
    const c = g.company!;
    const emp = c.employees;
    const neg = c.negativeMonths;
    restructureCompany(g);
    expect(c.employees).toBeLessThan(emp);
    expect(c.price).toBe(1);
    expect(c.salaryDraw).toBe(0);
    expect(c.negativeMonths).toBeLessThanOrEqual(neg);
    expect(canRestructure(g)).not.toBeNull();
  });

  it('encerrar a empresa quita dívidas e devolve o saldo ao dono', () => {
    const g = owner('cafe');
    tick(g, 3);
    const c = g.company!;
    c.cash = 30000;
    takeLoan(g, 5000);
    const expected = c.cash + Math.round(SECTORS.cafe.startCost * 0.15) - (c.debt ?? 0);
    closeCompany(g);
    expect(g.company).toBeNull();
    expect(g.money).toBe(expected);
  });

  it('save antigo (sem campos de dívida) continua funcionando', () => {
    const g = owner('academia');
    const old = g.company as Partial<Company>;
    delete old.debt;
    delete old.debtPay;
    delete old.restructuredAt;
    tick(g, 24);
    expect(g.company).not.toBeNull();
    expect(Number.isFinite(g.company!.cash)).toBe(true);
    expect(managerCost(g.company!)).toBeGreaterThan(0);
  });
});
