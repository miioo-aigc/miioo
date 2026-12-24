export const certificationMessage = '当前视频存在未经授权的真人人像，素材不合法，请在seedance素材库认证人像素材后再次尝试。';
export const certificationUrl = '/workspace/assets?module=seedance&seedanceTab=real';
export const certificationLabel = 'seedance素材库';

// 供应商错误可能嵌套在转义且已截断的消息中，不能依赖完整 JSON。
const privacyCode = /(?:^|[^\w.])Input(?:Image|Video)SensitiveContentDetected\.PrivacyInformation(?![\w.])/;
const fields = ['code', 'errorCode', 'errorMessage', 'message', 'error_code', 'error_message', 'rawPayload', 'error', 'detail'];
export function needsVideoCertification(error, depth = 0) {
  if (typeof error === 'string') return error.includes(certificationMessage) || privacyCode.test(error);
  return Boolean(error && typeof error === 'object' && depth < 6 &&
    fields.some(key => needsVideoCertification(error[key], depth + 1)));
}
