/**
 * Pure TypeScript PDF 1.4 & ZIP (Store + CRC-32) generator for Wave 2
 * Locked Signed Offer PDFs, Verification Confirmation PDFs, and Ready-for-Payroll ZIP/CSV packets.
 * Zero external binary or npm dependencies.
 */

function sanitizePdfAscii(input: string): string {
  return String(input || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2122/g, 'TM')
    .replace(/\u2022/g, '*')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\n]/g, '')
}

function escapePdfText(text: string): string {
  return sanitizePdfAscii(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
}

function wrapLine(text: string, maxChars: number): string[] {
  const clean = sanitizePdfAscii(text).trim()
  if (!clean) return ['']
  const words = clean.split(/\s+/)
  const lines: string[] = []
  let current = ''
  for (const w of words) {
    if (!current) {
      current = w
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w
    } else {
      lines.push(current)
      current = w
    }
  }
  if (current) lines.push(current)
  return lines
}

export interface PdfDocumentSpec {
  eyebrow: string
  title: string
  subtitle?: string
  metadataRows: Array<{ label: string; value: string }>
  bodyParagraphs: string[]
  certificateTitle?: string
  certificateLines?: string[]
  footerNote?: string
}

export function generateSimpleDocumentPdf(spec: PdfDocumentSpec): Buffer {
  type DrawLine = { text: string; font: 'F1' | 'F2'; size: number; leading: number; gapAfter?: number }
  const allLines: DrawLine[] = []

  allLines.push({ text: spec.eyebrow.toUpperCase(), font: 'F2', size: 9, leading: 13, gapAfter: 2 })
  for (const tl of wrapLine(spec.title, 62)) {
    allLines.push({ text: tl, font: 'F2', size: 16, leading: 21 })
  }
  if (spec.subtitle) {
    for (const sl of wrapLine(spec.subtitle, 82)) {
      allLines.push({ text: sl, font: 'F1', size: 10, leading: 14 })
    }
  }
  allLines.push({ text: '--------------------------------------------------------------------------------', font: 'F1', size: 9, leading: 14, gapAfter: 4 })

  for (const row of spec.metadataRows) {
    const wrapped = wrapLine(`${row.label}: ${row.value}`, 86)
    for (let i = 0; i < wrapped.length; i++) {
      allLines.push({ text: wrapped[i], font: i === 0 ? 'F2' : 'F1', size: 10, leading: 14 })
    }
  }
  allLines.push({ text: '--------------------------------------------------------------------------------', font: 'F1', size: 9, leading: 14, gapAfter: 6 })

  for (const para of spec.bodyParagraphs) {
    const rawLines = String(para || '').split(/\r?\n/)
    for (const rl of rawLines) {
      if (!rl.trim()) {
        allLines.push({ text: '', font: 'F1', size: 10, leading: 10 })
        continue
      }
      for (const wl of wrapLine(rl, 88)) {
        allLines.push({ text: wl, font: 'F1', size: 10, leading: 14 })
      }
    }
    allLines.push({ text: '', font: 'F1', size: 10, leading: 8 })
  }

  if (spec.certificateTitle && spec.certificateLines && spec.certificateLines.length > 0) {
    allLines.push({ text: '================================================================================', font: 'F2', size: 9, leading: 14, gapAfter: 2 })
    allLines.push({ text: spec.certificateTitle.toUpperCase(), font: 'F2', size: 11, leading: 16, gapAfter: 3 })
    for (const cl of spec.certificateLines) {
      for (const wl of wrapLine(cl, 88)) {
        allLines.push({ text: wl, font: 'F1', size: 9, leading: 13 })
      }
    }
    allLines.push({ text: '================================================================================', font: 'F2', size: 9, leading: 14 })
  }

  if (spec.footerNote) {
    allLines.push({ text: '', font: 'F1', size: 8, leading: 8 })
    for (const fl of wrapLine(spec.footerNote, 96)) {
      allLines.push({ text: fl, font: 'F1', size: 8, leading: 11 })
    }
  }

  // Paginate lines across US Letter pages (612 x 792 pt, margins 50pt)
  const pages: DrawLine[][] = []
  let currentPage: DrawLine[] = []
  let y = 742
  for (const ln of allLines) {
    const needed = ln.leading + (ln.gapAfter || 0)
    if (y - needed < 54 && currentPage.length > 0) {
      pages.push(currentPage)
      currentPage = []
      y = 742
    }
    currentPage.push(ln)
    y -= needed
  }
  if (currentPage.length > 0 || pages.length === 0) {
    pages.push(currentPage)
  }

  // Build PDF objects:
  // 1: Catalog, 2: Pages, 3: Font F1 (Helvetica), 4: Font F2 (Helvetica-Bold)
  // For each page i: content stream obj = 5 + i*2, page obj = 6 + i*2
  const objects: string[] = []
  const pageObjNums: number[] = []

  const pageStreams: string[] = pages.map((pageLines, pageIdx) => {
    const cmds: string[] = []
    let cursorY = 742
    for (const ln of pageLines) {
      if (ln.text) {
        cmds.push(`BT /${ln.font} ${ln.size} Tf 50 ${cursorY} Td (${escapePdfText(ln.text)}) Tj ET`)
      }
      cursorY -= ln.leading + (ln.gapAfter || 0)
    }
    cmds.push(
      `BT /F1 8 Tf 50 32 Td (SpecialSauce.io Secured Workforce Ecosystem - Page ${pageIdx + 1} of ${pages.length}) Tj ET`
    )
    return cmds.join('\n')
  })

  for (let i = 0; i < pageStreams.length; i++) {
    pageObjNums.push(6 + i * 2)
  }

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`
  )
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n')
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n')

  for (let i = 0; i < pageStreams.length; i++) {
    const contentNum = 5 + i * 2
    const pageNum = 6 + i * 2
    const stream = pageStreams[i]
    const byteLen = Buffer.byteLength(stream, 'utf8')
    objects.push(
      `${contentNum} 0 obj\n<< /Length ${byteLen} >>\nstream\n${stream}\nendstream\nendobj\n`
    )
    objects.push(
      `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentNum} 0 R >>\nendobj\n`
    )
  }

  const header = '%PDF-1.4\n'
  const offsets: number[] = [0]
  let runningOffset = Buffer.byteLength(header, 'utf8')
  for (const obj of objects) {
    offsets.push(runningOffset)
    runningOffset += Buffer.byteLength(obj, 'utf8')
  }

  const xrefStart = runningOffset
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`]
  for (let i = 1; i <= objects.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`)
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`

  return Buffer.from(header + objects.join('') + xrefLines.join('') + trailer, 'utf8')
}

// Standard IEEE 802.3 CRC-32 table for ZIP archive entries
const CRC32_TABLE = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  CRC32_TABLE[i] = c >>> 0
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

export function buildZipArchive(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0

  const now = new Date()
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f)
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f)

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/^\/+/, ''), 'utf8')
    const dataBuf = entry.data
    const crc = crc32(dataBuf)

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0) // Local file header signature
    localHeader.writeUInt16LE(20, 4) // Version needed
    localHeader.writeUInt16LE(0, 6) // Flags
    localHeader.writeUInt16LE(0, 8) // Method: store
    localHeader.writeUInt16LE(dosTime, 10)
    localHeader.writeUInt16LE(dosDate, 12)
    localHeader.writeUInt32LE(crc, 14)
    localHeader.writeUInt32LE(dataBuf.length, 18)
    localHeader.writeUInt32LE(dataBuf.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28)

    localParts.push(localHeader, nameBuf, dataBuf)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0) // Central dir header signature
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(0, 8)
    centralHeader.writeUInt16LE(0, 10)
    centralHeader.writeUInt16LE(dosTime, 12)
    centralHeader.writeUInt16LE(dosDate, 14)
    centralHeader.writeUInt32LE(crc, 16)
    centralHeader.writeUInt32LE(dataBuf.length, 20)
    centralHeader.writeUInt32LE(dataBuf.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)

    centralParts.push(centralHeader, nameBuf)
    offset += localHeader.length + nameBuf.length + dataBuf.length
  }

  const centralDirBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDirBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, centralDirBuf, eocd])
}

function escapeCsvCell(val: string | null | undefined): string {
  const raw = String(val ?? '').replace(/\r?\n/g, ' ').trim()
  const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

export function buildReadyForPayrollCsv(row: {
  hireClassification: string
  legalFullName: string
  verifiedEmail: string
  phone: string
  roleTitle: string
  compensation: string
  workLocation: string
  targetStartDate: string
  reportingManager: string
  identityVerifiedStatus: string
  legalNameMatchStatus: string
  signedOfferAuditId: string
  signedTimestampCst: string
}): string {
  const nameParts = String(row.legalFullName || '').trim().split(/\s+/).filter(Boolean)
  const firstName = nameParts[0] || ''
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : ''

  const headers = [
    'Hire_Classification',
    'Legal_Full_Name',
    'First_Name',
    'Last_Name',
    'Verified_Email',
    'Phone',
    'Role_Title',
    'Compensation',
    'Work_Location',
    'Target_Start_Date',
    'Reporting_Manager',
    'Identity_Verified_Status',
    'Legal_Name_Match_Status',
    'Signed_Offer_Audit_ID',
    'Signed_Timestamp_CST',
    'Payroll_Handoff_Note',
  ]

  const values = [
    row.hireClassification,
    row.legalFullName,
    firstName,
    lastName,
    row.verifiedEmail,
    row.phone || 'Not provided',
    row.roleTitle,
    row.compensation,
    row.workLocation,
    row.targetStartDate,
    row.reportingManager,
    row.identityVerifiedStatus,
    row.legalNameMatchStatus,
    row.signedOfferAuditId,
    row.signedTimestampCst,
    'Import into Gusto, QuickBooks Payroll, ADP, or Paychex to initiate tax withholding, employment eligibility, and direct deposit onboarding directly with your new hire.',
  ]

  return `${headers.join(',')}\n${values.map(escapeCsvCell).join(',')}\n`
}
