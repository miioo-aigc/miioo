import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parse } from 'acorn';
import { transformWithOxc } from 'vite';
import * as protocol from '../src/components/canvas/CanvasNodeResults.js';

// 无浏览器测试：执行真实组件及事件回调，以最小钩子宿主模拟重渲染和副作用。
const source = await readFile(new URL('../src/components/canvas/CanvasNodeResultsPopover.jsx', import.meta.url), 'utf8');
const css = await readFile(new URL('../src/components/canvas/CanvasNodeResultsPopover.css', import.meta.url), 'utf8');
const transformed = await transformWithOxc(source, 'CanvasNodeResultsPopover.jsx', { jsx: { runtime: 'automatic' } });
let active, cursor, states, effects, layouts;
const element = (type, props, key) => ({ type, props: props || {}, key });
const react = {
  useState(initial) {
    const slots = states.get(active) || [];
    states.set(active, slots);
    const index = cursor++;
    if (!(index in slots)) slots[index] = initial;
    return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }];
  },
  useRef(value) { return react.useState({ current: value })[0]; },
  useId() { return '名称-' + active + '-' + cursor++; },
  useEffect(callback) { effects.push(callback); },
  useLayoutEffect(callback) { layouts.push(callback); },
};
const imports = {
  '../feedback/ListLoading': {default: () => null},
  react, 'react/jsx-runtime': { jsx: element, jsxs: element, Fragment: 'fragment' },
  'react-dom': { createPortal: value => value },
  'lucide-react': { Check: 'check', RefreshCw: 'refresh', Play: 'play', Pause: 'pause' },
  '../ui': { Button: 'button', IconButton: 'icon-button', ModalCloseButton: 'close-button' },
  '../ui/Radio': { default: 'radio' },
  '../feedback/MediaLoadStatus': { default: 'media-status' },
  './CanvasNodeResults.js': protocol,
  './CanvasAudioPlayer': { default: 'audio-player' },
  './CanvasNodeResultsPopover.css': {},
};
// 按语法树替换模块边界，保留真实组件主体，不依赖实验性虚拟机模块。
const syntax = parse(transformed.code, { ecmaVersion: 'latest', sourceType: 'module' });
const edits = [];
let defaultName;
for (const node of syntax.body) {
  if (node.type === 'ImportDeclaration') {
    const name = node.source.value;
    assert.ok(Object.hasOwn(imports, name), '意外依赖：' + name);
    const bindings = node.specifiers.map(specifier => {
      const imported = specifier.type === 'ImportDefaultSpecifier' ? 'default' : specifier.imported.name;
      return 'const ' + specifier.local.name + ' = imports[' + JSON.stringify(name) + '][' + JSON.stringify(imported) + '];';
    }).join(' ');
    edits.push({ start: node.start, end: node.end, text: bindings });
  } else if (node.type === 'ExportDefaultDeclaration') {
    defaultName = node.declaration.id.name;
    edits.push({ start: node.start, end: node.declaration.start, text: '' });
  }
}
assert.ok(defaultName);
let executable = transformed.code;
for (const edit of edits.reverse()) executable = executable.slice(0, edit.start) + edit.text + executable.slice(edit.end);
const Popover = new Function('imports', executable + String.fromCharCode(10) + 'return ' + defaultName + ';')(imports);
const assetId = '11111111-1111-4111-8111-111111111111';
const flush = () => new Promise(resolve => setImmediate(resolve));
function makeResults(type = 'text') {
  let state = protocol.createCanvasNodeResults();
  for (const time of [20, 10]) state = protocol.commitCanvasResultBatch(state, {
    id: '批次' + time, source: 'generation', requestedCount: 1, submittedAt: time, completedAt: time,
    results: [{ id: '结果' + time, index: 0, type, ...(type === 'text' ? { content: '正文' + time } : { assetId }) }],
  });
  return state;
}
function session(overrides = {}) {
  const localStates = new Map();
  const listeners = new Map();
  const focused = [];
  const panel = { style: {}, contains: () => false, focus: () => focused.push('浮层'), getBoundingClientRect: () => ({
    width: Math.min(340, parseFloat(panel.style.maxWidth) || 340),
    height: Math.min(600, parseFloat(panel.style.maxHeight) || 600),
  }) };
  const trigger = { isConnected: true, focus: () => focused.push('入口') };
  const doc = { body: {}, activeElement: trigger,
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name) };
  globalThis.document = doc;
  globalThis.window = { innerWidth: 400, innerHeight: 600, addEventListener() {}, removeEventListener() {} };
  const props = { open: true, results: makeResults(), onSelect() {}, ...overrides };
  let nodes;
  function render() {
    states = localStates; effects = []; layouts = []; nodes = [];
    function visit(value, path = '根') {
      if (Array.isArray(value)) return value.map((child, index) => visit(child, path + '/' + index));
      if (!value || typeof value !== 'object') return value;
      if (typeof value.type === 'function') {
        active = path + ':' + value.type.name + ':' + (value.key ?? ''); cursor = 0;
        return visit(value.type(value.props), active);
      }
      nodes.push(value);
      if (value.props.ref) value.props.ref.current = panel;
      visit(value.props.children, path + '/' + value.type);
      return value;
    }
    visit(element(Popover, props));
    return nodes;
  }
  render();
  return { props, render, listeners, focused, panel, effects: () => effects, layouts: () => layouts,
    find: type => nodes.filter(node => node.type === type),
    choose: () => nodes.filter(node => node.type === 'radio') };
}

test('统一列表按新到旧排列，浏览不切换，只有明确动作通知宿主', () => {
  const calls = [];
  const results = makeResults();
  const before = JSON.stringify(results);
  const ui = session({ results, onSelect: value => calls.push(value) });
  assert.equal(ui.find('div').filter(node => node.props.role === 'dialog').length, 1);
  assert.equal(ui.find('section').length, 0);
  assert.deepEqual(ui.find('div').filter(node => node.props.className === 'canvas-results-popover__text').map(node => node.props.children), ['正文20', '正文10']);
  assert.deepEqual(calls, []);
  ui.choose()[0].props.onChange();
  assert.deepEqual(calls, ['结果20']);
  assert.equal(JSON.stringify(results), before);
  assert.equal(ui.choose()[1].props.disabled, false);
  assert.equal(ui.choose()[0].props.name, ui.choose()[1].props.name);
  assert.deepEqual(ui.choose().map(node => node.props.value), ['结果20', '结果10']);
  assert.equal(ui.choose()[1].props.checked, true);
  ui.choose()[1].props.onChange();
  assert.deepEqual(calls, ['结果20']);
  assert.equal(ui.find('tab').length, 0);
});

test('图片、视频和音频跨批次共用两列网格，不渲染批次标题和时间', () => {
  for (const type of ['image', 'video', 'audio']) {
    const ui = session({ results: makeResults(type) });
    const grids = ui.find('div').filter(node => node.props.className === 'canvas-results-popover__grid');
    assert.equal(grids.length, 1);
    assert.deepEqual(grids[0].props.children.map(node => node.key), ['结果20', '结果10']);
    assert.equal(ui.find('article').length, 2);
    assert.equal(ui.find('section').length, 0);
    assert.equal(ui.find('h3').length, 0);
  }
});

test('卡片点击可选择，内部交互和文本选择不切换，未就绪及锁定仍禁选', () => {
  const selected = [];
  const ui = session({ results: makeResults('image'),
    mediaByResultId: { '结果20': { status: 'ready', src: '/image.png' } },
    onSelect: id => selected.push(id) });
  window.getSelection = () => ({ toString: () => '' });
  const click = () => ui.find('article')[0].props.onClick({ target: { closest: () => null } });
  click();
  assert.deepEqual(selected, []);
  ui.find('img')[0].props.onLoad(); ui.render();
  click();
  assert.deepEqual(selected, ['结果20']);
  ui.find('article')[0].props.onClick({ target: { closest: selector => {
    for (const excluded of ['button', '.canvas-node__transcript', '.canvas-results-popover__selection']) assert.ok(selector.includes(excluded));
    // 视频卡片无播放控件，点击视频本体用于选择，不能把 video 排除在选择之外。
    assert.equal(selector.includes('video'), false);
    return {};
  } } });
  window.getSelection = () => ({ toString: () => '选中文字' });
  click();
  window.getSelection = () => null;
  ui.props.generating = true; ui.render(); click();
  assert.deepEqual(selected, ['结果20']);
});

test('生成、编辑、依赖保护和切换等待均拦截显式切换回调', () => {
  for (const flag of ['generating', 'editing', 'upstreamProtected', 'selectionPending']) {
    let count = 0;
    const ui = session({ [flag]: true, onSelect: () => count++ });
    assert.ok(ui.choose().every(node => node.props.disabled));
    ui.choose()[0].props.onChange();
    assert.equal(count, 0);
  }
});

test('不可用、解析中、解析失败和本体未加载的素材不能选择', () => {
  for (const media of [undefined, { status: 'unavailable' }, { status: 'loading' }, { status: 'error' }, { status: 'ready', src: '/图片.png' }]) {
    const ui = session({ results: makeResults('image'), mediaByResultId: { '结果20': media } });
    assert.equal(ui.choose()[0].props.disabled, true);
  }
});

test('图片加载失败自动重新解析一次，同地址重挂载成功后恢复选择且不切换定稿', async () => {
  const selected = [], retried = [];
  let settle;
  const pending = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const ui = session({ results: makeResults('image'), mediaByResultId: { '结果20': { status: 'ready', src: '/图片.png' } },
    onSelect: id => selected.push(id),
    onRetryMedia: (id, options) => { retried.push({ id, options }); return pending; } });
  ui.find('img')[0].props.onLoad(); ui.render();
  ui.find('img')[0].props.onError(); ui.render();
  assert.deepEqual(retried, [{ id: '结果20', options: { automatic: true } }]);
  assert.equal(ui.choose()[0].props.disabled, true);
  // 第二条历史没有可用素材，仍保留自己的重试入口；正在自动重试的第一条不能显示重试按钮。
  assert.equal(ui.find('button').filter(node => node.props['aria-label'] === '重试图片结果 1').length, 1);
  assert.equal(ui.find('media-status').filter(node => node.props.status === 'loading').length, 1);
  // 重试过程中旧节点仍可能补发错误事件，同一结果不能重复请求。
  ui.find('img')[0].props.onError(); ui.render();
  assert.equal(retried.length, 1);
  settle.resolve({ available: true, availability: 'ready' });
  await flush(); ui.render();
  // 地址不变时也会因为重试轮次变化重新挂载，必须等新图片成功后再允许选择。
  assert.equal(ui.find('img').length, 1);
  assert.equal(ui.find('img')[0].props.src, '/图片.png');
  assert.equal(ui.choose()[0].props.disabled, true);
  assert.deepEqual(selected, []);
  ui.find('img')[0].props.onLoad(); ui.render();
  assert.equal(ui.choose()[0].props.disabled, false);
  assert.deepEqual(selected, []);
  ui.choose()[0].props.onChange();
  assert.deepEqual(selected, ['结果20']);
});

test('历史图片优先加载缩略图，失败后按预览图和原图回退，全部失败才重新解析', async () => {
  const retried = [];
  const ui = session({ results: makeResults('image'),
    mediaByResultId: { '结果20': {
      status: 'ready', src: '/thumb.webp', imageSources: ['/thumb.webp', '/preview.webp', '/original.png'],
    } },
    onRetryMedia: (id, options) => { retried.push({ id, options }); return Promise.resolve({ available: true, availability: 'ready' }); } });

  assert.equal(ui.find('img')[0].props.src, '/thumb.webp');
  ui.find('img')[0].props.onError(); ui.render();
  assert.equal(ui.find('img')[0].props.src, '/preview.webp');
  assert.equal(retried.length, 0);
  ui.find('img')[0].props.onError(); ui.render();
  assert.equal(ui.find('img')[0].props.src, '/original.png');
  assert.equal(retried.length, 0);
  ui.find('img')[0].props.onError();
  await flush(); ui.render();
  assert.deepEqual(retried, [{ id: '结果20', options: { automatic: true } }]);
  assert.equal(ui.choose()[0].props.disabled, true);
});

test('自动重试确认素材失效时保留提示、禁止选择，并允许用户手动再试', async () => {
  const retried = [];
  const ui = session({ results: makeResults('image'), mediaByResultId: { '结果20': { status: 'ready', src: '/图片.png' } },
    onRetryMedia: id => { retried.push(id); return Promise.resolve({ available: false, availability: 'missing' }); } });
  ui.find('img')[0].props.onLoad(); ui.render();
  ui.find('img')[0].props.onError();
  await flush(); ui.render();
  assert.deepEqual(retried, ['结果20']);
  assert.ok(ui.find('p').some(node => node.props.children === '素材已删除或不存在'));
  assert.equal(ui.choose()[0].props.disabled, true);
  const retry = ui.find('button').find(node => node.props['aria-label'] === '重试图片结果 1');
  assert.equal(typeof retry?.props.onClick, 'function');
  retry.props.onClick();
  await flush(); ui.render();
  assert.deepEqual(retried, ['结果20', '结果20']);
  assert.equal(ui.choose()[0].props.disabled, true);
});

test('自动重试请求失败时展示错误，不产生未处理拒绝并允许手动重试', async () => {
  const retried = [];
  let succeeds = false;
  const ui = session({ results: makeResults('image'), mediaByResultId: { '结果20': { status: 'ready', src: '/图片.png' } },
    onRetryMedia: id => {
      retried.push(id);
      return succeeds ? Promise.resolve({ available: true, availability: 'ready' }) : Promise.reject(new Error('重新解析失败'));
    } });
  ui.find('img')[0].props.onLoad(); ui.render();
  ui.find('img')[0].props.onError();
  await flush(); ui.render();
  assert.ok(ui.find('p').some(node => node.props.children === '重新解析失败'));
  assert.equal(ui.choose()[0].props.disabled, true);
  succeeds = true;
  ui.find('button').find(node => node.props['aria-label'] === '重试图片结果 1').props.onClick();
  await flush(); ui.render();
  assert.deepEqual(retried, ['结果20', '结果20']);
  assert.equal(ui.find('img').length, 1);
  assert.equal(ui.choose()[0].props.disabled, true);
  ui.find('img')[0].props.onLoad(); ui.render();
  assert.equal(ui.choose()[0].props.disabled, false);
});

test('不可用、无地址或已失败的素材不自动触发重试', () => {
  for (const media of [{ status: 'unavailable' }, { status: 'error' }, { status: 'ready', src: '' }]) {
    const retried = [];
    const ui = session({ results: makeResults('image'), mediaByResultId: { '结果20': media },
      onRetryMedia: id => { retried.push(id); return Promise.resolve({ available: true }); } });
    ui.render();
    assert.deepEqual(retried, []);
    assert.equal(ui.find('img').length, 0);
    assert.equal(ui.choose()[0].props.disabled, true);
  }
});

test('手动重试在途去重，不会隐式切换当前定稿', async () => {
  const selected = [], retried = [];
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const ui = session({ results: makeResults('image'), mediaByResultId: { '结果20': { status: 'error', src: '/图片.png', message: '加载失败' } },
    onSelect: id => selected.push(id),
    onRetryMedia: id => { retried.push(id); return pending; } });
  const retry = ui.find('button').find(node => node.props['aria-label'] === '重试图片结果 1');
  retry.props.onClick();
  // 连续点击发生在重渲染前时，底层在途请求也必须保持单份。
  retry.props.onClick();
  assert.deepEqual(retried, ['结果20']);
  ui.render();
  assert.equal(ui.choose()[0].props.disabled, true);
  assert.equal(ui.choose()[1].props.checked, true);
  ui.props.mediaByResultId['结果20'] = { status: 'ready', src: '/图片.png' };
  release({ available: true, availability: 'ready' });
  await flush(); ui.render();
  assert.equal(ui.choose()[0].props.disabled, true);
  assert.deepEqual(selected, []);
  ui.find('img')[0].props.onLoad(); ui.render();
  assert.deepEqual(selected, []);
  assert.equal(ui.choose()[1].props.checked, true);
});

test('原片过期时直接重新解析，不向过期地址发出请求', async () => {
  let calls = 0;
  const ui = session({ results: makeResults('video'), onRetryMedia: () => { calls++; },
    mediaByResultId: { '结果20': { status: 'ready', src: '/play', videoFallback: '/old', expiresAt: 1 } } });
  ui.find('video')[0].props.onError(); ui.render();
  assert.equal(ui.find('video').length, 0);
  assert.equal(calls, 1);
  await flush();
});

test('视频播放地址失败时先尝试同一版本原片，成功后不重复解析', () => {
  let calls = 0;
  const ui = session({ results: makeResults('video'), onRetryMedia: () => { calls++; },
    mediaByResultId: { '结果20': { status: 'ready', src: '/play', videoFallback: '/original' } } });
  ui.find('video')[0].props.onError(); ui.render();
  assert.equal(ui.find('video')[0].props.src, '/original');
  ui.find('video')[0].props.onLoadedData(); ui.render();
  assert.equal(ui.choose()[0].props.disabled, false);
  assert.equal(calls, 0);
});

test('视频历史优先展示封面，封面就绪无需加载视频', () => {
  const ui = session({ results: makeResults('video'),
    mediaByResultId: { '结果20': { status: 'ready', src: '/clip.mp4', poster: '/cover.jpg' } } });
  assert.equal(ui.find('video').length, 0);
  assert.equal(ui.find('img')[0].props.src, '/cover.jpg');
  ui.find('img')[0].props.onLoad(); ui.render();
  assert.equal(ui.choose()[0].props.disabled, false);
});

test('封面失败回退视频，自动和手动解析期间均不请求旧视频', async () => {
  let settle;
  const calls = [];
  const ui = session({ results: makeResults('video'),
    mediaByResultId: { '结果20': { status: 'ready', src: '/clip.mp4', poster: '/cover.jpg' } },
    onRetryMedia: (id, options) => {
      calls.push(options.automatic);
      return new Promise(resolve => { settle = resolve; });
    } });
  ui.find('img')[0].props.onError(); ui.render();
  assert.equal(ui.find('video')[0].props.src, '/clip.mp4');
  ui.find('video')[0].props.onError(); ui.render();
  assert.equal(ui.find('video').length, 0);
  settle({ available: false, availability: 'unavailable' }); await flush(); ui.render();
  ui.find('button').find(node => node.props['aria-label'] === '重试视频结果 1').props.onClick(); ui.render();
  assert.deepEqual(calls, [true, false]);
  assert.equal(ui.find('video').length, 0);
  assert.equal(ui.find('img').length, 0);
  settle({ available: true }); await flush(); ui.render();
  assert.equal(ui.find('img')[0].props.src, '/cover.jpg');
});

test('视频和音频加载失败时同样自动重新解析，重新就绪后才允许选择', async () => {
  for (const type of ['video', 'audio']) {
    const retried = [];
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    const ui = session({ results: makeResults(type),
      mediaByResultId: { '结果20': { status: 'ready', src: type === 'video' ? '/视频.mp4' : '/音频.mp3' } },
      onRetryMedia: (id, options) => { retried.push({ id, options }); return pending; } });
    const media = type === 'video' ? ui.find('video')[0] : ui.find('audio-player')[0];
    media.props.onError(); ui.render();
    assert.deepEqual(retried, [{ id: '结果20', options: { automatic: true } }]);
    assert.equal(ui.choose()[0].props.disabled, true);
    release({ available: true, availability: 'ready' });
    await flush(); ui.render();
    assert.equal(ui.choose()[0].props.disabled, true);
    const refreshed = type === 'video' ? ui.find('video')[0] : ui.find('audio-player')[0];
    if (type === 'video') refreshed.props.onLoadedData();
    else refreshed.props.onReady();
    ui.render();
    assert.equal(ui.choose()[0].props.disabled, false);
  }
});

test('已加载成功的图片在重渲染及关闭再打开时不重复解析', () => {
  const retried = [];
  const ui = session({ results: makeResults('image'), mediaByResultId: { '结果20': { status: 'ready', src: '/图片.png' } },
    onRetryMedia: id => { retried.push(id); return Promise.resolve({ available: true }); } });
  ui.find('img')[0].props.onLoad(); ui.render();
  ui.render();
  assert.deepEqual(retried, []);
  ui.props.open = false; ui.render();
  ui.effects().forEach(effect => effect());
  ui.props.open = true; ui.render();
  ui.effects().forEach(effect => effect());
  ui.render();
  assert.deepEqual(retried, []);
});

test('音频历史支持试听，就绪后才允许恢复，失败禁止选择', () => {
  const selected = [];
  const ui = session({ results: makeResults('audio'),
    mediaByResultId: { '结果20': { status: 'ready', src: '/音频.mp3' } },
    onSelect: id => selected.push(id) });
  assert.equal(ui.find('audio-player').length, 1);
  assert.equal(ui.find('video').length, 0);
  assert.equal(ui.find('audio-player')[0].props.compact, true);
  assert.equal(ui.find('div').filter(node => node.props.className === 'canvas-results-popover__grid').length, 1);
  assert.equal(ui.choose()[0].props.disabled, true);
  ui.find('audio-player')[0].props.onReady(); ui.render();
  ui.choose()[0].props.onChange();
  assert.deepEqual(selected, ['结果20']);
  ui.find('audio-player')[0].props.onError(); ui.render();
  assert.equal(ui.choose()[0].props.disabled, true);
});

test('历史音频复用紧凑播放器并传递所属结果的配音文本', () => {
  const ui = session({ results: makeResults('audio'),
    mediaByResultId: { '结果20': { status: 'ready', src: '/audio.mp3', transcript: '历史配音文本' } } });
  const player = ui.find('audio-player')[0];
  assert.equal(player.props.url, '/audio.mp3');
  assert.equal(player.props.transcript, '历史配音文本');
  assert.equal(player.props.compact, true);
  assert.equal(player.props.timeMode, 'duration');
  assert.match(css, /canvas-node__transcript/);
  // 历史卡片只显示静态总时长，单行不换行，不再显示当前进度。
  assert.match(css, /\.canvas-results-popover \.canvas-node__audio-time {[^}]*white-space: nowrap/);
  assert.equal(/\.canvas-results-popover \.canvas-node__audio-time {[^}]*overflow-wrap/.test(css), false);
  // 紧凑态播放按钮 24px，播放区与台词区间距 8px。
  assert.match(css, /\.canvas-results-popover \.canvas-node__play { width: 24px; height: 24px; flex: 0 0 24px;/);
  // 配色复用节点卡片播放按钮，不覆盖品牌青底和白色图标。
  assert.equal(/\.canvas-results-popover \.canvas-node__play {[^}]*color-brand-main/.test(css), false);
  assert.equal(/\.canvas-results-popover \.canvas-node__play {[^}]*color: #fff/.test(css), false);
  // 播放三角图标使用 10px，在 24px 圆钮内保持紧凑。
  assert.match(css, /\.canvas-results-popover \.canvas-node__play svg { width: 10px; height: 10px; }/);
  assert.match(css, /\.canvas-results-popover \.canvas-node__audio--compact {[^}]*gap: 8px;/);
});

test('文本完整保留且可聚焦，视频不显示播放控件且点击用于选择', () => {
  const text = session();
  assert.equal(text.find('div').filter(node => node.props.className === 'canvas-results-popover__text').length, 2);
  const video = session({ results: makeResults('video'), mediaByResultId: { '结果20': { status: 'ready', src: '/视频.mp4' } } });
  assert.equal(video.find('video')[0].props.controls, undefined);
  assert.equal(video.find('video')[0].props.preload, 'metadata');
  assert.equal(video.choose()[0].props.disabled, true);
  assert.equal(video.find('div').filter(node => node.props.className === 'canvas-results-popover__video-loading').length, 1);
  // 视频本体不接收指针事件，点击落到卡片容器上触发选择。
  assert.match(css, /\.canvas-results-popover__media video { pointer-events: none; }/);
  assert.match(css, /.canvas-results-popover__video-loading {[^}]*pointer-events: none/);
  assert.ok(css.includes('.canvas-results-popover__video-loading * { pointer-events: none; }'));
  video.find('video')[0].props.onLoadedData(); video.render();
  assert.equal(video.choose()[0].props.disabled, false);
  assert.equal(video.find('div').filter(node => node.props.className === 'canvas-results-popover__video-loading').length, 0);
});

test('全部历史卡片悬停时描边变色，当前结果保持激活描边', () => {
  assert.match(css, /\.canvas-results-popover__result:hover { border-color: var\(--color-stroke-accent\); }/);
  const hoverIndex = css.indexOf('.canvas-results-popover__result:hover');
  const currentIndex = css.indexOf('.canvas-results-popover__result[data-current]');
  assert.ok(hoverIndex > -1 && currentIndex > hoverIndex, '当前结果规则需位于悬停规则之后以保持激活描边');
});

test('加载、失败、空态及分页只使用受控状态和真实回调', () => {
  assert.equal(session({ open: false }).find('div').length, 0);
  assert.equal(session({ loading: true }).find('section').length, 0);
  assert.equal(session({ error: '读取失败' }).find('section').length, 0);
  assert.equal(session({ results: protocol.createCanvasNodeResults() }).find('section').length, 0);
  let count = 0;
  const ui = session({ hasMore: true, onLoadMore: () => count++ });
  assert.equal(count, 0);
  ui.find('button').find(node => node.props.children === '加载更多结果').props.onClick();
  assert.equal(count, 1);
  assert.equal(session({ hasMore: true, loadingMore: true }).find('button').at(-1).props.disabled, true);
});

test('退出键关闭并清理监听，焦点返回入口，指针滚轮不传入画布', () => {
  let closed = 0, stopped = 0;
  const ui = session({ onClose: () => closed++ });
  const cleanups = ui.effects().map(effect => effect());
  assert.deepEqual(ui.focused, ['浮层']);
  ui.listeners.get('keydown')({ key: 'Escape', preventDefault() {}, stopPropagation() { stopped++; } });
  assert.equal(closed, 1);
  const root = ui.find('div')[0];
  for (const event of ['onPointerDown', 'onMouseDown', 'onWheel', 'onDoubleClick', 'onKeyDown']) {
    root.props[event]({ stopPropagation() { stopped++; } });
  }
  assert.equal(stopped, 6);
  cleanups.forEach(cleanup => cleanup?.());
  assert.deepEqual(ui.focused, ['浮层', '入口']);
  assert.equal(ui.listeners.size, 0);
});

test('标题固定为历史版本，点击浮层与入口外区域收起', () => {
  let closed = 0;
  const trigger = { current: { contains: () => false } };
  const ui = session({ onClose: () => closed++, returnFocusRef: trigger });
  assert.deepEqual(ui.find('h2').map(node => node.props.children), ['历史版本']);
  ui.effects().forEach(effect => effect());
  const pointerdown = ui.listeners.get('pointerdown');
  assert.equal(typeof pointerdown, 'function');
  const inside = { id: '浮层内' };
  ui.panel.contains = target => target === inside;
  pointerdown({ target: inside });
  assert.equal(closed, 0);
  pointerdown({ target: { id: '画布空白' } });
  assert.equal(closed, 1);
  trigger.current.contains = () => true;
  pointerdown({ target: { id: '历史入口' } });
  assert.equal(closed, 1);
});

test('浮层宽340高600且约束视口，图片完整展示并保持两列', () => {
  const ui = session({ anchorRect: { left: 900, top: 580, bottom: 600 } });
  const cleanup = ui.layouts()[0](); ui.render();
  assert.equal(ui.find('div')[0].props.style.left, 48);
  assert.ok(ui.find('div')[0].props.style.top >= 12);
  cleanup?.();
  assert.match(css, /position: fixed/);
  assert.match(css, /object-fit: contain/);
  assert.match(css, /max-width: 480px/);
  assert.match(css, /100dvh - 24px/);
  assert.ok(css.includes('width: min(340px,'));
  assert.match(css, /height: 600px;/);
  assert.ok(css.includes('grid-template-columns: repeat(2, minmax(0, 1fr))'));
  assert.doesNotMatch(css.slice(css.indexOf('@media')), /grid-template-columns/);
});

test('全部结果的复选框悬浮右上角，不占内容布局', () => {
  assert.match(css, /.canvas-results-popover__selection { position: absolute; top: 8px; right: 8px; z-index: 2; }/);
  assert.doesNotMatch(css, /padding: 30px 8px 8px/);
});

test('浮窗优先在入口右侧，右侧不足时回退左侧', () => {
  const ui = session({ anchorRect: { left: 100, right: 132, top: 80 } });
  window.innerWidth = 1200; window.innerHeight = 900;
  ui.layouts()[0](); ui.render();
  assert.equal(ui.find('div')[0].props.style.left, 140);
  assert.equal(ui.find('div')[0].props.style.top, 80);
  ui.props.anchorRect = { left: 1100, right: 1132, top: 80 };
  ui.render(); ui.layouts()[0](); ui.render();
  assert.equal(ui.find('div')[0].props.style.left, 752);
  assert.equal(ui.find('div')[0].props.style.top, 80);
  assert.ok(css.includes('aspect-ratio: 1 / 1'));
});

test('放大及可视视口偏移后尺寸和右下边界使用同一约束', () => {
  const ui = session({ anchorRect: { left: 950, top: 900, bottom: 920 } });
  const listeners = new Map();
  const viewport = { width: 280, height: 220, offsetLeft: 100, offsetTop: 80,
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name) };
  globalThis.window.visualViewport = viewport;
  const cleanup = ui.layouts()[0](); ui.render();
  function check() {
    const { left, top, maxWidth, maxHeight } = ui.find('div')[0].props.style;
    assert.equal(maxWidth, viewport.width - 24);
    assert.equal(maxHeight, viewport.height - 24);
    assert.ok(left >= viewport.offsetLeft + 12);
    assert.ok(top >= viewport.offsetTop + 12);
    assert.ok(left + Math.min(340, maxWidth) <= viewport.offsetLeft + viewport.width - 12);
    assert.ok(top + Math.min(600, maxHeight) <= viewport.offsetTop + viewport.height - 12);
  }
  check();
  viewport.width = 200; viewport.height = 160;
  listeners.get('resize')(); ui.render(); check();
  viewport.offsetLeft = 140; viewport.offsetTop = 120;
  listeners.get('scroll')(); ui.render(); check();
  cleanup();
  assert.equal(listeners.size, 0);
});
