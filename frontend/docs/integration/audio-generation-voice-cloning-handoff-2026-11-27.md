# 配音生成与声音克隆：前后端交接文档

> 2026-12-04 当前状态：按用户要求，全部运行时开发模拟、演示开关及样例数据已移除，统一走真实接口。下文有关模拟入口、开关和历史验收的记录仅作历史留档，不再可用；单元测试替身不属于产品运行入口。


更新日期：2026-11-27（北京时间）

## 本轮收尾与固定试听文案

本轮确认统一试听文案，版本 voice_preview_zh_v1：

你好，很高兴在这里与你相遇。清晨的阳光洒进窗边，新的一天慢慢开始。无论是讲述一个故事，还是分享一段日常，都希望这个声音，能为你带来一点温暖。

- audition_text 现固定发送以上文案，不再等于用户朗读文案；后端映射 MiniMax text，保存合成 preview_url。点击试听仅播放已有文件，不重新合成收费。
- 新增实际提交字段：preview_text_version、recording_text（选中的完整朗读脚本）、script_id（S01～S10）、script_version（recording_zh_v1）、tags（JSON数组字符串）、notes、request_id（本次提交UUID）。这些字段已由前端发送，但现有服务端 OpenAPI 尚未扩展，必须后端接收/校验/持久化才算闭环。request_id 只有服务端实现去重后才能防重复计费；不声明已经实现端到端幂等。
- 后端使用 recording_text 或对应版本脚本作为 text_validation，不使用试听文案；accuracy、降噪等策略仍由后端控制。
- 已抽取 DubbingVoiceSettings，共用创作/画布效果映射；画布 effects 在 API 边界转换为 voice_modify，多个环境效果仍只取最后一个，没有新增上游叠加能力。
- 录音墙钟满300秒自动停止；原始Blob及转换后WAV均检查20,000,000字节上限；解码后检查10～300秒；WAV现固定32kHz、单声道16-bit PCM。后端仍必须实际校验，不能依赖浏览器计时和客户端声明。
- 自定义音色取消源录音试听兜底；仅preview_url/previewUrl可播放。
- 已区分生成中/失败/过期/取消/暂不可用/结果待确认，不对未知状态无限转圈。上传后请求失败保守显示结果待确认，不自动再次提交收费请求。
- 列表读取可手动重新查询；轮询禁止重入，切Tab/关闭清理旧响应，删除成功ID在会话中过滤，避免旧结果恢复卡片。
- 登录/登出通过auth:session-changed清理会话任务并取消客户端等待；请求回写检查会话代际。取消浏览器等待不代表撤销服务端已接受任务。
- 列表假数据模式现在明确阻止真实克隆。

待后端：新字段接收与保存、幂等去重、ASR/网关能力、真实任务持久化与跨刷新恢复、供应商清理/有效期、权限授权链路；待联调：浏览器实际录音解码与真实供应商成功/失败、费用核验。

## 1. 范围与事实边界

覆盖创作配音、画布音频节点输入区、选择音色、我的音色、创建资料和录音流程。音色设计（文本描述生成音色）已取消，不接入 /v1/voice_design；音乐生成不属于本次范围。

本文依据当前前端代码、仓库 src/api/openapi.json、用户提供的 MiniMax 官方指南/快速复刻 OpenAPI 附件。未检查服务端源码、未实际调用收费接口、未重新联网确认供应商协议变更。因此“已有契约”“前端已调用”“真实联调通过”是不同状态。

核心结论：

- 普通/高级入口已取消，统一原高级编辑能力。折叠只影响展示，不应影响生成参数。
- 本次没有创建或删除后端 HTTP 路由；新增的是前端封装与调用流程，复用已有 OpenAPI 路由。
- 录音克隆当前调用站内 POST /api/voices/clone-gateway，而不是浏览器直连 MiniMax。
- 上传文件确实转换为单声道 16-bit PCM WAV，格式类型符合官方 WAV 支持范围，但不能据此宣称大小、时长、内容和渠道均已合格。
- 标签/备注及朗读脚本已发送，画布效果器已共用映射；服务端接收、持久化和 ASR 仍需后端完成，见第 10 节。前端 UI 完成不等于全部功能已联调上线。

## 2. 已完成的前端变更

### 2.1 创作与画布配音输入

- 移除普通/高级模式切换入口。创作 dubbingAdvancedEnabled 恒为 true，画布提交 advancedEnabled=true。
- 旧草稿按统一高级编辑能力恢复，不因旧模式字段而丢文本、音色或效果。
- 更多参数/折叠只切换展示，保留文本、音色、语速、声调、音量和效果器。
- 选择音色按钮与模型按钮统一样式，选中后只显示音色名称；配音文字规格为 14px/22px。
- 保留情绪、停顿、语气词编辑，菜单定位跟随文字输入光标，适配画布缩放。
- 画布音频折叠输入区尺寸与图片/视频一致，展开使用大编辑区，文本从选择音色按钮下方开始；提高选择弹窗层级。
- 画布节点文字输入区两端对齐。这是展示变化，不新增服务端排版字段。

### 2.2 选择音色与管理

- Tab 为“官方音色库”“我的音色”，取消独立收藏 Tab，去掉标题中的 MiniMax。
- 星标功能保留；左下角“仅显示星标”筛选当前 Tab，不删除原 favorite 数据或接口。
- 官方音色支持搜索/筛选；我的音色只按名称搜索，不支持其他筛选。
- 我的音色复用官方卡片布局和居中播放按钮；只额外增加悬停删除按钮及“删除音色”Tooltip。
- 星标后方展示生成中/生成失败；未就绪音色不允许选入配音。
- 删除使用产品内 ConfirmDialog，取消不删除，确认后请求；忙碌时防重复提交，失败保留确认框。
- 删除音色与删除已生成音频为不同业务，不应删除错对象。

### 2.3 新建资料与录音

- 打开新建时隐藏选择音色内容，关闭后恢复。资料弹窗 600×500px（包含边框、内边距），圆角 20px。
- 名称必填、最多 20 字；备注选填、最多 200 字、不显示计数。
- 默认标签：影视配音、电台播音、广告营销、沉稳独白、智能客服。
- 标签按文字长度排列/换行，文字左右各 16px 内边距。自定义每个最多 12 字、最多添加 8 个，可删除，自定义按钮位于最后。
- “8 个”指自定义候选标签数量，不是包含默认标签的已选标签总数上限；后端不要无意收紧。
- 下次打开新建表单，不继承上次自定义候选标签。这不意味着已创建音色的标签不应持久化。
- 下一步展示 10 个固定朗读脚本，“换一个”按顺序循环，不是动态随机生成。
- getUserMedia + MediaRecorder 录音。录音不足 10 秒点击停止提示 Toast 并继续录制；停止后可试听/重录，取消或卸载释放麦克风。
- 点击开始生成，Store 接管 Blob，立即返回我的音色、清空搜索和仅星标条件，任务置顶；随后才执行 WAV 转换与上传，所以“生成中”也包含转换和上传。
- 关闭弹窗不终止已提交请求；刷新/关闭浏览器不能保证未上传完成任务继续执行。仅后端已接收、持久化的任务可能恢复。

## 3. 接口增删与复用矩阵

以下路径以当前站内代码和 OpenAPI 为准；请求使用统一鉴权，不向浏览器暴露供应商 API Key。

| 接口 | 用途及处置 | 本次变化 |
|---|---|---|
| GET /api/models?category=voice&available_only=true | 录音模型目录 | 复用，需筛出可用于克隆试听的模型 |
| GET /api/voices/official?provider=minimax | 官方目录 | 继续使用，不能与旧 tab=all 视图混为一谈 |
| GET /api/voices?tab=custom | 我的音色，包含 pending/failed | 继续使用；前端新增 skipCache 读取能力，skipCache 不作为 query 发给服务端 |
| POST /api/voices/clone-gateway | 录音克隆入口 | OpenAPI 已有；前端新增 apiCloneRecordedVoice 封装 |
| POST /api/voices/custom | 旧上传文件克隆 | apiCreateCustomVoice 仍保留，新录音流程不调用；不可直接删路由 |
| PATCH /api/voices/{voice_id} | 自定义音色资料更新 | 现有契约保留，当前新弹窗无编辑入口 |
| DELETE /api/voices/{voice_id} | 删除自己的音色和关联样本 | OpenAPI 已有；前端新增 apiDeleteCustomVoice 封装 |
| POST /api/voices/{voice_id}/favorite | 添加星标 | 继续使用，包含我的音色 |
| DELETE /api/voices/{voice_id}/favorite | 取消星标 | 继续使用，取消收藏 Tab 不等于取消星标接口 |
| POST /api/creation/audios/generate | 配音生成 | 继续使用，统一高级参数 |
| POST /api/creation/audios/generate-async | 长文本配音 | 继续使用，前端序列化文本 >500 字时走此路径 |
| GET /api/creation/audios/tasks/{task_id} | 配音任务轮询 | 保留；不是克隆音色状态接口 |
| GET /api/creation/audios、GET /api/creation/audios/{audio_id} | 历史与详情 | 保留 |
| DELETE /api/creation/audios/{audio_id} | 删除配音结果 | 保留，不等于删除音色 |
| POST /api/creation/audios/{audio_id}/favorite | 收藏配音结果 | 保留，不等于音色星标 |
| POST /api/creation/audios/batch-delete、batch-download；GET /api/creation/audios/{audio_id}/download | 批量管理/下载 | 保留 |

删除的逻辑/入口：普通高级切换、退出高级模式清空、收藏独立视图、新克隆流程中的本地文件上传入口。不是删除上述后端能力。本站“音色设计”取消也不授权删除后端已有代理。

## 4. 配音生成协议

创作和画布最终均调用 apiGenerateCreation 的 dubbing 分支。当前 500 字为产品路由阈值，不是 MiniMax 官方同步能力上限。非 MiniMax 模型 >500 字会被前端拒绝；站内别名也必须正确识别。

### 4.1 实际 HTTP body

| 字段 | 当前行为 |
|---|---|
| text | 编辑器序列化文本，含停顿、语气词、站内情绪标记 |
| prompt_raw | 当前与 text 同源，不是独立的干净纯文本，也不是 HTML |
| model | 站内 model_id，由后端映射到供应商模型 |
| advanced_mode_enabled | 新 UI 始终 true；保留兼容，不再依据折叠状态改普通模式 |
| voice_id | 顶层兼容字段，与 voice_setting.voice_id 保持一致 |
| speed | 顶层兼容，默认 1 |
| voice_setting | voice_id、speed、pitch、vol；默认 speed=1、pitch=0、vol=1 |
| voice_modify | 音色修饰；不同于 voice_setting.pitch |
| emotion | 旧整体情绪字段，可省略，不代表分段情绪数组 |
| reference_audio_url | 旧参考音频能力保留，不等于已克隆 voice_id |
| attachments | 画布上游音频绑定，沿用原协议，不是克隆样本 |
| session_id/shot_id/project_id | 原有业务归属，随场景传入 |

适配层还可透传 audio_setting、pronunciation_dict、timbre_weights、language_boost、subtitle_enable、subtitle_type、output_format、aigc_watermark、stream、stream_options。适配层支持不代表新 UI 每次都填，未设置通常省略。output_format 不应与 audio_setting.format（音频容器类型）混淆。

站内请求示例（不可不经转换直接发上游）：

    {
      "text": "你好。<#0.5#>(laughs){happy}很高兴见到你。{/happy}",
      "prompt_raw": "你好。<#0.5#>(laughs){happy}很高兴见到你。{/happy}",
      "model": "speech-2.8-hd",
      "advanced_mode_enabled": true,
      "voice_id": "MiiooVoiceExample001",
      "speed": 1,
      "voice_setting": {"voice_id":"MiiooVoiceExample001","speed":1,"pitch":0,"vol":1},
      "voice_modify": {"sound_effects":"spacious_echo"}
    }

### 4.2 文本标签和效果器

- 停顿序列化为 <#0.5#>；前端当前归一到 0.01～99.99 秒。供应商能否接受整个范围必须校验，不能据 UI 推断。
- 语气词序列化为 (laughs)、(chuckle)、(coughs)、(clear-throat)、(breath)、(sighs) 等，中文按钮标签已转换。官方克隆试听文档明确 2.8 HD/Turbo 支持语气词，不应对其他模型无条件放行。
- 分段情绪序列化为 {happy}内容{/happy}，支持 calm/fearful/happy/sad/fluent/angry/surprised/disgusted。这是站内约定，不应无证据当作 MiniMax 原生协议。后端须确认解析/去标签、分段合成及拼接实现；若只支持整体 emotion，双方需调整，避免直接读出花括号。
- 创作效果器映射：brightness→voice_modify.pitch、softness→intensity、clarity→timbre，非零才传；echo→spacious_echo、hall→auditorium_echo、telephone→lofi_telephone、electronic→robotic。
- 当前 selectedEffects 只取最后一个，不等于已经支持多个效果真正叠加。
- 创作与画布共用 DubbingVoiceSettings；公共 API 将画布 effects 转为 voice_modify。服务端接收的是 voice_modify，不要求读取前端内部 effects。

### 4.3 返回与历史

短文本前端兼容直接音频结果或 task_id；建议稳定返回 {id,audio_url,asset_id} 或 {task_id}。异步必须返回真实 task_id。任务成功建议 {status:"completed",result:{id,audio_url,asset_id}}，失败状态和 error/message 与既有轮询适配对齐。

历史保存实际模型、音色、序列化原文和生成参数，供再编辑；不能只存显示用文本。底层由后端映射到 /v1/t2a_v2 或现有异步长文本接口。三份用户附件主要讲克隆，不足以证明每个 TTS 参数在每种模型和网关均可用。

## 5. 克隆站内请求与建议扩展

### 5.1 当前前端发送字段

POST /api/voices/clone-gateway，multipart/form-data，浏览器生成 boundary：

| 字段 | 来源 |
|---|---|
| name | 第一步名称 trim，必填 |
| file | voice-recording.wav，audio/wav |
| model_id | 录音步骤选择的站内模型 ID |
| audition_text | 固定试听文案，内容见文首；与朗读脚本分离 |
| preview_text_version | voice_preview_zh_v1 |
| recording_text | 用户此次选中的完整朗读脚本，供内容校验 |
| script_id / script_version | S01～S10 / recording_zh_v1 |
| tags | 已选标签，JSON 数组字符串 |
| notes | 备注，最多200字 |
| request_id | 本次提交UUID；服务端须实现幂等才可防重复计费 |

未直接发送供应商字段 text_validation、accuracy、降噪/归一化开关和 aigc_watermark；后端按上述站内字段与平台策略映射，不把 FormData 原样透传供应商。

### 5.2 后端需扩展现有接口（前端已发送，服务端待接收）

| 字段 | 定义及目的 |
|---|---|
| tags | multipart JSON 字符串数组；持久化已选默认/自定义标签，校验长度，不用不明确的逗号分隔 |
| notes | 可选、≤200 字；响应可映射 description，双方统一 |
| script_id + script_version | 版本化脚本编号，后端取对应原文作校验，避免客户端任意替换 |
| recording_text | 已传原文，与 audition_text 分开；后端校验与版本化脚本一致 |
| preview_text_version | 固定试听文案版本，便于审计与后续升级 |
| request_id | 前端发送的幂等标识；按用户隔离去重，并校验重复请求内容一致 |

优先扩展现有 clone-gateway，不重复造近义路由。降噪、归一化、ASR 阈值先由后端策略决定，不必增加 UI。脚本可先作为服务端静态配置，不强制新增脚本目录接口。状态仍可用当前 GET custom 查询，不强制新增 task 路由。所有扩展须同步 OpenAPI 和前端 FormData。

### 5.3 音色返回字段

保证现有 VoiceResponse 的 id（站内 UUID）、voice_id（当前前端操作标识）、provider_voice_id、name/display_name、provider、is_custom、clone_status、supports_generate、is_enabled、is_favorite、supports_favorite、tags、description、preview_url、source_audio_url、expires_at 等含义一致。

- 状态至少统一 pending/ready/failed。前端只认 ready 为就绪，pending/queued/processing/cloning/running 显示生成中；failed/expired/canceled 分别展示失败/过期/取消，未知不可用状态显示暂不可用，不无限等待。
- pending/failed 必须保留在 custom 列表，不能按 supports_generate=false 删除；is_enabled=false 当前被前端过滤，不用它表示普通等待。
- ready 表示供应商真实成功且可用于 TTS，不是样本上传成功。
- preview_url 必须是固定试听文案合成的克隆结果，不是原录音；自定义音色已取消 source_audio_url 试听兜底。返回 is_custom=true。点击播放不应重新调用合成接口。
- 建议补 error_code/error_message、created_at/updated_at/model_id，便于失败排错；当前 UI 未完整使用。
- 当前 DELETE 使用 voice_id。如果服务端只接受站内 UUID，需兼容或前端另传 id，必须联调，不可混用。

建议 pending 返回：

    {
      "id":"server-resource-uuid",
      "voice_id":"MiiooVoiceExample001",
      "provider_voice_id":"MiiooVoiceExample001",
      "name":"温暖叙事男声",
      "is_custom":true,"provider":"minimax",
      "clone_status":"pending","supports_generate":false,"is_enabled":true,
      "is_favorite":false,"supports_favorite":true,
      "tags":["影视配音","沉稳独白"],"description":"适合故事旁白。",
      "preview_url":null
    }

### 5.4 任务生命周期

推荐保存文件和任务后尽快返回 201 + pending，由 worker 调供应商，更新 ready/failed。当前前端也兼容长请求最终直接 ready，但易出现超时、结果未确认、重复付费。

前端仅在弹窗打开、我的音色存在等待记录时，每 4 秒查询列表；关闭停止轮询，重新进入再读。不是全局后台轮询，也没有跨刷新保存前端 Blob。

删除须校验归属、处理 worker 竞态，避免删后复活；明确原样本、试听文件、供应商音色的清理策略。已有生成音频不应跟着误删。请求超时不能假设服务端没创建，也不能自动换模型/换供应商重试收费。

## 6. MiniMax 官方克隆调用协议

来源为用户提供附件，未在本次联网重查。参考：[文档目录](https://platform.minimaxi.com/docs/llms.txt)、[快速复刻 API](https://platform.minimaxi.com/docs/api-reference/voice-cloning-clone.md)、[上传复刻音频](https://platform.minimaxi.com/docs/api-reference/voice-cloning-uploadcloneaudio.md)、[同步语音合成](https://platform.minimaxi.com/docs/api-reference/speech-t2a-http)。

### 6.1 上传主样本

服务端 POST https://api.minimax.cn/v1/files/upload，Bearer 密钥，multipart：purpose=voice_clone，file=样本，取 file.file_id。

限制：mp3/m4a/wav；10 秒≤时长≤5 分钟；文件≤20 MB。实际解码检测，不信任扩展名、MIME 或前端计时。

### 6.2 调用复刻

服务端 POST https://api.minimax.cn/v1/voice_clone，Bearer 密钥，JSON：

| 参数 | 要求和映射 |
|---|---|
| file_id | 必填，样本上传 ID，int64，避免大整数精度损失 |
| voice_id | 必填，后端生成唯一 ID，长度8～256、英文字母开头、仅字母数字和 -/_、不能以 -/_ 结尾，不可重复，不用用户中文名称 |
| text | 可选，结果试听朗读文本，≤1000 字符；当前 audition_text 映射这里 |
| model | 有 text 时必填，试听合成模型；目标 speech-2.8-hd 或 speech-2.8-turbo，不是裸 speech2.8 |
| language_boost | 可选，例如 auto、Chinese，后端策略决定 |
| text_validation | 可选，预期样本朗读原文，≤200 字符；不同于试听 text |
| accuracy | ASR 相似度 [0,1]，默认0.7；省略或0均取默认0.7 |
| need_noise_reduction | 可选，默认 false，降噪 |
| need_volume_normalization | 可选，默认 false，音量归一化 |
| aigc_watermark | 可选，默认 false，试听末尾节奏标识；不等于完整授权/合规方案 |
| clone_prompt | 可选，本次没有短示例音频采集，不传 |

model 是“克隆结果试听合成模型”，克隆本身为 voice_clone 能力，不应把 UI 描述为选择某个独立 Speech2.8 训练模型。站内 model_id 可能是渠道别名，后端必须映射。OneLink 是否透传校验等字段尚未验证，不能直接照搬官方直连协议就宣称网关已支持。克隆与后续 TTS 应使用可访问同一 voice_id 的账号/渠道。

后端直连示例：

    {
      "file_id":123456789,
      "voice_id":"MiiooVoiceExample001",
      "text":"晚上好，这里是晚安电台。",
      "model":"speech-2.8-hd",
      "text_validation":"这里替换为当前选中脚本的完整原文。",
      "accuracy":0.7,
      "need_noise_reduction":false,
      "need_volume_normalization":false,
      "aigc_watermark":false
    }

如启用 clone_prompt，需另传小于8秒的 mp3/m4a/wav（≤20MB），purpose=prompt_audio，获取另一个 file_id 放入 prompt_audio；同时填写与这段短音频一致、句末有标点的 prompt_text。不能把10秒以上主录音直接当短示例音频。

### 6.3 成功、失败和运营规则

- 检查 HTTP 和 base_resp.status_code==0。试听在 demo_audio，后端转成站内 preview_url；voice_id 已在请求定义，不能假设响应一定再返回。
- 保存 extra_info 中实际时长、大小、采样率和 usage_characters，计费以真实供应商信息为准。
- 1043 表示 ASR 文本相似度未通过；2038 为复刻权限/账号认证；1001超时、1002限流、1004鉴权、2013格式异常等应映射可读错误、保留排错 ID，不泄露密钥。
- ASR 相似度不是活体检测、也不证明录音所有权；仍需授权声明、样本权限与留存删除策略、审计与防滥用。目前未形成完整前端授权留痕链路。
- 官方附件说明克隆音色7天内未正式调用会被删除；不能把试听视为正式使用，也不能推导“每7天必删”或“用一次永久保存”。应追踪有效性并处理过期。
- 试听 text 按字符正常计费；不要使用已取消的音色设计接口“2元/万字符”当作克隆定价。以当前模型/账户价格为准。
- input_sensitive 的附件 schema 与示例形态不同，对象/布尔及类型字段应以真实响应验证兼容，不硬编码臆测。

## 7. 录音格式是否支持

| 阶段 | 当前实现 |
|---|---|
| 浏览器采集 | MediaRecorder 未指定 mimeType，由浏览器决定；Chromium 常见 WebM/Opus，其他浏览器可能 MP4/AAC，不统一 |
| 本地试听 | recorder.mimeType 对应原始 Blob，通过临时 object URL 播放 |
| 提交时转换 | AudioContext.decodeAudioData 解码，重新写 RIFF/WAVE 头和 PCM 采样 |
| 上传格式 | 真正单声道 PCM signed 16-bit little-endian WAV，文件名 voice-recording.wav、audio/wav |
| 采样率 | OfflineAudioContext 固定重采样到32kHz，与原设备采样率无关 |

结论：不是改后缀，确实转码，WAV 格式属于官方支持范围。但还需满足：

- 前端10秒为墙钟时间，不保证有效人声时长，后端必须实际检测。
- 已做300秒自动停止、原始Blob及输出WAV的20,000,000字节限制、解码后10～300秒校验；未做静音/削波/多人检测。
- 当前32kHz×300秒×2字节约19.2MB，含WAV头仍在20MB以内，最终按实际大小检测。32kHz是平台内部策略，不是附件规定的固定采样率。
- 后端仍须独立解码、校验与必要的规范化，不信任客户端提交。
- 后端先限制上传体积和解码资源，再校验真实编码/时长；前端也应补上限及清晰提示。
- Chrome/Edge/Safari 解码、权限、资源释放、内存实测仍需执行。转换失败当前会进入失败状态，不会上传伪WAV。

## 8. 十段朗读文案：完整副本

后端应有版本化副本，用于 ASR、审计和问题复现。前端已发送 script_id（S01～S10）、script_version（recording_zh_v1）和 recording_text，下列为对应的完整原文。

每次只上传选中的ID/版本及原文，不上传全部10段。朗读原文对应 text_validation，固定 audition_text 对应 text。ASR相似度校验如启用，长度须≤200字符。

### S01

搬家那天，邻居家的小女孩送来一盆花，说是妈妈让她带来的见面礼。第二天清早，她又踮着脚来敲门，小声问我：“花还好吗？我能每天过来，和你一起给它浇水吗？”

### S02

忙碌的早晨，也值得一杯好咖啡。新鲜研磨，慢慢萃取，让浓郁香气唤醒每一份期待。从今天起，把片刻时间留给自己。在第一口醇香里，找到开启今天的好心情。

### S03

晚上好，这里是晚安电台。如果今天有些疲惫，就把心事暂时放下。窗外的城市还没睡，而此刻，这首歌只想轻轻陪着你。愿你今晚睡得安稳，明早醒来又有新的期待。

### S04

你有没有发现，长大以后，我们越来越擅长安排时间，却很少问自己是否快乐？今天这期节目，想和你聊聊那些被忽略的小愿望。也欢迎你想一想，最近有什么事让你笑出了声。

### S05

您好，已为您查询到最新物流信息。您的包裹正在配送中，预计今天下午六点前送达。如需修改收货时间，请告诉我，我来协助您处理。配送员联系您时，还请留意接听电话。

### S06

今天没有安排特别的行程，我打算沿着河边走一走，买一束花，再找家小店吃早餐。偶尔这样慢下来，好像也能把普通日子过得很开心。要是碰到有趣的事情，就拍下来分享给你们。

### S07

清晨的古镇还带着薄薄的雾，石板路上，早餐铺刚刚开门。跟着热气和香味往前走，也许下一个转角，就藏着你喜欢的风景。不妨找个临窗的位置，听听小镇苏醒的声音。

### S08

为什么下雨之后，空气闻起来格外清新？一部分气味来自泥土中的微生物。雨滴落地时，会把这些气味带进空气，送到我们的鼻尖。尤其久旱后的第一场雨，这种气味往往更明显。

### S09

这个周末，把快乐安排上！河畔生活节即将开场，现场有音乐演出、手作市集，还有你喜欢的街头美食。带上朋友，一起来逛逛吧！从午后逛到日落，总有一份惊喜等着你发现。

### S10

以前，我总觉得，只有走得足够快，才不会落后。后来才发现，停下来看看身边的人，认真吃一顿饭，也是在好好地向前生活。现在的我，开始愿意给自己多一点时间和耐心。

## 9. 代码入口

- src/components/creation/CreationInputCard.jsx：统一编辑与效果器映射；CreationInputSurface.jsx、CreationDubbingAdvancedToolbar.jsx、CreationPromptEditor.jsx：输入展示。
- useCreationPromptInteraction.js、DubbingInlineMenuPosition.js：序列化、文本标签与定位；CreationDraftStorage.js：旧草稿。
- src/components/canvas/CanvasAudioCreationPanel.jsx、CanvasCreationPanel.jsx、UseCanvasAudioGeneration.js：画布输入与生成。
- CreationDubbingVoiceModal.jsx、DubbingVoiceCard.jsx、DubbingVoiceFilters.jsx：目录、状态、星标、删除。
- CreationNewVoiceModal.jsx、CreationVoiceRecordingStep.jsx：资料、脚本、录音。
- src/stores/customVoiceStore.js、src/utils/RecordingWave.js：会话提交与转码。
- src/api/voices.js、src/api/creation.js：接口封装及同步/异步生成适配。
- src/api/CustomVoicePreview.js、.env.voice-preview：仅用于前端列表验收。

## 10. 联调前待办与风险

### 后端优先项

1. 验证 clone-gateway 服务、账号/渠道、模型映射、后续TTS可见性。
2. 扩展标签备注、脚本版本/原文持久化和 OpenAPI。
3. 上传解码、安全体积限制、10～300秒/≤20MB校验和规范转码。
4. 持久化真实 pending/ready/failed，幂等、失败原因、超时后结果确认，列表返回不可用项。
5. 验证网关是否支持官方 text_validation/accuracy；不支持时明确自建ASR/直连方案，不默默忽略。
6. 分段情绪解析/合成、语气词和停顿的模型能力校验。
7. ID类型、星标/删除归属、样本保留/删除、音色有效期和授权审计。

### 已完成的前端收尾

1. 已补全标签、备注、脚本、固定试听版本和 request_id 的 FormData。
2. 创作与画布共用效果映射，不宣称多个环境效果叠加。
3. 已补录音时间/体积限制及32kHz WAV；上传后失败保守显示结果待确认，不自动重提收费请求。
4. 自定义试听仅使用克隆结果；终态与未知状态分别展示。
5. 列表查询错误支持重新查询；轮询禁止重入，关闭/切Tab后忽略过期响应。
6. 登录/登出清理会话任务，取消客户端等待，并隔离旧会话响应。
7. 删除成功ID在当前组件会话中过滤，防止旧列表复活；星标请求防重复提交。

前端不负责替代服务端幂等、跨刷新任务恢复、授权审计和媒体质量检查。上述逻辑仍须通过真实浏览器、服务端和供应商联调验收。

## 11. 联调验收

本轮自动检查：18项定向测试通过（录音边界、WAV头/采样率/位深/释放、终态展示、效果映射、草稿恢复、画布生成与试听按钮）；生产构建、定向ESLint、架构检查和git diff --check通过。WAV测试使用模拟音频上下文，不替代设备实测。全仓lint仍有Home.jsx:291、829两项既有错误及9条警告，本轮未修改这些无关文件。以下复选项为真实联调待验收，不代表已通过。

- [ ] 折叠/展开参数不变；旧草稿恢复、历史再编辑不丢音色和标签。
- [ ] 创作/画布生成参数一致，尤其画布效果器。
- [ ] 500/501字路由和模型别名正确，异步失败/成功有真实结果。
- [ ] 情绪标记不被读出，停顿与语气词实际生效。
- [ ] 9秒不能停止，10秒可停止；真实音频时长合格。
- [ ] 超5分钟/20MB、静音、损坏、伪后缀正确拒绝。
- [ ] Chrome/Edge/Safari录音、试听、转WAV和释放麦克风。
- [ ] 十段脚本逐字一致；启用ASR时符合/不符合分别成功或返回1043。
- [ ] pending→ready/failed来自真实后端；刷新/重试不重复扣费。
- [ ] 名称/标签/备注刷新后保留，新表单不继承自定义候选标签。
- [ ] 搜索、星标、仅星标、删除取消/失败/已选项均正常。
- [ ] 克隆音色在创作和画布均可正式合成，试听不是原录音。
- [ ] 跨账号不可访问对方音色，登出清理会话状态。
- [ ] 权限不足、过期、限流、余额不足正确反馈，日志无密钥。

## 12. 假数据与正式联调

本地 npm run dev -- --mode voice-preview 启动专用模式；要求 DEV、VITE_USE_MOCK=true、VITE_CUSTOM_VOICE_PREVIEW=true 同时满足。6条记录模拟正常/星标/长文本/等待/失败/空资料，删除和星标只改内存，刷新恢复，无真实试听，确认时禁止进入真实生成。

该模式只模拟列表，不是克隆服务沙箱！不要用其开始生成来试收费接口。正式联调用正常 dev 和 VITE_USE_MOCK=false；有卡片、有动画不代表真实服务接通。

