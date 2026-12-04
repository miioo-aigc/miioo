import { filenameFromPrompt, audioFilenameFromPrompt } from '../../utils/creationFilename.js';

/** Prefer the returned file format, retaining legacy defaults for unknown MIME types. */
export function conversationDownloadFilename(blob, card) {
  const type = (blob.type || '').split(';')[0].toLowerCase();
  const extensions = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp',
    'video/mp4': 'mp4', 'video/webm': 'webm', 'audio/mpeg': 'mp3',
    'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a' };
  const extension = extensions[type] || (card.type === 'video' ? 'mp4' : card.type === 'audio' ? 'mp3' : 'png');
  return card.type === 'audio' ? audioFilenameFromPrompt(card.prompt, extension) : filenameFromPrompt(card.prompt, extension);
}
