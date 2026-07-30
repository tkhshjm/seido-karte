# 制度カルテ｜法人版

**実務で使える30の選択肢 — 経営者向け解説 ＋ 職員向け資料編**

中小企業の経営で使える30の制度（共済・費用の繰延・減価償却・社宅・税額控除・消費税ほか）を、制度ごとに「経営者向け解説」と「職員向け資料編（税理士・会計事務所向け）」の2層で整理した実務資料です。

高橋創税理士事務所が公開した [制度カルテ（法人版）](https://takahashi-hajime.jp/topics/制度カルテ-法人版-実務で使える30の選択肢/)（PDF Ver.1.0、2026年7月23日）を原典として、GitHub上でオープンにメンテナンスしています。

- 📖 **Web版**: https://tkhshjm.github.io/seido-karte/ — 検索・税務効果での絞り込み・関連制度リンク付き
- 📄 **PDF版**: [原典配布ページ](https://takahashi-hajime.jp/topics/制度カルテ-法人版-実務で使える30の選択肢/)

## なぜGitHubで公開するのか

税制は毎年変わります。紙やPDFの資料は配った瞬間から古くなり、古い版が出回り続けます。このリポジトリでは：

- **正本が一箇所に定まる** — 常に最新版への導線がここにある
- **誰が何を指摘し、どう直したかが公開で残る** — Issue / Pull Request
- **税制改正への追従が透明** — 税制改正大綱の公表後に年1回の棚卸しを行い、版を上げる（[CHANGELOG.md](CHANGELOG.md)）

## 構成

```
karte/
├── 001-keiei-safety-kyosai/     # 経営セーフティ共済
│   ├── keieisha.md              # 経営者向け解説（①概要〜⑨判断のポイント）
│   ├── shokuin.md               # 職員向け資料編（根拠条文・実務処理・調査対応）
│   └── meta.yaml                # 分類・税務効果・関連制度（構造化データ）
├── ...
└── 030-shoninzu-shibosai/       # 少人数私募債
scripts/build.mjs                # Web版ビルド（依存ゼロ）
```

`meta.yaml` に税務効果（繰延／所得控除／時期調整…）・現金支出・出口課税・関連制度を構造化してあるため、Web版では「積立型だけ絞る」「関連制度をリンクで辿る」など、PDFではできない使い方ができます。

Web版をローカルで生成するには：

```sh
node scripts/build.mjs && open site/index.html
```

PDF版（原本と同じ「表紙＋30制度×2ページ」構成のA4・61ページ）を生成するには：

```sh
node scripts/build-pdf.mjs   # PDF化にChromeを使用（CHROME_BIN で場所を指定可）
open dist/seido-karte-hojin-v*.pdf
```

**Markdownが唯一の正本です。** WebもPDFも `karte/` から自動生成されるため、修正がマージされれば両方に反映されます。版を上げるとき（タグ `v*` を打つと）は GitHub Actions がPDFを自動生成し、[Releases](../../releases) に添付します。

## 誤りの指摘・改善提案

歓迎します。[CONTRIBUTING.md](CONTRIBUTING.md) をご覧ください。

- 気軽な指摘は [Issue](../../issues) へ（GitHubに不慣れな方もこちらでどうぞ）
- 具体的な修正案は Pull Request へ
- **内容のマージ判断は高橋創税理士事務所のみが行います**（税務資料としての正確性の担保のため）

## ライセンス

- **本文**（`karte/` 以下のMarkdown・YAML）: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.ja) — 出典（高橋創税理士事務所）を明記すれば、改変・再配布・商用利用ができます。派生物には同じライセンスを適用してください
- **スクリプト**（`scripts/` 以下）: MIT

詳細は [LICENSE.md](LICENSE.md) を参照。

## 免責

本資料は制度の概要をまとめたものであり、個別の税務判断を提供するものではありません。記載内容は2026年7月現在の制度に基づきます。実際の適用にあたっては、必ず税理士等の専門家にご相談ください。「職員向け資料編」は税理士・会計事務所の内部実務を想定した記述であり、顧客への直接配布を想定したものではありません。

## クレジット

- 著者・監修: [高橋創税理士事務所](https://takahashi-hajime.jp/)（[@namahagetax](https://x.com/namahagetax)）
- リポジトリ構築: [じょるじゅ](https://github.com/d3j)
