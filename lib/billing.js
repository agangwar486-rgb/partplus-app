import { randomUUID } from 'node:crypto'
import { addCharge, getCustomer } from './khata.js'
import { ApiError, integer, invalid, record, safeNumber, string } from './validation.js'

function roundedRate(amount, rate, denominator) {
  return (amount * BigInt(rate) + denominator / 2n) / denominator
}

export function issueInvoice(state, body) {
  record(body)
  if (!Array.isArray(body.items) || !body.items.length) invalid('At least one item is required')
  const customerId = body.customerId == null ? null : string(body.customerId, 'customerId')
  if (customerId) getCustomer(state, customerId)
  const discountBps = integer(body.discountBps ?? 0, 'discountBps', 0, 10000)
  const seen = new Set()
  const lines = body.items.map(item => {
    record(item)
    const partId = string(item.partId, 'partId')
    if (seen.has(partId)) invalid('Each part must appear in only one line')
    seen.add(partId)
    const quantity = integer(item.quantity, 'quantity', 1)
    const part = state.parts.find(entry => entry.id === partId && entry.active)
    if (!part) throw new ApiError(404, 'Part not found')
    if (quantity > part.stockQuantity) throw new ApiError(409, 'Insufficient stock for ' + part.sku)

    const subtotal = BigInt(part.sellingPrice) * BigInt(quantity)
    const discount = roundedRate(subtotal, discountBps, 10000n)
    const taxable = subtotal - discount
    const gst = roundedRate(taxable, part.gstRate, 100n)
    return {
      part, quantity, subtotal, discount, taxable, gst,
      snapshot: {
        partId, sku: part.sku, name: part.name, hsnCode: part.hsnCode,
        gstRate: part.gstRate, unitPrice: part.sellingPrice, quantity,
        subtotal: safeNumber(subtotal), discount: safeNumber(discount),
        taxable: safeNumber(taxable), gst: safeNumber(gst), total: safeNumber(taxable + gst)
      }
    }
  })

  const totals = Object.fromEntries(['subtotal', 'discount', 'taxable', 'gst'].map(
    key => [key, safeNumber(lines.reduce((sum, line) => sum + line[key], 0n))]
  ))
  const total = safeNumber(BigInt(totals.taxable) + BigInt(totals.gst))
  const amountPaid = integer(body.amountPaid ?? total, 'amountPaid', 0, total)
  const creditAmount = total - amountPaid
  if (creditAmount && !customerId) invalid('A customer is required for a credit sale')

  const id = randomUUID()
  const issuedAt = new Date().toISOString()
  const invoice = {
    id, invoiceNumber: 'PP-' + String(state.invoices.length + 1).padStart(6, '0'),
    issuedAt, customerId, currency: 'INR', discountBps, items: lines.map(line => line.snapshot),
    ...totals, total, amountPaid, creditAmount
  }
  addCharge(state, invoice)
  for (const { part, quantity } of lines) {
    part.stockQuantity -= quantity
    part.updatedAt = issuedAt
    state.stockMovements.push({
      id: randomUUID(), partId: part.id, quantity: -quantity,
      reason: 'sale', invoiceId: id, createdAt: issuedAt
    })
  }
  state.invoices.push(invoice)
  return invoice
}
