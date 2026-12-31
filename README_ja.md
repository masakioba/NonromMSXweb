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

## 説明聞くより見たほうが早い
### MSX-BASIC サンプルゲーム
これらが、Microst MSX-BASICのROMではなくてJavascriptの互換BASICインタプリターで動いていることに注目して欲しい。  
互換性の高さが分かると思います。  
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

[MSX-BASIC ゲーム : Down River (川下りゲーム)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/downrive.bas)  
岸にぶつからないように川下りをします。カーソル左右。マウス操作も可。  

[MSX-BASIC ゲーム : Briks (ブロック崩し)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/briks.bas)  
カーソル左右。マウス操作も可。  

[MSX-BASIC ゲーム : Mole (もぐら叩き)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/mole.bas)  
マウス操作。  

[MSX-BASIC ゲーム : Quoridor (コリドール。ボードゲーム](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/quoridor.bas)  
マウス操作も可。相手の陣地の一番奥に行けば勝ち。上下左右1マス進める。相手の侵入を邪魔するために板を置ける。完全に道をふさぐのは禁止で相手が奥まで通れる道は残す。板の数は20枚。1マスも重ならず物理的に置けるところに置ける。相手と正面で接した場合は板がなければ飛び越えられる。相手と正面で接して相手の後ろが板ならば相手の左右が空白の場合は1マス斜めに進める。

[MSX-BASIC ゲーム : RIVERSI (オセロ)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/reversi.bas)  
コンピューターと対戦します。マウス操作も可。  

[MSX-BASIC ゲーム : GOMOKU (五目並べ)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/gomoku.bas)  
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
- MSX2 VDP V9938 互換 (Javascript)
- R800 CPU 互換 (Javascript。エミュレーター)
- MSX-DOS 2 システムコール互換 (Javascript。ROM及びMicrosoftのシステムファイルではない)
- MSX-DOS システムコール互換 (Javascript。Microsoftのシステムファイルではない。ただし能力的にはMcrosoftのMSX-DOSを起動することも可能)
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
