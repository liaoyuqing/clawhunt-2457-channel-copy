import type { ChannelState, TaskSnapshot } from './types';

export const POLL_INTERVAL_MS = 2000;
export const POLL_MAX_ATTEMPTS = 30;

export type PollStopReason = 'finished' | 'max_attempts' | 'aborted' | 'error';

export interface PollResult {
  attempts: number;
  stopReason: PollStopReason;
  snapshot: TaskSnapshot | null;
  error?: string;
}

export interface PollOptions {
  taskId: string;
  /** 第二个参数是本轮是第几次轮询（从 1 开始），mock 用它模拟不同渠道的完成先后。 */
  getSnapshot: (taskId: string, attempt: number) => Promise<TaskSnapshot>;
  onUpdate: (snapshot: TaskSnapshot) => void;
  intervalMs?: number;
  maxAttempts?: number;
  sleep?: (ms: number) => Promise<void>;
  shouldStop?: () => boolean;
  onError?: (message: string) => void;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** 所有渠道都不再是 pending，才算这一轮任务结束。 */
export function allSettled(channels: ChannelState[]): boolean {
  return channels.length > 0 && channels.every((c) => c.status !== 'pending');
}

/**
 * 按父任务轮询：每 intervalMs（默认 2000）发一次请求，最多 maxAttempts（默认 30）次，
 * 第 31 次不再发请求。各渠道状态由服务端各自返回，前端只做合并展示，
 * 因此部分渠道失败不影响其余渠道继续轮询。
 */
export async function pollChannels(options: PollOptions): Promise<PollResult> {
  const {
    taskId,
    getSnapshot,
    onUpdate,
    intervalMs = POLL_INTERVAL_MS,
    maxAttempts = POLL_MAX_ATTEMPTS,
    sleep = defaultSleep,
    shouldStop,
    onError,
  } = options;

  let attempts = 0;
  let latest: TaskSnapshot | null = null;

  while (attempts < maxAttempts) {
    if (shouldStop && shouldStop()) {
      return { attempts, stopReason: 'aborted', snapshot: latest };
    }
    await sleep(intervalMs);
    attempts += 1;
    try {
      latest = await getSnapshot(taskId, attempts);
    } catch (error) {
      onUpdate({
        task_id: taskId,
        status: 'running',
        channels: latest?.channels ?? [],
        attempt: attempts,
        max_attempts: maxAttempts,
      });
      const message = error instanceof Error ? error.message : '轮询请求失败';
      if (onError) {
        onError(message);
      }
      return { attempts, stopReason: 'error', snapshot: latest, error: message };
    }
    onUpdate(latest);
    if (latest.status === 'finished' || allSettled(latest.channels)) {
      return { attempts, stopReason: 'finished', snapshot: latest };
    }
  }

  return { attempts, stopReason: 'max_attempts', snapshot: latest };
}

/**
 * 合并服务端快照：服务端只返回有变化的渠道时，用本地既有状态补齐，
 * 保证结果区不会因为一次空响应把已有卡片清掉。
 */
export function mergeSnapshot(previous: ChannelState[], incoming: ChannelState[]): ChannelState[] {
  if (incoming.length === 0) {
    return previous;
  }
  const byKey = new Map<string, ChannelState>();
  previous.forEach((state) => byKey.set(state.channel, state));
  incoming.forEach((state) => byKey.set(state.channel, state));
  return Array.from(byKey.values());
}
