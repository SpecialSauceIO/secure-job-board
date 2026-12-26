import fs from 'fs'
import path from 'path'

export const SOCIAL_IMAGE_ALT =
  "SpecialSauce.io | The World's First Secured Workforce Ecosystem™"

export const SOCIAL_IMAGE_SIZE = {
  width: 2400,
  height: 1260,
}

export const SOCIAL_IMAGE_CONTENT_TYPE = 'image/png'

export function renderSocialPreviewImage(): Response {
  const pngPath = path.join(process.cwd(), 'public', 'og-card-dark-slate.png')
  const pngBuffer = fs.readFileSync(pngPath)

  return new Response(new Uint8Array(pngBuffer), {
    status: 200,
    headers: {
      'Content-Type': SOCIAL_IMAGE_CONTENT_TYPE,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
