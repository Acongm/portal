# Portal — Cloud Agent Instructions

## 两套构建，不要混用

| 仓库 / 站点 | 部署目标 | 构建入口 | 说明 |
|-------------|----------|----------|------|
| **Acongm/vuepress**（旧） | GitHub Pages `acongm.github.io/vuepress` | 该仓库自己的 GitHub Actions | VuePress 静态站、历史 summaries 流水线、gh-pages 发布 |
| **Acongm/portal**（本仓库） | Vercel → `www.acongm.com` | `apps/web/vercel.json` 的 `buildCommand` | Next.js + Fumadocs；**不在此仓库做 GitHub Pages 发布** |

本仓库 **没有** VuePress 编译、**没有** `vuepress/` 输出目录、**不需要** gh-pages 部署 job。`scripts/vuepress-*.json` 等仅为迁移/导航映射遗留数据，不是运行时构建链。

### Portal 生产构建（Vercel）

Root Directory 为 `apps/web`。`apps/web/vercel.json` 从仓库根执行 `pnpm build`，依次离线更新文档清单、摘要索引和模块索引，然后执行 Next.js 生产构建。构建日志 `[summary-manifest]` 应显示 `aiCalls: 0`。CI、日报和部署构建均不调用模型。

文档抽屉按需请求 `POST /api/ai/summary`。服务端仅接收清单内的原始文档路径，缓存键由文档、正文哈希、模型、服务地址以及提示和提取版本决定。环境变量和调用方式见 README 的构建与部署章节。请使用 `pnpm test:summary` 验证缓存和错误路径。

### Portal CI（GitHub Actions）

`.github/workflows/ci.yml` 仅做 **质量门禁**（typecheck、`pnpm build` 烟雾），**不替代 Vercel 部署**。不要在 portal 上复制 vuepress 的 Pages / summaries 专用 workflow。

## Git workflow

- **默认合并到 `main`**：验证通过后直接 `git push origin main`。
- 仅当用户明确要求 PR 审查时，才使用 `cursor/*` 分支 + Draft PR。
- 摘要相关改动运行 `pnpm build:ai:v1:dry-run` 和文档、对话浏览器测试。

## Daily tasks (`task/`)

资讯领域支持多种 **每日收集** 系列，共享 `task/_shared/` 框架：

| 任务 | 正文路径 | 入口 |
|------|----------|------|
| 科技资讯 | `content/docs/news/daily-news/YYYY-MM-DD.mdx` | `bash task/daily-news/scripts/generate-daily-news.sh` |
| Go 学习 | `content/docs/golang/daily-golang/lesson-NN.mdx` | `bash task/daily-golang/scripts/generate-daily-golang.sh` |

- 科技资讯标题使用 `YYYY-MM-DD｜内容精简标题`，同时保留 frontmatter `date`；禁止只有栏目名和日期、缺少内容主线的 `每日科技动态 - 日期` 模板。Go 学习仍用内容/课次导向标题，并把课次元数据写入 frontmatter。
- 落盘：`DAILY_TASK=... DAILY_INPUT_FILE=... node task/_shared/scripts/apply-daily-content.mjs`
- 正式定时：`DAILY_DRY_RUN=0 DAILY_COMMIT_PUSH=1`，build/summaries 交给 Vercel（`DAILY_RUN_BUILD=0`）

详见 `task/README.md`。

## Summaries v1（本地 / 日报 / Vercel）

- 生成：`pnpm build:ai:v1`
- 预览：`pnpm build:ai:v1:dry-run`
- 产物：`apps/web/public/summaries-v1.json`、`apps/web/public/module-index.json`
- 日报默认 `NEWS_RUN_SUMMARIES=1`，仅离线刷新清单和索引

## Portal 实施约定

- 实施前先核对当前依赖、官方示例和可维护的开源实现。优先使用公开 API。只有已验证的业务差异才保留自定义逻辑，并在 PR 中说明。
- 页面以 Fumadocs source 的路径和标题为准。消费 Auth 与 Chat 的固定版本，样式从包的公开入口导入。禁止复制共享源码。
- 当前 L5 聚焦文档显示、Chat 与登录，运行受影响的核心路径并记录环境、提交及实际结果。模拟测试和真实服务验收分别记录。保留类型检查与构建。
