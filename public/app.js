import { calculateLine, isLowStock, splitGst } from './shop-rules.js'

const $ = selector => document.querySelector(selector)
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const day = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' })
const dateTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short'
})
function formatMoney(paise) {
  const value = BigInt(paise)
  const magnitude = value < 0n ? -value : value
  const rupees = magnitude / 100n
  const fraction = String(magnitude % 100n).padStart(2, '0')
  const signed = value < 0n ? (rupees ? -rupees : -0) : rupees
  return money.formatToParts(signed).map(part => part.type === 'fraction' ? fraction : part.value).join('')
}
const formatDate = timestamp => dateTime.format(new Date(timestamp))
const cart = new Map()
const checkout = $('#checkout')
const editor = $('#editor')
const editorForm = $('#editor-form')
const invoiceDialog = $('#invoice')
const state = { parts: [], customers: [], invoices: [], ledgers: [], ready: false }
let selectedCustomer
let editorAction
let issuing = false

function element(tag, text, className) {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (className) node.className = className
  return node
}

function button(text, action, className = 'secondary') {
  const node = element('button', text, className)
  node.type = 'button'
  node.addEventListener('click', action)
  return node
}

function notice(message, error = false) {
  const node = $('#status')
  node.textContent = message
  node.classList.toggle('error', error)
  node.hidden = !message
}

async function api(path, method = 'GET', body) {
  const response = await fetch('/api' + path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  if (response.status === 204) return
  const data = await response.json()
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed')
    error.status = response.status
    throw error
  }
  return data
}

async function refresh() {
  try {
    const [parts, customers, invoices] = await Promise.all([
      api('/inventory'), api('/customers'), api('/invoices')
    ])
    const ledgers = await Promise.all(customers.map(customer => api(khataPath(customer.id))))
    Object.assign(state, { parts, customers, invoices, ledgers, ready: true })
    selectedCustomer ??= customers[0]?.id
    $('#retry').hidden = true
    $('#add-part').disabled = false
    $('#add-customer').disabled = false
    render()
    return true
  } catch (error) {
    $('#retry').hidden = false
    notice('Could not refresh shop data. ' + error.message, true)
    return false
  }
}

function khataPath(id) {
  return '/customers/' + encodeURIComponent(id) + '/khata'
}

function render() {
  const today = day.format(new Date())
  $('#today').textContent = today
  $('#stock-total').textContent = state.parts.reduce((sum, part) => sum + BigInt(part.stockQuantity), 0n).toLocaleString('en-IN')
  $('#low-total').textContent = state.parts.filter(isLowStock).length
  $('#sales-total').textContent = formatMoney(state.invoices
    .filter(invoice => day.format(new Date(invoice.issuedAt)) === today)
    .reduce((sum, invoice) => sum + BigInt(invoice.total), 0n))
  $('#credit-total').textContent = formatMoney(state.ledgers.reduce((sum, ledger) => sum + BigInt(ledger.balance), 0n))

  const customer = checkout.elements.customer
  const current = customer.value
  customer.replaceChildren(new Option('Select a customer', ''), ...state.customers.map(
    entry => new Option(entry.name, entry.id)
  ))
  customer.value = state.customers.some(entry => entry.id === current) ? current : ''
  renderCatalogue()
  renderCart()
  renderInventory()
  renderKhata()
}

function showSection() {
  const sections = ['billing', 'inventory', 'khata']
  const hash = location.hash.slice(1)
  const active = sections.includes(hash) ? hash : 'billing'
  for (const section of sections) {
    $('#' + section).hidden = section !== active
    const link = $('nav a[href="#' + section + '"]')
    if (section === active) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
}

function matches(part, query) {
  return [part.name, part.sku, part.hsnCode].some(value => value.toLowerCase().includes(query.toLowerCase().trim()))
}

function renderCatalogue() {
  const list = $('#catalogue')
  const visible = state.parts.filter(part => matches(part, $('#pos-search').value))
  list.replaceChildren()
  for (const part of visible) {
    const row = element('li')
    const description = element('div')
    description.append(element('strong', part.name), element('small',
      part.sku + ' · ' + formatMoney(part.sellingPrice) + ' · ' + part.stockQuantity + ' available'))
    const add = button('+ Add', () => {
      cart.set(part.id, String((Number(cart.get(part.id)) || 0) + 1))
      renderCatalogue()
      renderCart()
      list.querySelector('[data-part="' + CSS.escape(part.id) + '"]')?.focus()
    })
    add.dataset.part = part.id
    add.setAttribute('aria-label', 'Add ' + part.name)
    add.disabled = (Number(cart.get(part.id)) || 0) >= part.stockQuantity
    row.append(description, add)
    list.append(row)
  }
  if (!visible.length) list.append(element('li', state.ready ? 'No matching parts.' : 'Loading parts…', 'empty'))
}

function renderCart() {
  const container = $('#cart')
  container.replaceChildren()
  for (const [id, quantity] of cart) {
    const part = state.parts.find(entry => entry.id === id)
    const name = part?.name ?? 'Unavailable part'
    const row = element('div', undefined, 'cart-row')
    const description = element('div')
    description.append(element('strong', name), element('small',
      part ? formatMoney(part.sellingPrice) + ' each · GST ' + part.gstRate + '%' : 'Remove this item to continue'))
    const input = element('input')
    Object.assign(input, { type: 'number', min: '1', max: String(part?.stockQuantity ?? 0), value: quantity, required: true })
    input.setAttribute('aria-label', 'Quantity for ' + name)
    input.addEventListener('input', () => {
      cart.set(id, input.value)
      renderCatalogue()
      renderTotals()
    })
    const remove = button('Remove', () => {
      cart.delete(id)
      renderCatalogue()
      renderCart()
      $('#pos-search').focus()
    }, 'danger')
    remove.setAttribute('aria-label', 'Remove ' + name)
    row.append(description, input, remove)
    container.append(row)
  }
  if (!cart.size) container.append(element('p', 'Add a part to start a bill.', 'empty'))
  renderTotals()
}

function minorUnits(value) {
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(value)) return NaN
  const [whole, fraction = ''] = value.split('.')
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
  return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : NaN
}

function decimal(paise) {
  return (BigInt(paise) / 100n) + '.' + String(BigInt(paise) % 100n).padStart(2, '0')
}

function estimate() {
  const discountBps = minorUnits(checkout.elements.discount.value || '0')
  const sums = { subtotal: 0n, discount: 0n, taxable: 0n, gst: 0n, total: 0n }
  if (!Number.isInteger(discountBps) || discountBps > 10000) return null
  for (const [id, value] of cart) {
    const part = state.parts.find(entry => entry.id === id)
    const quantity = Number(value)
    if (!part || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > part.stockQuantity) return null
    const line = calculateLine(part.sellingPrice, quantity, discountBps, part.gstRate)
    for (const key of Object.keys(sums)) sums[key] += line[key]
  }
  return sums
}

function fillTotals(list, sums, extras = []) {
  const { cgst, sgst } = splitGst(sums.gst)
  const entries = [
    ['Subtotal', sums.subtotal], ['Discount', -sums.discount], ['Taxable value', sums.taxable],
    ['CGST', cgst], ['SGST', sgst], ['Total', sums.total, 'grand'], ...extras
  ]
  list.replaceChildren()
  for (const [label, amount, className] of entries) {
    const row = element('div', undefined, className)
    row.append(element('dt', label), element('dd', formatMoney(amount)))
    list.append(row)
  }
}

function renderTotals() {
  const credit = checkout.elements.payment.value === 'credit'
  $('#bill-customer').hidden = !credit
  checkout.elements.customer.required = credit
  const sums = estimate()
  if (sums) fillTotals($('#totals'), sums)
  else $('#totals').replaceChildren(element('div', 'Check quantities, available stock and discount.', 'error'))
  const allowed = sums && sums.total <= BigInt(Number.MAX_SAFE_INTEGER)
    && sums.subtotal <= BigInt(Number.MAX_SAFE_INTEGER)
  checkout.querySelector('button[type="submit"]').disabled =
    !allowed || !cart.size || issuing || (credit && !checkout.elements.customer.value)
}

function cells(row, values) {
  for (const value of values) {
    const cell = element('td')
    cell.append(value)
    row.append(cell)
  }
}

function emptyRow(table, columns, message) {
  const row = element('tr')
  const cell = element('td', message, 'empty')
  cell.colSpan = columns
  row.append(cell)
  table.append(row)
}

function renderInventory() {
  const rows = $('#inventory-rows')
  const filter = $('#stock-filter').value
  const parts = state.parts.filter(part => matches(part, $('#inventory-search').value)
    && (filter === 'all' || (filter === 'low' ? isLowStock(part) : part.stockQuantity === 0)))
  rows.replaceChildren()
  for (const part of parts) {
    const row = element('tr')
    const name = element('div')
    name.append(element('strong', part.name), element('small', part.sku))
    const stock = element('div')
    stock.append(element('span', part.stockQuantity + ' units',
      'badge' + (part.stockQuantity === 0 ? ' out' : isLowStock(part) ? ' low' : '')))
    if (isLowStock(part)) stock.append(element('small', part.stockQuantity ? 'Low stock' : 'Out of stock'))
    const actions = element('div', undefined, 'actions')
    actions.append(button('Edit', () => partEditor(part)), button('Delete', () => deletePart(part), 'danger'))
    cells(row, [name, part.hsnCode + ' / ' + part.gstRate + '%', formatMoney(part.buyingPrice),
      formatMoney(part.sellingPrice), stock, actions])
    rows.append(row)
  }
  if (!parts.length) emptyRow(rows, 6, state.ready ? 'No matching inventory.' : 'Loading inventory…')
}

function renderKhata() {
  const list = $('#customers')
  list.replaceChildren()
  for (const ledger of state.ledgers) {
    const { customer, balance } = ledger
    const row = element('li')
    const description = element('div')
    description.append(element('strong', customer.name), element('small', formatMoney(balance) + ' outstanding'))
    const view = button('View ledger', () => {
      selectedCustomer = customer.id
      renderKhata()
      $('#ledger h3').focus()
    })
    view.setAttribute('aria-label', 'View ledger for ' + customer.name)
    view.setAttribute('aria-pressed', String(customer.id === selectedCustomer))
    row.append(description, view)
    list.append(row)
  }
  if (!state.ledgers.length) list.append(element('li', state.ready ? 'Add a customer to start tracking credit.' : 'Loading customers…', 'empty'))
  const container = $('#ledger')
  const ledger = state.ledgers.find(entry => entry.customer.id === selectedCustomer)
  const title = element('h3', ledger?.customer.name ?? 'Customer ledger')
  title.tabIndex = -1
  container.replaceChildren(title)
  if (!ledger) {
    container.append(element('p', 'Select a customer to view their ledger.', 'empty'))
    return
  }
  const amount = element('p', formatMoney(ledger.balance) + ' outstanding')
  const pay = button('Record repayment', () => paymentEditor(ledger), 'primary')
  pay.disabled = ledger.balance <= 0
  container.append(amount, pay)
  const entries = element('ul', undefined, 'catalogue')
  const numbers = new Map(state.invoices.map(invoice => [invoice.id, invoice.invoiceNumber]))
  for (const entry of [...ledger.entries].reverse()) {
    const item = element('li')
    const description = element('div')
    const invoice = numbers.get(entry.invoiceId)
    description.append(element('strong', entry.type === 'payment' ? 'Repayment' : 'Credit sale' + (invoice ? ' · ' + invoice : '')),
      element('small', formatDate(entry.createdAt) + (entry.note ? ' · ' + entry.note : '')))
    item.append(description, element('span', (entry.amount < 0 ? '−' : '+') + formatMoney(Math.abs(entry.amount))))
    entries.append(item)
  }
  if (!ledger.entries.length) entries.append(element('li', 'No ledger entries yet.', 'empty'))
  container.append(entries)
}

function field(label, name, attributes = {}) {
  const wrapper = element('label', label)
  const input = element('input')
  Object.assign(input, { name, required: true, ...attributes })
  wrapper.append(input)
  return wrapper
}

function openEditor(title, fields, action, submit = 'Save') {
  $('#editor-title').textContent = title
  $('#editor-fields').replaceChildren(...fields)
  $('#editor-error').hidden = true
  $('#editor-submit').textContent = submit
  editorAction = action
  editor.showModal()
}

function partEditor(part) {
  const fields = [
    field('Part name', 'name', { value: part?.name ?? '', maxLength: 120 }),
    field('SKU', 'sku', { value: part?.sku ?? '', maxLength: 40 }),
    field('HSN code', 'hsnCode', { value: part?.hsnCode ?? '', pattern: '[0-9]{4}|[0-9]{6}|[0-9]{8}', inputMode: 'numeric' })
  ]
  const gst = element('label', 'GST slab')
  const select = element('select')
  select.name = 'gstRate'
  select.append(new Option('18%', '18'), new Option('28%', '28'))
  select.value = String(part?.gstRate ?? 18)
  gst.append(select)
  fields.push(gst)
  for (const [label, name, price] of [
    ['Buying price (₹)', 'buyingPrice', true], ['Selling price (₹)', 'sellingPrice', true],
    ['Stock quantity', 'stockQuantity', false], ['Low-stock threshold', 'lowStockThreshold', false]
  ]) {
    fields.push(field(label, name, {
      type: 'number', min: '0', step: price ? '0.01' : '1',
      value: part ? price ? decimal(part[name]) : String(part[name]) : ''
    }))
  }
  openEditor(part ? 'Edit part' : 'Add part', fields, async () => {
    const body = Object.fromEntries(new FormData(editorForm))
    for (const key of ['buyingPrice', 'sellingPrice']) {
      body[key] = minorUnits(body[key])
      if (!Number.isSafeInteger(body[key])) throw new Error('Enter prices in rupees with up to two decimal places.')
    }
    for (const key of ['gstRate', 'stockQuantity', 'lowStockThreshold']) body[key] = Number(body[key])
    if (part) body.expectedStockQuantity = part.stockQuantity
    await api(part ? '/inventory/' + encodeURIComponent(part.id) : '/inventory', part ? 'PUT' : 'POST', body)
    return part ? 'Part updated.' : 'Part added.'
  })
}

function deletePart(part) {
  openEditor('Delete part', [element('p', 'Remove ' + part.name + ' from active inventory?')], async () => {
    await api('/inventory/' + encodeURIComponent(part.id), 'DELETE')
    cart.delete(part.id)
    return 'Part removed from inventory.'
  }, 'Delete part')
}

function customerEditor() {
  openEditor('Add customer', [
    field('Customer name', 'name', { maxLength: 120 }),
    field('Phone (optional)', 'phone', { type: 'tel', required: false, maxLength: 30 })
  ], async () => {
    const { name, phone } = Object.fromEntries(new FormData(editorForm))
    const customer = await api('/customers', 'POST', { name, phone: phone.trim() || null })
    selectedCustomer = customer.id
    return 'Customer added.'
  })
}

function paymentEditor(ledger) {
  openEditor('Record repayment', [
    field('Amount (₹)', 'amount', { type: 'number', min: '0.01', max: decimal(ledger.balance), step: '0.01', value: decimal(ledger.balance) }),
    field('Note (optional)', 'note', { required: false, maxLength: 500 })
  ], async () => {
    const { amount, note } = Object.fromEntries(new FormData(editorForm))
    const paise = minorUnits(amount)
    if (!paise) throw new Error('Enter a positive amount in rupees.')
    await api(khataPath(ledger.customer.id) + '/payments', 'POST', { amount: paise, note: note.trim() || undefined })
    return 'Repayment recorded.'
  })
}

function showInvoice(invoice) {
  const receipt = $('#receipt')
  const heading = element('h2', 'GST invoice')
  heading.id = 'invoice-title'
  const meta = element('div', undefined, 'receipt-meta')
  const customer = state.customers.find(entry => entry.id === invoice.customerId)
  meta.append(element('p', invoice.invoiceNumber + ' · ' + formatDate(invoice.issuedAt)),
    element('p', customer ? 'Customer: ' + customer.name : 'Walk-in customer'))
  const table = element('table')
  const head = table.createTHead().insertRow()
  for (const label of ['Item', 'HSN', 'Qty', 'Unit price', 'GST', 'Amount']) {
    const th = element('th', label)
    th.scope = 'col'
    head.append(th)
  }
  const rows = table.createTBody()
  for (const line of invoice.items) cells(rows.insertRow(), [
    line.name, line.hsnCode, String(line.quantity), formatMoney(line.unitPrice),
    line.gstRate + '%', formatMoney(line.total)
  ])
  const wrapper = element('div', undefined, 'table-wrap')
  wrapper.append(table)
  const totals = element('dl', undefined, 'totals')
  fillTotals(totals, invoice, [['Paid', invoice.amountPaid], ['Khata due', invoice.creditAmount]])
  receipt.replaceChildren(element('strong', 'PartPulse'), heading, meta, wrapper, totals,
    element('p', 'CGST and SGST shown for an intra-state sale.', 'hint'))
  invoiceDialog.showModal()
}

checkout.addEventListener('submit', async event => {
  event.preventDefault()
  if (issuing || !cart.size || !estimate()) return
  const credit = checkout.elements.payment.value === 'credit'
  issuing = true
  $('#billing').inert = true
  renderTotals()
  try {
    const invoice = await api('/invoices', 'POST', {
      items: [...cart].map(([partId, quantity]) => ({ partId, quantity: Number(quantity) })),
      discountBps: minorUnits(checkout.elements.discount.value || '0'),
      customerId: credit ? checkout.elements.customer.value : null,
      amountPaid: credit ? 0 : undefined
    })
    cart.clear()
    checkout.reset()
    renderCart()
    showInvoice(invoice)
    notice('Invoice ' + invoice.invoiceNumber + ' issued.')
    await refresh()
  } catch (error) {
    notice('Could not generate invoice. ' + error.message, true)
    await refresh()
  } finally {
    issuing = false
    $('#billing').inert = false
    renderTotals()
  }
})

editorForm.addEventListener('submit', async event => {
  event.preventDefault()
  const submit = $('#editor-submit')
  if (submit.disabled) return
  const errorBox = $('#editor-error')
  submit.disabled = true
  editor.querySelector('.dismiss').disabled = true
  errorBox.hidden = true
  try {
    const message = await editorAction()
    editor.close()
    notice(message)
    await refresh()
  } catch (error) {
    errorBox.textContent = error.message
    errorBox.hidden = false
    if (error.status === 409) await refresh()
  } finally {
    submit.disabled = false
    editor.querySelector('.dismiss').disabled = false
  }
})

editor.addEventListener('cancel', event => {
  if ($('#editor-submit').disabled) event.preventDefault()
})
for (const dialog of [editor, invoiceDialog]) {
  dialog.querySelector('.dismiss').addEventListener('click', () => dialog.close())
}
$('#print').addEventListener('click', () => window.print())
$('#add-part').addEventListener('click', () => partEditor())
$('#add-customer').addEventListener('click', customerEditor)
$('#retry').addEventListener('click', async () => {
  if (await refresh()) notice('')
})
$('#pos-search').addEventListener('input', renderCatalogue)
$('#inventory-search').addEventListener('input', renderInventory)
$('#stock-filter').addEventListener('change', renderInventory)
checkout.addEventListener('input', renderTotals)
checkout.addEventListener('change', renderTotals)
window.addEventListener('hashchange', showSection)
showSection()
notice('Loading shop data…')
if (await refresh()) notice('')
else render()
