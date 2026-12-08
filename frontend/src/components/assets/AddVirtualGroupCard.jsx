/** Seedance 素材组及画布文件夹的新建入口，保留原网格尺寸。 */
import { CreateCard } from '../ui';

export default function AddVirtualGroupCard({
  onClick,
  className = '',
  label = '新建素材组',
  maxWidth = '270px',
  aspectRatio = '3 / 2',
}) {
  return <CreateCard label={label} onClick={onClick} className={`min-w-0 ${className}`} style={{ maxWidth, aspectRatio }} />;
}
