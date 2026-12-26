import { mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { dirname } from 'node:path'

export function createStore(path, seedPath) {
  let pending = Promise.resolve()

  async function replace(state) {
    const content = JSON.stringify(state, null, 2) + '\n'
    parse(content)
    const temporary = path + '.' + randomUUID() + '.tmp'
    const file = await open(temporary, 'wx', 0o600)
    try {
      try {
        await file.writeFile(content)
        await file.sync()
      } finally {
        await file.close()
      }
      await rename(temporary, path)
    } finally {
      // Preserve the write or rename error if cleanup also fails.
      await rm(temporary, { force: true }).catch(() => {})
    }
  }

  function parse(text) {
    const state = JSON.parse(text)
    const collections = ['parts', 'customers', 'invoices', 'ledger', 'stockMovements']
    if (state?.schemaVersion !== 1 || collections.some(key => !Array.isArray(state[key]))) {
      throw new Error('Invalid or unsupported database schema')
    }
    return state
  }

  async function read() {
    return parse(await readFile(path, 'utf8'))
  }

  function serialize(operation) {
    const result = pending.then(operation)
    pending = result.catch(() => {})
    return result
  }

  return {
    read,
    initialize() {
      return serialize(async () => {
        try {
          await read()
        } catch (error) {
          if (error.code !== 'ENOENT') throw error
          const seed = parse(await readFile(seedPath, 'utf8'))
          await mkdir(dirname(path), { recursive: true })
          await replace(seed)
        }
      })
    },
    update(change) {
      return serialize(async () => {
        const state = await read()
        const result = await change(state)
        await replace(state)
        return result
      })
    }
  }
}
