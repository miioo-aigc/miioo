export function summarizeStoryboardStats(items = []) {
  return items.reduce((summary, item) => {
    const duration = Number.parseFloat(item?.duration ?? item?.params?.duration ?? 0);
    return {
      count: summary.count + 1,
      totalDuration: summary.totalDuration + (Number.isFinite(duration) ? duration : 0),
    };
  }, { count: 0, totalDuration: 0 });
}
