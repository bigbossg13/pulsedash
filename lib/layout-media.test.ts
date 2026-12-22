import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseVideoList } from './video'
import { defaultPrefs, sanitizePrefs, widthsOf, encodePrefs, decodePrefs } from './settings'

test('parseVideoList reads videos, a playlist and rejects other links', () => {
  const r = parseVideoList([
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/9bZkp7q19f0?si=abc',
    'jNQXAC9IVRw',
    'https://example.com/video',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  ].join('\n'))
  assert.deepEqual(r.videos, ['dQw4w9WgXcQ', '9bZkp7q19f0', 'jNQXAC9IVRw'])
  assert.equal(r.playlist, null)
  assert.deepEqual(r.rejected, ['https://example.com/video'])
  assert.equal(parseVideoList('https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG').playlist, 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG')
  assert.equal(parseVideoList('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ').videos[0], 'dQw4w9WgXcQ')
  assert.deepEqual(parseVideoList('   \n').videos, [])
})

test('four columns, column widths and widget options survive sanitizing', () => {
  const p = sanitizePrefs({
    ...defaultPrefs(1),
    columns: [['next-match'], ['rankings'], ['video'], ['slides'], ['sponsors']],
    colWidths: [[1, 2, 'huge', 1.5, 1]],
    widgetOpts: { video: { size: 'tall', text: 'l', title: 'Hype reel' }, rankings: { size: 'normal', text: 'm' }, bogus: { size: 'tall' }, slides: { size: 'giant' } },
  }, 1)
  assert.equal(p.columns.length, 4)
  assert.deepEqual(widthsOf(p, 0), [1, 2, 1, 1.5])
  assert.deepEqual(p.widgetOpts, { video: { size: 'tall', text: 'l', title: 'Hype reel' } })
  // A page without saved widths is all normal.
  assert.deepEqual(widthsOf({ ...p, colWidths: [] }, 0), [1, 1, 1, 1])
})

test('media, header and footer prefs are checked', () => {
  const p = sanitizePrefs({
    ...defaultPrefs(1),
    slideLinks: [{ url: 'https://example.com/a.jpg', caption: 'At States' }, { url: 'http://insecure.example/b.jpg', caption: '' }, { url: 'javascript:alert(1)', caption: '' }],
    slideSeconds: 1,
    slideFit: 'stretch',
    footer: 'nope',
    showClock: false,
    queueChime: 'yes',
    videos: 'https://youtu.be/dQw4w9WgXcQ',
  }, 1)
  assert.deepEqual(p.slideLinks, [{ url: 'https://example.com/a.jpg', caption: 'At States' }])
  assert.equal(p.slideSeconds, 3)
  assert.equal(p.slideFit, 'cover')
  assert.equal(p.footer, 'full')
  assert.equal(p.showClock, false)
  assert.equal(p.queueChime, false)
  // Share links carry the new settings.
  const back = decodePrefs(encodePrefs(p, 1), 1)
  assert.deepEqual(back?.slideLinks, p.slideLinks)
  assert.equal(back?.videos, p.videos)
  assert.equal(back?.showClock, false)
})
