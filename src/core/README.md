# 学習コア API

このディレクトリはDOMに依存しない学習・保存層です。すべてES Modulesで、UIは公開関数だけを利用します。日時は保存時にISO 8601（UTC）、時間量はミリ秒です。`Map`を返すAPIは文字IDをキーにします。

## データ

### `../data/kana.js`

- `KANA`: 71文字。`{ id, kana, romaji, routeId, word, reading, emoji, targetIndex, wordMode, prompt, similar, traceGuideKey }`
- `KANA_BY_ID`, `KANA_BY_GLYPH`: 検索用`Map`
- `QUESTION_MODES`: 7形式のID
- `getKana(idOrGlyph)`, `getKanaForRoute(routeId)`, `validateKanaData()`

文字IDは保存データの主キーなので表示文字ではなくIDを保存してください。`を`と`ん`は`wordMode: "contains"`で、単語内の位置を問います。

### `../data/routes.js`

- `ROUTES`: 12路線。`{ id, name, kanaIds, theme, unlock, stationCount }`
- `ROUTE_BY_ID`, `BASIC_ROUTE_IDS`, `ADVANCED_ROUTE_IDS`
- `getRoute(routeId)`, `getRouteForKana(kanaId)`

## 習熟度 `mastery.js`

- `createMastery(kanaId, overrides?)`: 初期レコード
- `recordAttempt(record, { mode, correct, hinted?, hintCount?, at? })`: 正誤・形式別成績・最大12件の履歴・復習期限を更新した新しいレコードを返す
- `getMasteryState(record)`: `new | practicing | almost | mastered`
- `getMasteryMetrics(record, now?)`: 正解率、期限、弱点スコアなど
- `getWeaknessScore(record, now?)`
- `summarizeMastery(records, now?)`: 4段階別一覧
- `getWeakestMastery(records, limit?, now?)`: 苦手文字と表示理由
- `getRecentGrowth(records, since?, limit?)`: 最近伸びた文字
- `MASTERY_LABELS`: 子ども向け日本語ラベル

復習間隔はヒントなし正解ごとに1・3・7・14日です。誤答は10分後へ近づけますが、出題済み文字を`new`には戻しません。

## 適応出題 `scheduler.js`

- `scheduleSession({ count, routeIds, modes, mastery, now?, random? })`: `{ kanaId, mode, source }[]`
- `allocateBuckets(count)`: 新規40%・期限35%・苦手25%の整数配分
- `buildBuckets(kana, mastery, now?, random?)`
- `recommendRoute({ mastery, routeIds?, now? })`: 推奨路線とスコア
- `SESSION_LENGTHS`, `SCHEDULER_RATIOS`

`random`へシード付き関数を渡すと再現可能です。同じ文字・形式の連続を避け、利用可能なら音声選択・意味接続・なぞりを最低1問ずつ含めます。候補不足時は他の分類へ自動再配分します。

## 問題モデル `questions.js`

- `generateQuestion(kanaId, mode, { mastery?, choiceCount?, random?, id? })`
- `generateQuestions(schedule, options?)`
- `isCorrectAnswer(question, response)`
- `validateQuestion(question)`

選択問題は`answer`へ文字ID、`choices`へ`{ id, kana, ... }`を持ちます。貨車ならべだけは`answer`がトークンID配列です。なぞりは`traceGuideKey`としきい値を返し、最終合否は`tracing.js`側の評価結果を`submitAnswer(..., { correct })`へ渡します。

## セッション `session.js`

- `createSession({ routeId, count?, modes?, mastery?, choiceCount?, random?, now?, id? })`
- `getCurrentQuestion(session)`
- `submitAnswer(session, response, masteryRecord, { correct?, hinted?, hintCount?, at? })`: `{ session, mastery, attempt, correct }`
- `advanceSession(session, { allowSkip?, at? })`: 正解後に次問へ。最終問では`completed`
- `abandonSession(session, at?)`
- `summarizeSession(session)`
- `validateSession(session)`, `restoreSession(snapshot, { now?, maxAgeMs? })`
- `persistSession(storage, session)`, `resumeSession(storage, options?)`
- `applySessionAttemptsToMastery(session, initial?)`: バックアップ履歴の再計算用

誤答時は同じ問題に留まります。毎回答を`submitAnswer`へ渡し、返されたセッションと習熟レコードを両方保存してください。

## ごほうび・解放 `rewards.js`

- `createDefaultCollections(now?)`
- `isRouteUnlocked(routeId, mastery, { unlockAllRoutes? })`
- `getRouteUnlockProgress(...)`, `getUnlockedRoutes(...)`
- `evaluateCollectionUnlocks(profile, collections, now?)`
- `applySessionRewards(profile, collections, summarizeSession(session), now?)`
- `TRAIN_UNLOCKS`, `BACKGROUND_UNLOCKS`

車両は星0/15/30/50/75、背景は星0/10/25/45/70/100で解放します。v1で選択済みの車両は星不足でも保持します。完了セッションは正解数＋到着ボーナス（全問正解2、それ以外1）の星、路線スタンプ、色違い切符を付与します。

## 保存 `storage.js`

`const storage = await createStorage(options?)`で初期化します。DB名は`hiragana-train-v2`、ストアは`profile`, `mastery`, `sessions`, `collections`です。IndexedDBが利用できない場合はメモリへフォールバックし、`storage.kind`が`"memory"`になります。

主なAPI:

- プロフィール: `getProfile()`, `saveProfile(profile)`
- 習熟度: `getMastery(id)`, `getAllMastery({ includeNew? })`, `saveMastery(record)`, `saveMasteryBatch(records)`
- セッション: `saveSession(session)`, `getSession(id)`, `getSessions(options?)`, `getActiveSession()`, `deleteSession(id)`, `pruneSessions(days?)`
- 統計: `getDailyUsage(days?)`
- 収集: `getCollections()`, `saveCollections(collections)`
- v1: `migrateV1()`（初期化時に自動実行。旧キーは削除しない）
- バックアップ: `exportBackup()`, `inspectBackup(json)`, `importBackup(json, { mode: "replace" | "merge" })`, `validateBackup(json)`
- 初期化: `reset()`、終了: `close()`

保存エラーはゲームを中断させず、`onWarning`と`storage.lastWarning`で保護者UIへ通知します。メモリフォールバック中のデータはタブ終了で失われるため、保護者画面に警告してください。

```js
const storage = await createStorage({
  onWarning(warning) {
    showParentOnlyStorageWarning(warning.message);
  },
});
```

バックアップ復元UIでは、先に`inspectBackup`の`summary`を表示し、保護者の確認後に`importBackup`を呼びます。初期化は保護者ゲートと二段階確認後にのみ`reset()`を呼んでください。

## 統合例

```js
import { createStorage } from "./core/storage.js";
import { createSession, getCurrentQuestion, submitAnswer, advanceSession,
  persistSession, summarizeSession } from "./core/session.js";
import { applySessionRewards, getUnlockedRoutes } from "./core/rewards.js";

const storage = await createStorage({ onWarning: showParentWarning });
let profile = await storage.getProfile();
let mastery = await storage.getAllMastery({ includeNew: true });
let collections = await storage.getCollections();

const unlockedRoutes = getUnlockedRoutes(mastery, profile.settings);
let session = createSession({
  routeId: unlockedRoutes[0],
  count: profile.settings.sessionLength,
  modes: profile.settings.enabledModes,
  mastery,
  choiceCount: profile.settings.choiceCount,
});
await persistSession(storage, session);

async function answer(response, evaluation = {}) {
  const question = getCurrentQuestion(session);
  const result = submitAnswer(session, response, mastery.get(question.kanaId), {
    correct: evaluation.correct, // 通常は省略。なぞりだけ評価値を渡す
    hinted: evaluation.hinted,
    hintCount: evaluation.hintCount,
  });
  session = result.session;
  mastery.set(question.kanaId, result.mastery);
  await Promise.all([storage.saveMastery(result.mastery), storage.saveSession(session)]);

  if (result.correct) {
    session = advanceSession(session);
    await storage.saveSession(session);
    if (session.status === "completed") {
      const reward = applySessionRewards(profile, collections, summarizeSession(session));
      profile = reward.profile;
      collections = reward.collections;
      await Promise.all([storage.saveProfile(profile), storage.saveCollections(collections)]);
      showArrival(reward);
    }
  } else {
    showGentleRetry();
  }
}
```

再読み込み時は`resumeSession(storage)`を呼び、`resumable: true`なら`session`から`currentIndex`と問題モデルをそのまま再描画します。

## テスト

担当領域だけを実行:

```sh
node --test tests/unit/learning-*.test.mjs
```

データ完全性、4段階習熟度、適応比率、7形式、IndexedDB API、メモリフォールバック、v1移行、JSON検証、解放、報酬、セッション復帰を検証します。
