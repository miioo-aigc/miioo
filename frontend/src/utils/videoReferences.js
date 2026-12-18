/** 只展开公开请求中的引用。认证槽保留 materialId，媒体类型由签名结果确认。 */
export function videoReferences({ firstFrame, lastFrame, references = [], subjects = [] }) {
  const inputs = [];
  if (firstFrame) inputs.push({ ...firstFrame, role: 'first_frame', mediaType: 'image' });
  if (lastFrame) inputs.push({ ...lastFrame, role: 'last_frame', mediaType: 'image' });
  inputs.push(...references);
  for (const { name, images } of subjects) {
    for (const { assetId } of images) inputs.push({ assetId, mediaType: 'image', name, role: 'subject' });
  }
  return inputs;
}
