#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const logoPath = path.join(repoRoot, 'public', 'logo.png')
const outputPath = path.join(repoRoot, 'public', 'og-card-dark-slate.png')

const logoBase64 = `data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 1200px;
      height: 630px;
      overflow: hidden;
      background-color: #020617;
      font-family: 'Geist', ui-sans-serif, system-ui, -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      text-rendering: geometricPrecision;
    }
    .canvas {
      position: relative;
      width: 1200px;
      height: 630px;
      padding: 26px;
      background-color: #020617;
      background-image:
        radial-gradient(circle at 14% 14%, rgba(0, 119, 212, 0.26), transparent 44%),
        radial-gradient(circle at 88% 86%, rgba(16, 185, 129, 0.22), transparent 44%);
      display: flex;
    }
    .card {
      position: relative;
      width: 100%;
      height: 100%;
      border-radius: 24px;
      border: 1px solid #1e293b;
      background: linear-gradient(180deg, rgba(15, 23, 42, 0.62) 0%, rgba(2, 6, 23, 0.96) 44%, rgba(11, 18, 32, 0.92) 100%);
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.6), inset 0 1px 0 rgba(148, 163, 184, 0.08);
      padding: 36px 60px 28px 60px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      overflow: hidden;
    }
    .eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 8px 22px;
      border-radius: 9999px;
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid rgba(56, 189, 248, 0.34);
      color: #38bdf8;
      font-size: 13.5px;
      font-weight: 800;
      letter-spacing: 0.11em;
      text-transform: uppercase;
      box-shadow: 0 4px 18px rgba(2, 6, 23, 0.45);
    }
    .eyebrow .dot {
      color: #10b981;
      font-size: 15px;
      line-height: 1;
    }
    .center {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 20px;
      width: 100%;
      margin-top: -4px;
    }
    .logo-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      background: transparent;
      padding: 0;
    }
    .logo-img {
      width: 468px;
      height: auto;
      display: block;
      image-rendering: -webkit-optimize-contrast;
    }
    .headline-group {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 14px;
    }
    h1 {
      font-family: 'Geist', sans-serif;
      font-size: 48px;
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.09;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    .hl-white {
      color: #ffffff;
    }
    .hl-emerald {
      color: #34d399;
      background: linear-gradient(90deg, #34d399 0%, #10b981 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .subheadline {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      font-size: 20.5px;
      font-weight: 500;
      color: #cbd5e1;
      letter-spacing: -0.01em;
      line-height: 1.35;
    }
    .subheadline .dot {
      color: #10b981;
      font-weight: 800;
    }
    .footer {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-top: 1px solid #1e293b;
      padding-top: 18px;
      font-size: 18px;
    }
    .footer-left {
      color: #38bdf8;
      font-weight: 700;
      letter-spacing: 0.01em;
    }
    .footer-right {
      color: #34d399;
      font-weight: 600;
      letter-spacing: -0.005em;
    }
  </style>
</head>
<body>
  <div class="canvas">
    <div class="card">
      <div class="eyebrow">
        <span>DIRECT-HIRE ATS</span>
        <span class="dot">&bull;</span>
        <span>STRIPE ID-VERIFIED</span>
        <span class="dot">&bull;</span>
        <span>NO MORE BOTS, SPAM, OR SCAMS</span>
      </div>

      <div class="center">
        <div class="logo-wrap">
          <img class="logo-img" src="${logoBase64}" alt="SpecialSauce.io" />
        </div>

        <div class="headline-group">
          <h1>
            <span class="hl-white">AI Abuse Broke Hiring.</span>
            <span class="hl-emerald">We Built Special Sauce to Fix It.</span>
          </h1>
          <div class="subheadline">
            <span>Verified Employers &amp; Professionals</span>
            <span class="dot">&bull;</span>
            <span>Direct W-2, 1099/C2C &amp; Contract-to-Hire</span>
          </div>
        </div>
      </div>

      <div class="footer">
        <span class="footer-left">specialsauce.io</span>
        <span class="footer-right">The World&apos;s First Secured Workforce Ecosystem&trade;</span>
      </div>
    </div>
  </div>
</body>
</html>`

async function main() {
  const browser = await chromium.launch({ headless: true })
  try {
    const context = await browser.newContext({
      viewport: { width: 1200, height: 630 },
      deviceScaleFactor: 2,
    })
    const page = await context.newPage()
    await page.setContent(html, { waitUntil: 'networkidle' })
    await page.evaluate(async () => {
      await document.fonts.ready
    })

    const fontInfo = await page.evaluate(() => {
      const loaded = Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => `${f.family}:${f.weight}`)
      return {
        loaded,
        loadedCount: loaded.length,
        hasGeist800: loaded.some((s) => s.includes('Geist') && s.includes('800')),
      }
    })
    console.log('Font verification:', JSON.stringify(fontInfo))
    if (!fontInfo.hasGeist800) {
      throw new Error('Geist 800 font did not load! Check network access to fonts.googleapis.com.')
    }

    const rawPng = await page.screenshot({
      type: 'png',
      clip: { x: 0, y: 0, width: 1200, height: 630 },
    })

    // Lossless/near-lossless palette + max zlib compression keeps 2400x1260 razor-sharp under 350 KB
    const optimized = await sharp(rawPng)
      .png({
        compressionLevel: 9,
        palette: true,
        quality: 92,
        effort: 10,
      })
      .toBuffer()

    fs.writeFileSync(outputPath, optimized)
    const meta = await sharp(optimized).metadata()
    console.log(
      `Generated ${outputPath} (${meta.width}x${meta.height}, ${optimized.length} bytes / ${(optimized.length / 1024).toFixed(1)} KB, raw ${(rawPng.length / 1024).toFixed(1)} KB)`
    )
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
