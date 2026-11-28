import { useState } from 'react';
import { Button, Dropdown, Tag, Tooltip, MessagePlugin } from 'tdesign-react';
import { CHANNELS, COPY_BLOCK_REASON, REWRITE_ACTIONS, channelSpec } from './channels';
import { DRAFT_STATUS_LABEL, canCopy } from './can';
import { limitText, limitView } from './limit';
import type { ChannelDraft, ChannelState, RewriteKind } from './types';

export interface ResultCardProps {
  state: ChannelState;
  onRewrite?: (channel: ChannelState['channel'], kind: RewriteKind) => void;
  onReview?: (channel: ChannelState['channel']) => void;
  onCopy?: (channel: ChannelState['channel'], text: string) => void;
  /** 注入剪贴板实现，默认走 navigator.clipboard；组件测试里替换为 spy。 */
  writeClipboard?: (text: string) => Promise<void>;
}

const STATUS_TAG_THEME: Record<NonNullable<ChannelDraft['status']>, 'default' | 'primary' | 'success' | 'danger'> = {
  pending_review: 'default',
  reviewing: 'primary',
  effective: 'success',
  rejected: 'danger',
};

/**
 * 默认剪贴板实现：优先用异步剪贴板 API，浏览器未授权（或非安全上下文）时
 * 退回选中文本 + execCommand 的老办法，两者都失败才抛出，由调用方提示。
 */
async function defaultWriteClipboard(text: string): Promise<void> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // 落到下面的兜底实现
    }
  }
  const holder = document.createElement('textarea');
  holder.value = text;
  holder.setAttribute('readonly', 'readonly');
  holder.style.position = 'fixed';
  holder.style.opacity = '0';
  document.body.appendChild(holder);
  holder.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(holder);
  if (!ok) {
    throw new Error('clipboard unavailable');
  }
}

/** 失败卡片：只显示中文原因，不展示半成品正文。 */
function FailedCard({ state }: { state: ChannelState }) {
  const spec = channelSpec(state.channel);
  return (
    <section className="cc-card cc-card--failed" data-testid={'card-' + state.channel} data-channel={state.channel}>
      <header className="cc-card__head">
        <h3 className="cc-card__title">{spec.name}</h3>
        <Tag theme="danger" variant="light" data-testid={'tag-' + state.channel}>
          生成失败
        </Tag>
      </header>
      <p className="cc-card__reason" data-testid={'reason-' + state.channel} role="alert">
        {state.reason ?? '未知原因，请联系管理员'}
      </p>
      <p className="cc-card__hint">该渠道可单独重试，不影响其他渠道的结果。</p>
    </section>
  );
}

function LimitRow({ label, text, limit, testId }: { label: string; text: string; limit: number; testId: string }) {
  const view = limitView(text, limit);
  return (
    <div className={'cc-limit' + (view.over ? ' limit-over' : '')} data-testid={testId} data-over={view.over ? 'true' : 'false'}>
      <span className="cc-limit__label">{label}</span>
      <span className="cc-limit__value">
        {limitText(view)}
        {view.over ? <span className="cc-limit__flag">超限</span> : null}
      </span>
    </div>
  );
}

export function ResultCard({ state, onRewrite, onReview, onCopy, writeClipboard = defaultWriteClipboard }: ResultCardProps) {
  const [copied, setCopied] = useState(false);

  if (state.status === 'pending') {
    const spec = channelSpec(state.channel);
    return (
      <section className="cc-card cc-card--pending" data-testid={'card-' + state.channel} data-channel={state.channel}>
        <header className="cc-card__head">
          <h3 className="cc-card__title">{spec.name}</h3>
          <Tag theme="default" variant="light">
            生成中
          </Tag>
        </header>
        <div className="cc-card__skeleton" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <p className="cc-card__hint" data-testid={'pending-' + state.channel}>
          正在生成，每 2 秒刷新一次
        </p>
      </section>
    );
  }

  if (state.status === 'failed' || !state.draft) {
    return <FailedCard state={state} />;
  }

  const draft = state.draft;
  const spec = channelSpec(state.channel);
  const copyEnabled = canCopy(draft);

  async function handleCopy() {
    if (!copyEnabled) {
      return;
    }
    try {
      await writeClipboard(draft.body);
      setCopied(true);
      MessagePlugin.success('正文已复制');
      if (onCopy) {
        onCopy(state.channel, draft.body);
      }
    } catch {
      MessagePlugin.error('浏览器拒绝了剪贴板访问，请手动选中正文复制');
    }
  }

  return (
    <section className="cc-card" data-testid={'card-' + state.channel} data-channel={state.channel}>
      <header className="cc-card__head">
        <h3 className="cc-card__title">{spec.name}</h3>
        <Tag theme={STATUS_TAG_THEME[draft.status]} variant="light" data-testid={'status-' + state.channel}>
          {DRAFT_STATUS_LABEL[draft.status]}
        </Tag>
      </header>

      <div className="cc-card__preview" data-testid={'body-' + state.channel}>
        <p className="cc-card__body">{draft.body}</p>
      </div>

      <div className="cc-limits" data-testid={'limits-' + state.channel}>
        <LimitRow label="标题" text={draft.title} limit={spec.titleLimit} testId={'limit-title-' + state.channel} />
        <LimitRow label="正文" text={draft.body} limit={spec.bodyLimit} testId={'limit-body-' + state.channel} />
      </div>

      <div className="cc-issues" data-testid={'issues-' + state.channel}>
        {draft.issues.length === 0 ? (
          <p className="cc-issues__empty">检查器未发现问题</p>
        ) : (
          <ul className="cc-issues__list">
            {draft.issues.map((issue) => (
              <li
                key={issue.code}
                className={'cc-issue cc-issue--' + issue.level}
                data-level={issue.level}
                data-testid={'issue-' + state.channel + '-' + issue.code}
              >
                <span className="cc-issue__badge">{issue.level === 'error' ? '错误' : '提醒'}</span>
                <span className="cc-issue__text">{issue.message}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <footer className="cc-card__actions">
        <Dropdown
          trigger="click"
          options={REWRITE_ACTIONS.map((action) => ({ value: action.kind, content: action.label }))}
          onClick={(data) => {
            if (onRewrite) {
              onRewrite(state.channel, data.value as RewriteKind);
            }
          }}
        >
          <Button tag="button" variant="outline" size="small" data-testid={'rewrite-' + state.channel}>
            改写
          </Button>
        </Dropdown>
        <Button
          tag="button"
          variant="outline"
          size="small"
          data-testid={'review-' + state.channel}
          onClick={() => {
            if (onReview) {
              onReview(state.channel);
            }
          }}
        >
          去复核
        </Button>
        <Tooltip content={copyEnabled ? '复制当前正文' : COPY_BLOCK_REASON} placement="top">
          <span className="cc-copy-wrap">
            <Button
              tag="button"
              theme="primary"
              size="small"
              disabled={!copyEnabled}
              title={copyEnabled ? undefined : COPY_BLOCK_REASON}
              data-testid={'copy-' + state.channel}
              onClick={handleCopy}
            >
              {copied ? '已复制' : '复制正文'}
            </Button>
          </span>
        </Tooltip>
        {!copyEnabled ? (
          <span className="cc-copy-hint" data-testid={'copy-hint-' + state.channel}>
            {COPY_BLOCK_REASON}
          </span>
        ) : null}
      </footer>
    </section>
  );
}

export { CHANNELS };
