import { t, tp } from '../../i18n';
import { formatMoney } from '../../sim/core';
import { GANG_RANKS } from '../../sim/data/crime';
import { MAX_CREW, MAX_LEVEL, MAX_OPS, MAX_TURF, OPS } from '../../sim/data/crimeops';
import { actionStatus, getAction, runAction } from '../../sim/systems/actions';
import { opMonthly, opsHeat } from '../../sim/systems/crimeops';
import type { GameState } from '../../sim/types';
import { useGame } from '../../store';
import { ActionMenu } from '../components/ActionMenu';
import { Bar } from '../components/bits';

/** Negócios ilegais: lista com renda, nível e botões de montar, ampliar e encerrar. */
function OpsList({ g }: { g: GameState }) {
  const run = useGame((s) => s.run);
  const e = g.life.crime.ext;
  return (
    <div className="actions">
      {OPS.map((o) => {
        const own = e.ops.find((x) => x.id === o.id);
        const build = getAction(`act_${o.id}`)!;
        const st = actionStatus(g, build);
        const close = getAction(`act_${o.id}_fechar`)!;
        return (
          <div key={o.id} className="action" style={{ cursor: 'default', flexWrap: 'wrap', gap: 6 }}>
            <span className="action-ic">{o.icon}</span>
            <span className="grow" style={{ textAlign: 'left', minWidth: 160 }}>
              <b>{t(o.name)}</b>{own && <span className="chip" style={{ marginLeft: 6 }}>{t('Nível')} {own.level}/{MAX_LEVEL}</span>}
              <span className="small muted" style={{ display: 'block' }}>
                {own ? `${t('Renda estimada')}: ${formatMoney(opMonthly(g, o.id), true)}/${t('mês')}` : st.ok || !st.reason ? t(o.desc) : st.reason}
              </span>
            </span>
            <span className="action-side" style={{ flexDirection: 'row', gap: 6 }}>
              {(st.ok || !own || own.level < MAX_LEVEL) && (
                <button className="btn sm" disabled={!st.ok} onClick={() => run(runAction, build.id)}>
                  {own ? t('Ampliar') : t('Montar')} · {formatMoney(st.cost, true)}
                </button>
              )}
              {own && <button className="btn sm danger" onClick={() => run(runAction, close.id)}>{t('Encerrar')}</button>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function RuaPanel({ g }: { g: GameState }) {
  const c = g.life.crime;
  const prison = c.prison;
  const rank = c.gang ? GANG_RANKS[c.gang.rank] : null;
  return (
    <>
      <div className="card">
        <h3>🕶️ {t('Rua')}</h3>
        {prison && (
          <div className="insight bad" style={{ marginBottom: 10 }}>
            <span>⛓️</span>
            <span>{c.ext.reform ? `${t('Reformatório')}. ` : ''}{t('Você está preso: faltam {n}.', { n: tp(prison.monthsLeft, '{n} mês', '{n} meses') })} {t('Conduta')}: {Math.round(prison.conduct)}/100.</span>
          </div>
        )}
        {c.fugitive && <div className="insight bad" style={{ marginBottom: 10 }}><span>🚨</span><span>{t('Você é um fugitivo: a polícia está atrás de você.')}</span></div>}
        <div className="stat-label"><span>🚓 {t('Atenção da polícia')}</span><b>{Math.round(c.heat)}</b></div>
        <Bar value={c.heat} color={c.heat >= 60 ? 'var(--bad)' : c.heat >= 25 ? 'var(--warn)' : 'var(--good)'} />
        <div className="kpis" style={{ marginTop: 10 }}>
          <div className="kpi"><div className="v">{c.record}</div><div className="l">⚖️ {t('Condenações')}</div></div>
          <div className="kpi"><div className="v">{c.weapon ? '✅' : '—'}</div><div className="l">🔫 {t('Arma')}</div></div>
          <div className="kpi"><div className="v">{rank ? t(rank.name) : '—'}</div><div className="l">🎩 {t('Máfia')}</div></div>
          <div className="kpi"><div className="v">{g.life.karma}</div><div className="l">☯️ {t('Karma')}</div></div>
        </div>
        {rank && c.gang && <p className="small faint" style={{ margin: '8px 0 0' }}>{t(c.gang.name)} · {t('lealdade')} {Math.round(c.gang.loyalty)} · {t('missões')} {c.mafiaMissions}</p>}
        <div className="kpis" style={{ marginTop: 8 }}>
          <div className="kpi"><div className="v">{formatMoney(c.ext.dirty, true)}</div><div className="l">💸 {t('Dinheiro sujo')}</div></div>
          <div className="kpi"><div className="v">{Math.round(c.ext.rep)}</div><div className="l">😎 {t('Fama na rua')}</div></div>
          <div className="kpi"><div className="v">{c.ext.crew}/{MAX_CREW}</div><div className="l">🧑‍🤝‍🧑 {t('Equipe')}</div></div>
          <div className="kpi"><div className="v">{c.ext.turf}/{MAX_TURF}</div><div className="l">🗺️ {t('Território')}</div></div>
        </div>
        <p className="small faint" style={{ margin: '8px 0 0' }}>
          {c.ext.juvRecord > 0 && <>🏫 {t('Ficha juvenil')}: {c.ext.juvRecord} · </>}
          {c.ext.lawyer && <>👔 {t('Advogado de confiança')} · </>}
          {c.ext.cop > 0 && <>🚔 {t('Proteção policial')}: {tp(c.ext.cop, '{n} mês', '{n} meses')} · </>}
          {c.ext.probation > 0 && <>⚖️ {t('Condicional')}: {tp(c.ext.probation, '{n} mês', '{n} meses')} · </>}
          {c.ext.ops.length > 0 && <>🔥 {t('Calor mensal dos negócios')}: +{opsHeat(g).toFixed(1)}</>}
        </p>
        {c.informant && <p className="small faint" style={{ margin: '4px 0 0' }}>🐀 {t('Você é informante da polícia.')}</p>}
      </div>

      {(prison || c.fugitive) && (
        <div className="card">
          <h3>{prison ? '⛓️' : '🏳️'} {prison ? t('Vida na prisão') : t('Fuga')}</h3>
          <ActionMenu g={g} group="prisao" />
        </div>
      )}

      {!prison && (
        <>
          <div className="card">
            <h3>💣 {t('Crimes')}</h3>
            <p className="small muted" style={{ margin: '0 0 10px' }}>{t('Cada crime atrai a atenção da polícia. Se você for pego, vai a julgamento. A pena depende do país.')}</p>
            <ActionMenu g={g} group="crime" />
          </div>
          <div className="card">
            <h3>🎩 {t('Crime organizado')}</h3>
            <ActionMenu g={g} group="mafia" />
          </div>
          <div className="card">
            <h3>🏴 {t('Negócios ilegais')}</h3>
            <p className="small muted" style={{ margin: '0 0 10px' }}>{t('Renda mensal em troca de calor, risco de estouro e ataques de rivais. Até {n} negócios ao mesmo tempo.', { n: MAX_OPS })}</p>
            <OpsList g={g} />
          </div>
          <div className="card">
            <h3>🕴️ {t('Corrupção e organização')}</h3>
            <p className="small muted" style={{ margin: '0 0 10px' }}>{t('Propina, advogado, lavagem de dinheiro, equipe e território. Dinheiro sujo atrai o fisco e é confiscado em condenações.')}</p>
            <ActionMenu g={g} group="corrupcao" />
          </div>
        </>
      )}
    </>
  );
}
