const normalize = (value) => String(value ?? '').trim().toLocaleLowerCase('zh-CN');
const dimensions = ['language', 'accent', 'gender', 'ageGroup'];

function matchesDimension(voice, keyword) {
  return dimensions.some((key) => normalize(voice[key]) === keyword);
}

export function searchOfficialVoices(candidates, catalog, keyword) {
  const query = normalize(keyword);
  if (!query) return candidates;

  // 用完整目录识别属性词，避免筛选后没有该属性时退回简介匹配。
  const exact = catalog.some((voice) => voice.libraryTab === 'official' && matchesDimension(voice, query));
  const contains = (value) => normalize(value).includes(query);
  const first = [];
  const second = [];
  const third = [];
  for (const voice of candidates) {
    if (exact) {
      if (matchesDimension(voice, query)) first.push(voice);
      else if (contains(voice.name)) second.push(voice);
    } else if (contains(voice.name)) first.push(voice);
    else if (contains(voice.mood) || voice.tags?.some(contains)) second.push(voice);
    else if (contains(voice.description)) third.push(voice);
  }
  return first.concat(second, third);
}
