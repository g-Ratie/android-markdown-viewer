# MDリーダー

Markdown ファイルを、Web 小説のような読みやすいレイアウトで読むための Android アプリです。
Expo (React Native) と TypeScript で作っています。

## できること

- 端末の Markdown ファイルを開いて本棚に保存する
- GitHub のリポジトリ (非公開も可) から Markdown ファイルを選んで本棚に保存する (読み取りのみ)
- 読んでいた位置を覚えて、次に開いたときに続きから表示する
- 文字サイズ (小 / 中 / 大)、行間 (せまい / 広い)、フォント (ゴシック / 明朝)、背景色 (白 / 灰 / 黄 / 青 / 黒) の切り替え。既定は文字サイズ中 (16px)、行間広い (1.8)
- 表示設定のシートで、開いているファイルの文字数を確認できる (空白と改行、記法の記号、ルビの読みは数えない)
- 新しいバージョンが出ていれば本棚で知らせ、APK のダウンロードを開く (自動の確認は 1 日 1 回まで)。「アプリ情報」からいつでも確認できる
- 画面の真ん中をタップするとメニューの表示と非表示を切り替え

### GitHub から開く

本棚の「＋ GitHub」で、ユーザー名、`owner/repo`、GitHub の URL (リポジトリ、フォルダー、ファイル) のどれかを入れます。
リポジトリの中は、元のフォルダー構造のままたどれます (Markdown を含まないフォルダーは表示しません)。
フォルダーの画面の右上にある「更新」で、ファイルの一覧を取り直します。
取り込んだ本文は端末に保存するので、オフラインでも読めます。リーダー右上の「更新」で最新の内容を取り直します。
本文の中の相対パスの画像とリンクは、リポジトリの場所に合わせて開きます。

非公開リポジトリを読むには、「GitHub に接続する」から fine-grained personal access token を登録します。
必要な権限は対象リポジトリの Contents の読み取りだけです。トークンは `expo-secure-store` で端末に暗号化して保存し、
`api.github.com` にだけ送ります。接続しない場合、一覧の読み込みは GitHub の制限で 1 時間に 60 回までです。

## 使える記法

ふつうの Markdown に加えて、小説向けの記法に対応しています。

| 記法 | 意味 |
| --- | --- |
| `[newpage]` | 改ページ |
| `[chapter:章の名前]` | 章の見出し |
| `[[rb:漢字 > かんじ]]` | ルビ |
| `\|漢字《かんじ》`、`漢字《かんじ》` | ルビ (青空文庫形式) |
| `^^ことば^^` | 傍点 |
| `[jump:3]` | 3 ページ目へのリンク |
| `[[jumpuri:文字 > https://example.com]]` | 外部リンク |

- 1 行の改行はそのまま改行になります。
- 段落の間の空行は、その数だけ余白として残ります。
- 先頭にフロントマターで `title:` と `author:` を書くと、1 ページ目に表紙として表示します。
- 安全のため、Markdown の中の生の HTML は表示しません。

## 開発

```bash
npm install
npm start            # Expo の開発サーバー
npm run android      # 端末かエミュレーターでビルドして起動 (Android SDK が必要)
npm run typecheck
npm run lint
npm test
```

`react-native-webview` を使っているため Expo Go ではなく開発ビルドで動かします。
`android/` は `expo prebuild` で生成するので、リポジトリには含めません。

### APK

tagpr のリリース PR をマージすると、GitHub Actions (`.github/workflows/ci.yml`) が APK を作って Release に添付します。
ネイティブ部分 (依存ライブラリ、`app.json` の設定、アイコンなど) が前回のリリースと同じなら、前回の APK を再利用して
JS と画像、バージョンだけを差し替えるので短時間で終わります。変わっていれば Gradle でフルビルドします。
判定には Release に添付した `native-fingerprint.txt` を使うので、消さないでください (消すと次回はフルビルドになります)。
この APK はデバッグ用の鍵で署名しているので、
Google Play に出す場合は自分の鍵で署名し直してください。

## 構成

```
src/
  app/                  画面 (Expo Router)
    index.tsx           本棚
    reader/[id].tsx     リーダー
    github/             GitHub のリポジトリとファイルの一覧
  components/           表示設定のシートなど
  github/               GitHub からの読み込み
  library/              本棚の保存とサンプル
  novel/                Markdown から HTML への変換と、WebView の中で動くスクリプト
  settings/             表示設定の共有
  update/               アプリの更新の確認
```

本文は `markdown-it` に独自の記法を足して HTML に変換し、`react-native-webview` で表示しています。
変換部分 (`src/novel/`) は React Native に依存しないので、Vitest で単体テストしています。
