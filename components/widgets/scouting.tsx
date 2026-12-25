'use client'
// Scouting widgets: cards for the next match's partners and opponents, and
// your team's scores over this event and EPA over the season.
import { useEffect, useId, useState } from 'react'
import { Empty, fmt, ratingLabel, ratingOf, teamName, type DisplayCtx } from '../ui'
import { matchup, strengthsOf, teamForm } from '@/lib/scouting'
import { fetchSeasonTrend, type SeasonEvent } from '@/lib/epa'
import { DEMO_CODE } from '@/lib/demo'
import { matchName, useLang, useT } from '@/lib/i18n'

// ── Opponent cards ───────────────────────────────────────────────────────────

export function Opponents({ ctx }: { ctx: DisplayCtx }) {
  const t = useT()
  const lang = useLang()
  const team = ctx.team!
  const m = ctx.queue?.match
  if (!m) return <Empty title={t('No upcoming match')}><span>{t('Cards for your partners and opponents show up once your next match is scheduled.')}</span></Empty>
  const { partners, opponents } = matchup(m, team)
  return (
    <div className="scout">
      <p className="hint">{t('For {match}', { match: matchName(lang, m.longLabel) })}</p>
      <ScoutGroup ctx={ctx} title={t('Partner')} teams={partners} kind="partner" />
      <ScoutGroup ctx={ctx} title={t('Opponents')} teams={opponents} kind="opponent" />
    </div>
  )
}

function ScoutGroup({ ctx, title, teams, kind }: { ctx: DisplayCtx; title: string; teams: number[]; kind: 'partner' | 'opponent' }) {
  if (!teams.length) return null
  return (
    <section className={`scout-group ${kind}`} aria-label={title}>
      <h3>{title}</h3>
      <ul>{teams.map(n => <ScoutCard key={n} ctx={ctx} team={n} />)}</ul>
    </section>
  )
}

function ScoutCard({ ctx, team }: { ctx: DisplayCtx; team: number }) {
  const t = useT()
  const rank = ctx.snapshot.rankings.find(r => r.team === team)
  const st = ctx.snapshot.stats[team]
  const form = teamForm(ctx.snapshot.matches, team)
  const last = form.scores.slice(-3)
  const strengths = strengthsOf(ctx.snapshot.stats, team)
  const rating = ratingOf(ctx, team)
  return (
    <li className={`scout-card ${ctx.watch.has(team) ? 'watch' : ''}`}>
      <div className="sc-head">
        <span className="n">{team}</span>
        <span className="nm">{teamName(ctx, team) ?? t('Unknown team')}</span>
        {rank ? <span className="badge">{t('Rank {n}', { n: rank.rank })}</span> : null}
      </div>
      <dl className="sc-stats">
        <div><dt>{ratingLabel(ctx)}</dt><dd>{fmt(rating)}</dd></div>
        <div><dt>{t('Auto')}</dt><dd>{fmt(st?.autoOpr)}</dd></div>
        <div><dt>{t('Teleop')}</dt><dd>{fmt(st?.teleopOpr)}</dd></div>
        {rank?.wins != null ? <div><dt>{t('Record')}</dt><dd>{rank.wins}-{rank.losses ?? 0}-{rank.ties ?? 0}</dd></div> : null}
      </dl>
      {strengths.length ? (
        <p className="sc-tags">{strengths.map(s => <span key={s} className="flag">{s === 'auto' ? t('Strong auto') : t('Strong teleop')}</span>)}</p>
      ) : null}
      <p className="sc-form">
        {last.length ? (
          <>
            <span className="k">{t('Last scores')}</span>{' '}
            {last.map((s, i) => (
              <span key={i} className={`sc-score ${s.won == null ? 'tie' : s.won ? 'win' : 'loss'}`}>
                {s.score}<span className="sr-only"> {t('in {match}', { match: s.label })}, {s.won == null ? t('tie') : s.won ? t('win') : t('loss')}</span>
              </span>
            ))}
          </>
        ) : <span className="hint">{t('No matches played here yet')}</span>}
      </p>
    </li>
  )
}

// ── Season trend ─────────────────────────────────────────────────────────────

/** This team's season events from the EPA mirror, cached for the session. */
function useSeasonTrend(team: number | null, season: number | null, enabled: boolean) {
  const [state, setState] = useState<{ events: SeasonEvent[] | null; error: boolean }>({ events: null, error: false })
  useEffect(() => {
    if (!enabled || team == null || season == null) return
    const key = `pulsedash:trend:${season}:${team}`
    try {
      const c = JSON.parse(sessionStorage.getItem(key) ?? 'null')
      if (c && Date.now() - c.at < 30 * 60_000) return setState({ events: c.events, error: false })
    } catch { /* fetch instead */ }
    const ac = new AbortController()
    fetchSeasonTrend(team, season, ac.signal)
      .then(events => {
        setState({ events, error: false })
        try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), events })) } catch { /* ignore */ }
      })
      .catch(() => { if (!ac.signal.aborted) setState(s => ({ ...s, error: true })) })
    return () => ac.abort()
  }, [team, season, enabled])
  return state
}

export function Trend({ ctx }: { ctx: DisplayCtx }) {
  const t = useT()
  const team = ctx.team!
  const demo = ctx.snapshot.event?.code === DEMO_CODE
  const season = useSeasonTrend(team, ctx.snapshot.event?.season ?? null, !demo)
  const scores = teamForm(ctx.snapshot.matches, team).scores
  const epaEvents = (season.events ?? []).filter(e => e.epa != null)
  return (
    <div className="trend">
      <LineChart
        title={t('Our alliance score, match by match')}
        points={scores.map(s => ({ label: s.label, value: s.score }))}
        empty={t('No matches played here yet')}
      />
      {demo ? null : (
        <LineChart
          title={t('Our EPA, event by event this season')}
          points={epaEvents.map(e => ({ label: e.name, short: e.code, value: Math.round(e.epa! * 10) / 10 }))}
          empty={season.error ? t('Couldn’t load the season from EPA.') : season.events ? t('No other events this season yet') : t('Loading the season…')}
        />
      )}
    </div>
  )
}

interface Point { label: string; short?: string; value: number }

/** A small single-series line chart in the team color, with a table for screen readers. */
function LineChart({ title, points, empty }: { title: string; points: Point[]; empty: string }) {
  const id = useId()
  const t = useT()
  const W = 320
  const H = 120
  const pad = { l: 34, r: 10, t: 10, b: 22 }
  if (!points.length) {
    return (
      <figure className="chart">
        <figcaption>{title}</figcaption>
        <p className="hint">{empty}</p>
      </figure>
    )
  }
  const max = Math.max(...points.map(p => p.value), 1)
  const top = niceCeil(max)
  const x = (i: number) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1))
  const y = (v: number) => pad.t + (1 - v / top) * (H - pad.t - pad.b)
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const lastI = points.length - 1
  const best = points.reduce((b, p, i) => (p.value > points[b].value ? i : b), 0)
  // Label at most ~6 x positions so names don't collide.
  const step = Math.ceil(points.length / 6)
  return (
    <figure className="chart" aria-labelledby={id}>
      <figcaption id={id}>{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={id} preserveAspectRatio="xMidYMid meet">
        {[0, top / 2, top].map(v => (
          <g key={v} className="grid">
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} />
            <text x={pad.l - 6} y={y(v)} dy="0.32em" textAnchor="end">{v}</text>
          </g>
        ))}
        <path d={path} className="line" />
        {points.map((p, i) => (
          <g key={i} className="pt">
            <circle cx={x(i)} cy={y(p.value)} r={12} className="hit"><title>{`${p.label}: ${p.value}`}</title></circle>
            <circle cx={x(i)} cy={y(p.value)} r={4} className="dot" />
            {i % step === 0 || i === lastI ? (
              <text x={x(i)} y={H - 6} textAnchor="middle" className="xl">{(p.short ?? p.label).slice(0, 10)}</text>
            ) : null}
          </g>
        ))}
        {[best, lastI].filter((v, i, a) => a.indexOf(v) === i).map(i => (
          <text key={`v${i}`} x={x(i)} y={y(points[i].value) - 8} textAnchor="middle" className="val">{points[i].value}</text>
        ))}
      </svg>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead><tr><th scope="col">{t('When')}</th><th scope="col">{t('Value')}</th></tr></thead>
        <tbody>{points.map((p, i) => <tr key={i}><th scope="row">{p.label}</th><td>{p.value}</td></tr>)}</tbody>
      </table>
    </figure>
  )
}

function niceCeil(v: number): number {
  const mag = 10 ** Math.floor(Math.log10(v))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * mag >= v) return m * mag
  return 10 * mag
}
