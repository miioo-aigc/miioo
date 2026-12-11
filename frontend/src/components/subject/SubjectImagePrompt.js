/** 只读取资产自身提示词；空字符串是有效值，不回退主体名称、描述或当前表单。 */
export function readSubjectImagePrompt(asset) {
  let metadata = asset?.metadata_json ?? asset?.metadata ?? {};
  if (typeof metadata === 'string') {
    try { metadata = JSON.parse(metadata); } catch { metadata = {}; }
  }
  const value = asset?.input_prompt ?? asset?.inputPrompt ?? asset?.prompt
    ?? metadata?.input_prompt ?? metadata?.inputPrompt ?? metadata?.prompt;
  return typeof value === 'string' ? value : '';
}

export function getSubjectImagePromptAssetId(image) {
  return image?.sourceAssetId || image?.source_asset_id
    || image?.source_asset?.id || image?.sourceAsset?.id
    || (image?.detailSource === 'asset-library' || image?.source === 'creation-asset'
      ? image.assetId || image.asset_id || image.id : null);
}
