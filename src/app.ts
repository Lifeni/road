import { Hono } from 'hono'
import { prettyJSON as pretty } from 'hono/pretty-json'
import { logger } from 'hono/logger'
import { redirect } from './libs/redirect'
import { reset } from './libs/reset'
import { ErrorPage } from './routers/404'
import type { Env } from './types'

const app = new Hono<{ Bindings: Env }>()
app.use('*', pretty())
app.use('*', logger())
app.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  c.header(
    'Content-Security-Policy',
    "base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  )
  c.header('Permissions-Policy', 'camera=(), geolocation=(), microphone=()')
  c.header('Referrer-Policy', 'no-referrer')
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('X-Frame-Options', 'DENY')
  await next()
})

app.route('/', redirect)

app.notFound(c => c.html(ErrorPage({ code: 404 }), 404))
app.onError((error, c) => {
  console.error('未处理的请求错误:', error)
  return c.html(ErrorPage({ code: 500 }), 500)
})

// scheduled 必须挂在 default export 上，否则 Cron 触发器找不到处理器
export default {
  fetch: app.fetch,
  scheduled: reset,
}
