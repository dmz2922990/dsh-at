/**
 * dsh-at browser bundle, in the DSH client module format:
 * `window.__ModuleLoader__.load({ id, factory })`.
 * The kernel adopts `module.exports` (an object with `apply`) as the plugin.
 *
 * Registers the '@' trigger source on the input trigger pipeline: directory
 * / file candidates from the host half's /dsh-at/api/list. The menu spans
 * the composer width and the path column adapts (the product default caps
 * itemName at 40%, which fully ellipsizes deep paths).
 */

window.__ModuleLoader__.load({
	id: "dsh-at",
	factory: () => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		var CSS = ''
			+ '._3e4SsG_menu{width:100%;max-width:min(100%,calc(100vw - 24px))}'
			+ '._3e4SsG_itemName{max-width:none;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
			+ '._3e4SsG_itemDescription{flex:0 0 auto;max-width:none}';

		async function listFromHost(query, sessionId) {
			const url = '/dsh-at/api/list?query=' + encodeURIComponent(query) + '&sessionId=' + encodeURIComponent(sessionId)
			const r = await fetch(url)
			if (!r.ok) throw new Error('HTTP ' + r.status)
			return r.json()
		}

		function apply(ctx) {
			const style = document.createElement('style')
			style.textContent = CSS
			document.head.appendChild(style)
			ctx.effect(() => () => { style.remove() }, 'dsh-at client css')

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
					try { listener() } catch (err) { console.error('dsh-at listener failed', err) }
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
						res = await listFromHost(req.query, session.sessionId)
					} catch (err) {
						console.error('dsh-at host failed', err)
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
					// 诊断行不落草稿：菜单关闭即可。
					if (pick.candidate.description === '无候选' || pick.candidate.name.indexOf('不可用') >= 0 || pick.candidate.name.indexOf('异常') >= 0) {
						return 'handled'
					}
					// 目录保留尾部 '/' 使 token 延续、菜单继续下一级；
					// 文件以空格收尾完成引用。
					const isDir = pick.candidate.description === '目录'
					return { text: '@' + pick.candidate.name + (isDir ? '/' : ' ') }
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
			ctx.effect(() => dispose, 'dsh-at trigger source')
		}
		exports.apply = apply;
		exports.inject = ['inputTriggers'];
		return module.exports;
	},
});
