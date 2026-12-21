import {ApiError, type ProcessingJob} from '../src/api';
import {estimateCredits, formatCredits, walletBalance} from '../src/features/credits';
import {formatDuration, isTerminal, jobPhase, pollIntervalMs} from '../src/features/jobStatus';
import {extractTransactions} from '../src/features/transactions';
import {LIMITS, validateMedia, type PickedMedia} from '../src/media/limits';
import {uploadWithRetry} from '../src/upload/uploadJob';

const MB = 1024 * 1024;
const img = (o: Partial<PickedMedia> = {}): PickedMedia => ({uri: 'file:///a.jpg', name: 'a.jpg', mimeType: 'image/jpeg', kind: 'image', sizeBytes: 2 * MB, width: 1000, height: 800, ...o});
const vid = (o: Partial<PickedMedia> = {}): PickedMedia => ({uri: 'file:///a.mp4', name: 'a.mp4', mimeType: 'video/mp4', kind: 'video', sizeBytes: 50 * MB, width: 1920, height: 1080, durationSeconds: 30, ...o});

describe('upload limits', () => {
  test('accepts valid files', () => {
    expect(validateMedia(img())).toBeUndefined();
    expect(validateMedia(vid())).toBeUndefined();
    expect(validateMedia(vid({width: 1080, height: 1920}))).toBeUndefined(); // portrait 1080p
  });
  test('rejects oversize, wrong format, long and large-resolution files', () => {
    expect(validateMedia(img({sizeBytes: LIMITS.image.maxBytes + 1}))).toMatch(/25 MB/);
    expect(validateMedia(img({mimeType: 'image/gif'}))).toMatch(/format/);
    expect(validateMedia(img({width: 9000, height: 6000}))).toMatch(/megapixels/);
    expect(validateMedia(vid({sizeBytes: 201 * MB}))).toMatch(/200 MB/);
    expect(validateMedia(vid({durationSeconds: 61}))).toMatch(/60 s/);
    expect(validateMedia(vid({width: 3840, height: 2160}))).toMatch(/1080p/);
    expect(validateMedia(vid({mimeType: 'video/webm'}))).toMatch(/format/);
  });
});

describe('job status', () => {
  test('phases and terminal detection', () => {
    expect(jobPhase('PENDING')).toBe('queued');
    expect(jobPhase('processing')).toBe('processing');
    expect(jobPhase('completed')).toBe('completed');
    expect(jobPhase('mystery')).toBe('unknown');
    expect(isTerminal('failed')).toBe(true);
    expect(isTerminal('canceled')).toBe(true);
    expect(isTerminal('mystery')).toBe(false); // unknown keeps polling
  });
  test('poll interval backs off and is stable between calls', () => {
    expect(pollIntervalMs(0)).toBe(2000);
    expect(pollIntervalMs(29_999)).toBe(2000);
    expect(pollIntervalMs(60_000)).toBe(5000);
    expect(pollIntervalMs(300_000)).toBe(10_000);
    // Must not be random: a changing value restarts react-query's timer on every render.
    expect(pollIntervalMs(1000)).toBe(pollIntervalMs(1000));
  });
  test('formats durations', () => {
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(125)).toBe('2m 05s');
  });
});

describe('credits and transactions parsing', () => {
  test('reads estimate and wallet from plausible shapes', () => {
    expect(estimateCredits({estimated_credits: 12.5})).toBe(12.5);
    expect(estimateCredits({credits: '7'})).toBe(7);
    expect(estimateCredits({nope: 1})).toBeNull();
    expect(walletBalance({balance: 30})).toBe(30);
    expect(walletBalance(null)).toBeNull();
    expect(formatCredits(12)).toBe('12');
    expect(formatCredits(12.55)).toBe('12.6');
  });
  test('extracts transactions from arrays or wrappers', () => {
    const rows = [{id: 1, type: 'purchase', amount: 30, created_at: '2026-01-01T00:00:00Z'}];
    expect(extractTransactions(rows)[0]).toMatchObject({title: 'purchase', amount: 30});
    expect(extractTransactions({transactions: rows})).toHaveLength(1);
    expect(extractTransactions({})).toEqual([]);
  });
});

describe('uploadWithRetry', () => {
  const job = {id: 'j1'} as ProcessingJob;
  const net = () => new ApiError('network', 'down');
  test('retries transient errors with exponential backoff', async () => {
    const attempt = jest.fn().mockRejectedValueOnce(net()).mockRejectedValueOnce(net()).mockResolvedValue(job);
    const sleep = jest.fn().mockResolvedValue(undefined);
    await expect(uploadWithRetry({attempt, sleep})).resolves.toBe(job);
    expect(sleep.mock.calls).toEqual([[1000], [2000]]);
  });
  test('gives up after max attempts and never retries 4xx or cancel', async () => {
    const sleep = jest.fn().mockResolvedValue(undefined);
    const always = jest.fn().mockRejectedValue(net());
    await expect(uploadWithRetry({attempt: always, sleep})).rejects.toMatchObject({kind: 'network'});
    expect(always).toHaveBeenCalledTimes(3);
    const bad = jest.fn().mockRejectedValue(new ApiError('validation', 'x'));
    await expect(uploadWithRetry({attempt: bad, sleep})).rejects.toMatchObject({kind: 'validation'});
    expect(bad).toHaveBeenCalledTimes(1);
    const cancelled = jest.fn().mockRejectedValue(new ApiError('aborted', 'x'));
    await expect(uploadWithRetry({attempt: cancelled, sleep})).rejects.toMatchObject({kind: 'aborted'});
    expect(cancelled).toHaveBeenCalledTimes(1);
  });
  test('returns an already-created job instead of uploading twice', async () => {
    const attempt = jest.fn().mockRejectedValue(new ApiError('timeout', 'slow'));
    const findExisting = jest.fn().mockResolvedValue(job);
    await expect(uploadWithRetry({attempt, findExisting, sleep: jest.fn()})).resolves.toBe(job);
    expect(attempt).toHaveBeenCalledTimes(1);
  });
});

describe('waitForTopUp', () => {
  const {waitForTopUp} = require('../src/features/topUp');
  const sleep = async () => undefined;
  test('resolves with the new balance once it rises', async () => {
    const balances = [10, 10, 110];
    const getBalance = jest.fn(async () => balances.shift() ?? 110);
    await expect(waitForTopUp({startBalance: 10, getBalance, sleep})).resolves.toBe(110);
    expect(getBalance).toHaveBeenCalledTimes(3);
  });
  test('gives up when the balance never rises, and stops when cancelled', async () => {
    const getBalance = jest.fn(async () => 10);
    await expect(waitForTopUp({startBalance: 10, getBalance, sleep, attempts: 3})).resolves.toBeNull();
    expect(getBalance).toHaveBeenCalledTimes(3);
    await expect(waitForTopUp({startBalance: 10, getBalance, sleep, isCancelled: () => true})).resolves.toBeNull();
  });
});
