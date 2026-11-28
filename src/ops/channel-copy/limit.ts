export interface LimitView {
  len: number;
  limit: number;
  over: boolean;
}

/**
 * 字数对比：len 为字符数（按 Array.from 计，避免把 emoji 算成两个字），
 * over 为 len > limit，卡片与输入计数共用同一个判断。
 */
export function limitView(text: string, limit: number): LimitView {
  const len = Array.from(text ?? '').length;
  return { len, limit, over: len > limit };
}

export function isOverLimit(view: LimitView): boolean {
  return view.over;
}

/** 卡片上的「标题 18/20」文案。 */
export function limitText(view: LimitView): string {
  return view.len + '/' + view.limit;
}
