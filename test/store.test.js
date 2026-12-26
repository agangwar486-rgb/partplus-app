import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { createStore } from '../lib/store.js'

test('failed store updates preserve the database and allow subsequent writes', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'partpulse-store-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const path = join(directory, 'db.json')
  const seed = fileURLToPath(new URL('../data/seed.json', import.meta.url))
  const store = createStore(path, seed)
  await store.initialize()
  const original = await readFile(path, 'utf8')

  await assert.rejects(store.update(state => {
    state.parts.pop()
    throw new Error('Transaction aborted')
  }), /Transaction aborted/)
  await assert.rejects(store.update(state => {
    delete state.ledger
  }), /Invalid or unsupported database schema/)
  assert.equal(await readFile(path, 'utf8'), original)

  await store.update(state => { state.parts[0].stockQuantity = 0 })
  const restarted = createStore(path, seed)
  await restarted.initialize()
  assert.equal((await restarted.read()).parts[0].stockQuantity, 0)
  await writeFile(path, '{')
  await assert.rejects(restarted.initialize(), SyntaxError)
  assert.equal(await readFile(path, 'utf8'), '{')
})
