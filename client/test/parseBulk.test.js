import test from 'node:test'
import assert from 'node:assert/strict'
import { parseBulk } from '../src/parseBulk.js'

test('parses valid lines and skips invalid ones', () => {
  const { cards, skipped } = parseBulk('a :: b\n\nno separator\n :: missing front\nmissing back ::\nc :: d :: e')
  assert.deepEqual(cards, [{ front: 'a', back: 'b' }, { front: 'c', back: 'd :: e' }])
  assert.equal(skipped, 3)
})

test('empty input yields nothing', () => {
  assert.deepEqual(parseBulk('  \n\n'), { cards: [], skipped: 0 })
})
