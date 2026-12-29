const adminRoot = '/admin' as const
const adminLoginPath = `${adminRoot}/login` as const

function isAdminPath(pathname: string) {
  return pathname === adminRoot || pathname.startsWith(`${adminRoot}/`)
}

function adminLogin(callbackUrl?: string) {
  if (!callbackUrl) return adminLoginPath

  const callbackPath = callbackUrl.split(/[?#]/, 1)[0]
  if (!isAdminPath(callbackPath) || callbackPath === adminLoginPath) return adminLoginPath

  return `${adminLoginPath}?callbackUrl=${encodeURIComponent(callbackUrl)}`
}

export const adminRoutes = {
  overview: () => adminRoot,
  login: adminLogin,
  isPath: isAdminPath,
  section: (section: string) => `${adminRoot}/${encodeURIComponent(section)}`,
  students: () => `${adminRoot}/students`,
  courses: () => `${adminRoot}/courses`,
  course: (id: string) => `${adminRoot}/courses/${encodeURIComponent(id)}`,
  lessons: () => `${adminRoot}/lessons`,
  enrollments: () => `${adminRoot}/enrollments`,
  payments: () => `${adminRoot}/payments`,
  gallery: () => `${adminRoot}/gallery`,
  footer: () => `${adminRoot}/footer`,
}

export const publicRoutes = {
  courses: () => '/courses' as const,
  course: (slug: string) => `/courses/${encodeURIComponent(slug)}`,
  classroom: (slug: string) => `/classroom/${encodeURIComponent(slug)}`,
}
