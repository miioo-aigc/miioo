import MediaTrimTimeline from './MediaTrimTimeline';
import useVideoThumbnails from './useVideoThumbnails';

/** Video-only thumbnails, shared range handles and playhead. */
export default function VideoTrimTimeline({ videoUrl, ...props }) {
  const { frames, failed } = useVideoThumbnails(videoUrl, props.total);
  return <MediaTrimTimeline {...props} preview={<>
    <div className="trim-frames" aria-hidden="true">{frames.map((src, index) => <img key={index} src={src} alt="" draggable={false} />)}</div>
    {!frames.length && <span className="trim-frame-status" role="status">{failed ? '缩略帧不可用' : props.disabled ? '等待视频加载' : '正在加载缩略帧'}</span>}
  </>} />;
}
