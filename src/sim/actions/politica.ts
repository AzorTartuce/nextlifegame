import { addEn, t } from '../../i18n';

import { changeMoney, formatMoney } from '../core';
import { LAWS, OFFICES, PARTIES } from '../data/politics';
import { chance } from '../rng';
import { registerAction, showResult } from '../systems/actions';
import { changeKarma } from '../systems/lifestate';
import {
  acceptBribe, billForecast, boostSupport, canRun, giveSpeech, joinParty, lobbyBill, lobbyCost, politicsOf, proposeLaw, resign, startCampaign,
} from '../systems/politics';
import type { GameState } from '../types';

addEn({ 'Você não tem um cargo.': 'You do not hold office.' });

const needOffice = (g: GameState) => (politicsOf(g) && politicsOf(g)!.office >= 0 ? null : t('Você não tem um cargo.'));
const needCampaign = (g: GameState) => (politicsOf(g)?.campaign ? null : t('Não há campanha em andamento.'));

registerAction({
  id: 'act_pol_filiar', group: 'politica', icon: '🗳️', name: 'Filiar-se a um partido', desc: 'O primeiro passo da carreira política. Exige ficha limpa.',
  minAge: 18, risk: 'baixo', scene: 'trabalho',
  blocked: (g) => (politicsOf(g) ? t('Você já é filiado a um partido.') : g.life.crime.record > 0 ? t('Ficha limpa é exigida.') : null),
  choices: PARTIES.map((p) => ({
    label: p.name,
    text: p.lean === 0 ? t('Você assinou a ficha de filiação. O centro é um bom lugar para negociar.') : p.lean < 0 ? t('Você assinou a ficha de filiação e vestiu a camisa vermelha da militância.') : t('Você assinou a ficha de filiação e foi apresentado ao diretório do partido.'),
    effects: { run: (g: GameState) => { joinParty(g, p.id); } },
  })),
  en: {
    name: 'Join a party', desc: 'The first step of a political career. A clean record is required.',
    choices: PARTIES.map((p) => ({ label: p.en, text: p.lean === 0 ? 'You signed the membership form. The center is a good place to negotiate.' : p.lean < 0 ? 'You signed the membership form and put on the activist shirt.' : 'You signed the membership form and were introduced to the party board.' })),
  },
});

OFFICES.forEach((o, i) => {
  registerAction({
    id: `act_pol_cand_${i}`, group: 'politica', icon: o.icon, name: `Candidatar-se: ${o.name}`, desc: t('Campanha de seis meses. Custo mínimo para concorrer a {v}.', { v: o.name.toLowerCase() }),
    minAge: o.minAge, cost: o.cost, risk: 'medio', blocked: (g) => canRun(g, i),
    run: (g) => {
      const msg = startCampaign(g, i);
      showResult(g, { title: t(`Candidatar-se: ${o.name}`), icon: o.icon, scene: 'trabalho', text: msg });
      return '';
    },
    en: { name: `Run for: ${o.en}`, desc: `Six-month campaign. Minimum cost to run for ${o.en.toLowerCase()}.` },
  });
});

const campaignAction = (id: string, icon: string, name: string, desc: string, en: { name: string; desc: string }, cost: number, run: (g: GameState) => string, risk: 'baixo' | 'medio' | 'alto' = 'baixo') => {
  registerAction({ id, group: 'campanha', icon, name, desc, minAge: 18, cost, cooldown: 1, risk, blocked: needCampaign, run: (g) => { const text = run(g); showResult(g, { title: t(name), icon, scene: 'festa', text }); return ''; }, en });
};
campaignAction('act_camp_comicio', '📣', 'Fazer um comício', 'Praça cheia, microfone na mão e apoio crescendo.', { name: 'Hold a rally', desc: 'Packed square, microphone in hand and support growing.' }, 3000, (g) => { boostSupport(g, 6 + g.player.stats.carisma / 25); return t('Comício lotado: o apoio cresceu.'); });
campaignAction('act_camp_tv', '📺', 'Propaganda na TV e na internet', 'Alcance enorme, preço idem.', { name: 'TV and internet ads', desc: 'Huge reach, huge price.' }, 12000, (g) => { boostSupport(g, 10); return t('A propaganda na TV colou: o apoio subiu bastante.'); });
campaignAction('act_camp_debate', '🎤', 'Participar de um debate', 'Uma chance de brilhar ou de virar meme.', { name: 'Join a debate', desc: 'A chance to shine or become a meme.' }, 0, (g) => {
  if (chance(g, 0.35 + g.player.stats.carisma / 200 + g.player.stats.inteligencia / 400)) { boostSupport(g, 12); return t('Você foi bem no debate e roubou a cena.'); }
  boostSupport(g, -8);
  return t('Você tropeçou no debate e virou meme.');
}, 'medio');
campaignAction('act_camp_ataque', '🗞️', 'Atacar o adversário', 'Sujo e eficiente, até alguém descobrir.', { name: 'Attack your opponent', desc: 'Dirty and effective, until someone finds out.' }, 0, (g) => {
  if (chance(g, 0.7)) { boostSupport(g, 8); changeKarma(g, -3); return t('O ataque ao adversário funcionou, e você ganhou terreno.'); }
  boostSupport(g, -12);
  changeKarma(g, -5);
  return t('O ataque virou escândalo: você perdeu apoio.');
}, 'alto');

for (const l of LAWS) {
  registerAction({
    id: `act_lei_${l.id}`, group: 'mandato', icon: l.icon, name: `Propor: ${l.name}`, desc: `${l.desc} ${t('Vai a votação no legislativo.')}`, minAge: 18, cooldown: 1, risk: 'medio',
    blocked: (g) => {
      const p = politicsOf(g);
      if (!p || p.office < 0) return t('Você não tem um cargo.');
      if (p.bill) return t('Já há um projeto em votação.');
      if (p.laws.includes(l.id)) return t('Essa lei já está em vigor.');
      if ((p.blocked?.[l.id] ?? 0) > g.t) return t('O legislativo derrubou esse projeto há pouco. Espere para reapresentá-lo.');
      return null;
    },
    run: (g) => {
      const msg = proposeLaw(g, l.id);
      showResult(g, { title: t(`Propor: ${l.name}`), icon: l.icon, scene: 'trabalho', text: `${msg} ${t('Chance estimada de aprovação: {v}%.', { v: billForecast(g, l.id) })}` });
      return '';
    },
    en: { name: `Propose: ${l.en}`, desc: `${l.enDesc} It goes to a vote in the legislature.` },
  });
}
const needBill = (g: GameState) => (politicsOf(g)?.bill ? null : t('Não há projeto em votação.'));
registerAction({
  id: 'act_lei_negociar', group: 'mandato', icon: '🤝', name: 'Negociar votos do projeto', desc: 'Cargos e emendas em troca de apoio. Custa dinheiro e aumenta a chance de aprovação.',
  minAge: 18, cooldown: 1, risk: 'baixo', blocked: needBill,
  run: (g) => {
    const p = politicsOf(g)!;
    const price = lobbyCost(p.office);
    if (g.money < price) return t('Você precisa de {v} para negociar.', { v: formatMoney(price) });
    changeMoney(g, -price);
    const text = lobbyBill(g, false);
    showResult(g, { title: t('Negociar votos do projeto'), icon: '🤝', scene: 'trabalho', text: `${text} ${t('Chance estimada de aprovação: {v}%.', { v: billForecast(g, p.bill!.id, p.bill!.bonus) })}` });
    return '';
  },
  en: { name: 'Negotiate votes for the bill', desc: 'Posts and amendments in exchange for support. Costs money and raises the odds of passing.' },
});
registerAction({
  id: 'act_lei_comprar', group: 'mandato', icon: '💰', name: 'Comprar votos do projeto', desc: 'Muito eficaz, mas ilegal. Pode virar escândalo e derrubar o seu mandato.',
  minAge: 18, cooldown: 1, risk: 'alto', blocked: needBill,
  run: (g) => {
    const p = politicsOf(g)!;
    const price = lobbyCost(p.office) * 3;
    if (g.money < price) return t('Você precisa de {v} para comprar votos.', { v: formatMoney(price) });
    changeMoney(g, -price);
    const text = lobbyBill(g, true);
    if (text) showResult(g, { title: t('Comprar votos do projeto'), icon: '💰', scene: 'dinheiro', text, kind: 'bad' });
    return '';
  },
  en: { name: 'Buy votes for the bill', desc: 'Very effective, but illegal. May become a scandal and cost you your office.' },
});
registerAction({ id: 'act_pol_discurso', group: 'mandato', icon: '🎙️', name: 'Fazer um discurso', desc: 'Fale ao povo e sinta a aprovação mudar.', minAge: 18, cooldown: 1, risk: 'baixo', blocked: needOffice, run: (g) => { const text = giveSpeech(g); showResult(g, { title: t('Fazer um discurso'), icon: '🎙️', scene: 'festa', text }); return ''; }, en: { name: 'Give a speech', desc: 'Speak to the people and watch approval change.' } });
registerAction({ id: 'act_pol_suborno', group: 'mandato', icon: '💼', name: 'Aceitar suborno de lobistas', desc: 'Dinheiro rápido, escândalo à espreita.', minAge: 18, cooldown: 3, risk: 'alto', blocked: needOffice, run: (g) => { const text = acceptBribe(g); if (text) showResult(g, { title: t('Aceitar suborno de lobistas'), icon: '💼', scene: 'dinheiro', text, kind: 'bad' }); return ''; }, en: { name: 'Accept lobbyist bribes', desc: 'Quick money, scandal lurking.' } });
registerAction({ id: 'act_pol_renunciar', group: 'mandato', icon: '🚪', name: 'Renunciar ao cargo', desc: 'Deixa o mandato e volta à vida comum.', minAge: 18, risk: 'baixo', blocked: needOffice, run: (g) => { const text = resign(g); showResult(g, { title: t('Renunciar ao cargo'), icon: '🚪', scene: 'trabalho', text }); return ''; }, en: { name: 'Resign', desc: 'Leave the term and return to ordinary life.' } });

