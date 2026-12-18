// 供应商错误可能嵌套在转义且已截断的消息中，不能依赖完整 JSON。
const privacyCode = /(?:^|[^\w.])InputImageSensitiveContentDetected\.PrivacyInformation(?![\w.])/;
export function needsCanvasVideoCertification(error) {
  const payload = error?.rawPayload;
  return [error, payload, payload?.error, error?.error, error?.detail].some(item =>
    [item, item?.code, item?.errorCode, item?.errorMessage, item?.message].some(value =>
      typeof value === 'string' && privacyCode.test(value)));
}
