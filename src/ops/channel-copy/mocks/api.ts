import { DRAFT_SEEDS, FAILED_CHANNEL_REASON, MOCK_ACTIVITIES } from './data';
import type { ChannelDraft, ChannelKey, ChannelState, GenerateForm, TaskSnapshot } from '../types';

/**
 * 本单所有接口都是 mock：与真实后端的对接点只有 baseUrl 与字段映射两处，
 * 见 README「与 S5-GW 的对接点」。这里用内存脚本模拟父任务轮询，
 * 不联网、不读环境变量、不落任何真实数据。
 */

export type Scenario = 'normal' | 'partial';

export interface GenerateResult {
  task_id: string;
  channels: ChannelKey[];
}

let scenario: Scenario = 'normal';
let taskCounter = 0;

export function setScenario(next: Scenario): void {
  scenario = next;
}

export function currentScenario(): Scenario {
  return scenario;
}

export function resetMock(): void {
  scenario = 'normal';
  taskCounter = 0;
}

function draftFor(channel: ChannelKey): ChannelDraft {
  const seed = DRAFT_SEEDS.find((d) => d.channel === channel);
  if (!seed) {
    throw new Error('no draft seed for ' + channel);
  }
  return {
    channel: seed.channel,
    title: seed.title,
    body: seed.body,
    status: seed.status,
    issues: seed.issues.map((issue) => ({ ...issue })),
  };
}

function pendingState(channel: ChannelKey): ChannelState {
  return { channel, status: 'pending' };
}

function doneState(channel: ChannelKey): ChannelState {
  return { channel, status: 'done', draft: draftFor(channel) };
}

function failedState(channel: ChannelKey): ChannelState {
  return {
    channel,
    status: 'failed',
    reason: FAILED_CHANNEL_REASON,
    failureCode: 'GATEWAY_CONTENT_CHECK',
  };
}

/** 每个渠道在第几次轮询后完成：让进度不是齐步走。 */
const DONE_AT: Record<string, number> = {
  wechat_moments: 1,
  wechat_group: 2,
  xiaohongshu: 3,
  sms: 2,
  notify: 2,
};

export function createTask(form: GenerateForm): GenerateResult {
  taskCounter += 1;
  const taskId = 'task-' + String(taskCounter).padStart(4, '0') + '-' + form.tone;
  return { task_id: taskId, channels: [...form.channels] };
}

export function buildTaskSnapshot(taskId: string, channels: ChannelKey[], attempt: number): TaskSnapshot {
  const states: ChannelState[] = channels.map((channel) => {
    const doneAt = DONE_AT[channel] ?? 2;
    if (attempt < doneAt) {
      return pendingState(channel);
    }
    if (scenario === 'partial' && channel === 'xiaohongshu') {
      return failedState(channel);
    }
    return doneState(channel);
  });
  const finished = states.every((s) => s.status !== 'pending');
  return {
    task_id: taskId,
    status: finished ? 'finished' : 'running',
    channels: states,
    attempt,
    max_attempts: 30,
  };
}

/** 模拟网络往返，便于看到加载态。 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function getTaskSnapshot(taskId: string, channels: ChannelKey[], attempt: number): Promise<TaskSnapshot> {
  await delay(220);
  const parts = taskId.split('-');
  const id = parts.slice(0, 3).join('-');
  return buildTaskSnapshot(id, channels, attempt);
}

export async function requestCopy(channel: ChannelKey): Promise<boolean> {
  await delay(120);
  void channel;
  return true;
}

const REWRITE_SUFFIX: Record<string, string> = {
  formal: '（已改为正式语气，去掉口语化表达）',
  casual: '（已改为轻松语气，句子更短）',
  shorter: '（已缩短，保留时间地点与报名方式）',
  longer: '（已扩写，补充了交通与停车信息）',
};

export async function rewriteDraft(channel: ChannelKey, kind: string): Promise<ChannelDraft> {
  await delay(400);
  const draft = draftFor(channel);
  const suffix = REWRITE_SUFFIX[kind] ?? '';
  return {
    ...draft,
    body: draft.body + suffix,
    status: 'pending_review',
    issues: draft.issues.filter((issue) => kind !== 'shorter' || issue.level === 'warn'),
  };
}

export async function submitForReview(channel: ChannelKey): Promise<ChannelDraft> {
  await delay(500);
  const draft = draftFor(channel);
  return { ...draft, status: 'effective', issues: draft.issues };
}

export { MOCK_ACTIVITIES };
