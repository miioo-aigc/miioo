const PROVIDER_MESSAGES = new Map([
  ['MATERIAL_GROUP_NOT_READY', '当前素材组尚未就绪或不可用，请刷新素材库后重试'],
  ['PROVIDER_NOT_CONFIGURED', '请先配置 OneLinkAI API Key'],
  ['PROVIDER_DISABLED', 'OneLinkAI 服务已停用'],
  ['PROVIDER_AUTH_REJECTED', 'OneLinkAI API Key 验证失败，请检查或更换'],
  ['PROVIDER_KEY_INVALID', 'API Key 格式无效'],
  ['PROVIDER_UNAVAILABLE', '暂时无法读取或更新 OneLinkAI 配置，请稍后重试'],
  ['PROVIDER_CREDENTIAL_CHANGED', 'API Key 已更新，请重新测试连接'],
  ['PROVIDER_REFRESH_SUPERSEDED', '已开始新的连接测试，请查看最新结果'],
  ['PROVIDER_CREDENTIAL_UNAVAILABLE', 'API Key 暂不可用，请重新保存'],
  ['MODEL_HIDDEN', '模型已下架或不可见'],
  ['MODEL_NOT_FOUND', '模型不存在'],
  ['MODEL_ROUTE_DISABLED', '模型路由已停用'],
  ['MODEL_USAGE_UNSUPPORTED', '模型不支持当前用途'],
  ['MODEL_USAGE_REQUIRED', '请选择模型用途'],
  ['MODEL_DISABLED', '此模型在当前用途已停用'],
  ['MODEL_CONTEXT_WINDOW_REQUIRED', '对话模型缺少上下文窗口配置'],
  ['MODEL_MAX_OUTPUT_TOKENS_REQUIRED', '对话模型缺少最大输出配置'],
  ['MODEL_DEFAULT_NOT_SET', '当前用途尚未设置默认模型'],
  ['MODEL_DEFAULT_INVALID', '当前默认模型已失效'],
  ['ADAPTER_PENDING', '等待模型路由适配'],
  ['LEGACY_MODEL_REF_INVALID', '模型引用已失效'],
  ['UPSTREAM_AUTH_REJECTED', 'OneLinkAI 拒绝了此 API Key'],
  ['UPSTREAM_RATE_LIMITED', 'OneLinkAI 请求过于频繁，请稍后重试'],
  ['UPSTREAM_UNAVAILABLE', 'OneLinkAI 服务暂不可用'],
  ['UPSTREAM_TIMEOUT', '连接 OneLinkAI 超时'],
  ['UPSTREAM_CANCELLED', '连接测试已取消'],
  ['UPSTREAM_RESPONSE_INVALID', 'OneLinkAI 返回的目录格式无效'],
  ['UPSTREAM_RESPONSE_TOO_LARGE', 'OneLinkAI 返回的目录过大'],
  ['UPSTREAM_RESPONSE_OR_TRANSPORT_ERROR', '无法读取 OneLinkAI 返回的目录'],
  ['BODY_INVALID', '请求内容无效，请检查输入后重试'],
  ['MEDIA_INPUT_INVALID', '媒体素材或处理参数无效，请检查后重试'],
  ['CANVAS_TEXT_BUDGET_EXCEEDED', '文本超过当前模型可用的上下文长度，请精简输入或上游内容'],
  ['CANVAS_EXECUTION_SNAPSHOT_TOO_LARGE', '上游内容过大，请精简后重试'],
  ['ASSET_INPUT_INVALID', '参考素材不可用或格式不受当前模型支持，请更换素材或切换模型'],
  ['IMAGE_SUBMISSION_UNKNOWN', '图片提交结果暂未确认，请稍后查看任务状态'],
  ['IMAGE_ADMISSION_UNKNOWN', '图片任务受理结果待确认，请查询原任务，勿重复发送'],
  ['IMAGE_REJECTED', '图片请求被服务商拒绝，请检查模型和参数'],
  ['IMAGE_AUTH', '图片服务认证失败，请检查服务商 API Key'],
  ['IMAGE_LIMITED', '图片服务请求受限，请稍后重试'],
  ['IMAGE_MODEL_NOT_FOUND', '图片模型不存在或不可用，请检查模型 ID'],
  ['IMAGE_EXECUTION_FAILED', '图片生成失败，请稍后重试'],
  ['IMAGE_QUERY_UNKNOWN', '暂时无法确认图片生成结果，请稍后查看任务状态'],
  ['IMAGE_QUERY_FAILED', '图片生成失败，请稍后重试'],
  ['IMAGE_QUERY_LIMIT', '图片生成等待超时，请稍后查看任务状态'],
  ['IMAGE_CREDENTIAL_UNAVAILABLE', '图片服务凭据暂不可用，请检查服务商配置'],
  ['IMAGE_DOWNLOAD_FAILED', '图片结果下载失败，请查看原任务的恢复状态'],
  ['IMAGE_STORAGE_UNAVAILABLE', '图片结果暂时无法保存，请查看原任务的恢复状态'],
  ['IMAGE_OUTPUT_INVALID', '图片服务返回的结果无效'],
  ['IMAGE_REFERENCE_LIMIT', '参考图片大小超出限制，请缩小后重试'],
  ['IMAGE_UNAVAILABLE', '图片服务暂不可用，请稍后重试'],
  ['IMAGE_NO_OUTPUTS', '图片服务未返回可用图片，请调整参数后重试'],
  ['COMPUTE_QUOTA_EXCEEDED', '当前并发任务已达上限，请等待已有任务完成'],
  ['VIDEO_INPUT_INVALID', '视频参数或参考素材无效，请核对当前模式的要求'],
  ['VIDEO_INPUT_CHANGED', '视频参考素材已变化，请重新选择'],
  ['VIDEO_MODE_UNSUPPORTED', '所选模型不支持当前视频模式，请更换模式或模型'],
  ['VIDEO_MATERIAL_MODE_UNSUPPORTED', '当前视频模式不支持选中的认证素材，请更换模式或素材'],
  ['VIDEO_CAPABILITIES_STALE', '视频模型能力已更新，请核对当前参数后重新发送'],
  ['VIDEO_QUOTA_EXCEEDED', '视频并发任务已达上限，请等待已有任务完成'],
  ['VIDEO_SUBMISSION_UNKNOWN', '视频提交结果待确认，请查询原任务，勿重复发送'],
  ['VIDEO_ADMISSION_UNKNOWN', '视频任务受理结果待确认，请查询原任务，勿重复发送'],
  ['VIDEO_QUERY_IDENTITY_INVALID', '视频查询回执与原任务不符，请查询原任务，勿重复生成'],
  ['VIDEO_QUERY_LIMIT', '视频查询已超时，请查看原任务状态，勿重复生成'],
  ['VIDEO_CREDENTIAL_UNAVAILABLE', '视频服务凭据暂不可用，请检查服务商配置'],
  ['VIDEO_AUTH', '视频服务认证失败，请检查服务商 API Key'],
  ['VIDEO_LIMITED', '视频服务请求受限，请稍后重试'],
  ['VIDEO_REJECTED', '视频请求被服务商拒绝，请检查模型和参数'],
  ['VIDEO_UPSTREAM_FAILED', '视频生成失败，请检查模型和参数'],
  ['VIDEO_MATERIALIZATION_FAILED', '视频结果保存失败，请查看原任务的恢复状态，勿重复生成'],
  ['VIDEO_MATERIALIZATION_LIMIT', '部分视频结果已达保存次数上限，请查看原任务的恢复状态，勿重复生成'],
  ['VIDEO_UNAVAILABLE', '视频服务暂不可用，请稍后重试'],
  ['RESULT_CONFLICT', '原任务当前无法恢复，请查询原任务状态'],
  ['VOICE_UPSTREAM_REJECTED', '音色请求被服务商拒绝，请核对配置'],
  ['VOICE_UPSTREAM_UNAVAILABLE', '暂时无法读取音色，请稍后重试'],
  ['VOICE_NOT_FOUND', '音色不存在或与所选配音模型不匹配，请重新选择音色'],
  ['SHOT_VOICE_REQUIRED', '请先为镜头中的角色或旁白选择音色'],
  ['SHOT_VIDEO_VOICE_SAMPLE_REQUIRED', '当前镜头缺少可用的音色样本，请先生成配音或更换音色'],
  ['SHOT_VOICE_MODEL_MISMATCH', '镜头音色与所选配音模型不匹配，请更换音色或模型'],
  ['AUDIO_CONCURRENCY_LIMIT', '配音并发任务已达上限，请等待已有任务完成'],
  ['AUDIO_SUBMIT_UNKNOWN', '配音提交结果待确认，请查询原任务，勿重复发送'],
  ['AUDIO_ADMISSION_UNKNOWN', '配音任务受理结果待确认，请查询原任务，勿重复发送'],
  ['AUDIO_INPUT_INVALID', '配音输入无效，请检查文案、音色和参数'],
  ['AUDIO_TEXT_INVALID', '配音文案无效，请检查内容和长度'],
  ['AUDIO_FORMAT_INVALID', '当前配音模型不支持所选输出格式，请更换格式'],
  ['AUDIO_TEXT_MARKER_INVALID', '配音文案中的标记无效，请检查后重试'],
  ['AUDIO_SAMPLE_INVALID', '录音样本无效，请检查文件大小和内容'],
  ['AUDIO_SAMPLE_DURATION_INVALID', '录音样本时长不符合当前模型要求，请更换样本'],
  ['AUDIO_SAMPLE_FORMAT_INVALID', '当前复刻模型不支持该录音样本格式，请切换模型'],
  ['AUDIO_PARAMETERS_INVALID', '配音参数无效，请核对所选模型的参数范围'],
  ['AUDIO_UPSTREAM_REJECTED', '配音请求被服务商拒绝，请检查模型、音色和参数'],
  ['AUDIO_STORAGE_UNAVAILABLE', '音频结果暂时无法保存，请查看原任务的恢复状态'],
  ['AUDIO_PROCESSING_UNAVAILABLE', '音频处理暂时受阻，请查看原任务状态'],
  ['AUDIO_UNAVAILABLE', '配音服务暂不可用，请稍后重试'],
  ['MODEL_QUOTA_EXCEEDED', '当前服务商余额或额度不足，请充值或更换模型'],
  ['MODEL_AUTH_FAILED', '当前服务商 API Key 鉴权失败，请检查配置'],
  ['MODEL_RATE_LIMITED', '当前服务商请求过于频繁，请稍后重试'],
  ['MODEL_CONTEXT_OVERFLOW', '对话内容超出当前模型上下文长度上限'],
  ['MODEL_TIMEOUT', '当前模型响应超时，请稍后重试'],
  ['MODEL_UPSTREAM_ERROR', '当前服务商暂时无法完成回复，请稍后重试'],
  ['IMAGE_OPERATION_UNSUPPORTED', '所选模型不支持当前图片参数，请调整输入或更换模型'],
  ['IMAGE_INPUT_INVALID', '图片参数无效，请检查输入后重试'],
  ['VIDEO_INPUT_OR_CREDENTIAL_UNAVAILABLE', '当前视频输入或服务不可用，请检查素材和模型设置'],
  ['SESSION_HAS_ACTIVE_TASKS', '此会话有未完成或待确认任务，暂时无法删除'],
  ['VOICE_UNAVAILABLE', '此音色暂不可用，请重新选择'],
  ['ASSET_NOT_FOUND', '参考素材已不可用，请移除或替换'],
  ['MATERIAL_NOT_FOUND', '参考素材已不可用，请移除或替换'],
  ['MATERIAL_BUSY', '素材正在处理中，请稍后重试'],
  ['MATERIAL_NOT_ACTIVE', '认证素材尚不可用，请检查审核状态或更换素材'],
  ['MATERIAL_VERIFICATION_UNAVAILABLE', '暂时无法核验认证素材，请稍后重试'],
  ['UPSTREAM_REJECTED', '服务商拒绝了本次操作，请检查账号配置和素材'],
  ['LIVE_MATERIAL_PROVIDER_ACCESS_DENIED', '当前 API Key 无法使用该真人素材，请切回原 API Key 或更换素材'],
  ['LIVE_MATERIAL_REAUTH_REQUIRED', '真人素材需要重新认证后才能继续生成'],
  ['LIVE_MATERIAL_DELETED', '供应商侧真人素材已删除，请更换素材'],
  ['PROVIDER_CREDENTIAL_INVALID', '当前 API Key 无效，请前往 API 配置检查'],
  ['MODEL_OUTPUT_INVALID', '模型返回的内容不符合要求，请调整输入或切换模型后重试'],
  ['MODEL_OUTPUT_TRUNCATED', '模型输出被截断，请精简输入或更换模型'],
  ['MODEL_CONTEXT_BUDGET_INSUFFICIENT', '模型输入容量不足，请精简内容或切换模型'],
  ['STORYBOARD_WORKBOOK_ROW_CONFLICT', '镜头与原表行不匹配，请恢复导入版本或重新导入原表'],
  ['REVISION_CONFLICT', '任务期间内容已变化，请刷新后检查'],
  ['SUBJECT_IMAGE_FAILED', '主体图片生成失败，请检查模型和参考图'],
  ['SHOT_VIDEO_EDIT_MEDIA_FAILED', '视频预处理失败，请检查原视频后重试'],
  ['SHOT_VIDEO_EDIT_DURATION_UNSUPPORTED', '当前视频时长不支持此编辑操作，请更换视频或调整时长'],
  ['MEDIA_OPERATION_UNAVAILABLE', '当前视频处理操作暂不可用'],
  ['INPUT_INVALID', '原视频或处理参数无效，请检查素材和所选时间范围'],
  ['INPUT_CHANGED', '原视频已变化，请重新选择'],
  ['INPUT_TOO_LARGE', '原视频过大，请压缩后重试'],
  ['INPUT_TOO_LONG', '原视频时长超过限制，请缩短后重试'],
  ['OUTPUT_INVALID', '处理结果无效，请检查原视频和所选时间范围'],
  ['CAPABILITY_UNAVAILABLE', '视频处理功能暂不可用，请稍后重试'],
  ['EXECUTION_FAILED', '视频处理失败，请检查原视频和所选时间范围'],
  ['EXECUTION_TIMEOUT', '视频处理超时，请缩短视频后重试'],
  ['STORAGE_FAILURE', '视频处理结果保存失败，请稍后重试'],
  ['WORKER_INTERRUPTED', '视频处理已中断，请稍后重试'],
  ['DISK_FULL', '视频处理空间不足，请稍后重试'],
]);

export function getProviderModelMessage(code, fallback) {
  const message = PROVIDER_MESSAGES.get(code);
  if (!message && typeof code === 'string' && code.startsWith('VIDEO_QUERY_')) {
    return '暂时无法确认视频生成结果，请查询原任务，勿重复生成';
  }
  return message ?? fallback;
}

const modelFailures = [
  [/credit(?:s)?insufficient|insufficient(?:balance|quota|credits?)|quotaexceeded|余额不足|额度不足|积分不足|预扣费额度失败/, '当前模型供应商余额或额度不足，请充值或切换供应商后重试'],
  [/invalidapikey|apikey(?:invalid|expired)|modelauthfailed|upstreamauth(?:invalid|rejected)|apikey(?:无效|已失效)/, '当前供应商密钥无效或已过期，请检查密钥配置'],
  [/model(?:permissiondenied|accessdenied|forbidden)|permissiondenied|donothaveaccessto(?:this|the)model/, '当前密钥无权使用该模型，请检查权限或切换模型'],
  [/ratelimit|toomanyrequests|throttling/, '当前请求过于频繁，请稍后重试'],
  [/contentsafety|contentpolicy|contentfilter|sensitivecontent|moderationblocked|contentmoderation/, '内容未通过安全审核，请调整提示词或参考素材'],
  [/serviceunavailable|upstreamunavailable|serverbusy|modelbusy|overloaded/, '当前模型服务繁忙，请稍后重试'],
  [/timeout|timedout/, '模型响应超时，请稍后重试'],
];

// 仅在模型调用上下文转换通用超时、权限等错误，避免误判登录或项目权限。
export function modelFailureMessage(value, fallback = '生成失败，请稍后重试', code) {
  const raw = typeof value === 'string' ? value.trim() : '';
  const reason = raw.match(/^错误原因[：:]\s*(.+)$/m)?.[1]?.trim() || raw.split(/\n(?:上游原始信息|原因码|模型)[：:]/)[0];
  const technical = /[{}\n]|trace[_-]?id|request[_-]?id|HTTP request failed|\[object Object\]|上游原始信息|API\s*Key\s*(?:无效|已失效)/i;
  if (/\p{Script=Han}/u.test(reason) && !technical.test(reason) && !/^(?:图片|视频|音频|模型|任务)?(?:生成|调用)?失败(?:，请稍后重试)?[。！]?$/.test(reason)) return reason;
  let data = value;
  try { if (raw.startsWith('{')) data = JSON.parse(raw); } catch { /* 截断的上游响应 */ }
  const fields = [code];
  function collect(item, depth = 0) {
    if (typeof item === 'string') fields.push(item);
    else if (item && typeof item === 'object' && depth < 4) {
      for (const key of ['error', 'message', 'detail', 'reason', 'code', 'errorCode', 'errorMessage', 'err_code', 'err_msg', 'error_code', 'error_message', 'error_msg']) collect(item[key], depth + 1);
    }
  }
  collect(data);
  const signal = fields.join('|').toLowerCase().replace(/[\s_-]+/g, '');
  const matched = modelFailures.find(([pattern]) => pattern.test(signal));
  if (matched) return matched[1];
  if (reason === '任务生成失败') return reason;
  if (/copyright/.test(signal)) return '生成内容可能涉及版权限制，请修改素材或创作描述后重试';
  return getProviderModelMessage(code, null) || getProviderModelMessage(raw, null) || fallback;
}

export function resolvePublicErrorMessage({ code, message, fallback = '操作失败，请稍后重试', model = false } = {}) {
  const raw = typeof message === 'string' ? message.trim() : '';
  if (model || /^(MODEL_|UPSTREAM_)/.test(code) || /CreditInsufficient|insufficient credits|"err_msg"/i.test(raw)) {
    return modelFailureMessage(message, fallback, code);
  }
  return raw && raw !== code ? raw : getProviderModelMessage(code, fallback);
}
