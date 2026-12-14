import {
  apiGetProvider,
  apiUpdateProvider,
} from './config.js';

export function apiGetWatermarkSettings(options = {}) {
  return apiGetProvider(options);
}

export function apiUpdateWatermarkSettings({
  expectedRevision,
  defaultImageWatermark,
  defaultVideoWatermark,
  imageWatermark,
  videoWatermark,
}, options = {}) {
  return apiUpdateProvider({
    expectedRevision,
    defaultImageWatermark: defaultImageWatermark ?? imageWatermark,
    defaultVideoWatermark: defaultVideoWatermark ?? videoWatermark,
    signal: options.signal,
  });
}
