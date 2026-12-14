const PROVIDER_MESSAGES = new Map([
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
]);

export function getProviderModelMessage(code, fallback) {
  return PROVIDER_MESSAGES.get(code) ?? fallback;
}
