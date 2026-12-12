import { t } from '../../i18n';
import { changeMoney, changeStats, clamp, currentWorld, formatMoney, pushFeed } from '../core';
import { BIZ, BOOK_TITLES, CHANNEL_NAMES, SONG_TITLES, bizById, type BizDef, type GigDef } from '../data/renda';
import { chance, pick, rnd, rrange } from '../rng';
import type { Deltas, GameState, RendaAsset, RendaChannel, RendaState } from '../types';

/** Multiplicador de salário da cidade atual: tudo aqui acompanha o custo de vida do lugar. */
export const wageK = () => Math.max(0.2, currentWorld().city.wage);

export const renda = (g: GameState): RendaState => g.life.renda;

const MAX_ASSETS = 12;

// ---------- Bicos da agenda ----------

/** Pagamento mensal das horas semanais de "Bicos". Reputação rende mais; horas demais cansam; clientes às vezes não pagam. */
export function bicoMonth(g: GameState, hours: number): number {
  if (hours <= 0) return 0;
  const r = renda(g);
  const s = g.player.stats;
  const eff = hours <= 20 ? hours : 20 + (hours - 20) * 0.6;
  const rate = (9 + s.inteligencia * 0.08 + s.carisma * 0.05) * wageK() * (1 + r.rep / 150);
  let pay = eff * 4.3 * rate;
  const calote = chance(g, clamp(0.1 - r.rep / 1200, 0.03, 0.1));
  if (calote) {
    pay *= 0.35;
    if (chance(g, 0.3)) pushFeed(g, '🙄', t('Um cliente de bico sumiu sem pagar o combinado.'), 'bad');
  }
  r.rep = clamp(r.rep + Math.min(0.5, hours / 40) * (1 - r.rep / 120), 0, 60);
  return Math.max(0, Math.round(pay));
}

// ---------- Freelas (ações) ----------

export function gigPay(g: GameState, def: GigDef): number {
  const r = renda(g);
  const skill = g.player.stats[def.skill];
  return Math.round(def.pay * wageK() * (0.75 + r.rep / 120) * (0.7 + skill / 200));
}

export function doGig(g: GameState, def: GigDef): string {
  const r = renda(g);
  const base = gigPay(g, def);
  changeStats(g, { estresse: def.stress });
  const bad = chance(g, clamp(0.14 - r.rep / 800, 0.04, 0.14));
  if (bad) {
    r.gigs += 1;
    const pay = Math.round(base * 0.3);
    changeMoney(g, pay);
    r.total += pay;
    return t('O cliente reclamou de tudo e só pagou uma parte: {v}. Reputação intacta, orgulho nem tanto.', { v: formatMoney(pay) });
  }
  const pay = Math.round(base * rrange(g, 0.85, 1.25));
  const tip = chance(g, 0.12);
  const total = pay + (tip ? Math.round(pay * 0.3) : 0);
  changeMoney(g, total);
  r.total += total;
  r.gigs += 1;
  r.rep = clamp(r.rep + 1.6 * (1 - r.rep / 110), 0, 100);
  changeStats(g, { felicidade: 1 });
  return tip
    ? t('Trabalho entregue e elogiado. Você recebeu {v}, com gorjeta!', { v: formatMoney(total) })
    : t('Trabalho entregue no prazo. Você recebeu {v}.', { v: formatMoney(total) });
}

// ---------- Obras autorais: livros e músicas ----------

const count = (g: GameState, kind: string) => renda(g).assets.filter((a) => a.kind === kind).length;
export const assetCount = count;

function newAsset(g: GameState, a: Omit<RendaAsset, 'id' | 't'>): RendaAsset {
  g.nextId += 1;
  const asset: RendaAsset = { id: g.nextId, t: g.t, ...a };
  renda(g).assets.push(asset);
  return asset;
}

export const canAddAsset = (g: GameState) => (renda(g).assets.length >= MAX_ASSETS ? t('Você já tem obras e negócios demais para cuidar.') : null);

export function writeBook(g: GameState): string {
  const s = g.player.stats;
  const q = clamp(Math.round(s.inteligencia * 0.5 + s.carisma * 0.15 + (g.job?.careerId === 'escritor' ? 12 : 0) + rrange(g, -8, 28)));
  const name = pick(g, BOOK_TITLES);
  const hit = q >= 70 && chance(g, 0.18);
  const asset = newAsset(g, { kind: 'livro', name, cost: 0, quality: q, boost: hit ? 5 : 1 });
  const adv = Math.round((q * 8 + (hit ? 1500 : 0)) * wageK());
  changeMoney(g, adv);
  renda(g).total += adv;
  changeStats(g, { felicidade: hit ? 10 : 4, estresse: 4, inteligencia: 0.4 });
  if (hit) return t('"{n}" virou best-seller! Adiantamento de {v} e royalties gordos todo mês.', { n: asset.name, v: formatMoney(adv) });
  return q >= 45
    ? t('"{n}" foi publicado. Adiantamento de {v} e royalties todo mês.', { n: asset.name, v: formatMoney(adv) })
    : t('"{n}" saiu por uma editora pequena. Adiantamento de {v}; as vendas serão modestas.', { n: asset.name, v: formatMoney(adv) });
}

export function composeSong(g: GameState): string {
  const m = g.life.special.music;
  const skill = m?.skill ?? 0;
  const q = clamp(Math.round(skill * 0.7 + g.player.stats.carisma * 0.1 + rrange(g, -5, 25)));
  const name = pick(g, SONG_TITLES);
  const hit = q >= 65 && chance(g, 0.15);
  const asset = newAsset(g, { kind: 'musica', name, cost: 0, quality: q, boost: hit ? 5 : 1 });
  changeStats(g, { felicidade: hit ? 8 : 3, carisma: 0.2 });
  return hit
    ? t('"{n}" tocou em todo lugar! Os direitos autorais vão render por muito tempo.', { n: asset.name })
    : t('Você registrou a música "{n}". Os direitos autorais pingam todo mês.', { n: asset.name });
}

/** Royalty mensal de uma obra: forte no início, cai com os anos, mas nunca zera. */
export function royalty(g: GameState, a: RendaAsset): number {
  const months = Math.max(0, g.t - a.t);
  const decay = 0.3 + 0.7 * Math.pow(0.5, months / 36);
  const base = a.kind === 'livro' ? 80 : 65;
  return Math.round((a.quality / 100) * base * a.boost * decay * wageK());
}

// ---------- Canal de vídeo ----------

export function createChannel(g: GameState): string {
  renda(g).channel = { name: pick(g, CHANNEL_NAMES), subs: 0, videos: 0, lastPost: g.t };
  return t('Você abriu o canal "{n}". O primeiro vídeo tem 3 visualizações (2 são suas).', { n: renda(g).channel!.name });
}

export function postVideo(g: GameState): string {
  const c = renda(g).channel!;
  const s = g.player.stats;
  let gain = (12 + s.carisma * 0.7 + s.inteligencia * 0.25) * rrange(g, 0.6, 1.5) * (1 + Math.min(c.videos, 60) / 40);
  gain += c.subs * 0.012;
  c.videos += 1;
  c.lastPost = g.t;
  changeStats(g, { estresse: 2, felicidade: 1 });
  if (chance(g, 0.05)) {
    const boom = Math.round(gain * rrange(g, 8, 25) + 150);
    c.subs += boom;
    return t('O vídeo viralizou! +{n} inscritos de uma vez.', { n: boom });
  }
  c.subs += Math.round(gain);
  return t('Vídeo no ar: +{n} inscritos. Total: {v}.', { n: Math.round(gain), v: c.subs });
}

export const monetized = (c: RendaChannel | null) => !!c && c.subs >= 1000;

/** Receita mensal do canal: anúncios a partir de mil inscritos, patrocínio a partir de dez mil. */
export function channelIncome(g: GameState, c: RendaChannel): number {
  if (!monetized(c)) return 0;
  const active = g.t - c.lastPost <= 3 ? 1 : 0.4;
  const ads = c.subs * 0.03;
  const spons = c.subs >= 10000 ? c.subs * 0.012 : 0;
  return Math.round((ads + spons) * active * wageK());
}

// ---------- Pequenos negócios ----------

export const bizCost = (def: BizDef) => Math.round(def.cost * wageK());

export function buyBiz(g: GameState, def: BizDef): string {
  const q = rrange(g, 0.75, 1.3);
  newAsset(g, { kind: def.id, name: def.name, cost: bizCost(def), quality: Math.round(q * 100) / 100, boost: 1 });
  changeStats(g, { felicidade: 2 });
  return q >= 1.1
    ? t('Você fechou negócio em um ponto excelente. Esse vai render bem.')
    : t('Negócio aberto. Agora é deixar rodar e torcer para o ponto ser bom.');
}

export const bizValue = (g: GameState, a: RendaAsset) => Math.round(a.cost * clamp(0.65 - (g.t - a.t) / 400, 0.3, 0.65));

export function sellAsset(g: GameState, id: number): string {
  const r = renda(g);
  const i = r.assets.findIndex((a) => a.id === id);
  if (i < 0) return '';
  const a = r.assets[i];
  const v = bizById(a.kind) ? bizValue(g, a) : 0;
  r.assets.splice(i, 1);
  if (v > 0) changeMoney(g, v);
  const msg = v > 0 ? t('Você vendeu {n} por {v}.', { n: t(a.name), v: formatMoney(v) }) : t('Você abriu mão dos direitos de "{n}".', { n: a.name });
  pushFeed(g, '🤝', msg, 'info');
  return msg;
}

// ---------- Revenda ----------

export const stockCost = () => Math.round(600 * wageK());

export function buyStock(g: GameState): string {
  const r = renda(g);
  r.stock.push({ cost: stockCost(), ready: g.t + 1 + Math.floor(rnd(g) * 3) });
  return t('Você comprou um lote de mercadoria para revender. Em poucos meses ele sai.');
}

export function garageSale(g: GameState): string {
  const pay = Math.round(rrange(g, 150, 520) * wageK());
  changeMoney(g, pay);
  renda(g).total += pay;
  changeStats(g, { estresse: -1 });
  return t('Você vendeu tralhas que acumulava em casa e apurou {v}. A estante agradece.', { v: formatMoney(pay) });
}

// ---------- Tick mensal ----------

export function rendaTick(g: GameState, acc: Deltas) {
  const r = renda(g);
  let inc = 0;

  for (const a of r.assets) {
    if (a.kind === 'livro' || a.kind === 'musica') inc += royalty(g, a);
    else {
      const def = bizById(a.kind);
      if (!def) continue;
      inc += a.cost * def.yield * a.quality * rrange(g, 0.6, 1.4);
      if (chance(g, def.breakdown)) {
        const fix = Math.min(Math.max(0, g.money), Math.round(a.cost * 0.06));
        if (fix > 0) {
          changeMoney(g, -fix, acc);
          pushFeed(g, '🔧', t('{n}: conserto inesperado de {v}.', { n: t(a.name), v: formatMoney(fix) }), 'bad');
        }
      }
    }
  }

  const c = r.channel;
  if (c) {
    if (g.t - c.lastPost > 3 && c.subs > 0) c.subs = Math.max(0, Math.round(c.subs * 0.985));
    const was = monetized(c);
    inc += channelIncome(g, c);
    if (!was && monetized(c)) pushFeed(g, '📺', t('Seu canal bateu mil inscritos e foi monetizado!'), 'milestone');
  }

  for (let i = r.stock.length - 1; i >= 0; i--) {
    const lot = r.stock[i];
    if (lot.ready > g.t) continue;
    const mult = rrange(g, 0.75, 1.5) + g.player.stats.carisma / 400;
    inc += lot.cost * mult;
    r.stock.splice(i, 1);
  }

  inc = Math.max(0, Math.round(inc));
  r.month = inc;
  if (inc > 0) {
    r.total += inc;
    changeMoney(g, inc, acc);
  }
}

export const hasAnyRenda = (g: GameState) => { const r = renda(g); return r.gigs > 0 || r.assets.length > 0 || !!r.channel || r.stock.length > 0; };
export { BIZ };
