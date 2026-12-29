import nextEnv from '@next/env'

nextEnv.loadEnvConfig(process.cwd())

const { sendSmtpTestEmail, verifySmtpConnection } = await import('../lib/mail.ts')
const recipient = process.argv[2]

const verification = await verifySmtpConnection()
if (!verification.ok) {
  console.error(verification.error)
  process.exitCode = 1
} else {
  console.log('SMTP connection verified.')

  if (recipient) {
    const result = await sendSmtpTestEmail(recipient)
    if (!result.ok) {
      console.error(result.error)
      process.exitCode = 1
    } else {
      console.log('Test email sent.')
    }
  }
}
