# 会话视频编辑回执与异步状态（2026-12-04）

这是前端 transport 约定，尚未连接正式后端端点。资产目录选择由其他工作负责，浏览器验收由产品方执行。

## 提交与读取

- editVideo({source,destination,options})：source 从 store 当前有效视频槽位取得，destination 固定为源 sessionId/turnId/outputId/slotIndex，不跟随当前选中会话变化。
- options 包含 mode（trim/frame_extract/upscale/subtitle_remove）、对应编辑参数和 requestId。不会传旧版 persistToCreation、resultHref 等保存目标参数。
- getVideoEdit({destination,taskId,requestId})：只读取原任务，不触发生成。
- 两者统一返回 {taskId,turn}。同步完成可省略 taskId；异步 loading 必须有非空 taskId，后续查询返回相同 taskId。
- turn 必须是源会话内独立轮次，id 不同于源轮次，sequence/revision 为有限数值，edit_type=video_edit，edit_mode 与请求一致。后续保持同一 turn.id，revision 单调不减。
- turn.cards 目前每次一个输出。frame_extract 为 image，其余为 video。卡片包含 id/type/status；status 为 loading/done/error，done 必须提供 imageUrl/originalUrl 或 videoUrl，error 可提供 error 文案。
- 不接收分离的 result 字段作为成功依据；由验证过的 done 卡片归一化 video_url/original_url/asset_id，供现有编辑弹窗消费。

## 前端行为

受理快照立即写入会话，随后每两秒读取原任务。弹窗关闭后继续运行并更新原会话；账号变化或会话删除后丢弃迟到结果。读取错误仅显示错误并退出 busy，不把正在生成的卡片改为失败；弹窗可继续读取原任务。服务端 error 快照才写入失败终态。

任务状态由会话 action 发布，弹窗订阅 busy/active/result/error/pending，不再误读旧版视频任务状态。超清和去字幕支持对比结果；剪辑在有效受理后关闭编辑和详情；选帧在完成后才调用保存完成回调。

相同账号、会话源槽位、编辑模式的在途调用共用 Promise。受理后重试只读 taskId；提交网络异常或回执不完整时保留 requestId 和原参数，重试原请求。后端必须实现账号内 requestId 幂等，返回相同任务/轮次，不能仅依靠前端防重。明确 rejected 的提交或服务端失败终态后，下一次操作生成新 requestId。

## 后端联调边界

尚无正式 editVideo/getVideoEdit adapter，未配置时明确报错，不回退旧生成历史保存接口。本轮没有伪造超清/去字幕的处理结果。

本 action 的订阅、requestId 和 taskId 保存在页面内存；刷新后的活动轮次由已有 listActiveTurns 恢复链路读取。本轮未实现刷新后重建编辑弹窗订阅及未知提交按 requestId 查找，需要正式后端提供查询与恢复协议后联调，不能宣称跨刷新端到端恢复完成。

## 验证

新增 Node 测试覆盖受理占位、连续点击去重、异步完成、读取重试不重提、未知提交沿用原参数与 requestId、切会话归属、账号切换/会话删除、错误归属/类型/操作/地址、失败终态、选帧归一化和版本倒退等。浏览器视觉验收未执行。
