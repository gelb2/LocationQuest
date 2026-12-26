import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8')

test('저장이 거절되면 이유마다 화면에 보일 문장이 있다', () => {
  const screen = new Set([...read('./building-request.ts').matchAll(/^ {2}([A-Z_]+): /gmu)].map(match => match[1]))
  const server = read('../web.server.ts')
  const refusals = [...server.match(/const failures[^=]+= \{([^}]+)\}/u)[1].matchAll(/'([A-Z_]+)'\]/gu)].map(match => match[1])
  assert.equal(refusals.length, 7)
  assert.ok(server.includes("'INVALID_KEY'"))
  assert.deepEqual([...refusals, 'INVALID_KEY'].filter(code => !screen.has(code)), [])
})
