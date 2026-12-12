import { describe, expect, it } from 'vitest';
import { hasEn } from '../../i18n';
import '../../i18n/en';
import { setWorld } from '../core';
import { CAREERS, COURSES, careerById } from '../data/careers';
import { BIZ, BOOK_TITLES, CHANNEL_NAMES, GIGS, SONG_TITLES } from '../data/renda';
import { advance, newGame } from '../game';
import '../actions';
import { allActions, runAction } from '../systems/actions';
import { agendaTick } from '../systems/agenda';
import { applyForJob, baseSalary, canEnroll, jobSalary, refreshOffers, requirementGaps } from '../systems/career';
import { ensureLife } from '../systems/lifestate';
import { renda, rendaTick, royalty, sellAsset } from '../systems/renda';
import type { GameState } from '../types';

const NEW_IDS = ['ciberseguranca', 'dados', 'games', 'esports', 'dj', 'encanador', 'padaria', 'construcao', 'pesca', 'cabeleireiro', 'tatuagem', 'paramedico', 'diplomacia', 'traducao', 'escritor', 'chef_tv', 'criminalista'];

function adult(seed = 7, age = 30): GameState {
  const g = newGame({ firstName: 'Ana', lastName: 'T', gender: 'f', attraction: 'm', seed, country: 'br' });
  g.player.birth = g.t - age * 12;
  g.money = 200_000;
  g.livesWithParents = false;
  g.education.level = 'medio';
  Object.assign(g.player.stats, { inteligencia: 70, carisma: 65, saude: 80, aparencia: 60 });
  setWorld(g);
  return g;
}

describe('novas profissões', () => {
  it('existem, têm ids únicos e salários crescentes', () => {
    expect(new Set(CAREERS.map((c) => c.id)).size).toBe(CAREERS.length);
    for (const id of NEW_IDS) {
      const c = careerById(id);
      expect(c, id).toBeTruthy();
      expect(c.levels.length).toBeGreaterThanOrEqual(3);
      for (let i = 1; i < c.levels.length; i++) expect(c.levels[i].salary).toBeGreaterThan(c.levels[i - 1].salary);
    }
    expect(CAREERS.length).toBeGreaterThanOrEqual(55);
  });

  it('nomes, cargos e cursos novos têm tradução', () => {
    const missing: string[] = [];
    for (const id of NEW_IDS) {
      const c = careerById(id);
      if (!hasEn(c.name)) missing.push(c.name);
      c.levels.forEach((l) => { if (!hasEn(l.title)) missing.push(l.title); });
    }
    for (const k of ['relacoes', 'letras'] as const) if (!hasEn(COURSES[k].name)) missing.push(COURSES[k].name);
    expect(missing).toEqual([]);
  });

  it('diploma, inteligência e ficha limpa decidem a vaga', () => {
    const g = adult();
    const ciber = careerById('ciberseguranca');
    expect(requirementGaps(g, ciber).join()).toMatch(/Diploma/);
    g.education.degrees.push('tecnologia');
    expect(requirementGaps(g, ciber)).toEqual([]);
    g.life.crime.record = 1;
    expect(requirementGaps(g, ciber).join()).toMatch(/Ficha/);
    expect(requirementGaps(g, careerById('padaria'))).toEqual([]);
    const dipl = careerById('diplomacia');
    g.life.crime.record = 0;
    expect(requirementGaps(g, dipl).join()).toMatch(/Relações Internacionais/);
    g.education.degrees.push('relacoes');
    expect(requirementGaps(g, dipl)).toEqual([]);
  });

  it('cursos novos aceitam matrícula', () => {
    const g = adult();
    expect(canEnroll(g, 'relacoes')).toBeNull();
    expect(canEnroll(g, 'letras')).toBeNull();
  });

  it('contratação funciona e o salário acompanha a tabela', () => {
    for (const id of NEW_IDS) {
      const g = adult(11);
      g.education.degrees.push('tecnologia', 'direito', 'gastronomia', 'relacoes', 'letras');
      g.education.level = 'superior';
      g.life.licenses.carro = true;
      g.life.crime.record = 0;
      const c = careerById(id);
      expect(requirementGaps(g, c), id).toEqual([]);
      let hired = false;
      for (let i = 0; i < 40 && !hired; i++) {
        g.jobOffers = [{ careerId: id, level: 0 }];
        applyForJob(g, 0);
        hired = g.job?.careerId === id;
      }
      expect(hired, id).toBe(true);
      expect(baseSalary(id, 0)).toBeGreaterThan(0);
      expect(jobSalary(g.job!)).toBeGreaterThanOrEqual(baseSalary(id, 0));
    }
  });

  it('ofertas incluem carreiras novas ao longo do tempo', () => {
    const g = adult(5);
    g.education.degrees.push('tecnologia');
    const seen = new Set<string>();
    for (let i = 0; i < 120; i++) { refreshOffers(g); g.jobOffers.forEach((o) => seen.add(o.careerId)); }
    expect(NEW_IDS.some((id) => seen.has(id))).toBe(true);
  });
});

describe('renda fora do emprego', () => {
  it('freelas pagam, respeitam requisitos e cooldown', () => {
    const g = adult();
    const before = g.money;
    expect(runAction(g, 'rd_gig_aulas')).toBe('');
    expect(g.money).toBeGreaterThan(before);
    expect(renda(g).gigs).toBe(1);
    expect(runAction(g, 'rd_gig_aulas')).toMatch(/Espere/);
    const weak = adult(3);
    weak.player.stats.inteligencia = 30;
    weak.player.stats.carisma = 20;
    expect(runAction(weak, 'rd_gig_aulas')).toMatch(/Inteligência/);
    expect(runAction(weak, 'rd_gig_programacao')).toMatch(/Diploma/);
    expect(runAction(weak, 'rd_gig_corrida')).toMatch(/Licen/);
  });

  it('a reputação sobe com freelas e eleva o pagamento', () => {
    const g = adult();
    for (let i = 0; i < 12; i++) { g.cooldowns['act:rd_gig_faxina'] = 0; runAction(g, 'rd_gig_faxina'); }
    expect(renda(g).rep).toBeGreaterThan(10);
    expect(renda(g).rep).toBeLessThanOrEqual(100);
  });

  it('bicos da agenda escalam com o custo de vida e nunca ficam negativos', () => {
    const g = adult();
    g.agenda.bico = 20;
    const m0 = g.money;
    agendaTick(g, {});
    expect(g.money).toBeGreaterThan(m0);
    expect(renda(g).rep).toBeGreaterThan(0);
  });

  it('livro rende royalties que decaem mas não zeram', () => {
    const g = adult();
    expect(runAction(g, 'rd_livro')).toBe('');
    const book = renda(g).assets[0];
    expect(book.kind).toBe('livro');
    const early = royalty(g, book);
    const t0 = g.t;
    g.t += 120;
    const late = royalty(g, book);
    expect(early).toBeGreaterThan(late);
    expect(late).toBeGreaterThan(0);
    const m0 = g.money;
    rendaTick(g, {});
    expect(g.money).toBeGreaterThan(m0);
    expect(renda(g).month).toBeGreaterThan(0);
    g.t = t0;
    expect(runAction(g, 'rd_livro')).toMatch(/Espere/);
  });

  it('música autoral exige a carreira musical', () => {
    const g = adult();
    expect(runAction(g, 'rd_musica')).toMatch(/carreira/);
    g.life.special.music = { instrument: 'violao', skill: 40, band: null, albums: 0, fans: 0, label: false, lastAlbum: -99 };
    expect(runAction(g, 'rd_musica')).toBe('');
    expect(renda(g).assets.some((a) => a.kind === 'musica')).toBe(true);
  });

  it('canal: abrir, postar, monetizar e murchar sem postar', () => {
    const g = adult();
    expect(runAction(g, 'rd_canal_video')).toMatch(/canal/);
    expect(runAction(g, 'rd_canal_criar')).toBe('');
    expect(runAction(g, 'rd_canal_criar')).toMatch(/já tem/);
    for (let i = 0; i < 40; i++) { g.cooldowns['act:rd_canal_video'] = 0; runAction(g, 'rd_canal_video'); g.t += 1; }
    const c = renda(g).channel!;
    expect(c.videos).toBe(40);
    expect(c.subs).toBeGreaterThan(0);
    c.subs = 20000;
    c.lastPost = g.t;
    const m0 = g.money;
    rendaTick(g, {});
    expect(g.money - m0).toBeGreaterThan(500);
    g.t += 10;
    rendaTick(g, {});
    expect(c.subs).toBeLessThan(20000);
  });

  it('pequenos negócios: comprar, render, vender e limite', () => {
    const g = adult();
    const biz = BIZ[0];
    for (let i = 0; i < biz.max; i++) expect(runAction(g, `rd_biz_${biz.id}`)).toBe('');
    expect(runAction(g, `rd_biz_${biz.id}`)).toMatch(/Limite/);
    const m0 = g.money;
    rendaTick(g, {});
    expect(g.money).toBeGreaterThan(m0 - 10000);
    expect(renda(g).month).toBeGreaterThan(0);
    const id = renda(g).assets[0].id;
    sellAsset(g, id);
    expect(renda(g).assets.length).toBe(biz.max - 1);
  });

  it('sem dinheiro não compra e o saldo nunca vai a negativo por consertos', () => {
    const g = adult();
    g.money = 100;
    expect(runAction(g, 'rd_biz_lavanderia')).toMatch(/Faltam/);
    g.money = 30000;
    runAction(g, 'rd_biz_carrinho');
    g.money = 0;
    for (let i = 0; i < 200; i++) { rendaTick(g, {}); g.t += 1; g.money = Math.min(g.money, 0); }
    expect(g.money).toBeGreaterThanOrEqual(0 - 1e-6 || 0);
  });

  it('revenda: o lote é comprado e vendido depois', () => {
    const g = adult();
    expect(runAction(g, 'rd_revenda')).toBe('');
    expect(renda(g).stock.length).toBe(1);
    g.t += 4;
    rendaTick(g, {});
    expect(renda(g).stock.length).toBe(0);
    expect(renda(g).month).toBeGreaterThan(0);
  });

  it('vender coisas usadas rende e tem cooldown', () => {
    const g = adult();
    const m0 = g.money;
    expect(runAction(g, 'rd_garagem')).toBe('');
    expect(g.money).toBeGreaterThan(m0);
    expect(runAction(g, 'rd_garagem')).toMatch(/Espere/);
  });

  it('saves antigos sem renda são migrados', () => {
    const g = adult();
    delete (g.life as unknown as Record<string, unknown>).renda;
    ensureLife(g);
    expect(g.life.renda.assets).toEqual([]);
    expect(g.life.renda.channel).toBeNull();
    expect(() => JSON.stringify(g)).not.toThrow();
  });

  it('a vida segue por anos com renda extra, sem NaN nem dinheiro indefinido', () => {
    let g = adult(21, 25);
    runAction(g, 'rd_livro');
    runAction(g, 'rd_canal_criar');
    runAction(g, 'rd_biz_vending');
    g.agenda.bico = 10;
    for (let i = 0; i < 80 && !g.dead; i++) {
      if (g.pending) g.pending = null;
      g = advance(g);
      if (!g.dead) { g.cooldowns['act:rd_canal_video'] = 0; runAction(g, 'rd_canal_video'); }
    }
    expect(Number.isFinite(g.money)).toBe(true);
    expect(Number.isFinite(renda(g).total)).toBe(true);
    expect(renda(g).channel!.subs).toBeGreaterThanOrEqual(0);
  });

  it('todos os textos de renda têm tradução', () => {
    const missing: string[] = [];
    const need = (s: string) => { if (!hasEn(s)) missing.push(s); };
    GIGS.forEach((x) => { need(x.name); need(x.desc); });
    BIZ.forEach((x) => { need(x.name); need(x.desc); });
    [...BOOK_TITLES, ...SONG_TITLES, ...CHANNEL_NAMES].forEach(need);
    for (const a of allActions().filter((x) => x.group === 'freela' || x.group === 'renda')) { need(a.name); need(a.desc); }
    expect(missing).toEqual([]);
  });
});
