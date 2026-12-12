import { t } from '../../i18n';
import { BIZ, GIGS } from '../data/renda';
import { registerAction, showResult, type ActionDef } from '../systems/actions';
import {
  assetCount, bizCost, buyBiz, buyStock, canAddAsset, composeSong, createChannel, doGig, garageSale, gigPay, postVideo, renda, stockCost, writeBook,
} from '../systems/renda';
import type { GameState } from '../types';

type Spec = Pick<ActionDef, 'id' | 'group' | 'icon' | 'name' | 'desc' | 'minAge' | 'cooldown' | 'risk' | 'blocked'> & { cost?: ActionDef['cost'] };

function def(spec: Spec, en: { name: string; desc: string }, run: (g: GameState) => string) {
  registerAction({
    ...spec, en,
    run: (g) => { const text = run(g); if (text) showResult(g, { title: t(spec.name), icon: spec.icon, scene: 'trabalho', text }); return ''; },
  });
}

// ---------- Freelas ----------

for (const gig of GIGS) {
  def({
    id: `rd_gig_${gig.id}`, group: 'freela', icon: gig.icon, name: gig.name, desc: gig.desc, minAge: gig.minAge, cooldown: 1, risk: 'baixo',
    blocked: (g) => { const n = gig.need(g); return n ? t(n) : null; },
  }, { name: gig.name, desc: gig.desc }, (g) => doGig(g, gig));
}
export const gigPayPreview = (g: GameState, id: string) => { const d = GIGS.find((x) => x.id === id); return d ? gigPay(g, d) : 0; };

// ---------- Obras e canal ----------

def({
  id: 'rd_livro', group: 'renda', icon: '📖', name: 'Escrever um livro', desc: 'Meses de rascunho, uma editora e royalties que pingam por anos.',
  minAge: 16, cooldown: 12, risk: 'baixo',
  blocked: (g) => (g.player.stats.inteligencia < 40 ? t('Inteligência 40') : canAddAsset(g)),
}, { name: 'Write a book', desc: 'Months of drafts, a publisher and royalties that trickle in for years.' }, writeBook);

def({
  id: 'rd_musica', group: 'renda', icon: '🎼', name: 'Compor e registrar uma música', desc: 'Direitos autorais: cada execução rende uns trocados. Exige a carreira musical.',
  minAge: 12, cooldown: 6, risk: 'baixo',
  blocked: (g) => (!g.life.special.music ? t('Você ainda não começou essa carreira.') : g.life.special.music.skill < 15 ? t('Você precisa de mais nível.') : canAddAsset(g)),
}, { name: 'Compose and register a song', desc: 'Royalties: every play pays a little. Requires a music career.' }, composeSong);

def({
  id: 'rd_canal_criar', group: 'renda', icon: '🎬', name: 'Abrir um canal de vídeo', desc: 'Câmera, roteiro e paciência. Monetiza com mil inscritos.',
  minAge: 12, cost: 500, risk: 'baixo',
  blocked: (g) => (renda(g).channel ? t('Você já tem um canal.') : null),
}, { name: 'Start a video channel', desc: 'Camera, script and patience. Monetizes at a thousand subscribers.' }, createChannel);

def({
  id: 'rd_canal_video', group: 'renda', icon: '📹', name: 'Postar um vídeo', desc: 'Constância atrai inscritos; parar faz o canal murchar.',
  minAge: 12, cooldown: 1, risk: 'baixo',
  blocked: (g) => (!renda(g).channel ? t('Abra um canal primeiro.') : null),
}, { name: 'Post a video', desc: 'Consistency attracts subscribers; stopping makes the channel wither.' }, postVideo);

// ---------- Pequenos negócios ----------

for (const b of BIZ) {
  def({
    id: `rd_biz_${b.id}`, group: 'renda', icon: b.icon, name: b.name, desc: b.desc, minAge: 18, cost: () => bizCost(b), risk: 'medio',
    blocked: (g) => (assetCount(g, b.id) >= b.max ? t('Limite de unidades atingido.') : canAddAsset(g)),
  }, { name: b.name, desc: b.desc }, (g) => buyBiz(g, b));
}

// ---------- Revenda ----------

def({
  id: 'rd_revenda', group: 'renda', icon: '📦', name: 'Comprar lote para revender', desc: 'Compre barato, revenda com margem. Pode dar lucro ou encalhar.',
  minAge: 16, cost: () => stockCost(), risk: 'medio',
  blocked: (g) => (renda(g).stock.length >= 3 ? t('Você já tem lotes demais parados.') : null),
}, { name: 'Buy a lot to resell', desc: 'Buy low, resell at a margin. Could profit or sit unsold.' }, buyStock);

def({
  id: 'rd_garagem', group: 'renda', icon: '🏷️', name: 'Vender coisas usadas', desc: 'Um bazar de garagem com o que sobrou no armário.',
  minAge: 12, cooldown: 6, risk: 'baixo',
}, { name: 'Sell used stuff', desc: 'A garage sale with what is left in the closet.' }, garageSale);

