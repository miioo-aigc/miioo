export const SCRIPT_FILE_BYTES = 10 * 1024 * 1024;
export const SCRIPT_TEXT_LIMIT = 300000;
export const SCRIPT_FILE_ERROR = '剧本文件超过 10 MB，请减小文件后重新上传。';
const textError = '剧本正文超过 30 万字符，请精简内容后重试。';

export function validateScriptText(text) {
  if (text.length <= SCRIPT_TEXT_LIMIT) return;
  let count = 0;
  for (const character of text) {
    if (++count > SCRIPT_TEXT_LIMIT) throw new Error(textError);
  }
}

export function scriptUploadError(error) {
  const message = error?.message || '';
  if (error?.code === 'SCRIPT_TOO_LARGE' || /剧本正文超过\s*256\s*KiB/i.test(message)) {
    if (/256\s*KiB/i.test(message)) {
      return '当前服务器仍限制解析后的剧本正文为 256 KiB（约 8.7 万个汉字），与原文件大小不同。请精简正文后重试。';
    }
    if (/30\s*万|300000/.test(message)) return textError;
    return '解析后的剧本正文超过服务器限制，请精简内容后重试。';
  }
  return message || '剧本上传或解析失败，请重试';
}
