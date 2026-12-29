'use client'

import { useEffect, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { MAX_GALLERY_IMAGE_BYTES, type GalleryImage } from '@/lib/gallery'
import { SUPPORTED_IMAGE_TYPES } from '@/lib/image-validation'

export function AdminGallerySettings() {
  const [images, setImages] = useState<GalleryImage[]>([])
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [savingId, setSavingId] = useState('')
  const [captionDraft, setCaptionDraft] = useState('')
  const [editingCaptionId, setEditingCaptionId] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const response = await fetch('/api/gallery', { cache: 'no-store' })
        const result: unknown = await response.json()
        if (!response.ok) throw new Error(readError(result, 'Could not load gallery images.'))
        if (!isGalleryResponse(result)) throw new Error('Gallery response was invalid.')
        if (active) setImages(result.images)
      } catch (reason) {
        if (active) {
          const message = reason instanceof Error ? reason.message : 'Could not load gallery images.'
          setError(message)
          toast.error(message)
        }
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [])

  const addImages = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (!files.length) return

    const invalidFile = files.find((file) => !SUPPORTED_IMAGE_TYPES.has(file.type))
    if (invalidFile) {
      toast.error('Upload JPEG, PNG, WebP, or GIF images only.')
      return
    }
    const oversizedFile = files.find((file) => file.size > MAX_GALLERY_IMAGE_BYTES)
    if (oversizedFile) {
      toast.error('Each gallery image must be 10 MB or smaller.')
      return
    }

    setPending(true)
    setError('')
    let uploaded = 0
    let uploadError = ''
    try {
      for (const file of files) {
        const formData = new FormData()
        formData.set('image', file, file.name)
        formData.set('caption', captionDraft)
        const response = await fetch('/api/gallery', { method: 'POST', body: formData })
        const result: unknown = await response.json()
        if (!response.ok) throw new Error(readError(result, `Could not upload ${file.name}.`))
        if (!isGalleryImage(result)) throw new Error(`The server returned an invalid response for ${file.name}.`)
        setImages((current) => [...current, result])
        uploaded += 1
      }
    } catch (reason) {
      uploadError = reason instanceof Error ? reason.message : 'Could not upload gallery images.'
    } finally {
      setPending(false)
    }

    if (uploadError) {
      const message = uploaded
        ? `Added ${uploaded} image${uploaded === 1 ? '' : 's'}. ${uploadError}`
        : uploadError
      setError(message)
      toast.error(message)
    } else {
      toast.success(`Added ${uploaded} image${uploaded === 1 ? '' : 's'} to the gallery.`)
      setCaptionDraft('')
    }
  }

  const removeImage = async (image: GalleryImage) => {
    if (!window.confirm(`Remove "${image.fileName}" from the gallery?`)) return
    setDeletingId(image.id)
    setError('')
    try {
      const response = await fetch(`/api/gallery/${encodeURIComponent(image.id)}`, { method: 'DELETE' })
      const result: unknown = await response.json()
      if (!response.ok) throw new Error(readError(result, 'Could not remove gallery image.'))
      setImages((current) => current.filter((item) => item.id !== image.id))
      toast.success('Gallery image removed.')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not remove gallery image.'
      setError(message)
      toast.error(message)
    } finally {
      setDeletingId('')
    }
  }

  const saveCaption = async (image: GalleryImage) => {
    setSavingId(image.id)
    setError('')
    try {
      const response = await fetch(`/api/gallery/${encodeURIComponent(image.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ caption: captionDraft }),
      })
      const result: unknown = await response.json()
      if (!response.ok) throw new Error(readError(result, 'Could not save gallery post text.'))
      if (!isGalleryImage(result)) throw new Error('The server returned an invalid gallery response.')
      setImages((current) => current.map((item) => item.id === image.id ? result : item))
      setEditingCaptionId('')
      setCaptionDraft('')
      toast.success('Gallery post text saved.')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not save gallery post text.'
      setError(message)
      toast.error(message)
    } finally {
      setSavingId('')
    }
  }

  const startEditingCaption = (image: GalleryImage) => {
    setEditingCaptionId(image.id)
    setCaptionDraft(image.caption ?? '')
  }

  return (
    <section className="portal-card section-panel admin-gallery-settings">
      <div className="portal-card-heading">
        <div><span className="eyebrow">HOMEPAGE</span><h2>Gallery images</h2><p>Add as many images as you need. Each image can be up to 10 MB.</p></div>
        <label className="button button-outline gallery-upload">
          <ImagePlus /> Add images
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple disabled={loading || pending} onChange={addImages} />
        </label>
      </div>
      <div className="gallery-caption-field">
        <label htmlFor="gallery-upload-caption">Post text <span>(optional)</span></label>
        <textarea
          id="gallery-upload-caption"
          value={captionDraft}
          onChange={(event) => setCaptionDraft(event.target.value)}
          maxLength={2000}
          rows={3}
          placeholder="Write a short description for the selected images..."
          disabled={pending}
        />
      </div>
      <div className="gallery-admin-count">{images.length} {images.length === 1 ? 'image' : 'images'}</div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loading
        ? <p className="panel-lede">Loading gallery…</p>
        : images.length
          ? <div className="gallery-admin-grid">{images.map((image) => <article className="gallery-admin-item" key={image.id}>
            <img src={image.src} alt="" loading="lazy" decoding="async" />
            {editingCaptionId === image.id
              ? <div className="gallery-caption-editor">
                  <textarea value={captionDraft} onChange={(event) => setCaptionDraft(event.target.value)} maxLength={2000} rows={3} aria-label={`Post text for ${image.fileName}`} />
                  <div className="gallery-caption-actions">
                    <button type="button" className="button button-outline" disabled={savingId === image.id} onClick={() => { setEditingCaptionId(''); setCaptionDraft('') }}>Cancel</button>
                    <button type="button" className="button" disabled={savingId === image.id} onClick={() => void saveCaption(image)}>{savingId === image.id ? 'Saving…' : 'Save text'}</button>
                  </div>
                </div>
              : <button type="button" className="gallery-caption-preview" onClick={() => startEditingCaption(image)} title="Edit post text">
                  {image.caption || 'Add optional post text'}
                </button>}
            <div className="gallery-admin-item-footer"><span title={image.fileName}>{image.fileName}</span><button type="button" className="more-button" aria-label={`Remove ${image.fileName}`} disabled={pending || Boolean(deletingId)} onClick={() => void removeImage(image)}><Trash2 /></button></div>
          </article>)}</div>
          : <div className="gallery-admin-empty"><ImagePlus /><p>No gallery images yet. Add images to show them on the homepage.</p></div>}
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

function readError(value: unknown, fallback: string) {
  return value && typeof value === 'object' && 'error' in value && typeof value.error === 'string'
    ? value.error
    : fallback
}
