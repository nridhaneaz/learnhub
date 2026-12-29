import type { VideoProvider } from '@/lib/video-providers'

export type Course = {
  slug: string
  title: string
  category: string
  level: string
  rating: number
  students: string
  lessons: number
  hours: number
  price: number
  originalPrice: number
  image: string
  instructor: string
  initials: string
  color: string
  description: string
  learningOutcomes?: string[]
  includedItems?: string[]
}

export const DEFAULT_COURSE_LEARNING_OUTCOMES = [
  'Communicate confidently in everyday situations',
  'Improve your listening and pronunciation',
  'Build a practical vocabulary that sticks',
  'Use grammar naturally in conversation',
]

export const DEFAULT_COURSE_INCLUDED_ITEMS = [
  'Certificate of completion',
  'Friendly learner community',
]

export type PublicLesson = {
  id: string
  position: number
  title: string
  durationMin: number | null
  summary: string | null
  overview: string | null
  learningObjectives: string | null
  notes: string | null
  notesPdfName: string | null
  worksheetPdfName: string | null
  provider: VideoProvider
  isPreview: boolean
  completed?: boolean
}

export type PublicExam = {
  id: string
  title: string
  description: string
  durationMin: number | null
  maxAttempts: number
  questionCount: number
  attemptsUsed: number
  activeAttemptId: string | null
  latestAttemptId: string | null
  latestAttemptStatus: 'in_progress' | 'submitted' | 'graded' | null
}

export type PublicModule = {
  id: string
  title: string
  position: number
  resourcePdfName?: string | null
  exam?: PublicExam | null
  lessons: PublicLesson[]
}

const image = (id: string, width = 900) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=85`

export const courses: Course[] = [
  { slug: 'basic-english', title: 'Basic English for Beginners', category: 'Basic English', level: 'Beginner', rating: 4.9, students: '12.4k', lessons: 12, hours: 3, price: 0, originalPrice: 49, image: image('photo-1513635269975-59663e0ac1ad'), instructor: 'Sarah Johnson', initials: 'SJ', color: 'rose', description: 'Build a confident foundation in everyday English, from your first introduction to conversations that feel natural.' },
  { slug: 'spoken-english', title: 'Spoken English Mastery', category: 'Spoken English', level: 'Intermediate', rating: 4.9, students: '8.6k', lessons: 15, hours: 5, price: 29.99, originalPrice: 49, image: image('photo-1544717305-2782549b5136'), instructor: 'Sarah Johnson', initials: 'SJ', color: 'blue', description: 'Speak clearly and confidently in real-life situations with guided practice and expert feedback.' },
  { slug: 'ielts-preparation', title: 'IELTS Preparation Course', category: 'IELTS Preparation', level: 'Advanced', rating: 4.8, students: '6.2k', lessons: 20, hours: 7, price: 39.99, originalPrice: 69, image: image('photo-1434030216411-0b793f4b4173'), instructor: 'James Wilson', initials: 'JW', color: 'coral', description: 'Prepare strategically for every IELTS section with practice tests, proven techniques, and clear feedback.' },
  { slug: 'english-grammar', title: 'English Grammar Made Easy', category: 'English Grammar', level: 'Beginner', rating: 4.8, students: '7.1k', lessons: 14, hours: 6, price: 24.99, originalPrice: 44, image: image('photo-1456513080510-7bf3a84b82f8'), instructor: 'Emma Davis', initials: 'ED', color: 'mint', description: 'Make grammar click with simple explanations, practical examples, and bite-sized exercises.' },
  { slug: 'business-english', title: 'Business English Essentials', category: 'Business English', level: 'Intermediate', rating: 4.7, students: '5.8k', lessons: 16, hours: 4, price: 34.99, originalPrice: 59, image: image('photo-1521737711867-e3b97375f902'), instructor: 'Michael Chen', initials: 'MC', color: 'violet', description: 'Write sharper emails, contribute in meetings, and present your ideas with professional confidence.' },
  { slug: 'daily-conversation', title: 'Daily Conversation Club', category: 'Daily Conversation', level: 'Beginner', rating: 4.9, students: '9.3k', lessons: 11, hours: 3, price: 19.99, originalPrice: 39, image: image('photo-1529156069898-49953e39b3ac'), instructor: 'Olivia Moore', initials: 'OM', color: 'amber', description: 'Practice the useful phrases and listening skills you need for comfortable everyday conversations.' },
  { slug: 'vocabulary-builder', title: 'Vocabulary Builder: 500 Words', category: 'Vocabulary', level: 'All levels', rating: 4.8, students: '4.7k', lessons: 18, hours: 5, price: 22.99, originalPrice: 39, image: image('photo-1455390582262-044cdead277a'), instructor: 'Emma Davis', initials: 'ED', color: 'blue', description: 'Grow a practical, memorable vocabulary with themed lessons and clever recall exercises.' },
  { slug: 'clear-pronunciation', title: 'Clear English Pronunciation', category: 'Pronunciation', level: 'Intermediate', rating: 4.9, students: '3.9k', lessons: 13, hours: 4, price: 27.99, originalPrice: 45, image: image('photo-1516321318423-f06f85e504b3'), instructor: 'Daniel Park', initials: 'DP', color: 'rose', description: 'Train your ear and voice to pronounce English sounds with more clarity and ease.' },
]

