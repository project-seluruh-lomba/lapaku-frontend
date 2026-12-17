/**
 * Struk belanja / tiket dapur untuk Portal Staf: teks 40 kolom yang siap
 * dicetak ke printer thermal, diunduh otomatis sebagai file .txt.
 */

export type ReceiptOrder = {
  code: string
  createdAt: string
  fulfillment: string
  customerName: string
  customerPhone: string
  address: string | null
  note: string | null
  items: {
    name: string
    qty: number
    unitPrice: number
    subtotal: number
    note: string | null
  }[]
  total: number
  paymentMethod: string
  paymentStatus: string
}

const RECEIPT_WIDTH = 40

function formatRupiah(value: number) {
  return `Rp${value.toLocaleString('id-ID')}`
}

function formatDateWib(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

function formatTimeWib(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Jakarta',
  }).format(new Date(value))
}

/** Samarkan No HP pelanggan: sisakan 4 digit terakhir. */
export function maskPhone(phone: string) {
  if (!phone || phone === '-') return '-'
  const digits = [...phone.matchAll(/\d/g)]
  if (digits.length <= 4) return phone
  const cutIndex = digits[digits.length - 4].index ?? phone.length
  return `${phone.slice(0, cutIndex)}xxxx`
}

function wrapReceiptText(text: string, width: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  if (!words.length) return ['']
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (next.length > width && current) {
      lines.push(current)
      current = word
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  return lines
}

function receiptPair(left: string, right: string, width = RECEIPT_WIDTH) {
  const space = Math.max(1, width - left.length - right.length)
  return `${left}${' '.repeat(space)}${right}`
}

function receiptCenter(text: string, width = RECEIPT_WIDTH) {
  return `${' '.repeat(Math.max(0, Math.floor((width - text.length) / 2)))}${text}`
}

function receiptLabeled(label: string, value: string, width = RECEIPT_WIDTH) {
  const prefix = `${label.padEnd(12)}: `
  return wrapReceiptText(value, width - prefix.length).map((line, index) =>
    index === 0 ? `${prefix}${line}` : `${' '.repeat(prefix.length)}${line}`,
  )
}

/** Struk belanja + tiket dapur (teks 40 kolom, siap cetak thermal). */
export function buildOrderReceipt(order: ReceiptOrder, storeName: string, staffName: string) {
  const divider = '-'.repeat(RECEIPT_WIDTH)
  const strong = '='.repeat(RECEIPT_WIDTH)
  const lines: string[] = [strong]

  for (const line of wrapReceiptText(storeName.toUpperCase(), RECEIPT_WIDTH)) {
    lines.push(receiptCenter(line))
  }
  lines.push(receiptCenter('STRUK PESANAN / TIKET DAPUR'))
  lines.push(strong)
  lines.push(...receiptLabeled('No. Pesanan', order.code))
  lines.push(
    ...receiptLabeled(
      'Tanggal',
      `${formatDateWib(order.createdAt)} ${formatTimeWib(order.createdAt)} WIB`,
    ),
  )
  lines.push(...receiptLabeled('Kasir', staffName))
  lines.push(...receiptLabeled('Layanan', order.fulfillment === 'antar' ? 'Antar ke alamat' : 'Ambil di toko'))
  lines.push(...receiptLabeled('Pelanggan', order.customerName))
  lines.push(...receiptLabeled('No. HP', maskPhone(order.customerPhone)))
  if (order.address) lines.push(...receiptLabeled('Alamat', order.address))

  lines.push(divider)
  lines.push('ITEM PESANAN')
  lines.push(divider)
  for (const item of order.items) {
    lines.push(...wrapReceiptText(item.name, RECEIPT_WIDTH))
    lines.push(receiptPair(`  ${item.qty} x ${formatRupiah(item.unitPrice)}`, formatRupiah(item.subtotal)))
    if (item.note) lines.push(...wrapReceiptText(`  Catatan: ${item.note}`, RECEIPT_WIDTH))
  }

  lines.push(divider)
  lines.push(receiptPair('TOTAL', formatRupiah(order.total)))
  lines.push(receiptPair('Pembayaran', order.paymentMethod))
  lines.push(receiptPair('Status Bayar', order.paymentStatus))

  if (order.note) {
    lines.push(divider)
    lines.push('CATATAN PESANAN')
    lines.push(...wrapReceiptText(order.note, RECEIPT_WIDTH))
  }

  lines.push(strong)
  lines.push(receiptCenter('Terima kasih telah berbelanja!'))
  lines.push(receiptCenter(storeName))
  lines.push(strong)
  return lines.join('\r\n')
}

/** Unduh struk pesanan otomatis sebagai gambar PNG. */
export async function downloadOrderReceipt(
  order: ReceiptOrder,
  storeName: string,
  staffName: string,
) {
  const lines = buildOrderReceipt(order, storeName, staffName).split(/\r?\n/)
  const fontSize = 14
  const lineHeight = Math.round(fontSize * 1.5)
  const padding = 24
  const scale = 2
  const font = `${fontSize}px "Courier New", Consolas, monospace`

  const measure = document.createElement('canvas').getContext('2d')
  if (!measure) return
  measure.font = font
  const maxWidth = Math.max(...lines.map((line) => measure.measureText(line).width))
  const width = Math.ceil(maxWidth) + padding * 2
  const height = lines.length * lineHeight + padding * 2

  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(scale, scale)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#111111'
  ctx.font = font
  ctx.textBaseline = 'top'
  lines.forEach((line, index) => {
    ctx.fillText(line, padding, padding + index * lineHeight)
  })

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png'),
  )
  if (!blob) return
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `struk-${order.code.replace(/[^A-Za-z0-9-]+/g, '')}.png`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
