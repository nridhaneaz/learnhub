import 'server-only'

import nodemailer, { type Transporter } from 'nodemailer'

const mailFailure = 'Email delivery could not be completed. Please try again later.'
const smtpConnectionTimeoutMs = 10_000
const htmlEntities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

type MailResult = { ok: true } | { ok: false; error: string }

let transporter: Transporter | undefined

function smtpConfigurationIssues() {
  const issues: string[] = []
  const portValue = process.env.SMTP_PORT?.trim() || '465'
  const secureValue = process.env.SMTP_SECURE?.trim().toLowerCase()
  const port = Number(portValue)

  if (!/^\d+$/.test(portValue) || !Number.isInteger(port) || port < 1 || port > 65_535) {
    issues.push('SMTP_PORT')
  }
  if (secureValue && secureValue !== 'true' && secureValue !== 'false') {
    issues.push('SMTP_SECURE')
  }
  if (!process.env.SMTP_USER?.trim()) issues.push('SMTP_USER')
  if (!process.env.SMTP_PASSWORD) issues.push('SMTP_PASSWORD')
  if (!process.env.SMTP_FROM?.trim() || /[\r\n]/.test(process.env.SMTP_FROM)) {
    issues.push('SMTP_FROM')
  }

  return issues
}

function getTransporter(): Transporter | null {
  if (transporter) return transporter

  if (smtpConfigurationIssues().length) return null

  const host = process.env.SMTP_HOST?.trim() || 'smtp.hostinger.com'
  const portValue = process.env.SMTP_PORT?.trim() || '465'
  const secureValue = process.env.SMTP_SECURE?.trim().toLowerCase()
  const user = process.env.SMTP_USER?.trim()
  const password = process.env.SMTP_PASSWORD
  const from = process.env.SMTP_FROM?.trim()
  const port = Number(portValue)

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: secureValue ? secureValue === 'true' : true,
    auth: { user, pass: password },
    connectionTimeout: smtpConnectionTimeoutMs,
    greetingTimeout: smtpConnectionTimeoutMs,
    socketTimeout: smtpConnectionTimeoutMs,
  })

  return transporter
}

function withTimeout<T>(operation: Promise<T>): Promise<T> {
  let timeout: ReturnType<typeof setTimeout>
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => reject(new Error('SMTP operation timed out.')), smtpConnectionTimeoutMs)
    timeout.unref?.()
  })

  return Promise.race([operation, deadline]).finally(() => clearTimeout(timeout))
}

function validRecipient(email: string) {
  return email.length <= 254
    && email === email.trim()
    && !/[\r\n]/.test(email)
    && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function cleanName(name: string) {
  return name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 100) || 'learner'
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => htmlEntities[character])
}

async function sendEmail({
  to,
  subject,
  text,
  html,
}: {
  to: string
  subject: string
  text: string
  html: string
}): Promise<MailResult> {
  if (!validRecipient(to)) {
    return { ok: false, error: 'Please provide a valid recipient email address.' }
  }

  const mailer = getTransporter()
  const from = process.env.SMTP_FROM?.trim()
  if (!mailer || !from) {
    const issues = smtpConfigurationIssues()
    return {
      ok: false,
      error: issues.length
        ? `SMTP configuration is incomplete or invalid. Check: ${issues.join(', ')}.`
        : 'Email delivery is not configured. Check the SMTP environment variables and try again.',
    }
  }

  try {
    await withTimeout(mailer.sendMail({
      from,
      to,
      subject,
      text,
      html,
    }))
    return { ok: true }
  } catch {
    return { ok: false, error: mailFailure }
  }
}

export async function verifySmtpConnection(): Promise<MailResult> {
  const mailer = getTransporter()
  if (!mailer) {
    const issues = smtpConfigurationIssues()
    return {
      ok: false,
      error: issues.length
        ? `SMTP configuration is incomplete or invalid. Check: ${issues.join(', ')}.`
        : 'SMTP is not configured. Check the SMTP environment variables before checking the connection.',
    }
  }

  try {
    await withTimeout(mailer.verify())
    return { ok: true }
  } catch {
    return { ok: false, error: 'Could not verify the SMTP connection. Check the SMTP settings and try again.' }
  }
}

export function sendVerificationOtpEmail(email: string, name: string, otp: string): Promise<MailResult> {
  if (!/^\d{6}$/.test(otp)) {
    return Promise.resolve({ ok: false, error: 'Could not send the verification email. Please try again.' })
  }

  const safeName = cleanName(name)
  const escapedName = escapeHtml(safeName)
  return sendEmail({
    to: email,
    subject: 'Verify your LearnHub email',
    text: `Hello ${safeName},\n\nYour LearnHub verification code is ${otp}. It expires in 5 minutes.\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Hello ${escapedName},</p><p>Your LearnHub verification code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${otp}</p><p>This code expires in 5 minutes.</p><p>If you did not request this, you can ignore this email.</p>`,
  })
}

export function sendPasswordResetOtpEmail(email: string, name: string, otp: string): Promise<MailResult> {
  if (!/^\d{6}$/.test(otp)) {
    return Promise.resolve({ ok: false, error: 'Could not send the password reset code. Please try again.' })
  }

  const safeName = cleanName(name)
  const escapedName = escapeHtml(safeName)
  return sendEmail({
    to: email,
    subject: 'Your LearnHub password reset code',
    text: `Hello ${safeName},\n\nYour password reset code is ${otp}. It expires in 5 minutes.\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Hello ${escapedName},</p><p>Your LearnHub password reset code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${otp}</p><p>This code expires in 5 minutes.</p><p>If you did not request this, you can ignore this email.</p>`,
  })
}

export function sendEmailVerificationLink(email: string, name: string, verificationUrl: string): Promise<MailResult> {
  let parsedUrl: URL
  try {
    parsedUrl = new URL(verificationUrl)
  } catch {
    return Promise.resolve({ ok: false, error: 'Could not create the verification email. Please try again.' })
  }

  if (
    !['http:', 'https:'].includes(parsedUrl.protocol)
    || parsedUrl.username !== ''
    || parsedUrl.password !== ''
    || verificationUrl.length > 2_048
    || /[\r\n]/.test(verificationUrl)
  ) {
    return Promise.resolve({ ok: false, error: 'Could not create the verification email. Please try again.' })
  }

  const safeName = cleanName(name)
  const escapedName = escapeHtml(safeName)
  const escapedUrl = escapeHtml(parsedUrl.toString())
  return sendEmail({
    to: email,
    subject: 'Verify your LearnHub email',
    text: `Hello ${safeName},\n\nVerify your email address to finish creating your LearnHub account. This link expires in 24 hours:\n${parsedUrl.toString()}\n\nIf you did not create an account, you can ignore this email.`,
    html: `<p>Hello ${escapedName},</p><p>Verify your email address to finish creating your LearnHub account. This link expires in 24 hours.</p><p><a href="${escapedUrl}">Verify email address</a></p><p>If you did not create an account, you can ignore this email.</p>`,
  })
}

export function sendPasswordResetEmail(email: string, name: string, resetUrl: string): Promise<MailResult> {
  let parsedUrl: URL
  try {
    parsedUrl = new URL(resetUrl)
  } catch {
    return Promise.resolve({ ok: false, error: 'Could not create the password reset email. Please try again.' })
  }

  if (
    !['http:', 'https:'].includes(parsedUrl.protocol)
    || parsedUrl.username !== ''
    || parsedUrl.password !== ''
    || resetUrl.length > 2_048
    || /[\r\n]/.test(resetUrl)
  ) {
    return Promise.resolve({ ok: false, error: 'Could not create the password reset email. Please try again.' })
  }

  const safeName = cleanName(name)
  const escapedName = escapeHtml(safeName)
  const escapedUrl = escapeHtml(parsedUrl.toString())
  return sendEmail({
    to: email,
    subject: 'Reset your LearnHub password',
    text: `Hello ${safeName},\n\nUse this link to reset your LearnHub password. It expires in 15 minutes:\n${parsedUrl.toString()}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Hello ${escapedName},</p><p>Use the link below to reset your LearnHub password. It expires in 15 minutes.</p><p><a href="${escapedUrl}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`,
  })
}

export function sendSmtpTestEmail(email: string): Promise<MailResult> {
  return sendEmail({
    to: email,
    subject: 'LearnHub SMTP test',
    text: 'This is a manual test email from LearnHub.',
    html: '<p>This is a manual test email from LearnHub.</p>',
  })
}
