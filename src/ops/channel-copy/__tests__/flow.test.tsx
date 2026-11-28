import { describe, expect, it } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChannelCopyPage } from '../ChannelCopyPage';
import { DRAFT_BANNER } from '../channels';

async function openSelect(testId: string, user: ReturnType<typeof userEvent.setup>) {
  const wrapper = await screen.findByTestId(testId);
  await user.click(wrapper.querySelector('input') as HTMLInputElement);
}

/** 选活动 + 填一条卖点 + 勾满 4 个渠道（必要时带站内通知）。 */
async function fillForm(user: ReturnType<typeof userEvent.setup>, options: { notify?: boolean } = {}) {
  await openSelect('activity-select', user);
  await user.click(await screen.findByText('十一月会员资源对接会（演示）（2026-11-18）'));
  const point = (await screen.findByTestId('point-0')).querySelector('input') as HTMLInputElement;
  await user.type(point, '会员企业现场对接');
  for (const key of ['wechat_group', 'xiaohongshu', 'sms']) {
    await user.click(screen.getByTestId('channel-' + key));
  }
  if (options.notify) {
    await user.click(screen.getByTestId('channel-notify'));
    await openSelect('notify-type', user);
    await user.click(await screen.findByText('每周活动摘要'));
  }
  await waitFor(() => expect(screen.getByTestId('generate')).not.toBeDisabled());
}

describe('端到端流程：输入 → 生成中 → 结果（正常场景）', () => {
  it('顶部固定提示逐字正确，且带 sticky 定位', async () => {
    render(<ChannelCopyPage pollIntervalMs={1} />);
    const banner = await screen.findByTestId('draft-banner');
    expect(banner).toHaveTextContent(DRAFT_BANNER);
    expect(banner).toHaveTextContent('AI 草稿，需主管审批，系统不会自动发布或发送');
    expect(banner).toHaveStyle({ position: 'sticky' });
  });

  it('未生成时结果区是空态，没有卡片', async () => {
    render(<ChannelCopyPage pollIntervalMs={1} />);
    expect(await screen.findByTestId('empty-state')).toBeInTheDocument();
    expect(screen.queryByTestId('cards')).not.toBeInTheDocument();
  });

  it('生成后 4 个渠道各出一张卡片，全部完成且无失败', async () => {
    const user = userEvent.setup();
    render(<ChannelCopyPage pollIntervalMs={1} />);
    await fillForm(user);
    await user.click(screen.getByTestId('generate'));

    await waitFor(() => expect(screen.getByTestId('cards')).toBeInTheDocument());
    // 生成中：先出现 pending 卡片
    expect(screen.getAllByTestId(/^card-/).length).toBeGreaterThanOrEqual(1);

    await waitFor(
      () => {
        expect(screen.getByTestId('card-wechat_moments')).toHaveAttribute('data-channel', 'wechat_moments');
        expect(screen.getByTestId('body-sms')).toBeInTheDocument();
      },
      { timeout: 8000 },
    );

    await waitFor(() => expect(screen.getByTestId('summary')).toHaveTextContent('完成 4'), { timeout: 8000 });
    expect(screen.queryByTestId('summary-failed')).not.toBeInTheDocument();
    expect(screen.getAllByTestId(/^card-/)).toHaveLength(4);
  });
});

describe('端到端流程：部分失败场景（AC1）', () => {
  it('小红书失败时该卡片显示中文原因，其余三个渠道照常出正文', async () => {
    const user = userEvent.setup();
    render(<ChannelCopyPage pollIntervalMs={1} initialScenario="partial" />);
    await fillForm(user);
    await user.click(screen.getByTestId('generate'));

    await waitFor(() => expect(screen.getByTestId('reason-xiaohongshu')).toBeInTheDocument(), { timeout: 10000 });

    // 失败卡片：中文原因 + card-failed 类
    const failedCard = screen.getByTestId('card-xiaohongshu');
    expect(failedCard).toHaveClass('cc-card--failed');
    expect(within(failedCard).getByTestId('reason-xiaohongshu')).toHaveTextContent('上游内容检查未通过');

    // 其余三个渠道：正常出正文，且没有失败原因节点
    for (const key of ['wechat_moments', 'wechat_group', 'sms']) {
      const card = screen.getByTestId('card-' + key);
      expect(card).not.toHaveClass('cc-card--failed');
      expect(within(card).getByTestId('body-' + key).textContent?.length).toBeGreaterThan(10);
      expect(screen.queryByTestId('reason-' + key)).not.toBeInTheDocument();
    }

    await waitFor(() => expect(screen.getByTestId('summary-failed')).toHaveTextContent('失败 1'), { timeout: 10000 });
    expect(screen.getByTestId('summary')).toHaveTextContent('完成 3');
  });

  it('部分失败后仍可回到输入区重新填写', async () => {
    const user = userEvent.setup();
    render(<ChannelCopyPage pollIntervalMs={1} initialScenario="partial" />);
    await fillForm(user);
    await user.click(screen.getByTestId('generate'));
    await waitFor(() => expect(screen.getByTestId('reason-xiaohongshu')).toBeInTheDocument(), { timeout: 10000 });

    await user.click(screen.getByTestId('reset'));
    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
    expect(screen.queryByTestId('cards')).not.toBeInTheDocument();
  });
});
