# 状況

新しい会話でも、ここと docs/decisions.md・docs/plan.md から続けられるようにする。時刻は日本時間。

## 今（12/10 21:45）

- 工程1 済：未決事項 A〜F は全部推しで決定（人、12/10）。企画は `docs/plan.md`。
- 工程2 済：心臓部（`src/core/data.js`・`world.js`・`sim.js`）。刻み・拍・落ちる・流れる・広がる・錬金素材 11 の素と付与・道具。テスト 22（`npm test`）。測る道具 `npm run measure`（80×48 で 1刻み 0.36ms）。
- GitHub：https://github.com/stm28355-ux/celestial-works 、Pages：https://stm28355-ux.github.io/celestial-works/ （今は仮のページ）。自動チェック（`npm test`）あり。
- 次は工程3 試作。

## 正の文書

- 企画まとめ：https://claude.ai/artifact/6s1z9BQRNmLx4sJuy8vDCT
- 未決事項を決める（A〜F）：https://claude.ai/artifact/6s1z9BQRNmLx4sJuy8vDCT#dbd18fda-5182
- 手順：phantom-parry/docs/retrospective.md（手順 1〜53）

## 次

1. 工程3 試作：1〜2章の中身で触れる画面（盤・手持ち・マウスの下の中身・止める・1刻み・速さ）、音、設定（D1〜D5）、試し場 `?trial`。
2. 下請けの確かめ1回目（Agent、effort xhigh、写真3〜4枚、`docs/review-0.1.0.md`）。
3. ②人：仕掛けの手触り。

## 人の確かめ（5か所）

| # | いつ | 見る物 | 状況 |
|---|---|---|---|
| ① | 最初の仕様決め | 企画まとめと未決事項のタブ | 済（A〜F 推し、12/10） |
| ② | 試作 | 仕掛けの手触り（刻みの速さ・連動・濃度の流れ・D1〜D5） | まだ |
| ③ | 序盤 | 序盤のゲーム性 | まだ |
| ④ | 絵を付けるとき | 見本2方向 | まだ |
| ⑤ | 最後 | ざっくりとした UI | まだ |
