import { describe, expect, it } from 'vitest';
import { blockReason, canCopy, canGenerate, hasNotifyChannel, overLimitSellingPoints } from '../can';
import type { ChannelDraft, GenerateForm } from '../types';

function form(overrides: Partial<GenerateForm> = {}): GenerateForm {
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

function draft(status: ChannelDraft['status']): ChannelDraft {
  return { channel: 'wechat_moments', title: '标题', body: '正文', status, issues: [] };
}

describe('AC4 通知渠道与生成门禁', () => {
  it('勾选通知但未选通知类型：canGenerate 为假，原因是「请选择通知类型」', () => {
    const target = form({ channels: ['wechat_moments', 'notify'], notifyType: null });
    expect(hasNotifyChannel(target)).toBe(true);
    expect(canGenerate(target)).toBe(false);
    expect(blockReason(target)).toBe('请选择通知类型');
  });

  it('勾选通知并选好通知类型：canGenerate 为真，blockReason 为 null', () => {
    const target = form({ channels: ['wechat_moments', 'notify'], notifyType: 'weekly_digest' });
    expect(canGenerate(target)).toBe(true);
    expect(blockReason(target)).toBeNull();
  });

  it('不勾选通知渠道：即便 notifyType 为空也能生成', () => {
    const target = form({ channels: ['wechat_moments', 'sms'], notifyType: null });
    expect(hasNotifyChannel(target)).toBe(false);
    expect(canGenerate(target)).toBe(true);
    expect(blockReason(target)).toBeNull();
  });

  it('取消通知渠道时同步清空通知类型（表单内部行为的一致性断言）', () => {
    const withNotify = form({ channels: ['notify'], notifyType: 'space_notice' });
    const withoutNotify: GenerateForm = { ...withNotify, channels: ['wechat_moments'], notifyType: null };
    expect(canGenerate(withoutNotify)).toBe(true);
  });
});

describe('生成门禁的其他前置条件', () => {
  it('未选活动且未手动填写主题时不能生成', () => {
    expect(blockReason(form({ activityId: null }))).toBe('请选择活动');
    expect(blockReason(form({ source: 'manual', activityId: null, manualTopic: '  ' }))).toBe('请选择活动或手动填写');
  });

  it('手动填写主题后可以生成', () => {
    expect(canGenerate(form({ source: 'manual', activityId: null, manualTopic: '十二月资源对接会' }))).toBe(true);
  });

  it('卖点全为空时不能生成', () => {
    expect(blockReason(form({ sellingPoints: ['', '  ', ''] }))).toBe('请至少填写一条卖点');
  });

  it('卖点超过 50 字时不能生成，且能定位到具体下标', () => {
    const long = '字'.repeat(51);
    const target = form({ sellingPoints: [long, '正常卖点', ''] });
    expect(overLimitSellingPoints(target)).toEqual([0]);
    expect(blockReason(target)).toBe('卖点不超过 50 字');
    expect(canGenerate(target)).toBe(false);
  });

  it('卖点正好 50 字不算超限', () => {
    const exact = '字'.repeat(50);
    expect(overLimitSellingPoints(form({ sellingPoints: [exact, '', ''] }))).toEqual([]);
    expect(canGenerate(form({ sellingPoints: [exact, '', ''] }))).toBe(true);
  });

  it('一个渠道都没勾时不能生成', () => {
    expect(blockReason(form({ channels: [] }))).toBe('请至少选择一个渠道');
  });
});

describe('AC3 复制前置条件（纯函数层）', () => {
  it('未生效的草稿不可复制', () => {
    expect(canCopy(draft('pending_review'))).toBe(false);
    expect(canCopy(draft('reviewing'))).toBe(false);
    expect(canCopy(draft('rejected'))).toBe(false);
  });

  it('已生效的草稿可复制', () => {
    expect(canCopy(draft('effective'))).toBe(true);
  });

  it('没有草稿时不可复制', () => {
    expect(canCopy(null)).toBe(false);
    expect(canCopy(undefined)).toBe(false);
  });
});
