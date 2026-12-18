// 输入来自 chat 分类接口；额外排除误入的媒体模型及禁用项。
export function getCanvasTextModels(list) {
  return (Array.isArray(list) ? list : [])
    .filter((model) => model.model_id && model.is_enabled !== false && (!model.category || model.category === 'chat'))
    .map((model) => ({ value: model.modelRef || model.model_ref || (model.id?.startsWith?.('onelink:model:') ? model.id : model.model_id),
      ...((model.modelRef || model.model_ref || model.id?.startsWith?.('onelink:model:')) ? { legacyId: model.model_id } : {}), label: model.name || model.model_id, isDefault: model.is_default === true }));
}

export function getCanvasTextModelValue(models, selected) {
  const current = models.find(model => model.value === selected);
  if (current) return current.value;
  const matches = selected ? models.filter(model => model.legacyId === selected) : [];
  if (matches.length === 1) return matches[0].value;
  if (matches.length > 1) return '';
  return models.find((model) => model.isDefault)?.value
    || models[0]?.value || '';
}
