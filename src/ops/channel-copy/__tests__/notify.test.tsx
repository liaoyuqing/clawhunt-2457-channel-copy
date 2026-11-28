import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChannelCopyPage } from '../ChannelCopyPage';
import { canGenerate } from '../can';
import type { GenerateForm } from '../types';

const fast = { pollIntervalMs: 1 };

function baseForm(overrides: Partial<GenerateForm> = {}): GenerateForm {
  return {
    source: 'activity',
    activityId: 'ACT-1001',
    manualTopic: '',
    sellingPoints: ['会员企业现场对接', '', ''],
    tone: 'formal',
    channels: ['wechat_moments'],
    notifyType: null,
    ...overrides,
  };
}

/** TDesign 的 Select 把 data-testid 落在外层包裹元素上，要展开必须点里面那个 readonly input。 */
async function openSelect(testId: string, user: ReturnType<typeof userEvent.setup>) {
  const wrapper = await screen.findByTestId(testId);
  const input = wrapper.querySelector('input') as HTMLInputElement;
  await user.click(input);
}

/** 把表单填到「可以生成」：选一个活动 + 填一条卖点。 */
async function fillToGeneratable(user: ReturnType<typeof userEvent.setup>) {
  await openSelect('activity-select', user);
  await user.click(await screen.findByText('十一月会员资源对接会（演示）（2026-11-18）'));
  const point = (await screen.findByTestId('point-0')).querySelector('input') as HTMLInputElement;
  await user.type(point, '会员企业现场对接');
  await waitFor(() => expect(screen.getByTestId('generate')).not.toBeDisabled());
}

describe('AC4 勾选通知但未选通知类型时生成按钮不可点击（组件层）', () => {
  it('初始状态下按钮禁用，并给出「请选择活动」的原因', async () => {
    render(<ChannelCopyPage {...fast} />);
    expect(await screen.findByTestId('generate')).toBeDisabled();
    expect(screen.getByTestId('block-reason')).toHaveTextContent('请选择活动');
  });

  it('勾选「站内通知」后生成按钮变为 disabled，并出现通知类型下拉', async () => {
    const user = userEvent.setup();
    render(<ChannelCopyPage {...fast} />);
    await fillToGeneratable(user);

    expect(screen.queryByTestId('notify-type')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('channel-notify'));

    expect(await screen.findByTestId('notify-type')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('generate')).toBeDisabled());
    expect(screen.getByTestId('generate-inline')).toBeDisabled();
    expect(screen.getByTestId('block-reason')).toHaveTextContent('请选择通知类型');
    expect(screen.getByTestId('notify-hint')).toHaveTextContent('勾选站内通知后必须选择通知类型');
  });

  it('按钮 disabled 状态与 canGenerate 同源：逐组比对函数返回值与 DOM', async () => {
    const user = userEvent.setup();
    render(<ChannelCopyPage {...fast} />);
    await fillToGeneratable(user);
    expect(canGenerate(baseForm())).toBe(true);

    await user.click(screen.getByTestId('channel-notify'));
    await waitFor(() => expect(screen.getByTestId('generate')).toBeDisabled());
    expect(canGenerate(baseForm({ channels: ['wechat_moments', 'notify'], notifyType: null }))).toBe(false);

    await user.click(screen.getByTestId('channel-notify'));
    await waitFor(() => expect(screen.getByTestId('generate')).not.toBeDisabled());
    expect(canGenerate(baseForm())).toBe(true);
  });

  it('选了通知类型后生成按钮恢复可点击', async () => {
    const user = userEvent.setup();
    render(<ChannelCopyPage {...fast} />);
    await fillToGeneratable(user);

    await user.click(screen.getByTestId('channel-notify'));
    await waitFor(() => expect(screen.getByTestId('generate')).toBeDisabled());

    await openSelect('notify-type', user);
    await user.click(await screen.findByText('每周活动摘要'));

    await waitFor(() => expect(screen.getByTestId('generate')).not.toBeDisabled());
    expect(screen.queryByTestId('notify-hint')).not.toBeInTheDocument();
    expect(canGenerate(baseForm({ channels: ['wechat_moments', 'notify'], notifyType: 'weekly_digest' }))).toBe(true);
  });

  it('取消勾选通知后通知类型下拉消失，按钮重新可点', async () => {
    const user = userEvent.setup();
    render(<ChannelCopyPage {...fast} />);
    await fillToGeneratable(user);

    await user.click(screen.getByTestId('channel-notify'));
    await waitFor(() => expect(screen.getByTestId('generate')).toBeDisabled());

    await user.click(screen.getByTestId('channel-notify'));
    await waitFor(() => expect(screen.queryByTestId('notify-type')).not.toBeInTheDocument());
    expect(screen.getByTestId('generate')).not.toBeDisabled();
  });
});

describe('卖点计数的界面联动（与 AC2 同一套 limitView）', () => {
  it('三条卖点初始都是 0/50', async () => {
    render(<ChannelCopyPage {...fast} />);
    expect(await screen.findByTestId('point-count-0')).toHaveTextContent('0/50');
    expect(screen.getByTestId('point-count-1')).toHaveTextContent('0/50');
    expect(screen.getByTestId('point-count-2')).toHaveTextContent('0/50');
  });

  it('输入后计数实时更新，超过 50 字时该条计数带 limit-over 且生成按钮禁用', async () => {
    const user = userEvent.setup();
    render(<ChannelCopyPage {...fast} />);

    // 先选活动，让「卖点超限」成为第一个不满足的前置条件（否则 blockReason 先报「请选择活动」）。
    await openSelect('activity-select', user);
    await user.click(await screen.findByText('十一月会员资源对接会（演示）（2026-11-18）'));

    // TDesign 的 Input 把 data-testid 落在最外层包裹元素上，真正的 <input> 在它里面。
    const input = (await screen.findByTestId('point-0')).querySelector('input') as HTMLInputElement;
    await user.type(input, '会员企业现场对接');
    expect(screen.getByTestId('point-count-0')).toHaveTextContent('8/50');
    expect(screen.getByTestId('point-count-0')).not.toHaveClass('limit-over');

    const second = screen.getByTestId('point-1').querySelector('input') as HTMLInputElement;
    await user.type(second, '字'.repeat(51));
    expect(screen.getByTestId('point-count-1')).toHaveTextContent('51/50');
    expect(screen.getByTestId('point-count-1')).toHaveClass('limit-over');
    await waitFor(() => expect(screen.getByTestId('generate')).toBeDisabled());
    expect(screen.getByTestId('block-reason')).toHaveTextContent('卖点不超过 50 字');
  });
});
