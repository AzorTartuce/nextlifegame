import { t } from '../../i18n';
import { ageYears, pushFeed } from '../core';
import { OFFICES, PARTIES } from '../data/politics';
import { advance, choose, turnLength } from '../game';
import { rnd } from '../rng';
import type { GameState } from '../types';
import { autoAgenda } from './casual';
import { bump } from './lifestate';
import { officeName, recordBlock } from './politics';

function span(months: number): string {
  if (months % 12 === 0) {
    const y = months / 12;
    return t(y === 1 ? '{n} ano' : '{n} anos', { n: y });
  }
  return t(months === 1 ? '{n} mês' : '{n} meses', { n: months });
}

/** Deixa a vida correr sozinha por (pelo menos) `months` meses. Eventos são decididos ao acaso. */
export function godSkip(g: GameState, months: number): string {
  if (!g.life.premium) return t('O Modo Destino é um recurso premium.');
  if (g.dead) return t('Essa vida já terminou.');
  const target = Math.max(1, Math.round(months));
  let done = 0;
  for (let guard = 0; guard < 5000 && !g.dead; guard++) {
    if (g.pending) {
      if (done >= target) break;
      const choices = g.pending.choices;
      const pick = choices[Math.floor(rnd(g) * choices.length)] ?? choices[0];
      if (!pick) { g.pending = null; continue; }
      Object.assign(g, choose(g, pick.index));
      continue;
    }
    if (done >= target) break;
    if (g.minigame) g.minigame = null;
    g.agenda = autoAgenda(g);
    const step = turnLength(g);
    Object.assign(g, advance(g));
    done += step;
  }
  g.lastResult = null;
  if (g.dead) {
    const msg = t('A vida simulada terminou: {v} morreu aos {age} anos.', { v: g.player.firstName, age: ageYears(g) });
    return msg;
  }
  const msg = t('Você simulou {n} da sua vida e agora tem {age} anos.', { n: span(done), age: ageYears(g) });
  pushFeed(g, '⏩', msg, 'info');
  return msg;
}

/** Simula até a pessoa chegar à idade pedida. */
export function godSkipToAge(g: GameState, age: number): string {
  if (!g.life.premium) return t('O Modo Destino é um recurso premium.');
  const months = Math.round(age) * 12 - (g.t - g.player.birth);
  if (months <= 0) return t('Você já está nessa idade ou além dela.');
  return godSkip(g, months);
}

/** Coloca o jogador num cargo político agora, ignorando idade mínima, ficha e eleição. */
export function godOffice(g: GameState, level: number): string {
  if (!g.life.premium) return t('O Modo Destino é um recurso premium.');
  if (g.dead) return t('Essa vida já terminou.');
  const o = OFFICES[level];
  if (!o) return t('Cargo inválido.');
  const rec = recordBlock(g);
  if (rec) return rec;
  const prev = g.life.special.politics;
  g.life.special.politics = {
    party: prev?.party ?? PARTIES[1].id,
    office: level,
    monthsLeft: o.term,
    approval: 60,
    terms: Math.max(1, prev?.terms ?? 0),
    scandals: prev?.scandals ?? 0,
    laws: [],
    campaign: null,
  };
  if (level === OFFICES.length - 1) bump(g, 'topOffice');
  const msg = t('Você assumiu o cargo de {o}.', { o: t(officeName(g, level)) });
  pushFeed(g, o.icon, msg, 'milestone');
  return msg;
}
