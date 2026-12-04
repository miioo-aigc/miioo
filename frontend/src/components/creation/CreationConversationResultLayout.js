const GAP = 4;
const COLUMNS = 4;

function readRatio(value) {
  const [width, height] = String(value).split(/[:/]/).map(Number);
  return width > 0 && height > 0 && Number.isFinite(width / height) ? width / height : 1;
}

/** Four-column packing in output order. The 500px rule wins when the
 * two-column minimum-size rule conflicts with preserving the actual ratio. */
export function layoutConversationResults(availableWidth, values, types = []) {
  const width = Number.isFinite(availableWidth) ? Math.max(1, availableWidth) : 320;
  const gap = Math.min(GAP, width / (COLUMNS - 1));
  const columnWidth = Math.max(0, (width - gap * (COLUMNS - 1)) / COLUMNS);
  let row = 0;
  let usedColumns = 0;
  return values.map((value, index) => {
    const ratio = readRatio(value);
    let span = 1;
    if (types[index] !== 'audio') {
      if (Math.min(columnWidth, columnWidth / ratio) < 240) span = 2;
      const candidateWidth = columnWidth * span + gap * (span - 1);
      if (Math.max(candidateWidth, candidateWidth / ratio) > 500) span = 1;
    }
    if (usedColumns + span > COLUMNS) {
      row += 1;
      usedColumns = 0;
    }
    const itemWidth = columnWidth * span + gap * (span - 1);
    const result = { width: itemWidth, height: itemWidth / ratio, row };
    usedColumns += span;
    return result;
  });
}
