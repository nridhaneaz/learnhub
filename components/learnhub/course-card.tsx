import Link from 'next/link'
import { ArrowUpRight, Clock3, Star, Users } from 'lucide-react'
import type { Course } from './data'

export function CourseCard({ course, compact = false }: { course: Course; compact?: boolean }) {
  return (
    <article className={`course-card ${compact ? 'course-card-compact' : ''}`}>
      <Link href={`/courses/${course.slug}`} className={`course-cover cover-${course.color}`} style={{ backgroundImage: `url("${course.image}")` }} aria-label={`View ${course.title}`}>
        <span className="course-tag">{course.price === 0 ? 'Free' : `৳${Math.round(course.price)}`}</span>
        <span className="cover-open" aria-hidden="true"><ArrowUpRight /></span>
      </Link>
      <div className="course-card-body">
        <div className="course-meta-top"><span>{course.category}</span><span className="level-pill">{course.level}</span></div>
        <Link href={`/courses/${course.slug}`} className="course-title">{course.title}</Link>
        <div className="course-instructor">with {course.instructor}</div>
        <div className="course-card-stats"><span className="rating"><Star fill="currentColor" /> {course.rating}</span><span><Users /> {course.students}</span><span><Clock3 /> {course.hours}h</span></div>
        <div className="course-card-footer"><span className="course-price">{course.price === 0 ? 'Free' : `৳${Math.round(course.price)}`} {course.price > 0 && <del>৳{Math.round(course.originalPrice)}</del>}</span><Link href={course.price === 0 ? `/classroom/${course.slug}` : `/courses/${course.slug}`} className="text-action">{course.price === 0 ? 'Start learning' : 'Enroll'} <ArrowUpRight /></Link></div>
      </div>
    </article>
  )
}
