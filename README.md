# dsh-at

DSH（DeepSeek Harness）输入框 `@` 路径/文件引用插件。

在任意 session 的聊天输入框输入 `@`，弹出该 session 工作目录下的文件与目录候选菜单，支持逐级深入、家目录（`@~`）与上级目录（`@..`）引用，选中后以 `@路径` 形式插入草稿。

## 功能

- `@` / `@.` — 列出当前 session 工作目录（按发问 session 各自的 `cwd` 解析，非插件所属 session）
- `@~` — 列出家目录（`~` 翻译为真实家目录路径；标签保持 `~/...` 形式）
- `@..` — 列出上一级目录（标签 `../...` 形式）
- 前缀过滤（边输边筛，大小写不敏感）；隐藏 `.` 开头条目（显式输入 `.` 可见）
- 目录在前、文件在后，各按字母排序；单次最多 500 条
- 选目录 → 插入 `@dir/`，token 延续，继续选择/输入下一级（配合补丁 02 自动弹下一级）
- 选文件 → 插入 `@path/file.txt `（空格收尾完成引用）
- 草稿中的 `@path` token 有 chip 装饰（lexicon）
- 菜单与 composer 输入框同宽，路径列弹性自适应（CSS 注入）
- 错误 / 空结果显示可见诊断行，而不是菜单闪退

## 安装（静态插件形态，web profile）

```bash
# 1) 依赖安装到 profile
cd ~/.dsh/profiles/web
pnpm add github:dmz2922990/dsh-at

# 2) 挂载两行到 cordis.patch.yml（host 服务 + web API；client bundle 由
#    package.json 的 dsh.client 声明自动装载）：
# - insert:
#     - id: dsh-at
#       name: dsh-at
#     - id: dsh-at-web
#       name: dsh-at/webapi

# 3) 重启 dsh web
```

| 入口 | 依赖（inject） | 职责 |
|---|---|---|
| `index.mjs` | `fs`、`sessions` | 提供 `atpath` 服务（list：按 session cwd、`~`/`..`/`.` 解析、前缀过滤、目录在前） |
| `webapi.mjs` | `webServer`、`atpath` | `/dsh-at/api/list?query=&sessionId=` JSON API |
| `client.js`（web bundle） | `inputTriggers` | 注册 `@` 触发源：候选菜单、逐级选择、chip 装饰、菜单宽度样式 |

## 动态插件形态（备选）

会话内用 `cordis_define`：`plugin/host.js` / `plugin/client.js` 分别作为 `code.host` / `code.client`，`cordis_run` 激活（依赖动态运行时的 `host.call` / `styles.insert` 内建）。

## 产品补丁（`patches/`）

两项体验依赖对 DSH 部署内编译产物的最小补丁（`node_modules` 下对应包的 `lib/client.js`），**DSH 升级/重装会被覆盖，需重打**：

```bash
cd <DSH 部署根目录>   # 即 npx 缓存中 @deepseek-ai 所在目录
git apply --whitespace=nowarn /path/to/dsh-at/patches/01-input-trigger-at-token-boundary.patch
git apply --whitespace=nowarn /path/to/dsh-at/patches/02-conversation-retrack-after-insert.patch
```

- **01** `ui-input-trigger`：`@` token 内（无空白回溯到合法 `@`）的 `/` 不再触发 slash 技能菜单 —— 使 `@~/`、`@../`、`@my-dir/` 等标点后紧跟 `/` 的路径可正常输入与续选。
- **02** `ui-conversation`：`slash/input-insert-text` 应用成功后重跑触发检测 —— 选目录后自动弹出下一级候选菜单。

打补丁后需**刷新页面**（产品包不走 HMR）。

## Host 服务 API

`index.mjs` 挂载后提供服务 `atpath`：

```js
ctx.atpath.list(query, sessionId?) // -> { items: [{name, type}], root, base, rootSource }
```

## 已知边界

- `/` 边界规则（`user@host`、URL 内 `/` 不触发等）除 `@` token 内（补丁 01）外保持产品原行为。
- 家目录从 workspace/cwd 按 `/Users/<user>`、`/home/<user>` 标准布局推导（受限宿主环境无 `os.homedir`）。
- 菜单样式注入依赖 `ui-input-trigger` 的哈希类名（`_3e4SsG_*`），随该包版本变化需更新选择器。

## License

MIT
