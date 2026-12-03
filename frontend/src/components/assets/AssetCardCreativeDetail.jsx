import ImageDetailModal from '../ImageDetailModal';
import CreationVideoDetailModal from '../CreationVideoDetailModal';

/**
 * 创作资产卡片的详情弹窗组合。
 * 只接收卡片数据和业务回调，不负责请求、下载命名、收藏状态存储或删除 API。
 */
export default function AssetCardCreativeDetail({
  asset = {},
  url,
  starred = false,
  onClose,
  onDownload,
  onDelete,
  onFavorite,
  onCreateImage,
  onBasicEdit,
  onGenerateImage,
  historyMode = false,
  onAddToCanvas,
  showFavorite = true,
  showDownload = true,
  showDelete = true,
  showEditActions = !historyMode,
  deleteTitle,
  deleteDescription,
  deleteConfirmText,
}) {
  if (asset.type === 'video') {
    return (
      <CreationVideoDetailModal
        frameResultDestination="/workspace/assets"
        sourceAsset={asset}
        videoUrl={asset.videoUrl}
        posterUrl={asset.posterUrl || asset.url}
        originalVideoUrl={asset.downloadUrl || asset.download_url || asset.originalUrl || asset.original_url || asset.videoUrl}
        prompt={asset.prompt}
        model={asset.model}
        ratio={asset.ratio}
        resolution={asset.resolution}
        duration={asset.duration}
        refMode={asset.refMode}
        refModeLabel={asset.refModeLabel}
        firstFrame={asset.firstFrame}
        lastFrame={asset.lastFrame}
        sound={asset.sound}
        createdAt={asset.createdAt}
        deletedAt={asset.deletedAt}
        onDownload={onDownload}
        refImages={asset.refImages || []}
        onClose={onClose}
        onDelete={onDelete}
        favorited={starred}
        onFavorite={onFavorite}
        historyMode={historyMode}
        onAddToCanvas={onAddToCanvas}
        showFavorite={showFavorite}
        showDownload={showDownload}
        showDelete={showDelete}
        showEditActions={showEditActions}
        deleteTitle={deleteTitle}
        deleteDescription={deleteDescription}
        deleteConfirmText={deleteConfirmText}
      />
    );
  }

  if (asset.type === 'image') {
    return (
      <ImageDetailModal visualMedia
        onGenerateImage={onGenerateImage}
        imageId={asset.backendId || asset.id}
        onBasicEdit={onBasicEdit}
        card={{
          imageUrl: asset.imageUrl || url,
          originalUrl: asset.originalUrl || asset.original_url,
          creationAssetId: asset.creationAssetId || asset.backendId,
          prompt: asset.input_prompt ?? asset.prompt,
          model: asset.model,
          ratio: asset.ratio,
          resolution: asset.resolution,
          refImages: asset.refImages,
          createdAt: asset.createdAt,
          deletedAt: asset.deletedAt,
        }}
        onClose={onClose}
        onDownload={onDownload}
        onDelete={onDelete}
        favorited={starred}
        onToggleFavorite={onFavorite}
        onCreateImage={onCreateImage}
        historyMode={historyMode}
        onAddToCanvas={onAddToCanvas}
        showFavorite={showFavorite}
        showDownload={showDownload}
        showDelete={showDelete}
        showEditActions={showEditActions}
        deleteTitle={deleteTitle}
        deleteDescription={deleteDescription}
        deleteConfirmText={deleteConfirmText}
      />
    );
  }

  return null;
}
