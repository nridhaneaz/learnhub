'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, BookOpen, Check, ChevronDown, CirclePlay, Clock3, Compass, GraduationCap, Headphones, LockKeyhole, Mail, MessageCircle, Play, Search, Sparkles, Star, Users, Volume2, Zap } from 'lucide-react'
import { AuthForm } from '@/components/auth/auth-form'
import {
  DEFAULT_COURSE_INCLUDED_ITEMS,
  DEFAULT_COURSE_LEARNING_OUTCOMES,
  type Course,
  type PublicModule,
} from './data'
import { CourseCard } from './course-card'
import { GallerySection } from './gallery-section'
import { Brand } from './site-header'
import { DEFAULT_FOOTER_SETTINGS, parseFooterSettings, readFooterSettingsResponse } from '@/lib/footer-settings'
import { DEFAULT_HOME_HERO_SETTINGS, parseHomeHeroSettings } from '@/lib/home-hero-settings'
import { isFreeProvider } from '@/lib/video-providers'

const bkashReceiver = process.env.NEXT_PUBLIC_BKASH_RECEIVER?.trim()

const testimonials = [
  { quote: 'I used to freeze in meetings. Now I lead our weekly client calls in English.', name: 'Maya R.', role: 'Product designer', initials: 'MR' },
  { quote: 'The lessons are short, practical, and easy to fit around a busy schedule.', name: 'Andrés L.', role: 'Small business owner', initials: 'AL' },
  { quote: 'I raised my IELTS speaking score by 1.5 bands. The practice made all the difference.', name: 'Priya S.', role: 'Graduate student', initials: 'PS' },
]

export function HomePage() {
  const [heroSettings, setHeroSettings] = useState(DEFAULT_HOME_HERO_SETTINGS)
  const [activeHeroImage, setActiveHeroImage] = useState(0)
  const heroImage = heroSettings.images[activeHeroImage] ?? heroSettings.images[0]

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const response = await fetch('/api/home-hero', { cache: 'no-store' })
        const result: unknown = await response.json()
        if (!response.ok) {
          const message = result && typeof result === 'object' && 'error' in result && typeof result.error === 'string'
            ? result.error
            : 'Could not load homepage banner settings.'
          throw new Error(message)
        }
        if (active) setHeroSettings(parseHomeHeroSettings(result))
      } catch (error) {
        console.error('Could not load homepage banner settings.', error)
      }
    })()
    return () => { active = false }
  }, [])

  useEffect(() => {
    setActiveHeroImage(0)
    if (heroSettings.images.length < 2) return
    const timer = window.setInterval(() => {
      setActiveHeroImage((current) => (current + 1) % heroSettings.images.length)
    }, 5000)
    return () => window.clearInterval(timer)
  }, [heroSettings.images.length])

  const showHeroImage = (index: number) => {
    setActiveHeroImage((index + heroSettings.images.length) % heroSettings.images.length)
  }

  return (
    <main>
      <section className="hero-section page-wrap">
        <div className="hero-copy">
          <span className="eyebrow"><span className="eyebrow-dot" /> {heroSettings.eyebrow}</span>
          <h1>{heroSettings.heading}<br /><span>{heroSettings.highlight}</span></h1>
          <p className="hero-lede">{heroSettings.description}</p>
          <div className="hero-actions"><Link href="/courses" className="button button-primary button-large">{heroSettings.primaryAction} <ArrowRight /></Link><Link href="/classroom/spoken-english" className="button button-outline button-large"><CirclePlay /> {heroSettings.secondaryAction}</Link></div>
          <div className="hero-proof"><span className="hero-proof-photo" role="img" aria-label="LearnHub learner" style={{ backgroundImage: `url("${heroImage.src}")` }} /><div><div className="proof-stars"><Star fill="currentColor" /><Star fill="currentColor" /><Star fill="currentColor" /><Star fill="currentColor" /><Star fill="currentColor" /> <b>4.9/5</b></div><small>Loved by 24,000+ learners</small></div></div>
        </div>
        <div className={`hero-visual ${heroImage.fit === 'contain' ? 'hero-visual-contain' : ''}`} role="group" aria-label={`Homepage banner image ${activeHeroImage + 1}`} style={{ backgroundImage: `url("${heroImage.src}")` }}>
          <div className="hero-image-shade" />
          <div className="hero-note"><span className="note-icon"><Volume2 /></span><div><b>Today&apos;s little win</b><small>12 minutes of English practice</small></div><Check className="note-check" /></div>
          <div className="hero-caption"><span className="caption-play"><Play fill="currentColor" /></span><div><b>Your next chapter starts here</b><small>Learn at your own pace</small></div></div>
          {heroSettings.images.length > 1 && <div className="hero-slider-controls" aria-label="Homepage banner slides">
            <button type="button" aria-label="Previous banner image" onClick={() => showHeroImage(activeHeroImage - 1)}><ArrowLeft /></button>
            <div>{heroSettings.images.map((image, index) => <button key={image.id} type="button" aria-label={`Show banner image ${index + 1}`} aria-current={index === activeHeroImage ? 'true' : undefined} onClick={() => showHeroImage(index)} />)}</div>
            <button type="button" aria-label="Next banner image" onClick={() => showHeroImage(activeHeroImage + 1)}><ArrowRight /></button>
          </div>}
        </div>
        <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
      </section>

      <section className="trust-strip page-wrap" aria-label="LearnHub at a glance"><div><b>24k+</b><span>happy learners</span></div><div><b>4.9<span className="trust-star">★</span></b><span>average rating</span></div><div><b>8</b><span>expert-led paths</span></div><div><b>120+</b><span>hours of learning</span></div><p>Small steps. Big confidence.</p></section>

      <section className="method-section page-wrap section-block"><div className="method-art"><div className="method-photo" role="img" aria-label="English learners enjoying a conversation"><div className="method-badge"><span><GraduationCap /></span><b>Learn by doing</b><small>Not just watching</small></div></div><div className="method-stamp">Your pace.<br /><span>Your progress.</span></div></div><div className="method-copy"><span className="eyebrow">A better way to learn</span><h2>Practice that fits<br />your <span>real life.</span></h2><p>Good English isn&apos;t built in one big leap. It comes from small, meaningful moments of practice—designed around the conversations you actually have.</p><div className="method-points"><div><span><Check /></span><div><b>Useful from day one</b><small>Practice real situations, not textbook-only phrases.</small></div></div><div><span><Check /></span><div><b>Progress you can feel</b><small>Clear milestones make it easier to keep going.</small></div></div><div><span><Check /></span><div><b>Learn with people</b><small>Friendly teachers and a global learner community.</small></div></div></div><Link href="/about" className="text-action">Get to know LearnHub <ArrowRight /></Link></div></section>

      <section className="testimonial-section"><div className="page-wrap section-block"><div className="section-heading center-heading"><div><span className="eyebrow">Good things happen when you keep going</span><h2>Real people. <span>Real progress.</span></h2></div></div><div className="testimonial-grid">{testimonials.map((item) => <article className="testimonial-card" key={item.name}><div className="testimonial-stars">★★★★★</div><p>&ldquo;{item.quote}&rdquo;</p><div className="testimonial-person"><span>{item.initials}</span><div><b>{item.name}</b><small>{item.role}</small></div></div></article>)}</div></div></section>

      <section className="final-cta page-wrap"><div><span className="eyebrow">Your next chapter is waiting</span><h2>Ready to feel at home<br />in English?</h2><p>One small lesson is all it takes to get started.</p><Link href="/courses" className="button button-white button-large">Find your course <ArrowRight /></Link></div><div className="cta-orb" aria-hidden="true"><GraduationCap /></div><span className="cta-star">✳</span></section>
      <SiteFooter />
    </main>
  )
}

export function GalleryPage() {
  return <main className="inner-page"><GallerySection /><SiteFooter /></main>
}

export function CoursesPage({ courses, categories, initialCategory }: { courses: Course[]; categories: string[]; initialCategory?: string }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState(() => initialCategory && categories.includes(initialCategory) ? initialCategory : 'All courses')
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all')
  const [level, setLevel] = useState('Any level')
  const [sort, setSort] = useState('Most popular')
  const [page, setPage] = useState(1)
  const visible = useMemo(() => {
    const result = courses.filter((course) =>
      (category === 'All courses' || course.category === category)
      && (priceFilter === 'all' || (priceFilter === 'free' ? course.price === 0 : course.price > 0))
      && (level === 'Any level' || course.level === level)
      && `${course.title} ${course.category} ${course.instructor}`.toLowerCase().includes(query.toLowerCase()),
    )
    if (sort === 'Top rated') result.sort((a, b) => b.rating - a.rating)
    if (sort === 'Price: low to high') result.sort((a, b) => a.price - b.price)
    if (sort === 'Newest') result.reverse()
    return result
  }, [query, category, priceFilter, level, sort])
  return <main className="inner-page"><div className="page-wrap"><div className="catalog-intro"><div><span className="eyebrow">Your next step starts here</span><h1>Find a course that<br /><span>feels like you.</span></h1><p>Expert teachers, practical lessons, and a pace that works for your life.</p></div><div className="catalog-intro-aside"><span className="catalog-aside-icon"><Compass /></span><b>{categories.length} learning {categories.length === 1 ? 'path' : 'paths'}</b><small>Made for every stage of your journey</small></div></div>
    <div className="catalog-toolbar"><label className="search-field"><Search /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Search courses, skills, teachers..." aria-label="Search courses" /><kbd>⌘ K</kbd></label><label className="select-field"><span className="sr-only">Filter by level</span><select value={level} onChange={(event) => setLevel(event.target.value)}><option>Any level</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option><option>All levels</option></select><ChevronDown /></label><label className="select-field"><span className="sr-only">Sort courses</span><select value={sort} onChange={(event) => setSort(event.target.value)}><option>Most popular</option><option>Top rated</option><option>Price: low to high</option><option>Newest</option></select><ChevronDown /></label></div>
    <div className="filter-chips" role="tablist" aria-label="Filter courses by price">
      {(['all', 'free', 'paid'] as const).map((filter) => <button key={filter} type="button" role="tab" aria-selected={priceFilter === filter} className={priceFilter === filter ? 'active' : ''} onClick={() => { setPriceFilter(filter); setPage(1) }}>{filter === 'all' ? 'All' : filter === 'free' ? 'Free' : 'Paid'}</button>)}
    </div>
    <div className="catalog-layout"><aside className="catalog-sidebar"><div className="filter-heading">Explore topics <span>{String(categories.length).padStart(2, '0')}</span></div><div className="category-filter">{['All courses', ...categories].map((item) => <button key={item} onClick={() => { setCategory(item); setPage(1) }} className={category === item ? 'selected' : ''}>{item}<span>{item === 'All courses' ? courses.length : courses.filter((course) => course.category === item).length}</span></button>)}</div><div className="catalog-help"><Sparkles /><b>Not sure where to start?</b><p>Tell us what you&apos;re working toward and we&apos;ll help you find your fit.</p><Link href="/contact">Ask our team <ArrowRight /></Link></div></aside><div className="catalog-results"><div className="results-summary"><p><b>{visible.length}{' '}{visible.length === 1 ? 'course' : 'courses'}</b>{' '}to help you grow{category !== 'All courses' ? ` in ${category}` : ''}</p><span>Showing {(page - 1) * 6 + Math.min(visible.length, 1)}–{Math.min(page * 6, visible.length)} of {visible.length}</span></div>{visible.length ? <div className="course-grid catalog-course-grid">{visible.slice((page - 1) * 6, page * 6).map((course) => <CourseCard key={course.slug} course={course} />)}</div> : <div className="empty-state"><Search /><h3>No courses found</h3><p>Try another search or clear your filters.</p><button className="button button-outline" onClick={() => { setQuery(''); setCategory('All courses'); setPriceFilter('all'); setLevel('Any level') }}>Clear filters</button></div>}{visible.length > 6 && <div className="pagination"><button onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1} aria-label="Previous page"><ArrowLeft /></button><span className="page-number active">{page}</span><span className="page-number">{page + 1}</span><button onClick={() => setPage(page + 1)} disabled={page * 6 >= visible.length} aria-label="Next page"><ArrowRight /></button></div>}</div></div></div><SiteFooter /></main>
}

export function CourseDetailPage({ course, relatedCourses, modules, reviews, reviewCount, reviewAverage, existingReview, canReview, enrollmentState, paymentRequestState }: {
  course: Course
  relatedCourses: Course[]
  modules: PublicModule[]
  reviews: { id: string; rating: number; comment: string; createdAt: string; name: string }[]
  reviewCount: number
  reviewAverage: number
  existingReview: { rating: number; comment: string } | null
  canReview: boolean
  enrollmentState: 'logged-out' | 'not-enrolled' | 'enrolled'
  paymentRequestState: {
    status: 'pending' | 'failed'
    verificationDueAt: string
    overdue: boolean
  } | null
}) {
  const [activeTab, setActiveTab] = useState('Overview')
  const [senderPhone, setSenderPhone] = useState('')
  const [paymentError, setPaymentError] = useState('')
  const [submittingPayment, setSubmittingPayment] = useState(false)
  const [submittingEnrollment, setSubmittingEnrollment] = useState(false)
  const router = useRouter()
  const learningOutcomes = course.learningOutcomes ?? DEFAULT_COURSE_LEARNING_OUTCOMES
  const includedItems = course.includedItems ?? DEFAULT_COURSE_INCLUDED_ITEMS
  const displayedIncludedItems = course.includedItems === undefined
    ? [
        `${course.lessons} on-demand ${course.lessons === 1 ? 'lesson' : 'lessons'}`,
        `${course.hours} hours of content`,
        ...includedItems,
      ]
    : includedItems
  const certificateIncluded = includedItems.some((item) =>
    /\bcertificate\b/i.test(item) && !/\b(no|not|without)\b/i.test(item),
  )
  const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPaymentError('')
    setSubmittingPayment(true)
    try {
      const response = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: course.slug, senderPhone }),
      })
      const result: { error?: string } = await response.json()
      if (!response.ok) {
        setPaymentError(result.error ?? 'Could not submit your payment.')
        return
      }
      setSenderPhone('')
      toast.success('Payment submitted. Access will be enabled after admin verification.')
      router.refresh()
    } catch {
      setPaymentError('Could not submit your payment. Please try again.')
    } finally {
      setSubmittingPayment(false)
    }
  }
  const enroll = async () => {
    if (submittingEnrollment) return
    if (enrollmentState === 'enrolled') {
      router.push(`/classroom/${course.slug}`)
      return
    }
    if (enrollmentState === 'logged-out') {
      router.push(`/login?callbackUrl=${encodeURIComponent(`/courses/${course.slug}`)}`)
      return
    }
    if (course.price === 0) {
      setSubmittingEnrollment(true)
      try {
        const response = await fetch('/api/enrollments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: course.slug }),
        })
        const result: { error?: string } = await response.json()
        if (!response.ok) throw new Error(result.error ?? 'Could not enroll in this course.')
        toast.success('You are enrolled in this course.')
        router.push(`/classroom/${course.slug}`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not enroll in this course.')
      } finally {
        setSubmittingEnrollment(false)
      }
    }
  }
  return <main className="inner-page"><div className="page-wrap"><div className="breadcrumbs"><Link href="/courses">Courses</Link><span>/</span><span>{course.category}</span><span>/</span><b>{course.title}</b></div><section className="detail-hero"><div className="detail-cover" style={{ backgroundImage: `linear-gradient(90deg, rgba(15,20,55,.7), rgba(15,20,55,.02)), url("${course.image}")` }}><span className="course-tag">{course.level} course</span><h1>{course.title}</h1><p>A practical path toward clear, confident, real-life English.</p><button className="play-round" aria-label="Preview course" onClick={() => toast('Course preview is ready to play')}><Play fill="currentColor" /></button></div><div className="detail-main"><span className="eyebrow">{course.category}</span><h1>{course.title}</h1><p className="detail-description">{course.description}</p><div className="detail-ratings"><span className="rating"><Star fill="currentColor" /> {course.rating}</span><span>{course.students} learners</span><span>{course.lessons} lessons</span><span>{course.hours} hours</span></div><div className="detail-instructor"><span className="instructor-avatar">{course.initials}</span><div><small>Your instructor</small><b>{course.instructor}</b></div><BadgeCheck /></div>{course.price === 0 || enrollmentState === 'enrolled' ? <div className="detail-actions"><button className="button button-primary button-large" onClick={enroll}>{enrollmentState === 'enrolled' ? 'Go to classroom' : 'Start learning'} <ArrowRight /></button><button className="button button-outline button-large" onClick={() => toast.success('Saved to your wishlist')}><BookOpen /> Save for later</button></div> : enrollmentState === 'logged-out' ? <div className="detail-actions"><button className="button button-primary button-large" onClick={enroll}>Enroll now · ৳{course.price} <ArrowRight /></button><button className="button button-outline button-large" onClick={() => toast.success('Saved to your wishlist')}><BookOpen /> Save for later</button></div> : <section className="course-payment-panel"><h3>Pay with bKash · ৳{course.price}</h3>{bkashReceiver ? <><p>Send the course fee to bKash number <strong className="bkash-receiver-number">{bkashReceiver}</strong>. Enter the bKash number you paid from. Admin will verify the payment using that number. Course access starts only after verification.</p>{paymentRequestState?.status === 'pending' ? <div className="payment-pending-note" role="status"><b>{paymentRequestState.overdue ? 'Verification is overdue' : 'Payment verification pending'}</b><span>{paymentRequestState.overdue ? 'Your request is still in the admin queue. Access remains locked until approval.' : 'An admin will review your payment within 72 hours. Access remains locked until approval.'}</span><small>Review by {paymentRequestState.verificationDueAt.slice(0, 16).replace('T', ' ')} UTC</small></div> : <>{paymentRequestState?.status === 'failed' && <p className="payment-rejected-note">The previous payment request was not approved. Check the bKash number you paid from and submit a new request.</p>}<form className="course-payment-form" onSubmit={submitPayment}><label htmlFor="bkash-sender-phone">Your bKash number used to pay<input id="bkash-sender-phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={32} value={senderPhone} onChange={(event) => setSenderPhone(event.target.value)} placeholder="01XXXXXXXXX" /></label>{paymentError && <p className="form-error" role="alert">{paymentError}</p>}<button className="button button-primary button-large" disabled={submittingPayment}>{submittingPayment ? 'Submitting…' : 'Submit payment for verification'} <ArrowRight /></button></form></>}</> : <p className="payment-rejected-note">Payment details are temporarily unavailable. Please contact support before making a payment.</p>}</section>}<div className="detail-guarantee"><Check /> Lifetime access {certificateIncluded && <><Check /> Certificate included</>} <Check /> Learn at your pace</div></div></section>
    <div className="detail-content-grid">
      <div className="detail-content-main">
        <div className="detail-tabs" role="tablist" aria-label="Course details">
          {['Overview', 'Curriculum', 'Reviews', 'FAQs'].map((tab) => <button key={tab} role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab}</button>)}
        </div>
        {activeTab === 'Overview' && <section className="detail-tab-content"><h2>About this course</h2><p>{course.description}</p>{learningOutcomes.length > 0 && <><h3>What you&apos;ll learn</h3><ul className="learn-list">{learningOutcomes.map((item, index) => <li key={`${index}-${item}`}><Check /> {item}</li>)}</ul></>}</section>}
        {activeTab === 'Curriculum' && <section className="detail-tab-content"><h2>Course curriculum</h2><p>{course.lessons} lessons · {course.hours} hours of guided learning</p>        <CurriculumPreview modules={modules} enrolled={enrollmentState === 'enrolled'} /></section>}
        {activeTab === 'Reviews' && <ReviewSection courseSlug={course.slug} reviews={reviews} reviewCount={reviewCount} reviewAverage={reviewAverage} existingReview={existingReview} canReview={canReview} enrollmentState={enrollmentState} />}
        {activeTab === 'FAQs' && <section className="detail-tab-content"><h2>Frequently asked questions</h2>{['Can I learn at my own pace?', 'Will I receive a certificate?', 'Do I need any prior experience?'].map((question, index) => <details className="faq-item" key={question}><summary>{question}<ChevronDown /></summary><p>{index === 0 ? 'Absolutely. Your progress is saved as you go, so you can learn whenever it works for you.' : index === 1 ? (certificateIncluded ? 'Yes, you’ll receive a certificate of completion when you finish the course.' : 'This course does not include a certificate.') : 'Each course is designed for the level shown on its course page.'}</p></details>)}</section>}
      </div>
      <aside className="detail-aside"><h3>Included in this course</h3>{displayedIncludedItems.map((item, index) => { const Icon = getCourseInclusionIcon(item); return <p key={`${index}-${item}`}><Icon /> {item}</p> })}{relatedCourses.length > 0 && <div className="aside-related"><b>Learners also enjoyed</b>{relatedCourses.map((item) => <Link href={`/courses/${item.slug}`} key={item.slug}><span className={`related-thumb cover-${item.color}`} style={{ backgroundImage: `url("${item.image}")` }} /><span><b>{item.title}</b><small><Star fill="currentColor" /> {item.rating}</small></span><ArrowUpRight /></Link>)}</div>}</aside>
    </div>
    </div><SiteFooter /></main>
}

function getCourseInclusionIcon(item: string) {
  const normalized = item.toLowerCase()
  if (normalized.includes('on-demand') && normalized.includes('lesson')) return CirclePlay
  if (/\bhours?\b/.test(normalized)) return Clock3
  if (normalized.includes('certificate')) return BadgeCheck
  if (normalized.includes('community')) return Users
  return Check
}

function ReviewSection({ courseSlug, reviews, reviewCount, reviewAverage, existingReview, canReview, enrollmentState }: {
  courseSlug: string
  reviews: { id: string; rating: number; comment: string; createdAt: string; name: string }[]
  reviewCount: number
  reviewAverage: number
  existingReview: { rating: number; comment: string } | null
  canReview: boolean
  enrollmentState: 'logged-out' | 'not-enrolled' | 'enrolled'
}) {
  const router = useRouter()
  const [rating, setRating] = useState(existingReview?.rating ?? 5)
  const [comment, setComment] = useState(existingReview?.comment ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setRating(existingReview?.rating ?? 5)
    setComment(existingReview?.comment ?? '')
  }, [existingReview?.rating, existingReview?.comment])

  const submitReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setPending(true)
    try {
      const response = await fetch(`/api/courses/${encodeURIComponent(courseSlug)}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, comment }),
      })
      const result: { error?: string } = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not save your review.')
      toast.success(existingReview ? 'Your review was updated.' : 'Thanks for reviewing this course.')
      router.refresh()
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : 'Could not save your review.'
      setError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="detail-tab-content course-reviews">
      <div className="review-heading">
        <div><h2>Course reviews</h2><p>{reviewCount ? `${reviewCount} learner ${reviewCount === 1 ? 'review' : 'reviews'}` : 'No reviews yet'}</p></div>
        <div className="review-average"><Star fill="currentColor" /><b>{reviewCount ? reviewAverage.toFixed(1) : '—'}</b><span>out of 5</span></div>
      </div>
      {canReview ? <form className="course-review-form" onSubmit={submitReview}>
        <b>{existingReview ? 'Update your review' : 'Share your experience'}</b>
        <div className="review-rating-picker" role="radiogroup" aria-label="Your rating">
          {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} star${value === 1 ? '' : 's'}`} className={value <= rating ? 'selected' : ''} onClick={() => setRating(value)}><Star fill="currentColor" /></button>)}
        </div>
        <label htmlFor="course-review-comment">Your review<textarea id="course-review-comment" required minLength={5} maxLength={1000} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="What did you think of this course?" /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary" type="submit" disabled={pending || comment.trim().length < 5}>{pending ? 'Saving…' : existingReview ? 'Update review' : 'Submit review'}</button>
      </form> : <p className="review-access-note">{enrollmentState === 'logged-out' ? 'Sign in and enroll in this course to leave a review.' : 'Only enrolled learners with course access can leave a review.'}</p>}
      {reviews.length ? <div className="course-review-list">{reviews.map((review) => <article className="review-line" key={review.id}>
        <span className="instructor-avatar">{reviewInitials(review.name)}</span>
        <div><div className="review-author-line"><b>{review.name}</b><time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString()}</time></div><span className="testimonial-stars" aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span><p>{review.comment}</p></div>
      </article>)}</div> : <p className="review-empty">Be the first learner to review this course.</p>}
    </section>
  )
}

function reviewInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || '?'
}

function CurriculumPreview({ modules, enrolled }: { modules: PublicModule[]; enrolled: boolean }) {
  return <div className="curriculum-list">{modules.map((module, index) => (
    <details key={module.id} open={index === 0}>
      <summary>{module.title}<span>{module.lessons.length} lessons</span></summary>
      {module.lessons.map((lesson) => {
        const isFreePreview = lesson.isPreview
        const locked = !enrolled && !lesson.isPreview && !isFreeProvider(lesson.provider)
        return <p key={lesson.id}>{locked ? <LockKeyhole /> : <Play />} {lesson.title}<span>{isFreePreview ? 'Free preview' : locked ? 'Locked' : lesson.durationMin ? `${lesson.durationMin} min` : 'Lesson'}</span></p>
      })}
    </details>
  ))}</div>
}

export function AboutPage() {
  return <main className="inner-page"><div className="page-wrap"><section className="about-hero"><div><span className="eyebrow">A little more about us</span><h1>English is more than words.<br /><span>It&apos;s possibility.</span></h1><p>We make thoughtful, practical learning for people ready to feel more at home in English—and more open to what comes next.</p><Link href="/courses" className="button button-primary button-large">Meet your next course <ArrowRight /></Link></div><div className="about-photo" role="img" aria-label="A small group of learners practicing together"><span className="photo-caption"><Users /> 24,000+ learners and counting</span></div></section><section className="about-values"><div className="section-heading"><div><span className="eyebrow">What we believe</span><h2>Progress should feel <span>human.</span></h2></div></div><div className="value-grid">{[['01', 'Start where you are', 'Every learner has a different story. Your path should meet you where you are today.'], ['02', 'Practice real life', 'Learning should help outside the lesson, in the conversations that matter to you.'], ['03', 'Keep the joy in it', 'Curiosity and confidence grow together. The process should feel good, too.']].map(([n, title, body]) => <article className="value-card" key={n}><span>{n}</span><h3>{title}</h3><p>{body}</p></article>)}</div></section><section className="about-quote"><span className="quote-mark">“</span><blockquote>We believe everyone deserves to feel heard, understood, and confident—wherever English takes them.</blockquote><span>— The LearnHub team</span></section></div><SiteFooter /></main>
}

export function ContactPage() {
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); event.currentTarget.reset(); toast.success('Thanks for reaching out. We’ll be in touch soon.') }
  return <main className="inner-page"><div className="page-wrap contact-layout"><div className="contact-copy"><span className="eyebrow">We&apos;re here for you</span><h1>Let&apos;s make<br /><span>something click.</span></h1><p>Questions about a course, your learning plan, or just want to say hello? Our team is happy to help.</p><div className="contact-option"><span><Mail /></span><div><b>Send us a note</b><small>hello@learnhub.com</small></div></div><div className="contact-option"><span><MessageCircle /></span><div><b>We&apos;re around</b><small>Monday–Friday, 9am–5pm ET</small></div></div><div className="contact-note"><Sparkles /><p>Most messages get a personal reply within one business day.</p></div></div><form className="contact-form" onSubmit={submit}><h2>Send a message</h2><p>We&apos;d love to hear from you.</p><div className="form-row"><label>Your name<input name="name" required placeholder="Alex Morgan" /></label><label>Email address<input name="email" type="email" required placeholder="alex@example.com" /></label></div><label>What can we help with?<select name="topic" defaultValue=""><option value="" disabled>Select a topic</option><option>Choosing a course</option><option>My learning account</option><option>Partnerships</option><option>Something else</option></select></label><label>Your message<textarea name="message" required rows={5} placeholder="Tell us a little about what you need..." /></label><button className="button button-primary button-large" type="submit">Send message <ArrowRight /></button><small className="form-privacy"><LockKeyhole /> Your details stay private. We never share your information.</small></form></div><SiteFooter /></main>
}

export function AuthPage({ mode, callbackUrl, audience = 'student', resetToken, verificationToken, passwordResetSuccess }: {
  mode: 'login' | 'register' | 'forgot-password' | 'reset-password' | 'verify-email'
  callbackUrl?: string
  audience?: 'student' | 'admin'
  resetToken?: string
  verificationToken?: string
  passwordResetSuccess?: boolean
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState('')
  const [resendEmail, setResendEmail] = useState('')
  const [resendPending, setResendPending] = useState(false)
  const [resendError, setResendError] = useState('')
  const [resendMessage, setResendMessage] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)
  const [resetEmail, setResetEmail] = useState('')
  const [resetOtpRequested, setResetOtpRequested] = useState(false)
  const [resetGrantToken, setResetGrantToken] = useState('')

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setTimeout(() => setResendCooldown((seconds) => seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendCooldown])

  useEffect(() => {
    if (mode === 'login' && passwordResetSuccess) {
      toast.success('Your password has been reset. Please log in.')
      router.replace('/login')
    }
  }, [mode, passwordResetSuccess, router])

  const title = audience === 'admin'
    ? 'Admin sign in.'
    : mode === 'login'
      ? 'Welcome back.'
      : mode === 'register'
        ? 'Your next chapter starts here.'
        : mode === 'reset-password'
          ? 'Choose a new password.'
          : mode === 'verify-email'
            ? 'Verify your email.'
            : resetGrantToken
              ? 'Choose a new password.'
            : 'Let’s get you back in.'
  const subtitle = audience === 'admin'
    ? 'Sign in to manage LearnHub.'
    : mode === 'login'
      ? 'Pick up right where you left off.'
      : mode === 'register'
        ? 'Create your free account and find your voice.'
        : mode === 'reset-password'
          ? 'Choose a new password for your LearnHub account.'
          : mode === 'verify-email'
            ? 'Confirm your email address to activate your LearnHub account.'
            : resetOtpRequested
              ? resetGrantToken
                ? 'Your code is verified. Now choose a new password.'
                : `Enter the 6-digit code sent to ${resetEmail}. It expires in 5 minutes.`
              : 'Enter your email and we’ll send a 6-digit reset code.'

  const submitForgotPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setFormError('')
    const form = event.currentTarget
    const email = String(new FormData(form).get('email') ?? '')

    try {
      const response = await fetch('/api/auth/password/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const result: { error?: string; message?: string } = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not process the password reset request.')
      setResetEmail(email.trim().toLowerCase())
      setResetOtpRequested(true)
      toast.success(result.message ?? 'If that email belongs to a student account, a 6-digit code is on its way.')
      form.reset()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not process the password reset request.'
      setFormError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  const resendPasswordResetOtp = async () => {
    setPending(true)
    setFormError('')

    try {
      const response = await fetch('/api/auth/password/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail }),
      })
      const result: { error?: string; message?: string } = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not send another reset code.')
      toast.success(result.message ?? 'If that email belongs to a student account, a 6-digit code is on its way.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not send another reset code.'
      setFormError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  const validatePasswordPair = (password: string, confirmPassword: string) => {
    if (password !== confirmPassword) return 'The passwords do not match.'
    if (new TextEncoder().encode(password).length > 72) return 'Password must be no more than 72 UTF-8 bytes.'
    return ''
  }

  const submitPasswordResetOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setFormError('')
    const formData = new FormData(event.currentTarget)
    const otp = String(formData.get('otp') ?? '')

    try {
      const response = await fetch('/api/auth/password/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail, otp }),
      })
      const result: { error?: string; resetToken?: string } = await response.json()
      if (!response.ok || !result.resetToken) throw new Error(result.error ?? 'Could not verify the code. Request a new one and try again.')
      setResetGrantToken(result.resetToken)
      toast.success('Code verified. You can now choose a new password.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not verify the code. Request a new one and try again.'
      setFormError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  const submitEmailVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setFormError('')

    try {
      const response = await fetch('/api/auth/email/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: verificationToken }),
      })
      const result: { error?: string } = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not verify this email. Please try again.')
      toast.success('Email verified. You can now log in.')
      router.replace('/login')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not verify this email. Please try again.'
      setFormError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  const submitResendVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setResendPending(true)
    setResendError('')
    setResendMessage('')
    const email = String(new FormData(event.currentTarget).get('email') ?? '')

    try {
      const response = await fetch('/api/auth/email/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const result: { error?: string; message?: string } = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not process the verification request. Please try again.')
      const message = result.message ?? 'If an unverified LearnHub account exists for that email, a new verification link will be sent.'
      setResendEmail(email.trim().toLowerCase())
      setResendMessage(message)
      setResendCooldown(60)
      toast.success(message)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not process the verification request. Please try again.'
      setResendError(message)
      toast.error(message)
    } finally {
      setResendPending(false)
    }
  }

  const submitPasswordReset = async (event: FormEvent<HTMLFormElement>, token: string | undefined) => {
    event.preventDefault()
    setPending(true)
    setFormError('')
    const formData = new FormData(event.currentTarget)
    const password = String(formData.get('password') ?? '')
    const confirmPassword = String(formData.get('confirmPassword') ?? '')
    const validationError = validatePasswordPair(password, confirmPassword)

    if (validationError) {
      setFormError(validationError)
      toast.error(validationError)
      setPending(false)
      return
    }

    try {
      const response = await fetch('/api/auth/password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password, confirmPassword }),
      })
      const result: { error?: string } = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not reset password. Please try again.')
      router.replace('/login?passwordReset=success')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not reset password. Please try again.'
      setFormError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-panel">
        <div className="auth-brand"><Brand /></div>
        <div className="auth-form-wrap">
          <Link href="/" className="back-link"><ArrowLeft /> Back to home</Link>
          <span className="eyebrow">{audience === 'admin' ? 'Administration' : 'Your learning space'}</span>
          <h1>{title}</h1>
          <p className="auth-subtitle">{subtitle}</p>
          {mode === 'forgot-password' ? (
            resetOtpRequested && resetGrantToken ? (
              <form key={`forgot-reset-${resetGrantToken}`} className="auth-form" onSubmit={(event) => void submitPasswordReset(event, resetGrantToken)}>
                <label>New password<input required type="password" name="password" autoComplete="off" minLength={8} maxLength={128} defaultValue="" placeholder="At least 8 characters" /></label>
                <label>Confirm new password<input required type="password" name="confirmPassword" autoComplete="off" minLength={8} maxLength={128} defaultValue="" placeholder="Re-enter your password" /></label>
                {formError && <p className="auth-subtitle" role="alert" aria-live="polite">{formError}</p>}
                <button className="button button-primary button-large" type="submit" disabled={pending}>{pending ? 'Updating…' : 'Set new password'} <ArrowRight /></button>
                <button className="forgot-link" type="button" disabled={pending} onClick={() => { setResetOtpRequested(false); setResetEmail(''); setResetGrantToken(''); setFormError('') }}>Use a different email</button>
              </form>
            ) : resetOtpRequested ? (
              <form className="auth-form" onSubmit={submitPasswordResetOtp}>
                <label>6-digit code<input required name="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} placeholder="Enter your code" /></label>
                {formError && <p className="auth-subtitle" role="alert" aria-live="polite">{formError}</p>}
                <button className="button button-primary button-large" type="submit" disabled={pending}>{pending ? 'Verifying…' : 'Verify code'} <ArrowRight /></button>
                <button className="forgot-link" type="button" disabled={pending} onClick={() => void resendPasswordResetOtp()}>{pending ? 'Sending…' : 'Resend code'}</button>
                <button className="forgot-link" type="button" disabled={pending} onClick={() => { setResetOtpRequested(false); setResetEmail(''); setResetGrantToken(''); setFormError('') }}>Use a different email</button>
              </form>
            ) : (
              <form className="auth-form" onSubmit={submitForgotPassword}>
                <label>Email address<input required type="email" name="email" autoComplete="email" maxLength={254} placeholder="you@example.com" /></label>
                {formError && <p className="auth-subtitle" role="alert" aria-live="polite">{formError}</p>}
                <button className="button button-primary button-large" type="submit" disabled={pending}>{pending ? 'Sending…' : 'Send reset code'} <ArrowRight /></button>
              </form>
            )
          ) : mode === 'verify-email' ? (
            <>
              {verificationToken ? (
                <form className="auth-form" onSubmit={submitEmailVerification}>
                  <p className="auth-subtitle">Click below to verify your email and activate your account.</p>
                  {formError && <p className="auth-subtitle" role="alert" aria-live="polite">{formError}</p>}
                  <button className="button button-primary button-large" type="submit" disabled={pending}>{pending ? 'Verifying…' : 'Verify email'} <ArrowRight /></button>
                </form>
              ) : (
                <p className="auth-subtitle">Enter the email address you registered with. If it has not been verified, we’ll send a fresh link.</p>
              )}
              <form className="auth-form" onSubmit={submitResendVerification}>
                <label>Email address<input required type="email" name="email" autoComplete="email" maxLength={254} value={resendEmail} onChange={(event) => setResendEmail(event.target.value)} placeholder="you@example.com" /></label>
                {resendError && <p className="auth-subtitle" role="alert" aria-live="polite">{resendError}</p>}
                {resendMessage && <p className="auth-subtitle" role="status" aria-live="polite">{resendMessage}</p>}
                <button className="button button-primary button-large" type="submit" disabled={resendPending || resendCooldown > 0}>
                  {resendPending ? 'Sending…' : resendCooldown > 0 ? `Try again in ${resendCooldown}s` : 'Resend verification email'} <ArrowRight />
                </button>
              </form>
            </>
          ) : mode === 'reset-password' ? (
            resetToken ? (
              <form key={`reset-${resetToken}`} className="auth-form" onSubmit={(event) => void submitPasswordReset(event, resetToken)}>
                <label>New password<input required type="password" name="password" autoComplete="off" minLength={8} maxLength={128} defaultValue="" placeholder="At least 8 characters" /></label>
                <label>Confirm new password<input required type="password" name="confirmPassword" autoComplete="off" minLength={8} maxLength={128} defaultValue="" placeholder="Re-enter your password" /></label>
                {formError && <p className="auth-subtitle" role="alert" aria-live="polite">{formError}</p>}
                <button className="button button-primary button-large" type="submit" disabled={pending}>{pending ? 'Updating…' : 'Reset password'} <ArrowRight /></button>
              </form>
            ) : (
              <p className="auth-subtitle" role="alert">This reset link is missing or invalid. <Link href="/forgot-password">Request another link</Link>.</p>
            )
          ) : (
            <AuthForm mode={mode} audience={audience} callbackUrl={callbackUrl} />
          )}
          <div className="auth-switch">
            {audience === 'admin' ? <Link href="/login">Student login</Link>
              : mode === 'login' ? <>New to LearnHub? <Link href="/register">Create an account</Link></>
                : mode === 'register' ? <>Already learning with us? <Link href="/login">Log in</Link></>
                  : mode === 'reset-password' || mode === 'verify-email' ? <Link href="/login">Back to login</Link>
                    : <>Remembered your password? <Link href="/login">Back to login</Link></>}
          </div>
          <div className="auth-demo-note"><Sparkles /> Your account details are protected.</div>
        </div>
        <footer className="auth-foot">© 2025 LearnHub · <Link href="/contact">Need help?</Link></footer>
      </div>
      <div className="auth-art" style={{ backgroundImage: 'url(/learnhub-hero.png)' }}>
        <div className="auth-art-overlay">
          <span className="eyebrow">A little practice goes a long way</span>
          <h2>Small steps.<br /><span>Big confidence.</span></h2>
          <p>Join learners around the world building a more confident English, one real-life lesson at a time.</p>
          <div className="auth-art-rating"><Star fill="currentColor" /><b>4.9 out of 5</b><span>from happy learners</span></div>
        </div>
      </div>
    </main>
  )
}

export function NotFoundPage() {
  return <main className="not-found"><span className="eyebrow">Lost in translation?</span><h1>This page took<br /><span>another route.</span></h1><p>Let&apos;s get you back to learning.</p><Link href="/" className="button button-primary button-large">Back to home <ArrowRight /></Link></main>
}

export function SiteFooter() {
  const [settings, setSettings] = useState(DEFAULT_FOOTER_SETTINGS)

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
        const parsed = parseFooterSettings(body)
        if (active) setSettings(parsed)
      } catch (error) {
        console.error('Could not load footer settings.', error)
      }
    })()
    return () => { active = false }
  }, [])

  const socialLinks = [
    { name: 'YouTube', url: settings.youtubeUrl },
    { name: 'Facebook', url: settings.facebookUrl },
  ]

  return <footer className="site-footer"><div className="page-wrap footer-inner"><div className="footer-brand"><Brand /><p>{settings.brandDescription}</p><div className="footer-social">{socialLinks.map(({ name, url }) => url
    ? <a key={name} href={url} aria-label={name} target="_blank" rel="noopener noreferrer"><SocialGlyph name={name} /></a>
    : <span key={name} aria-label={`${name} link not set`}><SocialGlyph name={name} /></span>)}</div></div><div className="footer-column"><b>{settings.exploreHeading}</b><Link href="/courses">{settings.exploreCourses}</Link><Link href="/courses">{settings.explorePaths}</Link><Link href="/about">{settings.exploreApproach}</Link></div><div className="footer-column"><b>{settings.learnhubHeading}</b><Link href="/about">{settings.learnhubAbout}</Link><Link href="/contact">{settings.learnhubContact}</Link><Link href="/dashboard">{settings.learnhubLearning}</Link></div><div className="footer-newsletter"><b>{settings.newsletterHeading}</b><p>{settings.newsletterDescription}</p><form onSubmit={(event) => { event.preventDefault(); toast.success('You’re on the list!') }}><input aria-label="Email for newsletter" type="email" required placeholder={settings.newsletterPlaceholder} /><button aria-label="Subscribe"><ArrowRight /></button></form><small>{settings.newsletterNote}</small></div></div><div className="page-wrap footer-bottom"><span>{settings.copyright}</span><span>{settings.bottomMessage}</span><div><Link href="/contact">{settings.privacyLabel}</Link><Link href="/contact">{settings.termsLabel}</Link></div></div></footer>
}

function SocialGlyph({ name }: { name: string }) {
  if (name === 'YouTube') return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8ZM9.7 15.4V8.6l6 3.4-6 3.4Z" /></svg>
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V10H7.3v3h2.8v8h3.4Z" /></svg>
}
