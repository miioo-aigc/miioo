const pending = new Set(['queued','running','processing','pending']);

export function mergeClipJob(list, entry) {
  const index = list.findIndex(j => j.canvasId === entry.canvasId && j.executionId === entry.executionId);
  if (index < 0) return [...list, entry];
  const next = list.slice();
  next[index] = {...entry,position:list[index].position ?? entry.position,
    preview:entry.phase === 'busy' ? list[index].preview : undefined};
  return next;
}

export function presentClipJobs(nodes, jobs) {
  const result = nodes.slice();
  const activeTargets = new Set(jobs.filter(j=>j.phase !== 'failed').map(j=>j.targetNodeId));
  const taken = nodes.filter(n=>!n.parentId).map(n=>n.position);
  for (const job of jobs) {
    if (job.phase === 'done') continue;
    const index = nodes.findIndex(n=>n.id === job.targetNodeId);
    const target = nodes[index];
    const failed = job.phase === 'failed';
    if (!failed && target?.data.asset?.asset_id) continue;
    const replace = target && !target.data.asset?.asset_id && (!failed || !activeTargets.has(target.id));
    let position = replace ? target.position : job.position;
    if (!replace && failed) {
      position = {...position};
      while (taken.some(p=>Math.abs(p.x-position.x)<350 && Math.abs(p.y-position.y)<260)) position.y+=300;
    }
    if (!replace) taken.push(position);
    const movable = job.phase === 'busy';
    const card = {id:replace ? target.id : `clip-preview:${job.executionId}`,position,type:'clipOutput',data:{exportJob:job},
      ...(movable && (replace ? {selected:target.selected,measured:target.measured} : job.preview)),
      selectable:movable,draggable:movable ? undefined : false,deletable:false,connectable:false};
    if (replace) result[index] = {...card,parentId:target.parentId};
    else result.push(card);
  }
  return result;
}

// 临时卡片不进入画布文档，避免抢占服务端结算时才创建的目标编号。
export function changeClipPreviews(jobs, changes) {
  return jobs.map(job => {
    if (job.phase !== 'busy') return job;
    const id = `clip-preview:${job.executionId}`;
    let next = job;
    for (const change of changes) {
      if (change.id !== id) continue;
      const preview = {...next.preview};
      if (change.type === 'select') preview.selected = change.selected;
      else if (change.type === 'dimensions') preview.measured = change.dimensions;
      else if (change.type === 'position') preview.dragging = change.dragging;
      else continue;
      next = {...next,preview,position:change.position ?? next.position};
    }
    return next;
  });
}

export function createClipPositions(canvasId, storage = () => localStorage) {
  const moved = new Map();
  const key = id => `clip-position:${canvasId}:${id}`;
  const valid = p => Number.isFinite(p?.x) && Number.isFinite(p?.y);
  return {
    read(id) {
      if (moved.has(id)) return moved.get(id);
      try {
        const p = JSON.parse(storage().getItem(key(id)));
        if (valid(p)) moved.set(id,p);
      } catch { /* 本地存储不可用 */ }
      return moved.get(id);
    },
    move(id, position, dragging) {
      if (valid(position)) moved.set(id,position);
      if (dragging || !moved.has(id)) return;
      try { storage().setItem(key(id), JSON.stringify(moved.get(id))); }
      catch { /* 当前会话仍可使用内存坐标 */ }
    },
    clear(id) {
      moved.delete(id);
      try { storage().removeItem(key(id)); } catch { /* 本地存储不可用 */ }
    },
    saved(records) {
      if (!moved.size) return;
      for (const record of records) {
        if (moved.has(record.id) && record.props.nodeType === 'video') this.clear(record.id);
      }
    },
  };
}

function delay(signal, ms) {
  return new Promise(resolve => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    }
    signal.addEventListener('abort', done, {once:true});
  });
}

// 跟随画布会话，不依赖全屏工作台是否仍挂载。成片节点只由服务端创建。
export function createClipExports({canvasId, signal, current, submit, get, recover, update = () => {}, sync, toast, wait = delay}) {
  const watched = new Set();
  const known = new Set();
  const active = () => !signal.aborted && current();
  async function follow(job, action) {
    const {executionId, nodeId, targetNodeId} = job;
    if (!active() || !executionId || !targetNodeId || watched.has(executionId)) return;
    watched.add(executionId);
    known.add(executionId);
    const publish = (phase) => {
      if (active()) update({...job, phase,
        retry: phase === 'unknown' ? () => follow(job,'query') :
          phase === 'failed' && job.canRecover === true ? () => follow(job,'recover') : null});
    };
    publish('busy');
    let failures = 0;
    try {
    while (active()) {
      try {
        if (action || pending.has(job.status)) {
          if (!action) await wait(signal, 2000);
          if (!active()) return;
          const request = action === 'recover' ? recover : get;
          action = null;
          const next = await request(canvasId,executionId,{nodeId,signal});
          if (!active()) return;
          if (next.targetNodeId !== targetNodeId || next.operation !== 'clip.render' || next.executionId !== executionId || next.canvasId !== canvasId || next.nodeId !== nodeId) throw new Error('导出任务不匹配');
          job = next;
          failures = 0;
          continue;
        }
        if (job.status !== 'succeeded') {
          publish('failed');
          toast('error', job.canRecover ? '成片导出失败，可在视频节点恢复任务' : '成片导出失败，请检查素材后重试');
          return;
        }
        if (!await sync(targetNodeId)) throw new Error('成片尚未同步');
        publish('done');
        if (active()) toast('success','成功在画布添加当前成片视频节点');
        return;
      } catch {
        if (!active()) return;
        if (!pending.has(job.status) && job.status !== 'succeeded' || ++failures >= 5) {
          publish('unknown');
          toast('warning',job.status === 'succeeded' ? '成片已导出，画布同步未完成，请稍后刷新查看' : '导出状态查询中断，请稍后刷新画布查看');
          return;
        }
        await wait(signal, 1000 * failures);
      }
    }
    } finally { watched.delete(executionId); }
  }
  return {
    resume(job) {
      if (!active() || job.operation !== 'clip.render' || job.canvasId !== canvasId || !job.targetNodeId || !job.executionId || known.has(job.executionId)) return;
      if (pending.has(job.status)) void follow(job);
      else if (job.status === 'succeeded' && job.nodeId) {
        // 只恢复来源关系，不重放导出、同步或成功提示。
        known.add(job.executionId);
        update({...job, phase:'done'});
      }
      else if (job.status === 'failed') {
        known.add(job.executionId);
        update({...job,phase:'failed',retry:job.canRecover === true ? ()=>follow(job,'recover') : null});
      }
    },
    async start(nodeId, baseRevision) {
      if (!active()) return;
      const targetNodeId = `canvas-video-${crypto.randomUUID()}`;
      const input = {requestId:crypto.randomUUID(),nodeId,baseRevision,operation:'clip.render',expectedOutputVersion:0,parameters:{targetNodeId}};
      let job;
      try {
        job = await submit(canvasId,input,{signal});
      } catch (error) {
        if (!active()) return;
        if (error.status && error.status < 500) throw error;
        // 仅在响应不确定时原样重放一次，避免重复创建成片。
        job = await submit(canvasId,input,{signal});
      }
      if (!active()) return;
      if (!job.executionId || job.operation !== input.operation || job.targetNodeId !== targetNodeId) throw new Error('未能确认导出任务，请稍后刷新画布查看');
      if (pending.has(job.status)) toast('info','导出中，请稍后查看，您可以继续剪辑当前工程',{duration:4000});
      void follow(job);
    },
  };
}
