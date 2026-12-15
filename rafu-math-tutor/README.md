# ラフ先生 AI数学チューター

生徒に答えを教えず、ヒントを出しながら自力で解かせるAI数学チューターです。
サーバー不要の静的サイト（HTML / CSS / JS のみ）なので、GitHub Pages でそのまま公開できます。

- Google Gemini API を使用
- 問題の手入力・画像（スクショ貼り付け可）からの読み取りに対応
- 会話履歴・ログはブラウザの localStorage に保存（サーバーには送りません）
- 音声入力 / 読み上げ対応（ブラウザ機能）

## GitHub Pages で公開する手順

1. GitHubで新しいリポジトリを作成（例：`rafu-math-tutor`）
2. このフォルダの中身（`index.html` `style.css` `app.js` など）をアップロード
   - ブラウザで「Add file → Upload files」にドラッグ＆ドロップでOK
3. リポジトリの **Settings → Pages** を開く
4. **Source** を `Deploy from a branch`、Branch を `main` / `(root)` にして Save
5. 数分後、`https://<ユーザー名>.github.io/<リポジトリ名>/` で公開されます

## 使い方

1. 公開されたページを開き、右上の **⚙️ 設定** を開く
2. [Google AI Studio](https://aistudio.google.com/apikey) で取得した **自分のGemini APIキー** を入力して保存
3. 問題を選ぶ（または自由モードで入力）してスタート

## ⚠️ APIキーの扱い（重要）

- **APIキーを `index.html` や `app.js` に書き込まないでください。** GitHubで公開すると誰でも読めてしまい、悪用されます。
- このアプリは、利用者が自分のキーを設定画面に入力し、**そのブラウザの localStorage にだけ保存**する方式です。キーは開発者のサーバーにも送られません。
- 共用PCでは、使い終わったらキー欄を空にして保存してください。
- 他の人（生徒など）に「キー入力なし」で使わせたい場合は、下記のプロキシを使います。

## （任意）プロキシでキーを隠して配布する

`proxy/api/gemini.js` は Vercel にデプロイできるサンプルです。APIキーはサーバー側の環境変数に置くので、サイトを使う人はキーを知る必要がありません。

1. `proxy` フォルダを別のGitHubリポジトリにするか、Vercelにそのままデプロイ
2. Vercel の Environment Variables に設定
   - `GEMINI_API_KEY` : あなたのGeminiキー
   - `ALLOWED_ORIGIN` : `https://<ユーザー名>.github.io`（自分のサイトのみ許可）
   - `ALLOWED_MODELS` : （任意）許可するモデル名をカンマ区切り
3. アプリの設定画面の「プロキシURL」に `https://<your-app>.vercel.app/api/gemini` を入力

> プロキシは利用者全員があなたのキーの枠を消費します。公開範囲と利用上限（Google側のクォータ設定）に注意してください。

## スプレッドシート連携（任意）

設定の「Webhook URL」にGoogle Apps ScriptのWebアプリURLを入れると、「分からない」「AIのミスを記録」を押したときのログが送信されます。
**送信されるのは ユーザー名・問題・つまずき内容** です。生徒の名前を入れる場合は、事前に本人・保護者へ説明してください。

## ファイル構成

```
index.html   画面
style.css    スタイル
app.js       ロジック
proxy/       （任意）Vercel用プロキシ
```

## ローカルで試す

`index.html` をブラウザで開くだけで動きます。音声入力などHTTPSが必要な機能は、GitHub Pages上で確認してください。
