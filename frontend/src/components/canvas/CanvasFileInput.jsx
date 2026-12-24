import { useLayoutEffect, useRef } from 'react';
import './CanvasFileInput.css';

function ImportProgress({ progress: { label, percent, count } }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  const done = percent === 100;
  return (
    <dialog ref={ref} className="canvas-file-progress" aria-label="导入画布" onCancel={event => event.preventDefault()}
      onKeyDown={event => event.stopPropagation()}>
      <header><strong>{done ? '导入完成' : '正在导入画布'}</strong><span>{percent}%</span></header>
      <div className="canvas-file-track" role="progressbar" aria-label={label} aria-valuenow={percent}>
        <div style={{ width: `${percent}%` }} />
      </div>
      <div role="status">{done ? '已合并到当前画布' : `正在${label} ${count}`}</div>
      <small>{done ? '' : '导入期间请勿刷新或关闭页面'}</small>
    </dialog>
  );
}

export default function CanvasFileInput({ inputRef, onChange, progress }) {
  return <>
    <input ref={inputRef} type="file" accept=".json,.miioo" aria-label="导入画布文件" hidden onChange={onChange} />
    {progress && <ImportProgress progress={progress} />}
  </>;
}
