# 工具链升级与发布防护

## 需求与验收

| 需求                                                 | 验收                                                                                                                                            |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| R1 统一本地、CI 和 Vercel 的 Node 主版本与 pnpm 版本 | Pixi 锁定本地工具链，CI 读取 `.nvmrc` 和 `packageManager`，Vercel 安装命令读取同一 pnpm 声明。Windows 和 Linux 的干净副本均验证冻结安装和构建。 |
| R2 修复已发现的依赖漏洞                              | 升级受影响的生产依赖，冻结锁文件，在发布门禁中要求生产依赖审计通过。                                                                            |
| R3 控制公开 API 的资源消耗                           | 搜索、CSP 报告、Agent 投稿均有进程级请求额度。CSP 和投稿以流式方式执行实际字节上限。保留正常搜索、浏览器报告和一次性票据语义。                  |
| R4 保留关键流程                                      | 单元、类型、格式、迁移、浏览器及生产模式测试通过。保留当前缓存时效、CSP、已提交源码快照和人工审核边界。                                         |

## 实现计划

1. 核对仓库文档、Next.js 内置指南、GitHub Spec Kit 1.4.7、npm 审计和 Vercel 工具链文档。
2. 更新依赖和 pnpm 配置，生成 Pixi 与 pnpm 锁文件，统一 CI、云端安装和本地发布命令。CI 和发布共用质量门禁。
3. 在 API 请求入口限制资源，将正文上限实现共用。通过聚焦测试验证限流状态边界、合法请求和无 `Content-Length` 的正文。
4. 用独立工作目录复现 Windows 和 Linux 安装、构建、测试与审计。Vercel 资源区域和跨实例限流通过云端配置另行验证。

每项需求对应一项实现和验收。R3 无需生产数据库迁移，部署步骤继续遵守现有发布手册。

## 运行说明

- 用 `pixi run --locked install` 安装依赖，`pixi run --locked check` 运行与发布共用的门禁。门禁先校验工具版本和依赖锁文件，再审计生产和开发依赖。
- CI 使用 `.nvmrc` 和 `packageManager`。Vercel 使用 `engines.node` 选择 Node 主版本，并通过 `npm run install:vercel` 使用清单里的 pnpm 版本执行冻结安装。
- Windows 的开发和构建命令默认使用 Webpack，避免 Turbopack 生成的外部包链接在本机无法读取。Linux 和 Vercel 使用 Next.js 默认的 Turbopack。
- 公开接口配额按一分钟计。搜索每 IP 120 次、每进程 600 次，CSP 报告每 IP 30 次、每进程 240 次，Agent 投稿每 IP 30 次、每进程 300 次。每 IP 额度只读取 Vercel 提供的客户端地址。跨实例的统一配额由 Vercel Firewall 配置。

## 版本维护

| 改动       | 更新的声明                                                                                           | 生成锁文件                                                                                 |
| ---------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Node.js    | `.nvmrc` 和 `pixi.toml` 的精确版本。跨主版本时同步 `package.json` 的 `engines.node` 和 `@types/node` | `pixi lock`。如果同时调整 `@types/node`，运行 `pixi run pnpm install --no-frozen-lockfile` |
| pnpm       | `pixi.toml` 的精确版本和 `package.json` 的 `packageManager`                                          | `pixi lock`，然后运行 `pixi run pnpm install --no-frozen-lockfile`                         |
| 应用依赖   | `package.json`。修复传递依赖时优先更新引入它的包                                                     | `pixi run pnpm install --no-frozen-lockfile`                                               |
| Vercel CLI | `scripts/deploy-production.mjs` 内的发布工具版本                                                     | 验证新 CLI 能登录并查询项目，再用发布脚本验证                                              |

每次升级后运行 `pixi run --locked install` 和 `pixi run --locked check`，一起提交变更的声明与锁文件。升级 Next.js、React 或 Playwright 后，再运行开发与生产模式的浏览器测试。Playwright 升级时用 `pixi run pnpm exec playwright install chromium` 安装与新版本配套的浏览器。

本地和 CI 要求精确的 Node.js 与 pnpm 版本。Vercel 使用同一 Node.js 主版本并自行管理补丁版本，安装时使用 `packageManager` 指定的精确 pnpm 版本。
