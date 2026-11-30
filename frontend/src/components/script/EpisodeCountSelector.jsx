/**
 * @file EpisodeCountSelector.jsx
 * @structure-index
 *
 * ─── 组件职责 ───────────────────────────────────────────────────────
 *   基于 Select 的剧本集数自动适应/固定数量选择，保留数字输入和加减按钮
 *
 * ─── 更新记录 ───────────────────────────────────────────────────────
 *   2026-07-15  从 ScriptPage 抽离，保持集数选择行为不变
 *   2026-07-21  复用 Select 触发器和 Portal 菜单容器，保留自定义集数编辑
 */
import { useState } from 'react';
import { Button, Select } from '../ui';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

function EpisodeCountSelector({ value, onChange, disabled = false }) {
  const [inputVal, setInputVal] = useState(typeof value === 'number' ? value : 1);
  const label = value == null ? '集数：自动适应' : `集数：${value} 集`;

  const handleAutoSelect = (close) => { onChange(null); close(); };

  const adjustCount = (delta) => {
    const base = typeof inputVal === 'number' ? inputVal : 1;
    const next = Math.max(1, base + delta);
    setInputVal(next);
    onChange(next);
  };

  const handleInputChange = (e) => {
    const raw = e.target.value;
    if (raw === '') { setInputVal(''); return; }
    const n = parseInt(raw, 10);
    if (!isNaN(n) && n >= 1) { setInputVal(n); onChange(n); }
  };

  const handleInputBlur = () => {
    const n = parseInt(inputVal, 10);
    if (isNaN(n) || n < 1) { setInputVal(1); onChange(1); }
  };

  return (
    <Select
      value={value}
      displayValue={label}
      options={[{ value: '__custom_episode_count__', label: label }]}
      width="160px"
      menuPlacement="up"
      disabled={disabled}
      menuContent={({ close }) => (
        <>
          <Button
            variant="secondary"
            type="button"
            onClick={() => handleAutoSelect(close)}
            className={`!h-auto !w-full !justify-start !rounded-[6px] !border-0 !px-[12px] !py-[8px] !shadow-none !text-left ${
              value == null
                ? '!bg-select-item-bg-active !text-select-item-text-active'
                : '!bg-select-item-bg-normal !text-select-item-text-normal hover:!bg-select-item-bg-hover hover:!text-select-item-text-hover'
            }`}
            contentClassName="!w-auto !justify-start !text-left !text-font-size-14"
            style={{ fontFamily: FONT, outline: 'none' }}
          >
            集数：自动适应
          </Button>

          <div
            className={`flex items-center px-[12px] py-[8px] rounded-[6px] gap-[8px] ${
              value != null
                ? 'bg-select-item-bg-active'
                : 'bg-select-item-bg-normal hover:bg-select-item-bg-hover'
            }`}
          >
            <Button
              variant="secondary"
              size="small"
              type="button"
              aria-label="减少集数"
              onClick={(e) => { e.stopPropagation(); adjustCount(-1); }}
              className="!h-[24px] !w-[20px] !rounded-[4px] !border-0 !bg-transparent !p-0 !shadow-none !text-select-item-text-normal hover:!bg-white-8 hover:!text-white"
              contentClassName="!text-[16px]"
              style={{ outline: 'none' }}
            >
              −
            </Button>
            <input
              type="number"
              min="1"
              value={inputVal}
              onChange={handleInputChange}
              onBlur={handleInputBlur}
              onClick={(e) => { e.stopPropagation(); if (value == null) { setInputVal(1); onChange(1); } }}
              className="[&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none text-select-item-text-normal bg-white-5 border border-stroke-normal rounded-[4px] text-center outline-none text-font-size-14 flex-1 min-w-0"
              style={{ height: '28px', fontFamily: FONT, MozAppearance: 'textfield' }}
            />
            <Button
              variant="secondary"
              size="small"
              type="button"
              aria-label="增加集数"
              onClick={(e) => { e.stopPropagation(); adjustCount(1); }}
              className="!h-[24px] !w-[20px] !rounded-[4px] !border-0 !bg-transparent !p-0 !shadow-none !text-select-item-text-normal hover:!bg-white-8 hover:!text-white"
              contentClassName="!text-[16px]"
              style={{ outline: 'none' }}
            >
              +
            </Button>
          </div>
        </>
      )}
    />
  );
}

export default EpisodeCountSelector;
