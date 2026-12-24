# 画布视频二次编辑后端交接

核对后端默认分支 `6bd95204`，未核实线上部署版本。请确认部署环境已开放画布 executions 提交和查询、目标节点结果及资产视图接口。不要恢复旧的 `/api/creation/videos/{id}/...` 接口。

## 已有能力

画布 `video.extract_frame` 使用 `timestampSeconds`，`video.trim` 使用 `startSeconds/endSeconds`。两者指定独立 `targetNodeId`，原视频不覆盖。创作会话和资产库走 `media.edit`，选帧名为 `video.frame_extract`，参数 `timestamp`；分镜走 `/frames` 和 `/candidate-edits`。请联调首帧、末帧、剪辑到末尾、跨账号拒绝和刷新恢复。

## 后端待补：画布超清、去字幕

当前 `src/canvas/execution-contracts.ts` 未声明以下操作。以下为建议契约，不是已有实现。请在画布执行接口扩展，并同步请求示例、模型选择和版本要求。

- `video.upscale`：参数 `resolution` 枚举 `1080p`、`4k`，明确时长、计费及模型限制。
- `video.subtitle_remove`：参数 `region` 包含归一化 `x,y,width,height`，区域不得越界。明确是否允许省略。
- 沿用 `requestId` 幂等、`baseRevision`、`nodeId`、`expectedOutputVersion`，验证源视频授权与当前结果，指定不同的 `parameters.targetNodeId`，写入画布视频节点、资产和生成历史。禁止借用个人会话写入画布。
- 返回执行编号、画布与源节点、目标节点、操作名、状态、输出资产和结果编号。支持按执行编号查回、失败原因、恢复和取消。重复提交不得重复扣费或新增节点。

前端待接口确认后接入这两项。验收：原视频不变，新视频可播放下载，刷新保留，失败可重试，不产生重复资产。
