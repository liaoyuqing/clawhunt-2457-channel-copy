# 验收条目对照（AC → 实现 → 断言 → 证据）

买方四条验收标准逐条对应到代码与证据。测试命令：`npm test`（Vitest 2，jsdom 环境）。

---

## AC1 部分失败截图中可见失败渠道的中文原因与其他渠道的正常结果

**实现**：`ResultCard.tsx` 的 `FailedCard` 渲染 `state.reason`（服务端中文文案，原样展示不翻译），
外层带 `cc-card--failed` 类；其余渠道各自独立的 `ChannelState` 渲染正文预览。
轮询层 `poll.ts` 的 `allSettled` 只要求渠道离开 `pending`，单个渠道 `failed` 不会中断其余渠道。

**断言**：

- `card.test.tsx` → 「失败卡片带 card-failed 类，并把服务端中文原因原样展示」：断言 `card-xiaohongshu`
  有 `cc-card--failed` 类、`reason-xiaohongshu` 文本等于「上游内容检查未通过：正文含「最」等极限词，请改写后重试」、`role=alert`。
- `card.test.tsx` → 「同一批里失败渠道与成功渠道可以并存」：同时渲染 3 张卡，失败卡有 `reason-xiaohongshu`，
  成功卡有 `body-wechat_moments` 且没有 `reason-wechat_moments`。
- `poll.test.ts` → 「部分渠道失败不影响其余渠道继续轮询到结束」：第 2 次快照里小红书 `failed`、朋友圈 `done`，轮询正常结束。
- `flow.test.tsx` → 「小红书失败时该卡片显示中文原因，其余三个渠道照常出正文」：整页级断言，失败 1 / 完成 3。

**截图**：`artifacts/04-partial-failure.png`（小红书卡片红框、红字中文原因；朋友圈 / 群发 / 短信三张卡正常出正文）

**机器可读日志**：`docs/checks/ui-checks.log` 的
`partial: failed cards = 1`、`partial: failed reason text = "上游内容检查未通过：正文含「最」等极限词，请改写后重试"`、
`partial: channels with body preview = 3`。

---

## AC2 字数超限字段在卡片中以红色显示（截图）

**实现**：`limit.ts` 的 `limitView` 返回 `over`；`ResultCard.tsx` 的 `LimitRow` 在 `over` 为真时给整行加
`limit-over` 类，样式表里 `.limit-over` 统一 `color: #d54941`（红）+ 加粗，并追加「超限」角标。
4 个渠道的上限各取 `CHANNELS` 里自己的值，互不影响。

**断言**：

- `limit.test.ts`：18/20 不超限；20/20 不超限（边界是 `>` 不是 `>=`）；21/20 超限；emoji 按一个字计；
  四个渠道上限逐条断言（30/300、40/400、20/1000、15/70）。
- `card.test.tsx` → 「超限的标题行带 limit-over 类，未超限的正文行不带」；
  「多张卡片里 limit-over 节点数量与超限字段数一致（本例 2 处）」，用 `document.querySelectorAll('.limit-over')` 直接数节点。
- `card.test.tsx` → 检查器 error / warn 分别是 `cc-issue--error`（红）/ `cc-issue--warn`（黄）。

**截图**：`artifacts/03-result.png`（朋友圈「标题 32/30 超限」红色、短信「正文 75/70 超限」红色，
群发与小红书两处字数行是灰色正常态）

**机器可读日志**：`docs/checks/ui-checks.log` 的 `limit-over nodes (AC2) = 2`。

---

## AC3 草稿未生效时「复制正文」按钮为禁用状态（组件测试）

**实现**：`can.ts` 的 `canCopy(draft)` 只认 `status === 'effective'`；`ResultCard.tsx` 用
`disabled={!copyEnabled}` + `title={COPY_BLOCK_REASON}`，未生效时右侧再显示一行「复核通过后才能复制使用」提示。

**断言**（`card.test.tsx`）：

- 「status=pending_review：按钮 disabled，title 为「复核通过后才能复制使用」」——同时断言 `toBeDisabled()`、
  `title` 与常量 `COPY_BLOCK_REASON` 相等、且等于字面串。
- 「status=reviewing / rejected 同样禁用」。
- 「status=effective：按钮可用，点击后剪贴板被调用一次且文案变为「已复制」」——成对断言：
  注入的 `writeClipboard` 被调用 1 次、入参等于正文、按钮文案变成「已复制」。
- 「未生效时点击按钮不会触发剪贴板」——证明是真禁用，不是只改样式。
- `can.test.ts` → 「AC3 复制前置条件（纯函数层）」三组：未生效三种状态为假、`effective` 为真、无草稿为假。

**截图（辅助）**：`artifacts/03-result.png` 四张卡的「复制正文」都是置灰态，右侧有「复核通过后才能复制使用」

**机器可读日志**：`docs/checks/ui-checks.log` 的 `copy buttons disabled while pending_review = 4`；
点「去复核」后 `copy button disabled after review (wechat_group) = false`、`copy button text after click = "已复制"`。

---

## AC4 勾选通知但未选通知类型时生成按钮不可点击（组件测试）

**实现**：`can.ts` 的 `blockReason` 在 `channels` 含 `notify` 且 `notifyType` 为空时返回「请选择通知类型」，
`canGenerate` 因此为假；两个「生成草稿」按钮（页头与表单底部）都用 `disabled={!generatable}`。
勾选通知后表单才渲染通知类型下拉，未选时下拉为 error 态并给出提示。

**断言**：

- `can.test.ts` 三组：`channels=[wechat_moments, notify]` + `notifyType=null` → `canGenerate` 假、
  `blockReason` 等于「请选择通知类型」；选了 `weekly_digest` → 真且 `null`；不勾通知 → 真且 `null`。
- `notify.test.tsx` → 「勾选「站内通知」后生成按钮变为 disabled，并出现通知类型下拉」：
  DOM 层的 `toBeDisabled()`，两个按钮都查，并断言原因文案与字段提示。
- `notify.test.tsx` → 「按钮 disabled 状态与 canGenerate 同源」：同一组输入同时比对纯函数返回值与 DOM 的 disabled 状态，三组循环。
- `notify.test.tsx` → 「选了通知类型后生成按钮恢复可点击」「取消勾选通知后…按钮重新可点」。

**截图（辅助）**：`artifacts/07-notify-blocked.png`（勾选站内通知、通知类型为空，两个生成按钮均置灰，原因显示「请选择通知类型」）、
`artifacts/08-notify-selected.png`（选了类型后按钮恢复）

**机器可读日志**：`docs/checks/ui-checks.log` 的 `AC4 generate disabled with notify but no type = true`、
`AC4 generate disabled after picking notify type = false`。

---

## 需求正文里的其余可验收点

| 需求原文 | 落点 | 断言 / 证据 |
| --- | --- | --- |
| 3 条卖点输入框，每条带 0/50 计数 | `ChannelCopyPage.tsx` 的 `cc-point__count` | `notify.test.tsx`「三条卖点初始都是 0/50」「输入后计数实时更新」 |
| 语气单选 | 同上 `tone-radio` | `can.test.ts` 表单构造覆盖三条语气取值 |
| 勾选通知时出现通知类型下拉 | 同上，条件渲染 | `notify.test.tsx` 四个用例覆盖出现 / 消失 |
| 每 2 秒轮询、最多 30 次 | `poll.ts` | `poll.test.ts` 假定时器断言两次请求间隔正好 2000ms、30 次后停 |
| 各渠道独立显示进度与失败原因 | `poll.ts` + `ResultCard.tsx` | `poll.test.ts` + `card.test.tsx` |
| 卡片：正文预览 / 字数对比 / 检查器问题 / 改写菜单 / 去复核 | `ResultCard.tsx` | `card.test.tsx` 15 个用例 |
| 顶部固定提示 | `ChannelCopyPage.tsx` 的 `draft-banner` | `flow.test.tsx` 断言逐字文本 + `position: sticky`；截图脚本量 `getComputedStyle().position` 与滚动 500px 后的 `boundingBox().y` |
| 4 种状态截图 | `artifacts/` | 输入、生成中、结果、部分失败各一张，另有 4 张辅助截图 |
| 接口用 mock，数据全部虚构 | `src/ops/channel-copy/mocks/` | 无真实企业 / 个人信息；README 第四节点名对接点 |
