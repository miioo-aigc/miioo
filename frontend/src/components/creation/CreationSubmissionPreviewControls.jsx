import { Button } from '../ui';

const submissionPreviewScenarios = [
  ['success', '正常受理（3秒）'], ['slow', '延迟受理（8秒）'], ['reject', '明确拒绝'],
  ['lost', '丢响应后查回'], ['query-error', '首次查询失败'], ['not-found', '首次查询无结果'],
];

/** Temporary acceptance controls, outside product UI. Reuses existing button styles. */
export default function CreationSubmissionPreviewControls({ scenario, onScenario }) {
  return <div className="shrink-0 px-[24px] py-[12px] text-font-size-12 text-text-hint">
    <p>本地模拟验收：不生成真实媒体、不计费。选择下一次提交的场景；受理成功以新增一轮正文为准。可在等待时继续编辑、切换类型或新建对话。</p>
    <div className="mt-[8px] flex flex-wrap items-center gap-[12px]">
      {submissionPreviewScenarios.map(([value, label]) => <Button key={value} variant="link" aria-pressed={scenario === value} onClick={() => onScenario(value)}>{scenario === value ? '✓ ' : ''}{label}</Button>)}
    </div>
  </div>;
}
