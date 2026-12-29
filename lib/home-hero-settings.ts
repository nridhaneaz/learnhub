import { z } from 'zod'

export const MAX_HOME_HERO_IMAGES = 5
export const MAX_HOME_HERO_IMAGE_BYTES = 2 * 1024 * 1024

const imageSource = z.string().max(2_800_000).refine((value) =>
  value.startsWith('https://')
  || /^\/(?!\/)[A-Za-z0-9/_\-.]+$/.test(value)
  || /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(value),
  'Use a supported image upload or secure HTTPS image URL.',
)

const homeHeroImageSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),
  src: imageSource,
  fit: z.enum(['cover', 'contain']).default('contain'),
})

export const homeHeroSettingsSchema = z.object({
  eyebrow: z.string().trim().min(1).max(100),
  heading: z.string().trim().min(1).max(120),
  highlight: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(500),
  primaryAction: z.string().trim().min(1).max(80),
  secondaryAction: z.string().trim().min(1).max(80),
  images: z.array(homeHeroImageSchema).min(1).max(MAX_HOME_HERO_IMAGES),
})

export type HomeHeroSettings = z.infer<typeof homeHeroSettingsSchema>

export const DEFAULT_HOME_HERO_SETTINGS: HomeHeroSettings = {
  eyebrow: 'Learn English, your way',
  heading: 'Find your voice.',
  highlight: 'Open your world.',
  description: 'Real English for real life. Learn with expert teachers, practical lessons, and a community cheering you on.',
  primaryAction: 'Explore courses',
  secondaryAction: 'See how it works',
  images: [{ id: 'default-home-hero', src: '/learnhub-hero.png', fit: 'contain' }],
}

export function parseHomeHeroSettings(value: unknown): HomeHeroSettings {
  const saved = value && typeof value === 'object' && !Array.isArray(value)
    ? value
    : {}
  return homeHeroSettingsSchema.parse({ ...DEFAULT_HOME_HERO_SETTINGS, ...saved })
}
