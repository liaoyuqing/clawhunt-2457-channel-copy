export type ChannelKey = 'wechat_moments' | 'wechat_group' | 'xiaohongshu' | 'sms' | 'notify';

export type Tone = 'formal' | 'casual' | 'warm';

export type DraftStatus = 'pending_review' | 'reviewing' | 'effective' | 'rejected';

export type ChannelRunStatus = 'pending' | 'done' | 'failed';

export type IssueLevel = 'error' | 'warn';

export interface CheckerIssue {
  level: IssueLevel;
  code: string;
  /** 检查器给出的中文说明，直接面向运营。 */
  message: string;
  /** 命中的字段：title / body / meta */
  field: 'title' | 'body' | 'meta';
}

export interface ChannelDraft {
  channel: ChannelKey;
  title: string;
  body: string;
  status: DraftStatus;
  issues: CheckerIssue[];
}

export interface ChannelState {
  channel: ChannelKey;
  status: ChannelRunStatus;
  /** 失败原因，服务端返回的中文文案；仅 status=failed 时有值。 */
  reason?: string;
  /** 失败码，便于集成时按码做埋点，不参与界面展示。 */
  failureCode?: string;
  draft?: ChannelDraft;
}

export interface TaskSnapshot {
  task_id: string;
  status: 'running' | 'finished';
  channels: ChannelState[];
  /** 服务端已轮询次数，仅用于界面进度文案与测试断言。 */
  attempt?: number;
  max_attempts?: number;
}

export type RewriteKind = 'formal' | 'casual' | 'shorter' | 'longer';

export interface GenerateForm {
  source: 'activity' | 'manual';
  activityId: string | null;
  manualTopic: string;
  sellingPoints: string[];
  tone: Tone;
  channels: ChannelKey[];
  notifyType: string | null;
}
