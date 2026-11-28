import { NOTIFY_CHANNEL, SELLING_POINT_LIMIT, channelSpec } from './channels';
import { limitView } from './limit';
import type { ChannelDraft, GenerateForm } from './types';

/** 至少一条卖点非空；空串与纯空白都不算填写。 */
export function filledSellingPoints(form: GenerateForm): string[] {
  return form.sellingPoints.map((p) => p.trim()).filter((p) => p.length > 0);
}

/** 卖点字数超限的条目下标（用于输入区标红与生成拦截）。 */
export function overLimitSellingPoints(form: GenerateForm): number[] {
  const out: number[] = [];
  form.sellingPoints.forEach((point, index) => {
    if (limitView(point, SELLING_POINT_LIMIT).over) {
      out.push(index);
    }
  });
  return out;
}

export function hasNotifyChannel(form: GenerateForm): boolean {
  return form.channels.includes(NOTIFY_CHANNEL.key);
}

/**
 * 生成的前置条件，按以下顺序判定，返回第一个不满足的原因：
 * 1. 未选择活动也未手动填写主题
 * 2. 卖点一条都没填
 * 3. 有卖点超过 50 字
 * 4. 勾了站内通知但没选通知类型
 * 5. 一个渠道都没勾
 */
export function blockReason(form: GenerateForm): string | null {
  const topicEmpty = form.source === 'activity' ? !form.activityId : form.manualTopic.trim().length === 0;
  if (topicEmpty) {
    return form.source === 'activity' ? '请选择活动' : '请选择活动或手动填写';
  }
  if (filledSellingPoints(form).length === 0) {
    return '请至少填写一条卖点';
  }
  if (overLimitSellingPoints(form).length > 0) {
    return '卖点不超过 ' + SELLING_POINT_LIMIT + ' 字';
  }
  if (hasNotifyChannel(form) && !form.notifyType) {
    return '请选择通知类型';
  }
  if (form.channels.length === 0) {
    return '请至少选择一个渠道';
  }
  return null;
}

export function canGenerate(form: GenerateForm): boolean {
  return blockReason(form) === null;
}

/** 草稿必须处于已生效状态才允许复制正文。 */
export function canCopy(draft: ChannelDraft | null | undefined): boolean {
  if (!draft) {
    return false;
  }
  return draft.status === 'effective';
}

/** 卡片上的状态标签文案。 */
export const DRAFT_STATUS_LABEL: Record<ChannelDraft['status'], string> = {
  pending_review: '待复核',
  reviewing: '复核中',
  effective: '已生效',
  rejected: '复核未通过',
};

/** 各渠道正文字数的汇总视图，供卡片与汇总条共用。 */
export function limitViewsFor(channel: ChannelDraft['channel'], title: string, body: string) {
  const spec = channelSpec(channel);
  return {
    title: limitView(title, spec.titleLimit),
    body: limitView(body, spec.bodyLimit),
  };
}
