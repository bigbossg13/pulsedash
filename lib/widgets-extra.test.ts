import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AllianceSelection, Match } from './types'
import { buildBracket } from './bracket'
import { streamView } from './stream'
import { isSafeQrUrl, qrPath } from './qr'
import { defaultPrefs, pagesOf, sanitizePrefs } from './settings'

const T0 = Date.UTC(2026, 9, 10, 16, 0)
const alliances: AllianceSelection[] = [
  { number: 1, name: 'Alliance 1', teams: [1, 2] },
  { number: 2, name: 'Alliance 2', teams: [3, 4] },
  { number: 3, name: 'Alliance 3', teams: [5, 6] },
  { number: 4, name: 'Alliance 4', teams: [7, 8] },
]

function po(label: string, series: number, red: number[], blue: number[], score: [number, number] | null, at: number): Match {
  return {
    key: `p-${label}`, level: 'playoff', series, number: 1, label, longLabel: label,
    scheduled: T0 + at * 60_000, actual: null, posted: null, played: score != null, field: null,
    teams: [
      ...red.map((team, i) => ({ team, alliance: 'red' as const, station: i + 1, onField: true, surrogate: false, noShow: false, dq: false })),
      ...blue.map((team, i) => ({ team, alliance: 'blue' as const, station: i + 1, onField: true, surrogate: false, noShow: false, dq: false })),
    ],
    red: score ? { total: score[0], auto: null, teleop: null, penalty: null } : null,
    blue: score ? { total: score[1], auto: null, teleop: null, penalty: null } : null,
  }
}

test('bracket: double elimination knocks out at the second loss and crowns a champion', () => {
  const matches = [
    po('M1', 1, [1, 2], [7, 8], [100, 50], 0),
    po('M2', 2, [3, 4], [5, 6], [40, 90], 10),
    po('M3', 3, [3, 4], [7, 8], [80, 60], 20), // A4 out (2nd loss)
    po('M4', 4, [1, 2], [5, 6], [70, 75], 30),
    po('M5', 5, [1, 2], [3, 4], [90, 20], 40), // A2 out
    po('F1', 1, [5, 6], [1, 2], [100, 90], 50),
    po('F2', 1, [5, 6], [1, 2], [100, 99], 60),
  ]
  const { series, standings } = buildBracket(matches, alliances)
  assert.deepEqual(series.map(s => s.title), ['Match 1', 'Match 2', 'Match 3', 'Match 4', 'Match 5', 'Final'])
  assert.equal(series[0].red.seed, 1)
  assert.equal(series[0].blue.seed, 4)
  assert.equal(series[5].winner, 'red')
  const by = Object.fromEntries(standings.map(s => [s.seed, s.status]))
  assert.deepEqual(by, { 1: 'out', 2: 'out', 3: 'champion', 4: 'out' })
})

test('bracket: a final listed as a plain playoff match still crowns the last alliance in', () => {
  const matches = [
    po('M1', 1, [1, 2], [7, 8], [100, 50], 0),
    po('M2', 2, [3, 4], [5, 6], [40, 90], 10),
    po('M3', 3, [3, 4], [7, 8], [80, 60], 20),
    po('M4', 4, [1, 2], [5, 6], [90, 75], 30),
    po('M5', 5, [3, 4], [5, 6], [90, 20], 40),
    po('M6', 6, [1, 2], [3, 4], [100, 90], 50),
  ]
  const by = Object.fromEntries(buildBracket(matches, alliances).standings.map(s => [s.seed, s.status]))
  assert.deepEqual(by, { 1: 'champion', 2: 'out', 3: 'out', 4: 'out' })
  // Not while a series is still to play.
  const open = buildBracket([...matches.slice(0, 5), po('M6', 6, [1, 2], [3, 4], null, 50)], alliances).standings
  assert.ok(open.every(s => s.status !== 'champion'))
})

test('bracket: an unfinished final has no winner and nothing scheduled shows nothing', () => {
  const { series } = buildBracket([po('F1', 1, [5, 6], [1, 2], [100, 90], 0), po('F2', 1, [5, 6], [1, 2], null, 10)], alliances)
  assert.equal(series[0].winner, null)
  assert.equal(series[0].redWins, 1)
  assert.equal(buildBracket([], alliances).series.length, 0)
})

test('streamView embeds YouTube and Twitch, links the rest', () => {
  assert.deepEqual(streamView('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'x'), { kind: 'embed', provider: 'YouTube', src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&mute=1&playsinline=1' })
  assert.equal(streamView('https://youtu.be/dQw4w9WgXcQ', 'x')?.kind, 'embed')
  assert.equal(streamView('https://youtube.com/live/dQw4w9WgXcQ?si=1', 'x')?.kind, 'embed')
  const tw = streamView('https://www.twitch.tv/FirstInspires', 'bigbossg13.github.io')
  assert.ok(tw?.kind === 'embed' && tw.src.includes('channel=firstinspires') && tw.src.includes('parent=bigbossg13.github.io'))
  assert.equal(streamView('https://www.youtube.com/@first', 'x')?.kind, 'link')
  assert.equal(streamView('https://example.com/stream', 'x')?.kind, 'link')
  assert.equal(streamView('javascript:alert(1)', 'x'), null)
  assert.equal(streamView('', 'x'), null)
})

test('qrPath encodes text into a square of modules', () => {
  const { size, path } = qrPath('https://example.com')
  assert.ok(size >= 21 && (size - 17) % 4 === 0)
  assert.match(path, /^M\d+ \d+h1v1h-1z/)
  assert.ok(isSafeQrUrl('https://example.com'))
  assert.ok(isSafeQrUrl('mailto:team@example.com'))
  assert.ok(!isSafeQrUrl('javascript:alert(1)'))
  assert.ok(!isSafeQrUrl('not a url'))
})

test('settings sanitize pages, rotation, stream and QR codes', () => {
  const d = defaultPrefs(1)
  const p = sanitizePrefs({
    ...d,
    morePages: [[['bracket'], ['livestream']], [['nope' as never]], [['qr']], [['rankings']], [['rankings']]],
    rotateSeconds: 1,
    queueJump: 'yes' as never,
    streamUrl: 'http://insecure.example/stream',
    qrCodes: [{ label: 'Site', url: 'https://a.example' }, { label: 'Bad', url: 'javascript:x' }, { label: 'x'.repeat(80), url: 'https://b.example' }, { label: 'c', url: 'https://c.example' }, { label: 'd', url: 'https://d.example' }],
  }, 1)
  assert.ok(pagesOf(p).length <= 4)
  assert.deepEqual(p.morePages[0], [['bracket'], ['livestream']])
  assert.equal(p.rotateSeconds, 5)
  assert.equal(p.queueJump, d.queueJump)
  assert.equal(p.streamUrl, '')
  assert.ok(p.qrCodes.length <= 3)
  assert.ok(p.qrCodes.every(q => q.url.startsWith('https://') && q.label.length <= 40))
})
