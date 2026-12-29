'use client'

import { useEffect, useState } from 'react'
import { Image as ImageIcon } from 'lucide-react'
import type { GalleryImage } from '@/lib/gallery'

export function GallerySection() {
  const [images, setImages] = useState<GalleryImage[]>([])
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const response = await fetch('/api/gallery', { cache: 'no-store' })
        const result: unknown = await response.json()
        if (!response.ok) {
          throw new Error(readError(result, 'Could not load gallery images.'))
        }
        if (!isGalleryResponse(result)) throw new Error('Gallery response was invalid.')
        if (active) setImages(result.images)
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load gallery images.')
      }
    })()
    return () => { active = false }
  }, [])

  return (
    <section className="gallery-section page-wrap section-block" id="gallery">
      <div className="section-heading gallery-heading">
        <div><span className="eyebrow">Moments at LearnHub</span><h1>Our <span>gallery.</span></h1><p>A glimpse of the people and moments that make learning together special.</p></div>
      </div>
      {images.length > 0
        ? <div className="gallery-grid">{images.map((image) => <figure className="gallery-image" key={image.id}>
          <img src={image.src} alt={image.caption?.trim() || imageAlt(image.fileName)} loading="lazy" decoding="async" />
          {image.caption && <figcaption>{image.caption}</figcaption>}
        </figure>)}</div>
        : error
          ? <p className="gallery-empty" role="status">{error}</p>
          : <div className="gallery-empty"><ImageIcon /><p>New moments are coming soon.</p></div>}
    </section>
  )
}

function isGalleryResponse(value: unknown): value is { images: GalleryImage[] } {
  return Boolean(
    value
    && typeof value === 'object'
    && 'images' in value
    && Array.isArray(value.images)
    && value.images.every(isGalleryImage),
  )
}

function isGalleryImage(value: unknown): value is GalleryImage {
  return Boolean(
    value
    && typeof value === 'object'
    && 'id' in value && typeof value.id === 'string'
    && 'fileName' in value && typeof value.fileName === 'string'
    && 'src' in value && typeof value.src === 'string'
    && 'caption' in value && (value.caption === null || typeof value.caption === 'string'),
  )
}

function imageAlt(fileName: string) {
  return fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ')
}

function readError(value: unknown, fallback: string) {
  return value && typeof value === 'object' && 'error' in value && typeof value.error === 'string'
    ? value.error
    : fallback
}
