# 2.5 前端与新后端 2.0 接入版模块差异清单

> 审查日期：2026-12-09  
> 审查范围：只读代码与接口契约，不启动浏览器，不修改业务代码。
> 后续执行及进度统一见：[分批执行与验收清单](./mio-v2.5-execution-checklist.md)。每批须经用户明确验收后才进入下一批。

## 1. 对照版本

| 对象 | 固定版本 | 用途 |
| --- | --- | --- |
| 当前 2.5 | 本地 `feat/frontend_V2.5@f83ac6e`，并包含当前未提交改动 | 产品界面、交互目标、已实现修复和业务流程基线 |
| 后端接入版 2.0 | `whm-cell/miioo@feat/frontend_V2.0@52376030bc95ed1d8eb889fe346cd21220fd4f1f` | 新后端联调实现、任务恢复、测试和迁移记录 |
| 新后端契约 | `whm-cell/mio@main@d970bb6b613746446898db48802ecb4e7bf3d849` 的 `docs/apis/` | 接口路径、身份、幂等、版本和响应语义 |

当前工作区中以下 2.5 文件已有未提交改动，本清单没有覆盖或还原它们：

- `frontend/src/components/creation/CreationScopedComposer.jsx`
- `frontend/src/components/home/HomeComparisonContent.css`
- `frontend/src/components/home/HomeVideoComposer.jsx`

两个前端从共同提交 `562401e` 后分叉：

- 当前 2.5 侧有 27 个提交，主要是 UI、资产库、创作会话、项目交互和问题修复；自动检查通过、源码已实现和人工验收通过必须分别记录。
- 远端 2.0 侧有 76 个提交，主要是 Mio 新后端接入，覆盖认证、资产、创作、画布、漫剧、分镜、剪辑和渲染。
- 当前 2.5 已合入过一部分 `feat/frontend_V2.0_hly` 代码，因此现状是“新旧接入并存”的混合状态，不能按整分支二选一。

## 2. 结论

模块差异属于以下四类：

1. **接口契约整体换代。** 2.5 大量页面仍调用旧 `/api/projects/*`、`/api/subjects/*`、`/api/storyboards/*`、`/api/creation/*` 等路径；远端 2.0 已改用 `/api/v1/drama-*`、`/api/v1/assets*`、`/api/v1/compute/*`、`/api/v1/conversations/*` 等领域契约。
2. **认证模型不同。** 2.5 仍以本地 access/refresh token 为主；远端 2.0 已改为 HttpOnly Cookie 会话，并处理跨标签切换、写请求和迟到响应。
3. **创作与资产是流程冲突，不是单纯 UI 冲突。** 2.5 已把创作改为会话式、资产库改为新四模块流程；远端 2.0 保留并接通了旧创作工作台和另一套资产组件。两边不能整页覆盖。
4. **2.5 的交互目标和已实现修复必须作为回归基线。** 主体、分镜、剪辑和资产库的修复与远端新任务、版本、候选媒体逻辑会交叉，迁移时必须用现有回归用例保护；尚待人工验收的项目不能写成已端到端通过。

建议最终形态是：

- 以 2.5 为产品与页面流程基线。
- 以 Mio `docs/apis/` 为接口真值源。
- 按领域移植远端 2.0 的 transport、状态机、任务恢复、版本冲突和测试。
- 整页覆盖只用于双方没有产品冲突的实现层文件。

## 3. 模块差异矩阵

| 模块 | 2.5 当前实现 | 远端 2.0 接入实现 | 核心差异与迁移结论 | 风险 |
| --- | --- | --- | --- | --- |
| 认证、会话与账号 | `src/api/request.js`、`auth.js`、`user.js` 主要使用本地 token；首页和多页面直接判断 `getToken()` | `request.js` 使用 Cookie 会话、跨标签同步、账号代次、请求中止和写请求会话语义；认证回调拆出独立页面 | 必须先接入会话底座，再迁移各页面。不能只替换登录弹窗。 | 高 |
| 用户资料、通知与站点配置 | `/api/users/me`、`/api/notifications*`、旧设置入口 | `/api/v1/me`、`/api/v1/me/profile*`、`/api/v1/notifications*`、`/api/v1/site-display` 等 | 领域路径和响应字段都变了；通知、公告、头像、手机绑定和站点展示需同批核对。 | 中高 |
| 模型、OneLink 与能力目录 | 旧 `config.js`、模型列表和页面内能力推断 | `/api/v1/providers/onelink*`、模型目录、`video-capabilities`、能力版本与过期重读 | 需要把“模型能不能用”和“当前能力参数”统一到服务端目录，不能沿用页面硬编码。 | 高 |
| 首页与项目总览 | 2.5 新增 `ProjectAssetOverview`，包含“分镜 / 音频 / 成片”三个展示区、分区加载和媒体详情；当前数据层使用分类游标 | 新漫剧 overview 无查询参数，一次返回完整 `media.shots/audio/films` 摘要，不直接签发媒体 URL；媒体另行解析授权 | 三个展示区是 2.5 产品增项，应保留。现有新契约只能先读完整摘要后在前端分区；若必须保留服务端独立游标，需要新增后端契约，不能把 `category/cursor/limit` 当成现成能力。 | 高 |
| 项目列表、复制与归档 | 2.5 有项目交互修复；项目增删改查仍主要走旧项目接口 | 新项目创建、复制 operation、归档、修订冲突、项目概览 | 保留 2.5 卡片、重命名、删除反馈；替换数据层并补 operation 查询和 revision 冲突。 | 中高 |
| 剧本页 | 旧 `/api/projects/:id/script-workspace*`、旧分集和结构接口 | `/api/v1/drama-projects/:id/script*`、正式分集、结构任务、修订、重开和发布 | 不能只改 URL；工作区阶段、revision、对话采纳、结构发布和历史恢复语义均不同。 | 高 |
| 主体页 | 2.5 已修复候选、主图、参考图、定稿回填和迟到响应；仍主要调用旧主体 API | `/api/v1/drama-projects/:id/subjects*`、`/api/v1/drama-subjects/*` 和统一任务 | 保留 2.5 的交互修复；迁移稳定主体 ID、候选 ID、主图/参考图、分集关系和任务恢复。 | 高 |
| 分镜页 | 2.5 有大量交互修复，包含候选回读、定稿互斥、历史事件、异步回填和重复结果处理；仍调用旧 storyboard API | `/api/v1/drama-episodes/:episodeId/storyboard*`、`/api/v1/drama-shots/*`、版本集和批量任务回执 | 这是最高冲突区。以 2.5 交互为基线，按镜头、候选、版本、任务回执分别接入；不能整页覆盖。 | 极高 |
| 剪辑与成片 | 2.5 修复大量编辑交互；当前仍主要调用旧 `/api/projects/:id/compositions*` | 正式分集 start-edit、`/api/v1/drama-compositions/*`、render、waveform、剪映导出 | 保留 2.5 编辑交互；替换工程、渲染、波形和导出契约，并核对跨设备解锁与 revision。 | 极高 |
| 创作页 | 2.5 已改为会话式创作，当前正式页很多能力仍依赖待注入的 conversation transport；部分正式提交明确未接通 | 远端 2.0 是已接 Mio compute/audio 的旧创作工作台，包含生成、恢复、历史和模型能力 | 页面架构和数据组织不能直接替换，应保留 2.5 会话式产品流程。但现有 `conversations` 与 `compute` 契约不等于 2.5 所需的创作会话聚合接口，需先明确哪些能力可适配、哪些要新增持久化聚合、活动轮次、输出详情和编辑查回服务。 | 极高 |
| 资产库与生成历史 | 2.5 已重构为“生成历史 / 我的资产 / Seedance / 回收站”，有新的卡片、详情、下载、二次编辑和资格反馈；当前 `assetManagement` 仍混用旧查询字段、旧写事务和旧 `/download-jobs` | 远端 2.0 按 Mio 资产契约重做历史、个人库、上传、回收站、统一选材 | 保留 2.5 的 UI 与业务流程；不能只加 `/v1`，必须逐操作迁移查询字段、请求体、结果、授权媒体、部分失败、重试和二次编辑资格。 | 极高 |
| 画布 | 2.5 有大量画布交互、媒体和分组功能；仍使用旧 `/api/canvas-documents*`、`/api/canvas-assets*` 等 | Mio v1 的 canvas-projects、canvases、operations、shares、assets、私有媒体 | 保留 2.5 画布编辑体验；迁移项目/画布/执行/分享/资产身份。历史兼容和旧画布退役需要明确。 | 高 |
| Seedance 与认证素材 | 2.5 有最新的文件夹、卡片、批量认证、失效状态和多选交互；调用旧 `/api/live-materials*` | `/api/v1/materials/*` 及 `/api/v1/assets/resolve` | 保留 2.5 交互；迁移素材组、素材项、认证会话、operation 和短期预览。 | 高 |
| 上传、下载与媒体 | 2.5 分散使用 `/api/images/upload`、`api/media/downloads/*` 和多个旧下载封装 | 私有 COS 直传、`/api/v1/assets/uploads`、个人库上传票据、`/api/v1/downloads/*`、短时原件下载 | 需要统一上传、下载、进度、取消、Blob/ZIP 和账号隔离；不能只在单个页面换路径。 | 高 |
| 错误、幂等与恢复 | 2.5 已有部分 session generation 和请求取消，但错误体、operation 与 revision 语义不统一 | 统一 `{error:{code,message,requestId}}`、`Idempotency-Key`、operation 查询、`baseRevision` 和冲突恢复 | 作为跨模块底座迁移，页面只保留业务重试和用户反馈。 | 高 |
| 内置管理后台 | 2.5 仍有 `AdminConsolePage` 和站内管理入口 | 远端迁移计划 W0 明确移除 C 端内置管理后台，使用独立 `mio-admin-web` | 这是产品边界决定，不是代码合并问题。需要确认 2.5 是否继续保留内置入口。 | 中 |
| 账号安全与会话管理 | 2.5 有资料、手机绑定、微信绑定、账号注销和相关本地清理 | 新 Mio 提供会话列表、撤销单会话/其他会话、销户验证、永久销户和第三方解绑 | 补成独立子域核对页面入口、Cookie 会话、本地草稿/恢复日志/缓存清理和销户后不可恢复边界。 | 中高 |
| 视觉风格管理 | `user-styles.js` 仍调用旧 `/api/user-styles*`，影响项目创建和漫剧视觉参数 | 远端已使用 `/api/v1/visual-styles`；新契约提供预设、个人风格增删改查 | 补充预设/个人风格、引用 ID、被项目占用时删除冲突及归档项目语义。 | 中高 |
| 新用户福利 | `trial.js` 调用 `/api/users/me/trial-eligibility` 和 `/api/users/me/trial-reminder/dismiss`；远端 2.0 无该模块 | 新 API 文档未给出可替代的试用资格/领取/提醒契约 | 这是待后端提供或待产品调整的能力；不能把存储容量提醒当成新用户福利替代。 | 中高 |
| 2.5 专属 UI 与展示 | 登录高光、关于页嵌入、项目概况卡片、列表加载、详情面板等 | 远端缺少或实现不同 | 属于 2.5 产品增项，应保留；只验证其依赖的新接口是否可用。 | 低中 |
| 测试与依赖 | 2.5 有大量产品交互和回归测试 | 远端新增 W1–W6 接入测试、任务恢复、资产、画布、漫剧和构建检查 | 测试应按模块迁移并合并，不能用远端测试替换 2.5 交互回归。远端还引入 `client-zip`、Tiptap core/pm 等直接依赖。 | 中高 |

## 4. 接口域映射

| 业务域 | 2.5 当前常见路径 | 新后端目标路径 |
| --- | --- | --- |
| 会话身份 | `/api/auth/*`、`/api/users/me`、本地 token | `/api/auth/get-session`、`/api/v1/me`、HttpOnly Cookie |
| 项目与分集 | `/api/projects/*` | `/api/v1/drama-projects/*`、`/api/v1/drama-episodes/*`、`/api/v1/drama-operations/*` |
| 剧本结构 | `/api/projects/:id/script-workspace*` | `/api/v1/drama-projects/:id/script*`、`/api/v1/conversations/*`、drama tasks |
| 主体 | `/api/projects/:id/subjects*` | `/api/v1/drama-projects/:id/subjects*`、`/api/v1/drama-subjects/*` |
| 分镜 | `/api/projects/:id/storyboards*` | `/api/v1/drama-episodes/:episodeId/storyboard*`、`/api/v1/drama-shots/*` |
| 剪辑成片 | `/api/projects/:id/compositions*` | `/api/v1/drama-episodes/:episodeId/start-edit`、`/api/v1/drama-compositions/*` |
| 创作任务 | `/api/creation/*`、`/api/tasks/*` | `/api/v1/compute/images|videos|media`、`/api/v1/audio/jobs|records` |
| 资产与个人库 | `/api/assets*`、`/api/asset-history*`、`/api/personal-library*`、`/api/recycle-bin*` | `/api/v1/assets*`、`/api/v1/asset-history*`、`/api/v1/personal-library*`、`/api/v1/recycle-bin*` |
| 上传与下载 | `/api/images/upload`、`/api/media/downloads/*` | `/api/v1/assets/uploads`、个人库上传票据、`/api/v1/downloads/*` |
| 画布 | `/api/canvas-documents*`、`/api/canvas-assets*` | `/api/v1/canvas-projects*`、`/api/v1/canvases*`、`/api/v1/canvas-operations*`、`/api/v1/canvas-shares*` |
| 认证素材 | `/api/live-materials*` | `/api/v1/materials/*`、`/api/v1/assets/resolve` |
| 模型与供应商 | 旧 `config.js` 和页面能力字段 | `/api/v1/providers/onelink*`、模型目录、能力版本 |
| 通知与站点 | `/api/notifications*` | `/api/v1/notifications*`、`/api/v1/announcements*`、`/api/v1/site-display` |
| 音色与音频 | `/api/voices*` | `/api/v1/audio/voices*`、`/api/v1/audio/jobs*` |
| 视觉风格 | `/api/user-styles*` | `/api/v1/visual-styles*` |
| 新用户福利 | `/api/users/me/trial-*` | 新契约未提供，待后端补接口或产品调整 |
| 管理后台 | C 端 `/api/admin/*` | `/api/v1/admin/*`，且优先由独立管理端承担 |

## 5. 资产库逐操作映射

| 2.5 当前操作 | 新契约 | 迁移分类 | 关键边界 |
| --- | --- | --- | --- |
| 生成历史列表 | `GET /api/v1/asset-history` | 直接映射，但字段改名 | `type` 改为 `mediaType`，并补 `source/cursor/limit`；返回 `historyId/taskId/outputIndex` |
| 生成历史删除 | `POST /api/v1/asset-history/deletions` | 直接映射，但重建请求 | 使用 `{requestId,historyIds}`；部分失败要按整笔事务和 404/409 语义重写 |
| 个人库目录、搜索 | `/api/v1/personal-library/nodes|search` | 直接映射，但字段改名 | `folderId`、游标和返回节点结构必须按新 schema 归一化 |
| 保存、移动、复制、删除 | `/api/v1/personal-library/*` | 前端组合 + 新写事务 | `sources` 的 `generation_history/business_reference/project_upload` 来源、版本和幂等回执不能沿用旧 `resource_type/resource_id` |
| 上传 | `/api/v1/personal-library/uploads*` + `/api/v1/assets/uploads` | 两阶段直传 | 票据头、PUT 进度、complete、取消和 20 MiB 限制需统一 |
| 回收站 | `/api/v1/recycle-bin*` | 直接映射，但重建请求 | 恢复、purge、清空的请求和部分失败反馈不同 |
| 下载 | `/api/v1/assets/resolve` + `/api/v1/downloads/resolve|manifest` | 需新增前端组合 | 旧 `/download-jobs` 不能只改前缀；ZIP、短期链接、取消和恢复需要重写 |
| 添加到画布 | `/api/v1/canvas-project-imports` | 直接映射，但补 operation | 结果需打开服务端实际画布项目 |
| 媒体预览 | `/api/v1/assets/resolve` | 直接映射 | 不能缓存过期签名；账号切换和来源删除要隔离 |
| 项目总览 | `GET /api/v1/drama-projects/:id/overview` | 前端分区 | 新接口无 `category/cursor/limit`；先读完整摘要，再按页面前端分区 |
| 二次编辑与会话提交 | 现有 conversations/compute 契约 | 需扩展设计 | 2.5 的 `CreationConversationAdapter` 需要会话、轮次、活动轮次、提交和查回能力；当前 Mio 契约没有等价聚合接口 |
| 通用 operation | 各领域 operation 查询 | 领域适配器 | 可共享调度、幂等日志和账号隔离，但不能假定统一 `/operations/:id` 的路径和状态 |

## 6. 2.5 必须保留的产品行为

以下行为不是“普通版本差异”，迁移后必须有对应回归：

1. 项目总览的分镜、音频、成片三个独立展示区，以及空态、错误重试和媒体详情。新契约未提供分类游标，服务端分页需另行扩展；现有契约下只能前端分区。
2. 主体页的候选、主图、参考图、定稿回填、迟到响应隔离和重复结果防护。
3. 分镜页的候选回读、图片/视频定稿互斥、历史事件刷新、异步回填、批量调度和重复卡片防护。
4. 剪辑页的跨设备解锁、草稿恢复、时间线交互、预览、渲染和导出反馈。
5. 资产库的四模块结构、卡片和详情布局、保存/下载/删除/二次编辑入口、Seedance 多选和认证进度。
6. 会话式创作中的账号/会话/类型草稿隔离、参考素材可用性、受理查回、结果布局和详情回填。
7. 新用户福利、登录高光、关于页、列表加载反馈等 2.5 专属产品增项。

## 7. 远端 2.0 必须移植的实现能力

以下能力不能因为保留 2.5 UI 而丢弃：

1. Cookie 会话、跨标签账号切换、写请求和迟到响应隔离。
2. 各领域的 operation 查询、`requestId`、`Idempotency-Key`、`baseRevision` 和 revision 冲突处理；共享机制必须由领域适配器提供具体路径和状态语义。
3. 新任务提交、查询、恢复、取消和 unknown 终态。
4. 短期授权媒体、私有 COS 直传、下载清单和 ZIP。
5. 漫剧项目、剧本、主体、分镜、剪辑、渲染和剪映导出契约。
6. 画布项目、文档、节点结果、执行、分享和资产授权。
7. 远端 W1–W6 的离线测试和人工验收边界。

## 8. 迁移顺序

1. **会话与请求底座。** 先接 Cookie 会话、统一错误、账号代次、请求取消和 operation/revision 工具。
2. **只读目录与公共能力。** 接用户资料、模型目录、站点展示、通知和上传/下载基础。
3. **项目与总览。** 让 2.5 三个展示区读取新 overview，并在前端完成现有契约下的分区；若产品要求服务端分页，先补契约。再接项目复制、归档和媒体授权。
4. **主体。** 作为第一个业务模块验证“2.5 交互 + 新后端任务”能否共存。
5. **分镜与剪辑。** 按候选、版本、任务回执和媒体身份逐条迁移，保留现有交互回归。
6. **资产库与会话式创作。** 按上一节逐操作映射替换资产数据层；先完成创作会话的前置接口设计，明确现有 conversations/compute 适配和必须新增的聚合能力。
7. **画布与 Seedance。** 迁移 v1 项目、文档、执行、分享和认证素材。
8. **管理后台边界。** 根据产品决定保留 2.5 内置入口或切到独立管理端。

## 9. 待确认与未证明事项

- 远端迁移计划中多项仍写着“人工点测待验”，不能把全部 76 个提交视为已完整验收。
- 2.5 侧同样有交互项标着“待手动验收”或“合同待确认”，不能把自动检查和已实现代码写成全部人工验收通过。
- “性能更好”目前只有实现描述，没有与 2.5 同等功能、同等数据规模下的前后对比，不能作为整分支选择依据。
- 2.5 会话式创作的正式 HTTP transport 尚未接通，而且现有 Mio conversations/compute 契约没有直接提供其所需聚合；需要先做接口归属设计。
- 新用户福利和视觉风格管理的接口边界仍需后端确认，不能从存储提醒或其他领域推断。
- 管理后台是否继续存在于 C 端，需要产品负责人确认。
- 旧项目、旧画布、旧资产深链是否保留兼容，需要确认线上已有数据和使用入口。

## 10. 双重审核记录

- 初稿：主代理基于固定提交和接口文档生成。
- 子代理反证审核：已执行。确认 Cookie 会话、页面架构冲突和管理后台边界等主要结论；指出 overview 分页、创作会话聚合、资产逐操作、福利、风格和账号域缺口。
- 主代理复核：已逐项核对新 API 文档、当前 2.5 代码和远端 2.0 实现，并据此修订。
