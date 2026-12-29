'use client'

import { FormEvent, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from 'lucide-react'
import {
  DEFAULT_HOME_HERO_SETTINGS,
  MAX_HOME_HERO_IMAGE_BYTES,
  MAX_HOME_HERO_IMAGES,
  parseHomeHeroSettings,
  type HomeHeroSettings,
} from '@/lib/home-hero-settings'

type HeroTextKey = Exclude<keyof HomeHeroSettings, 'images'>
type HeroSlideDraft = HomeHeroSettings['images'][number] & { file?: File }

const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
const maxImageSizeLabel = `${MAX_HOME_HERO_IMAGE_BYTES / 1024 / 1024} MB`

export function AdminHomeHeroSettings() {
  const [settings, setSettings] = useState(DEFAULT_HOME_HERO_SETTINGS)
  const [slides, setSlides] = useState<HeroSlideDraft[]>(DEFAULT_HOME_HERO_SETTINGS.images)
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const objectUrls = useRef(new Set<string>())

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const response = await fetch('/api/home-hero', { cache: 'no-store' })
        const result: unknown = await response.json()
        if (!response.ok) {
          const message = isErrorResponse(result) ? result.error : 'Could not load homepage banner settings.'
          throw new Error(message)
        }
        const parsed = parseHomeHeroSettings(result)
        if (active) {
          setSettings(parsed)
          setSlides(parsed.images)
          setLoaded(true)
        }
      } catch (reason) {
        if (active) {
          const message = reason instanceof Error ? reason.message : 'Could not load homepage banner settings.'
          setError(message)
          toast.error(message)
        }
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
      objectUrls.current.forEach((url) => URL.revokeObjectURL(url))
      objectUrls.current.clear()
    }
  }, [])

  const updateText = (key: HeroTextKey, value: string) => {
    setSettings((current) => ({ ...current, [key]: value }))
  }

  const addImages = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    if (!files.length) return

    const invalidFile = files.find((file) => !imageTypes.has(file.type))
    if (invalidFile) {
      toast.error('Upload JPEG, PNG, WebP, or GIF images only.')
      return
    }
    const oversizedFile = files.find((file) => file.size > MAX_HOME_HERO_IMAGE_BYTES)
    if (oversizedFile) {
      toast.error(`Each banner image must be ${maxImageSizeLabel} or smaller.`)
      return
    }
    if (slides.length + files.length > MAX_HOME_HERO_IMAGES) {
      toast.error(`You can add up to ${MAX_HOME_HERO_IMAGES} banner images.`)
      return
    }

    const addedSlides = files.map((file) => {
      const src = URL.createObjectURL(file)
      objectUrls.current.add(src)
      return { id: crypto.randomUUID(), src, fit: 'contain' as const, file }
    })
    setSlides((current) => [...current, ...addedSlides])
    setError('')
  }

  const removeImage = (id: string) => {
    const slide = slides.find((item) => item.id === id)
    if (slide?.src.startsWith('blob:')) {
      URL.revokeObjectURL(slide.src)
      objectUrls.current.delete(slide.src)
    }
    setSlides((current) => current.filter((item) => item.id !== id))
  }

  const updateImageFit = (id: string, fit: 'cover' | 'contain') => {
    setSlides((current) => current.map((slide) => slide.id === id ? { ...slide, fit } : slide))
  }

  const moveImage = (id: string, direction: -1 | 1) => {
    setSlides((current) => {
      const index = current.findIndex((slide) => slide.id === id)
      const nextIndex = index + direction
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current
      const reordered = [...current]
      ;[reordered[index], reordered[nextIndex]] = [reordered[nextIndex], reordered[index]]
      return reordered
    })
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const formData = new FormData()
      for (const key of ['eyebrow', 'heading', 'highlight', 'description', 'primaryAction', 'secondaryAction'] as const) {
        formData.set(key, settings[key])
      }
      formData.set('imageOrder', JSON.stringify(slides.map((slide) => slide.id)))
      for (const slide of slides) {
        formData.set(`fit-${slide.id}`, slide.fit)
        if (slide.file) formData.set(`upload-${slide.id}`, slide.file, slide.file.name)
      }

      const response = await fetch('/api/home-hero', { method: 'PUT', body: formData })
      const result: unknown = await response.json()
      if (!response.ok) {
        throw new Error(isErrorResponse(result) ? result.error : 'Could not save homepage banner settings.')
      }
      const parsed = parseHomeHeroSettings(result)
      objectUrls.current.forEach((url) => URL.revokeObjectURL(url))
      objectUrls.current.clear()
      setSettings(parsed)
      setSlides(parsed.images)
      toast.success('Homepage banner settings saved.')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not save homepage banner settings.'
      setError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="portal-card section-panel home-hero-settings">
      <div className="portal-card-heading">
        <div><span className="eyebrow">HOMEPAGE</span><h2>Edit the hero banner</h2><p>Choose whether each image fills the banner or shows the full image. Upload up to {MAX_HOME_HERO_IMAGES} images, up to {maxImageSizeLabel} each.</p></div>
      </div>
      {loading && <p className="panel-lede">Loading banner settings…</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <form className="home-hero-settings-form" onSubmit={save}>
        <div className="home-hero-text-fields">
          <label>Eyebrow<input required maxLength={100} value={settings.eyebrow} onChange={(event) => updateText('eyebrow', event.target.value)} /></label>
          <label>Heading<input required maxLength={120} value={settings.heading} onChange={(event) => updateText('heading', event.target.value)} /></label>
          <label>Highlighted heading<input required maxLength={120} value={settings.highlight} onChange={(event) => updateText('highlight', event.target.value)} /></label>
          <label className="home-hero-wide">Description<textarea required maxLength={500} rows={3} value={settings.description} onChange={(event) => updateText('description', event.target.value)} /></label>
          <label>Primary button text<input required maxLength={80} value={settings.primaryAction} onChange={(event) => updateText('primaryAction', event.target.value)} /></label>
          <label>Secondary button text<input required maxLength={80} value={settings.secondaryAction} onChange={(event) => updateText('secondaryAction', event.target.value)} /></label>
        </div>
        <div className="home-hero-image-heading">
          <div><b>Banner images</b><span>{slides.length}/{MAX_HOME_HERO_IMAGES}</span></div>
          <label className="button button-outline home-hero-upload">
            <ImagePlus /> Add images
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple disabled={slides.length >= MAX_HOME_HERO_IMAGES || pending} onChange={addImages} />
          </label>
        </div>
        <div className="home-hero-image-list">
          {slides.map((slide, index) => (
            <div className="home-hero-image-item" key={slide.id}>
              <span className="home-hero-image-preview" role="img" aria-label={`Banner image ${index + 1}`} style={{ backgroundImage: `url("${slide.src}")`, backgroundSize: slide.fit }} />
              <div className="home-hero-image-meta"><b>Slide {index + 1}</b><small>{slide.file ? slide.file.name : 'Saved image'}</small>
                <select aria-label={`Image fit for slide ${index + 1}`} value={slide.fit} onChange={(event) => updateImageFit(slide.id, event.currentTarget.value === 'cover' ? 'cover' : 'contain')}>
                  <option value="contain">Show full image</option>
                  <option value="cover">Fill banner (may crop)</option>
                </select>
              </div>
              <div className="home-hero-image-actions">
                <button type="button" className="more-button" aria-label={`Move slide ${index + 1} up`} disabled={index === 0 || pending} onClick={() => moveImage(slide.id, -1)}><ArrowUp /></button>
                <button type="button" className="more-button" aria-label={`Move slide ${index + 1} down`} disabled={index === slides.length - 1 || pending} onClick={() => moveImage(slide.id, 1)}><ArrowDown /></button>
                <button type="button" className="more-button" aria-label={`Remove slide ${index + 1}`} disabled={slides.length <= 1 || pending} onClick={() => removeImage(slide.id)}><Trash2 /></button>
              </div>
            </div>
          ))}
        </div>
        <button className="button button-primary" type="submit" disabled={!loaded || loading || pending || !slides.length}>
          {pending ? 'Saving…' : 'Save homepage banner'}
        </button>
      </form>
    </section>
  )
}

function isErrorResponse(value: unknown): value is { error: string } {
  return Boolean(value && typeof value === 'object' && 'error' in value && typeof value.error === 'string')
}
