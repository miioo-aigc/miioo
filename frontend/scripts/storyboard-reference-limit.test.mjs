import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getReferenceOverLimitMessages,
  isReferenceRemoval,
} from '../src/components/creation/CreationFileUtils.js';

const image = (id) => ({ id, name: `${id}.png`, type: 'image/reference' });
const video = (id) => ({ id, name: `${id}.mp4`, type: 'video/mp4' });
const audio = (id) => ({ id, name: `${id}.mp3`, type: 'audio/mpeg' });

test('模型切换后按素材类型提示已超过的新模型上限', () => {
  const files = [
    ...Array.from({ length: 12 }, (_, index) => image(`image-${index}`)),
    ...Array.from({ length: 2 }, (_, index) => video(`video-${index}`)),
    ...Array.from({ length: 2 }, (_, index) => audio(`audio-${index}`)),
  ];

  assert.deepEqual(
    getReferenceOverLimitMessages(files, {
      max_reference_images: 9,
      max_reference_videos: 1,
      max_reference_audios: 1,
    }),
    [
      '参考图数量已达到模型要求上限',
      '参考视频数量已达到模型要求上限',
      '参考音频数量已达到模型要求上限',
    ],
  );
});

test('数量等于模型上限时不误报不匹配', () => {
  const files = [
    ...Array.from({ length: 9 }, (_, index) => image(`image-${index}`)),
    video('video-0'),
    audio('audio-0'),
  ];

  assert.deepEqual(
    getReferenceOverLimitMessages(files, {
      max_reference_images: 9,
      max_reference_videos: 1,
      max_reference_audios: 1,
    }),
    [],
  );
});

test('超限状态下从 12 张删除到 11 张仍被识别为应放行的删除操作', () => {
  const previous = Array.from({ length: 12 }, (_, index) => image(`image-${index}`));
  const next = previous.slice(0, 11);

  assert.equal(isReferenceRemoval(previous, next), true);
  assert.equal(isReferenceRemoval(next, previous), false);
});
