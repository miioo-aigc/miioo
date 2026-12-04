/** 按输入身份解释批量终态；未明确成功的条目保留供重试。 */
export function assetBatchResults(response, inputs) {
  const value = response?.result ?? response;
  const rows = value?.items;
  const successStates = new Set(['success', 'succeeded', 'completed']);
  return inputs.map((input) => {
    const id = input.resource_id ?? input.recycle_id;
    const row = rows?.find((entry) => String(entry.input?.resource_id ?? entry.input?.recycle_id ?? entry.resource_id ?? entry.recycle_id) === String(id));
    const state = String(row?.status ?? row?.state ?? '').toLowerCase();
    const success = row ? successStates.has(state) && !row.error : !rows && successStates.has(String(value?.status ?? value?.state).toLowerCase());
    return { input, success, result: row, error: success ? '' : row?.error?.message || row?.message || '服务端未确认该项成功，请重试' };
  });
}

export function batchResultNotice(results, verb) {
  const succeeded = results.filter((item) => item.success).length;
  const failed = results.filter((item) => !item.success);
  return `已${verb} ${succeeded} 项${failed.length ? `，${failed.length} 项失败：${failed.map((item) => `${item.input.resource_id ?? item.input.recycle_id}：${item.error}`).join('；')}。失败项已保留选择，可重试` : ''}`;
}
