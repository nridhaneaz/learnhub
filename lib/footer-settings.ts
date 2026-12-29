import { z } from 'zod'

const socialUrl = z.string().trim().max(500).refine(
  (value) => value === '' || /^https:\/\/\S+$/i.test(value),
  'Enter a complete HTTPS link or leave this field empty.',
)
const whatsappNumber = z.string().trim().max(30).refine(
  (value) => {
    if (!value) return true
    const digits = value.replace(/\D/g, '')
    return /^\+\s*[\d\s().-]+$/.test(value) && digits.length >= 7 && digits.length <= 15
  },
  'Enter a WhatsApp number with country code, or leave this field empty.',
)

export const footerSettingsSchema = z.object({
  brandDescription: z.string().trim().min(1).max(500),
  youtubeUrl: socialUrl,
  facebookUrl: socialUrl,
  whatsappNumber,
  exploreHeading: z.string().trim().min(1).max(100),
  exploreCourses: z.string().trim().min(1).max(100),
  explorePaths: z.string().trim().min(1).max(100),
  exploreApproach: z.string().trim().min(1).max(100),
  learnhubHeading: z.string().trim().min(1).max(100),
  learnhubAbout: z.string().trim().min(1).max(100),
  learnhubContact: z.string().trim().min(1).max(100),
  learnhubLearning: z.string().trim().min(1).max(100),
  newsletterHeading: z.string().trim().min(1).max(160),
  newsletterDescription: z.string().trim().min(1).max(500),
  newsletterPlaceholder: z.string().trim().min(1).max(100),
  newsletterNote: z.string().trim().min(1).max(200),
  copyright: z.string().trim().min(1).max(200),
  bottomMessage: z.string().trim().min(1).max(200),
  privacyLabel: z.string().trim().min(1).max(100),
  termsLabel: z.string().trim().min(1).max(100),
})

export type FooterSettings = z.infer<typeof footerSettingsSchema>

export const DEFAULT_FOOTER_SETTINGS: FooterSettings = {
  brandDescription: 'English for real life, and all the possibility that comes with it.',
  youtubeUrl: '',
  facebookUrl: '',
  whatsappNumber: '',
  exploreHeading: 'Explore',
  exploreCourses: 'All courses',
  explorePaths: 'Learning paths',
  exploreApproach: 'Our approach',
  learnhubHeading: 'LearnHub',
  learnhubAbout: 'About us',
  learnhubContact: 'Contact',
  learnhubLearning: 'My learning',
  newsletterHeading: 'A little English in your inbox.',
  newsletterDescription: 'Tips, stories, and new ways to keep growing.',
  newsletterPlaceholder: 'Your email address',
  newsletterNote: 'No spam. Just good things.',
  copyright: '© 2025 LearnHub, Inc.',
  bottomMessage: "Made for wherever you're going.",
  privacyLabel: 'Privacy',
  termsLabel: 'Terms',
}

export function parseFooterSettings(value: unknown): FooterSettings {
  const saved = value && typeof value === 'object' && !Array.isArray(value)
    ? value
    : {}
  return footerSettingsSchema.parse({ ...DEFAULT_FOOTER_SETTINGS, ...saved })
}

export async function readFooterSettingsResponse(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text.trim()) {
    throw new Error(`Footer settings request returned an empty response (HTTP ${response.status}).`)
  }

  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`Footer settings request returned invalid JSON (HTTP ${response.status}).`)
  }
}
