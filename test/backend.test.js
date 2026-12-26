import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import test from 'node:test'

test('inventory CRUD, concurrent checkout, GST, and khata repayment', { timeout: 15000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), 'partpulse-'))
  const database = join(directory, 'db.json')
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0', PARTPULSE_DB_PATH: database },
    stdio: ['ignore', 'pipe', 'inherit']
  })
  const exited = once(child, 'exit')
  const lines = createInterface({ input: child.stdout })
  t.after(async () => {
    lines.close()
    child.kill()
    await exited
    await rm(directory, { recursive: true, force: true })
  })
  const [ready] = await Promise.race([once(lines, 'line'), exited])
  assert.match(String(ready), /^PartPulse listening on http:\/\/127\.0\.0\.1:\d+$/)
  const base = ready.split(' ').at(-1) + '/api'

  async function call(path, method = 'GET', body) {
    const response = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    return { status: response.status, data: response.status === 204 ? null : await response.json() }
  }

  assert.equal((await call('/inventory')).data.length, 5)
  assert.equal((await call('/customers')).data.length, 2)
  const home = await fetch(base.replace(/\/api$/, '/'))
  assert.equal(home.status, 200)
  assert.match(await home.text(), /Shop dashboard/)
  const newCustomer = await call('/customers', 'POST', { name: '  Neha Rao  ', phone: '9000000000' })
  assert.equal(newCustomer.status, 201)
  assert.equal(newCustomer.data.name, 'Neha Rao')
  assert.equal((await call('/customers/' + newCustomer.data.id + '/khata')).data.balance, 0)
  assert.equal((await call('/customers', 'POST', { name: ' ' })).status, 400)
  const input = {
    sku: 'TEST-GASKET', name: 'Test gasket', hsnCode: '84841000',
    gstRate: 28, buyingPrice: 2500, sellingPrice: 10001, stockQuantity: 2, lowStockThreshold: 1
  }
  const created = await call('/inventory', 'POST', input)
  assert.equal(created.status, 201)
  const { id } = created.data
  assert.equal((await call('/inventory/' + id, 'PUT', { ...input, stockQuantity: 1 })).status, 200)

  const order = {
    items: [{ partId: id, quantity: 1 }],
    customerId: 'customer-1', discountBps: 1250, amountPaid: 1200
  }
  for (const invalidOrder of [
    { ...order, items: [{ partId: id, quantity: -1 }] },
    { ...order, discountBps: -1 },
    { ...order, discountBps: 10001 }
  ]) {
    assert.equal((await call('/invoices', 'POST', invalidOrder)).status, 400)
  }
  assert.equal((await call('/inventory/' + id)).data.stockQuantity, 1)
  assert.equal((await call('/invoices')).data.length, 0)
  assert.equal((await call('/customers/customer-1/khata')).data.balance, 0)
  const checkouts = await Promise.all([
    call('/invoices', 'POST', order),
    call('/invoices', 'POST', order)
  ])
  assert.deepEqual(checkouts.map(result => result.status).sort(), [201, 409])
  const { data: invoice } = checkouts.find(result => result.status === 201)
  assert.deepEqual(
    [invoice.discount, invoice.taxable, invoice.gst, invoice.total, invoice.creditAmount],
    [1250, 8751, 2450, 11201, 10001]
  )
  assert.deepEqual((await call('/invoices/' + invoice.id)).data, invoice)
  assert.equal((await call('/invoices')).data.length, 1)
  assert.equal((await call('/invoices', 'POST', order)).status, 409)
  assert.equal((await call('/inventory/' + id, 'PUT', {
    ...input, stockQuantity: 1, expectedStockQuantity: 1
  })).status, 409)
  const khata = '/customers/customer-1/khata'
  assert.equal((await call(khata)).data.balance, 10001)
  assert.equal((await call(khata + '/payments', 'POST', { amount: 10002 })).status, 409)
  assert.equal((await call(khata)).data.entries.length, 1)
  assert.equal((await call(khata + '/payments', 'POST', { amount: 4000 })).data.balance, 6001)
  assert.equal((await call('/inventory/' + id, 'DELETE')).status, 204)
  assert.equal((await call('/inventory/' + id)).status, 404)

  const state = JSON.parse(await readFile(database, 'utf8'))
  assert.equal(state.parts.find(part => part.id === id).stockQuantity, 0)
  assert.equal(state.stockMovements.filter(move => move.invoiceId === invoice.id).length, 1)
  assert.deepEqual(state.ledger.map(entry => entry.amount), [10001, -4000])
})
