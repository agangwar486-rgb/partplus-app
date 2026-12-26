import { randomUUID } from 'node:crypto'
import { ApiError, integer, invalid, record, string } from './validation.js'

export function getPart(state, id) {
  const part = state.parts.find(entry => entry.id === id && entry.active)
  if (!part) throw new ApiError(404, 'Part not found')
  return part
}

export function savePart(state, body, id) {
  record(body)
  const current = id ? getPart(state, id) : null
  if (current && body.expectedStockQuantity !== undefined &&
      integer(body.expectedStockQuantity, 'expectedStockQuantity') !== current.stockQuantity) {
    throw new ApiError(409, 'Stock changed while editing. Reopen the part and try again.')
  }
  const sku = string(body.sku, 'sku', 40).toUpperCase()
  if (state.parts.some(entry => entry.id !== id && entry.sku === sku)) {
    throw new ApiError(409, 'SKU already exists')
  }
  const hsnCode = string(body.hsnCode, 'hsnCode', 8)
  if (!/^(?:\d{4}|\d{6}|\d{8})$/.test(hsnCode)) invalid('HSN must contain 4, 6, or 8 digits')
  if (![18, 28].includes(body.gstRate)) invalid('gstRate must be 18 or 28')
  const timestamp = new Date().toISOString()
  const part = {
    id: current?.id ?? randomUUID(), sku, name: string(body.name, 'name'), hsnCode,
    gstRate: body.gstRate, buyingPrice: integer(body.buyingPrice, 'buyingPrice'),
    sellingPrice: integer(body.sellingPrice, 'sellingPrice'),
    stockQuantity: integer(body.stockQuantity, 'stockQuantity'),
    lowStockThreshold: integer(body.lowStockThreshold, 'lowStockThreshold'),
    active: true, createdAt: current?.createdAt ?? timestamp, updatedAt: timestamp
  }
  const quantity = part.stockQuantity - (current?.stockQuantity ?? 0)
  if (quantity) {
    state.stockMovements.push({
      id: randomUUID(), partId: part.id, quantity,
      reason: current ? 'adjustment' : 'opening stock', createdAt: timestamp
    })
  }
  if (current) Object.assign(current, part)
  else state.parts.push(part)
  return part
}

export function archivePart(state, id) {
  const part = getPart(state, id)
  part.active = false
  part.updatedAt = new Date().toISOString()
}
