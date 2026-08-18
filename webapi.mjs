// dsh-at web API half（web profile）：在 /dsh-at/api/* 下挂 JSON API，
// 供浏览器 client bundle 调用。对 webServer 与 atpath 硬 inject，
// Loader 会在 apply 前解析两者（apply 时刻 ctx.get 看不到服务）。

export const inject = ['webServer', 'atpath']

export function apply(ctx) {
  const atpath = ctx.atpath
  const webServer = ctx.webServer

  const api = async (req, res) => {
    const url = new URL(req.url || '/', 'http://localhost')
    const path = url.pathname
    const method = String(req.method || 'GET').toUpperCase()
    const send = (status, value) => {
      res.statusCode = status
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.end(JSON.stringify(value))
    }
    try {
      if (method === 'GET' && path === '/dsh-at/api/list') {
        const query = url.searchParams.get('query') || ''
        const sessionId = url.searchParams.get('sessionId') || undefined
        return send(200, await atpath.list(query, sessionId))
      }
      return send(404, { error: 'not found: ' + method + ' ' + path })
    } catch (e) {
      return send(400, { error: String((e && e.message) || e) })
    }
  }

  ctx.effect(() => webServer.register({ kind: 'prefix', path: '/dsh-at/api', handler: api }), 'dsh-at web api')
  ctx.logger?.info?.('dsh-at: web api mounted at /dsh-at/api/*')
}
