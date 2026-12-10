# 状況

新しい会話でも、ここと docs/decisions.md・docs/plan.md から続けられるようにする。時刻は日本時間。

## 今（12/11 07:15）

- 工程1 済：未決事項 A〜F は全部推しで決定（人、12/10）。企画は `docs/plan.md`。
- 工程2 済：心臓部（`src/core/data.js`・`world.js`・`sim.js`）。刻み・拍・落ちる・流れる・広がる・錬金素材 11 の素と付与・道具。テスト 24（`npm test`）。測る道具 `npm run measure`（80×48 で 1刻み 0.36ms）。
- 工程3 試作の画面 済（0.1.0）：試し場 40×22、お手本3つ（`?sample=farm|steam|carry`）、手持ち（錬金素材・道具・素材）、右の欄、用語集、設定（音・D1〜D5）。確かめ用に `window.__cw.advance(n)`。
- 下請けの確かめ1回目（`docs/review-0.1.0.md`）→ 0.1.1 で直した（エーテルを拍で広げる・炉は毎刻み出す・止まった印・源・倉庫ほか）。テスト 29。
- いま：②人の確かめ待ち（仕掛けの手触りと D1〜D5）。
- GitHub：https://github.com/stm28355-ux/celestial-works 、Pages：https://stm28355-ux.github.io/celestial-works/ 。自動チェック（`npm test`）あり。

## 正の文書

- 企画まとめ：https://claude.ai/artifact/6s1z9BQRNmLx4sJuy8vDCT
- 未決事項を決める（A〜F）：https://claude.ai/artifact/6s1z9BQRNmLx4sJuy8vDCT#dbd18fda-5182
- 手順：phantom-parry/docs/retrospective.md（手順 1〜53）

## 次

1. ②人：仕掛けの手触り（D1〜D5 を選んでもらう）→ 感想を 0.2.0 に入れる。D1〜D5 は決めたら設定から消す。
2. 工程4 序盤（1〜2章・店・研究・区画）。

## 人の確かめ（5か所）

| # | いつ | 見る物 | 状況 |
|---|---|---|---|
| ① | 最初の仕様決め | 企画まとめと未決事項のタブ | 済（A〜F 推し、12/10） |
| ② | 試作 | 仕掛けの手触り（刻みの速さ・連動・濃度の流れ・D1〜D5） | まだ |
| ③ | 序盤 | 序盤のゲーム性 | まだ |
| ④ | 絵を付けるとき | 見本2方向 | まだ |
| ⑤ | 最後 | ざっくりとした UI | まだ |
