import type { ChannelDraft, ChannelKey } from '../types';

/** 全部为虚构演示数据，不含任何真实企业、个人或联系方式。 */
export const MOCK_ACTIVITIES = [
  { id: 'ACT-1001', name: '十一月会员资源对接会（演示）', date: '2026-11-18' },
  { id: 'ACT-1002', name: '冬季产业沙龙 · 供应链专场（演示）', date: '2026-12-06' },
] as const;

export interface DraftSeed {
  channel: ChannelKey;
  title: string;
  body: string;
  status: ChannelDraft['status'];
  issues: ChannelDraft['issues'];
}

/**
 * 演示用草稿。两条故意超限（用来对比红色与正常态）：
 * - wechat_moments 标题 32 字 / 上限 30
 * - sms 正文 75 字 / 上限 70
 * 其余字段都在上限内，用来对比红色与正常态。
 */
export const DRAFT_SEEDS: DraftSeed[] = [
  {
    channel: 'wechat_moments',
    title: '十一月会员资源对接会｜三十家会员企业现场对接供应链与渠道资源清单',
    body:
      '本周四下午两点，空间三层多功能厅。三十家会员企业带着今年的采购清单来，' +
      '现场按行业分四组轮转洽谈，每组 25 分钟。带上你的需求清单，比带名片更有用。' +
      '报名在会员中心「活动」页，名额限六十位。',
    status: 'pending_review',
    issues: [
      { level: 'error', code: 'TITLE_TOO_LONG', field: 'title', message: '标题超过 30 字上限，朋友圈展示会被折叠' },
      { level: 'warn', code: 'NO_CTA', field: 'body', message: '正文末尾缺少明确的行动指引，建议补一句报名方式' },
    ],
  },
  {
    channel: 'wechat_group',
    title: '本周四会员资源对接会，六十个名额',
    body:
      '各位会员：本周四 14:00 在三层多功能厅举办资源对接会，按行业分四组轮转洽谈。' +
      '请提前在会员中心报名，现场凭报名记录入场。需要提前对接的，可以在群里说一声。',
    status: 'pending_review',
    issues: [{ level: 'warn', code: 'DATE_AMBIGUOUS', field: 'body', message: '「本周四」建议补具体日期，群消息翻回去容易误解' }],
  },
  {
    channel: 'xiaohongshu',
    title: '会员空间里的资源对接会',
    body: `第一次参加空间里的对接会，本来只是想看看。结果一下午聊了六家，有两家的采购需求正好对上我们的产能。

场地在三层，按行业分了四组，每组二十五分钟轮转，节奏比想象中紧。带清单比带名片有用得多。

#会员空间 #资源对接 #中小企业`,
    status: 'pending_review',
    issues: [],
  },
  {
    channel: 'sms',
    title: '资源对接会报名',
    body:
      '【会员空间】本周四14:00三层多功能厅举办会员资源对接会，按行业分四组轮转洽谈，' +
      '限六十位，请到会员中心活动页报名，凭报名记录入场，咨询请回复本号码。',
    status: 'pending_review',
    issues: [{ level: 'error', code: 'BODY_TOO_LONG', field: 'body', message: '正文超过 70 字，将按两条计费' }],
  },
];

/** 部分失败场景下，小红书渠道的服务端失败原因。 */
export const FAILED_CHANNEL_REASON = '上游内容检查未通过：正文含「最」等极限词，请改写后重试';
