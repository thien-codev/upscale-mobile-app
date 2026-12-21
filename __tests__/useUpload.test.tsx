import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {ApiError} from '../src/api';
import {useUpload} from '../src/features/useUpload';
import {uploadJobOnce} from '../src/upload/uploadJob';

jest.mock('../src/upload/uploadJob', () => ({
  ...jest.requireActual('../src/upload/uploadJob'),
  uploadJobOnce: jest.fn(),
}));

const media = {uri: 'file:///a.jpg', name: 'a.jpg', mimeType: 'image/jpeg', kind: 'image' as const, sizeBytes: 1000};
const settings = {scale: 2, denoise: 0, sharpening: 0, faceEnhance: false, outputFormat: 'png'} as never;

test('a server refusal for credits is kept as an error with its code, so Enhance can offer Add credits', async () => {
  (uploadJobOnce as jest.Mock).mockRejectedValue(new ApiError('client', 'x', {status: 402, code: 'insufficient_credits'}));
  let api!: ReturnType<typeof useUpload>;
  const C = () => {
    api = useUpload();
    return null;
  };
  await ReactTestRenderer.act(async () => {
    ReactTestRenderer.create(<C />);
  });
  let job: unknown = 'unset';
  await ReactTestRenderer.act(async () => {
    job = await api.start(media, settings);
  });
  expect(job).toBeNull();
  expect(api.state).toMatchObject({phase: 'error', code: 'insufficient_credits'});
  expect((api.state as {message: string}).message).toContain('enough credits');
  await ReactTestRenderer.act(async () => api.reset());
  expect(api.state.phase).toBe('idle');
});
