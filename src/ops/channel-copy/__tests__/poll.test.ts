import { describe, expect, it, vi } from 'vitest';
import { POLL_INTERVAL_MS, POLL_MAX_ATTEMPTS, allSettled, mergeSnapshot, pollChannels } from '../poll';
import type { ChannelState, TaskSnapshot } from '../types';

function snapshot(attempt: number, channels: ChannelState[]): TaskSnapshot {
  const finished = channels.every((c) => c.status !== 'pending');
  return { task_id: 'task-0001-formal', status: finished ? 'finished' : 'running', channels, attempt };
}

const noSleep = () => Promise.resolve();

describe('轮询节奏与次数上限', () => {
  it('每 2 秒一次、最多 30 次，第 31 次不再发请求', async () => {
    const getSnapshot = vi.fn(async (_taskId: string, attempt: number) => snapshot(attempt, [{ channel: 'sms', status: 'pending' }]));
    const updates: number[] = [];

    const result = await pollChannels({
      taskId: 'task-0001-formal',
      getSnapshot,
      onUpdate: (snap) => updates.push(snap.attempt ?? 0),
      sleep: noSleep,
    });

    expect(POLL_INTERVAL_MS).toBe(2000);
    expect(POLL_MAX_ATTEMPTS).toBe(30);
    expect(getSnapshot).toHaveBeenCalledTimes(30);
    expect(result.attempts).toBe(30);
    expect(result.stopReason).toBe('max_attempts');
    expect(updates).toHaveLength(30);
  });

  it('默认间隔确实是 2000 毫秒（用假定时器验证两次请求之间的等待）', async () => {
    vi.useFakeTimers();
    try {
      const stamps: number[] = [];
      const getSnapshot = vi.fn(async (_taskId: string, attempt: number) => {
        stamps.push(Date.now());
        return snapshot(attempt, [{ channel: 'sms', status: 'pending' }]);
      });

      const running = pollChannels({ taskId: 'task-0001-formal', getSnapshot, onUpdate: () => undefined, maxAttempts: 3 });
      await vi.advanceTimersByTimeAsync(2000);
      await vi.advanceTimersByTimeAsync(2000);
      await vi.advanceTimersByTimeAsync(2000);
      const result = await running;

      expect(stamps).toHaveLength(3);
      expect(stamps[1] - stamps[0]).toBe(2000);
      expect(stamps[2] - stamps[1]).toBe(2000);
      expect(result.stopReason).toBe('max_attempts');
    } finally {
      vi.useRealTimers();
    }
  });

  it('所有渠道不再是 pending 时提前结束', async () => {
    const getSnapshot = vi.fn(async (_taskId: string, attempt: number) =>
      snapshot(attempt, [
        { channel: 'wechat_moments', status: 'done' },
        { channel: 'sms', status: 'done' },
      ]),
    );
    const result = await pollChannels({ taskId: 'task-0001-formal', getSnapshot, onUpdate: () => undefined, sleep: noSleep });
    expect(result.attempts).toBe(1);
    expect(result.stopReason).toBe('finished');
  });

  it('部分渠道失败不影响其余渠道继续轮询到结束', async () => {
    const sequence: ChannelState[][] = [
      [{ channel: 'wechat_moments', status: 'done' }, { channel: 'xiaohongshu', status: 'pending' }],
      [{ channel: 'wechat_moments', status: 'done' }, { channel: 'xiaohongshu', status: 'failed', reason: '上游内容检查未通过' }],
    ];
    let call = 0;
    const getSnapshot = vi.fn(async () => {
      const channels = sequence[Math.min(call, sequence.length - 1)];
      call += 1;
      return snapshot(call, channels);
    });

    const seen: ChannelState[][] = [];
    const result = await pollChannels({
      taskId: 'task-0001-formal',
      getSnapshot,
      onUpdate: (snap) => seen.push(snap.channels),
      sleep: noSleep,
    });

    expect(getSnapshot).toHaveBeenCalledTimes(2);
    expect(result.stopReason).toBe('finished');
    expect(seen[1].find((c) => c.channel === 'xiaohongshu')?.status).toBe('failed');
    expect(seen[1].find((c) => c.channel === 'wechat_moments')?.status).toBe('done');
  });

  it('轮询请求报错时停下并回传错误信息', async () => {
    const onError = vi.fn();
    const result = await pollChannels({
      taskId: 'task-0001-formal',
      getSnapshot: async () => {
        throw new Error('网关超时');
      },
      onUpdate: () => undefined,
      onError,
      sleep: noSleep,
    });
    expect(result.stopReason).toBe('error');
    expect(result.error).toBe('网关超时');
    expect(onError).toHaveBeenCalledWith('网关超时');
  });

  it('外部中止后不再继续发请求', async () => {
    let stopped = false;
    const getSnapshot = vi.fn(async (_taskId: string, attempt: number) => {
      stopped = true;
      return snapshot(attempt, [{ channel: 'sms', status: 'pending' }]);
    });
    const result = await pollChannels({
      taskId: 'task-0001-formal',
      getSnapshot,
      onUpdate: () => undefined,
      shouldStop: () => stopped,
      sleep: noSleep,
    });
    expect(result.stopReason).toBe('aborted');
    expect(getSnapshot).toHaveBeenCalledTimes(1);
  });
});

describe('allSettled 与 mergeSnapshot', () => {
  it('空数组不算结束，仍有 pending 也不算结束', () => {
    expect(allSettled([])).toBe(false);
    expect(allSettled([{ channel: 'sms', status: 'pending' }])).toBe(false);
    expect(allSettled([{ channel: 'sms', status: 'done' }, { channel: 'notify', status: 'failed' }])).toBe(true);
  });

  it('增量快照不会覆盖掉本地已完成的渠道', () => {
    const previous: ChannelState[] = [
      { channel: 'wechat_moments', status: 'done' },
      { channel: 'sms', status: 'pending' },
    ];
    const merged = mergeSnapshot(previous, [{ channel: 'sms', status: 'done' }]);
    expect(merged).toHaveLength(2);
    expect(merged.find((c) => c.channel === 'wechat_moments')?.status).toBe('done');
    expect(merged.find((c) => c.channel === 'sms')?.status).toBe('done');
  });
});
