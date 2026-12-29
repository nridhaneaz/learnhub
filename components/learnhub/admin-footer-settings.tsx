'use client'

import { FormEvent, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { DEFAULT_FOOTER_SETTINGS, parseFooterSettings, readFooterSettingsResponse, type FooterSettings } from '@/lib/footer-settings'

type FooterField = {
  label: string
  key: keyof FooterSettings
  multiline?: boolean
  url?: boolean
  phone?: boolean
}

const fieldGroups: { title: string; fields: FooterField[] }[] = [
  {
    title: 'Brand and social links',
    fields: [
      { label: 'Footer text', key: 'brandDescription', multiline: true },
      { label: 'YouTube URL', key: 'youtubeUrl', url: true },
      { label: 'Facebook URL', key: 'facebookUrl', url: true },
    ],
  },
  {
    title: 'WhatsApp contact',
    fields: [
      { label: 'Phone number (include + and country code)', key: 'whatsappNumber', phone: true },
    ],
  },
  {
    title: 'Explore column',
    fields: [
      { label: 'Heading', key: 'exploreHeading' },
      { label: 'All courses', key: 'exploreCourses' },
      { label: 'Learning paths', key: 'explorePaths' },
      { label: 'Our approach', key: 'exploreApproach' },
    ],
  },
  {
    title: 'LearnHub column',
    fields: [
      { label: 'Heading', key: 'learnhubHeading' },
      { label: 'About us', key: 'learnhubAbout' },
      { label: 'Contact', key: 'learnhubContact' },
      { label: 'My learning', key: 'learnhubLearning' },
    ],
  },
  {
    title: 'Newsletter',
    fields: [
      { label: 'Heading', key: 'newsletterHeading' },
      { label: 'Description', key: 'newsletterDescription', multiline: true },
      { label: 'Email placeholder', key: 'newsletterPlaceholder' },
      { label: 'Note below the form', key: 'newsletterNote' },
    ],
  },
  {
    title: 'Bottom row',
    fields: [
      { label: 'Copyright text', key: 'copyright' },
      { label: 'Short message', key: 'bottomMessage' },
      { label: 'Privacy label', key: 'privacyLabel' },
      { label: 'Terms label', key: 'termsLabel' },
    ],
  },
]

export function AdminFooterSettings() {
  const [settings, setSettings] = useState<FooterSettings>(DEFAULT_FOOTER_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const response = await fetch('/api/footer-settings', { cache: 'no-store' })
        const body = await readFooterSettingsResponse(response)
        if (!response.ok) {
          const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
            ? body.error
            : 'Could not load footer settings.'
          throw new Error(message)
        }
        if (active) {
          setSettings(parseFooterSettings(body))
          setLoaded(true)
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load footer settings.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [])

  const updateField = (key: keyof FooterSettings, value: string) => {
    setSettings((current) => ({ ...current, [key]: value }))
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/footer-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      })
      const body = await readFooterSettingsResponse(response)
      if (!response.ok) {
        const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
          ? body.error
          : 'Could not save footer settings.'
        throw new Error(message)
      }
      setSettings(parseFooterSettings(body))
      toast.success('Footer settings saved.')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Could not save footer settings.'
      setError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  return <section className="portal-card section-panel footer-settings-panel">
    <div className="portal-card-heading"><div><span className="eyebrow">PUBLIC WEBSITE</span><h2>Edit the site footer</h2><p>Open a section to edit its text or social links.</p></div></div>
    {loading && <p className="panel-lede">Loading footer settings…</p>}
    {error && <p className="form-error footer-settings-error" role="alert">{error}</p>}
    <form className="admin-inline-form footer-settings-form" onSubmit={submit}>
      {fieldGroups.map((group) => <details className="footer-settings-group" key={group.title}>
        <summary>{group.title}</summary>
        <div className="footer-settings-fields">
          {group.fields.map((field) => <label key={field.key} className={field.multiline ? 'footer-settings-wide' : ''}>
            {field.label}
            {field.multiline
              ? <textarea value={settings[field.key]} maxLength={500} rows={2} required onChange={(event) => updateField(field.key, event.target.value)} />
              : <input type={field.url ? 'url' : field.phone ? 'tel' : 'text'} placeholder={field.url ? 'https://…' : field.phone ? '+8801XXXXXXXXX' : undefined} value={settings[field.key]} maxLength={field.phone ? 30 : field.url ? 500 : 200} required={!field.url && !field.phone} onChange={(event) => updateField(field.key, event.target.value)} />}
          </label>)}
        </div>
      </details>)}
      <button className="button button-primary footer-settings-save" disabled={!loaded || loading || pending}>{pending ? 'Saving…' : 'Save footer'}</button>
    </form>
  </section>
}
