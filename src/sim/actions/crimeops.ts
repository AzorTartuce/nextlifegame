import { t } from '../../i18n';
import { CREW_COST, LAUNDER_FEE, MAX_CREW, MAX_LEVEL, MAX_OPS, MAX_TURF, OPS } from '../data/crimeops';
import { registerAction, showResult } from '../systems/actions';
import { bribeCop, buildOp, closeOp, dismissLawyer, expandTurf, hireCrew, hireLawyer, launder, opCost, ownedOp } from '../systems/crimeops';
import type { GameState } from '../types';

const ext = (g: GameState) => g.life.crime.ext;
const result = (g: GameState, title: string, icon: string, text: string, kind: 'good' | 'bad' | 'event' = 'bad') => { if (text) showResult(g, { title, icon, scene: 'perigo', text, kind }); return ''; };
const free = (g: GameState) => (g.life.crime.fugitive ? t('Você é um fugitivo: a polícia está atrás de você.') : null);

const EN_OPS: Record<string, { name: string; desc: string }> = {
  op_revenda: { name: 'Illegal goods resale', desc: 'A small neighborhood resale network. Steady income, steady heat.' },
  op_receptacao: { name: 'Chop shop and fencing', desc: 'Parts and goods with no paper trail, with loyal buyers.' },
  op_jogo: { name: 'Underground gambling', desc: 'An unlicensed betting house, open Thursday to Sunday.' },
  op_contrabando: { name: 'Smuggling route', desc: 'Invoice-free shipments crossing the city every week.' },
  op_falsificacao: { name: 'Forgery workshop', desc: 'Fake documents and goods for people who ask no questions.' },
  op_ciber: { name: 'Cybercrime operation', desc: 'Digital attacks and fraud running in the background.' },
  op_golpes: { name: 'Scam call center', desc: 'A team of callers running fraud at scale.' },
};

for (const o of OPS) {
  registerAction({
    id: `act_${o.id}`, group: 'negocio_ilegal', icon: o.icon, name: o.name, desc: o.desc, minAge: o.minAge, risk: 'alto',
    cost: (g) => opCost(g, o),
    blocked: (g) => {
      const own = ownedOp(g, o.id);
      if (g.life.crime.fugitive) return free(g);
      if (own && own.level >= MAX_LEVEL) return t('O negócio já está no nível máximo.');
      if (!own && ext(g).ops.length >= MAX_OPS) return t('Você já toca {n} negócios ilegais: é o limite.', { n: MAX_OPS });
      if (o.minInt && g.player.stats.inteligencia < o.minInt) return t('Exige inteligência {n}.', { n: o.minInt });
      return null;
    },
    run: (g) => result(g, t(o.name), o.icon, buildOp(g, o.id)),
    en: EN_OPS[o.id],
  });
  registerAction({
    id: `act_${o.id}_fechar`, group: 'negocio_ilegal', icon: '🚪', name: 'Encerrar negócio', desc: 'Fecha a operação e some do mapa.', minAge: 0, risk: 'baixo',
    blocked: (g) => (ownedOp(g, o.id) ? null : t('Você não tem esse negócio.')),
    run: (g) => result(g, t(o.name), '🚪', closeOp(g, o.id), 'event'),
    en: { name: 'Close the business', desc: 'Shuts the operation down and disappears from the map.' },
  });
}

registerAction({
  id: 'act_propina_policial', group: 'corrupcao', icon: '🚔', name: 'Subornar um policial', desc: 'Baixa o calor e rende meses de proteção. O policial pode ser honesto.', minAge: 18, risk: 'alto', cooldown: 3,
  cost: (g) => Math.round(2000 + g.life.crime.heat * 60 + ext(g).bribes * 200),
  blocked: (g) => (g.life.crime.heat < 8 && !ext(g).ops.length ? t('Não há nada para esconder agora.') : null),
  run: (g) => result(g, t('Subornar um policial'), '🚔', bribeCop(g)),
  en: { name: 'Bribe a police officer', desc: 'Lowers heat and buys months of protection. The officer may be honest.' },
});

registerAction({
  id: 'act_advogado_contratar', group: 'corrupcao', icon: '👔', name: 'Contratar advogado criminalista', desc: `Mensalidade fixa. Melhora muito suas chances no tribunal e libera fiança e delação.`, minAge: 18, risk: 'baixo', cost: 5000,
  blocked: (g) => (ext(g).lawyer ? t('Você já tem um advogado.') : null),
  run: (g) => result(g, t('Contratar advogado criminalista'), '👔', hireLawyer(g), 'good'),
  en: { name: 'Hire a criminal defense lawyer', desc: 'Fixed monthly fee. Greatly improves your odds in court and unlocks bail and plea deals.' },
});
registerAction({
  id: 'act_advogado_dispensar', group: 'corrupcao', icon: '📄', name: 'Dispensar o advogado', desc: 'Para de pagar a mensalidade.', minAge: 0, risk: 'baixo',
  blocked: (g) => (ext(g).lawyer ? null : t('Você não tem advogado.')),
  run: (g) => result(g, t('Dispensar o advogado'), '📄', dismissLawyer(g), 'event'),
  en: { name: 'Dismiss the lawyer', desc: 'Stop paying the monthly fee.' },
});

registerAction({
  id: 'act_lavar', group: 'corrupcao', icon: '🧼', name: 'Lavar dinheiro pela empresa', desc: 'Usa sua empresa como fachada: converte dinheiro sujo em limpo, com taxa e risco de fiscalização.', minAge: 18, risk: 'alto', cooldown: 1,
  blocked: (g) => (!g.company ? t('Você precisa de uma empresa de fachada.') : ext(g).dirty < 1000 ? t('Não há dinheiro sujo suficiente para lavar.') : null),
  run: (g) => result(g, t('Lavar dinheiro pela empresa'), '🧼', launder(g, LAUNDER_FEE)),
  en: { name: 'Launder money through the company', desc: 'Uses your company as a front: turns dirty money clean, for a fee and an audit risk.' },
});

registerAction({
  id: 'act_recrutar', group: 'corrupcao', icon: '🧑‍🤝‍🧑', name: 'Recrutar um subordinado', desc: 'Mais gente aumenta a renda dos negócios, mas custa salário e vira risco de delação.', minAge: 16, risk: 'medio', cost: CREW_COST, cooldown: 1,
  blocked: (g) => free(g) ?? (ext(g).crew >= MAX_CREW ? t('Sua equipe já está completa.') : !ext(g).ops.length && !g.life.crime.gang ? t('Monte um negócio ilegal ou entre na máfia antes.') : null),
  run: (g) => result(g, t('Recrutar um subordinado'), '🧑‍🤝‍🧑', hireCrew(g)),
  en: { name: 'Recruit a subordinate', desc: 'More people raise business income, but cost wages and become a snitching risk.' },
});

registerAction({
  id: 'act_territorio', group: 'corrupcao', icon: '🗺️', name: 'Expandir território', desc: 'Dispute mais ruas com rivais. Mais renda, mais ataques de gangues rivais.', minAge: 18, risk: 'alto', cost: (g) => 6000 * (ext(g).turf + 1), cooldown: 3,
  blocked: (g) => free(g) ?? (ext(g).turf >= MAX_TURF ? t('Você já controla todo o território possível.') : !ext(g).ops.length ? t('Monte um negócio ilegal antes.') : null),
  run: (g) => result(g, t('Expandir território'), '🗺️', expandTurf(g)),
  en: { name: 'Expand territory', desc: 'Fight rivals for more streets. More income, more rival attacks.' },
});

