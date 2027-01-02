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

## I am also developing C++ versions for Windows and other OSes. (They will be released sequentially.)

## Seeing Is Believing

### MSX-BASIC Sample Games
Please note that all of these are running on a **JavaScript MSX-BASIC compatible interpreter**, not on Microsoft's MSX-BASIC ROM.  
You can see just how high the compatibility is.

[MSXturboR and Sound Test](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/sndtest.bas)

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

[MSX-BASIC Game : SLIP STREAM](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/slipstr.bas)  
Side-scrolling obstacle-dodging game. V9958 H-Scroll.  
Up/Down arrow keys. Mouse control is also supported.


[MSX-BASIC Game: TRUBO DRIFT (car race)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/tdrift.bas)  
Keyborad and Mouse supported.

[MSX-BASIC Game : Beacon2 (PCM)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/beacon2.bas)  
A game where you shine a lighthouse beam to rescue ships in distress. Its purpose is to test whether
  SCREEN 10 and PCM sound work. Left/Right arrow keys. Mouse control is also supported.

[MSX-BASIC Game: Down River](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/downrive.bas)  
Navigate down the river without crashing into the banks. Left/Right arrow keys. Mouse supported.

[MSX-BASIC Game: Briks (Breakout)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/briks.bas)  
Left/Right arrow keys. Mouse supported.

[MSX-BASIC Game: Mole (Whack-a-Mole)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/mole.bas)  
Mouse controlled.

[MSX-BASIC Game: Quoridor (Board Game)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/quoridor.bas)  
Mouse supported. Reach the farthest row on your opponent's side to win. Move 1 square up, down, left, or right, or place a wall to block your opponent's path. Completely sealing off a player's route is forbidden—at least one path to the goal must remain open. There are 20 walls total (10 each); walls cannot overlap by even a single square. When face-to-face with your opponent with no wall between or behind them, you may jump straight over them; if a wall is directly behind them, you may step diagonally to either open side.

[MSX-BASIC Game: CHECKERS](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/checkers.bas)  
Play against the computer. Mouse supported.

[MSX-BASIC Game: REVERSI](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/reversi.bas)  
Play against the computer. Mouse supported.

[MSX-BASIC Game: GOMOKU (Five in a Row)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/gomoku.bas)  
Play against the computer. Mouse supported.

[MSX-BASIC Game: GO7 (GO 7x7)](https://masakioba.github.io/NonromMSXweb/?run=basicsrc/go7.bas)  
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
- MSX2 VDP V9958 compatible graphics (JavaScript)
- R800 CPU compatible emulator (JavaScript)
- MSX-DOS 2 system call compatibility (JavaScript — no ROM or Microsoft system files)
- MSX-DOS system call compatibility (JavaScript — no Microsoft system files required, though it is also capable of booting genuine Microsoft MSX-DOS)
- PCM sound chip compatible (Javscript)
- Konami SCC sound chip compatible (Javscript)
- MSX-AUDIO sound chip compatible (Javscript)
- MSX-MIDI sound chip compatible (Javscript)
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

**English** | [español](file_loading_guide_es.md) | [日本語 (Japanese)](file_loading_guide.md)

# NonromMSXweb File Loading & Launch Guide

This reference explains how to pass ROMs, disks, cassettes, single files, and BASIC samples to NonromMSXweb (`msxnorom.html`), as well as browser **CORS (Cross-Origin)** rules, `file://` restrictions, and other important caveats.

---

## Table of Contents
1. [Drive Layout and Storage Rules (A: / B: / C:)](#1-drive-layout-and-storage-rules-a--b--c)
2. [Loading Files via the UI](#2-loading-files-via-the-ui)
   - [Drag & Drop](#2-1-drag--drop)
   - ["ROM/DISK/CAS" Button](#2-2-romdiskcas-button)
   - ["Upload" Button](#2-3-upload-button)
   - [Drive Icons (A: / B: / C:)](#2-4-drive-icons-a--b--c)
   - [BASIC Sample Selector (`./basicsrc/`)](#2-5-basic-sample-selector-basicsrc)
   - [Paste / Edit Code (Clipboard / `Ctrl+V`)](#2-6-paste--edit-code-clipboard--ctrlv)
3. [Auto-Launch via URL Parameters](#3-auto-launch-via-url-parameters)
   - [Auto-Detect Launch (`?run=` / `?url=`)](#3-1-auto-detect-launch-run--url)
   - [WebMSX-Compatible Parameters](#3-2-webmsx-compatible-parameters)
   - [Default DOS 2 Boot (`?d=1`)](#3-3-default-dos-2-boot-d1)
   - [Shared BASIC Source URL (`#b=`)](#3-4-shared-basic-source-url-b)
4. [Behavior by File Type](#4-behavior-by-file-type)
   - [ROM Cartridges (`.rom`)](#4-1-rom-cartridges-rom)
   - [Floppy Disk Images (`.dsk`)](#4-2-floppy-disk-images-dsk)
   - [Cassette Tapes (`.cas`)](#4-3-cassette-tapes-cas)
   - [ZIP Archives (`.zip`)](#4-4-zip-archives-zip)
   - [Single Files (`.bas` / `.bin` / `.com` / Other)](#4-5-single-files-bas--bin--com--other)
5. [Running and Exporting Files Between BASIC and MSX-DOS 2](#5-running-and-exporting-files-between-basic-and-msx-dos-2)
6. [CORS (Cross-Origin), `file://` Restrictions, and HTTPS Notes](#6-cors-cross-origin-file-restrictions-and-https-notes)
7. [Common Issues and Troubleshooting](#7-common-issues-and-troubleshooting)

---

## 1. Drive Layout and Storage Rules (A: / B: / C:)

| Drive | Purpose | Persistence | Notes |
|---|---|---|---|
| **A:** | Floppy Disk 1 (`.dsk` / virtual disk `.zip`) | None (in memory) | Overwritten when swapped |
| **B:** | Floppy Disk 2 (`.dsk` / virtual disk `.zip`) | None (in memory) | Used for multi-disk software, etc. |
| **C:** | Browser built-in storage (IndexedDB) | **Persistent** | Shared between BASIC and MSX-DOS 2; supports subdirectories |

- **Bundled initial files (`C:`)**: On first launch only, `CR3.BIN`, `CR3.COM`, and `SPC3.COM` are copied from `msx_r800.js` to `C:` (if deleted later, they are not re-copied).
- **Keep `C:` clean**: `.rom`, `.dsk`, `.cas`, `.zip`, as well as `.bin`, `.com`, and `.bas` launched via `?run=`, execute **entirely in memory and are never saved to `C:` (IndexedDB)**.

---

## 2. Loading Files via the UI

### 2-1. Drag & Drop
Drop any file anywhere on the screen; it is handled automatically based on the active mode, file extension, and header bytes.

- **When dropped on the MSX-BASIC screen**
  - `.rom` (or ≥ 8 KB binary with `AB` header at `0x0000` or `0x4000`) → Boots as a ROM in memory (not saved to `C:`)
  - `.dsk` → Opens drive selection / "Insert only or Boot" modal (not saved to `C:`)
  - `.cas` (or MSX CAS header) → Inserts cassette and auto-boots (not saved to `C:`)
  - `.zip` → Boots contained ROM/DSK/CAS or mounts as a virtual FAT12 disk (see [4-4](#4-4-zip-archives-zip))
  - `.bas` / `.txt` → **Saves to drive `C:`** and simultaneously **loads into BASIC memory (`LIST`)** (tokenized `0xFF` binaries are automatically detokenized)
  - `.bin` / `.com` / `.dat` / other → **Saves to drive `C:`**
  - `.jsonl` → Imports as a JSONL program collection
- **When dropped on the MSX-DOS 2 screen**
  - `.rom` / `.dsk` / `.cas` / `.zip` / `.jsonl` → Automatically forwarded to the MSX side for booting/handling (automatically exits DOS 2 to the MSX screen when booting ROM/DSK/CAS)
  - Any other regular file (`.com`, `.bin`, `.bas`, `.c`, `.asm`, `.h`, `.bat`, `.txt`, etc.) → **Saved directly to the currently active drive and directory in DOS 2**

### 2-2. "ROM/DISK/CAS" Button
- Supported extensions: `.rom` / `.dsk` / `.cas` / `.zip`
- Selects a file from your local PC and launches it immediately (even if a BASIC program is running or DOS 2 mode is active, it stops/switches cleanly first and resets the color palette to `15,4,4`).

### 2-3. "Upload" Button
- Performs the exact same handling as Drag & Drop. Supports selecting multiple files at once.

### 2-4. Drive Icons (A: / B: / C:)
- Click the **A:** or **B:** icon at the bottom of the screen to target that specific drive for inserting `.dsk` / `.zip`, booting, booting MSX-DOS, listing `FILES`, or ejecting.
- Click the **C:** icon to view and manage files in browser storage.

### 2-5. BASIC Sample Selector (`./basicsrc/`)
The dropdown (`Select BASIC Sample...`) supports both inline arrays in HTML and **automatic loading of external `.bas` files**.

- Add `<option value="xxxx.bas">Title</option>` to `<select id="sample-select">` in HTML, or set `key: 'xxxx.bas'` in `SAMPLE_PROGRAMS`, and selecting it will fetch **`./basicsrc/xxxx.bas`** via `fetch()` and run it automatically.
- Supports both ASCII / UTF-8 (with or without BOM) and MSX tokenized binary (`.bas` starting with `0xFF`).
- Automatically resets the 16-color palette and screen colors (`15,4,4`) right before execution.
- **Note**: Because it uses `fetch()`, external `.bas` loading only works over `http://` / `https://` servers (not when opened directly via `file://`; see [Section 6](#6-cors-cross-origin-file-restrictions-and-https-notes)).

### 2-6. Paste / Edit Code (Clipboard / `Ctrl+V`)
- Press `Ctrl+V` on the screen or click **Paste** to load BASIC source from the clipboard.
- If a program is already in memory and you paste numbered lines, a confirmation modal appears with **Clear & Paste (NEW + Paste)**, **Append / Merge with existing lines**, and **Cancel** (if memory is empty, it pastes immediately).

---

## 3. Auto-Launch via URL Parameters

Both query strings (`?`) and hash fragments (`#`) are supported, and parameter names are case-insensitive.

### 3-1. Auto-Detect Launch (`?run=` / `?url=`)
Automatically detects the format from the extension and header bytes, and **executes directly in memory without saving to `C:`**.

```text
https://example.com/NonromMSXweb/?run=basicsrc/rikko.bas
https://example.com/NonromMSXweb/?run=games/spc3.com
https://example.com/NonromMSXweb/?run=games/cr3.bin
https://example.com/NonromMSXweb/?run=games/1942.rom
https://example.com/NonromMSXweb/?run=games/arctic.zip
https://example.com/NonromMSXweb/?run=games/tape.cas
```

| Format | `?run=` Behavior | Saved to `C:`? |
|---|---|---|
| `.bas` | Detokenize / UTF-8 decode → reset colors → auto-run in BASIC | No |
| `.bin` | Reset colors → execute `BLOAD ,R` directly from memory | No |
| `.com` | Switch to MSX-DOS 2 → execute `.COM` directly from memory | No |
| `.rom` | Auto-switch to 3.58 MHz → boot cartridge ROM | No |
| `.dsk` | Mount to `A:` → boot disk (boot sector / `AUTOEXEC.BAS` / MSX-DOS) | No |
| `.cas` | Insert cassette → auto-boot according to leading file type | No |
| `.zip` | Inspect archive contents → single-file boot or virtual FAT12 disk (see [4-4](#4-4-zip-archives-zip)) | No |

### 3-2. WebMSX-Compatible Parameters

| Purpose | Parameter Name (any alias accepted) |
|---|---|
| Boot ROM | `ROM`, `ROM_URL`, `CARTRIDGE1`, `CARTRIDGE1_URL` |
| Boot Disk A: | `DISK`, `DISK_URL`, `DISKA`, `DISKA_URL`, `DISKA_FILES_URL` |
| Insert Disk B: only (combinable with A:) | `DISKB`, `DISKB_URL`, `DISKB_FILES_URL` |
| Boot Cassette | `TAPE`, `TAPE_URL`, `CAS`, `CAS_URL`, `CASSETTE_URL` |
| Run a specific `.BAS` after mounting disk | `BASIC_RUN` (e.g. `?DISK=demo.zip&BASIC_RUN=GAME.BAS`) |

Examples:
```text
?CARTRIDGE1_URL=games/1942.zip
?DISKA_URL=games/disk1.zip&DISKB_URL=games/disk2.zip
?TAPE_URL=games/game_cas.zip
?DISK=games/pack.zip&BASIC_RUN=MAIN.BAS
```

### 3-3. Default DOS 2 Boot (`?d=1`)
- When `?d=1` (or `&d=1` / `#d=1`) is specified and no ROM, disk, cassette, `?run=`, or `#b=` parameter is present, NonromMSXweb **boots into MSX-DOS 2 by default**.
```text
https://example.com/NonromMSXweb/?d=1
```

### 3-4. Shared BASIC Source URL (`#b=`)
- Format generated by the toolbar's Share URL button:
```text
#b=<compressed or URL-encoded BASIC source>
#b=<source>&run=0   (load only, do not auto-run)
```
Note: When `b=` is present, `run=0` / `run=1` acts as an auto-run boolean flag and does not conflict with media launch `?run=`.

---

## 4. Behavior by File Type

### 4-1. ROM Cartridges (`.rom`)
- Automatically detects MegaROM mappers (ASCII8, ASCII16, Konami, Konami SCC, etc.) and launches at 3.58 MHz clock speed.
- Can also be launched from BASIC via `ROM "file.rom"`.

### 4-2. Floppy Disk Images (`.dsk`)
- Supports 720 KB / 360 KB FAT12 disk images as well as game disks with custom boot loaders.
- Checks boot sector first; for standard FAT12 disks without a custom boot sector, boots MSX-DOS if `MSXDOS.SYS` + `COMMAND.COM` are present, runs `AUTOEXEC.BAS` in BASIC if present, or lists files otherwise.
- When launched via URL, the confirmation modal is skipped and the disk boots immediately from `A:`.

### 4-3. Cassette Tapes (`.cas`)
- Automatically recognizes standard `.CAS` headers (`1F A6 DE BA CC 13 7D 74`).
- On auto-boot, inspects the first file type and runs:
  - BINARY (`0xD0`) → `BLOAD "CAS:",R`
  - TOKENIZED BASIC (`0xD3`) → `CLOAD` + `RUN`
  - ASCII (`0xEA`) → `RUN "CAS:"`
- From BASIC, supports `CLOAD`, `CLOAD?`, `CSAVE`, `LOAD "CAS:"`, `SAVE "CAS:"`, `RUN "CAS:"`, `BLOAD "CAS:",R`, `BSAVE "CAS:"`, and `MOTOR ON|OFF`.

### 4-4. ZIP Archives (`.zip`)
Behavior branches automatically depending on what is inside the ZIP:

1. **Exactly one `.rom`, `.dsk`, or `.cas` inside the ZIP**
   - `.rom`, `.cas`, and URL-launched `.dsk` boot immediately with no confirmation dialog.
   - A locally opened ZIP containing a `.dsk` prompts you to choose drive A:/B: and "Insert only" or "Boot".
2. **Multiple `.rom` / `.dsk` / `.cas` files inside the ZIP**
   - Opens a selection modal so you can pick which file to boot or insert.
3. **No `.rom` / `.dsk` / `.cas` inside the ZIP (e.g., program + multiple data files)**
   - **Mounts all contained files together as a virtual 720 KB FAT12 floppy disk on `A:`** (limits: 700 KB uncompressed, 112 files, 2 MB compressed).
   - If `AUTOEXEC.BAS` is included, it runs automatically (and can read bundled `.DAT`, `.BIN`, etc. directly from `A:`).
   - To auto-run a `.BAS` file other than `AUTOEXEC.BAS`, use `?DISK=pack.zip&BASIC_RUN=GAME.BAS`.
   - If `MSXDOS.SYS` + `COMMAND.COM` are included, MSX-DOS boots automatically.

### 4-5. Single Files (`.bas` / `.bin` / `.com` / Other)

| Extension | Local Drag & Drop / Upload | URL (`?run=`) |
|---|---|---|
| `.bas` | Saved to `C:` + loaded into BASIC memory (`LIST`, no auto-run) | Loaded & auto-run in memory without saving to `C:` |
| `.bin` | Saved to `C:` (run with `BLOAD "C:NAME.BIN",R`) | Direct in-memory `BLOAD ,R` without saving to `C:` |
| `.com` | Saved to `C:` (run with `NAME.COM` from DOS 2 or BASIC) | Switches to DOS 2 & runs in memory without saving to `C:` |
| `.c` / `.asm` / `.txt` etc. | Saved to `C:\` from BASIC screen, or current directory from DOS 2 screen | — |

---

## 5. Running and Exporting Files Between BASIC and MSX-DOS 2

- **BASIC → DOS 2**
  - Run `DOS2` or `CALL SYSTEM` (`_SYSTEM`) to enter the DOS 2 shell.
  - Typing a `.com` filename such as `spc3.com` or `A:TEST.COM` automatically switches to DOS 2 and executes it.
  - Supports `FILES "*.BAS"`, `KILL "*.TMP"`, `CALL CD("SUB")`, `CALL MD("SUB")`, and `CALL RD("SUB")`.
- **DOS 2 → BASIC**
  - Typing `xxxx.bas` (`.bas` extension required) switches to BASIC and runs the program automatically (does not return to DOS 2).
  - Typing `bload "cr3.bin",r` switches to BASIC and executes `BLOAD`.
- **Downloading (exporting) to your PC**
  - BASIC: `DOWNLOAD "filename"` (tokenized `.BAS` files are automatically converted to ASCII text on download)
  - DOS 2: `DOWNLOAD filename`
- **Resetting colors**
  - In both BASIC and DOS 2: `COLRESET` (resets the 16-color RGB palette plus foreground/background/border colors to `15,4,4`; standard `COLOR=NEW` / `COLOR=RESTORE` also work in BASIC just like a real MSX2).

---

## 6. CORS (Cross-Origin), `file://` Restrictions, and HTTPS Notes

Due to browser security rules, features that rely on `fetch()` (`?run=`, WebMSX URL parameters, and `./basicsrc/` loading in `Select BASIC Sample...`) are subject to the following constraints:

### 6-1. CORS (Cross-Origin Resource Sharing)
- **Same origin (same scheme, domain, and port): always works**
  - Example: Loading `basicsrc/rikko.bas` or `games/spc3.com` from an HTML page hosted on `https://masakioba.github.io/NonromMSXweb/` will never trigger a CORS error.
- **External domains (cross-origin URLs)**
  - Works only if the remote server returns an **`Access-Control-Allow-Origin: *`** header (or explicitly allows your origin).
  - If the external server does not send CORS headers, the browser blocks the request with **`Failed to fetch` (CORS error)**.
  - **Recommended approach**: Host your files on the **same server as NonromMSXweb (e.g., GitHub Pages)** and reference them with relative paths.

### 6-2. Opening Locally via `file://`
- If you double-click `msxnorom.html` in File Explorer and open it as **`file:///...`**, Chrome, Edge, and Firefox treat local files as opaque origins and **block all `fetch()` requests — even `./basicsrc/xxxx.bas` in the very same folder** (`Failed to fetch`).
- **How to test locally on your PC**:
  - Local file selection (Drag & Drop, **ROM/DISK/CAS**, and **Upload** buttons) works even over `file://`.
  - To test `./basicsrc/` samples or `?run=` URL launches locally, start a simple local HTTP server in the folder and open `http://localhost:8000/msxnorom.html`:
    ```powershell
    python -m http.server 8000
    ```

### 6-3. HTTPS and Mixed Content
- When NonromMSXweb is served over **`https://`** (such as GitHub Pages), passing an unencrypted **`http://`** external URL in a parameter will be blocked by the browser's Mixed Content policy.
- Always use **`https://`** for external URLs, or use relative paths on the same server.

### 6-4. Case Sensitivity on Servers (Linux / GitHub Pages)
- Windows does not distinguish between `RIKKO.BAS` and `rikko.bas`, but **GitHub Pages and Linux servers are strictly case-sensitive**.
- Make sure filenames and folder names in `<option value="rikko.bas">` and `?run=basicsrc/rikko.bas` match the exact casing on the server.

### 6-5. Browser Audio Autoplay Policy on Direct URL Launch
- When opening a game directly via URL, browsers keep `AudioContext` `suspended` until the user's first click or key press, so audio begins after the first interaction.
- To prevent BASIC programs waiting on `IF PLAY(0) THEN ...` from freezing while audio is suspended, NonromMSXweb includes a real-time wall-clock fallback and automatically calls `resume()` on the first user gesture.

---

## 7. Common Issues and Troubleshooting

| Symptom | Likely Cause | Solution |
|---|---|---|
| `Failed to fetch` (Sample selector / `?run=`) | 1. Opened directly via `file://` 2. External domain blocked by CORS 3. `http://` URL requested from an `https://` page | Open via an HTTP/HTTPS server; host files on the same origin; use `https://` |
| `HTTP 404` | File placed in the wrong folder, or uppercase/lowercase mismatch on Linux/GitHub Pages | Verify the path (e.g., directly inside `basicsrc/`) and exact filename casing |
| Old behavior persists after updating files on the server | Browser cache | Hard-reload with `Ctrl + F5` |
| Uploaded `.bas` does not appear on `C:` | Cached older version, or DOS 2 current directory is different | On the latest version it saves automatically to `C:\`; verify with `FILES "C:"` |
| Screen colors look wrong after switching to another game | Previous game changed the color palette or ran `COLOR 15,1,1` | Run `COLRESET` in BASIC or DOS 2 (automatically executed on sample selection and ROM/DSK launch) |
