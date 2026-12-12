import { t } from '../../i18n';
import { formatMoney } from '../../sim/core';
import { bizById } from '../../sim/data/renda';
import { bizValue, channelIncome, monetized, renda, royalty, sellAsset } from '../../sim/systems/renda';
import type { GameState } from '../../sim/types';
import { useGame } from '../../store';
import { ActionMenu } from '../components/ActionMenu';
import { Bar } from '../components/bits';

export function RendaPanel({ g }: { g: GameState }) {
  const run = useGame((s) => s.run);
  const r = renda(g);
  const c = r.channel;
  const hasIncome = r.assets.length > 0 || !!c || r.stock.length > 0;
  return (
    <>
      <div className="card">
        <h3>💸 {t('Renda extra')}</h3>
        <div className="grid2">
          <div><div className="small muted">{t('Último mês')}</div><b>{formatMoney(r.month)}</b></div>
          <div><div className="small muted">{t('Total ganho')}</div><b>{formatMoney(r.total)}</b></div>
        </div>
        <div className="stat-label" style={{ marginTop: 8 }}><span>🧰 {t('Reputação de freelancer')}</span><b>{Math.round(r.rep)}</b></div>
        <Bar value={r.rep} color="var(--gold)" />
        <div className="small faint" style={{ marginTop: 6 }}>{t('Bicos na rotina e freelas rendem mais com reputação. Renda passiva cai todo mês sem você precisar trabalhar.')}</div>
      </div>

      <div className="card">
        <h3>🧰 {t('Freelas')} <span className="sub">{t('1 por mês de cada tipo')}</span></h3>
        <ActionMenu g={g} group="freela" />
      </div>

      <div className="card">
        <h3>📚 {t('Obras, canal e negócios')}</h3>
        <ActionMenu g={g} group="renda" />
      </div>

      {hasIncome && (
        <div className="card">
          <h3>📈 {t('Meus rendimentos')}</h3>
          {c && (
            <div className="item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="row">
                <span style={{ fontSize: 28 }}>📺</span>
                <div className="grow">
                  <b>{t(c.name)}</b>
                  <div className="small muted">{c.subs.toLocaleString()} {t('inscritos')} · {c.videos} {t('vídeos')}</div>
                </div>
                <b>{monetized(c) ? `${formatMoney(channelIncome(g, c))}${t('/mês')}` : t('Não monetizado')}</b>
              </div>
            </div>
          )}
          {r.assets.map((a) => {
            const biz = bizById(a.kind);
            return (
              <div className="item" key={a.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div className="row">
                  <span style={{ fontSize: 28 }}>{biz?.icon ?? (a.kind === 'livro' ? '📖' : '🎼')}</span>
                  <div className="grow">
                    <b>{t(a.name)}</b>
                    <div className="small muted">{biz ? t('Valor de venda {v}', { v: formatMoney(bizValue(g, a)) }) : t('Qualidade {n}', { n: a.quality })}</div>
                  </div>
                  <b>{biz ? t('Negócio') : `${formatMoney(royalty(g, a))}${t('/mês')}`}</b>
                  <button className="btn sm danger" onClick={() => confirm(t('Vender ou abrir mão de {n}?', { n: t(a.name) })) && run(sellAsset, a.id)}>{biz ? t('Vender') : t('Ceder')}</button>
                </div>
              </div>
            );
          })}
          {r.stock.length > 0 && <div className="small muted">📦 {t('Lotes à venda: {n}', { n: r.stock.length })}</div>}
        </div>
      )}
    </>
  );
}
