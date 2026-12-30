// utils/media/imageOptimizer.ts
// Client-side Canvas image compressor + format converter (WebP / AVIF / JPEG / PNG)
// Strips EXIF automatically via canvas redraw and supports SEO size presets.

export type ImageOutputFormat = 'webp' | 'avif' | 'jpeg' | 'png' | 'original'

export type ImagePresetId = 'hero' | 'blog' | 'og' | 'card' | 'thumb' | 'logo' | 'custom'

export type ImagePreset = {
  id: ImagePresetId
  label: string
  description: string
  maxWidth: number
  maxHeight?: number
  quality: number
  format: ImageOutputFormat
  coverCrop?: boolean
}

export const IMAGE_PRESETS: ImagePreset[] = [
  {
    id: 'blog',
    label: 'Blog / Article',
    description: '1200px max · WebP 80% · Fast LCP',
    maxWidth: 1200,
    quality: 80,
    format: 'webp',
  },
  {
    id: 'hero',
    label: 'Hero Banner',
    description: '1600px max · WebP 82% · Crisp desktop',
    maxWidth: 1600,
    quality: 82,
    format: 'webp',
  },
  {
    id: 'og',
    label: 'Social / OG',
    description: '1200×630 cover · WebP 82%',
    maxWidth: 1200,
    maxHeight: 630,
    quality: 82,
    format: 'webp',
    coverCrop: true,
  },
  {
    id: 'card',
    label: 'Service Card',
    description: '900px max · WebP 80%',
    maxWidth: 900,
    quality: 80,
    format: 'webp',
  },
  {
    id: 'thumb',
    label: 'Thumbnail',
    description: '600px max · WebP 78% · Ultra light',
    maxWidth: 600,
    quality: 78,
    format: 'webp',
  },
  {
    id: 'logo',
    label: 'Logo / Icon',
    description: '512px max · WebP 90% · Sharp edges',
    maxWidth: 512,
    quality: 90,
    format: 'webp',
  },
]

export type OptimizeSettings = {
  enabled: boolean
  format: ImageOutputFormat
  quality: number
  maxWidth: number
  maxHeight?: number
  coverCrop?: boolean
  seoFileName?: string
}

export type OptimizedImageResult = {
  file: File
  fileName: string
  originalFileName: string
  originalSize: number
  finalSize: number
  mimeType: string
  width: number | null
  height: number | null
  formatUsed: ImageOutputFormat
  fallbackFromAvif: boolean
  savedPct: number
}

export const DEFAULT_OPTIMIZE_SETTINGS: OptimizeSettings = {
  enabled: true,
  format: 'webp',
  quality: 80,
  maxWidth: 1200,
}

const MIME_BY_FORMAT: Record<Exclude<ImageOutputFormat, 'original'>, string> = {
  webp: 'image/webp',
  avif: 'image/avif',
  jpeg: 'image/jpeg',
  png: 'image/png',
}

export function cleanSeoFileName(raw: string): string {
  return raw
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72) || 'fiixup-image'
}

export function extensionForMime(mime: string, fallback = 'webp'): string {
  const m = mime.toLowerCase()
  if (m.includes('webp')) return 'webp'
  if (m.includes('avif')) return 'avif'
  if (m.includes('png')) return 'png'
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg'
  if (m.includes('svg')) return 'svg'
  if (m.includes('gif')) return 'gif'
  return fallback
}

let cachedAvifSupport: boolean | null = null

export function supportsAvifEncoding(): boolean {
  if (typeof document === 'undefined') return false
  if (cachedAvifSupport !== null) return cachedAvifSupport
  try {
    const c = document.createElement('canvas')
    c.width = 4
    c.height = 4
    const dataUrl = c.toDataURL('image/avif', 0.8)
    cachedAvifSupport = dataUrl.startsWith('data:image/avif')
  } catch {
    cachedAvifSupport = false
  }
  return cachedAvifSupport
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not decode image'))
    img.src = src
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), mime, quality)
  })
}

export function computeSavingsPct(originalSize: number, finalSize: number): number {
  if (!originalSize || finalSize >= originalSize) return 0
  return Math.round(((originalSize - finalSize) / originalSize) * 100)
}

export async function optimizeImageFile(
  file: File,
  settings: OptimizeSettings = DEFAULT_OPTIMIZE_SETTINGS,
): Promise<OptimizedImageResult> {
  const lowerType = file.type.toLowerCase()
  const isVectorOrAnimated = lowerType.includes('svg') || lowerType.includes('gif')
  const baseName = cleanSeoFileName(settings.seoFileName || file.name)

  if (!settings.enabled || settings.format === 'original' || isVectorOrAnimated || typeof window === 'undefined') {
    const ext = extensionForMime(lowerType, file.name.split('.').pop()?.toLowerCase() || 'jpg')
    const url = typeof window !== 'undefined' ? URL.createObjectURL(file) : ''
    let width: number | null = null
    let height: number | null = null
    if (url) {
      try {
        const img = await loadHtmlImage(url)
        width = img.naturalWidth
        height = img.naturalHeight
      } catch { /* ignore */ }
      finally { URL.revokeObjectURL(url) }
    }
    const fileName = `${baseName}.${ext}`
    return {
      file: file.name === fileName ? file : new File([file], fileName, { type: file.type, lastModified: Date.now() }),
      fileName,
      originalFileName: file.name,
      originalSize: file.size,
      finalSize: file.size,
      mimeType: file.type,
      width,
      height,
      formatUsed: 'original',
      fallbackFromAvif: false,
      savedPct: 0,
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await loadHtmlImage(objectUrl)
    const srcW = img.naturalWidth || 1
    const srcH = img.naturalHeight || 1

    let targetW = srcW
    let targetH = srcH
    let sx = 0
    let sy = 0
    let sw = srcW
    let sh = srcH

    if (settings.coverCrop && settings.maxWidth && settings.maxHeight) {
      targetW = settings.maxWidth
      targetH = settings.maxHeight
      const targetRatio = targetW / targetH
      const srcRatio = srcW / srcH
      if (srcRatio > targetRatio) {
        sw = Math.round(srcH * targetRatio)
        sx = Math.round((srcW - sw) / 2)
      } else {
        sh = Math.round(srcW / targetRatio)
        sy = Math.round((srcH - sh) / 2)
      }
    } else {
      const scaleW = Math.min(1, settings.maxWidth / srcW)
      const scaleH = settings.maxHeight ? Math.min(1, settings.maxHeight / srcH) : 1
      const scale = Math.min(scaleW, scaleH)
      targetW = Math.max(1, Math.round(srcW * scale))
      targetH = Math.max(1, Math.round(srcH * scale))
    }

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D context unavailable')

    if (settings.format === 'jpeg') {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, targetW, targetH)
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH)

    let formatUsed: Exclude<ImageOutputFormat, 'original'> = settings.format
    let fallbackFromAvif = false
    if (formatUsed === 'avif' && !supportsAvifEncoding()) {
      formatUsed = 'webp'
      fallbackFromAvif = true
    }

    const targetMime = MIME_BY_FORMAT[formatUsed]
    const q = formatUsed === 'png' ? undefined : Math.max(0.35, Math.min(0.98, settings.quality / 100))
    let blob = await canvasToBlob(canvas, targetMime, q)

    if (!blob && formatUsed === 'avif') {
      formatUsed = 'webp'
      fallbackFromAvif = true
      blob = await canvasToBlob(canvas, 'image/webp', Math.max(0.35, Math.min(0.95, settings.quality / 100)))
    }
    if (!blob) throw new Error(`Failed to encode image as ${formatUsed.toUpperCase()}`)

    // Verify browser didn't silently fall back to PNG when asking for AVIF
    if (formatUsed === 'avif' && blob.type !== 'image/avif') {
      formatUsed = 'webp'
      fallbackFromAvif = true
      const webpBlob = await canvasToBlob(canvas, 'image/webp', Math.max(0.35, Math.min(0.95, settings.quality / 100)))
      if (webpBlob) blob = webpBlob
    }

    const finalMime = blob.type || MIME_BY_FORMAT[formatUsed]
    const ext = extensionForMime(finalMime, formatUsed)
    const fileName = `${baseName}.${ext}`
    const outFile = new File([blob], fileName, { type: finalMime, lastModified: Date.now() })

    return {
      file: outFile,
      fileName,
      originalFileName: file.name,
      originalSize: file.size,
      finalSize: outFile.size,
      mimeType: finalMime,
      width: targetW,
      height: targetH,
      formatUsed,
      fallbackFromAvif,
      savedPct: computeSavingsPct(file.size, outFile.size),
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export async function fetchAndOptimizeFromUrl(
  url: string,
  fileName: string,
  settings: OptimizeSettings,
): Promise<OptimizedImageResult> {
  const res = await fetch(url, { mode: 'cors', cache: 'no-store' })
  if (!res.ok) throw new Error(`Could not fetch image (HTTP ${res.status})`)
  const blob = await res.blob()
  const srcFile = new File([blob], fileName, { type: blob.type || 'image/jpeg' })
  return optimizeImageFile(srcFile, settings)
}

export function suggestAltFromFilename(fileName: string, folder?: string): string {
  const cleaned = fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\d{10,}\b/g, '')
    .replace(/\b(img|image|photo|pic|chatgpt|screenshot|untitled|final|copy|v\d+)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  const titleCased = cleaned
    ? cleaned.replace(/\b\w/g, (c) => c.toUpperCase())
    : 'Doorstep car and bike repair service'
  const context = folder && folder !== 'general' && folder !== 'all' ? ` (${folder.replace(/-/g, ' ')})` : ''
  return `${titleCased} — Fiixup doorstep vehicle service${context}`.replace(/\s+/g, ' ').trim().slice(0, 125)
}
