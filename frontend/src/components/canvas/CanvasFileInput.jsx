import { useLayoutEffect, useRef } from 'react';
import './CanvasFileInput.css';

function FileProgress({ progress: { label, percent, count, exporting, cancel, large, missing, decide } }) {
  const action = exporting ? '导出' : '导入';
  const done = percent === 100;
  useLayoutEffect(() => {
    if (!exporting || done) return;
    const warn = event => { event.preventDefault(); event.returnValue = true; };
    const block = event => {
      if (event.key !== 'Tab' && event.key !== 'Enter' && event.key !== ' ') event.preventDefault();
      event.stopImmediatePropagation();
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('keydown', block, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('keydown', block, true);
    };
  }, [exporting, done]);
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="canvas-file-progress" aria-label={`${action}画布`} onCancel={event => event.preventDefault()}
      onKeyDown={event => event.stopPropagation()}>
      {missing ? <>
        <header><strong>画布缺少 {missing} 个素材</strong></header>
        <p role="alert">继续导入会保留节点和连线，但无法恢复缺失的素材。</p>
        <footer>
          <button type="button" onClick={() => decide(false)}>取消导入</button>
          <button type="button" className="canvas-import-primary" onClick={() => decide(true)}>继续导入</button>
        </footer>
      </> : <>
      <header><strong>{done ? `${action}完成` : `正在${action}画布`}</strong><span>{percent}%</span></header>
      <div className="canvas-file-track" role="progressbar" aria-label={label} aria-valuenow={percent}>
        <div style={{ width: `${percent}%` }} />
      </div>
      <div role="status">{done ? (exporting ? label : '已合并到当前画布') : `正在${label} ${count}`}</div>
      {exporting && large && !done && <small className="canvas-file-large" role="status">画布文件已超过 100MB，导出可能需要较长时间，请耐心等待。</small>}
      <small>{done ? '' : `${action}期间请勿刷新或关闭页面，以免${action}失败。`}</small>
      {exporting && !done && <button type="button" onClick={cancel}>取消导出</button>}
      </>}
    </dialog>
  );
}

export default function CanvasFileInput({ pickerRef, inputRef, onChange, progress, chooseFolder }) {
  const folderRef = useRef(null);
  return <>
    <dialog ref={pickerRef} className="canvas-file-progress" aria-label="导入画布" onKeyDown={event => event.stopPropagation()}>
      <header><strong>检测到已解压的画布</strong></header>
      <p>请选择此文件所在的文件夹，以读取画布和素材。</p>
      <footer>
      <button type="button" onClick={() => pickerRef.current.close()}>取消</button>
      <button type="button" className="canvas-import-primary" onClick={() => chooseFolder(folderRef.current)}>选择文件夹</button>
      </footer>
    </dialog>
    <input ref={folderRef} type="file" webkitdirectory="" multiple hidden aria-label="导入画布文件夹" onChange={onChange} />
    <input ref={inputRef} type="file" accept=".zip,.json,.miioo" aria-label="导入画布文件" hidden onChange={onChange} />
    {progress && <FileProgress progress={progress} />}
  </>;
}
