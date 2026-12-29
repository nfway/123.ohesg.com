# 123.ohesg.com — ohESG 123（ESG 中文网址导航）

规范主地址：**`https://ohesg.com/123/`**（主站透明反代到独立部署的纯静态站点）。后续若启用短域名 `123.ohesg.com`，仅做 **301 跳转**到 `https://ohesg.com/123/`，不做 SEO 权重迁移。

## 技术栈选型与理由

- **Astro 7 纯静态 SSG（`base: '/123'`）**：与 `blog.ohesg.com` 完全一致，零运行时服务端成本、秒级构建（270+ 页面几秒完成）、首屏纯 HTML 极利于百度/Google 抓取。
- **TypeScript + JSON 数据层**：网址词条集中在 `src/data/directory.ts`，266 份国内外机构与标准法规档案存储在 `src/data/institutions/`（`institutions.json` 与 `profiles/*.json`），维护门槛低、改 PR 直观。
- **零框架轻量原生 JS**：即搜即得（`/` 快捷键聚焦）、地区筛选、星标置顶与最近访问（纯 `localStorage`，无需登录后端）。
- **双平台兼容部署**：已内置 `vercel.json` 与 `netlify.toml`，部署到任一平台即可配合主站 `ESG/netlify.toml` 反代上线。

## 目录结构

- `src/lib/site.ts`：站点标题、域名、`/123` 路径前缀、GA4 与自建 Umami 配置
- `src/data/directory.ts`：中文 ESG 网址导航分类与词条（唯一数据源）
- `src/data/institutions/`：266 份机构与标准法规 JSON 数据（`institutions.json`、`categories.json`、`relations.json`、`profiles/*.json`）
- `src/layouts/BaseLayout.astro`：统一页头、页脚、样式变量与生产环境统计脚本
- `src/pages/index.astro`：高密度中文网址导航首页（搜索 + 筛选 + 我的常用 + 分类网格）
- `src/pages/institutions/index.astro`：266 份机构与准则百科列表页
- `src/pages/institutions/[slug].astro`：266 个机构与标准法规独立详情页
- `src/pages/about.astro`：编制说明、信源核验口径与纠错机制页
- `src/pages/sitemap.xml.ts` / `src/pages/llms.txt.ts`：单文件 sitemap 与 GEO/LLM 摘要
- `scripts/stamp-tools.mjs`：构建前自动更新 `public/tools/{wechat,typeset}/` 静态资源 `?v=` 版本戳
- `scripts/test-tools.mjs`：工具页脚本一致性、内联语法、Markdown/排版引擎与 IME 保护回归测试
- `scripts/check-links.mjs`：外链可用性巡检脚本（Node 20+ 原生 `fetch`）

## 常用命令

```bash
npm install
npm run dev          # 本地开发预览
npm run build        # 生产构建到 dist/
npm run preview      # 预览构建产物
npm run stamp        # 更新 wechat / typeset 静态资源 ?v= SHA-256 版本戳
npm run test:tools   # 运行工具脚本与 IME 保护回归测试
npm run check:links  # 巡检 directory.ts 中的外链可用性
```

## 上线接入步骤（待独立部署后执行）

1. 将本仓库推至 GitHub，并连接 **Vercel** 或 **Netlify** 自动构建（Build: `npm run build`, Output: `dist`）。
2. 在主站 `ESG/netlify.toml` 的代理段（位于 `/*` 兜底规则之前）新增以下规则，将 `<DEPLOY_ORIGIN>` 替换为实际部署域名：

```toml
# ---- /tool/nav/ 历史路径 301 迁移到 /123/ ----
[[redirects]]
  from = "/tool/nav"
  to = "https://ohesg.com/123/"
  status = 301
  force = true

[[redirects]]
  from = "/tool/nav/*"
  to = "https://ohesg.com/123/:splat"
  status = 301
  force = true

# ---- 123 sitemap 地址统一 ----
[[redirects]]
  from = "/123/sitemap-index.xml"
  to = "https://ohesg.com/123/sitemap.xml"
  status = 301
  force = true

# ---- 123 (Astro, Vercel/Netlify) ----
[[redirects]]
  from = "/123"
  to = "https://<DEPLOY_ORIGIN>/"
  status = 200
  force = true

[[redirects]]
  from = "/123/*"
  to = "https://<DEPLOY_ORIGIN>/:splat"
  status = 200
  force = true
```

3. （可选）以后若对外启用 `123.ohesg.com`，仅在该子域名部署一条全量 301 指向 `https://ohesg.com/123/`。

## 排版与信息密度规范

1. **正文自然换行至容器边界**：机构简介、整合脉络说明、详情页摘要等段落文字（例如「国际可持续准则理事会（2021 成立）是标准制定方体系下的机构，服务企业、面向投资者。2020 后兴起，截至 2026 在标准制定方领域逐步获得国际认可。」）必须铺满所在容器可用宽度，到达容器边界后再自然分行；禁止对这类正文段落施加过窄的 `max-width` 限制或提前手动折行。
2. **网址导航高信息密度（简写优先 + 悬浮提示）**：作为高频速查网址导航，列表卡片与索引项应减少冗长全称占位，优先展示从业者常用简写（如 `财政部`、`证监会`、`上交所`、`MSCI ESG`、`CDP`、`SBTi`、`EU CBAM`、`WBCSD` 等），提升单屏可见信息量。
3. **鼠标滑过提示完整信息**：所有使用简写或紧凑截断的导航入口、机构卡片、图谱节点与关联条目，均须提供鼠标滑过提示文本（原生 `title` 及悬浮 tooltip），在悬停/聚焦时完整展示官方全称、中文说明、域名或存续状态；同时搜索索引仍须完整匹配官方全称与简写。
4. **直达 ESG 细分专题页**：部委、监管与交易所入口禁止只放根域名官网首页（如 `www.mof.gov.cn`、`www.mee.gov.cn`），必须直达对应的可持续披露准则、应对气候变化、双碳、社会责任或绿色金融业务司局/专题栏目页。
