import { inputReferenceEntries, isRemoteReference, referenceUnavailable } from './CreationReferenceAvailability.js';

/** 只检查当前输入的本地绑定，素材实际可用性由提交接口判定。 */
export function useCreationReferenceAvailability({ enabled, files, firstFrameFile, lastFrameFile }) {
  const unavailable = file => referenceUnavailable(file) || (isRemoteReference(file) && !file.assetId);
  const blocked = enabled && inputReferenceEntries({ files, firstFrameFile, lastFrameFile })
    .some(({ file }) => unavailable(file));
  return {
    reason: blocked ? '参考素材已不可用，请移除或替换后再提交' : '',
    decorate: file => enabled && unavailable(file) ? { ...file, referenceUnavailable: true } : file,
  };
}
