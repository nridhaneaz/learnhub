'use client'

import { useEffect, useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { parseFooterSettings, readFooterSettingsResponse } from '@/lib/footer-settings'

export function WhatsAppContact() {
  const [phoneNumber, setPhoneNumber] = useState('')

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const response = await fetch('/api/footer-settings', { cache: 'no-store' })
        const body = await readFooterSettingsResponse(response)
        if (!response.ok) {
          const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
            ? body.error
            : 'Could not load WhatsApp contact settings.'
          throw new Error(message)
        }
        if (active) setPhoneNumber(parseFooterSettings(body).whatsappNumber.replace(/\D/g, ''))
      } catch (error) {
        console.error('Could not load WhatsApp contact settings.', error)
      }
    })()
    return () => { active = false }
  }, [])

  if (!phoneNumber) return null

  return (
    <a
      className="whatsapp-contact"
      href={`https://wa.me/${phoneNumber}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with us on WhatsApp"
    >
      <MessageCircle aria-hidden="true" />
      <span>WhatsApp</span>
    </a>
  )
}
