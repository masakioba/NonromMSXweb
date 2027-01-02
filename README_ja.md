[English](README.md) | [español](README_es.md) |  **日本語 (Japanese)**  
# NonromMSXweb

[NonromMSXweb : MSX互換環境をプレイする](https://masakioba.github.io/NonromMSXweb/)

## 世界初。新方式のMSX互換環境。を2027年の今頃出す。

MSXをウェブで再現する実行環境です。  
MSXを知らない人やMSXに興味がない人でも低解像度ミニゲームに向いたBASICインタプリターとして楽しめます。  
MSX-BASICやMSX-DOSの上のゲームやツールを手軽に動かせます。
Javascriptでシステムを実装しています。  
従来の方式のエミュレーターとは異なり新しい方式です。  
**オリジナルのMSXのシステムデータを吸い出す必要がありません。**  
MSX-BASIC互換インタプリタやMSX-DOS 2互換の開発環境を内蔵しています。  
グラフィックを使うMSXソフトをMSX-BASIC互換、MSX-DOS 2互換の環境で動かせます。  
ROMイメージ、ディスクイメージ、カセットテープイメージ、ディスクの代わりのZIPファイルを読めます。  
本物のMSX-DOS(MSX-DOS.SYS , COMMAND.COM)を動かすこともできます。  
ただし内蔵のMSX-DOS 2互換環境のほうが便利です。

## C++でWindows版その他OS版も作っています。(順次公開します。)　

## 説明聞くより見たほうが早い
### MSX-BASIC サンプルゲーム
これらが、Microst MSX-BASICのROMではなくてJavascriptの互換BASICインタプリターで動いていることに注目して欲しい。  
互換性の高さが分かると思います。  

[MSXturboR とサウンドテスト](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/sndtest.bas)  

[MSX-BASIC ゲーム : Bomber 1 Shiki RIKKO(一式陸攻)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/rikko.bas)  
ワイルドキャット戦闘機からの攻撃を避けて爆撃するゲーム ....のつもり。マウス操作も可。  

[MSX-BASIC ゲーム : MISSILE DEFENSE(ミサイル迎撃)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/missile.bas)  
ミサイルを迎撃します。マウス操作も可。

[MSX-BASIC ゲーム : SUPER 2D Grand Prix(スーパー2Dグランプリ)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/sp2dgp.bas)  
時事ネタ。このゲームを作るために40年無駄にしたという設定のカーレースゲーム ....のつもり。マウス操作も可。  

[MSX-BASIC ゲーム : Typing Shooter (キーボード・タイピングゲーム)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/typingsh.bas)  
左から右に進んで襲ってくるアルファベットを一番左の文字から順番に撃ち落とすタイピングゲームです。  
一番左のアルファベットを打つと弾が出てアルファベットを撃ち落とせます。  
弾が左の自分が乗っているロケットに衝突するとゲームオーバーです。マウス操作も可だが難易度が上がる。  

[MSX-BASIC ゲーム : OCTOPUS](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/octopus.bas)  
潜水して宝を取って船に持ち帰ります。一度に持てる宝は三つまで。一度宝を取ると1秒間宝を取れません。蛸に捕まって食べられないようにします。カーソル左右。マウス操作も可。  

[MSX-BASIC Game : SLIP STREAM](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/slipstr.bas)  
横スクロール障害物よけゲーム。 V9958 横スクロール。  
上下カーソルキー。マウス操作も可。  

[Juego MSX-BASIC: TURBO DRIFT (カーレース)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/tdrift.bas)  
マウス操作も可。

[MSX-BASIC ゲーム : Beacon2 (PCM)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/beacon2.bas)  
灯台で光を照らし遭難した船を助けるゲーム。SCREEN 10とPCM音源が動くかテストするのが目的。カーソル左右。マウス操作も可。 

[MSX-BASIC ゲーム : Down River (川下りゲーム)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/downrive.bas)  
岸にぶつからないように川下りをします。カーソル左右。マウス操作も可。  

[MSX-BASIC ゲーム : Briks (ブロック崩し)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/briks.bas)  
カーソル左右。マウス操作も可。  

[MSX-BASIC ゲーム : Mole (もぐら叩き)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/mole.bas)  
マウス操作。  

[MSX-BASIC ゲーム : Quoridor (コリドール。ボードゲーム](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/quoridor.bas)  
マウス操作も可。相手の陣地の一番奥に行けば勝ち。上下左右1マス進める。相手の侵入を邪魔するために板を置ける。完全に道をふさぐのは禁止で相手が奥まで通れる道は残す。板の数は20枚。1マスも重ならず物理的に置けるところに置ける。相手と正面で接した場合は板がなければ飛び越えられる。相手と正面で接して相手の後ろが板ならば相手の左右が空白の場合は1マス斜めに進める。

[MSX-BASIC ゲーム : CHECKERS (ボードゲーム)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/checkers.bas)  
コンピューターと対戦します。マウス操作も可。  

[MSX-BASIC ゲーム : RIVERSI (オセロ)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/reversi.bas)  
コンピューターと対戦します。マウス操作も可。  

[MSX-BASIC ゲーム : GOMOKU (五目並べ)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/gomoku.bas)  
コンピューターと対戦します。マウス操作も可。  

[MSX-BASIC ゲーム : GO7 (七路盤 囲碁)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/go7.bas)  
コンピューターと対戦します。マウス操作も可。 

### MSX-DOS サンプルゲーム
**MSX-DOS無しでMSX-DOSのゲームが起動することを確認できます。** 

[MSX-DOS ゲーム : spc3.com (落ち物ゲーム)](https://masakioba.github.io/NonromMSXweb/?run=samplecom/spc3.com) 
マウス操作不可。35年ぐらい前にBDS Cでコンパイルしたものです。現在はソースを紛失しています。  

MSX現役時代からMSX-DOSのソフトウェアを実行するのにMSX-DOSが必要という欠点がありました。  
MSX-DOSを公式の手段で入手する方法が無くなってからは更にMSX-DOSを扱いにくくなっていました。  
**この問題をNonromMSXwebが解決しました。**  
MSX-DOSが誕生して42年ぐらい経った今、問題を解決して何の意味があるのかは疑問ではありますが。  

## 機能
- MSX-BASIC 互換 (Javascript。ROMではない)
- MSX-BIOS 互換 (Javascript。ROMではない)
- MSX2 VDP V9958 互換 (Javascript)
- R800 CPU 互換 (Javascript。エミュレーター)
- MSX-DOS 2 システムコール互換 (Javascript。ROM及びMicrosoftのシステムファイルではない)
- MSX-DOS システムコール互換 (Javascript。Microsoftのシステムファイルではない。ただし能力的にはMcrosoftのMSX-DOSを起動することも可能)
- PCM音源 互換 (Javascript)
- Konami SCC音源 互換 (Javascript)
- MSX-AUDIO 音源 互換 (Javascript)
- MSX-MIDI 音源　互換 (Javascript)
- PSG音源 互換 (Javascript)
- FM音源 互換 (Javascript)
・ウェブのメニュー言語 (英語、スペイン語、日本語)
・MSX用のフォント INTL(英語、スペイン語、フランス語、オランダ語、イタリア語), ブラジル語, ロシア語, 日本語

## 対応するプログラム
- MSX-BASIC xxxx.BAS (Javascript MSX-BASIC互換インタプリター)
- MSX-BASIC USR関数 (Javascript R800エミュレーター)
- MSX-BASIC bload "xxxx.bin",r (Javascript R800エミュレーター)
- MSX-DOS2 xxxx.COM (Javascript 互換システムコール。例: MSX-C 1.2)
- MSX-DOS xxxx.COM (Javascript 互換システムコール。例、ASM.COM "MSX Self Assembler Rev 1.4"  K.Nagai 1987)
- CP/M xxxx.COM (例、BDS C、M80/L80、ZSM、Z80ASM)
- MSX-DOS 1/2 xxxx.BAT (バッチファイル。Javascript MSX-DOS 2互換機能。)

## 従来方式のエミュレーターとの違い
従来のMSXエミュレーターとNonromMSXwebの違いは、
VMware と wineのような違いです。  
どちらもGNU/Linux上でMicrosfot Windowsのアプリケーションを動かすことができます。  
しかし両者には決定的な違いがあります。  
VMwareでWindowsアプリケーションを動かすなら本物のMicrosoft Windowsを入手してインストールする必要があります。  
対して wine は本物のMicrosoft Windowsを必要としません。
NonromMSXwebは wineに似た部分があります。
それは本物のシステムROMと本物のシステムファイルを必要としないと言うことです。

## 実装部分

- MSX-BASIC互換インタプリタをJavascriptで実装。
- MSX-BIOS互換をJavascriptで実装。
- MSXのVDP(現代のGPUに相当)をJavascriptで実装。
- MSX-DOS 2システムコール互換をJavascriptで実装。
- R800/Z80エミュレーターをJavascriptで実装。

## Javascriptによるシステム実装で不要になる部分。

- BIOS-ROM不要。
- BASIC-ROM不要。
- MSX-DOS 2-ROM不要。
- MSX-DOSのシステムファイル(MSX-DOS.SYS , COMMAND.COM)不要。
- MSX-DOS 2のシステムファイル(MSX-DOS2.SYS , COMMAND2.COM)不要。
- システムとMSX-BASICの無駄なZ80エミュレート処理の大半が不要。

## 旧来の方式と比べて有利な点。
 
- 権利問題の回避。
- 手軽。   
- Z80コードを経由しない部分が増えて実行に無駄が少ない。
- MSXの起動待ちが無い。ブート画面は出ません。
- システムがJavascript側にあるためMSXのメモリ空間の空き容量が増えます。  
他の環境ではメモリ不足で動かなかった大きなプログラムを動かせます。
- システム側までJavascriptで実装しているので使い勝手が異なります。  
- MSXの弱点部分までは真似せずにJavascriptの能力を活かせます。  

## 旧来の方式と比べて不利な点。
- MSXの再現度は従来のエミュレーターのほうが高い。  
- 実績が少ない。

しかし、今すぐ試せます。

# NonromMSXweb ファイル読み込み・起動ガイド

NonromMSXweb（`msxnorom.html`）へ ROM・ディスク・カセット・単体ファイル・BASIC サンプルを渡す方法と、ブラウザの **CORS（クロスオリジン）問題**・`file://` 制限などの注意点をまとめたリファレンスです。

---

## 目次
1. [ドライブ構成と保存先のルール（A: / B: / C:）](#1-ドライブ構成と保存先のルールa--b--c)
2. [UI 操作によるファイルの渡し方](#2-ui-操作によるファイルの渡し方)
   - [ドラッグ＆ドロップ](#2-1-ドラッグドロップ)
   - [「ROM/DISK起動」ボタン](#2-2-romdisk起動ボタン)
   - [「アップロード」ボタン](#2-3-アップロードボタン)
   - [ドライブアイコン（A: / B: / C:）](#2-4-ドライブアイコンa--b--c)
   - [BASIC サンプル選択（`./basicsrc/`）](#2-5-basic-サンプル選択basicsrc)
   - [コード貼付・編集（クリップボード / `Ctrl+V`）](#2-6-コード貼付編集クリップボード--ctrlv)
3. [URL パラメーターによる自動起動](#3-url-パラメーターによる自動起動)
   - [自動判別起動（`?run=` / `?url=`）](#3-1-自動判別起動run--url)
   - [WebMSX 互換パラメーター](#3-2-webmsx-互換パラメーター)
   - [DOS 2 デフォルト起動（`?d=1`）](#3-3-dos-2-デフォルト起動d1)
   - [BASIC ソース共有 URL（`#b=`）](#3-4-basic-ソース共有-urlb)
4. [ファイル種別ごとの挙動まとめ](#4-ファイル種別ごとの挙動まとめ)
   - [ROM カートリッジ（`.rom`）](#4-1-rom-カートリッジrom)
   - [フロッピーディスクイメージ（`.dsk`）](#4-2-フロッピーディスクイメージdsk)
   - [カセットテープ（`.cas`）](#4-3-カセットテープcas)
   - [ZIP アーカイブ（`.zip`）](#4-4-zip-アーカイブzip)
   - [単体ファイル（`.bas` / `.bin` / `.com` / その他）](#4-5-単体ファイルbas--bin--com--その他)
5. [BASIC ⇔ MSX-DOS 2 間のファイル実行・取り出し](#5-basic--msx-dos-2-間のファイル実行取り出し)
6. [CORS（CROSS）問題・`file://` 制限・HTTPS の注意点](#6-corscross問題file-制限https-の注意点)
7. [よくあるトラブルと対処法](#7-よくあるトラブルと対処法)

---

## 1. ドライブ構成と保存先のルール（A: / B: / C:）

| ドライブ | 用途 | 永続化 | 備考 |
|---|---|---|---|
| **A:** | フロッピーディスク 1（`.dsk` / 仮想ディスク `.zip`） | なし（メモリ上） | 差し替えで上書き |
| **B:** | フロッピーディスク 2（`.dsk` / 仮想ディスク `.zip`） | なし（メモリ上） | 2枚組ディスク等で使用 |
| **C:** | ブラウザ内蔵ストレージ（IndexedDB） | **永続保存** | BASIC と MSX-DOS 2 で共有。サブディレクトリ対応 |

- **初回起動時の同梱ファイル（C:）**: `msx_r800.js` から初回のみ `CR3.BIN`・`CR3.COM`・`SPC3.COM` が自動配置されます（削除後に再配置はされません）。
- **C: を汚さない原則**: `.rom`・`.dsk`・`.cas`・`.zip`、および URL の `?run=` で開いた `.bin`・`.com`・`.bas` は **メモリ上だけで実行され、C:（IndexedDB）へは保存されません**。

---

## 2. UI 操作によるファイルの渡し方

### 2-1. ドラッグ＆ドロップ
画面上のどこへファイルをドロップしても、現在のモードと拡張子／ヘッダから自動判別されます。

- **MSX-BASIC 画面でドロップした場合**
  - `.rom`（または先頭 / `0x4000` に `AB` ヘッダを持つ 8KB 以上）→ メモリ上で ROM 起動（C: に保存しない）
  - `.dsk` → ドライブ選択／「挿入のみ or 起動」モーダルを表示（C: に保存しない）
  - `.cas`（または MSX CAS ヘッダ）→ カセットをセットして自動起動（C: に保存しない）
  - `.zip` → 中身に応じて ROM/DSK/CAS 起動、または仮想 FAT12 ディスク化（詳細は [4-4](#4-4-zip-アーカイブzip)）
  - `.bas` / `.txt` → **`C:` ドライブへ保存**すると同時に **BASIC メモリ（`LIST`）へ読み込み**（トークン化 `0xFF` バイナリも自動デトークナイズ）
  - `.bin` / `.com` / `.dat` / その他 → **`C:` ドライブへ保存**
  - `.jsonl` → JSONL プログラム集として取り込み
- **MSX-DOS 2 画面でドロップした場合**
  - `.rom` / `.dsk` / `.cas` / `.zip` / `.jsonl` → 自動的に MSX 側へ渡して起動・処理（ROM/DSK/CAS 起動時は自動で DOS 2 を抜けて MSX 画面へ切替）
  - 上記以外の通常ファイル（`.com` / `.bin` / `.bas` / `.c` / `.asm` / `.h` / `.bat` / `.txt` 等）→ **現在 DOS 2 で開いているドライブ＆カレントディレクトリへ直接保存**

### 2-2. 「ROM/DISK起動」ボタン
- 対応拡張子: `.rom` / `.dsk` / `.cas` / `.zip`
- ローカル PC からファイルを選んで即起動します（BASIC 実行中や DOS 2 モード中でも自動的に停止・切替してから起動、カラーパレットも `15,4,4` にリセット）。

### 2-3. 「アップロード」ボタン
- ドラッグ＆ドロップと同一の処理を行います。複数ファイルの同時選択が可能です。

### 2-4. ドライブアイコン（A: / B: / C:）
- 画面下部の **A: / B:** アイコンをクリックすると、そのドライブ狙い撃ちで `.dsk` / `.zip` の挿入・起動・MSX-DOS 起動・`FILES` 表示・イジェクトが行えます。
- **C:** アイコンからブラウザ内ストレージのファイル一覧を確認・管理できます。

### 2-5. BASIC サンプル選択（`./basicsrc/`）
プルダウン（`Select BASIC Sample...`）は、HTML 内の配列定義と **外部 `.bas` ファイルの自動読み込み** の両方に対応しています。

- HTML の `<select id="sample-select">` に `<option value="xxxx.bas">タイトル</option>` と書くか、`SAMPLE_PROGRAMS` に `key: 'xxxx.bas'` と書くと、選択時に **`./basicsrc/xxxx.bas`** を `fetch()` で取得して自動実行します。
- ASCII / UTF-8（BOM 付き可）・MSX トークン化バイナリ（先頭 `0xFF`）の両方に対応。
- 実行直前にカラーパレット＆画面色（`15,4,4`）を自動リセットします。
- **注意**: `fetch()` を使うため、`http://` / `https://` サーバー上でのみ動作します（`file://` 直開きでは不可。詳細は [6章](#6-corscross問題file-制限https-の注意点)）。

### 2-6. コード貼付・編集（クリップボード / `Ctrl+V`）
- 画面上で `Ctrl+V` または「貼付 (Paste)」を押すと、クリップボードの BASIC ソースを取り込みます。
- すでにメモリにプログラムがある状態で番号付きコードを貼り付けると、**「消してから貼り付け（NEW + 貼付）」「追加して貼り付け」「キャンセル」** の確認モーダルが表示されます（メモリが空なら即貼付）。

---

## 3. URL パラメーターによる自動起動

クエリ（`?`）とハッシュ（`#`）の両方に対応し、パラメーター名の大文字・小文字は区別しません。

### 3-1. 自動判別起動（`?run=` / `?url=`）
拡張子とファイル先頭バイトから自動判別して **C: に保存せずメモリ上で直接実行** します。

```text
https://example.com/NonromMSXweb/?run=basicsrc/rikko.bas
https://example.com/NonromMSXweb/?run=games/spc3.com
https://example.com/NonromMSXweb/?run=games/cr3.bin
https://example.com/NonromMSXweb/?run=games/1942.rom
https://example.com/NonromMSXweb/?run=games/arctic.zip
https://example.com/NonromMSXweb/?run=games/tape.cas
```

| 形式 | `?run=` の動作 | C: 保存 |
|---|---|---|
| `.bas` | デトークナイズ／UTF-8 デコード → 色リセット → BASIC で自動実行 | しない |
| `.bin` | 色リセット → メモリ上で直接 `BLOAD ,R` 実行 | しない |
| `.com` | MSX-DOS 2 へ切替 → メモリ上から直接 `.COM` 実行 | しない |
| `.rom` | 3.58MHz へ自動切替 → カートリッジ ROM 起動 | しない |
| `.dsk` | A: にマウント → ディスク起動（ブートセクタ / `AUTOEXEC.BAS` / MSX-DOS） | しない |
| `.cas` | カセット挿入 → 先頭種別に応じて自動起動 | しない |
| `.zip` | 中身を解析して単体即起動／仮想 FAT12 ディスク化（下記 [4-4](#4-4-zip-アーカイブzip)） | しない |

### 3-2. WebMSX 互換パラメーター

| 用途 | パラメーター名（いずれでも可） |
|---|---|
| ROM 起動 | `ROM`, `ROM_URL`, `CARTRIDGE1`, `CARTRIDGE1_URL` |
| ディスク A: 起動 | `DISK`, `DISK_URL`, `DISKA`, `DISKA_URL`, `DISKA_FILES_URL` |
| ディスク B: 挿入のみ（A: と併用可） | `DISKB`, `DISKB_URL`, `DISKB_FILES_URL` |
| カセット起動 | `TAPE`, `TAPE_URL`, `CAS`, `CAS_URL`, `CASSETTE_URL` |
| ディスク挿入後に指定 `.BAS` を実行 | `BASIC_RUN`（例: `?DISK=demo.zip&BASIC_RUN=GAME.BAS`） |

使用例：
```text
?CARTRIDGE1_URL=games/1942.zip
?DISKA_URL=games/disk1.zip&DISKB_URL=games/disk2.zip
?TAPE_URL=games/game_cas.zip
?DISK=games/pack.zip&BASIC_RUN=MAIN.BAS
```

### 3-3. DOS 2 デフォルト起動（`?d=1`）
- `?d=1`（または `&d=1` / `#d=1`）を指定し、かつ ROM・ディスク・カセット・`?run=`・`#b=` の指定が無い場合、**MSX-DOS 2 画面をデフォルトで起動**します。
```text
https://example.com/NonromMSXweb/?d=1
```

### 3-4. BASIC ソース共有 URL（`#b=`）
- ツールバーの URL 共有ボタンで生成される形式です。
```text
#b=<圧縮またはURLエンコード済みBASICソース>
#b=<ソース>&run=0   （読み込みのみで自動実行しない）
```
※ `b=` が含まれる場合、`run=0` / `run=1` は自動実行フラグとして扱われ、メディア起動の `?run=` とは衝突しません。

---

## 4. ファイル種別ごとの挙動まとめ

### 4-1. ROM カートリッジ（`.rom`）
- メガロムマッパー（ASCII8 / ASCII16 / Konami / Konami SCC 等）を自動判別し、3.58MHz クロックで起動します。
- BASIC から `ROM "file.rom"` でも起動可能。

### 4-2. フロッピーディスクイメージ（`.dsk`）
- 720KB / 360KB の FAT12 ディスクイメージ（および独自ブートローダー付きゲームディスク）に対応。
- ブートセクタ実行 → 該当しない標準 FAT12 の場合は `MSXDOS.SYS`+`COMMAND.COM` があれば MSX-DOS 起動、`AUTOEXEC.BAS` があれば BASIC 自動実行、無ければファイル一覧を表示。
- URL 起動時は確認モーダルをスキップして即 A: から起動します。

### 4-3. カセットテープ（`.cas`）
- 標準 `.CAS` ヘッダ（`1F A6 DE BA CC 13 7D 74`）を自動認識。
- 自動起動時は先頭ファイル種別を判別して以下を自動実行します：
  - BINARY (`0xD0`) → `BLOAD "CAS:",R`
  - TOKENIZED BASIC (`0xD3`) → `CLOAD` + `RUN`
  - ASCII (`0xEA`) → `RUN "CAS:"`
- BASIC からは `CLOAD` / `CLOAD?` / `CSAVE` / `LOAD "CAS:"` / `SAVE "CAS:"` / `RUN "CAS:"` / `BLOAD "CAS:",R` / `BSAVE "CAS:"` / `MOTOR ON|OFF` が使用可能。

### 4-4. ZIP アーカイブ（`.zip`）
ZIP 内のファイル構成によって動作が自動的に分岐します：

1. **ZIP 内に `.rom` / `.dsk` / `.cas` が 1個だけある場合**
   - `.rom`・`.cas`、および URL 起動時の `.dsk` は確認画面なしで即起動。
   - ローカルから `.dsk` 入り ZIP を開いた場合はドライブ A:/B: と「挿入のみ / 起動」を選べます。
2. **ZIP 内に `.rom` / `.dsk` / `.cas` が複数ある場合**
   - 選択モーダルが表示され、起動・挿入したいファイルを選べます。
3. **ZIP 内に `.rom` / `.dsk` / `.cas` が無い場合（プログラム＋データファイル複数など）**
   - **仮想 720KB FAT12 フロッピーディスク（A:）として全ファイルを一括マウント**します（上限: 展開後 700KB・112ファイル・圧縮 2MB）。
   - `AUTOEXEC.BAS` が同梱されていれば自動実行（中から同梱の `.DAT` / `.BIN` 等をそのまま読み込み可能）。
   - `AUTOEXEC.BAS` 以外の `.BAS` を自動実行したい場合は `?DISK=pack.zip&BASIC_RUN=GAME.BAS` を使用します。
   - `MSXDOS.SYS` + `COMMAND.COM` が同梱されていれば MSX-DOS を起動します。

### 4-5. 単体ファイル（`.bas` / `.bin` / `.com` / その他）

| 拡張子 | ローカルドロップ / アップロード | URL (`?run=`) |
|---|---|---|
| `.bas` | `C:` へ保存 ＋ BASIC メモリ (`LIST`) へ読込（自動実行なし） | `C:` へ保存せずメモリ上で読込＆自動実行 |
| `.bin` | `C:` へ保存（`BLOAD "C:NAME.BIN",R` で実行） | `C:` へ保存せずメモリ上で直接 `BLOAD ,R` |
| `.com` | `C:` へ保存（DOS 2 または BASIC から `NAME.COM` で実行） | `C:` へ保存せず DOS 2 へ切替えてメモリ直接実行 |
| `.c` / `.asm` / `.txt` 等 | BASIC 画面では `C:` ルート、DOS 2 画面ではカレントディレクトリへ保存 | — |

---

## 5. BASIC ⇔ MSX-DOS 2 間のファイル実行・取り出し

- **BASIC → DOS 2**
  - `DOS2` または `CALL SYSTEM`（`_SYSTEM`）で DOS 2 シェルへ移行
  - `spc3.com` / `A:TEST.COM` のように `.com` 拡張子付きで打つと自動で DOS 2 モードへ移って実行
  - `FILES "*.BAS"` / `KILL "*.TMP"` / `CALL CD("SUB")` / `CALL MD("SUB")` / `CALL RD("SUB")` 対応
- **DOS 2 → BASIC**
  - `xxxx.bas`（`.bas` 拡張子必須）と打つと BASIC へ移って自動実行（DOS 2 へは戻らない）
  - `bload "cr3.bin",r` と打つと BASIC へ移って `BLOAD` 実行
- **PC へのダウンロード（取り出し）**
  - BASIC: `DOWNLOAD "filename"`（トークン化 `.BAS` は自動で ASCII テキストへ変換してダウンロード）
  - DOS 2: `DOWNLOAD filename`
- **色のリセット**
  - BASIC / DOS 2 共通: `COLRESET`（16色パレット＋文字・背景・枠を `15,4,4` に初期化。BASIC では `COLOR=NEW` / `COLOR=RESTORE` も実機互換で動作）

---

## 6. CORS（CROSS）問題・`file://` 制限・HTTPS の注意点

ブラウザのセキュリティ仕様により、`fetch()` を使う機能（`?run=` / WebMSX URL パラメーター / `Select BASIC Sample...` の `./basicsrc/` 読込）には次のルールがあります。

### 6-1. CORS（クロスオリジン）問題
- **同一オリジン（同じスキーム・ドメイン・ポート）なら問題なし**
  - 例: `https://masakioba.github.io/NonromMSXweb/` 上の HTML から同じサイトの `basicsrc/rikko.bas` や `games/spc3.com` を読む場合は CORS エラーになりません。
- **別ドメインの URL を指定する場合**
  - 相手サーバーが HTTP レスポンスヘッダに **`Access-Control-Allow-Origin: *`**（または自サイト許可）を返している場合のみ読み込めます。
  - 許可ヘッダが無い外部サイトの URL（直リンク禁止サイト等）を指定すると、ブラウザが通信を遮断して **`Failed to fetch`（CORS エラー）** になります。
  - **対策**: 配布したいファイルは原則 **NonromMSXweb と同じサーバー（GitHub Pages 等）内に配置** して相対パスで指定してください。

### 6-2. ローカル `file://` 直開きの制限
- `msxnorom.html` をエクスプローラーからダブルクリックして **`file:///...`** で開いた場合、Chrome / Edge / Firefox はセキュリティ制限により **同一フォルダ内の `./basicsrc/xxxx.bas` に対する `fetch()` すらすべてブロック** します（`Failed to fetch`）。
- **ローカルPCでの動作確認方法**:
  - ローカルファイル選択（ドラッグ＆ドロップ / 「ROM/DISK起動」 / 「アップロード」ボタン）は `file://` でも動作します。
  - `./basicsrc/` サンプルや `?run=` URL 起動を試すときは、フォルダ上で簡易 HTTP サーバーを立てて `http://localhost:8000/msxnorom.html` で開いてください。
    ```powershell
    python -m http.server 8000
    ```

### 6-3. HTTPS と Mixed Content（混在コンテンツ）
- NonromMSXweb を **`https://`**（GitHub Pages 等）で公開している場合、URL パラメーターに **`http://`**（暗号化なし）の外部 URL を指定すると、ブラウザの Mixed Content 保護でブロックされます。
- 外部 URL を指定する場合は必ず **`https://`** にするか、同一サーバーの相対パスを使ってください。

### 6-4. サーバー上の大文字・小文字（Linux / GitHub Pages）
- Windows のローカル環境では `RIKKO.BAS` と `rikko.bas` を区別しませんが、**GitHub Pages や Linux サーバーでは厳密に区別**されます。
- `<option value="rikko.bas">` や `?run=basicsrc/rikko.bas` のファイル名・フォルダ名は、サーバー上の実ファイル名と大文字・小文字を完全一致させてください。

### 6-5. URL 直起動時の音声自動再生制限（Autoplay Policy）
- URL 直アクセス時は初回クリック／キー入力までブラウザが `AudioContext` を一時停止（`suspended`）するため、音は最初の操作後から鳴り始めます。
- なお `IF PLAY(0) THEN ...` で演奏終了待ちをする BASIC プログラムが自動再生制限でフリーズしないよう、NonromMSXweb 本体側で実時間フォールバックおよび初回操作時の自動 `resume()` に対応済みです。

---

## 7. よくあるトラブルと対処法

| 症状 | 主な原因 | 対処法 |
|---|---|---|
| `Failed to fetch` が出る（サンプル選択 / `?run=`） | ① `file://` 直開き ② 別ドメインの CORS ブロック ③ HTTPS 上から `http://` を指定 | HTTP/HTTPS サーバー経由で開く／同一サーバーへ配置／`https://` を使用 |
| `HTTP 404` が出る | ファイル配置ミス、または Linux サーバーでの大文字・小文字不一致 | パス（`basicsrc/` 直下等）と小文字・大文字の一致を確認 |
| サーバー更新したのに古い挙動のまま | ブラウザのキャッシュ | `Ctrl + F5` でスーパーリロード |
| `.bas` をアップロードしたのに `C:` に見えない | 旧版キャッシュ、または DOS 2 側のカレントディレクトリが違う | 最新版なら `C:\` に自動保存されるため `FILES "C:"` で確認 |
| 別ゲームへ切り替えたあと画面色が変なまま | 前のゲームがカラーパレットや `COLOR 15,1,1` を変更したまま | BASIC / DOS 2 で `COLRESET` を実行（サンプル選択や ROM/DSK 起動時は自動実行） |

