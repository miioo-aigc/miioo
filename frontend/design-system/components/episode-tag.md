# 分集标签

EpisodeTag 从剧集解构既有分集标签提取，供剧集解构、项目概况共用。

- 胶囊圆角 999px，内边距 6px 16px，字号 14px、行高 20px。
- 选中：#2DC3E133 背景、#2DC3E180 描边、白色文字；未选中：#FFFFFF0D 背景、80% 白字。
- 接收 active、disabled、children、title、onClick、onDoubleClick，无业务依赖。
- 不改变剧集解构原有双击改名及新增分集功能。
- 可选 `compact` 默认为 false；开启时内边距为 2px 12px，仅项目总览使用，剧集解构保持原尺寸。
