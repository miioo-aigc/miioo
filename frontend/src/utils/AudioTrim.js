/** Encode a selected interval as interleaved PCM16 WAV without changing the source. */
export function encodeAudioTrim(buffer, start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end > buffer.duration || end <= start) throw new Error('请选择有效的截取范围');
  const first = Math.floor(start * buffer.sampleRate);
  const last = Math.min(buffer.length, Math.floor(end * buffer.sampleRate));
  const frames = last - first;
  if (frames < 1) throw new Error('截取范围过短');
  const channels = buffer.numberOfChannels;
  const bytes = new ArrayBuffer(44 + frames * channels * 2);
  const view = new DataView(bytes);
  const word = (offset, value) => [...value].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  word(0, 'RIFF'); view.setUint32(4, bytes.byteLength - 8, true); word(8, 'WAVE'); word(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true); word(36, 'data'); view.setUint32(40, frames * channels * 2, true);
  const samples = Array.from({ length: channels }, (_, i) => buffer.getChannelData(i));
  let offset = 44;
  for (let i = first; i < last; i++) for (let channel = 0; channel < channels; channel++) {
    const value = Math.max(-1, Math.min(1, samples[channel][i]));
    view.setInt16(offset, Math.round(value * (value < 0 ? 32768 : 32767)), true); offset += 2;
  }
  return new Blob([bytes], { type: 'audio/wav' });
}
