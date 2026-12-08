# 创作会话：最新验收与接口接入核对

日期：2026-11-30。环境：本地 DEV `?view=conversation`。本记录更新此前对应项目的待验状态，不代表正式接口或发布验收完成。

> 2026-12-08 当前状态：本地会话预览入口及其样例数据已移除，创作入口只使用正式会话页和真实接口。下文关于 DEV 预览的记录仅作历史留档。

## 已完成的浏览器补验

| 项目 | 实际结果 |
| --- | --- |
| 视频配置 | 9:16、720P、8秒、首尾帧模式在原会话恢复；另一会话仍显示默认参数 |
| 配音配置 | 语速1.25、声调3、音量1.50在原会话恢复；另一会话保持默认 |
| 下载落盘 | 图片PNG、视频WebM、配音WAV均通过详情下载，浏览器返回下载目录中的文件路径 |
| 首尾帧文件 | 本地选择仓库PNG作为两张帧图，预览正常；切会话、切图片类型返回、刷新后恢复 |
| 移除首帧 | 刷新后首帧为空、尾帧保留，另一会话未受影响 |
| 普通参考图片 | 本地上传PNG，刷新及切回会话恢复；另一会话不出现此普通参考图 |

以上文件验证限于前端本地File/Blob草稿，未验证服务端上传。配置隔离通过不代表历史视频重新编辑完整参数回填通过。

## 此前待验项（以下集中验收记录更新其状态）

- 参考文件替换、普通参考文件移除、视频与音频参考完整流程。
- 配音音色选择与全部效果器配置。
- 真实鉴权原件下载、混合ZIP、服务端列表与会话保存。
- 上传受理、幂等查回、刷新恢复任务、跨标签服务端同步、视频二次编辑及资产联动。

此前文档轮次未修改业务代码；本次集中验收的代码修复与检查结果见文末。

## 当前实现与接口草案的接入差距

依据：CreationConversationController、CreationConversationRecovery、CreationConversationManagement、CreationConversationOutputActions、useCreationConversationMedia与creationConversationStore。内部transport不是已部署HTTP契约，必须由独立adapter转换。

| 能力 | 当前前端约定 | 需要落实 |
| --- | --- | --- |
| 会话分页 | listSessions，limit=10，items/nextCursor | last_submitted_at→lastAcceptedAt、version→revision；total与100额度仍需页面接线 |
| 轮次分页 | listTurns，sessionId/cursor/limit=10 | session_id→sessionId，sequence和数值revision必填，稳定旧页游标 |
| 统一受理和查回 | submit/findSubmission，requestId/session/turn回执 | client_request_id映射，turn补sessionId/sequence/revision；服务端幂等和原子受理 |
| 活动任务恢复 | listActiveTurns按账号游标读取完整活动轮次 | 草案按会话查tasks不能直接覆盖此调用；需账号级读取或等效聚合，覆盖未加载历史 |
| 会话管理 | rename/delete含sessionId/revision | 服务端验证版本和活动任务；删会话不级联输出历史 |
| 收藏与删除结果 | favoriteOutput/deleteOutput返回完整轮次快照 | 后端稳定slot_id/history_id映射；slotIndex仅前端位置，不能作唯一身份；删除保留占位 |
| 下载与详情 | download返回Blob；getOutputDetail补详情 | 鉴权解析原件及MIME，不能信客户端card URL作为授权 |
| 图片编辑 | editImage返回turn/image | 新轮归属、身份、版本与来源完整；视频编辑另待接入 |

状态不能原样透传。草案queued与当前内部pending等状态必须显式映射；当前本地删除保护识别pending/running/unknown，adapter遗漏映射会影响保护。查询错误不能写成生成失败。

当前controller的待查回ticket仅存在挂载内存Map，刷新查回尚未形成闭环；需要持久化requestId及归属并重新构造查询。受理后的编辑器同步、准备上传与真实失败重试同样待完成。

接入顺序：冻结真实OpenAPI与样例 → adapter与响应校验 → total/额度和错误码 → 上传及受理后草稿同步 → 请求持久化查回 → 恢复、编辑、资产联动实测 → 开放提交和默认入口。旧公共端点按消费者清单迁移，不能直接物理删除。

业务日期按北京时间（Asia/Shanghai，UTC+8），不新增账号时区配置。Agent仅保留第二轮规划，本轮不确定其业务逻辑。正式壳仍无真实transport，提交保持禁用。


## 参考文件续验

浏览器新增通过：普通参考PNG在输入区移除，刷新后仍不存在；同时选择本地WebM和WAV，刷新后两类媒体均恢复且readyState=4、时长分别约2.333秒和1秒；切另一会话及图片生成模式均无这两项参考，返回后恢复两项。尾帧通过本地选择器重新选择PNG后仍仅一个已用帧槽，刷新后保持，未新增首帧。替换所用两份PNG内容相同，因此仅证明替换操作及槽位/刷新行为，不能证明不同图像内容替换正确。视频音频预览播放、移除及替换的全部组合未验；服务端上传未验。


## 五类剩余项集中验收（本次）

| 类别 | 实际证据与结论 |
| --- | --- |
| 参考文件 | 不同内容红色PNG替换尾帧，刷新后首帧仍为原图、尾帧仍为红图，两个槽位正确。音频播放进入paused=false/readyState=4；视频及音频移除后刷新均无残留。视频参考卡保持现有静态帧预览，不能把点击重命名算作播放验收。视频悬停大预览未补验。 |
| 配音 | 真实音色目录选择新闻女声，插入1.0秒停顿（#1.0#），电话失真效果选中；切会话和刷新后音色、正文、停顿、效果恢复。其余效果器滑杆与语气词的全部组合未逐项浏览器覆盖。 |
| 历史视频重新编辑 | 新增纯DEV非默认样例：Seedance2.0、9:16、720P、8秒、首尾帧。发现挂载按旧草稿模式安排清帧，修复初始化优先采用本次预填模式后，浏览器确认两张历史帧图和参数、正文恢复。混合参考回填的纯函数测试通过；鉴权服务端详情仍待真实接口联调。 |
| 异常文件 | 21MiB PNG、不支持.xyz、损坏PNG均实际选择并收到对应提示，正文及两张有效参考图保留。原生alert会阻塞控制，改为复用全局Toast。损坏PNG先解码再追加；PNG/JPEG/WebP/GIF/BMP适用，HEIC/TIFF保留既有转换路径。模型数量上限有自动化覆盖，本轮未完成换模型不兼容素材的浏览器验收。 |
| 界面回归 | 1260字提示词及两张不同参考图无页面横向溢出（scrollWidth=clientWidth=1897）；重命名菜单可打开，弹窗Escape关闭。当前浏览器error/warn日志为空。23轮分页顺序、去重与视口保持沿用此前实测通过。大量参考图接近数量上限的布局仍未覆盖。 |

### 本次修复与检查

- useCreationParamsState：重新编辑挂载时，参考模式优先使用预填值，避免文件Hook按旧模式清掉历史首尾帧。
- CreationUploadArea：普通参考和帧槽的本地常见图片先解码，失败不追加；格式、大小、解码错误统一复用全局Toast。
- CreationConversationPreviewFixtures：补充历史视频非默认参数与首尾帧的DEV样例，不生成真实任务。
- 本轮重新运行创作自动化113项，全部通过；定向ESLint、生产构建、架构检查、git diff --check通过。测试Vite曾输出本地WebSocket监听EPERM告警，但测试断言113/113通过；构建仍有大chunk告警。全仓lint此前Home.jsx历史2错误未在本轮修复，不宣称全仓lint通过。

五类均已集中检查并记录，但上述未覆盖的浏览器子项不能标为全部通过；真实生成、上传、服务端会话保存与资产联动不在本地DEV验收结论内。

2026-11-30：补齐账号/标签隔离的待确认请求日志、刷新只查回流程、正式壳恢复接线，以及无默认URL的接口适配与响应校验骨架。详情见 docs/creation-conversation-boundary-2026-11-30.md；正式提交仍未启用。
