import { mergeProjectSubjectImages } from "../assets/ProjectSubjectImages.js";

/** 主体绑定会复制编辑资产；先识别明确的复制关系，再复用普通主体去重规则。 */
export function mergeSubjectImageEdits(candidates = [], edits = []) {
  const visibleEdits = edits.filter(edit => {
    if (edit.pending || edit.uploading) return true;
    const resultId = edit.creationAssetId || edit.backendId || edit.assetId || edit.asset_id;
    if (!resultId) return true;
    return !candidates.some(candidate => {
      if (edit.subjectImageId && String(candidate.id) === String(edit.subjectImageId)) return true;
      if (edit.subjectAssetId && String(candidate.assetId || candidate.asset_id) === String(edit.subjectAssetId)) return true;
      // 候选图的复制来源必须等于本地「编辑结果」编号，不能比较本地编辑输入编号。
      const importedId = candidate.sourceAssetId || candidate.source_asset_id;
      return importedId && String(importedId) === String(resultId);
    });
  });
  return mergeProjectSubjectImages(candidates, visibleEdits);
}
