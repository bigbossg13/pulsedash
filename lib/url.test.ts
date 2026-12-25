import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isHttpsUrl } from './url'
import { isSafeCadUrl } from './cad'
import { isSafeImageUrl, isSafeLogo } from './settings'

test('isHttpsUrl accepts only https links within the length limit', () => {
  assert.equal(isHttpsUrl('https://example.com/a.png'), true)
  assert.equal(isHttpsUrl('http://example.com/a.png'), false)
  assert.equal(isHttpsUrl('javascript:alert(1)'), false)
  assert.equal(isHttpsUrl('not a link'), false)
  assert.equal(isHttpsUrl('https://example.com/' + 'a'.repeat(100), 50), false)
})

test('link checks built on it keep their own rules', () => {
  assert.equal(isSafeImageUrl('https://example.com/' + 'a'.repeat(600)), false)
  assert.equal(isSafeCadUrl('https://example.com/robot.glb'), true)
  assert.equal(isSafeCadUrl('https://example.com/robot.zip'), false)
  assert.equal(isSafeCadUrl('http://example.com/robot.glb'), false)
  assert.equal(isSafeLogo('https://example.com/logo.png'), true)
  assert.equal(isSafeLogo('data:image/png;base64,iVBORw0KGgo='), true)
  assert.equal(isSafeLogo('data:text/html;base64,PGgxPg=='), false)
})
