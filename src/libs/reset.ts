import type { Env } from '../types'

const DELETE_BATCH_SIZE = 100

export async function reset(
  event: ScheduledEvent,
  env: Env,
  ctx: ExecutionContext,
): Promise<void> {
  console.log('开始执行定时清理任务')

  try {
    const kv = env.road
    let cursor: string | undefined
    let total = 0

    do {
      const page = await kv.list(cursor ? { cursor } : {})
      if (page.keys.length === 0) break

      for (let i = 0; i < page.keys.length; i += DELETE_BATCH_SIZE) {
        const batch = page.keys.slice(i, i + DELETE_BATCH_SIZE)
        await Promise.all(batch.map(key => kv.delete(key.name)))
      }

      total += page.keys.length
      cursor = page.list_complete ? undefined : page.cursor
    } while (cursor)

    console.log(`成功删除 ${total} 个键`)
    console.log('定时清理任务完成')
  } catch (error) {
    console.error('定时清理任务失败:', error)
    throw error
  }
}
