/**
 * dsh-at — DSH @ 路径引用插件（Host 半，静态 Cordis 插件形态）
 *
 * 以 Cordis 服务形式暴露 atpath 列举能力，供宿主组合或测试使用。
 * 交互实现（输入框 @ 触发菜单）以动态插件形态分发，见 plugin/client.js。
 */
export const inject = ['fs']

export function apply(ctx) {
  function guessHome(p) {
    if (typeof p !== 'string' || p.length === 0) return undefined
    const m = /^\/(?:Users|home)\/[^/]+/.exec(p)
    return m === null ? undefined : m[0]
  }

  async function list(query, sessionId) {
    let root
    try {
      const sessions = ctx.get('sessions')
      const session = sessionId !== undefined && sessions !== undefined ? sessions.get(sessionId) : undefined
      const cwd = session !== undefined && session.header !== undefined && typeof session.header.cwd === 'string' ? session.header.cwd : undefined
      if (cwd !== undefined) root = cwd
    } catch {
      /* ignore */
    }
    if (root === undefined) {
      const sp = ctx.get('sandboxPolicy')
      if (sp !== undefined && typeof sp.workspaceRoot === 'string') root = sp.workspaceRoot
    }
    if (root === undefined) root = '.'

    let dirQuery = query
    let prefix = ''
    const slash = Math.max(query.lastIndexOf('/'), query.lastIndexOf('\\'))
    if (slash >= 0) {
      dirQuery = query.slice(0, slash)
      prefix = query.slice(slash + 1)
    }

    let base = root
    let rest = dirQuery
    if (dirQuery === '~') {
      const home = guessHome(root)
      if (home !== undefined) { base = home; rest = '' }
    } else if (dirQuery.indexOf('~/') === 0 || dirQuery.indexOf('~\\') === 0) {
      const home = guessHome(root)
      if (home !== undefined) { base = home; rest = dirQuery.slice(2) }
    }
    const resolvePath = rest.length > 0 ? rest : '.'
    const lower = prefix.toLowerCase()

    const target = await ctx.fs.resolve(resolvePath, { cwd: base })
    const entries = await ctx.fs.listDir(target)
    const dirs = []
    const files = []
    for (const entry of entries) {
      if (entry === null || entry === undefined) continue
      if (entry.type !== 'file' && entry.type !== 'directory') continue
      if (!entry.name.toLowerCase().startsWith(lower)) continue
      if (entry.name.startsWith('.') && !prefix.startsWith('.')) continue
      const rel = dirQuery.length > 0 ? dirQuery + '/' + entry.name : entry.name
      if (entry.type === 'directory') dirs.push(rel)
      else files.push(rel)
    }
    dirs.sort()
    files.sort()
    const limit = 500
    const items = []
    for (const name of dirs) {
      if (items.length >= limit) break
      items.push({ name, type: 'directory' })
    }
    for (const name of files) {
      if (items.length >= limit) break
      items.push({ name, type: 'file' })
    }
    return { items, root, base }
  }

  ctx.provide('atpath', { list })
}
