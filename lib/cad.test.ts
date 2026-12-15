import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cadFormatOf, isSafeCadUrl } from './cad'
import { decodePrefs, encodePrefs, sanitizePrefs } from './settings'

test('detects the CAD format from a file name or URL', () => {
  assert.equal(cadFormatOf('Robot V3.GLB'), 'glb')
  assert.equal(cadFormatOf('arm.stl'), 'stl')
  assert.equal(cadFormatOf('https://x.dev/models/bot.3mf?raw=1#top'), '3mf')
  assert.equal(cadFormatOf('bot.step'), null)
  assert.equal(cadFormatOf('bot.glb.zip'), null)
})

test('only https links to a supported format are accepted', () => {
  assert.equal(isSafeCadUrl('https://raw.githubusercontent.com/a/b/main/robot.glb'), true)
  assert.equal(isSafeCadUrl('http://example.com/robot.glb'), false)
  assert.equal(isSafeCadUrl('javascript:alert(1)//.glb'), false)
  assert.equal(isSafeCadUrl('https://example.com/robot.step'), false)
})

test('the model link and caption are saved and travel in share links', () => {
  const p = sanitizePrefs({ cadUrl: ' https://x.dev/robot.stl ', cadCaption: 'Swerve, 2-stage lift' }, 5)
  assert.equal(p.cadUrl, 'https://x.dev/robot.stl')
  const back = decodePrefs(encodePrefs(p, 5), 5)!
  assert.equal(back.cadUrl, 'https://x.dev/robot.stl')
  assert.equal(back.cadCaption, 'Swerve, 2-stage lift')
  assert.equal(sanitizePrefs({ cadUrl: 'ftp://x.dev/robot.stl' }, 5).cadUrl, '')
})
