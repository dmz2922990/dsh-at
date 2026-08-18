// dsh-at host half: @ 路径引用的目录列举服务。
// 提供 Cordis 服务 `atpath.list(query, sessionId)`，按发问 session 的 cwd
// 解析（回退 workspaceRoot、'.'）；支持前导 `~`（翻译为真实家目录）与
// `..` / `.` 段（交给 fs.resolve）。

export const inject = ['fs', 'sessions']

// 受限宿主环境没有 os.homedir：从已知绝对路径按标准布局推导家目录。
function guessHome(p) {
  if (typeof p !== 'string' || p.length === 0) return undefined
  const m = /^\/(?:Users|home)\/[^/]+/.exec(p)
  return m === null ? undefined : m[0]
}

export function apply(ctx) {
  const fs = ctx.fs
  const sessions = ctx.sessions

  async function list(query, sessionId) {
    query = typeof query === 'string' ? query : ''

    // 以「发问 session」的 cwd 为基准，@ 在每个 session 都指向其工作目录。
    let root
    let rootSource = 'fallback'
    try {
      const session = sessionId !== undefined ? sessions.get(sessionId) : undefined
      const cwd = session !== undefined && session.header !== undefined && typeof session.header.cwd === 'string' ? session.header.cwd : undefined
      if (cwd !== undefined) { root = cwd; rootSource = 'session-cwd' }
    } catch (err) {
      ctx.logger?.warn?.('dsh-at: cwd lookup failed', err)
    }
    if (root === undefined) {
      const sp = ctx.get('sandboxPolicy')
      if (sp !== undefined && typeof sp.workspaceRoot === 'string') { root = sp.workspaceRoot; rootSource = 'workspaceRoot' }
    }
    if (root === undefined) root = '.'

    // 'a/b/c' → 目录部分 'a/b' + 前缀 'c'
    let dirQuery = query
    let prefix = ''
    const slash = Math.max(query.lastIndexOf('/'), query.lastIndexOf('\\'))
    if (slash >= 0) {
      dirQuery = query.slice(0, slash)
      prefix = query.slice(slash + 1)
    }

    // 前导 '~' 翻译为真实家目录解析；标签仍保留 '~' 前缀以便继续选择。
    let base = root
    let rest = dirQuery
    if (dirQuery === '~') {
      const home = guessHome(root)
      if (home !== undefined) { base = home; rest = '' }
    } else if (dirQuery.indexOf('~/') === 0 || dirQuery.indexOf('~\\') === 0) {
      const home = guessHome(root)
      if (home !== undefined) { base = home; rest = dirQuery.slice(2) }
    }
    // fs.resolve 拒绝空路径（FS_NOT_FOUND）——空目录段即「基准目录本身」。
    const resolvePath = rest.length > 0 ? rest : '.'
    const lower = prefix.toLowerCase()

    const target = await fs.resolve(resolvePath, { cwd: base })
    const entries = await fs.listDir(target)
    const dirs = []
    const files = []
    for (const entry of entries) {
      if (entry === null || entry === undefined) continue
      if (entry.type !== 'file' && entry.type !== 'directory') continue
      if (!entry.name.toLowerCase().startsWith(lower)) continue
      // 隐藏 '.' 开头条目，除非用户显式输入了前导 '.'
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
    return { items, root, base, rootSource }
  }

  ctx.provide('atpath', { list })
  ctx.logger?.info?.('dsh-at: atpath service registered')
}
