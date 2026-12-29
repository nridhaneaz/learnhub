const appUrl = process.env.AUTH_URL
const cronSecret = process.env.CRON_SECRET

if (!appUrl || !cronSecret) {
  console.error('AUTH_URL and CRON_SECRET must be configured.')
  process.exit(1)
}

let endpoint
try {
  endpoint = new URL('/api/cron/email-verification-reminders', appUrl)
} catch {
  console.error('AUTH_URL must be a valid absolute URL.')
  process.exit(1)
}

try {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cronSecret}` },
  })
  const result = await response.text()

  if (!response.ok) {
    console.error(`Verification reminder job returned HTTP ${response.status}: ${result}`)
    process.exit(1)
  }

  console.log(result)
} catch (error) {
  console.error('Could not reach the LearnHub verification reminder endpoint.', error)
  process.exit(1)
}
