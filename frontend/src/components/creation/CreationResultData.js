/** Pure result projection; independent of input mode, API and Store. */
import { creationImageIdentity, creationVideoIdentity } from './CreationEditResults.js';

export function buildCreationResultCards(generations) {
  return [...generations].reverse().flatMap((gen) =>
    gen.cards.map((card, i) => ({
      ...card,
      key: `${gen.id}-${i}`,
      genId: gen.id,
      cardIndex: i,
      edit_type: gen.edit_type || card.edit_type,
      edit_mode: gen.edit_mode || card.edit_mode,
      source_asset_id: gen.source_asset_id || card.source_asset_id,
      metadata_json: gen.metadata_json || card.metadata_json,
      start_time: gen.start_time,
      end_time: gen.end_time,
      scale: gen.scale,
      flipDirection: gen.flipDirection,
      prompt: gen.prompt,
      promptHTML: gen.promptHTML || '',
      model: gen.model,
      modelId: gen.modelId || card.modelId,
      voiceName: gen.voiceName,
      voiceId: gen.voiceId || '',
      voiceSource: gen.voiceSource,
      speed: gen.speed,
      pitch: gen.pitch,
      volume: gen.volume,
      advancedEnabled: gen.advancedEnabled,
      ratio: gen.ratio,
      resolution: gen.resolution,
      duration: gen.duration,
      posterUrl: card.posterUrl || gen.posterUrl,
      refImages: gen.refImages,
      refVideos: gen.refVideos,
      refAudios: gen.refAudios,
      refMode: gen.refMode,
      refModeLabel: gen.refModeLabel,
      firstFrameUrl: gen.firstFrameUrl,
      lastFrameUrl: gen.lastFrameUrl,
      createdAt: gen.createdAt,
      _needsDetail: gen._needsDetail,
      backendId: card.type === 'image' ? creationImageIdentity(card) || gen.backendId
        : card.type === 'video' ? creationVideoIdentity(card, gen) : gen.backendId,
    }))
  );
}
