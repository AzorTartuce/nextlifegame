import { describe, expect, it } from 'vitest';
import { act, newGame } from '../game';
import { setWorld } from '../core';
import { OFFICES, SEATS } from '../data/politics';
import { godOffice, godSkipToAge } from '../systems/godsim';
import { billForecast, lobbyBill, politicsOf, politicsTick, proposeLaw, recordBlock } from '../systems/politics';
import type { GameState } from '../types';

function mayor(seed = 3): GameState {
  const g = newGame({ firstName: 'Ana', lastName: 'Silva', gender: 'f', attraction: 'ambos', country: 'br', city: 'São Paulo', seed, premium: true });
  g.t += 12 * 35; // 35 anos
  g.player.birth = g.t - 12 * 35;
  setWorld(g);
  g.life.special.politics = { party: 'centro', office: 1, monthsLeft: 40, approval: 60, terms: 1, scandals: 0, laws: [], campaign: null };
  return g;
}

describe('votação de leis', () => {
  it('o projeto só entra em vigor depois da votação, e só se passar', () => {
    const g = mayor();
    proposeLaw(g, 'saude_publica');
    expect(politicsOf(g)!.bill).not.toBeNull();
    expect(politicsOf(g)!.laws).toEqual([]);
    for (let i = 0; i < 4; i++) { g.t += 1; politicsTick(g, {}); }
    const p = politicsOf(g)!;
    expect(p.bill).toBeNull();
    expect(p.votes!.length).toBe(1);
    expect(p.votes![0].seats).toBe(SEATS[1]);
    expect(p.laws.includes('saude_publica')).toBe(p.votes![0].passed);
  });

  it('um projeto por vez, e derrota bloqueia a reapresentação', () => {
    const g = mayor();
    proposeLaw(g, 'educacao');
    expect(proposeLaw(g, 'saude_publica')).toMatch(/votação/i);
    expect(politicsOf(g)!.bill!.id).toBe('educacao');
    const p = politicsOf(g)!;
    p.bill = null;
    p.blocked = { educacao: g.t + 12 };
    expect(proposeLaw(g, 'educacao')).toMatch(/derrubou/);
  });

  it('negociar e comprar votos aumentam a chance; ideologia importa', () => {
    const g = mayor();
    proposeLaw(g, 'cortar_impostos');
    const base = billForecast(g, 'cortar_impostos', 0);
    lobbyBill(g, false);
    expect(billForecast(g, 'cortar_impostos', politicsOf(g)!.bill!.bonus)).toBeGreaterThan(base);
    g.life.special.politics!.party = 'prog';
    const prog = billForecast(g, 'cortar_impostos', 0);
    g.life.special.politics!.party = 'cons';
    expect(billForecast(g, 'cortar_impostos', 0)).toBeGreaterThan(prog);
  });

  it('com muito apoio, a lei passa quase sempre; com pouco, quase nunca', () => {
    let hi = 0, lo = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const a = mayor(seed); a.life.special.politics!.office = 2;
      proposeLaw(a, 'saude_publica'); a.life.special.politics!.bill!.bonus = 0.22; a.life.special.politics!.approval = 95;
      for (let i = 0; i < 4; i++) { a.t += 1; politicsTick(a, {}); }
      if (politicsOf(a)!.laws.includes('saude_publica')) hi++;
      const b = mayor(seed); b.life.special.politics!.office = 2; b.life.special.politics!.party = 'cons';
      proposeLaw(b, 'assistencia'); b.life.special.politics!.approval = 20;
      for (let i = 0; i < 4; i++) { b.t += 1; politicsTick(b, {}); }
      if (politicsOf(b)!.laws.includes('assistencia')) lo++;
    }
    expect(hi).toBeGreaterThan(30);
    expect(lo).toBeLessThan(10);
  });
});

describe('ficha limpa', () => {
  it('Modo Deus não coloca no cargo quem tem condenação, preso ou fugitivo', () => {
    let g = act(newGame({ firstName: 'A', lastName: 'B', gender: 'm', attraction: 'ambos', country: 'br', city: 'São Paulo', seed: 5, premium: true }), godSkipToAge, 30).state;
    g.life.crime.record = 1;
    g = act(g, godOffice, OFFICES.length - 1).state;
    expect(g.life.special.politics?.office ?? -1).toBe(-1);
    g.life.crime.record = 0; g.life.crime.fugitive = true;
    expect(recordBlock(g)).toMatch(/Fugitivo|fugitive/i);
    g.life.crime.fugitive = false;
    g = act(g, godOffice, OFFICES.length - 1).state;
    expect(g.life.special.politics!.office).toBe(OFFICES.length - 1);
  });

  it('condenação durante o mandato cassa o cargo', () => {
    const g = mayor();
    g.life.crime.record = 1;
    g.t += 1; politicsTick(g, {});
    expect(politicsOf(g)!.office).toBe(-1);
    expect(politicsOf(g)!.bill ?? null).toBeNull();
  });
});
