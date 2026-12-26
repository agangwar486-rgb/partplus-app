import { randomUUID } from 'node:crypto'
import { ApiError, integer, record, safeNumber, string } from './validation.js'

export function createCustomer(state, body) {
  record(body)
  const name = string(body.name, 'name')
  const phone = body.phone == null ? null : string(body.phone, 'phone', 30)
  const createdAt = new Date().toISOString()
  const customer = { id: randomUUID(), name, phone, createdAt, updatedAt: createdAt }
  state.customers.push(customer)
  return customer
}

export function getCustomer(state, id) {
  const customer = state.customers.find(entry => entry.id === id)
  if (!customer) throw new ApiError(404, 'Customer not found')
  return customer
}

export function getKhata(state, id) {
  const customer = getCustomer(state, id)
  const entries = state.ledger.filter(entry => entry.customerId === id)
  const balance = safeNumber(entries.reduce((sum, entry) => sum + BigInt(entry.amount), 0n))
  return { customer, balance, entries }
}

export function addCharge(state, invoice) {
  if (!invoice.creditAmount) return
  const { balance } = getKhata(state, invoice.customerId)
  safeNumber(BigInt(balance) + BigInt(invoice.creditAmount))
  state.ledger.push({
    id: randomUUID(), customerId: invoice.customerId, type: 'charge',
    amount: invoice.creditAmount, invoiceId: invoice.id, createdAt: invoice.issuedAt
  })
}

export function recordPayment(state, id, body) {
  record(body)
  const { balance } = getKhata(state, id)
  const amount = integer(body.amount, 'amount', 1)
  if (amount > balance) throw new ApiError(409, 'Payment exceeds outstanding balance')
  const entry = {
    id: randomUUID(), customerId: id, type: 'payment', amount: -amount,
    note: body.note === undefined ? null : string(body.note, 'note', 500),
    createdAt: new Date().toISOString()
  }
  state.ledger.push(entry)
  return { entry, balance: balance - amount }
}
