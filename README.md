# portal

acongm Platform v2 文档站 — Next.js + Fumadocs。

## 结构

```
portal/
├── apps/web/          # Next.js 应用（Fumadocs UI）
│   └── vendor/        # 认证、导航、对话等共享包的固定版本
├── content/docs/      # 文档内容（MDX + meta.json）
└── scripts/           # 文档迁移脚本
```

## 本地开发

```bash
pnpm install
pnpm dev
```

访问 http://localhost:3000/docs

## 独立站与 Shell

`www.acongm.com` 使用 Next App Router 独立渲染。相同部署的 [联邦清单](https://www.acongm.com/mf/mf-manifest.json) 通过 Rsbuild 和 Module Federation 暴露 `portal/Module`。Shell 在 Portal、文档两个容器中分别调用 `mount`，每个容器独占 React 19 根。项目切换保留组件状态，宿主释放实例才调用 `unmount`。

Shell 将首页的文档链接与顶栏文档入口交给同一个阅读实例。带有 `data-project="portal"` 和 `data-project="docs"` 的宿主负责展示和隐藏各自的容器，切换时保留页面节点。旧宿主允许两个入口分别打开文章，隐藏时会移除对应的 DOM，避免重复锚点。切文章时保留领域目录，标题和目录选中项立即跟随地址变化，正文分块加载完成后恢复阅读位置。

首页、文章和目录共用组件。两种构建读取同一个 `content/docs` 目录、Fumadocs 配置和摘要索引。联邦入口使用原站路径匹配文章，正文按页加载；搜索、标题、侧栏与导航通过 `ProjectBridge` 对接，API 前缀由宿主提供。只有独立站使用 Next 路由。

- `pnpm build` 生成联邦产物和 Next 站点，最后逐项校验两者的文章 URL 并检查清单。
- Next 在服务端读取公开摘要索引。联邦构建把可复用的摘要和对应 MDX 一起分包，打开文档时仅加载该篇。构建检查会验证缓存摘要齐全，并阻止不同文章的缓存摘要进入同一个脚本。
- 本地联调先运行 `pnpm build:ai:v1 && pnpm --filter web build:remote`，再运行 `pnpm dev`。联邦入口位于 `http://localhost:3000/mf/mf-manifest.json`。
- `pnpm exec playwright test e2e/portal-remote.spec.ts e2e/portal-header.spec.ts e2e/summary.spec.ts` 使用真实联邦构建和模拟宿主、登录及摘要服务。

## 文档阅读助手

`DocChatEmbed` 按文档路径挂载 `@acongm-peng/chat-ui/docs`。首次打开抽屉时加载对话面板、提取当前正文，并根据用户和文档对应的 `chatId` 恢复历史。关闭后重开保留草稿和当前选择。下文列出独立站的接口路径，联邦入口使用宿主传入的 API 前缀。

- 刷新后从 `GET /api/chats/:id` 恢复已保存的消息。历史读取失败时，重试成功后才能继续发送。
- 已登录用户打开抽屉时，由 `@acongm-peng/auth-client` 通过 `GET /api/user/settings` 读取模型偏好。切回仍打开的联邦助手时重新读取偏好。
- 发送消息走 `POST /api/chats/:id/messages/stream`。未手动选择时省略 `model`，由服务端使用默认值。手动选择只应用于对话，不改写账号设置。

更新共享包时核对 `apps/web/vendor` 的文件、`apps/web/package.json` 和根目录 `package.json` 中的 `pnpm.overrides`，再用 pnpm 更新锁文件。浏览器回归运行 `pnpm exec playwright test e2e/quality-gate-smoke.spec.ts e2e/portal-header.spec.ts`。

## 文档迁移

从 `Acongm/vuepress` 的 `docs/` 复制到 `content/docs/`（不修改 vuepress 仓库）：

```bash
# 默认从 /tmp/vuepress-src/docs 读取，或指定路径
pnpm migrate:docs
# 或
node scripts/migrate-docs.mjs /path/to/vuepress/docs
```

迁移脚本会：

1. 复制 Markdown，跳过 `.vuepress`
2. `README.md` → `index.mdx`，自动补充 `title` frontmatter
3. 根据 vuepress sidebar 生成各目录 `meta.json`

更新 sidebar 映射时，先重新提取：

```bash
node scripts/extract-sidebar.mjs /path/to/vuepress/docs
```

## 构建与部署

### 本仓库（portal）→ Vercel

线上站点由 **Vercel** 构建与托管，不是 GitHub Pages。

| 步骤 | 命令 / 配置 |
|------|-------------|
| Root Directory | `apps/web`（必填） |
| 安装 | `cd ../.. && pnpm install` |
| 构建 | `cd ../.. && pnpm build`（见 `apps/web/vercel.json`） |
| 推送 `main` | 自动触发 Production 部署 |

构建和类型检查离线生成允许读取的文档清单，构建同时刷新目录与历史快照索引。已有摘要需与正文、模型和提示版本一致才会复用。仅在打开无历史对话的文档助手时，缺失的摘要才会通过 `POST /api/ai/summary` 按需生成。客户端仅提交文档相对路径。成功结果保存在 Next.js 数据缓存，同一实例合并并发请求，失败后等待 60 秒再试。

可在 Vercel 服务端配置 `AI_SUMMARY_ENDPOINT=https://api.acongm.com/api/ai/summary`、`PORTAL_SERVICE_ID` 和 `PORTAL_SERVICE_KEY` 使用现有服务。未配置该地址时，沿用 `AI_API_KEY`、`AI_BASE_URL` 和 `AI_MODEL` 的兼容接口。两种方式均不在 CI 调用模型。运行 `pnpm test:summary` 检查离线构建、失败重试与响应校验。

### 旧仓库（vuepress）→ GitHub Pages

历史站点 [acongm.github.io/vuepress](https://acongm.github.io/vuepress) 仍由 **vuepress 仓库** 的 GitHub Actions + gh-pages 处理，与 portal 构建链无关。内容迁移用 `pnpm migrate:docs`，不再在 portal 跑 VuePress build。

## Vercel 部署（线上预览）

### 一键导入

1. 打开 [Vercel 导入 portal 仓库](https://vercel.com/new/clone?repository-url=https://github.com/Acongm/portal)
2. **Root Directory** 设为 `apps/web`（必须）
3. Framework 会自动识别为 Next.js；`apps/web/vercel.json` 已配置 monorepo 安装/构建命令
4. 点击 Deploy，完成后访问预览 URL 的 `/docs` 路径

### 已连接仓库时

推送 `main` 分支会自动触发 Preview/Production 部署（需在 Vercel 项目设置中 Root Directory = `apps/web`）。

### 本地 CLI（可选）

```bash
# 在仓库根目录执行，需先 vercel login
npx vercel link --cwd apps/web
npx vercel --cwd apps/web
```

## 相关 Issue

- [P1-02] packages/ui-theme（Codex 主题）
- [P1-03] packages/chat-ui（ChatDrawer / ChatFullscreen）
- [P1-04] packages/kb-types
- [P1-10] ChatDrawer embed 接入文档页
- [P4-04] ChatDrawer 绑定文档 context
