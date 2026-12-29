import { createHmac, randomUUID } from 'node:crypto'
import { isIP } from 'node:net'
import { prisma } from '@/lib/prisma'

export function getClientIp(request: Request) {
  const forwardedFor = request.headers.get('x-forwarded-for')
  if (forwardedFor) {
    const addresses = forwardedFor.split(',')
    for (let index = addresses.length - 1; index >= 0; index -= 1) {
      const address = addresses[index].trim()
      if (isIP(address)) return address
    }
  }

  const realIp = request.headers.get('x-real-ip')?.trim()
  return realIp && isIP(realIp) ? realIp : 'unknown'
}

export async function consumeAuthRateLimit({
  action,
  key,
  limit,
  windowMs,
}: {
  action: string
  key: string
  limit: number
  windowMs: number
}) {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error('AUTH_SECRET is required for authentication rate limits.')
  if (!Number.isInteger(limit) || limit < 1 || !Number.isInteger(windowMs) || windowMs < 1) {
    throw new Error('Invalid authentication rate limit settings.')
  }

  const keyHash = createHmac('sha256', secret).update(`${action}\0${key}`).digest('hex')
  const now = new Date()
  const windowThreshold = new Date(now.getTime() - windowMs)

  await prisma.$executeRaw`
    INSERT INTO \`AuthRateLimit\` (\`id\`, \`keyHash\`, \`action\`, \`count\`, \`windowStart\`)
    VALUES (${randomUUID()}, ${keyHash}, ${action}, 1, ${now})
    ON DUPLICATE KEY UPDATE
      \`count\` = IF(\`windowStart\` <= ${windowThreshold}, 1, \`count\` + 1),
      \`windowStart\` = IF(\`windowStart\` <= ${windowThreshold}, ${now}, \`windowStart\`)
  `

  const rows = await prisma.$queryRaw<{ count: number }[]>`
    SELECT \`count\`
    FROM \`AuthRateLimit\`
    WHERE \`keyHash\` = ${keyHash} AND \`action\` = ${action}
    LIMIT 1
  `

  if (!rows.length) throw new Error('Authentication rate limit counter was not stored.')
  return rows[0].count <= limit
}
