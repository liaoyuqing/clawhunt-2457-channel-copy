import type { ChannelKey, Tone } from './types';

export interface ChannelSpec {
  key: ChannelKey;
  name: string;
  /** 该渠道标题的字数上限。 */
  titleLimit: number;
  /** 该渠道正文的字数上限。 */
  bodyLimit: number;
  /** content 为对外文案渠道，notify 为站内通知。 */
  kind: 'content' | 'notify';
  /** 输入区复选框旁的一句说明。 */
  hint: string;
}

/** 渠道能力表：界面、字数对比、卡片渲染都从这里取，改上限只改这一处。 */
export const CHANNELS: readonly ChannelSpec[] = [
  { key: 'wechat_moments', name: '微信朋友圈', titleLimit: 30, bodyLimit: 300, kind: 'content', hint: '图文，面向已加好友的企业联系人' },
  { key: 'wechat_group', name: '微信群发', titleLimit: 40, bodyLimit: 400, kind: 'content', hint: '群发消息，需与企业群规则一致' },
  { key: 'xiaohongshu', name: '小红书笔记', titleLimit: 20, bodyLimit: 1000, kind: 'content', hint: '标题偏短，正文可长，带话题标签' },
  { key: 'sms', name: '短信', titleLimit: 15, bodyLimit: 70, kind: 'content', hint: '单条 70 字，超出按多条计费' },
  { key: 'notify', name: '站内通知', titleLimit: 30, bodyLimit: 120, kind: 'notify', hint: '发给会员的空间内消息，需选通知类型' },
];

/** 输入区的 4 个渠道复选框（站内通知单独由开关控制）。 */
export const CONTENT_CHANNELS: readonly ChannelSpec[] = CHANNELS.filter((c) => c.kind === 'content');

export const NOTIFY_CHANNEL: ChannelSpec = CHANNELS.find((c) => c.kind === 'notify') as ChannelSpec;

export function channelSpec(key: ChannelKey): ChannelSpec {
  const found = CHANNELS.find((c) => c.key === key);
  if (!found) {
    throw new Error('unknown channel: ' + key);
  }
  return found;
}

export function channelName(key: ChannelKey): string {
  return channelSpec(key).name;
}

export const NOTIFY_TYPES = [
  { value: 'weekly_digest', label: '每周活动摘要' },
  { value: 'event_reminder', label: '活动开始提醒' },
  { value: 'space_notice', label: '空间公告' },
] as const;

export function notifyTypeLabel(value: string | null): string {
  if (!value) {
    return '未选择';
  }
  const found = NOTIFY_TYPES.find((t) => t.value === value);
  return found ? found.label : value;
}

export const TONES: readonly { value: Tone; label: string }[] = [
  { value: 'formal', label: '正式' },
  { value: 'casual', label: '轻松' },
  { value: 'warm', label: '亲切' },
];

/** 卖点每条的字数上限。 */
export const SELLING_POINT_LIMIT = 50;

export const REWRITE_ACTIONS: readonly { kind: 'formal' | 'casual' | 'shorter' | 'longer'; label: string }[] = [
  { kind: 'formal', label: '更正式' },
  { kind: 'casual', label: '更轻松' },
  { kind: 'shorter', label: '缩短' },
  { kind: 'longer', label: '扩写' },
];

/** 页面顶部固定横幅文案，逐字固定，改动会破坏验收。 */
export const DRAFT_BANNER = 'AI 草稿，需主管审批，系统不会自动发布或发送';

/** 未生效时复制按钮的悬浮提示，逐字固定。 */
export const COPY_BLOCK_REASON = '复核通过后才能复制使用';
