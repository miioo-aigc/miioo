# miioo AI 品牌词 SEO 优化迁移手册（供 AI Agent 执行）

> 文档用途：把当前分支已经完成的 SEO 改动迁移到另一个分支。
> 目标读者：负责检查目标分支并直接修改代码的 AI Agent。
> 当前项目：React 19 + Vite 8 客户端渲染应用。
> SEO 目标：只强化 `miioo AI` 品牌词及其变体，不把应用首页改造成营销落地页，不竞争泛行业关键词。
> 索引范围：只希望搜索引擎收录 `https://miiooai.com/` 品牌首页；辅助静态页、工作区、项目详情、编辑器和分享页不进入搜索结果。

## 1. 执行原则

在目标分支实施前，必须先检查真实代码和路由，不得机械覆盖整个文件。保持以下产品约束：

1. `/` 仍是应用首页，不迁移工作台，不新增营销落地页。
2. 不改变现有 React 页面视觉、交互、登录和项目流程。
3. 首页服务器初始返回的 HTML 必须直接包含品牌正文，不能只依赖 React 执行后渲染。
4. 正式品牌名为 `miioo AI`；`miioo` 和 `miiooai` 是搜索别名；正式主域为 `https://miiooai.com/`。
5. sitemap 只提交真正希望被索引的首页。
6. 辅助公开页使用 `noindex,follow`，允许用户访问和爬虫跟随链接，但不进入搜索结果。
7. 私有应用路由使用 `noindex,nofollow`。如果目标分支能够设置服务器响应头，优先使用 `X-Robots-Tag`；否则复用本文的入口 HTML 路径判断。
8. 不要同时在 `robots.txt` 中禁止抓取某条页面路径，又依赖该页面内的 `noindex`。爬虫被禁止访问后，可能无法读取 `noindex`。
9. `robots.txt` 只屏蔽不需要作为 HTML 页面解析的接口或调试资源，例如 `/api/`。
10. 不要把“减少 JavaScript 源码行数”当成 SEO 目标。源码行数不是搜索引擎通用抓取上限。

## 2. 迁移前必须完成的检查

AI Agent 应先执行只读检查并记录结果：

1. 找到前端入口 HTML、React 入口和路由实现。当前分支分别是：
   - `frontend/index.html`
   - `frontend/src/main.jsx`
   - `frontend/src/App.jsx`
   - `frontend/src/pages/Home.jsx`
2. 找到 `robots.txt`、`sitemap.xml`、Web App Manifest 和所有静态 HTML 页。
3. 列出目标分支中希望索引的公开路由和不希望索引的路由。
4. 搜索已有的 title、description、canonical、robots、JSON-LD、百度验证标签，避免重复添加。
5. 检查是否存在 SSR、SSG、预渲染或服务端响应头能力。如果存在，应使用框架原生能力实现等价策略，而不是照抄入口脚本。
6. 检查工作区是否已有用户修改，不覆盖无关改动。
7. 阅读目标分支的 `AGENTS.md`、`CLAUDE.md` 或同类项目规则。

推荐检索命令：

```bash
rg -n "<title>|description|canonical|robots|application/ld\+json|baidu-site-verification" frontend
rg -n "pathname|workspace|project|editor|share" frontend/src
rg --files frontend/public frontend/scripts | sort
git status --short
```

## 3. 本次改动的文件清单

当前分支实际涉及：

```text
frontend/index.html
frontend/package.json
frontend/public/robots.txt
frontend/public/sitemap.xml
frontend/public/site.webmanifest
frontend/public/about/index.html
frontend/public/project/index.html
frontend/public/create/index.html
frontend/public/assets/index.html
frontend/scripts/check-seo.mjs
```

目标分支不存在某个辅助静态页时，不要为了对应清单而创建它；只处理真实存在且不希望索引的页面。

## 4. 首页基础 SEO 信号

在入口 HTML 的 `<head>` 中保证以下信息唯一且一致。若目标分支已有同名标签，应更新原标签，不得再添加一份。

```html
<meta name="description" content="miioo AI 是一款无订阅费用的 AI 漫剧创作应用。配置自己的模型 API，即可在同一个工作台中完成剧本、角色、场景、分镜、图片、视频和配音创作。" />
<meta name="keywords" content="miioo AI,miioo,miiooai,miioo AI 应用,miioo 漫剧创作" />
<meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large,max-video-preview:-1" />
<meta name="author" content="miioo" />
<meta name="application-name" content="miioo AI" />
<meta name="apple-mobile-web-app-title" content="miioo AI" />
<meta name="baidu-site-verification" content="codeva-c5udgQo8hr" />
<link rel="canonical" href="https://miiooai.com/" />
<title>miioo AI - AI 漫剧创作应用</title>
```

注意事项：

- 百度验证值属于当前站点。如果目标分支对应同一域名可保留；如果对应其他域名，必须替换为对应站点验证码。
- canonical 必须使用唯一正式域名，保留结尾 `/`。
- `miioo AI` 是正式名称；不要把连续写法 `miiooai` 用作主标题。
- keywords 只是辅助信号，不应堆叠无关行业词。

## 5. 分享元数据统一

入口 HTML 中的 Open Graph 和 Twitter Card 统一为应用品牌口径：

```html
<meta property="og:type" content="website" />
<meta property="og:site_name" content="miioo AI" />
<meta property="og:title" content="miioo AI - AI 漫剧创作应用" />
<meta property="og:description" content="无订阅费用，配置自己的模型 API，在一个工作台中完成 AI 漫剧创作。" />
<meta property="og:url" content="https://miiooai.com/" />
<meta property="og:image" content="https://miiooai.com/miioo-og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:locale" content="zh_CN" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="miioo AI - AI 漫剧创作应用" />
<meta name="twitter:description" content="无订阅费用，配置自己的模型 API，在一个工作台中完成 AI 漫剧创作。" />
<meta name="twitter:image" content="https://miiooai.com/miioo-og-image.png" />
```

迁移时确认 `public/miioo-og-image.png` 真实存在；不存在时不得留下失效 URL，应补齐素材或使用目标分支已有的有效分享图。

## 6. 结构化数据

首页保留两类 JSON-LD：应用实体和站点实体。它们分别说明“这是什么应用”和“品牌站叫什么”。

### 6.1 SoftwareApplication

```html
<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "miioo AI",
    "alternateName": ["miioo", "miiooai"],
    "url": "https://miiooai.com/",
    "applicationCategory": "MultimediaApplication",
    "operatingSystem": "Web",
    "description": "无订阅费用的 AI 漫剧创作应用。配置自己的模型 API，即可完成剧本、角色、场景、分镜、图片、视频和配音创作。",
    "image": "https://miiooai.com/miioo-og-image.png",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "CNY"
    },
    "audience": {
      "@type": "Audience",
      "audienceType": "个人创作者、自由职业者、短视频创作者、编剧、导演、影视团队、广告策划、广告工作室、游戏工作室和游戏宣发团队"
    },
    "featureList": "AI 剧本创作, AI 角色生成, AI 场景生成, AI 分镜生成, AI 图片生成, AI 图片转视频, AI 视频生成, AI 配音"
  }
</script>
```

### 6.2 WebSite

```html
<script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "miioo AI",
    "alternateName": ["miioo", "miiooai", "miioo AI 应用"],
    "url": "https://miiooai.com/",
    "inLanguage": "zh-CN"
  }
</script>
```

不得虚构不存在的评分、评论、下载量、公司、社交账号或站内搜索能力。

## 7. 在 React 执行前提供品牌正文

原实现只有空的 `<div id="root"></div>`，爬虫必须运行 JavaScript 才能看到首页内容。本次把与真实应用首页一致的简短品牌正文放进 root。React `createRoot(...).render(...)` 启动后会接管并替换这些内容，不会形成常驻营销页面。

```html
<div id="root">
  <main aria-labelledby="miioo-app-title" style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#060606;color:#fff;font-family:system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;text-align:center">
    <section style="padding:24px">
      <h1 id="miioo-app-title" style="margin:0 0 16px;font-size:32px;font-weight:500">miioo AI</h1>
      <p style="margin:0 0 8px;color:rgba(255,255,255,.72);font-size:20px">无订阅费用，一键配置 API，开启漫剧创作之旅</p>
      <p style="max-width:680px;margin:0;color:rgba(255,255,255,.56);line-height:1.8">在 miioo AI 应用中完成剧本、角色、场景、分镜、图片、视频和配音创作。</p>
      <nav aria-label="miioo AI 公开页面" style="margin-top:20px">
        <a href="/about" style="color:#2dc3e1">关于 miioo AI</a>
      </nav>
    </section>
  </main>
</div>
```

迁移规则：

- 文本必须与目标分支真实产品能力一致。
- 如果目标分支没有 `/about`，删除该链接或替换为真实存在的公开路径。
- 不要添加指向不存在路径的链接。
- 不要隐藏关键词、堆叠不可见文本或制造与用户页面不一致的大段内容。
- 如果目标分支使用 React hydration 而不是纯客户端 `createRoot`，必须使用框架匹配的 SSR/水合实现，避免 hydration mismatch。

## 8. 私有应用路由 noindex

当前分支的私有路由包括：

```text
/editor
/workspace/*
/project/*
/share/canvas/*
```

入口 HTML 在 `<title>` 之前加入同步脚本：

```html
<script>
  (() => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const isPrivateAppRoute = path === '/editor'
      || path.startsWith('/workspace/')
      || path.startsWith('/project/')
      || path.startsWith('/share/canvas/');
    if (!isPrivateAppRoute) return;
    document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex,nofollow,noarchive');
    document.querySelector('link[rel="canonical"]')?.remove();
  })();
</script>
```

AI Agent 必须根据目标分支真实路由改写 `isPrivateAppRoute`，不能盲目复制。特别注意：

- `/project` 是当前分支的辅助静态介绍页；`/project/:id/...` 才是私有项目详情。因此这里只匹配 `/project/`，不匹配精确 `/project`。
- 私有路由不应继续携带指向首页的 canonical，否则不同内容会被错误归并为首页。
- 入口脚本属于客户端兜底。若部署层可配置，优先让这些路径直接返回 `X-Robots-Tag: noindex, nofollow, noarchive`。
- 仅依赖 React 页面挂载后再更新 robots 较晚；应尽量在入口 HTML 解析阶段完成。

## 9. 辅助静态页 noindex

用户明确不希望以下页面出现在搜索结果：

```text
/about
/project
/create
/assets
```

在每个对应静态 HTML 的 `<head>` 中加入：

```html
<meta name="robots" content="noindex,follow,noarchive" />
```

使用 `follow` 是为了允许爬虫沿页面内链接回到首页。页面仍保留、仍能被用户直接访问。目标分支若没有这些页面，按真实页面清单执行。

## 10. robots.txt

当前最终配置：

```text
User-agent: *
Allow: /
Disallow: /admin
Disallow: /debug-storage.html
Disallow: /api/

Sitemap: https://miiooai.com/sitemap.xml
```

关键解释：

- `/workspace/`、`/project/`、`/editor`、`/share/canvas/` 没有放进 Disallow，因为爬虫需要访问页面才能读取 noindex。
- `/api/` 不是用于索引的 HTML 页面，可禁止抓取。
- `/admin` 和调试页沿用原项目限制。目标分支应根据真实路径调整。
- robots.txt 不是可靠的“从索引中删除”工具；禁止抓取不等于禁止索引。

## 11. sitemap.xml

用户只希望品牌首页被收录，因此 sitemap 最终只包含一个 URL：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://miiooai.com/</loc>
    <changefreq>monthly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
```

不要把已设置 noindex 的辅助页、私有页或需要登录的页面放进 sitemap。

## 12. Web App Manifest 品牌统一

`public/site.webmanifest` 中统一名称和描述：

```json
{
  "name": "miioo AI - AI 漫剧创作应用",
  "short_name": "miioo AI",
  "description": "无订阅费用的 AI 漫剧创作应用，配置自己的模型 API，即可完成剧本、角色、场景、分镜、图片、视频和配音创作。",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#060606",
  "theme_color": "#061b2b",
  "lang": "zh-CN"
}
```

保留目标分支已有的 `icons` 数组及其他有效字段，不要用上述片段整体覆盖并误删图标。

## 13. SEO 自动检查

在 `frontend/package.json` 的 scripts 中加入：

```json
"check:seo": "node scripts/check-seo.mjs"
```

当前分支新增 `frontend/scripts/check-seo.mjs`，检查以下约束：

1. 首页包含 `miioo AI`、`miioo`、`miiooai` 三种品牌写法。
2. canonical 指向唯一正式首页。
3. 初始 HTML 内存在品牌 H1。
4. 首页默认允许索引。
5. 私有路由存在 noindex 策略。
6. SoftwareApplication 和 WebSite JSON-LD 均存在且 JSON 可解析。
7. robots.txt 指向正式 sitemap。
8. robots.txt 不屏蔽需要读取 noindex 的工作区路径。
9. sitemap 只包含品牌首页。
10. 所有辅助静态页均为 `noindex,follow,noarchive`。
11. Manifest 品牌名统一。

迁移时优先直接复制当前脚本，再根据目标分支真实辅助页和目录调整 `publicPage` 数组及文件路径。不得为了让检查通过而创建不存在的假页面。

当前脚本的关键目标配置为：

```js
const canonical = 'https://miiooai.com/';
const publicPages = ['about', 'project', 'create', 'assets'];
```

实际代码中辅助页数组写在循环表达式内；迁移 Agent 可以重构为常量，但不得改变检查语义。

## 14. 推荐实施顺序

AI Agent 应按以下顺序工作：

1. 阅读目标分支规则和工作区状态。
2. 盘点入口 HTML、真实路由、公开页、私有页和部署能力。
3. 更新首页 title、description、品牌变体、robots 和 canonical。
4. 统一 OG、Twitter Card、Manifest。
5. 添加或校正 SoftwareApplication 与 WebSite JSON-LD。
6. 给 root 增加 React 执行前可抓取的真实品牌正文。
7. 根据真实私有路由添加 noindex；有服务器能力时优先响应头。
8. 给不希望进入搜索结果的辅助静态页添加 `noindex,follow,noarchive`。
9. 收缩 sitemap，只保留希望索引的首页。
10. 调整 robots.txt，避免与 noindex 策略冲突。
11. 复制并适配 SEO 自动检查脚本。
12. 执行检查、构建和差异审查。
13. 不自动打开浏览器；交给用户手动验证。

## 15. 必须执行的验证

在目标分支依赖完整时执行：

```bash
cd frontend
npm run check:seo
npm run build
npm run check:architecture
git diff --check
```

还应执行以下静态检查：

```bash
rg -n "<title>|description|keywords|robots|canonical|WebSite|SoftwareApplication|miioo-app-title" index.html public
rg -n "<loc>" public/sitemap.xml
git status --short
git diff -- frontend/index.html frontend/public frontend/scripts/check-seo.mjs frontend/package.json
```

验收标准：

- 首页原始 HTML 内直接存在唯一 H1 `miioo AI`。
- 首页 title、description、canonical、OG、Twitter、JSON-LD 和 Manifest 品牌口径一致。
- JSON-LD 全部可以被 `JSON.parse` 解析。
- sitemap 只有 `https://miiooai.com/`。
- 辅助静态页包含 `noindex,follow,noarchive`。
- 私有路由不会继承首页 canonical，并具有 noindex 策略。
- robots.txt 没有阻断需要读取 noindex 的页面。
- React 应用入口仍存在，现有视觉和业务代码没有被改动。
- `npm run check:seo` 和 `git diff --check` 通过。
- 构建通过；若失败，必须准确记录是代码错误还是依赖/环境问题，不能宣称通过。

## 16. 当前分支已知验证状态

截至本文生成时，当前分支验证结果：

- `npm run check:seo`：通过。
- `git diff --check`：通过。
- 两段 JSON-LD：JSON 解析通过。
- `site.webmanifest`：JSON 解析通过。
- sitemap：确认只包含品牌首页。
- 四个辅助静态页：确认均含 `noindex,follow,noarchive`。
- 未自动打开浏览器，视觉效果留给用户手动验证。
- 完整 Vite 构建未通过，原因是当前机器缺少项目声明的 `@vitejs/plugin-react` 和 `@tailwindcss/vite`，且 `frontend/node_modules` 不存在；这属于依赖环境问题，不是已观察到的 SEO 代码语法错误。目标分支依赖完整后必须重新执行构建。

## 17. 上线后由用户手动验证

AI Agent 完成代码后，向用户提供以下手动验证清单，不要自动打开浏览器：

1. 访问 `https://miiooai.com/`，确认应用首页视觉和交互正常。
2. 使用“查看网页源代码”，确认不执行 React 也能看到 `miioo AI` H1 和品牌说明。
3. 访问 `https://miiooai.com/robots.txt`，确认内容为最新版本。
4. 访问 `https://miiooai.com/sitemap.xml`，确认只有首页 URL。
5. 访问 `/about`、`/project`、`/create`、`/assets`，确认页面仍可正常打开。
6. 检查随机不存在路径是否返回真正的 404，而不是状态码 200 的首页。此项依赖部署配置，不能仅靠前端仓库保证。
7. 检查 `http`、`https`、`www` 和非 `www` 是否统一 301 到 `https://miiooai.com/`。此项同样依赖部署配置。
8. 在百度搜索资源平台重新提交首页和 sitemap，不再分别提交辅助页。

## 18. 禁止事项与常见误区

- 不要引入 SSR、Puppeteer 预渲染或 React Helmet，除非目标分支有新的明确需求。当前品牌词目标不需要这些复杂度。
- 不要把首页改成产品营销落地页。
- 不要迁移工作台路径。
- 不要堆叠大量行业关键词或隐藏文本。
- 不要把 `noscript` 当作首页静态正文的等价替代。
- 不要把 noindex 页面继续放进 sitemap。
- 不要用 robots.txt Disallow 代替 noindex。
- 不要给私有路由保留错误的首页 canonical。
- 不要宣称 SEO 会立即生效。上线后需要等待百度重新抓取和更新索引。
- 不要承诺排名结果。代码优化只能改善可抓取性和品牌信号一致性，最终展示仍由搜索引擎决定。

## 19. 给迁移 Agent 的最终交付格式

完成迁移后，应向用户用中文报告：

1. 修改了哪些文件。
2. 首页如何在 React 执行前暴露品牌信息。
3. 哪些页面允许索引，哪些页面 noindex。
4. robots.txt 与 sitemap 如何配合。
5. 自动检查与构建是否通过。
6. 是否存在依赖或部署层无法在本地确认的问题。
7. 明确说明没有自动打开浏览器，并提供手动验证地址。

不得提交或推送代码，除非用户另行明确要求。
