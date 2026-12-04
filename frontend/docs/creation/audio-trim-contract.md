# 音频截取前端接入契约（2026-12-04）

最新资产来源补充：创作/项目资产音频使用today_recent受理并返回requestId/session/turn/taskId，已支持loading及原请求查回并进入目标会话；不接受asset-only回执。完整契约以仓库outputs/创作模块_后端联调交接记录_2026-12-04.md第6节为准；下方旧“跨刷新未实现”说明仅保留阶段历史，音视频现已具备请求编号日志及查询接线，正式HTTP待绑定。

已完成：卡片及详情入口、选区、试听、保存回调、防重复点击、同一选区失败重试复用requestId、账号epoch及会话删除防护、独立轮次回写。正式transport未注入时明确报错，保存不再触发下载。

## Transport

editAudio({ source, destination, options }) → { turn }

- destination: sessionId、turnId、outputId、slotIndex，始终为源卡片捕获的归属。
- options: mode=audio_trim、requestId、start_time、end_time、duration（秒，duration仅为客户端参考）。
- source仅供适配层选取稳定源资产ID，不能将任意客户端URL直接视为可信源。
- 后端对requestId幂等；同一请求重复查询/提交返回同一独立轮次。
- turn必须包含id、sessionId、sequence、revision、edit_type=audio_edit、edit_mode=audio_trim、start_time、end_time、duration及cards。
- cards包含稳定音频结果id、type=audio、status和可播放audioUrl。处理中可返回loading，随后通过现有轮次恢复/任务查询更新；不可将临时Blob当正式资产。
- 正式API路径尚未约定，不编造网络端点。归一化transport负责把后端字段映射到上述前端结构。

## 本地验收

DEV的view=conversation&sample=mixed中可真实截取测试WAV，保存后在源会话追加一轮。本地结果仅本页内存有效，刷新清除，不写后端或正式资产。URL在预览卸载时释放。

## 未完成

后端正式接口与状态恢复联调、跨刷新持久化、丢响应后的requestId查询确认（当前弹窗关闭重开不能恢复未确认提交）、真实源文件权限/过期处理、浏览器交互与视觉完整验收。当前解码限制32MB/10分钟仅是前端实现限制。
