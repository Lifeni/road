import { env } from 'cloudflare:workers'
import {
  createExecutionContext,
  createScheduledController,
  reset as resetStorage,
  waitOnExecutionContext,
} from 'cloudflare:test'
import { beforeEach, describe, expect, it } from 'vitest'
import worker from '../src/app'
import { normalizeTarget } from '../src/libs/target'
import type { Env } from '../src/types'

const base = 'https://test.local'
const testEnv = env as unknown as Env

const form = (fields: Record<string, string>) => new URLSearchParams(fields)

const fetchWorker = async (path: string, init?: RequestInit) => {
  const ctx = createExecutionContext()
  const response = await worker.fetch(
    new Request(`${base}${path}`, init),
    testEnv,
    ctx,
  )
  await waitOnExecutionContext(ctx)
  return response
}

const postLink = (fields: Record<string, string>) =>
  fetchWorker('/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form(fields),
  })

beforeEach(async () => {
  await resetStorage()
})

describe('target normalization', () => {
  it('adds https to bare domains and preserves http(s) URLs', () => {
    expect(normalizeTarget('example.com/path')).toBe('https://example.com/path')
    expect(normalizeTarget('  https://example.com/path  ')).toBe(
      'https://example.com/path',
    )
  })

  it('rejects unsafe schemes, control characters, and invalid values', () => {
    expect(normalizeTarget('javascript:alert(1)')).toBeNull()
    expect(normalizeTarget('ftp://example.com/file')).toBeNull()
    expect(normalizeTarget('hello world')).toBeNull()
    expect(normalizeTarget('https://example.com/\nX-Test: yes')).toBeNull()
    expect(normalizeTarget('')).toBeNull()
  })
})

describe('redirect worker', () => {
  it('serves the form with security headers', async () => {
    const response = await fetchWorker('/')
    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer')
    expect(response.headers.get('X-Frame-Options')).toBe('DENY')
    expect(response.headers.get('Content-Security-Policy')).toContain(
      "frame-ancestors 'none'",
    )
  })

  it('creates a link using the request origin and redirects to it', async () => {
    const created = await postLink({
      url: 'example.com/path',
      slug: 'test-link',
    })
    expect(created.status).toBe(200)
    expect(await created.text()).toContain('test.local/test-link')

    const redirected = await fetchWorker('/test-link', {
      redirect: 'manual',
    })
    expect(redirected.status).toBe(302)
    expect(redirected.headers.get('Location')).toBe('https://example.com/path')
  })

  it('returns JSON and text representations on request', async () => {
    await postLink({ url: 'https://example.com/path', slug: 'test-link' })

    const json = await fetchWorker('/test-link?json')
    expect(json.status).toBe(200)
    expect(await json.json()).toEqual({
      slug: 'test-link',
      url: 'https://example.com/path',
    })

    const text = await fetchWorker('/test-link?text')
    expect(await text.text()).toBe('https://example.com/path')
  })

  it('rejects invalid targets and reserved slugs', async () => {
    const invalidTarget = await postLink({
      url: 'javascript:alert(1)',
      slug: 'test-link',
    })
    expect(invalidTarget.status).toBe(400)

    const invalidSlug = await postLink({
      url: 'https://example.com',
      slug: 'favicon.png',
    })
    expect(invalidSlug.status).toBe(400)
  })

  it('supports PUT creation and returns styled errors', async () => {
    const put = await fetchWorker(
      `/put-link?to=${encodeURIComponent('example.org')}`,
      {
        method: 'PUT',
      },
    )
    expect(put.status).toBe(200)

    const redirected = await fetchWorker('/put-link', {
      redirect: 'manual',
    })
    expect(redirected.status).toBe(302)
    expect(redirected.headers.get('Location')).toBe('https://example.org/')

    const missing = await fetchWorker('/missing')
    expect(missing.status).toBe(404)
    expect(await missing.text()).toContain('404 Page Not Found')
  })

  it('clears more than one KV page during scheduled cleanup', async () => {
    const total = 1001
    await Promise.all(
      Array.from({ length: total }, (_, index) =>
        testEnv.road.put(`bulk-${index}`, `https://example.com/${index}`),
      ),
    )
    await testEnv.road.put('ids', `${total}`)

    const controller = createScheduledController({
      scheduledTime: new Date(),
      cron: '0 4 * * *',
    })
    const ctx = createExecutionContext()
    await worker.scheduled(
      controller as unknown as ScheduledEvent,
      testEnv,
      ctx,
    )
    await waitOnExecutionContext(ctx)

    expect(await testEnv.road.get('ids')).toBeNull()
    expect(await testEnv.road.get('bulk-0')).toBeNull()
    expect(await testEnv.road.get(`bulk-${total - 1}`)).toBeNull()
  }, 20_000)
})
