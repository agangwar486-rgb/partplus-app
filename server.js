import express from 'express'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createStore } from './lib/store.js'
import { archivePart, getPart, savePart } from './lib/inventory.js'
import { issueInvoice } from './lib/billing.js'
import { createCustomer, getKhata, recordPayment } from './lib/khata.js'
import { ApiError } from './lib/validation.js'

const localPath = relative => fileURLToPath(new URL(relative, import.meta.url))
const database = process.env.PARTPULSE_DB_PATH
  ? resolve(process.env.PARTPULSE_DB_PATH)
  : localPath('./data/db.json')
const store = createStore(database, localPath('./data/seed.json'))
const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '64kb' }))

app.get('/api/inventory', async (req, res) => {
  const { parts } = await store.read()
  res.json(parts.filter(part => part.active))
})
app.get('/api/inventory/:id', async (req, res) => {
  res.json(getPart(await store.read(), req.params.id))
})
app.post('/api/inventory', async (req, res) => {
  res.status(201).json(await store.update(state => savePart(state, req.body)))
})
app.put('/api/inventory/:id', async (req, res) => {
  res.json(await store.update(state => savePart(state, req.body, req.params.id)))
})
app.delete('/api/inventory/:id', async (req, res) => {
  await store.update(state => archivePart(state, req.params.id))
  res.sendStatus(204)
})

app.get('/api/invoices', async (req, res) => {
  res.json((await store.read()).invoices)
})
app.get('/api/invoices/:id', async (req, res) => {
  const { invoices } = await store.read()
  const invoice = invoices.find(entry => entry.id === req.params.id)
  if (!invoice) throw new ApiError(404, 'Invoice not found')
  res.json(invoice)
})
app.post('/api/invoices', async (req, res) => {
  res.status(201).json(await store.update(state => issueInvoice(state, req.body)))
})

app.get('/api/customers', async (req, res) => {
  res.json((await store.read()).customers)
})
app.post('/api/customers', async (req, res) => {
  res.status(201).json(await store.update(state => createCustomer(state, req.body)))
})
app.get('/api/customers/:id/khata', async (req, res) => {
  res.json(getKhata(await store.read(), req.params.id))
})
app.post('/api/customers/:id/khata/payments', async (req, res) => {
  res.status(201).json(await store.update(state => recordPayment(state, req.params.id, req.body)))
})

app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found' }))
app.use(express.static(localPath('./public')))
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message })
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' })
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large' })
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'Invalid request' })
  }
  console.error(error)
  res.status(500).json({ error: 'Internal server error' })
})

await store.initialize()
const host = process.env.HOST ?? '127.0.0.1'
const port = Number(process.env.PORT ?? 3000)
const server = app.listen(port, host)
server.on('listening', () => console.log('PartPulse listening on http://' + host + ':' + server.address().port))
server.on('error', error => {
  console.error(error.message)
  process.exitCode = 1
})
