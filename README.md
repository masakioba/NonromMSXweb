**English** | [español](README_es.md) | [日本語 (Japanese)](README_ja.md)

# NonromMSXweb

[NonromMSXweb: Launch the MSX-Compatible Environment](https://masakioba.github.io/NonromMSXweb/)

## A World First: A New Kind of MSX-Compatible Environment—Released Around 2027.

NonromMSXweb is a web-based runtime that recreates the MSX environment in your browser.  
Even if you don't know what an MSX is or have no particular interest in it, you can still enjoy it as a BASIC interpreter well suited for low-resolution mini-games.  
You can effortlessly run MSX-BASIC and MSX-DOS games and development tools.  
The entire system layer is implemented in JavaScript.  
Unlike traditional emulators, this takes a new approach:  
**You do not need to dump or provide any original MSX system ROMs or system files.**  
It includes a built-in MSX-BASIC compatible interpreter and an MSX-DOS 2 compatible development environment.  
Graphics-using MSX software runs in both the MSX-BASIC compatible and MSX-DOS 2 compatible environments.  
It supports ROM images, disk images, cassette tape images, and ZIP files used directly as virtual disks.  
It can also boot genuine MSX-DOS (`MSX-DOS.SYS`, `COMMAND.COM`), though the built-in MSX-DOS 2 compatible environment is much more convenient.

## Seeing Is Believing

### MSX-BASIC Sample Games
Please note that all of these are running on a **JavaScript MSX-BASIC compatible interpreter**, not on Microsoft's MSX-BASIC ROM.  
You can see just how high the compatibility is.

[MSX-BASIC Game: Bomber 1 Shiki RIKKO (G4M Betty)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/rikko.bas)  
A bombing game where you dodge Wildcat fighters and attack targets... or at least that's the idea. Mouse supported.

[MSX-BASIC Game: MISSILE DEFENSE](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/missile.bas)  
Intercept incoming missiles to defend the cities. Mouse supported.

[MSX-BASIC Game: SUPER 2D Grand Prix](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/sp2dgp.bas)  
A tongue-in-cheek topical joke: a racing game with the premise that 40 years were wasted making it... or something like that. Mouse supported.

[MSX-BASIC Game: Typing Shooter](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/typingsh.bas)  
A typing game where approaching letters advance toward you and must be shot down in order starting from the leftmost character.  
Typing the leftmost letter fires a shot to destroy it.  
If an enemy collides with your rocket on the left, it's Game Over. Mouse supported, though it makes the game harder.

[MSX-BASIC Game: OCTOPUS](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/octopus.bas)  
Dive underwater to grab treasure and carry it back to the boat. You can carry up to 3 treasures at once, with a 1-second cooldown between grabs. Avoid getting caught and eaten by the giant octopus! Left/Right arrow keys. Mouse supported.

[MSX-BASIC Game: Down River](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/downrive.bas)  
Navigate down the river without crashing into the banks. Left/Right arrow keys. Mouse supported.

[MSX-BASIC Game: Briks (Breakout)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/briks.bas)  
Left/Right arrow keys. Mouse supported.

[MSX-BASIC Game: Mole (Whack-a-Mole)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/mole.bas)  
Mouse controlled.

[MSX-BASIC Game: Quoridor (Board Game)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/quoridor.bas)  
Mouse supported. Reach the farthest row on your opponent's side to win. Move 1 square up, down, left, or right, or place a wall to block your opponent's path. Completely sealing off a player's route is forbidden—at least one path to the goal must remain open. There are 20 walls total (10 each); walls cannot overlap by even a single square. When face-to-face with your opponent with no wall between or behind them, you may jump straight over them; if a wall is directly behind them, you may step diagonally to either open side.

[MSX-BASIC Game: REVERSI](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/reversi.bas)  
Play against the computer. Mouse supported.

[MSX-BASIC Game: GOMOKU (Five in a Row)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/gomoku.bas)  
Play against the computer. Mouse supported.

### MSX-DOS Sample Game
**You can see an MSX-DOS game boot and run without MSX-DOS itself.**

[MSX-DOS Game: spc3.com (Falling-Block Puzzle)](https://masakioba.github.io/NonromMSXweb/?run=samplecom/spc3.com)  
Keyboard only (no mouse). Compiled around 35 years ago using BDS C; the original source code has since been lost.

Ever since the MSX was active, running MSX-DOS software had the drawback of requiring MSX-DOS itself.  
Once official ways to obtain MSX-DOS disappeared, using MSX-DOS software became even harder.  
**NonromMSXweb solves this problem.**  
Admittedly, whether solving it roughly 42 years after MSX-DOS was born actually has any practical meaning is another question.

## Features
- MSX-BASIC compatible interpreter (JavaScript — no ROM)
- MSX-BIOS compatible layer (JavaScript — no ROM)
- MSX2 VDP V9938 compatible graphics (JavaScript)
- R800 CPU compatible emulator (JavaScript)
- MSX-DOS 2 system call compatibility (JavaScript — no ROM or Microsoft system files)
- MSX-DOS system call compatibility (JavaScript — no Microsoft system files required, though it is also capable of booting genuine Microsoft MSX-DOS)
- PSG sound chip compatible (JavaScript)
- FM OPLL sound compatible (JavaScript)
- Web UI menu languages: English, Spanish, Japanese
- MSX system fonts: INTL (English, Spanish, French, Dutch, Italian), Brazilian, Russian, Japanese

## Supported Programs
- MSX-BASIC `xxxx.BAS` (JavaScript MSX-BASIC compatible interpreter)
- MSX-BASIC `USR` functions (JavaScript R800 emulator)
- MSX-BASIC `BLOAD "xxxx.bin",R` (JavaScript R800 emulator)
- MSX-DOS 2 `xxxx.COM` (JavaScript compatible system calls — e.g., MSX-C 1.2)
- MSX-DOS `xxxx.COM` (JavaScript compatible system calls — e.g., `ASM.COM` "MSX Self Assembler Rev 1.4", K. Nagai 1987)
- CP/M `xxxx.COM` (e.g., BDS C, M80/L80, ZSM, Z80ASM)
- MSX-DOS 1/2 `xxxx.BAT` (batch files via the JavaScript MSX-DOS 2 compatible shell)

## How It Differs from Traditional Emulators
The difference between traditional MSX emulators and NonromMSXweb is like the difference between **VMware** and **Wine**.  
Both can run Microsoft Windows applications on GNU/Linux,  
but there is one decisive difference:  
To run Windows apps in VMware, you must obtain and install a real copy of Microsoft Windows.  
Wine, on the other hand, does not require Microsoft Windows at all.  
NonromMSXweb is similar to Wine in that way:  
it requires **no original system ROMs and no original OS system files**.

## What Is Implemented
- MSX-BASIC compatible interpreter in JavaScript.
- MSX-BIOS compatible layer in JavaScript.
- MSX VDP (the equivalent of a modern GPU) in JavaScript.
- MSX-DOS 2 compatible system calls in JavaScript.
- R800/Z80 CPU emulator in JavaScript.

## What Becomes Unnecessary Thanks to the JavaScript System Layer
- No BIOS-ROM needed.
- No BASIC-ROM needed.
- No MSX-DOS 2 ROM needed.
- No MSX-DOS system files (`MSX-DOS.SYS`, `COMMAND.COM`) needed.
- No MSX-DOS 2 system files (`MSX-DOS2.SYS`, `COMMAND2.COM`) needed.
- Most of the redundant Z80 emulation overhead for OS and MSX-BASIC internals is eliminated.

## Advantages Over Traditional Emulators
- Avoids ROM copyright/licensing issues.
- Zero setup — just open and play.
- Less wasted execution since many system operations run natively in JavaScript rather than through Z80 emulation.
- No MSX boot wait time — no startup boot screen delay.
- Because the system lives on the JavaScript side, more free RAM is available in the MSX memory space, allowing large programs to run that would fail with Out-of-Memory errors elsewhere.
- Implementing the system layer in JavaScript enables a smoother, more modern workflow.
- Can leverage JavaScript's capabilities without having to imitate every weakness of the original hardware.

## Disadvantages Compared to Traditional Emulators
- Traditional emulators achieve higher hardware-level fidelity.
- Shorter track record.

Still—you can try it right now.
