export function isLowStock(part) {
  return part.stockQuantity <= part.lowStockThreshold
}

function roundedRate(amount, rate, denominator) {
  return (amount * BigInt(rate) + denominator / 2n) / denominator
}

export function calculateLine(unitPrice, quantity, discountBps, gstRate) {
  const subtotal = BigInt(unitPrice) * BigInt(quantity)
  const discount = roundedRate(subtotal, discountBps, 10000n)
  const taxable = subtotal - discount
  const gst = roundedRate(taxable, gstRate, 100n)
  return { subtotal, discount, taxable, gst, total: taxable + gst }
}

export function splitGst(gst) {
  const total = BigInt(gst)
  const cgst = total / 2n
  return { cgst, sgst: total - cgst }
}
