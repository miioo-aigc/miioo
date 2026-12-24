const ratioOrder = ['16:9', '9:16', '4:3', '3:4', '1:1', '3:2', '2:3', '21:9', 'auto'];

function optionText(option) {
  return String(option?.label ?? option?.value ?? option).trim().toLowerCase();
}

function ratioRank(option) {
  const text = optionText(option).replace(/\s/g, '').replace('：', ':');
  const index = ratioOrder.indexOf(['自适应', '自动', 'adaptive'].includes(text) ? 'auto' : text);
  return index < 0 ? ratioOrder.length : index;
}

function numericRank(option) {
  const text = optionText(option);
  const value = Number.parseFloat(text);
  if (!Number.isFinite(value)) return Infinity;
  return /\d\s*k$/.test(text) ? value * 1024 : value;
}

// Sort display copies only: model defaults can depend on the original first item.
export function sortRatioOptions(options = []) {
  return [...options].sort((a, b) => ratioRank(a) - ratioRank(b));
}

export function sortNumericOptions(options = []) {
  return [...options].sort((a, b) => numericRank(a) - numericRank(b));
}
