'use client'

import Link from 'next/link'
import { ChangeEvent, FormEvent, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ArrowDown, ArrowRight, ArrowUp, FileText, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react'
import type { AdminCategory, AdminCourse, AdminEnrollment, AdminExam, AdminLesson, AdminModule } from './managed-portals'
import { DEFAULT_COURSE_INCLUDED_ITEMS, DEFAULT_COURSE_LEARNING_OUTCOMES } from './data'
import { MAX_IMAGE_UPLOAD_BYTES, SUPPORTED_IMAGE_TYPES } from '@/lib/image-validation'
import { adminRoutes } from '@/lib/routes'
import { isFreeProvider, isHlsProvider, VIDEO_PROVIDERS, VIDEO_PROVIDER_LABELS, type VideoProvider } from '@/lib/video-providers'
import { AdminHlsVideoInfo } from './admin-hls-video-info'

export type AdminCourseWorkspaceData = {
  course: AdminCourse | null
  categories: AdminCategory[]
  existingSlugs: string[]
  modules: AdminModule[]
  lessons: AdminLesson[]
  enrollments: AdminEnrollment[]
}

type LessonProvider = VideoProvider
type CourseValues = {
  title: string
  slug: string
  category: string
  level: string
  instructor: string
  price: string
  image: string
  description: string
  learningOutcomes: string
  includedItems: string
  published: boolean
}

function getDefaultCourseIncludedItems(course: AdminCourse) {
  const lessonLabel = course._count.lessons === 1 ? 'lesson' : 'lessons'
  return [
    `${course._count.lessons} on-demand ${lessonLabel}`,
    `${course.hours} hours of content`,
    ...DEFAULT_COURSE_INCLUDED_ITEMS,
  ].join('\n')
}

export function AdminCoursesList({ courses }: { courses: AdminCourse[] }) {
  const router = useRouter()
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all')
  const [pendingCourseId, setPendingCourseId] = useState('')
  const filteredCourses = courses.filter((course) =>
    priceFilter === 'all' || (priceFilter === 'free' ? course.price === 0 : course.price > 0),
  )

  const deleteCourse = async (course: AdminCourse) => {
    if (course._count.enrollments || course._count.payments) return
    if (!window.confirm(`Permanently delete "${course.title}" and all its modules and lessons?`)) return

    setPendingCourseId(course.id)
    try {
      await adminRequest('courses', 'DELETE', { id: course.id })
      toast.success('Course deleted.')
      router.refresh()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not delete the course.'))
    } finally {
      setPendingCourseId('')
    }
  }

  return (
    <>
      <div className="filter-chips" role="tablist" aria-label="Filter courses by price">
        {(['all', 'free', 'paid'] as const).map((filter) => <button key={filter} type="button" role="tab" aria-selected={priceFilter === filter} className={priceFilter === filter ? 'active' : ''} onClick={() => setPriceFilter(filter)}>{filter === 'all' ? 'All' : filter === 'free' ? 'Free' : 'Paid'}</button>)}
      </div>
      <section className="portal-card data-table-card">
        <div className="table-heading">
          <div><b>Courses</b><span>{filteredCourses.length} of {courses.length} records</span></div>
          <Link href={adminRoutes.course('new')} className="button button-primary"><Plus /> New course</Link>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Title</th><th>Category</th><th>Level</th><th>Price (BDT)</th><th>Lessons</th><th>Students</th><th>Status</th><th /></tr></thead>
            <tbody>
            {filteredCourses.map((course) => (
              <tr key={course.id}>
                <td><Link href={adminRoutes.course(course.id)} className="text-action">{course.title}</Link></td>
                <td>{course.category}</td>
                <td>{course.level}</td>
                <td><span className="status-pill">{course.price === 0 ? 'Free' : `Paid ৳${course.price}`}</span></td>
                <td>{course._count.lessons}</td>
                <td>{course._count.enrollments}</td>
                <td><span className="status-pill">{course.published ? 'Published' : 'Draft'}</span></td>
                <td className="table-actions">
                  <Link href={adminRoutes.course(course.id)} className="button button-outline">Open <ArrowRight /></Link>
                  <button
                    className="button button-outline course-delete-button"
                    type="button"
                    disabled={Boolean(pendingCourseId) || Boolean(course._count.enrollments || course._count.payments)}
                    aria-label={`Delete course ${course.title}`}
                    title={course._count.enrollments || course._count.payments ? 'Cannot delete a course with enrollments or payment records.' : 'Delete course'}
                    onClick={() => void deleteCourse(course)}
                  ><Trash2 /> Delete</button>
                </td>
              </tr>
            ))}
            </tbody>
          </table>
          {!filteredCourses.length && <div className="table-empty">{courses.length ? 'No courses match this filter.' : 'No courses yet. Create your first course to get started.'}</div>}
        </div>
      </section>
    </>
  )
}

export function AdminLessonsOverview({ lessons }: { lessons: AdminLesson[] }) {
  const [query, setQuery] = useState('')
  const filtered = lessons.filter((lesson) =>
    `${lesson.title} ${lesson.courseTitle} ${lesson.id} ${lesson.provider}`.toLowerCase().includes(query.toLowerCase()),
  )

  return (
    <>
      <div className="admin-table-tools">
        <label className="search-field"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search lessons..." aria-label="Search lessons" /></label>
      </div>
      <section className="portal-card data-table-card">
        <div className="table-heading"><div><b>All lessons</b><span>{filtered.length} of {lessons.length}</span></div></div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Course</th><th>Module</th><th>Position</th><th>Lesson</th><th>Provider</th><th>Access</th><th>Video</th><th /></tr></thead>
            <tbody>
              {filtered.map((lesson) => (
                <tr key={lesson.id}>
                  <td>{lesson.courseTitle}</td>
                  <td>{lesson.moduleTitle}</td>
                  <td>{lesson.position}</td>
                  <td>{lesson.title}</td>
                  <td>{VIDEO_PROVIDER_LABELS[lesson.provider]}</td>
                  <td>{lesson.isPreview ? 'Free preview' : 'Enrolled students'}</td>
                  <td>{isHlsProvider(lesson.provider)
                    ? <AdminHlsVideoInfo lessonId={lesson.id} videoReady={lesson.videoReady} />
                    : <span className="status-pill">{lesson.videoReady ? 'Video ready' : 'No video yet'}</span>}</td>
                  <td><Link href={adminRoutes.course(lesson.courseId)} className="button button-outline">Open course <ArrowRight /></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && <div className="table-empty">No matching lessons.</div>}
        </div>
      </section>
    </>
  )
}

export function AdminCourseWorkspace({ workspace }: { workspace: AdminCourseWorkspaceData }) {
  const [section, setSection] = useState<'details' | 'lessons' | 'students'>('details')
  const course = workspace.course
  const selectSection = (nextSection: 'details' | 'lessons' | 'students') => {
    if (!course && nextSection !== 'details') {
      toast('Save the course first to manage its lessons and students.')
      return
    }
    setSection(nextSection)
  }

  return (
    <>
      <div className="filter-chips" aria-label="Course sections">
        <button type="button" className={section === 'details' ? 'active' : ''} onClick={() => selectSection('details')}>Details</button>
        <button type="button" className={section === 'lessons' ? 'active' : ''} aria-disabled={!course} title={!course ? 'Save the course first' : undefined} onClick={() => selectSection('lessons')}>Lessons</button>
        <button type="button" className={section === 'students' ? 'active' : ''} aria-disabled={!course} title={!course ? 'Save the course first' : undefined} onClick={() => selectSection('students')}>Students</button>
      </div>
      {section === 'details' && <CourseDetailsForm workspace={workspace} onManageModules={() => setSection('lessons')} />}
      {section === 'lessons' && course && <CourseLessonsSection courseId={course.id} coursePrice={course.price} modules={workspace.modules} lessons={workspace.lessons} />}
      {section === 'students' && course && <CourseStudentsSection courseId={course.id} enrollments={workspace.enrollments} />}
    </>
  )
}

function CourseDetailsForm({ workspace, onManageModules }: { workspace: AdminCourseWorkspaceData; onManageModules: () => void }) {
  const router = useRouter()
  const course = workspace.course
  const isCreating = !course
  const [values, setValues] = useState<CourseValues>(() => ({
    title: course?.title ?? '',
    slug: course?.slug ?? '',
    category: course?.category ?? workspace.categories[0]?.name ?? '',
    level: course?.level ?? 'Beginner',
    instructor: course?.instructor ?? '',
    price: String(course?.price ?? 0),
    image: course?.image ?? '',
    description: course?.description ?? '',
    learningOutcomes: course
      ? course.learningOutcomes ?? DEFAULT_COURSE_LEARNING_OUTCOMES.join('\n')
      : '',
    includedItems: course
      ? course.includedItems === null || course.includedItems === DEFAULT_COURSE_INCLUDED_ITEMS.join('\n')
        ? getDefaultCourseIncludedItems(course)
        : course.includedItems
      : '',
    published: course?.published ?? false,
  }))
  const [slugEdited, setSlugEdited] = useState(Boolean(course))
  const [categories, setCategories] = useState(workspace.categories.map((category) => category.name))
  const [newCategory, setNewCategory] = useState('')
  const [pending, setPending] = useState(false)
  const [imageFile, setImageFile] = useState<File | null>(null)

  const chooseCourseImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    setImageFile(null)
    if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
      toast.error('Upload a JPEG, PNG, WebP, or GIF image.')
      return
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      toast.error('Course images must be 10 MB or smaller.')
      return
    }
    setImageFile(file)
  }

  const addCategory = async () => {
    const name = newCategory.trim()
    if (!name) {
      toast.error('Enter a category name.')
      return
    }
    const existingCategory = categories.find((category) => category.toLowerCase() === name.toLowerCase())
    if (existingCategory) {
      setValues((current) => ({ ...current, category: existingCategory }))
      setNewCategory('')
      toast('That category already exists and has been selected.')
      return
    }

    setPending(true)
    try {
      const result = await adminRequest('categories', 'POST', { name })
      if (!isRecord(result) || typeof result.name !== 'string') throw new Error('The category response was invalid.')
      const categoryName = result.name
      setCategories((current) => current.includes(categoryName) ? current : [...current, categoryName])
      setValues((current) => ({ ...current, category: categoryName }))
      setNewCategory('')
      toast.success('Category created.')
      router.refresh()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not create the category.'))
    } finally {
      setPending(false)
    }
  }

  const saveCourse = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const slug = slugify(values.slug)
    if (!slugPattern.test(slug)) {
      toast.error('Enter a title that can form a valid course slug.')
      return
    }
    if (isCreating && workspace.existingSlugs.some((existing) => existing.toLowerCase() === slug.toLowerCase())) {
      toast.error('That course slug is already in use.')
      return
    }

    const price = Number(values.price)
    if (!Number.isInteger(price) || price < 0) {
      toast.error('Enter a whole-number price in BDT.')
      return
    }

    const body = {
      title: values.title,
      ...(isCreating ? { slug } : {}),
      category: values.category,
      level: values.level,
      instructor: values.instructor,
      price,
      ...(isCreating ? { image: values.image } : {}),
      description: values.description,
      learningOutcomes: values.learningOutcomes,
      includedItems: values.includedItems,
      published: values.published,
    }

    setPending(true)
    try {
      const result = await adminRequest('courses', isCreating ? 'POST' : 'PATCH', isCreating ? body : { ...body, id: course.id })
      let savedCourseId = course?.id ?? ''
      if (isCreating) {
        if (!isRecord(result) || typeof result.id !== 'string') throw new Error('The course response was invalid.')
        savedCourseId = result.id
      }

      if (imageFile) {
        try {
          const image = await uploadCourseImage(savedCourseId, imageFile)
          setValues((current) => ({ ...current, image }))
          setImageFile(null)
        } catch (error) {
          toast.error(`${isCreating ? 'Course created' : 'Course details saved'}, but the image upload failed: ${errorMessage(error, 'Please select the image again and retry.')}`)
          if (isCreating) router.push(adminRoutes.course(savedCourseId))
          return
        }
      }

      if (isCreating) {
        toast.success('Course created.')
        router.push(adminRoutes.course(savedCourseId))
      } else {
        toast.success(imageFile ? 'Course details and image saved.' : 'Course details saved.')
        router.refresh()
      }
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save the course.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="portal-card section-panel">
      <div className="portal-card-heading"><div><span className="eyebrow">COURSE DETAILS</span><h2>{isCreating ? 'Create a course' : 'Edit course'}</h2></div></div>
      {course && <div className="module-pdf-tip"><FileText /><span><b>Module PDF resources</b><small>Upload an optional PDF for each module from the Lessons tab.</small></span><button className="button button-outline" type="button" onClick={onManageModules}>Manage modules <ArrowRight /></button></div>}
      <form className="admin-inline-form course-editor-form" onSubmit={saveCourse}>
        <label>Title<input required maxLength={160} value={values.title} onChange={(event) => setValues((current) => ({ ...current, title: event.target.value, slug: slugEdited ? current.slug : slugify(event.target.value) }))} /></label>
        <label>Slug<input required maxLength={160} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" readOnly={!isCreating} value={values.slug} onChange={(event) => { setSlugEdited(true); setValues((current) => ({ ...current, slug: slugify(event.target.value) })) }} /><small className="field-hint">{isCreating ? 'Generated from the title; editable before saving.' : 'The course slug cannot be changed after creation.'}</small></label>
        <div className="span-all">
          <label htmlFor="course-category">Category</label>
          <select id="course-category" required value={values.category} onChange={(event) => setValues((current) => ({ ...current, category: event.target.value }))}>
            <option value="" disabled>{categories.length ? 'Choose a category' : 'No categories yet — add one below'}</option>
            {categories.map((category) => <option key={category} value={category}>{category}</option>)}
          </select>
          <div className="admin-inline-form">
            <label>New category<input maxLength={80} value={newCategory} onChange={(event) => setNewCategory(event.target.value)} /></label>
            <button type="button" className="button button-outline" disabled={pending} onClick={() => void addCategory()}><Plus /> Add category</button>
          </div>
        </div>
        <label>Level<select required value={values.level} onChange={(event) => setValues((current) => ({ ...current, level: event.target.value }))}>
          <option>Beginner</option><option>Intermediate</option><option>Advanced</option>
          {course?.level === 'All levels' && <option>All levels</option>}
        </select></label>
        <label>Instructor<input required maxLength={120} value={values.instructor} onChange={(event) => setValues((current) => ({ ...current, instructor: event.target.value }))} /></label>
        <label>Price (BDT)<input required type="number" min="0" step="1" value={values.price} onChange={(event) => setValues((current) => ({ ...current, price: event.target.value }))} /><small className="field-hint">Set to 0 for a free course.</small></label>
        <div className="course-image-upload span-all">
          <label htmlFor="course-image-upload">Upload course image (optional)</label>
          <input id="course-image-upload" type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={pending} onChange={chooseCourseImage} />
          <small className="field-hint">JPEG, PNG, WebP, or GIF; up to 10 MB. New courses use the default image unless you upload one; existing courses keep their current image.</small>
          {imageFile && <small className="field-hint">Selected: {imageFile.name}</small>}
          {values.image && <img className="course-image-preview" src={values.image} alt="Course image preview" />}
        </div>
        <div className="span-all">
          <span className="eyebrow">PUBLISHED</span>
          <div className="filter-chips">
            <button type="button" className={!values.published ? 'active' : ''} onClick={() => setValues((current) => ({ ...current, published: false }))}>Draft</button>
            <button type="button" className={values.published ? 'active' : ''} onClick={() => setValues((current) => ({ ...current, published: true }))}>Published</button>
          </div>
        </div>
        <label className="span-all">Description<textarea required maxLength={10000} rows={4} value={values.description} onChange={(event) => setValues((current) => ({ ...current, description: event.target.value }))} /></label>
        <label className="span-all">What you&apos;ll learn (optional)<textarea maxLength={4000} rows={4} value={values.learningOutcomes} onChange={(event) => setValues((current) => ({ ...current, learningOutcomes: event.target.value }))} /><small className="field-hint">Add one learning outcome per line. Leave empty to hide this list.</small></label>
        <label className="span-all">Included in this course (optional)<textarea maxLength={4000} rows={4} value={values.includedItems} onChange={(event) => setValues((current) => ({ ...current, includedItems: event.target.value }))} /><small className="field-hint">Add, edit, or remove any item, one per line. Leave empty to hide the list.</small></label>
        <div className="course-editor-actions"><button className="button button-primary" disabled={pending}>{pending ? 'Saving…' : isCreating ? 'Create course' : 'Save details'}</button></div>
      </form>
    </section>
  )
}

function CourseLessonsSection({ courseId, coursePrice, modules, lessons }: { courseId: string; coursePrice: number; modules: AdminModule[]; lessons: AdminLesson[] }) {
  const router = useRouter()
  const [editingLessonId, setEditingLessonId] = useState('')
  const [editingModuleId, setEditingModuleId] = useState('')
  const [pendingModuleId, setPendingModuleId] = useState('')

  const moveModule = async (module: AdminModule, position: number) => {
    setPendingModuleId(module.id)
    try {
      await adminRequest('modules', 'PATCH', { id: module.id, position })
      toast.success('Module order updated.')
      router.refresh()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not reorder the module.'))
    } finally {
      setPendingModuleId('')
    }
  }

  return (
    <>
      <section className="portal-card section-panel">
        <div className="portal-card-heading"><div><span className="eyebrow">COURSE CURRICULUM</span><h2>Modules</h2></div></div>
        <AddModuleForm courseId={courseId} nextPosition={modules.length + 1} onCreated={() => router.refresh()} />
        {!modules.length && <div className="table-empty">Create a module first, then add its lessons.</div>}
      </section>
      {modules.map((module, moduleIndex) => {
        const moduleLessons = lessons.filter((lesson) => lesson.moduleId === module.id)
        return (
          <section className="portal-card section-panel" key={module.id}>
            <div className="portal-card-heading">
              <div><span className="eyebrow">MODULE {module.position} · {moduleLessons.length} LESSONS</span><h2>{module.title}</h2></div>
              <div className="module-actions">
                <button className="more-button" type="button" aria-label={`Move ${module.title} up`} title="Move up" disabled={moduleIndex === 0 || pendingModuleId === module.id} onClick={() => void moveModule(module, module.position - 1)}><ArrowUp /></button>
                <button className="more-button" type="button" aria-label={`Move ${module.title} down`} title="Move down" disabled={moduleIndex === modules.length - 1 || pendingModuleId === module.id} onClick={() => void moveModule(module, module.position + 1)}><ArrowDown /></button>
                <button className="more-button" type="button" aria-label={`Rename ${module.title}`} title="Rename module" onClick={() => setEditingModuleId(editingModuleId === module.id ? '' : module.id)}><Pencil /></button>
                <DeleteModuleButton module={module} onDeleted={() => router.refresh()} />
              </div>
            </div>
            {editingModuleId === module.id && <EditModuleForm module={module} onSaved={() => { setEditingModuleId(''); router.refresh() }} onCancel={() => setEditingModuleId('')} />}
            <ModulePdfResource module={module} onUpdated={() => router.refresh()} />
            <ModuleExamEditor module={module} onUpdated={() => router.refresh()} />
            <AddLessonForm courseId={courseId} coursePrice={coursePrice} moduleId={module.id} nextPosition={lessons.length + 1} onCreated={() => router.refresh()} />
            <div className="table-scroll">
              <table>
                <thead><tr><th>Position</th><th>Lesson</th><th>Duration</th><th>Provider</th><th>Access</th><th>Video</th><th>Actions</th></tr></thead>
                <tbody>
                  {moduleLessons.map((lesson) => (
                    <tr key={lesson.id}>
                      <td>{lesson.position}</td>
                      <td>{lesson.title}</td>
                      <td>{lesson.durationMin == null ? '—' : `${lesson.durationMin} min`}</td>
                      <td>{VIDEO_PROVIDER_LABELS[lesson.provider]}</td>
                      <td>{lesson.isPreview ? 'Free preview' : 'Enrolled students'}</td>
                      <td>{isHlsProvider(lesson.provider)
                        ? <AdminHlsVideoInfo lessonId={lesson.id} videoReady={lesson.videoReady} />
                        : <span className="status-pill">{lesson.videoReady ? 'Video ready' : 'No video yet'}</span>}</td>
                      <td className="lesson-actions">
                        <button className="more-button" type="button" aria-label={`Edit ${lesson.title}`} onClick={() => setEditingLessonId(editingLessonId === lesson.id ? '' : lesson.id)}><Pencil /></button>
                        <DeleteLessonButton lesson={lesson} onDeleted={() => router.refresh()} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!moduleLessons.length && <div className="table-empty">No lessons in this module yet.</div>}
            </div>
            {moduleLessons.filter((lesson) => lesson.id === editingLessonId).map((lesson) => (
              <EditLessonForm key={lesson.id} lesson={lesson} modules={modules} onSaved={() => { setEditingLessonId(''); router.refresh() }} onCancel={() => setEditingLessonId('')} />
            ))}
          </section>
        )
      })}
    </>
  )
}

function AddModuleForm({ courseId, nextPosition, onCreated }: { courseId: string; nextPosition: number; onCreated: () => void }) {
  const [pending, setPending] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const title = String(formData.get('title') ?? '')
    setPending(true)
    try {
      await adminRequest('modules', 'POST', { courseId, title })
      form.reset()
      toast.success(`Module ${nextPosition} created.`)
      onCreated()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not create the module.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="admin-inline-form" onSubmit={submit}>
      <label>New module title<input name="title" required maxLength={160} placeholder={`Module ${nextPosition}: e.g. Getting Started`} /></label>
      <button className="button button-primary" disabled={pending}>{pending ? 'Adding…' : <><Plus /> Add module</>}</button>
    </form>
  )
}

function EditModuleForm({ module, onSaved, onCancel }: { module: AdminModule; onSaved: () => void; onCancel: () => void }) {
  const [title, setTitle] = useState(module.title)
  const [pending, setPending] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    try {
      await adminRequest('modules', 'PATCH', { id: module.id, title })
      toast.success('Module renamed.')
      onSaved()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not rename the module.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="admin-inline-form" onSubmit={submit}>
      <label>Module title<input required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
      <button className="button button-primary" disabled={pending}>{pending ? 'Saving…' : 'Save title'}</button>
      <button className="button button-outline" type="button" onClick={onCancel}>Cancel</button>
    </form>
  )
}

function DeleteModuleButton({ module, onDeleted }: { module: AdminModule; onDeleted: () => void }) {
  const [pending, setPending] = useState(false)
  const remove = async () => {
    if (module.lessonCount > 0) {
      toast.error('Move or delete this module’s lessons before deleting the module.')
      return
    }
    if (!window.confirm(`Delete "${module.title}"?`)) return
    setPending(true)
    try {
      await adminRequest('modules', 'DELETE', { id: module.id })
      toast.success('Module deleted.')
      onDeleted()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not delete the module.'))
    } finally {
      setPending(false)
    }
  }
  return <button className="more-button" type="button" disabled={pending} aria-label={`Delete ${module.title}`} title={module.lessonCount ? 'Move or delete its lessons first' : 'Delete module'} onClick={() => void remove()}><Trash2 /></button>
}

function ModulePdfResource({ module, onUpdated }: { module: AdminModule; onUpdated: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [pending, setPending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const nextFile = event.currentTarget.files?.[0] ?? null
    if (nextFile && nextFile.type !== 'application/pdf') {
      toast.error('Choose a PDF file.')
      event.currentTarget.value = ''
      setFile(null)
      return
    }
    if (nextFile && nextFile.size > 10 * 1024 * 1024) {
      toast.error('The PDF must be 10 MB or smaller.')
      event.currentTarget.value = ''
      setFile(null)
      return
    }
    setFile(nextFile)
  }

  const upload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!file) {
      toast.error('Choose a PDF file to upload.')
      return
    }
    setPending(true)
    try {
      const body = new FormData()
      body.set('pdf', file)
      const response = await fetch(`/api/admin/modules/${encodeURIComponent(module.id)}/resource`, {
        method: 'PUT',
        body,
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not upload the module PDF.')
      toast.success(module.resourcePdfName ? 'Module PDF replaced.' : 'Module PDF uploaded.')
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      onUpdated()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not upload the module PDF.'))
    } finally {
      setPending(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Remove the PDF from "${module.title}"?`)) return
    setPending(true)
    try {
      const response = await fetch(`/api/admin/modules/${encodeURIComponent(module.id)}/resource`, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? 'Could not remove the module PDF.')
      toast.success('Module PDF removed.')
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      onUpdated()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not remove the module PDF.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="module-pdf-resource">
      <div className="module-pdf-current">
        <FileText />
        <span><b>Module PDF <small>Optional · max 10 MB</small></b><small>{module.resourcePdfName ?? 'No PDF uploaded'}</small></span>
        {module.resourcePdfName && <button className="more-button" type="button" aria-label={`Remove PDF from ${module.title}`} title="Remove PDF" disabled={pending} onClick={() => void remove()}><X /></button>}
      </div>
      <form className="module-pdf-upload" onSubmit={upload}>
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" aria-label={`Choose PDF for ${module.title}`} disabled={pending} onChange={chooseFile} />
        <span>{file?.name ?? 'No file selected'}</span>
        <button className="button button-outline" type="submit" disabled={!file || pending}><Upload />{pending ? 'Saving…' : module.resourcePdfName ? 'Replace PDF' : 'Upload PDF'}</button>
      </form>
    </div>
  )
}

type ExamQuestionDraft = {
  type: 'single' | 'multi' | 'written'
  text: string
  marks: string
  explanation: string
  options: { text: string; isCorrect: boolean }[]
}

type ExamDraft = {
  title: string
  description: string
  durationMin: string
  passPercent: string
  maxAttempts: string
  revealAnswers: 'after_submit' | 'after_last_attempt' | 'never'
  shuffleQuestions: boolean
  published: boolean
  questions: ExamQuestionDraft[]
}

function newExamQuestion(type: ExamQuestionDraft['type'] = 'single'): ExamQuestionDraft {
  return {
    type,
    text: '',
    marks: '1',
    explanation: '',
    options: type === 'written' ? [] : [
      { text: '', isCorrect: true },
      { text: '', isCorrect: false },
    ],
  }
}

function parseExamQuestionType(value: string): ExamQuestionDraft['type'] {
  if (value === 'multi' || value === 'written') return value
  return 'single'
}

function parseExamRevealAnswers(value: string): ExamDraft['revealAnswers'] {
  if (value === 'after_submit' || value === 'after_last_attempt') return value
  return 'never'
}

function toExamDraft(exam: AdminExam | null, moduleTitle: string): ExamDraft {
  if (!exam) {
    return {
      title: `${moduleTitle} Exam`,
      description: '',
      durationMin: '',
      passPercent: '0',
      maxAttempts: '1',
      revealAnswers: 'after_last_attempt',
      shuffleQuestions: false,
      published: false,
      questions: [newExamQuestion()],
    }
  }
  return {
    title: exam.title,
    description: exam.description,
    durationMin: exam.durationMin === null ? '' : String(exam.durationMin),
    passPercent: String(exam.passPercent),
    maxAttempts: String(exam.maxAttempts),
    revealAnswers: exam.revealAnswers,
    shuffleQuestions: exam.shuffleQuestions,
    published: exam.published,
    questions: exam.questions.map((question) => ({
      type: question.type,
      text: question.text,
      marks: String(question.marks),
      explanation: question.explanation ?? '',
      options: question.options.map((option) => ({ text: option.text, isCorrect: option.isCorrect })),
    })),
  }
}

function ModuleExamEditor({ module, onUpdated }: { module: AdminModule; onUpdated: () => void }) {
  const [editing, setEditing] = useState(false)
  const [pending, setPending] = useState(false)
  const [draft, setDraft] = useState(() => toExamDraft(module.exam, module.title))

  const openEditor = () => {
    setDraft(toExamDraft(module.exam, module.title))
    setEditing(true)
  }

  const updateQuestion = (index: number, update: (question: ExamQuestionDraft) => ExamQuestionDraft) => {
    setDraft((current) => ({
      ...current,
      questions: current.questions.map((question, questionIndex) => questionIndex === index ? update(question) : question),
    }))
  }

  const changeQuestionType = (index: number, type: ExamQuestionDraft['type']) => {
    updateQuestion(index, (question) => ({
      ...question,
      type,
      options: type === 'written'
        ? []
        : question.options.length
          ? type === 'single'
            ? question.options.map((option, optionIndex) => ({
              ...option,
              isCorrect: optionIndex === Math.max(0, question.options.findIndex((item) => item.isCorrect)),
            }))
            : question.options.some((option) => option.isCorrect)
              ? question.options
              : question.options.map((option, optionIndex) => ({ ...option, isCorrect: optionIndex === 0 }))
          : newExamQuestion(type).options,
    }))
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    const body = {
      title: draft.title,
      description: draft.description,
      durationMin: draft.durationMin.trim() ? Number(draft.durationMin) : null,
      passPercent: Number(draft.passPercent),
      maxAttempts: Number(draft.maxAttempts),
      revealAnswers: draft.revealAnswers,
      shuffleQuestions: draft.shuffleQuestions,
      published: draft.published,
      questions: draft.questions.map((question) => ({
        ...question,
        marks: Number(question.marks),
        explanation: question.explanation.trim() || null,
        options: question.type === 'written' ? [] : question.options,
      })),
    }

    try {
      await adminRequest(`modules/${encodeURIComponent(module.id)}/exam`, 'PUT', body)
      toast.success(module.exam ? 'Module exam updated.' : 'Module exam created.')
      setEditing(false)
      onUpdated()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save the module exam.'))
    } finally {
      setPending(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Delete the exam for "${module.title}"?`)) return
    setPending(true)
    try {
      await adminRequest(`modules/${encodeURIComponent(module.id)}/exam`, 'DELETE', {})
      toast.success('Module exam deleted.')
      onUpdated()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not delete the module exam.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="module-exam-editor">
      <div className="module-exam-heading">
        <div>
          <span className="eyebrow">MODULE EXAM</span>
          <b>{module.exam?.title ?? 'No exam added'}</b>
          {module.exam && <small>{module.exam.published ? 'Published' : 'Draft'} · {module.exam.questions.length} questions</small>}
        </div>
        <div className="module-actions">
          {!editing && module.exam && <button className="button button-outline" type="button" disabled={pending} onClick={openEditor}><Pencil /> Edit exam</button>}
          {!editing && module.exam && <button className="more-button" type="button" disabled={pending} aria-label={`Delete exam for ${module.title}`} onClick={() => void remove()}><Trash2 /></button>}
          {!editing && !module.exam && <button className="button button-outline" type="button" disabled={pending} onClick={openEditor}><Plus /> Add exam</button>}
        </div>
      </div>
      {editing && (
        <form className="exam-builder-form" onSubmit={save}>
          <div className="exam-settings-grid">
            <label>Exam title<input required maxLength={160} value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} /></label>
            <label>Time limit in minutes<input type="number" min="1" max="1440" placeholder="No timer" value={draft.durationMin} onChange={(event) => setDraft((current) => ({ ...current, durationMin: event.target.value }))} /><small>Leave blank for no timer.</small></label>
            <label>Pass percentage<input required type="number" min="0" max="100" value={draft.passPercent} onChange={(event) => setDraft((current) => ({ ...current, passPercent: event.target.value }))} /></label>
            <label>Maximum attempts<input required type="number" min="1" max="100" value={draft.maxAttempts} onChange={(event) => setDraft((current) => ({ ...current, maxAttempts: event.target.value }))} /></label>
            <label>Answer reveal<select value={draft.revealAnswers} onChange={(event) => setDraft((current) => ({ ...current, revealAnswers: parseExamRevealAnswers(event.target.value) }))}>
              <option value="after_submit">After each submission</option>
              <option value="after_last_attempt">After last attempt</option>
              <option value="never">Never</option>
            </select></label>
          </div>
          <label className="exam-builder-description">Description<textarea required maxLength={5000} rows={3} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} /></label>
          <div className="exam-settings-toggles">
            <div><span>Question order</span><div className="filter-chips">
              <button type="button" className={!draft.shuffleQuestions ? 'active' : ''} onClick={() => setDraft((current) => ({ ...current, shuffleQuestions: false }))}>In order</button>
              <button type="button" className={draft.shuffleQuestions ? 'active' : ''} onClick={() => setDraft((current) => ({ ...current, shuffleQuestions: true }))}>Shuffle</button>
            </div></div>
            <div><span>Publication</span><div className="filter-chips">
              <button type="button" className={!draft.published ? 'active' : ''} onClick={() => setDraft((current) => ({ ...current, published: false }))}>Draft</button>
              <button type="button" className={draft.published ? 'active' : ''} onClick={() => setDraft((current) => ({ ...current, published: true }))}>Published</button>
            </div></div>
          </div>
          {draft.questions.map((question, questionIndex) => (
            <section className="exam-question-editor" key={questionIndex}>
              <div className="portal-card-heading">
                <div><span className="eyebrow">QUESTION {questionIndex + 1}</span><h3>{question.type === 'written' ? 'Written response' : question.type === 'multi' ? 'Multiple answer' : 'Single answer'}</h3></div>
                <button className="more-button" type="button" aria-label={`Remove question ${questionIndex + 1}`} disabled={pending || draft.questions.length <= 1} onClick={() => setDraft((current) => ({ ...current, questions: current.questions.filter((_, index) => index !== questionIndex) }))}><Trash2 /></button>
              </div>
              <div className="exam-settings-grid">
                <label>Question type<select value={question.type} onChange={(event) => changeQuestionType(questionIndex, parseExamQuestionType(event.target.value))}>
                  <option value="single">Single answer</option>
                  <option value="multi">Multiple answers</option>
                  <option value="written">Written response</option>
                </select></label>
                <label>Marks<input required type="number" min="1" max="10000" value={question.marks} onChange={(event) => updateQuestion(questionIndex, (current) => ({ ...current, marks: event.target.value }))} /></label>
              </div>
              <label className="exam-builder-description">Question text<textarea required maxLength={5000} rows={3} value={question.text} onChange={(event) => updateQuestion(questionIndex, (current) => ({ ...current, text: event.target.value }))} /></label>
              {question.type !== 'written' && <div className="exam-options-editor">
                <b>Options <small>Select the correct answer{question.type === 'multi' ? 's' : ''}.</small></b>
                {question.options.map((option, optionIndex) => (
                  <div className="exam-option-row" key={optionIndex}>
                    <input
                      type={question.type === 'single' ? 'radio' : 'checkbox'}
                      name={`correct-option-${module.id}-${questionIndex}`}
                      aria-label={`Mark option ${optionIndex + 1} correct`}
                      checked={option.isCorrect}
                      onChange={(event) => updateQuestion(questionIndex, (current) => ({
                        ...current,
                        options: current.options.map((item, index) => ({
                          ...item,
                          isCorrect: question.type === 'single' ? index === optionIndex : index === optionIndex ? event.target.checked : item.isCorrect,
                        })),
                      }))}
                    />
                    <input required maxLength={1000} aria-label={`Option ${optionIndex + 1}`} placeholder={`Option ${optionIndex + 1}`} value={option.text} onChange={(event) => updateQuestion(questionIndex, (current) => ({
                      ...current,
                      options: current.options.map((item, index) => index === optionIndex ? { ...item, text: event.target.value } : item),
                    }))} />
                    <button className="more-button" type="button" aria-label={`Remove option ${optionIndex + 1}`} disabled={pending || question.options.length <= 2} onClick={() => updateQuestion(questionIndex, (current) => ({ ...current, options: current.options.filter((_, index) => index !== optionIndex) }))}><X /></button>
                  </div>
                ))}
                <button className="button button-outline" type="button" disabled={pending || question.options.length >= 20} onClick={() => updateQuestion(questionIndex, (current) => ({ ...current, options: [...current.options, { text: '', isCorrect: false }] }))}><Plus /> Add option</button>
              </div>}
              <label className="exam-builder-description">Explanation (optional)<textarea maxLength={3000} rows={2} value={question.explanation} onChange={(event) => updateQuestion(questionIndex, (current) => ({ ...current, explanation: event.target.value }))} /></label>
            </section>
          ))}
          <div className="exam-builder-actions">
            <button className="button button-outline" type="button" disabled={pending || draft.questions.length >= 100} onClick={() => setDraft((current) => ({ ...current, questions: [...current.questions, newExamQuestion()] }))}><Plus /> Add question</button>
            <button className="button button-primary" type="submit" disabled={pending}>{pending ? 'Saving…' : module.exam ? 'Save exam' : 'Create exam'} <ArrowRight /></button>
            <button className="button button-outline" type="button" disabled={pending} onClick={() => setEditing(false)}>Cancel</button>
          </div>
          {module.exam && <small className="field-hint">Exam content cannot be changed or deleted after a student starts an attempt.</small>}
        </form>
      )}
    </section>
  )
}

function AddLessonForm({ courseId, coursePrice, moduleId, nextPosition, onCreated }: { courseId: string; coursePrice: number; moduleId: string; nextPosition: number; onCreated: () => void }) {
  const isPaidCourse = coursePrice > 0
  const [provider, setProvider] = useState<LessonProvider>(isPaidCourse ? 'r2' : 'youtube')
  const [isPreview, setIsPreview] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const accessError = isPaidCourse && isFreeProvider(provider) && !isPreview
    ? 'YouTube lessons in paid courses must be marked as a free preview.'
    : ''

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (accessError) {
      setError(accessError)
      toast.error(accessError)
      return
    }
    const form = event.currentTarget
    const values = new FormData(form)
    const duration = String(values.get('durationMin') ?? '')
    const body = {
      courseId,
      moduleId,
      title: String(values.get('title') ?? ''),
      position: nextPosition,
      durationMin: duration === '' ? null : Number(duration),
      summary: optionalText(values.get('summary')),
      overview: optionalText(values.get('overview')),
      learningObjectives: optionalText(values.get('learningObjectives')),
      notes: optionalText(values.get('notes')),
      provider,
      youtubeId: isFreeProvider(provider) ? optionalText(values.get('youtubeId')) : null,
      bunnyVideoId: !isFreeProvider(provider) && !isHlsProvider(provider) ? optionalText(values.get('bunnyVideoId')) : null,
      isPreview,
    }

    setPending(true)
    setError('')
    try {
      await adminRequest('lessons', 'POST', body)
      form.reset()
      setProvider(isPaidCourse ? 'r2' : 'youtube')
      setIsPreview(false)
      toast.success('Lesson added.')
      onCreated()
    } catch (error) {
      const message = errorMessage(error, 'Could not add the lesson.')
      setError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="admin-inline-form course-editor-form" onSubmit={submit}>
      <div className="course-editor-heading"><span className="eyebrow">ADD LESSON</span><p className="field-hint">Position will be set to {nextPosition}.</p></div>
      <label>Title<input name="title" required maxLength={200} /></label>
      <label className="span-all">Classroom subtitle (optional)<input name="summary" maxLength={500} placeholder="A short line shown below the lesson title" /></label>
      <label className="span-all">Lesson overview (optional)<textarea name="overview" maxLength={10000} rows={3} /><small className="field-hint">Shown in the classroom&apos;s “In this lesson” section.</small></label>
      <label className="span-all">Learning objectives (optional)<textarea name="learningObjectives" maxLength={4000} rows={3} /><small className="field-hint">Add one objective per line.</small></label>
      <label className="span-all">Lesson notes (optional)<textarea name="notes" maxLength={10000} rows={3} /></label>
      <p className="field-hint span-all">After adding the lesson, edit it to upload optional lesson-notes and worksheet PDFs.</p>
      <label>Duration (minutes)<input name="durationMin" type="number" min="0" step="1" /></label>
      <label>Provider<select value={provider} onChange={(event) => { setProvider(event.target.value as LessonProvider); setError('') }}>{VIDEO_PROVIDERS.map((item) => <option key={item} value={item}>{VIDEO_PROVIDER_LABELS[item]}</option>)}</select></label>
      <label>Free preview<select name="isPreview" value={String(isPreview)} onChange={(event) => { setIsPreview(event.target.value === 'true'); setError('') }}><option value="false">No</option><option value="true">Yes</option></select></label>
      {isFreeProvider(provider)
        ? <label className="span-all">YouTube ID<input name="youtubeId" maxLength={200} /></label>
        : !isHlsProvider(provider)
          ? <label className="span-all">Bunny Video ID<input name="bunnyVideoId" maxLength={200} placeholder="Bunny Stream video UUID" /><small className="field-hint">Copy the video ID from Bunny Stream. It should look like a UUID.</small></label>
          : <p className="field-hint span-all">The lesson ID and upload instructions will appear after the lesson is created.</p>}
      {(error || accessError) && <p className="form-error span-all" role="alert">{error || accessError}</p>}
      <div className="course-editor-actions"><button className="button button-primary" disabled={pending}>{pending ? 'Adding…' : <><Plus /> Add lesson</>}</button></div>
    </form>
  )
}

function EditLessonForm({ lesson, modules, onSaved, onCancel }: { lesson: AdminLesson; modules: AdminModule[]; onSaved: () => void; onCancel: () => void }) {
  const router = useRouter()
  const [title, setTitle] = useState(lesson.title)
  const [position, setPosition] = useState(String(lesson.position))
  const [durationMin, setDurationMin] = useState(lesson.durationMin == null ? '' : String(lesson.durationMin))
  const [summary, setSummary] = useState(lesson.summary ?? '')
  const [overview, setOverview] = useState(lesson.overview ?? '')
  const [learningObjectives, setLearningObjectives] = useState(lesson.learningObjectives ?? '')
  const [notes, setNotes] = useState(lesson.notes ?? '')
  const [provider, setProvider] = useState<LessonProvider>(lesson.provider)
  const [moduleId, setModuleId] = useState(lesson.moduleId)
  const [isPreview, setIsPreview] = useState(lesson.isPreview)
  const [youtubeId, setYoutubeId] = useState('')
  const [replaceYoutubeId, setReplaceYoutubeId] = useState(false)
  const [bunnyVideoId, setBunnyVideoId] = useState('')
  const [replaceBunnyVideoId, setReplaceBunnyVideoId] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const isPaidCourse = lesson.coursePrice > 0
  const accessError = isPaidCourse && isFreeProvider(provider) && !isPreview
    ? 'YouTube lessons in paid courses must be marked as a free preview.'
    : ''

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (accessError) {
      setError(accessError)
      toast.error(accessError)
      return
    }
    const body: Record<string, unknown> = {
      id: lesson.id,
      title,
      position: Number(position),
      moduleId,
      durationMin: durationMin === '' ? null : Number(durationMin),
      summary: summary.trim() || null,
      overview: overview.trim() || null,
      learningObjectives: learningObjectives.trim() || null,
      notes: notes.trim() || null,
      provider,
      isPreview,
    }
    if (isFreeProvider(provider) && replaceYoutubeId) body.youtubeId = optionalText(youtubeId)
    if (!isFreeProvider(provider) && !isHlsProvider(provider) && replaceBunnyVideoId) body.bunnyVideoId = optionalText(bunnyVideoId)

    setPending(true)
    setError('')
    try {
      await adminRequest('lessons', 'PATCH', body)
      toast.success('Lesson updated.')
      onSaved()
    } catch (error) {
      const message = errorMessage(error, 'Could not update the lesson.')
      setError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="portal-card section-panel">
      <div className="portal-card-heading"><div><span className="eyebrow">EDIT LESSON</span><h2>{lesson.title}</h2></div></div>
      <form className="admin-inline-form course-editor-form" onSubmit={submit}>
        <label>Title<input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label>Position<input required type="number" min="1" value={position} onChange={(event) => setPosition(event.target.value)} /></label>
        <label>Duration (minutes)<input type="number" min="0" step="1" value={durationMin} onChange={(event) => setDurationMin(event.target.value)} /></label>
        <label className="span-all">Classroom subtitle (optional)<input maxLength={500} value={summary} onChange={(event) => setSummary(event.target.value)} /></label>
        <label className="span-all">Lesson overview (optional)<textarea maxLength={10000} rows={3} value={overview} onChange={(event) => setOverview(event.target.value)} /></label>
        <label className="span-all">Learning objectives (optional)<textarea maxLength={4000} rows={3} value={learningObjectives} onChange={(event) => setLearningObjectives(event.target.value)} /><small className="field-hint">Add one objective per line.</small></label>
        <label className="span-all">Lesson notes (optional)<textarea maxLength={10000} rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
        <label>Provider<select value={provider} onChange={(event) => { setProvider(event.target.value as LessonProvider); setError('') }}>{VIDEO_PROVIDERS.map((item) => <option key={item} value={item}>{VIDEO_PROVIDER_LABELS[item]}</option>)}</select></label>
        <label>Module<select required value={moduleId} onChange={(event) => setModuleId(event.target.value)}>{modules.map((module) => <option key={module.id} value={module.id}>{module.position}. {module.title}</option>)}</select></label>
        <label>Free preview<select value={String(isPreview)} onChange={(event) => { setIsPreview(event.target.value === 'true'); setError('') }}><option value="false">No</option><option value="true">Yes</option></select></label>
        {isFreeProvider(provider)
          ? <div className="span-all">
              <label>YouTube ID<input maxLength={200} value={youtubeId} placeholder="Enter an ID only when changing it" onChange={(event) => { setYoutubeId(event.target.value); setReplaceYoutubeId(true) }} /></label>
              <label>Apply YouTube ID change<select value={replaceYoutubeId ? 'replace' : 'keep'} onChange={(event) => setReplaceYoutubeId(event.target.value === 'replace')}><option value="keep">Keep current ID</option><option value="replace">Replace or clear current ID</option></select></label>
              <span className="status-pill">{lesson.videoReadiness[provider] ? 'Video ready' : 'No video yet'}</span>
            </div>
          : !isHlsProvider(provider)
            ? <div className="span-all">
                <label>Bunny Video ID<input maxLength={200} value={bunnyVideoId} placeholder="Enter an ID only when changing it" onChange={(event) => { setBunnyVideoId(event.target.value); setReplaceBunnyVideoId(true) }} /><small className="field-hint">Copy the video ID from Bunny Stream. It should look like a UUID.</small></label>
                <label>Apply Bunny Video ID change<select value={replaceBunnyVideoId ? 'replace' : 'keep'} onChange={(event) => setReplaceBunnyVideoId(event.target.value === 'replace')}><option value="keep">Keep current ID</option><option value="replace">Replace or clear current ID</option></select></label>
                <span className="status-pill">{lesson.videoReadiness[provider] ? 'Video ready' : 'No video yet'}</span>
              </div>
            : <div className="span-all"><AdminHlsVideoInfo lessonId={lesson.id} videoReady={lesson.videoReadiness[provider]} /></div>}
        {(error || accessError) && <p className="form-error span-all" role="alert">{error || accessError}</p>}
        <div className="course-editor-actions"><button className="button button-primary" disabled={pending}>{pending ? 'Saving…' : 'Save lesson'}</button><button type="button" className="button button-outline" onClick={onCancel}>Cancel</button></div>
      </form>
      <div className="lesson-pdf-resources">
        <LessonPdfResource lessonId={lesson.id} kind="notes" label="Lesson-notes PDF" fileName={lesson.notesPdfName} onUpdated={() => router.refresh()} />
        <LessonPdfResource lessonId={lesson.id} kind="worksheet" label="Worksheet PDF" fileName={lesson.worksheetPdfName} onUpdated={() => router.refresh()} />
      </div>
    </section>
  )
}

function LessonPdfResource({ lessonId, kind, label, fileName, onUpdated }: {
  lessonId: string
  kind: 'notes' | 'worksheet'
  label: string
  fileName: string | null
  onUpdated: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [pending, setPending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const endpoint = `/api/admin/lessons/${encodeURIComponent(lessonId)}/resources/${kind}`

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const nextFile = event.currentTarget.files?.[0] ?? null
    if (nextFile && nextFile.type !== 'application/pdf') {
      toast.error('Choose a PDF file.')
      event.currentTarget.value = ''
      setFile(null)
      return
    }
    if (nextFile && nextFile.size > 10 * 1024 * 1024) {
      toast.error('The PDF must be 10 MB or smaller.')
      event.currentTarget.value = ''
      setFile(null)
      return
    }
    setFile(nextFile)
  }

  const upload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!file) {
      toast.error('Choose a PDF file to upload.')
      return
    }
    setPending(true)
    try {
      const body = new FormData()
      body.set('pdf', file)
      const response = await fetch(endpoint, { method: 'PUT', body })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? `Could not upload the ${label}.`)
      toast.success(fileName ? `${label} replaced.` : `${label} uploaded.`)
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      onUpdated()
    } catch (error) {
      toast.error(errorMessage(error, `Could not upload the ${label}.`))
    } finally {
      setPending(false)
    }
  }

  const remove = async () => {
    if (!window.confirm(`Remove the ${label} from this lesson?`)) return
    setPending(true)
    try {
      const response = await fetch(endpoint, { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error ?? `Could not remove the ${label}.`)
      toast.success(`${label} removed.`)
      setFile(null)
      if (inputRef.current) inputRef.current.value = ''
      onUpdated()
    } catch (error) {
      toast.error(errorMessage(error, `Could not remove the ${label}.`))
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="module-pdf-resource">
      <div className="module-pdf-current">
        <FileText />
        <span><b>{label} <small>Optional · max 10 MB</small></b><small>{fileName ?? 'No PDF uploaded'}</small></span>
        {fileName && <button className="more-button" type="button" aria-label={`Remove ${label}`} title="Remove PDF" disabled={pending} onClick={() => void remove()}><X /></button>}
      </div>
      <form className="module-pdf-upload" onSubmit={upload}>
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" aria-label={`Choose ${label}`} disabled={pending} onChange={chooseFile} />
        <span>{file?.name ?? 'No file selected'}</span>
        <button className="button button-outline" type="submit" disabled={!file || pending}><Upload />{pending ? 'Saving…' : fileName ? 'Replace PDF' : 'Upload PDF'}</button>
      </form>
    </div>
  )
}

function DeleteLessonButton({ lesson, onDeleted }: { lesson: AdminLesson; onDeleted: () => void }) {
  const [pending, setPending] = useState(false)
  const remove = async () => {
    if (!window.confirm(`Delete "${lesson.title}"?`)) return
    setPending(true)
    try {
      await adminRequest('lessons', 'DELETE', { id: lesson.id })
      toast.success('Lesson deleted.')
      onDeleted()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not delete the lesson.'))
    } finally {
      setPending(false)
    }
  }
  return <button className="more-button" type="button" disabled={pending} aria-label={`Delete ${lesson.title}`} onClick={() => void remove()}><Trash2 /></button>
}

function CourseStudentsSection({ courseId, enrollments }: { courseId: string; enrollments: AdminEnrollment[] }) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [pending, setPending] = useState(false)

  const enroll = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    try {
      await adminRequest('enrollments', 'POST', { email, courseId })
      setEmail('')
      toast.success('Student enrolled.')
      router.refresh()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not enroll the student.'))
    } finally {
      setPending(false)
    }
  }

  const remove = async (enrollment: AdminEnrollment) => {
    if (!window.confirm(`Remove ${enrollment.user.email} from this course?`)) return
    setPending(true)
    try {
      await adminRequest('enrollments', 'DELETE', { id: enrollment.id })
      toast.success('Enrollment removed.')
      router.refresh()
    } catch (error) {
      toast.error(errorMessage(error, 'Could not remove the enrollment.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <section className="portal-card section-panel">
        <div className="portal-card-heading"><div><span className="eyebrow">COURSE STUDENTS</span><h2>Enroll student by email</h2></div></div>
        <form className="admin-inline-form" onSubmit={enroll}>
          <label>Student email<input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <button className="button button-primary" disabled={pending}><Plus /> Enroll student</button>
        </form>
      </section>
      <section className="portal-card data-table-card">
        <div className="table-heading"><div><b>Enrolled students</b><span>{enrollments.length} students</span></div></div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>Student</th><th>Email</th><th>Enrolled</th><th>Action</th></tr></thead>
            <tbody>
              {enrollments.map((enrollment) => (
                <tr key={enrollment.id}>
                  <td>{enrollment.user.name}</td>
                  <td>{enrollment.user.email}</td>
                  <td>{new Date(enrollment.createdAt).toLocaleDateString()}</td>
                  <td><button className="button button-outline" type="button" disabled={pending} onClick={() => void remove(enrollment)}><Trash2 /> Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!enrollments.length && <div className="table-empty">No students are enrolled in this course yet.</div>}
        </div>
      </section>
    </>
  )
}

async function adminRequest(resource: string, method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', body: Record<string, unknown>): Promise<unknown> {
  const response = await fetch(`/api/admin/${resource}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  let result: unknown
  try {
    result = await response.json()
  } catch {
    result = null
  }
  if (!response.ok) {
    const message = isRecord(result) && typeof result.error === 'string' ? result.error : 'The request could not be completed.'
    throw new Error(message)
  }
  return result
}

async function uploadCourseImage(courseId: string, file: File) {
  const formData = new FormData()
  formData.set('image', file, file.name)
  const response = await fetch(`/api/courses/${encodeURIComponent(courseId)}/image`, {
    method: 'POST',
    body: formData,
  })

  let result: unknown
  try {
    result = await response.json()
  } catch {
    result = null
  }
  if (!response.ok) {
    const message = isRecord(result) && typeof result.error === 'string' ? result.error : 'Could not upload the course image.'
    throw new Error(message)
  }
  if (!isRecord(result) || typeof result.image !== 'string') {
    throw new Error('The course image response was invalid.')
  }
  return result.image
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

function optionalText(value: FormDataEntryValue | string | null) {
  const text = typeof value === 'string' ? value.trim() : ''
  return text || null
}

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}
