/** 去重仅影响签名请求。认证素材必须用本地 materialId，不能替换成其原件编号。 */
export function mediaReferenceIds(references) {
  const assetIds = new Set();
  const materialIds = new Set();
  for (const ref of references) {
    if (ref.materialId) materialIds.add(ref.materialId);
    else if (ref.assetId) assetIds.add(ref.assetId);
    else throw new Error('参考素材缺少身份');
  }
  return { assetIds: [...assetIds], materialIds: [...materialIds] };
}
