# 创作会话：请求持久化与接口边界

日期：2026-11-30。此阶段补齐可独立开发的框架，不启用真实提交。

## 待确认请求

CreationSubmissionJournal使用按账号分区的sessionStorage，每个请求独立键。发送前同步保存requestId、原会话/临时会话key、生成类型、草稿UUID版本；不保存提示词、参考文件、令牌或可再次提交的请求体。写入失败直接阻止发送。

Controller新增resumePendingSubmissions：刷新重建unknown登记，只调用findSubmission，不自动再次submit；并发查回复用在途请求。结果不确定/网络失败/响应校验失败保留记录。收到正确受理回执后先执行原有草稿版本比较与归属迁移，再移除记录；明确拒绝移除记录。账号epoch改变后迟到响应不写入新账号。正式壳挂载、每10秒及online恢复同时调用查回。

范围：同一标签刷新恢复；sessionStorage关闭标签后不保证保留，不提供跨设备恢复。与未提交草稿次日清理不同，未确认请求不按日期自动丢弃。格式损坏记录显式报错，不静默视为无任务。现有正式提交入口仍禁用，后续接通提交时必须复用本controller。

## 接口适配骨架

CreationConversationAdapter接收由API层提供的函数，覆盖列表、轮次、活动任务、受理、查回、重命名、删除。无默认URL；已核对现有OpenAPI，仅有Agent会话路径，不能用于创作会话。HTTP绑定后统一使用authFetch并先解包响应。

映射：last_submitted_at→lastAcceptedAt、version→revision、session_id→sessionId、client_request_id→requestId、next_cursor→nextCursor。校验非空字符串ID、整数版本/轮次、日期、分页游标、total和会话归属；未知状态拒绝，queued→pending，succeeded→done，failed→error，结果卡活动状态→loading。保留现有完整参数/媒体字段；未来不同后端媒体字段仍需按最终契约补映射。

错误保留code；只有绑定时明确配置的rejectionCodes才标记definitiveRejection。HTTP状态、超时和响应损坏不能自行证明任务未受理。查回仅显式null表示暂未查到，不能触发重发。下载、编辑和资产操作不在这次骨架范围，不能把骨架当作完整HTTP transport。

## 验证

新增5项边界测试：刷新查回无重发、并发查回去重、账号隔离、正文不落盘、存储失败拦截、UUID版本保留、切账号迟到响应、字段状态与归属校验、明确拒绝码与错误回执保护。本轮最终全量创作测试118项全部通过。定向ESLint、build、architecture、diff检查通过；build保留大chunk告警。真实HTTP端到端待最终契约与接口。
