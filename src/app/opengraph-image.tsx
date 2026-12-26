import { renderSocialPreviewImage, SOCIAL_IMAGE_ALT } from '@/lib/og-card'

export const runtime = 'nodejs'
export const alt = SOCIAL_IMAGE_ALT
export const size = {
  width: 2400,
  height: 1260,
}
export const contentType = 'image/png'

export default async function Image() {
  return renderSocialPreviewImage()
}
