import { describe, expect, it } from 'vitest';
import { limitText, limitView } from '../limit';
import { channelSpec } from '../channels';

describe('AC2 字数对比', () => {
  it('未达上限：over 为假（18/20）', () => {
    const view = limitView('字'.repeat(18), 20);
    expect(view.len).toBe(18);
    expect(view.over).toBe(false);
    expect(limitText(view)).toBe('18/20');
  });

  it('正好等于上限：over 为假（边界取 > 而非 >=）', () => {
    const exact = '字'.repeat(20);
    const view = limitView(exact, 20);
    expect(view.len).toBe(20);
    expect(view.over).toBe(false);
    expect(limitText(view)).toBe('20/20');
  });

  it('超过上限一个字：over 为真', () => {
    const view = limitView('字'.repeat(21), 20);
    expect(view.len).toBe(21);
    expect(view.over).toBe(true);
    expect(limitText(view)).toBe('21/20');
  });

  it('emoji 按一个字计，不因代理对翻倍', () => {
    expect(limitView('🙂🙂🙂', 20).len).toBe(3);
  });

  it('空串长度 0 且不超限', () => {
    const view = limitView('', 20);
    expect(view.len).toBe(0);
    expect(view.over).toBe(false);
    expect(limitText(view)).toBe('0/20');
  });

  it('四个内容渠道的上限取自 CHANNELS 常量，逐条列出', () => {
    expect(channelSpec('wechat_moments')).toMatchObject({ titleLimit: 30, bodyLimit: 300 });
    expect(channelSpec('wechat_group')).toMatchObject({ titleLimit: 40, bodyLimit: 400 });
    expect(channelSpec('xiaohongshu')).toMatchObject({ titleLimit: 20, bodyLimit: 1000 });
    expect(channelSpec('sms')).toMatchObject({ titleLimit: 15, bodyLimit: 70 });
  });
});
