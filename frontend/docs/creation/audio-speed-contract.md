# 音频变速（2026-12-04）

前端入口：音频卡片与详情的变速按钮，复用现有弹窗外壳、底部操作、Slider、Button、播放图标和真实波形。范围0.5–3.0，默认1，步长0.05；整段处理，保持音调。暂停调整时保留播放位置，默认倍率禁用保存。无快捷档位；倍率数值框与滑块双向同步，支持手动输入和0.05步进，失焦/回车将越界值限制到0.5–3.0，空值恢复当前倍率。

保存委托现有 editAudio({source,destination,options})，options={mode:'audio_speed',requestId,speed,preserve_pitch:true,duration}。duration为源媒体时长，预计输出时长=duration/speed。倍率相对于当前源音频。后端需要真正处理文件（例如FFmpeg atempo），保存独立音频和轮次，保留原文件。

回执沿用音频编辑 {turn}：同会话独立轮次，edit_type=audio_edit，edit_mode=audio_speed，包含实际duration、speed、source_asset_id及音频cards。参数标签显示变速及倍率，隐藏模型。异步快照沿用会话任务恢复与更新链路；本音频action尚未提供独立任务轮询。后端幂等、正式adapter及异步联调尚未完成。

浏览器试听采用HTMLAudioElement.playbackRate和preservesPitch，不导出伪变速文件。试听与服务端实际处理可能有听感差异。当前本地预览可试听，保存明确提示后端未接入，不生成冒充处理完成的结果。正式文件下载及真实变速后时长需后端联调验收。

新增测试覆盖0.5/3边界、越界/1/NaN拦截和错误操作回执拒绝。浏览器验收由产品方执行。
