/**
 * Minimal self-contained ISO/IEC 18004 QR Code (Byte Mode, ECC Level L) SVG generator.
 * Zero external network calls or third-party dependencies.
 */

const EXP_TABLE = new Array<number>(256)
const LOG_TABLE = new Array<number>(256)
for (let i = 0; i < 8; i++) EXP_TABLE[i] = 1 << i
for (let i = 8; i < 256; i++) {
  EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8]
}
for (let i = 0; i < 255; i++) LOG_TABLE[EXP_TABLE[i]] = i

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0
  return EXP_TABLE[(LOG_TABLE[a] + LOG_TABLE[b]) % 255]
}

function rsGeneratorPoly(ecCount: number): number[] {
  let poly = [1]
  for (let i = 0; i < ecCount; i++) {
    const next = new Array<number>(poly.length + 1).fill(0)
    const factor = EXP_TABLE[i]
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], factor)
    }
    poly = next
  }
  return poly
}

function rsRemainder(data: number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount)
  const msg = [...data, ...new Array<number>(ecCount).fill(0)]
  for (let i = 0; i < data.length; i++) {
    const coef = msg[i]
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] ^= gfMul(gen[j], coef)
      }
    }
  }
  return msg.slice(data.length)
}

// Version 1..8 ECC Level L: [totalCodewords, ecCodewordsPerBlock, numBlocks, alignPositions]
const VERSION_SPECS: Record<number, { dataCodewords: number; ecPerBlock: number; blocks: number; align: number[] }> = {
  1: { dataCodewords: 19, ecPerBlock: 7, blocks: 1, align: [] },
  2: { dataCodewords: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
  3: { dataCodewords: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
  4: { dataCodewords: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
  5: { dataCodewords: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
  6: { dataCodewords: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
  7: { dataCodewords: 156, ecPerBlock: 20, blocks: 2, align: [6, 22, 38] },
  8: { dataCodewords: 194, ecPerBlock: 24, blocks: 2, align: [6, 24, 42] },
}

function chooseVersion(byteLen: number): number {
  for (let v = 1; v <= 8; v++) {
    // Byte mode header: 4 bits mode + 8 bits length + 4 bits terminator = 2 bytes overhead
    if (byteLen + 2 <= VERSION_SPECS[v].dataCodewords) return v
  }
  return 8
}

function buildCodewords(bytes: number[], version: number): number[] {
  const spec = VERSION_SPECS[version]
  const maxBytes = Math.min(bytes.length, spec.dataCodewords - 2)
  const bits: number[] = []
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1)
  }

  pushBits(0b0100, 4) // Byte mode
  pushBits(maxBytes, 8)
  for (let i = 0; i < maxBytes; i++) pushBits(bytes[i], 8)

  const totalDataBits = spec.dataCodewords * 8
  pushBits(0, Math.min(4, totalDataBits - bits.length))
  while (bits.length % 8 !== 0) bits.push(0)

  const dataWords: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]
    dataWords.push(b)
  }
  const pads = [0xec, 0x11]
  let padIdx = 0
  while (dataWords.length < spec.dataCodewords) {
    dataWords.push(pads[padIdx % 2])
    padIdx++
  }

  // Split into blocks
  const blockSize = Math.floor(spec.dataCodewords / spec.blocks)
  const dataBlocks: number[][] = []
  const ecBlocks: number[][] = []
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataWords.slice(b * blockSize, (b + 1) * blockSize)
    dataBlocks.push(slice)
    ecBlocks.push(rsRemainder(slice, spec.ecPerBlock))
  }

  const interleaved: number[] = []
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) interleaved.push(dataBlocks[b][i])
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) interleaved.push(ecBlocks[b][i])
  }
  return interleaved
}

function formatBitsForMask0EccL(): number {
  // ECC L = 01, Mask 0 = 000 -> 5-bit data = 01000
  // Precomputed BCH(15,5) XOR 0x5412 for (L, mask 0) = 0x77C4
  return 0x77c4
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text))
  const version = chooseVersion(bytes.length)
  const spec = VERSION_SPECS[version]
  const size = version * 4 + 17

  const modules: Array<Array<boolean | null>> = Array.from({ length: size }, () =>
    Array<boolean | null>(size).fill(null)
  )
  const isReserved: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  )

  const setModule = (r: number, c: number, dark: boolean, reserve = true) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return
    modules[r][c] = dark
    if (reserve) isReserved[r][c] = true
  }

  // Finder patterns + separators
  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = top + r
        const cc = left + c
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4
        setModule(rr, cc, inOuter && (onBorder || inCore), true)
      }
    }
  }
  placeFinder(0, 0)
  placeFinder(0, size - 7)
  placeFinder(size - 7, 0)

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setModule(6, i, i % 2 === 0, true)
    setModule(i, 6, i % 2 === 0, true)
  }

  // Alignment patterns
  for (const rCenter of spec.align) {
    for (const cCenter of spec.align) {
      if (isReserved[rCenter][cCenter]) continue
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1
          setModule(rCenter + dr, cCenter + dc, dark, true)
        }
      }
    }
  }

  // Dark module
  setModule(size - 8, 8, true, true)

  // Reserve format info areas
  for (let i = 0; i < 9; i++) {
    if (!isReserved[8][i]) isReserved[8][i] = true
    if (!isReserved[i][8]) isReserved[i][8] = true
  }
  for (let i = size - 8; i < size; i++) {
    isReserved[8][i] = true
    isReserved[i][8] = true
  }

  // Reserve version info for version >= 7
  if (version >= 7) {
    const vBits = version === 7 ? 0x07c94 : 0x085bc
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vBits >> i) & 1)
      const r = Math.floor(i / 3)
      const c = size - 11 + (i % 3)
      setModule(r, c, bit, true)
      setModule(c, r, bit, true)
    }
  }

  // Place data bits (mask 0: (r + c) % 2 === 0)
  const codewords = buildCodewords(bytes, version)
  const dataBits: number[] = []
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) dataBits.push((cw >> i) & 1)
  }

  let bitIdx = 0
  let goingUp = true
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--
    for (let i = 0; i < size; i++) {
      const row = goingUp ? size - 1 - i : i
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx
        if (isReserved[row][c]) continue
        const rawBit = bitIdx < dataBits.length ? dataBits[bitIdx] : 0
        bitIdx++
        const masked = (row + c) % 2 === 0 ? rawBit ^ 1 : rawBit
        modules[row][c] = Boolean(masked)
      }
    }
    goingUp = !goingUp
  }

  // Write format bits
  const fmt = formatBitsForMask0EccL()
  const fmtBit = (i: number) => Boolean((fmt >> i) & 1)
  for (let i = 0; i < 6; i++) setModule(8, i, fmtBit(14 - i), true)
  setModule(8, 7, fmtBit(8), true)
  setModule(8, 8, fmtBit(7), true)
  setModule(7, 8, fmtBit(6), true)
  for (let i = 0; i < 6; i++) setModule(5 - i, 8, fmtBit(5 - i), true)

  for (let i = 0; i < 8; i++) setModule(8, size - 1 - i, fmtBit(i), true)
  for (let i = 0; i < 7; i++) setModule(size - 7 + i, 8, fmtBit(14 - i), true)

  return modules.map((row) => row.map((cell) => Boolean(cell)))
}

export function buildQrSvgString(url: string, sizePx = 220): string {
  const matrix = generateQrMatrix(url)
  const count = matrix.length
  const quiet = 4
  const total = count + quiet * 2
  const rects: string[] = []
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix[r][c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" />`)
      }
    }
  }
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges">`,
    `<rect width="100%" height="100%" fill="#ffffff" />`,
    `<g fill="#020617">${rects.join('')}</g>`,
    `</svg>`,
  ].join('')
}
