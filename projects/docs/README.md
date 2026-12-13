# discord-mcbe documentation

AstroとStarlightで構築した、discord-mcbeの日本語・英語ドキュメントです。

## 開発

リポジトリのルートで依存関係をインストールし、次のコマンドを実行します。

```bash
pnpm --filter @discord-mcbe/docs dev
```

本番ビルドでは、先にTypeDocのAPIリファレンスを`public/reference`へ生成し、Astroがそれを`/reference/`として出力に含めます。

```bash
pnpm --filter @discord-mcbe/docs build
```

コンテンツは`src/content/docs`にあり、ルート直下が日本語、`en/`以下が英語です。

## デプロイ

Cloudflare Workers BuildsがGitHubと連携し、`main`へのpushでCloudflare Workersへデプロイします（ほかのブランチはプレビュー）。ビルドとデプロイのコマンドはCloudflareのダッシュボードで設定しています。

- ビルドコマンド: `pnpm --filter @discord-mcbe/shared build && pnpm --filter @discord-mcbe/docs build`
- デプロイコマンド: `pnpm exec cf deploy --prebuilt`（プレビューは`pnpm exec cf previews deploy --prebuilt`）
- ルートディレクトリ: `projects/docs`

`--prebuilt`を付けると、`cf deploy`はAstroをビルドし直さず、ビルドコマンドが作った`.cloudflare/output`をそのままアップロードします。APIリファレンスはAstroの出力に含める必要があるため、`public/reference`へ生成しています。turboはビルド結果（`outputs`）を設定していないので、キャッシュが当たると出力が作られません。そのためビルドコマンドではturboを使っていません。

## 正式版リリース時の確認

インストール手順は`updater stable`で正式版を選ぶ案内です。アドオンのダウンロードリンクは`projects/server/package.json`、ランチャーのリンクは`projects/launcher/package.json`のバージョンから生成します。正式版を公開する際は、対象のパッケージとアドオンmanifestのバージョンを更新し、対応するGitHub Releaseとアセットの公開後にリンクを確認してください。本文の更新だけではダウンロード先は切り替わりません。
