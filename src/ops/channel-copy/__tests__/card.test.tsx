import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ResultCard } from '../ResultCard';
import { COPY_BLOCK_REASON } from '../channels';
import type { ChannelDraft, ChannelState } from '../types';

function makeDraft(overrides: Partial<ChannelDraft> = {}): ChannelDraft {
  return {
    channel: 'wechat_moments',
    title: '十一月会员资源对接会｜三十家会员企业现场对接',
    body: '本周四下午两点，空间三层多功能厅，按行业分四组轮转洽谈。',
    status: 'pending_review',
    issues: [],
    ...overrides,
  };
}

function doneState(draft: ChannelDraft): ChannelState {
  return { channel: draft.channel, status: 'done', draft };
}

describe('AC1 部分失败：失败渠道显示中文原因，其他渠道正常展示', () => {
  const failed: ChannelState = {
    channel: 'xiaohongshu',
    status: 'failed',
    reason: '上游内容检查未通过：正文含「最」等极限词，请改写后重试',
    failureCode: 'GATEWAY_CONTENT_CHECK',
  };

  it('失败卡片带 card-failed 类，并把服务端中文原因原样展示', () => {
    render(<ResultCard state={failed} />);
    const card = screen.getByTestId('card-xiaohongshu');
    expect(card).toHaveClass('cc-card--failed');
    expect(card).toHaveAttribute('data-channel', 'xiaohongshu');
    expect(screen.getByTestId('reason-xiaohongshu')).toHaveTextContent(
      '上游内容检查未通过：正文含「最」等极限词，请改写后重试',
    );
    expect(screen.getByTestId('reason-xiaohongshu')).toHaveAttribute('role', 'alert');
    expect(screen.getByTestId('tag-xiaohongshu')).toHaveTextContent('生成失败');
  });

  it('失败卡片不渲染正文预览与复制按钮（避免把半成品当结果）', () => {
    render(<ResultCard state={failed} />);
    expect(screen.queryByTestId('body-xiaohongshu')).not.toBeInTheDocument();
    expect(screen.queryByTestId('copy-xiaohongshu')).not.toBeInTheDocument();
  });

  it('失败渠道没有原因时给出兜底文案，不显示空白', () => {
    render(<ResultCard state={{ channel: 'sms', status: 'failed' }} />);
    expect(screen.getByTestId('reason-sms')).toHaveTextContent('未知原因，请联系管理员');
  });

  it('同一批里失败渠道与成功渠道可以并存，各自渲染互不影响', () => {
    render(
      <div>
        <ResultCard state={failed} />
        <ResultCard state={doneState(makeDraft({ channel: 'wechat_moments' }))} />
        <ResultCard state={doneState(makeDraft({ channel: 'sms', title: '资源对接会报名', body: '本周四 14:00 三层多功能厅' }))} />
      </div>,
    );

    const failedCard = screen.getByTestId('card-xiaohongshu');
    expect(within(failedCard).getByTestId('reason-xiaohongshu')).toBeInTheDocument();

    const okCard = screen.getByTestId('card-wechat_moments');
    expect(within(okCard).getByTestId('body-wechat_moments')).toHaveTextContent('本周四下午两点');
    expect(within(okCard).queryByTestId('reason-wechat_moments')).not.toBeInTheDocument();

    expect(screen.getAllByTestId(/^card-/)).toHaveLength(3);
    expect(screen.queryByTestId('reason-wechat_moments')).not.toBeInTheDocument();
    expect(screen.queryByTestId('reason-sms')).not.toBeInTheDocument();
  });
});

describe('AC2 字数超限字段以红色显示', () => {
  it('超限的标题行带 limit-over 类，未超限的正文行不带', () => {
    render(<ResultCard state={doneState(makeDraft({ title: '字'.repeat(31) }))} />);
    expect(screen.getByTestId('limit-title-wechat_moments')).toHaveClass('limit-over');
    expect(screen.getByTestId('limit-title-wechat_moments')).toHaveAttribute('data-over', 'true');
    expect(screen.getByTestId('limit-body-wechat_moments')).not.toHaveClass('limit-over');
    expect(screen.getByTestId('limit-body-wechat_moments')).toHaveAttribute('data-over', 'false');
  });

  it('超限行展示「实际/上限」与「超限」标记，未超限行只有「实际/上限」', () => {
    render(<ResultCard state={doneState(makeDraft({ title: '字'.repeat(31), body: '短文' }))} />);
    const titleRow = screen.getByTestId('limit-title-wechat_moments');
    expect(titleRow).toHaveTextContent('31/30');
    expect(titleRow).toHaveTextContent('超限');
    const bodyRow = screen.getByTestId('limit-body-wechat_moments');
    expect(bodyRow).toHaveTextContent('2/300');
    expect(bodyRow).not.toHaveTextContent('超限');
  });

  it('多张卡片里 limit-over 节点数量与超限字段数一致（本例 2 处）', () => {
    render(
      <div>
        <ResultCard state={doneState(makeDraft({ channel: 'wechat_moments', title: '字'.repeat(31) }))} />
        <ResultCard state={doneState(makeDraft({ channel: 'sms', title: '报名', body: '字'.repeat(71) }))} />
        <ResultCard state={doneState(makeDraft({ channel: 'wechat_group', title: '正常标题', body: '正常正文' }))} />
      </div>,
    );
    const overNodes = document.querySelectorAll('.limit-over');
    expect(overNodes).toHaveLength(2);
    expect(screen.getByTestId('limit-title-wechat_moments')).toHaveClass('limit-over');
    expect(screen.getByTestId('limit-body-sms')).toHaveClass('limit-over');
    expect(screen.getByTestId('limit-title-sms')).not.toHaveClass('limit-over');
    expect(screen.getByTestId('limit-title-wechat_group')).not.toHaveClass('limit-over');
  });

  it('检查器 error 与 warn 分别带不同类名，供红色 / 黄色区分', () => {
    render(
      <ResultCard
        state={doneState(
          makeDraft({
            issues: [
              { level: 'error', code: 'TITLE_TOO_LONG', field: 'title', message: '标题超过上限' },
              { level: 'warn', code: 'NO_CTA', field: 'body', message: '缺少行动指引' },
            ],
          }),
        )}
      />,
    );
    expect(screen.getByTestId('issue-wechat_moments-TITLE_TOO_LONG')).toHaveClass('cc-issue--error');
    expect(screen.getByTestId('issue-wechat_moments-NO_CTA')).toHaveClass('cc-issue--warn');
    expect(screen.getByTestId('issue-wechat_moments-TITLE_TOO_LONG')).toHaveTextContent('错误');
    expect(screen.getByTestId('issue-wechat_moments-NO_CTA')).toHaveTextContent('提醒');
  });
});

describe('AC3 未生效时「复制正文」按钮禁用', () => {
  it('status=pending_review：按钮 disabled，title 为「复核通过后才能复制使用」', () => {
    render(<ResultCard state={doneState(makeDraft({ status: 'pending_review' }))} />);
    const button = screen.getByTestId('copy-wechat_moments');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', COPY_BLOCK_REASON);
    expect(button).toHaveAttribute('title', '复核通过后才能复制使用');
    expect(screen.getByTestId('copy-hint-wechat_moments')).toHaveTextContent('复核通过后才能复制使用');
  });

  it('status=reviewing / rejected 同样禁用', () => {
    const { rerender } = render(<ResultCard state={doneState(makeDraft({ status: 'reviewing' }))} />);
    expect(screen.getByTestId('copy-wechat_moments')).toBeDisabled();
    rerender(<ResultCard state={doneState(makeDraft({ status: 'rejected' }))} />);
    expect(screen.getByTestId('copy-wechat_moments')).toBeDisabled();
  });

  it('status=effective：按钮可用，点击后剪贴板被调用一次且文案变为「已复制」（成对断言）', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => undefined);
    render(<ResultCard state={doneState(makeDraft({ status: 'effective' }))} writeClipboard={writeText} />);

    const button = screen.getByTestId('copy-wechat_moments');
    expect(button).not.toBeDisabled();
    expect(button).toHaveTextContent('复制正文');
    expect(screen.queryByTestId('copy-hint-wechat_moments')).not.toBeInTheDocument();

    await user.click(button);

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith('本周四下午两点，空间三层多功能厅，按行业分四组轮转洽谈。');
    expect(await screen.findByText('已复制')).toBeInTheDocument();
  });

  it('未生效时点击按钮不会触发剪贴板（禁用是真的禁用，不只是样式）', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async () => undefined);
    render(<ResultCard state={doneState(makeDraft({ status: 'pending_review' }))} writeClipboard={writeText} />);

    await user.click(screen.getByTestId('copy-wechat_moments'));
    expect(writeText).not.toHaveBeenCalled();
  });
});

describe('卡片其余动作', () => {
  it('改写菜单展开后列出四个动作，点击回传 channel 与动作类型', async () => {
    const user = userEvent.setup();
    const onRewrite = vi.fn();
    render(<ResultCard state={doneState(makeDraft())} onRewrite={onRewrite} />);

    await user.click(screen.getByTestId('rewrite-wechat_moments'));
    for (const label of ['更正式', '更轻松', '缩短', '扩写']) {
      expect(await screen.findByText(label)).toBeInTheDocument();
    }
    await user.click(screen.getByText('缩短'));
    expect(onRewrite).toHaveBeenCalledWith('wechat_moments', 'shorter');
  });

  it('「去复核」按钮回传渠道名', async () => {
    const user = userEvent.setup();
    const onReview = vi.fn();
    render(<ResultCard state={doneState(makeDraft())} onReview={onReview} />);
    await user.click(screen.getByTestId('review-wechat_moments'));
    expect(onReview).toHaveBeenCalledWith('wechat_moments');
  });

  it('生成中的卡片只有骨架与提示，没有正文与按钮', () => {
    render(<ResultCard state={{ channel: 'sms', status: 'pending' }} />);
    expect(screen.getByTestId('card-sms')).toHaveClass('cc-card--pending');
    expect(screen.getByTestId('pending-sms')).toHaveTextContent('每 2 秒刷新一次');
    expect(screen.queryByTestId('copy-sms')).not.toBeInTheDocument();
    expect(screen.queryByTestId('body-sms')).not.toBeInTheDocument();
  });
});
