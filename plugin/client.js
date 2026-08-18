return {
  inject: ['inputTriggers'],
  apply(ctx) {
    // Menu spans the composer width; the path column takes the available
    // space (product default caps itemName at 40%); the type label shrinks
    // to content width.
    const cssDispose = styles.insert(
      '._3e4SsG_menu{width:100%;max-width:min(100%,calc(100vw - 24px))}' +
      '._3e4SsG_itemName{max-width:none;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '._3e4SsG_itemDescription{flex:0 0 auto;max-width:none}'
    )

    const buckets = new Map()
    function bucket(sessionId) {
      let b = buckets.get(sessionId)
      if (b === undefined) {
        b = { paths: new Set(), listeners: new Set() }
        buckets.set(sessionId, b)
      }
      return b
    }
    function notify(sessionId) {
      const b = buckets.get(sessionId)
      if (b === undefined) return
      for (const listener of Array.from(b.listeners)) {
        try { listener() } catch (err) { console.error('atpath listener failed', err) }
      }
    }

    const dispose = ctx.inputTriggers.registerSource({
      trigger: '@',
      name: 'files',
      order: 100,
      async candidates(session, req) {
        if (req.signal.aborted) return []
        let res
        try {
          res = await host.call('atpath.list', { query: req.query, sessionId: session.sessionId })
        } catch (err) {
          console.error('atpath.host failed', err)
          return [{ name: '@ 引用后端不可用', description: String(err && err.message ? err.message : err).slice(0, 100) }]
        }
        const items = res !== null && res !== undefined && Array.isArray(res.items) ? res.items : null
        if (items === null) {
          return [{ name: '@ 引用后端返回异常', description: 'items 缺失' }]
        }
        if (items.length === 0) {
          return [{ name: req.query.length > 0 ? ('无匹配: ' + req.query) : '(目录为空)', description: '无候选' }]
        }
        const b = bucket(session.sessionId)
        let changed = false
        const out = []
        for (const item of items) {
          if (item === null || item === undefined || typeof item.name !== 'string') continue
          if (!b.paths.has(item.name)) { b.paths.add(item.name); changed = true }
          out.push({
            name: item.name,
            hint: item.type === 'directory' ? item.name + '/' : item.name,
            description: item.type === 'directory' ? '目录' : '文件',
          })
        }
        if (changed) notify(session.sessionId)
        return out
      },
      onPick(pick) {
        // Diagnostic rows are inert: the menu closes, the draft is untouched.
        if (pick.candidate.description === '无候选' || pick.candidate.name.indexOf('不可用') >= 0 || pick.candidate.name.indexOf('异常') >= 0) {
          return 'handled'
        }
        // Directories keep the trailing '/' so the token continues and the
        // menu offers the next path segment; files end with a space.
        const isDir = pick.candidate.description === '目录'
        const text = '@' + pick.candidate.name + (isDir ? '/' : ' ')
        return { text: text }
      },
      lexicon(session) {
        const b = buckets.get(session.sessionId)
        if (b === undefined || b.paths.size === 0) return undefined
        return Array.from(b.paths)
      },
      subscribeLexicon(session, listener) {
        const b = bucket(session.sessionId)
        b.listeners.add(listener)
        return () => { b.listeners.delete(listener) }
      },
    })
    ctx.effect(() => dispose)
    ctx.effect(() => cssDispose)
  },
}
