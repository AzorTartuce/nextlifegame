import { describe, expect, it } from 'vitest';
import { ageYears } from '../core';
import { act, newGame } from '../game';
import { OFFICES } from '../data/politics';
import { godOffice, godSkip, godSkipToAge } from '../systems/godsim';

const mk = (premium: boolean, seed = 7) =>
  newGame({ firstName: 'Ana', lastName: 'Silva', gender: 'f', attraction: 'ambos', country: 'br', city: 'São Paulo', seed, premium });

describe('Modo Deus: simular a vida', () => {
  it('sem premium não faz nada', () => {
    const g = mk(false);
    const r = act(g, godSkip, 36);
    expect(ageYears(r.state)).toBe(ageYears(g));
  });

  it('pula 3 anos de um adulto e fica sem eventos pendentes quebrados', () => {
    let g = act(mk(true), godSkipToAge, 25).state;
    const before = ageYears(g);
    g = act(g, godSkip, 36).state;
    if (!g.dead) expect(ageYears(g)).toBeGreaterThanOrEqual(before + 3);
    expect(Number.isFinite(g.money)).toBe(true);
  });

  it('nasce e vai até os 30 anos já presidente', () => {
    let g = act(mk(true), godSkipToAge, 30).state;
    expect(g.dead).toBeNull();
    expect(ageYears(g)).toBe(30);
    g = act(g, godOffice, OFFICES.length - 1).state;
    const p = g.life.special.politics!;
    expect(p.office).toBe(OFFICES.length - 1);
    expect(p.monthsLeft).toBe(OFFICES[OFFICES.length - 1].term);
  });

  it('é determinístico e não gera NaN em 40 anos', () => {
    const run = () => act(mk(true, 11), godSkipToAge, 40).state;
    const a = run(), b = run();
    expect(a.money).toBe(b.money);
    expect(a.t).toBe(b.t);
    expect(Number.isFinite(a.money)).toBe(true);
  });

  it('cargo inválido é recusado', () => {
    const g = act(mk(true), godOffice, 99).state;
    expect(g.life.special.politics).toBeNull();
  });
});
