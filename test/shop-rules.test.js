import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateLine, isLowStock, splitGst } from '../public/shop-rules.js'

test('discount and GST round half a paise up per line', () => {
  assert.deepEqual(calculateLine(101, 1, 5000, 18), {
    subtotal: 101n, discount: 51n, taxable: 50n, gst: 9n, total: 59n
  })
  assert.equal(calculateLine(25, 1, 0, 18).gst, 5n)
  assert.equal(calculateLine(39000, 2, 10000, 28).total, 0n)
})

test('intra-state display preserves GST totals with odd and even paise', () => {
  assert.deepEqual(splitGst(0), { cgst: 0n, sgst: 0n })
  assert.deepEqual(splitGst(9n), { cgst: 4n, sgst: 5n })
  assert.deepEqual(splitGst(2450), { cgst: 1225n, sgst: 1225n })
  const gst = calculateLine(101, 1, 5000, 18).gst + calculateLine(25, 1, 0, 28).gst
  const { cgst, sgst } = splitGst(gst)
  assert.equal(cgst + sgst, gst)
})

test('low-stock alerts include the threshold boundary and zero stock', () => {
  const alerts = [0, 3, 4, 5].filter(stockQuantity => isLowStock({
    stockQuantity, lowStockThreshold: 4
  }))
  assert.deepEqual(alerts, [0, 3, 4])
  assert.equal(isLowStock({ stockQuantity: 0, lowStockThreshold: 0 }), true)
  assert.equal(isLowStock({ stockQuantity: 1, lowStockThreshold: 0 }), false)
})
