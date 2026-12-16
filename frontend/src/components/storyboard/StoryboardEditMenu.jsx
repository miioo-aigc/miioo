import { useRef, useState } from 'react';
import { ChevronDown, Film, Upload } from 'lucide-react';
import { Button, DropdownMenu } from '../ui';
import { exportStoryboardJianying } from '../../api/StoryboardJianyingExport';
import { startDownloadFeedback } from '../../utils/downloadFeedback';
import { downloadMediaUrl } from '../../utils/downloadMediaUrl';
import { getErrorMessage } from '../../api/error';
import { showGlobalToast } from '../../stores/toastStore';

// 分镜域剪辑动作：独立管理导出请求与菜单状态，不读取页面闭包。
export default function StoryboardEditMenu({ projectId, episodeId, storyboardIds = [], onStartEdit, icon }) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [opening, setOpening] = useState(false);
  const exportLock = useRef(false);
  const openingLock = useRef(false);

  async function startOnlineEditing() {
    if (openingLock.current || !projectId || !onStartEdit) return;
    openingLock.current = true;
    setOpening(true);
    try {
      await onStartEdit(episodeId);
    } catch (error) {
      showGlobalToast(getErrorMessage(error, '进入在线剪辑失败，请重试'), 'error');
    } finally {
      openingLock.current = false;
      setOpening(false);
    }
  }

  async function exportDraft() {
    if (exportLock.current || !projectId || !storyboardIds.length) return;
    exportLock.current = true;
    setExporting(true);
    const feedback = startDownloadFeedback('正在准备剪映工程包');
    try {
      const result = await exportStoryboardJianying(projectId, episodeId);
      await downloadMediaUrl(result.url, result.filename, feedback.setProgress);
      await feedback.complete();
    } catch (error) {
      await feedback.fail(getErrorMessage(error, '导出剪映工程包失败，请重试'));
    } finally {
      exportLock.current = false;
      setExporting(false);
    }
  }

  return (
    <div className="relative">
      <Button variant="accent" size="large" icon={icon || <Film size={16} />}
        aria-haspopup="menu" aria-expanded={open}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={() => setOpen((value) => !value)}>
        开始剪辑<ChevronDown size={16} aria-hidden="true" />
      </Button>
      {open && <DropdownMenu style={{ top: '100%', bottom: 'auto', marginTop: '4px', marginBottom: 0 }}
        onClose={() => setOpen(false)} items={[
          { key: 'export', label: '导出剪映格式', icon: <Upload size={16} />, disabled: exporting || !projectId || !storyboardIds.length, onClick: exportDraft },
          { key: 'online', label: '在线剪辑', icon: <Film size={16} />, disabled: opening || !projectId || !onStartEdit, onClick: startOnlineEditing },
        ]} />}
    </div>
  );
}
