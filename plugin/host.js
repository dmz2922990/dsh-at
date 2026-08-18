return {
  inject: ['fs'],
  apply(ctx) {
    // Derive the user's home directory from a known absolute path using the
    // standard macOS/Linux layouts (the restricted host env has no os.homedir).
    function guessHome(p) {
      if (typeof p !== 'string' || p.length === 0) return undefined
      const m = /^\/(?:Users|home)\/[^/]+/.exec(p)
      return m === null ? undefined : m[0]
    }

    const dispose = harness.handle('atpath.list', async (args) => {
      const query = args !== null && args !== undefined && typeof args.query === 'string' ? args.query : ''

      // Resolve the base directory from the ASKING session's own cwd, so @
      // references work in every session, not just this plugin's owner.
      let root
      let rootSource = 'fallback'
      try {
        const sessions = ctx.get('sessions')
        const sid = args !== null && args !== undefined && typeof args.sessionId === 'string' ? args.sessionId : undefined
        const session = sid !== undefined && sessions !== undefined ? sessions.get(sid) : undefined
        const cwd = session !== undefined && session.header !== undefined && typeof session.header.cwd === 'string' ? session.header.cwd : undefined
        if (cwd !== undefined) { root = cwd; rootSource = 'session-cwd' }
      } catch (err) {
        console.error('atpath cwd lookup failed', err)
      }
      if (root === undefined) {
        const sp = ctx.get('sandboxPolicy')
        if (sp !== undefined && typeof sp.workspaceRoot === 'string') { root = sp.workspaceRoot; rootSource = 'workspaceRoot' }
      }
      if (root === undefined) root = '.'

      // Split 'a/b/c' into dir part 'a/b' and prefix 'c'.
      let dirQuery = query
      let prefix = ''
      const slash = Math.max(query.lastIndexOf('/'), query.lastIndexOf('\\'))
      if (slash >= 0) {
        dirQuery = query.slice(0, slash)
        prefix = query.slice(slash + 1)
      }

      // Translate a leading '~' to the real home directory for resolution,
      // but keep the '~'-prefixed label for display and continued picks.
      // '..' and '.' segments pass through to fs.resolve untouched.
      let base = root
      let rest = dirQuery
      if (dirQuery === '~') {
        const home = guessHome(root)
        if (home !== undefined) { base = home; rest = '' }
      } else if (dirQuery.indexOf('~/') === 0 || dirQuery.indexOf('~\\') === 0) {
        const home = guessHome(root)
        if (home !== undefined) { base = home; rest = dirQuery.slice(2) }
      }
      // fs.resolve rejects empty paths (FS_NOT_FOUND) — an empty dir query
      // means 'the base directory itself'.
      const resolvePath = rest.length > 0 ? rest : '.'
      const lower = prefix.toLowerCase()

      try {
        const target = await ctx.fs.resolve(resolvePath, { cwd: base })
        const entries = await ctx.fs.listDir(target)
        const dirs = []
        const files = []
        for (const entry of entries) {
          if (entry === null || entry === undefined) continue
          if (entry.type !== 'file' && entry.type !== 'directory') continue
          if (!entry.name.toLowerCase().startsWith(lower)) continue
          // Hide dot-entries unless the user explicitly typed the leading dot.
          if (entry.name.startsWith('.') && !prefix.startsWith('.')) continue
          const rel = dirQuery.length > 0 ? dirQuery + '/' + entry.name : entry.name
          if (entry.type === 'directory') dirs.push(rel)
          else files.push(rel)
        }
        dirs.sort()
        files.sort()
        // List everything under the queried directory (dirs first, then
        // files); a high safety cap keeps pathological trees bounded.
        const limit = 500
        const items = []
        for (const name of dirs) {
          if (items.length >= limit) break
          items.push({ name: name, type: 'directory' })
        }
        for (const name of files) {
          if (items.length >= limit) break
          items.push({ name: name, type: 'file' })
        }
        return { items: items, root: root, base: base, rootSource: rootSource }
      } catch (err) {
        console.error('atpath.list failed for base', base, err)
        return { items: [], root: root, base: base, rootSource: rootSource, error: String(err && err.message ? err.message : err).slice(0, 200) }
      }
    })
    ctx.effect(() => dispose)
  },
}
