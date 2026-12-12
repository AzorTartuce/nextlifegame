import { useState } from 'react';
import { t } from '../../i18n';
import { formatMoney } from '../../sim/core';
import { TRAITS } from '../../sim/data/traits';
import { OFFICES } from '../../sim/data/politics';
import { godEdit } from '../../sim/systems/god';
import { godOffice, godSkip, godSkipToAge } from '../../sim/systems/godsim';
import { officeName } from '../../sim/systems/politics';
import type { GameState, Person, Stats } from '../../sim/types';
import { useGame } from '../../store';
import { STAT_META } from '../components/bits';

const KEYS: (keyof Stats)[] = ['saude', 'felicidade', 'inteligencia', 'aparencia', 'carisma', 'estresse'];

function Editor({ g, person, isMe }: { g: GameState; person: Person; isMe: boolean }) {
  const run = useGame((s) => s.run);
  const npc = g.npcs[person.id];
  const [stats, setStats] = useState<Stats>({ ...person.stats });
  const [traits, setTraits] = useState<string[]>([...person.traits]);
  const [relation, setRelation] = useState(npc?.relation ?? 0);
  const [money, setMoney] = useState(0);
  const apply = () => {
    run(godEdit, person.id, { stats, traits, relation: npc ? relation : undefined, money: isMe ? money : undefined });
    setMoney(0);
  };
  const toggle = (id: string) => setTraits((tr) => (tr.includes(id) ? tr.filter((x) => x !== id) : [...tr, id].slice(-3)));
  return (
    <>
      {KEYS.map((k) => (
        <div key={k} className="ctrl">
          <div className="ctrl-head">{STAT_META[k].icon} {t(STAT_META[k].label)} <span>{Math.round(stats[k])}</span></div>
          <input type="range" min={0} max={100} value={stats[k]} onChange={(e) => setStats({ ...stats, [k]: Number(e.target.value) })} />
        </div>
      ))}
      {npc && (
        <div className="ctrl">
          <div className="ctrl-head">🤝 {t('Relação com você')} <span>{Math.round(relation)}</span></div>
          <input type="range" min={0} max={100} value={relation} onChange={(e) => setRelation(Number(e.target.value))} />
        </div>
      )}
      <div className="group-title" style={{ marginTop: 6 }}>{t('Traços (até 3)')}</div>
      <div className="chips" style={{ marginTop: 0 }}>
        {TRAITS.map((tr) => <button key={tr.id} className={traits.includes(tr.id) ? 'on' : ''} onClick={() => toggle(tr.id)}>{tr.icon} {t(person.gender === 'f' ? tr.f : tr.m)}</button>)}
      </div>
      {isMe && (
        <div className="ctrl">
          <div className="ctrl-head">💵 {t('Dinheiro')} <span>{money >= 0 ? '+' : '−'}{formatMoney(Math.abs(money))}</span></div>
          <div className="btn-row">
            {[-10000, 10000, 100000, 1000000].map((d) => <button key={d} className="btn sm" onClick={() => setMoney(money + d)}>{d > 0 ? '+' : '−'}{formatMoney(Math.abs(d), true)}</button>)}
            <button className="btn sm" onClick={() => setMoney(0)}>0</button>
          </div>
        </div>
      )}
      <button className="btn primary block" style={{ marginTop: 10 }} onClick={apply}>⚡ {t('Aplicar')}</button>
    </>
  );
}

function Simulator({ g }: { g: GameState }) {
  const run = useGame((s) => s.run);
  const [age, setAge] = useState(Math.min(99, Math.floor((g.t - g.player.birth) / 12) + 5));
  const [office, setOffice] = useState(OFFICES.length - 1);
  const dead = !!g.dead;
  return (
    <div style={{ marginBottom: 14 }}>
      <div className="group-title">⏩ {t('Simular a vida')}</div>
      <p className="small muted" style={{ margin: '0 0 8px' }}>{t('A vida segue sozinha: eventos são decididos ao acaso e a rotina vai no piloto automático. O tempo avança em turnos, então pode passar um pouco do pedido.')}</p>
      <div className="btn-row">
        {[[3, '+3 meses'], [6, '+6 meses'], [12, '+1 ano'], [36, '+3 anos'], [60, '+5 anos'], [120, '+10 anos']].map(([m, label]) => (
          <button key={m} className="btn sm" disabled={dead} onClick={() => run(godSkip, m as number)}>{t(label as string)}</button>
        ))}
      </div>
      <div className="ctrl" style={{ marginTop: 8 }}>
        <div className="ctrl-head">🎂 {t('Pular até a idade')}</div>
        <div className="btn-row">
          <input className="input" type="number" min={1} max={110} value={age} onChange={(e) => setAge(Number(e.target.value))} aria-label={t('Pular até a idade')} style={{ width: 90 }} />
          <button className="btn sm" disabled={dead || !age} onClick={() => run(godSkipToAge, age)}>{t('Ir')}</button>
        </div>
      </div>
      <div className="ctrl">
        <div className="ctrl-head">🏛️ {t('Assumir um cargo político')}</div>
        <div className="btn-row">
          <select className="input" value={office} onChange={(e) => setOffice(Number(e.target.value))} aria-label={t('Assumir um cargo político')}>
            {OFFICES.map((o, i) => <option key={o.name} value={i}>{o.icon} {t(officeName(g, i))}</option>)}
          </select>
          <button className="btn sm" disabled={dead} onClick={() => run(godOffice, office)}>{t('Assumir o cargo')}</button>
        </div>
      </div>
    </div>
  );
}

export function GodPanel({ g }: { g: GameState }) {
  const [id, setId] = useState(g.player.id);
  const npcs = Object.values(g.npcs).filter((n) => n.alive);
  const person: Person = id === g.player.id ? g.player : g.npcs[id] ?? g.player;
  return (
    <>
      <Simulator g={g} />
      <select className="input" value={id} onChange={(e) => setId(e.target.value)} aria-label={t('Pessoa')} style={{ marginBottom: 10 }}>
        <option value={g.player.id}>{person === g.player || id === g.player.id ? g.player.firstName : ''} ({t('você')})</option>
        {npcs.map((n) => <option key={n.id} value={n.id}>{n.firstName} {n.lastName} · {n.role}</option>)}
      </select>
      <Editor key={person.id} g={g} person={person} isMe={person.id === g.player.id} />
    </>
  );
}
