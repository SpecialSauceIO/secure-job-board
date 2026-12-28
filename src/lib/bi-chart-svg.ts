import type { BiChartVisualizationType } from '@/lib/ats-channel-attribution'

export interface BiChartDatum {
  label: string
  value: number
  count: number
}

const CHART_PALETTE_DARK = ['#10b981', '#38bdf8', '#f59e0b', '#94a3b8', '#fb7185', '#34d399', '#60a5fa']
const CHART_PALETTE_PRINT = ['#059669', '#0284c7', '#d97706', '#475569', '#e11d48', '#10b981', '#2563eb']

function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function truncateLabel(str: string, max: number): string {
  if (str.length <= max) return str
  return `${str.slice(0, max - 1)}…`
}

/**
 * Generates a crisp standalone vector SVG string for Column, Donut, Line, or Horizontal Bar charts.
 * Supports both 'dark' (Option A Dark-Slate UI) and 'print' (Executive PDF white-paper report).
 */
export function buildBiChartSvgString({
  chartType,
  data,
  suffix = '',
  theme = 'dark',
  width = 640,
  height = 260,
}: {
  chartType: BiChartVisualizationType
  data: BiChartDatum[]
  suffix?: string
  theme?: 'dark' | 'print'
  width?: number
  height?: number
}): string {
  const isPrint = theme === 'print'
  const palette = isPrint ? CHART_PALETTE_PRINT : CHART_PALETTE_DARK
  const bg = isPrint ? '#ffffff' : '#0b1220'
  const textPrimary = isPrint ? '#0f172a' : '#f1f5f9'
  const textMuted = isPrint ? '#475569' : '#94a3b8'
  const gridColor = isPrint ? '#e2e8f0' : '#1e293b'
  const items = data.slice(0, 8)
  const maxVal = Math.max(1, ...items.map((d) => d.value))
  const totalVal = items.reduce((s, d) => s + Math.max(0, d.value), 0)

  if (items.length === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
      <rect width="100%" height="100%" rx="12" fill="${bg}"/>
      <text x="${width / 2}" y="${height / 2}" text-anchor="middle" fill="${textMuted}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13">No matching data for this chart</text>
    </svg>`
  }

  // 1. VERTICAL COLUMN CHART
  if (chartType === 'column') {
    const padLeft = 44
    const padRight = 20
    const padTop = 28
    const padBottom = 52
    const plotW = width - padLeft - padRight
    const plotH = height - padTop - padBottom
    const slotW = plotW / items.length
    const barW = Math.min(54, Math.max(18, slotW * 0.56))

    const gridLines = [0, 0.25, 0.5, 0.75, 1]
      .map((frac) => {
        const y = Math.round(padTop + plotH * (1 - frac))
        const val = Math.round(maxVal * frac)
        return `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="${gridColor}" stroke-width="1"/>
          <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" fill="${textMuted}" font-family="ui-monospace, monospace" font-size="10">${val}</text>`
      })
      .join('')

    const bars = items
      .map((d, i) => {
        const h = d.value > 0 ? Math.max(4, Math.round((d.value / maxVal) * plotH)) : 0
        const cx = padLeft + slotW * i + slotW / 2
        const x = Math.round(cx - barW / 2)
        const y = Math.round(padTop + plotH - h)
        const fill = palette[i % palette.length]
        return `<rect x="${x}" y="${y}" width="${Math.round(barW)}" height="${h}" rx="5" fill="${fill}"/>
          <text x="${Math.round(cx)}" y="${y - 7}" text-anchor="middle" fill="${textPrimary}" font-family="ui-monospace, monospace" font-size="11" font-weight="700">${escapeXml(d.value + suffix)}</text>
          <text x="${Math.round(cx)}" y="${padTop + plotH + 18}" text-anchor="middle" fill="${textMuted}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="10.5">${escapeXml(truncateLabel(d.label, 14))}</text>`
      })
      .join('')

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
      <rect width="100%" height="100%" rx="12" fill="${bg}"/>
      ${gridLines}
      ${bars}
    </svg>`
  }

  // 2. DONUT / SHARE CHART
  if (chartType === 'donut') {
    const cx = 135
    const cy = Math.round(height / 2)
    const radius = 82
    const strokeW = 28
    const circ = 2 * Math.PI * radius
    let offset = 0

    const segments = items
      .map((d, i) => {
        const frac = totalVal > 0 ? Math.max(0, d.value) / totalVal : 0
        const dash = frac * circ
        const seg = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${palette[i % palette.length]}" stroke-width="${strokeW}" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`
        offset += dash
        return seg
      })
      .join('')

    const legendX = 265
    const legendStartY = Math.max(26, Math.round((height - items.length * 26) / 2))
    const legend = items
      .map((d, i) => {
        const y = legendStartY + i * 26
        const pct = totalVal > 0 ? Math.round((d.value / totalVal) * 100) : 0
        return `<rect x="${legendX}" y="${y - 9}" width="10" height="10" rx="3" fill="${palette[i % palette.length]}"/>
          <text x="${legendX + 18}" y="${y}" fill="${textPrimary}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600">${escapeXml(truncateLabel(d.label, 28))}</text>
          <text x="${width - 18}" y="${y}" text-anchor="end" fill="${textMuted}" font-family="ui-monospace, monospace" font-size="11.5">${escapeXml(d.value + suffix)} (${pct}%)</text>`
      })
      .join('')

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
      <rect width="100%" height="100%" rx="12" fill="${bg}"/>
      <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${gridColor}" stroke-width="${strokeW}"/>
      ${segments}
      <text x="${cx}" y="${cy - 4}" text-anchor="middle" fill="${textPrimary}" font-family="ui-monospace, monospace" font-size="22" font-weight="800">${escapeXml(totalVal + suffix)}</text>
      <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="${textMuted}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="10.5" font-weight="600">TOTAL</text>
      ${legend}
    </svg>`
  }

  // 3. TREND / AREA LINE CHART
  if (chartType === 'line') {
    const padLeft = 44
    const padRight = 28
    const padTop = 30
    const padBottom = 46
    const plotW = width - padLeft - padRight
    const plotH = height - padTop - padBottom
    const stepX = items.length > 1 ? plotW / (items.length - 1) : 0
    const lineColor = palette[0]

    const pts = items.map((d, i) => {
      const x = items.length === 1 ? padLeft + plotW / 2 : padLeft + stepX * i
      const y = padTop + plotH - (d.value / maxVal) * plotH
      return { x: Math.round(x), y: Math.round(y), d }
    })

    const gridLines = [0, 0.5, 1]
      .map((frac) => {
        const y = Math.round(padTop + plotH * (1 - frac))
        const val = Math.round(maxVal * frac)
        return `<line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="${gridColor}" stroke-width="1"/>
          <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" fill="${textMuted}" font-family="ui-monospace, monospace" font-size="10">${val}</text>`
      })
      .join('')

    const polyPoints = pts.map((p) => `${p.x},${p.y}`).join(' ')
    const areaPath =
      pts.length > 1
        ? `M ${pts[0].x} ${padTop + plotH} L ${pts.map((p) => `${p.x} ${p.y}`).join(' L ')} L ${pts[pts.length - 1].x} ${padTop + plotH} Z`
        : ''

    const dots = pts
      .map(
        (p) => `<circle cx="${p.x}" cy="${p.y}" r="4.5" fill="${lineColor}" stroke="${bg}" stroke-width="2"/>
          <text x="${p.x}" y="${p.y - 10}" text-anchor="middle" fill="${textPrimary}" font-family="ui-monospace, monospace" font-size="11" font-weight="700">${escapeXml(p.d.value + suffix)}</text>
          <text x="${p.x}" y="${padTop + plotH + 18}" text-anchor="middle" fill="${textMuted}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="10.5">${escapeXml(truncateLabel(p.d.label, 14))}</text>`
      )
      .join('')

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
      <defs>
        <linearGradient id="biAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${lineColor}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${lineColor}" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" rx="12" fill="${bg}"/>
      ${gridLines}
      ${areaPath ? `<path d="${areaPath}" fill="url(#biAreaGrad)"/>` : ''}
      ${pts.length > 1 ? `<polyline points="${polyPoints}" fill="none" stroke="${lineColor}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` : ''}
      ${dots}
    </svg>`
  }

  // 4. HORIZONTAL BAR (default & KPI print fallback)
  const rowH = 34
  const svgH = Math.max(height, items.length * rowH + 28)
  const padLeft = 18
  const padRight = 18
  const barMaxW = width - padLeft - padRight
  const rowsSvg = items
    .map((d, i) => {
      const y = 16 + i * rowH
      const w = d.value > 0 ? Math.max(8, Math.round((d.value / maxVal) * barMaxW)) : 0
      return `<text x="${padLeft}" y="${y + 11}" fill="${textPrimary}" font-family="ui-sans-serif, system-ui, sans-serif" font-size="12" font-weight="600">${escapeXml(truncateLabel(d.label, 42))}</text>
        <text x="${width - padRight}" y="${y + 11}" text-anchor="end" fill="${palette[0]}" font-family="ui-monospace, monospace" font-size="12" font-weight="700">${escapeXml(d.value + suffix)}</text>
        <rect x="${padLeft}" y="${y + 17}" width="${barMaxW}" height="8" rx="4" fill="${gridColor}"/>
        <rect x="${padLeft}" y="${y + 17}" width="${w}" height="8" rx="4" fill="${palette[i % palette.length]}"/>`
    })
    .join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${svgH}" width="${width}" height="${svgH}">
    <rect width="100%" height="100%" rx="12" fill="${bg}"/>
    ${rowsSvg}
  </svg>`
}

/**
 * Downloads a crisp 2x Retina PNG of any vector SVG chart string.
 */
export function downloadSvgAsPng(svgString: string, filename: string, width = 640, height = 260) {
  if (typeof window === 'undefined') return
  const scale = 2
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const img = new Image()
  img.onload = () => {
    const canvas = document.createElement('canvas')
    canvas.width = width * scale
    canvas.height = height * scale
    const ctx = canvas.getContext('2d')
    if (ctx) {
      ctx.scale(scale, scale)
      ctx.drawImage(img, 0, 0, width, height)
      const pngUrl = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = pngUrl
      a.download = filename
      a.click()
    }
    URL.revokeObjectURL(url)
  }
  img.src = url
}

/**
 * Opens a crisp, executive white-paper print-to-PDF window containing 1 or more vector SVG charts + summary tables.
 */
export function openExecutivePdfReport({
  companyName,
  reportTitle,
  subtitle,
  sections,
}: {
  companyName: string
  reportTitle: string
  subtitle: string
  sections: Array<{
    title: string
    subtitle: string
    chartType: BiChartVisualizationType
    metricLabel: string
    groupLabel: string
    suffix?: string
    data: BiChartDatum[]
  }>
}) {
  if (typeof window === 'undefined') return
  const win = window.open('', '_blank', 'width=1020,height=840')
  if (!win) return

  const generatedAt = new Date().toLocaleString('en-US', {
    timeZone: 'America/Chicago',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

  const sectionsHtml = sections
    .map((sec) => {
      const svg = buildBiChartSvgString({
        chartType: sec.chartType === 'kpi' ? 'bar' : sec.chartType,
        data: sec.data,
        suffix: sec.suffix || '',
        theme: 'print',
        width: 720,
        height: 250,
      })
      const rowsHtml = sec.data
        .slice(0, 15)
        .map(
          (d) =>
            `<tr><td>${escapeXml(d.label)}</td><td class="num">${escapeXml(d.value + (sec.suffix || ''))}</td><td class="num">${d.count}</td></tr>`
        )
        .join('')

      return `<section class="card">
        <div class="card-head">
          <div>
            <h2>${escapeXml(sec.title)}</h2>
            <p class="sub">${escapeXml(sec.subtitle)}</p>
          </div>
          <span class="pill">${escapeXml(sec.metricLabel)}</span>
        </div>
        <div class="svg-wrap">${svg}</div>
        <table>
          <thead><tr><th>${escapeXml(sec.groupLabel)}</th><th class="num">${escapeXml(sec.metricLabel)}</th><th class="num">Matching Rows</th></tr></thead>
          <tbody>${rowsHtml || '<tr><td colspan="3" class="empty">No matching rows</td></tr>'}</tbody>
        </table>
      </section>`
    })
    .join('')

  win.document.open()
  win.document.write(
    `<!doctype html><html><head><meta charset="utf-8"/><title>${escapeXml(reportTitle)} — ${escapeXml(companyName)}</title><style>
      @page { margin: 0.6in; }
      body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #ffffff; }
      header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #059669; padding-bottom: 14px; margin-bottom: 22px; }
      .eyebrow { font-size: 11px; font-weight: 800; letter-spacing: 0.1em; text-transform: uppercase; color: #059669; margin: 0 0 4px; }
      h1 { font-size: 24px; font-weight: 800; margin: 0; color: #020617; }
      .meta { font-size: 12px; color: #475569; margin: 4px 0 0; }
      .stamp { text-align: right; font-size: 11.5px; color: #64748b; }
      .card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 18px; margin-bottom: 22px; page-break-inside: avoid; }
      .card-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 12px; }
      h2 { font-size: 16px; font-weight: 700; margin: 0; color: #0f172a; }
      .sub { font-size: 12px; color: #64748b; margin: 3px 0 0; }
      .pill { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; font-size: 11px; font-weight: 700; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
      .svg-wrap { border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px; background: #ffffff; margin-bottom: 14px; }
      .svg-wrap svg { width: 100%; height: auto; display: block; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th { text-align: left; font-weight: 700; color: #475569; border-bottom: 1px solid #cbd5e1; padding: 6px 8px; }
      td { border-bottom: 1px solid #f1f5f9; padding: 6px 8px; color: #0f172a; }
      .num { text-align: right; font-family: ui-monospace, SFMono-Regular, monospace; }
      .empty { text-align: center; color: #94a3b8; padding: 14px; }
      footer { margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 10px; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
    </style></head><body>
      <header>
        <div>
          <p class="eyebrow">SPECIALSAUCE.IO · EXECUTIVE HIRING ANALYTICS</p>
          <h1>${escapeXml(reportTitle)}</h1>
          <p class="meta">${escapeXml(companyName)} · ${escapeXml(subtitle)}</p>
        </div>
        <div class="stamp">Generated ${escapeXml(generatedAt)} CT<br/>Verified ATS Data</div>
      </header>
      ${sectionsHtml}
      <footer><span>Confidential — Prepared for ${escapeXml(companyName)} Leadership</span><span>Powered by SpecialSauce.io</span></footer>
      <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
    </body></html>`
  )
  win.document.close()
}
