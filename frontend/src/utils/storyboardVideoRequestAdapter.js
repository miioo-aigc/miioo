/**
 * 将分镜视频参考素材转换为后端生成请求字段。
 * 认证引用只使用本地素材编号，不把预览图或线路地址作为附件。
 */

import { toSafeStoryboardReferenceUrls } from './storyboardReferenceAdapter';
import { toAbsoluteUrl } from './imageUrl';
import { isSeedanceCertifiedAsset } from '../components/creation/CreationAssetSelection.js';

function readValue(item, keys) {
  for (const key of keys) {
    const value = item?.[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

function getSubjectId(item) {
  return readValue(item, ['subjectId', 'subject_id']);
}

function getItemId(item) {
  return readValue(item, ['id']);
}

function getItemName(item) {
  return readValue(item, ['name', 'title']);
}

function getIdentityKeys(item) {
  return [getSubjectId(item), getAssetId(item), getItemId(item)]
    .filter((value) => value !== undefined && value !== null && value !== '')
    .map((value) => String(value));
}

function getSeedanceFields(item) {
  return {
    materialId: readValue(item, ['materialId', 'material_id', 'liveMaterialAssetId']),
    assetId: readValue(item, ['assetId', 'asset_id']),
    isLiveMaterial: readValue(item, ['isLiveMaterial', 'is_live_material']),
    isAigcMaterial: readValue(item, ['isAigcMaterial', 'is_aigc_material']),
    isSeedanceMaterial: readValue(item, ['isSeedanceMaterial', 'is_seedance_material']),
    isSeedanceCertifiedMaterial: readValue(item, [
      'isSeedanceCertifiedMaterial',
      'is_seedance_certified_material',
    ]),
    groupId: readValue(item, ['groupId', 'group_id']),
    groupType: readValue(item, ['groupType', 'group_type']),
    assetRefUrl: readValue(item, ['assetRefUrl', 'asset_ref_url']),
  };
}

function hasSeedanceFields(item) {
  const fields = getSeedanceFields(item);
  return Boolean(
    fields.materialId || fields.isLiveMaterial
    || fields.isAigcMaterial
    || fields.isSeedanceMaterial
    || fields.isSeedanceCertifiedMaterial
    || fields.groupId
    || fields.assetRefUrl,
  );
}

function mergeSeedanceFieldsFromSource(reference, source) {
  const sourceFields = getSeedanceFields(source);
  return {
    ...reference,
    ...(sourceFields.materialId && { materialId: sourceFields.materialId }),
    // 来源是镜头响应中完整的认证实体，优先覆盖展示状态里遗留的普通资产身份。
    ...(sourceFields.assetId !== undefined
      ? { assetId: sourceFields.assetId }
      : {}),
    ...(sourceFields.isLiveMaterial !== undefined
      ? { isLiveMaterial: sourceFields.isLiveMaterial }
      : {}),
    ...(sourceFields.isAigcMaterial !== undefined
      ? { isAigcMaterial: sourceFields.isAigcMaterial }
      : {}),
    ...(sourceFields.isSeedanceMaterial !== undefined
      ? { isSeedanceMaterial: sourceFields.isSeedanceMaterial }
      : {}),
    ...(sourceFields.isSeedanceCertifiedMaterial !== undefined
      ? { isSeedanceCertifiedMaterial: sourceFields.isSeedanceCertifiedMaterial }
      : {}),
    ...(sourceFields.groupId !== undefined
      ? { groupId: sourceFields.groupId }
      : {}),
    ...(sourceFields.groupType !== undefined
      ? { groupType: sourceFields.groupType }
      : {}),
    ...(sourceFields.assetRefUrl !== undefined
      ? { assetRefUrl: sourceFields.assetRefUrl }
      : {}),
  };
}

/**
 * 面板展示状态在历史兼容链路中可能只保留图片 URL 和普通资产 ID。
 * 发起请求前以镜头已保存的 refSubjects/mainRefs 为身份来源补回认证字段，
 * 但绝不把来源列表中未被当前用户选择的条目加入参考图请求。
 */
export function enrichStoryboardVideoReferenceMedia(
  referenceMedia = [],
  persistedRefSubjects = [],
  mainRefs = [],
) {
  const items = Array.isArray(referenceMedia) ? referenceMedia.filter(Boolean) : [];
  const sources = [...(Array.isArray(persistedRefSubjects) ? persistedRefSubjects : []), ...(Array.isArray(mainRefs) ? mainRefs : [])]
    .filter((item) => item && hasSeedanceFields(item));
  if (items.length === 0 || sources.length === 0) return items;

  const sourcesByIdentity = new Map();
  const sourcesByName = new Map();
  sources.forEach((source) => {
    getIdentityKeys(source).forEach((key) => {
      if (!sourcesByIdentity.has(key)) sourcesByIdentity.set(key, source);
    });
    const name = getItemName(source);
    if (name && !sourcesByName.has(String(name))) sourcesByName.set(String(name), source);
  });

  return items.map((item) => {
    const source = getIdentityKeys(item)
      .map((key) => sourcesByIdentity.get(key))
      .find(Boolean)
      || sourcesByName.get(String(getItemName(item) || ''));
    return source ? mergeSeedanceFieldsFromSource(item, source) : item;
  });
}

function getAssetId(item) {
  return item?.materialId || item?.material_id || item?.liveMaterialAssetId || item?.assetId || item?.asset_id || item?.backendId || item?.id || '';
}

function getReferenceUrl(item) {
  return item?.url || item?.fileUrl || item?.file_url || '';
}

export function buildStoryboardVideoReferencePayload(referenceMedia = [], referenceAudios = []) {
  const items = Array.isArray(referenceMedia) ? referenceMedia.filter(Boolean) : [];
  const references = [];
  const regularItems = [];
  const referenceImageAssetIds = [];

  items.forEach((item) => {
    const assetId = getAssetId(item);
    if (isSeedanceCertifiedAsset(item)) {
      if (!assetId) throw new Error('认证素材缺少编号，请重新选择');
      references.push({ materialId: assetId });
      return;
    }

    regularItems.push(item);
    if (assetId) referenceImageAssetIds.push(assetId);
  });

  const payload = {};
  const requestItems = regularItems.map((item) => ({ ...item, url: getReferenceUrl(item) }));
  const referenceImages = toSafeStoryboardReferenceUrls(requestItems);
  if (referenceImages.length) payload.reference_images = referenceImages;
  if (referenceImageAssetIds.length) {
    payload.reference_image_asset_ids = [...new Set(referenceImageAssetIds)];
  }
  const imageAttachments = regularItems
    .map((item) => {
      const url = toSafeStoryboardReferenceUrls([{ ...item, url: getReferenceUrl(item) }])[0];
      if (!url) return null;
      return {
        asset_id: getAssetId(item) || undefined,
        asset_type: 'image',
        url,
        role: 'reference',
        source: 'mention',
      };
    })
    .filter(Boolean);
  // 音频参考不进 reference_images，按 CreationAssetBinding 追加到 attachments，
  // 与创作/画布共用同一后端消费口径；URL 用绝对地址避免后端按相对路径解析。
  const audioAttachments = (Array.isArray(referenceAudios) ? referenceAudios : [])
    .filter(Boolean)
    .map((item) => {
      const url = toAbsoluteUrl(getReferenceUrl(item));
      if (!url) return null;
      return {
        asset_id: getAssetId(item) || undefined,
        asset_type: 'audio',
        url,
        role: 'reference',
        source: 'mention',
      };
    })
    .filter(Boolean);
  const attachments = [...imageAttachments, ...audioAttachments];
  if (attachments.length) payload.attachments = attachments;

  if (references.length) payload.references = references;

  return payload;
}
