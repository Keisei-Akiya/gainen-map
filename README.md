# gainen-map（概念マップ）

iPhoneで手軽に概念と関係をつないで作る概念マップ（簡易オントロジー）エディタ。

- タッチで概念ノードを置いてドラッグ移動
- 「〜の一種である」「〜を持つ」などの関係名を選んでノード同士を接続
- 自動保存
- Markdown / RDF Turtle への書き出し

## 構成

Muse の Space（TypeScript runtime）として作られたアプリのソースです。

- `client/` — React クライアント（`src/App.tsx`, `src/graph.ts` など）
- `server/` — サーバーアクション（`src/actions.ts`, `src/schema.ts`）
- `drizzle/` — DBマイグレーション

クライアント／サーバーは `@hatch/space-sdk`（Muse Space SDK）に依存しているため、このリポジトリ単体ではそのままビルドできません。概念マップのロジックは `client/src/graph.ts` と `client/src/App.tsx` にまとまっています。
