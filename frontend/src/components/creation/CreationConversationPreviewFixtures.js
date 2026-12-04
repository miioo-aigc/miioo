import { encodeAudioTrim } from '../../utils/AudioTrim';
/** Disposable local assets and actions, imported exclusively by the DEV preview. */
const imageUrl = '/video/bg-video-poster.png';
const portraitUrl = '/preview/portrait-scene.png';
const videoUrl = '/loading02.webm';
// Audible synthetic test tones; displayed peaks are decoded from this actual WAV.
const audioUrl = '/preview/waveform-demo.wav';
export const previewCompleteTurns = [
  { id: 'preview-complete-image', label: '图片生成', prompt: '本地验收图片', model: 'GPT-Image 2.5 Flare', ratio: '1:1', resolution: '1K', refImages: [{ url: imageUrl, previewUrl: imageUrl, name: '历史参考图.png', isAsset: true }],
    cards: [{ id: 'preview-image-done', type: 'image', status: 'done', imageUrl, originalUrl: imageUrl }] },
  { id: 'preview-complete-video', label: '视频生成', prompt: '本地验收视频', model: '豆包·Seedance 2.0', ratio: '9:16', resolution: '720P', duration: 8, refMode: 'frame', firstFrameUrl: imageUrl, lastFrameUrl: imageUrl,
    cards: [{ id: 'preview-video-done', type: 'video', status: 'done', videoUrl, posterUrl: imageUrl }] },
  { id: 'preview-complete-audio', label: '配音生成', prompt: '本地有声波形验收', model: 'speech-2.8-hd', voiceName: '新闻女声', duration: 1,
    cards: [{ id: 'preview-audio-done', type: 'audio', status: 'done', audioUrl }] },
];
export const previewPagedTurns = Array.from({ length: 23 }, (_, index) => ({
  ...previewCompleteTurns[0], id: 'preview-page-' + index, sessionId: 'preview-pages',
  sequence: index + 1, revision: 1, prompt: '分页验收第 ' + (index + 1) + ' 轮',
  cards: [{ ...previewCompleteTurns[0].cards[0], id: 'preview-page-output-' + index }],
}));

// Real local image/video dimensions ensure metadata loading exercises actual-ratio layout.
const ratioPreviewSpecs = ['1:1', '2:3', '3:2', '4:3', '3:4', '21:9'];
const ratioPreviewFiles = ratioPreviewSpecs.flatMap((ratio) => {
  const base = '/preview/ratio-' + ratio.replace(':', '-');
  return [base + '.png', base + '.mp4?v=clean'];
});
export const previewRatioTurns = ratioPreviewSpecs.flatMap((ratio) =>
  ['image', 'video'].flatMap((type) => [1, 2, 3, 4, 5, 6, 7].map((count) => {
    const base = '/preview/ratio-' + ratio.replace(':', '-');
    const id = 'ratio-' + ratio.replace(':', '-') + '-' + type + '-' + count;
    return {
      id, label: type === 'image' ? '图片生成' : '视频生成', ratio, count,
      prompt: ratio + ' · ' + (type === 'image' ? '图片' : '视频') + ' · ' + count + '个结果：检查列宽、换行及真实比例。',
      model: type === 'image' ? 'GPT-Image 2.5 Flare' : '豆包·Seedance 2.0',
      cards: Array.from({ length: count }, (_, index) => ({
        id: id + '-' + index, type, status: 'done',
        ...(type === 'image' ? { imageUrl: base + '.png', originalUrl: base + '.png' }
          : { videoUrl: base + '.mp4?v=clean', posterUrl: base + '.png' }),
      })),
    };
  })),
);

// A single conversation with independent image/video/audio rounds and mixed result slots.
export const previewMixedResultTurns = [
  { ...previewCompleteTurns[0], id: 'reference-mixed-demo', ratio: '16:9',
    prompt: '参考图片1的场景和图片2的人物，以视频1作为镜头运动参考，音频1作为环境声音参考，生成雨后街道画面。点击上方素材可预览。',
    refImages: [{ url: imageUrl, name: '街道场景.png' }, { url: portraitUrl, name: '人物参考.png' }],
    refVideos: [{ url: '/preview/ratio-3-2.mp4?v=clean', posterUrl: '/preview/ratio-3-2.png', name: '镜头运动参考.mp4', duration: 2 }],
    refAudios: [{ url: audioUrl, name: '环境声音参考.wav', duration: 1 }],
    cards: [{ id: 'reference-mixed-output', type: 'image', status: 'done', imageUrl, originalUrl: imageUrl }] },
  { ...previewCompleteTurns[1], id: 'reference-frames-demo', ratio: '3:2',
    prompt: '以首帧和尾帧为起止画面，保持主体一致，镜头平稳推进。',
    firstFrameUrl: imageUrl, lastFrameUrl: portraitUrl,
    cards: [{ id: 'reference-frames-output', type: 'video', status: 'done', videoUrl: '/preview/ratio-3-2.mp4?v=clean', posterUrl: '/preview/ratio-3-2.png' }] },
  ...[1, 3, 5].map((count) => ({
    ...previewCompleteTurns[0], id: 'showcase-portrait-' + count, ratio: '9:16', count,
    prompt: `竖图分组：本轮生成${count}张，按竖版文件实际比例完整展示。`,
    cards: Array.from({ length: count }, (_, index) => ({
      id: `portrait-${count}-${index}`, type: 'image', status: 'done', imageUrl: portraitUrl, originalUrl: portraitUrl,
    })),
  })),
  { ...previewCompleteTurns[0], id: 'showcase-portrait-four', ratio: '9:16', count: 4, prompt: '四张图片分组预览：按本地素材的真实宽高比展示，不留白、不裁切。',
    cards: Array.from({ length: 4 }, (_, i) => ({ id: 'portrait-four-' + i, type: 'image', status: 'done', imageUrl, originalUrl: imageUrl })) },
  { ...previewCompleteTurns[0], id: 'showcase-landscape-four', ratio: '16:9', count: 4, prompt: '四张横图分组预览：16:9，两行两列，组内间距4px。',
    cards: Array.from({ length: 4 }, (_, i) => ({ id: 'landscape-four-' + i, type: 'image', status: 'done', imageUrl, originalUrl: imageUrl })) },
  { ...previewCompleteTurns[0], id: 'showcase-square-six', ratio: '1:1', count: 6, prompt: '六张图片分组预览：排列随真实素材比例适配，包含生成中和失败占位。',
    cards: Array.from({ length: 6 }, (_, i) => ({ id: 'square-six-' + i, type: 'image', status: i === 4 ? 'loading' : i === 5 ? 'error' : 'done', imageUrl, originalUrl: imageUrl })) },
  { ...previewCompleteTurns[0], id: 'showcase-images', prompt: '生成四张雨后街道的电影场景图，比较不同构图。',
    cards: Array.from({ length: 4 }, (_, i) => ({ id: 'showcase-image-' + i, type: 'image', status: 'done', imageUrl, originalUrl: imageUrl })) },
  { ...previewCompleteTurns[0], id: 'showcase-image-partial', prompt: "请生成四张雨后城市街道的电影场景图。时间设定在傍晚刚入夜，天空仍保留少量深蓝色的自然光，街道两侧的暖黄色路灯已经亮起。镜头贴近人行道，以路面积水中的倒影作为前景，远处是一家仍在营业的小咖啡馆，玻璃窗内可以看见模糊的人影，但不要出现清晰的人脸。画面中央留出一条通向远处的视觉通道，让观众感受到城市逐渐安静下来的氛围。\n\n四张图分别尝试平视远景、低机位近景、街角斜向构图和透过玻璃观察的构图。保持建筑年代、天气、色温和主要街景元素一致，但每张图都需要独立成立。材质应真实，能够辨认石板路、潮湿砖墙、金属招牌和玻璃上的雨滴。灯光柔和，有适度的明暗层次，避免霓虹过曝、夸张光晕以及过度锐化。不要添加文字、水印或品牌标识，也不要让车辆占据主体。整体采用克制的电影摄影风格，保留自然颗粒，画面比例为十六比九。",
    cards: [
      { id: 'showcase-partial-1', type: 'image', status: 'done', imageUrl, originalUrl: imageUrl },
      { id: 'showcase-partial-2', type: 'image', status: 'loading' },
      { id: 'showcase-partial-3', type: 'image', status: 'error' },
      { id: 'showcase-partial-4', type: 'image', status: 'loading' },
    ] },
  { ...previewCompleteTurns[1], id: 'showcase-video', prompt: "请根据参考画面生成一段八秒的电影镜头，场景是一条刚下过雨的旧城区街道。摄影机从路边一处浅浅的积水开始，缓慢向前推进，先让观众看见水面上轻微晃动的灯光倒影，再逐渐显露街道尽头的小咖啡馆。镜头运动需要平稳，保持统一的推进速度，不要突然加速、旋转或切换机位。街道中可以有一位撑伞的路人缓慢经过远景，但人物不能遮挡主要建筑，也不需要看向镜头。\n\n前两秒重点呈现雨滴落入积水后的细小波纹；中间四秒逐渐增加街景的纵深，路灯、窗户与潮湿地面的反射应随视角自然变化；最后两秒停留在咖啡馆门口的暖光区域，留出安静的结束空间。建筑结构、门窗数量和招牌位置必须稳定，不能在运动过程中发生变形。不要新增车辆、漂浮物或大面积烟雾，避免人物闪现、地面流动和光线跳变。整体色调保持深蓝与暖黄的平衡，画面有真实的空气感，声音只保留轻微雨声、远处脚步和城市环境底噪。",
    cards: [
      { id: 'showcase-video-1', type: 'video', status: 'done', videoUrl: '/video/bg-video-01.webm', posterUrl: imageUrl },
      { id: 'showcase-video-2', type: 'video', status: 'loading' },
      { id: 'showcase-video-3', type: 'video', status: 'error' },
    ] },
  { ...previewCompleteTurns[2], id: 'showcase-audio', prompt: "雨停的时候，街上并没有立刻安静下来。屋檐上的水珠还在往下落，一滴接着一滴，像有人迟迟没有说完的话。街角那家咖啡馆亮着灯，玻璃被热气蒙上一层薄雾，门口的旧木椅依然放在原来的位置。我站在马路对面，看见一位老人收起雨伞，认真地抖掉伞尖的水，然后慢慢推开了门。\n\n很多年前，我也曾在这里等过一个人。那时总觉得，等待是一件需要答案的事情，必须知道对方什么时候来，会不会来，以及见面之后应该先说些什么。后来走过许多城市，才渐渐明白，有些等待留下来的并不是答案，而是一个普通傍晚的颜色，一扇透着暖光的窗，或者一段再也想不起旋律的音乐。\n\n远处传来最后一班公交车的声音，轮胎碾过积水，把倒影轻轻打散。我没有走进咖啡馆，只是沿着人行道继续向前。风从街道尽头吹来，带着潮湿的树叶气味。原来一座城市记住我们的方式，可以这样轻，也可以这样长。",
    cards: [
      { id: 'showcase-audio-1', type: 'audio', status: 'done', audioUrl },
      { id: 'showcase-audio-2', type: 'audio', status: 'done', audioUrl },
      { id: 'showcase-audio-3', type: 'audio', status: 'loading' },
      { id: 'showcase-audio-4', type: 'audio', status: 'error' },
    ] },
  { ...previewCompleteTurns[0], id: 'showcase-deleted', prompt: "补一张清晨街景。",
    cards: [
      { id: 'showcase-final-image', type: 'image', status: 'done', imageUrl, originalUrl: imageUrl },
      { id: 'showcase-deleted-image', type: 'image', status: 'deleted' },
    ] },
];
// Edit samples deliberately retain model fields to verify that edit tags hide them.
previewMixedResultTurns.push(...[
  { mode: 'multi_angle', prompt: '', count: 3 },
  { mode: 'upscale', prompt: '', resolution: '4K', scale: 2 },
  { mode: 'crop', prompt: '', ratio: '3:2' },
  { mode: 'flip', prompt: '', flipDirection: '水平翻转' },
  { mode: 'inpaint', prompt: '将人物的红色围巾改为米白色，保持人物姿态、草地和远处天空不变。' },
  { mode: 'outpaint', prompt: '向画面左右延展草地与天空，保持原有光线、色调和地平线连续。', ratio: '21:9' },
  { mode: 'erase', prompt: '这段历史文字不应作为消除笔的提示词显示。' },
].map(({ mode, ...params }) => ({
  id: 'edit-display-' + mode, label: '二次编辑验收', edit_mode: mode, edit_type: 'image_edit',
  model: '仅用于检查隐藏的模型', ...params,
  refImages: [{ url: imageUrl, previewUrl: imageUrl }],
  cards: Array.from({ length: params.count || 1 }, (_, index) => ({ id: 'edit-display-output-' + mode + '-' + index, type: 'image', status: 'done',
    imageUrl: '/preview/ratio-' + (params.ratio || '3:2').replace(':', '-') + '.png' })),
})));
// Video edits include image outputs for frame extraction and video outputs for processing.
previewMixedResultTurns.push(...[
  { mode: 'upscale', resolution: '1080P', scale: 2 },
  { mode: 'subtitle_remove' },
  { mode: 'frame_extract', output: 'image' },
  { mode: 'trim', duration: 2 },
].map(({ mode, output = 'video', ...params }) => ({
  id: 'video-edit-display-' + mode, label: '视频二次编辑验收', edit_mode: mode, edit_type: 'video_edit',
  genType: 'video', prompt: '', model: '不应显示的视频编辑模型', ...params,
  refVideos: [{ url: '/preview/ratio-3-2.mp4?v=clean', posterUrl: '/preview/ratio-3-2.png' }],
  cards: [{ id: 'video-edit-output-' + mode, type: output, status: 'done',
    ...(output === 'image' ? { imageUrl: '/preview/ratio-3-2.png' }
      : { videoUrl: '/preview/ratio-3-2.mp4?v=clean', posterUrl: '/preview/ratio-3-2.png' }) }],
})));
export function createPreviewOutputTransport(store) {
  const audioReceipts = new Map();
  const localAudioUrls = new Set();
  const update = ({ sessionId, turnId, outputId, slotIndex }) => {
    const turn = store.getState().turns[sessionId]?.[turnId];
    if (turn?.cards?.[slotIndex]?.id !== outputId) throw new Error('验收结果已变化');
    return { ...turn, revision: turn.revision + 1, cards: turn.cards.map((card, index) => index !== slotIndex ? card
      : { ...card, status: 'deleted' }) };
  };
  return {
    async editAudio({ source, destination, options }) {
      if (options.mode === 'audio_speed') throw new Error('本地支持变速试听；保存需要后端音频变速处理接口');
      if (audioReceipts.has(options.requestId)) return audioReceipts.get(options.requestId);
      if (source.audioUrl !== audioUrl && !localAudioUrls.has(source.audioUrl)) throw new Error('仅支持本地验收音频');
      const response = await fetch(source.audioUrl);
      if (!response.ok) throw new Error('本地音频读取失败');
      const decoded = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(await response.arrayBuffer());
      const blob = encodeAudioTrim(decoded, options.start_time, options.end_time);
      const resultUrl = URL.createObjectURL(blob);
      localAudioUrls.add(resultUrl);
      const turns = Object.values(store.getState().turns[destination.sessionId] || {});
      const turn = { id: 'local-audio-trim-' + options.requestId, sessionId: destination.sessionId,
        sequence: Math.max(0, ...turns.map(item => item.sequence || 0)) + 1, revision: 1,
        genType: 'dubbing', prompt: '', edit_type: 'audio_edit', edit_mode: 'audio_trim',
        start_time: options.start_time, end_time: options.end_time, source_asset_id: destination.outputId,
        duration: options.end_time - options.start_time, submittedAt: new Date().toISOString(),
        cards: [{ id: 'local-audio-result-' + options.requestId, type: 'audio', status: 'done', audioUrl: resultUrl }] };
      const receipt = { turn };
      audioReceipts.set(options.requestId, receipt);
      return receipt;
    },
    dispose() { localAudioUrls.forEach(url => URL.revokeObjectURL(url)); localAudioUrls.clear(); audioReceipts.clear(); },
    deleteOutput: async (request) => update(request),
    download: async ({ card }) => {
      const url = card.imageUrl || card.videoUrl || card.audioUrl;
      if (!localAudioUrls.has(url) && ![imageUrl, portraitUrl, videoUrl, audioUrl, '/video/bg-video-01.webm', ...ratioPreviewFiles].includes(url)) throw new Error('仅允许下载本地验收素材');
      const response = await fetch(url);
      if (!response.ok) throw new Error('验收素材读取失败');
      return response.blob();
    },
  };
}
