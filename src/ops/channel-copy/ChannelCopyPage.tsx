import { useMemo, useRef, useState } from 'react';
import { Button, Card, Checkbox, MessagePlugin, Radio, RadioGroup, Select, Form, Input, Tag, Space } from 'tdesign-react';
import {
  CONTENT_CHANNELS,
  DRAFT_BANNER,
  NOTIFY_CHANNEL,
  NOTIFY_TYPES,
  SELLING_POINT_LIMIT,
  TONES,
  channelName,
  channelSpec,
} from './channels';
import { blockReason, canCopy, canGenerate, overLimitSellingPoints } from './can';
import { limitText, limitView } from './limit';
import { POLL_MAX_ATTEMPTS, mergeSnapshot, pollChannels } from './poll';
import { ResultCard } from './ResultCard';
import {
  MOCK_ACTIVITIES,
  createTask,
  getTaskSnapshot,
  requestCopy,
  resetMock,
  rewriteDraft,
  setScenario,
  submitForReview,
  type Scenario,
} from './mocks/api';
import type { ChannelDraft, ChannelKey, ChannelState, GenerateForm, RewriteKind } from './types';

const EMPTY_FORM: GenerateForm = {
  source: 'activity',
  activityId: null,
  manualTopic: '',
  sellingPoints: ['', '', ''],
  tone: 'formal',
  channels: ['wechat_moments'],
  notifyType: null,
};

export interface ChannelCopyPageProps {
  /** 测试与截图脚本用它直接把 mock 切到部分失败场景。 */
  initialScenario?: Scenario;
  /** 单测里替换成同步实现，避免等待真实 2 秒间隔。 */
  pollIntervalMs?: number;
  writeClipboard?: (text: string) => Promise<void>;
}

type Phase = 'input' | 'running' | 'result';

export function ChannelCopyPage({ initialScenario = 'normal', pollIntervalMs, writeClipboard }: ChannelCopyPageProps) {
  const [form, setForm] = useState<GenerateForm>(EMPTY_FORM);
  const [phase, setPhase] = useState<Phase>('input');
  const [channels, setChannels] = useState<ChannelState[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const abortRef = useRef(false);
  const taskRef = useRef<{ task_id: string; channels: ChannelKey[] } | null>(null);

  const reason = blockReason(form);
  const generatable = canGenerate(form);
  const overPoints = overLimitSellingPoints(form);
  const hasNotify = form.channels.includes('notify');

  const summary = useMemo(() => {
    if (channels.length === 0) {
      return null;
    }
    const done = channels.filter((c) => c.status === 'done').length;
    const failed = channels.filter((c) => c.status === 'failed').length;
    return { done, failed, total: channels.length };
  }, [channels]);

  function patchForm(patch: Partial<GenerateForm>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  function toggleChannel(key: ChannelKey, checked: boolean) {
    setForm((prev) => {
      const next = checked ? [...prev.channels, key] : prev.channels.filter((c) => c !== key);
      const unique = Array.from(new Set(next));
      return { ...prev, channels: unique, notifyType: unique.includes('notify') ? prev.notifyType : null };
    });
  }

  function setSellingPoint(index: number, text: string) {
    setForm((prev) => {
      const points = [...prev.sellingPoints];
      points[index] = text;
      return { ...prev, sellingPoints: points };
    });
  }

  async function handleGenerate() {
    if (!generatable) {
      setNotice(reason);
      return;
    }
    resetMock();
    setScenario(initialScenario);
    abortRef.current = false;
    setNotice(null);
    setPhase('running');
    const task = createTask(form);
    taskRef.current = task;
    setAttempt(0);
    setChannels(task.channels.map((channel) => ({ channel, status: 'pending' as const })));

    const result = await pollChannels({
      taskId: task.task_id,
      intervalMs: pollIntervalMs,
      getSnapshot: (taskId, attemptNo) => getTaskSnapshot(taskId, task.channels, attemptNo),
      onUpdate: (snapshot) => {
        setAttempt(snapshot.attempt ?? 0);
        setChannels((prev) => mergeSnapshot(prev, snapshot.channels));
      },
      shouldStop: () => abortRef.current,
    });

    setPhase('result');
    if (result.stopReason === 'max_attempts') {
      setNotice('已轮询 ' + POLL_MAX_ATTEMPTS + ' 次仍未完成，请稍后在任务中心查看');
    } else if (result.stopReason === 'error') {
      setNotice('轮询失败：' + (result.error ?? '未知错误'));
    }
  }

  async function handleRewrite(channel: ChannelKey, kind: RewriteKind) {
    const next = await rewriteDraft(channel, kind);
    setChannels((prev) =>
      prev.map((state) => (state.channel === channel ? { ...state, status: 'done', draft: next } : state)),
    );
    MessagePlugin.success(channelName(channel) + '：已按「' + kind + '」改写，需重新复核');
  }

  async function handleReview(channel: ChannelKey) {
    const next: ChannelDraft = await submitForReview(channel);
    setChannels((prev) =>
      prev.map((state) => (state.channel === channel ? { ...state, status: 'done', draft: next } : state)),
    );
  }

  async function handleCopy(channel: ChannelKey, text: string) {
    await requestCopy(channel);
    void text;
  }

  function resetAll() {
    abortRef.current = true;
    setForm(EMPTY_FORM);
    setChannels([]);
    setAttempt(0);
    setPhase('input');
    setNotice(null);
    taskRef.current = null;
  }

  const copyableCount = channels.filter((c) => c.status === 'done' && c.draft && canCopy(c.draft)).length;

  return (
    <div className="cc-page">
      <div
        className="cc-banner"
        data-testid="draft-banner"
        role="status"
        style={{ position: 'sticky', top: 0, zIndex: 20 }}
      >
        <span className="cc-banner__dot" aria-hidden="true" />
        {DRAFT_BANNER}
      </div>

      <header className="cc-page__head">
        <div>
          <h1 className="cc-page__title">渠道文案面板</h1>
          <p className="cc-page__sub">一次生成多平台草稿，先过检查器与复核，再决定是否使用。</p>
        </div>
        <Space>
          {phase === 'result' ? (
            <Button tag="button" variant="outline" data-testid="reset" onClick={resetAll}>
              重新填写
            </Button>
          ) : null}
          <Button tag="button" theme="primary" data-testid="generate" disabled={!generatable} onClick={handleGenerate}>
            {phase === 'running' ? '生成中…' : '生成草稿'}
          </Button>
        </Space>
      </header>

      {notice ? (
        <div className="cc-notice" data-testid="notice" role="alert">
          {notice}
        </div>
      ) : null}

      <div className="cc-layout">
        <Card className="cc-form" bordered data-testid="input-panel">
          <Form labelWidth={96} labelAlign="top">
            <Form.FormItem label="内容来源">
              <RadioGroup
                value={form.source}
                onChange={(value) => patchForm({ source: value as GenerateForm['source'] })}
                data-testid="source-radio"
              >
                <Radio value="activity">选择活动</Radio>
                <Radio value="manual">手动填写</Radio>
              </RadioGroup>
            </Form.FormItem>

            {form.source === 'activity' ? (
              <Form.FormItem label="活动">
                <div data-testid="activity-select" className="cc-select-wrap">
                  <Select
                    placeholder="选择一个活动"
                    value={form.activityId ?? undefined}
                    options={MOCK_ACTIVITIES.map((a) => ({ value: a.id, label: a.name + '（' + a.date + '）' }))}
                    onChange={(value) => patchForm({ activityId: (value as string) ?? null })}
                    inputProps={{ 'data-testid': 'activity-select-input', 'aria-label': '选择活动' } as never}
                  />
                </div>
              </Form.FormItem>
            ) : (
              <Form.FormItem label="活动主题">
                <Input
                  placeholder="例如：十二月会员资源对接会"
                  value={form.manualTopic}
                  onChange={(value) => patchForm({ manualTopic: String(value) })}
                  data-testid="manual-topic"
                />
              </Form.FormItem>
            )}

            <Form.FormItem label="卖点（每条 50 字以内）">
              <div className="cc-points">
                {form.sellingPoints.map((point, index) => {
                  const view = limitView(point, SELLING_POINT_LIMIT);
                  const over = overPoints.includes(index);
                  return (
                    <div className={'cc-point' + (over ? ' limit-over' : '')} key={'point-' + index}>
                      <Input
                        placeholder={'卖点 ' + (index + 1)}
                        value={point}
                        onChange={(value) => setSellingPoint(index, String(value))}
                        data-testid={'point-' + index}
                      />
                      <span
                        className={'cc-point__count' + (over ? ' limit-over' : '')}
                        data-testid={'point-count-' + index}
                        data-over={over ? 'true' : 'false'}
                      >
                        {limitText(view)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Form.FormItem>

            <Form.FormItem label="语气">
              <RadioGroup
                value={form.tone}
                onChange={(value) => patchForm({ tone: value as GenerateForm['tone'] })}
                data-testid="tone-radio"
              >
                {TONES.map((tone) => (
                  <Radio key={tone.value} value={tone.value}>
                    {tone.label}
                  </Radio>
                ))}
              </RadioGroup>
            </Form.FormItem>

            <Form.FormItem label="投放渠道">
              <div className="cc-channels" data-testid="channel-checkboxes">
                {CONTENT_CHANNELS.map((spec) => (
                  <Checkbox
                    key={spec.key}
                    checked={form.channels.includes(spec.key)}
                    onChange={(checked) => toggleChannel(spec.key, Boolean(checked))}
                    data-testid={'channel-' + spec.key}
                  >
                    <span className="cc-channel__name">{spec.name}</span>
                    <span className="cc-channel__hint">{spec.hint}</span>
                  </Checkbox>
                ))}
                <Checkbox
                  checked={hasNotify}
                  onChange={(checked) => toggleChannel('notify', Boolean(checked))}
                  data-testid="channel-notify"
                >
                  <span className="cc-channel__name">{NOTIFY_CHANNEL.name}</span>
                  <span className="cc-channel__hint">{NOTIFY_CHANNEL.hint}</span>
                </Checkbox>
              </div>
            </Form.FormItem>

            {hasNotify ? (
              <Form.FormItem label="通知类型" requiredMark>
                <div data-testid="notify-type" className="cc-select-wrap">
                  <Select
                    placeholder="请选择通知类型"
                    value={form.notifyType ?? undefined}
                    options={NOTIFY_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                    onChange={(value) => patchForm({ notifyType: (value as string) ?? null })}
                    inputProps={{ 'data-testid': 'notify-type-input', 'aria-label': '通知类型' } as never}
                    status={form.notifyType ? undefined : 'error'}
                  />
                </div>
                {!form.notifyType ? (
                  <p className="cc-field-error" data-testid="notify-hint">
                    勾选站内通知后必须选择通知类型
                  </p>
                ) : null}
              </Form.FormItem>
            ) : null}
          </Form>

          <div className="cc-form__foot">
            <span className="cc-form__reason" data-testid="block-reason">
              {reason ?? '条件已满足，可以生成'}
            </span>
            <Button tag="button" theme="primary" data-testid="generate-inline" disabled={!generatable} onClick={handleGenerate}>
              生成草稿
            </Button>
          </div>
        </Card>

        <main className="cc-main">
          {summary ? (
            <div className="cc-summary" data-testid="summary">
              <span>共 {summary.total} 个渠道</span>
              <Tag theme="success" variant="light">
                完成 {summary.done}
              </Tag>
              {summary.failed > 0 ? (
                <Tag theme="danger" variant="light" data-testid="summary-failed">
                  失败 {summary.failed}
                </Tag>
              ) : null}
              <span className="cc-summary__attempt">已轮询 {attempt} 次 / 上限 {POLL_MAX_ATTEMPTS}</span>
              <span className="cc-summary__copyable">可复制 {copyableCount} 篇</span>
            </div>
          ) : null}

          {phase === 'input' ? (
            <div className="cc-empty" data-testid="empty-state">
              <p>填写左侧内容后点击「生成草稿」，结果会按渠道逐张出现在这里。</p>
            </div>
          ) : (
            <div className="cc-cards" data-testid="cards">
              {channels.map((state) => (
                <ResultCard
                  key={state.channel}
                  state={state}
                  writeClipboard={writeClipboard}
                  onRewrite={handleRewrite}
                  onReview={handleReview}
                  onCopy={handleCopy}
                />
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export { channelSpec, NOTIFY_TYPES };
