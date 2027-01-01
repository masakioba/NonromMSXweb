/* =============================================================================
   MSX R800 / Z80 CPU Emulator & MSX-BIOS Host Bridge (Wine-style)
   -----------------------------------------------------------------------------
   Z80 / R800 CPU core derived from masakioba/msx-dos2-vm (msxdos2vm.html):
     https://github.com/masakioba/msx-dos2-vm
   Adapted as a standalone module for msx2_basic.html with:
     - Full 8080 / Z80 / R800 (MULUB / MULUW) instruction set
     - Flat 64KB RAM shared with MSX-BASIC (PEEK / POKE / USR / BLOAD / BSAVE)
     - High-level MSX-BIOS interception (VDP/VRAM, Console, Input, PSG, Slot)
     - Direct I/O port bridge (VDP &H98/&H99, PSG &HA0-&HA2, FM OPLL &H7C/&H7D)
   ============================================================================= */
(function (root) {
  'use strict';

  // MSX Keyboard Matrix mapping (row 0..10 -> 8 key codes, bit 0..7; active low)
  const MSX_KEY_MATRIX = [
    ['Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'],              // Row 0
    ['Digit8', 'Digit9', 'Minus', 'Equal', 'Backslash', 'BracketLeft', 'BracketRight', 'Semicolon'], // Row 1
    ['Quote', 'Backquote', 'Comma', 'Period', 'Slash', null, 'KeyA', 'KeyB'],                      // Row 2
    ['KeyC', 'KeyD', 'KeyE', 'KeyF', 'KeyG', 'KeyH', 'KeyI', 'KeyJ'],                              // Row 3
    ['KeyK', 'KeyL', 'KeyM', 'KeyN', 'KeyO', 'KeyP', 'KeyQ', 'KeyR'],                              // Row 4
    ['KeyS', 'KeyT', 'KeyU', 'KeyV', 'KeyW', 'KeyX', 'KeyY', 'KeyZ'],                              // Row 5
    ['ShiftLeft', 'ControlLeft', 'AltLeft', 'CapsLock', 'AltRight', 'F1', 'F2', 'F3'],             // Row 6
    ['F4', 'F5', 'Escape', 'Tab', 'Pause', 'Backspace', 'End', 'Enter'],                           // Row 7
    ['Space', 'Home', 'Insert', 'Delete', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'],      // Row 8
    ['NumpadMultiply', 'NumpadAdd', 'NumpadDivide', 'Numpad0', 'Numpad1', 'Numpad2', 'Numpad3', 'Numpad4'], // Row 9
    ['Numpad5', 'Numpad6', 'Numpad7', 'Numpad8', 'Numpad9', 'NumpadSubtract', 'NumpadComma', 'NumpadDecimal'] // Row 10
  ];

  /* ===========================================================================
     MSX1 / MSX2 ROM Cartridge & MegaROM Mapper Engine
     Supports:
       - Flat 8KB / 16KB / 32KB / 48KB / 64KB ROMs (with "AB" header detection)
       - ASCII8 (8KB banks: &H6000 / &H6800 / &H7000 / &H7800)
       - ASCII16 (16KB banks: &H6000 / &H7000)
       - KONAMI (8KB banks: fixed bank 0 + &H6000 / &H8000 / &HA000)
       - KONAMI_SCC (8KB banks: &H5000 / &H7000 / &H9000 / &HB000)
     =========================================================================== */
  class MSXCartridge {
    constructor(romBytes, forcedMapper = 'AUTO') {
      this.rom = (romBytes instanceof Uint8Array) ? romBytes : new Uint8Array(romBytes || 0);
      this.size = this.rom.length;
      this.header = this.detectHeader();
      this.mapper = (forcedMapper && forcedMapper.toUpperCase() !== 'AUTO')
        ? forcedMapper.toUpperCase()
        : this.detectMapper();

      this.numBanks8 = Math.max(1, Math.ceil(this.size / 8192));
      this.numBanks16 = Math.max(1, Math.ceil(this.size / 16384));
      this.banks8 = [0, 1 % this.numBanks8, 2 % this.numBanks8, 3 % this.numBanks8];
      this.banks16 = [0, 0];
      this.sccEnabled = false;
      this.sccPlusEnabled = false;
      this.sccPlusModeReg = 0;

      if (this.mapper === 'ASCII8') {
        this.banks8 = [0, 0, 0, 0];
      } else if (this.mapper === 'ASCII16') {
        this.banks16 = [0, 0];
      } else if (this.mapper === 'KONAMI' || this.mapper === 'KONAMI_SCC') {
        this.banks8 = [0, 1 % this.numBanks8, 2 % this.numBanks8, 3 % this.numBanks8];
      }
    }

    detectHeader() {
      const read16 = (off) => (off + 1 < this.size) ? (this.rom[off] | (this.rom[off + 1] << 8)) : 0;
      const checkAt = (off) => {
        if (off + 16 <= this.size && this.rom[off] === 0x41 && this.rom[off + 1] === 0x42) {
          return {
            hasAB: true,
            headerOffset: off,
            initAddr: read16(off + 2),
            statementAddr: read16(off + 4),
            deviceAddr: read16(off + 6),
            textAddr: read16(off + 8)
          };
        }
        return null;
      };
      // Check offset 0x0000 first, then 0x4000 (48KB/64KB ROMs starting at page 0)
      const h0 = checkAt(0x0000);
      if (h0 && (h0.initAddr !== 0 || h0.textAddr !== 0)) return h0;
      const h4 = checkAt(0x4000);
      if (h4) return h4;
      if (h0) return h0;
      return { hasAB: false, headerOffset: 0, initAddr: 0x4000, statementAddr: 0, deviceAddr: 0, textAddr: 0 };
    }

    detectMapper() {
      if (this.size <= 32768) return 'FLAT';
      if (this.size === 49152) {
        return this.header.headerOffset === 0x4000 || (this.header.initAddr > 0 && this.header.initAddr < 0x4000)
          ? 'FLAT48_0' : 'FLAT48_1';
      }
      // Opcode-frequency heuristic scanning LD (nn), A (0x32 lo hi) instructions
      let c5000 = 0, c6000 = 0, c6800 = 0, c7000 = 0, c7800 = 0, c8000 = 0, c9000 = 0, cA000 = 0, cB000 = 0;
      const scanLen = Math.min(this.size - 2, 65536);
      for (let i = 0; i < scanLen; i++) {
        if (this.rom[i] !== 0x32) continue;
        const addr = this.rom[i + 1] | (this.rom[i + 2] << 8);
        if (addr === 0x5000) c5000++;
        else if (addr === 0x6000) c6000++;
        else if (addr === 0x6800) c6800++;
        else if (addr === 0x7000) c7000++;
        else if (addr === 0x7800) c7800++;
        else if (addr === 0x8000) c8000++;
        else if (addr === 0x9000) c9000++;
        else if (addr === 0xA000) cA000++;
        else if (addr === 0xB000) cB000++;
      }
      const total = c5000 + c6000 + c6800 + c7000 + c7800 + c8000 + c9000 + cA000 + cB000;
      if (this.size === 65536 && total === 0 && this.header.headerOffset === 0x4000) {
        return 'FLAT64';
      }
      const sccScore = c5000 * 2 + c7000 + c9000 * 2 + cB000 * 2;
      const konamiScore = c6000 + c8000 * 2 + cA000 * 2;
      const ascii8Score = (c6800 > 0 || c7800 > 0) ? (c6000 + c6800 * 2 + c7000 + c7800 * 2) : 0;
      const ascii16Score = (c6800 === 0 && c7800 === 0 && c8000 === 0 && c9000 === 0 && cA000 === 0 && cB000 === 0)
        ? (c6000 * 2 + c7000 * 2) : 0;

      let best = 'ASCII8';
      let bestScore = ascii8Score;
      if (sccScore > bestScore) { best = 'KONAMI_SCC'; bestScore = sccScore; }
      if (konamiScore > bestScore) { best = 'KONAMI'; bestScore = konamiScore; }
      if (ascii16Score > bestScore) { best = 'ASCII16'; bestScore = ascii16Score; }
      return bestScore > 0 ? best : (this.size === 65536 ? 'FLAT64' : 'ASCII8');
    }

    getEntryPoint() {
      if (this.header.initAddr) return this.header.initAddr;
      return 0x4000;
    }

    readRomOffset(off) {
      if (off < 0 || off >= this.size) return 0xFF;
      return this.rom[off];
    }

    readByte(addr16) {
      const a = addr16 & 0xFFFF;
      const page = (a >> 14) & 3;
      const offInPage = a & 0x3FFF;
      if (this.mapper === 'FLAT') {
        if (page === 0 || page === 3) return 0xFF;
        if (this.size <= 8192) return this.readRomOffset(a & 0x1FFF);
        if (this.size <= 16384) return this.readRomOffset(offInPage);
        // 32KB: page 1 -> 0x0000..0x3FFF, page 2 -> 0x4000..0x7FFF
        return this.readRomOffset((page === 1 ? 0 : 0x4000) + offInPage);
      }
      if (this.mapper === 'FLAT48_0' || this.mapper === 'FLAT64') {
        return this.readRomOffset(a);
      }
      if (this.mapper === 'FLAT48_1') {
        if (page === 0) return 0xFF;
        return this.readRomOffset(a - 0x4000);
      }
      if (page === 0 || page === 3) return 0xFF;
      if (this.mapper === 'ASCII16') {
        const b = this.banks16[page - 1] % this.numBanks16;
        return this.readRomOffset(b * 16384 + offInPage);
      }
      // 8KB bank mappers: ASCII8, KONAMI, KONAMI_SCC
      const slot8 = ((a - 0x4000) >> 13) & 3;
      const b = this.banks8[slot8] % this.numBanks8;
      return this.readRomOffset(b * 8192 + (a & 0x1FFF));
    }

    copyRomSlice(romOff, dest, destOff, len) {
      if (romOff >= this.size || romOff < 0) {
        dest.fill(0xFF, destOff, destOff + len);
        return;
      }
      const avail = Math.min(len, this.size - romOff);
      dest.set(this.rom.subarray(romOff, romOff + avail), destOff);
      if (avail < len) dest.fill(0xFF, destOff + avail, destOff + len);
    }

    readPage(pageIdx, dest) {
      const p = pageIdx & 3;
      if (this.mapper === 'FLAT') {
        if (p === 0 || p === 3) { dest.fill(0xFF); return; }
        if (this.size <= 8192) {
          this.copyRomSlice(0, dest, 0, 8192);
          this.copyRomSlice(0, dest, 8192, 8192);
        } else if (this.size <= 16384) {
          this.copyRomSlice(0, dest, 0, 16384);
        } else {
          this.copyRomSlice(p === 1 ? 0 : 16384, dest, 0, 16384);
        }
        return;
      }
      if (this.mapper === 'FLAT48_0' || this.mapper === 'FLAT64') {
        this.copyRomSlice(p * 16384, dest, 0, 16384);
        return;
      }
      if (this.mapper === 'FLAT48_1') {
        if (p === 0) { dest.fill(0xFF); return; }
        this.copyRomSlice((p - 1) * 16384, dest, 0, 16384);
        return;
      }
      if (p === 0 || p === 3) { dest.fill(0xFF); return; }
      if (this.mapper === 'ASCII16') {
        const b = this.banks16[p - 1] % this.numBanks16;
        this.copyRomSlice(b * 16384, dest, 0, 16384);
        return;
      }
      // 8KB bank mappers: ASCII8, KONAMI, KONAMI_SCC
      const s0 = (p - 1) * 2;
      const b0 = this.banks8[s0] % this.numBanks8;
      const b1 = this.banks8[s0 + 1] % this.numBanks8;
      this.copyRomSlice(b0 * 8192, dest, 0, 8192);
      this.copyRomSlice(b1 * 8192, dest, 8192, 8192);
    }

    write(addr16, val) {
      const a = addr16 & 0xFFFF;
      const v = val & 0xFF;
      const setBank8 = (slot8, raw) => {
        const nb = raw % this.numBanks8;
        if (this.banks8[slot8] === nb) return null;
        this.banks8[slot8] = nb;
        return { base: 0x4000 + slot8 * 8192, len: 8192, romOff: nb * 8192 };
      };
      const setBank16 = (slot16, raw) => {
        const nb = raw % this.numBanks16;
        if (this.banks16[slot16] === nb) return null;
        this.banks16[slot16] = nb;
        return { base: 0x4000 + slot16 * 16384, len: 16384, romOff: nb * 16384 };
      };
      if (this.mapper === 'ASCII8') {
        if (a >= 0x6000 && a < 0x6800) return setBank8(0, v);
        if (a >= 0x6800 && a < 0x7000) return setBank8(1, v);
        if (a >= 0x7000 && a < 0x7800) return setBank8(2, v);
        if (a >= 0x7800 && a < 0x8000) return setBank8(3, v);
        return null;
      }
      if (this.mapper === 'ASCII16') {
        if (a >= 0x6000 && a < 0x6800) return setBank16(0, v);
        if (a >= 0x7000 && a < 0x7800) return setBank16(1, v);
        return null;
      }
      if (this.mapper === 'KONAMI') {
        if (a >= 0x6000 && a < 0x8000) return setBank8(1, v);
        if (a >= 0x8000 && a < 0xA000) return setBank8(2, v);
        if (a >= 0xA000 && a < 0xC000) return setBank8(3, v);
        return null;
      }
      if (this.mapper === 'KONAMI_SCC') {
        if (a >= 0xBFFE && a <= 0xBFFF) {
          this.sccPlusModeReg = v;
          this.sccPlusEnabled = ((v & 0x20) !== 0) && ((this.banks8[3] & 0x80) !== 0);
          return null;
        }
        if (a >= 0x5000 && a < 0x5800) return setBank8(0, v);
        if (a >= 0x7000 && a < 0x7800) return setBank8(1, v);
        if (a >= 0x9000 && a < 0x9800) {
          this.sccEnabled = ((this.sccPlusModeReg & 0x20) === 0) && ((v & 0x3F) === 0x3F);
          if (!this.sccEnabled) return setBank8(2, v);
          return null;
        }
        if (a >= 0xB000 && a < 0xB800) {
          this.sccPlusEnabled = ((this.sccPlusModeReg & 0x20) !== 0) && ((v & 0x80) !== 0);
          if (!this.sccPlusEnabled) return setBank8(3, v);
          return null;
        }
        return null;
      }
      return null;
    }

    isSccAddr(addr16) {
      if (this.mapper !== 'KONAMI_SCC') return false;
      const a = addr16 & 0xFFFF;
      if (this.sccEnabled && a >= 0x9800 && a < 0x9900) return true;
      if (this.sccPlusEnabled && a >= 0xB800 && a < 0xB900) return true;
      return false;
    }
  }

  /* ===========================================================================
     MSX Virtual Floppy Disk Image (.DSK) & FAT12 Filesystem Engine
     Supports:
       - Raw 512-byte sector I/O (PHYDIO &H0144 / Disk-ROM &H4010) for custom
         non-FAT12 & FAT12 bootloaders (360KB / 720KB / arbitrary .DSK)
       - Standard MSX FAT12 root directory & 12-bit cluster chain reading
         (for Disk-BASIC AUTOEXEC.BAS, FILES, BLOAD, LOAD)
     =========================================================================== */
  class MSXDiskImage {
    constructor(dskBytes, name = 'DISK.DSK') {
      this.data = (dskBytes instanceof Uint8Array) ? new Uint8Array(dskBytes) : new Uint8Array(dskBytes || 0);
      this.name = String(name || 'DISK.DSK').toUpperCase();
      this.sectorSize = 512;
      this.sectorCount = Math.floor(this.data.length / 512);
      this.bpb = this.parseBpb();
    }

    readSector(secNum) {
      if (secNum < 0 || secNum >= this.sectorCount) return null;
      const off = secNum * 512;
      return this.data.subarray(off, off + 512);
    }

    writeSector(secNum, src512) {
      if (secNum < 0 || secNum >= this.sectorCount) return false;
      const off = secNum * 512;
      this.data.set(src512.subarray(0, 512), off);
      return true;
    }

    inspectBootSector() {
      if (this.data.length < 512) {
        return { hasBootJump: false, isStockMsxDosBoot: false, entryAddr: 0xC01E, mediaId: 0xF9 };
      }
      const b0 = this.data[0];
      const hasBootJump = (b0 === 0xEB || b0 === 0xE9 || b0 === 0xC3);
      // Detect stock MSX-DOS / Disk-BASIC boot sector that only searches for "MSXDOS  SYS"
      let bootAscii = '';
      for (let i = 0; i < 512; i++) {
        const c = this.data[i];
        bootAscii += (c >= 32 && c <= 126) ? String.fromCharCode(c) : ' ';
      }
      const hasMsxDosSysStr = bootAscii.includes('MSXDOS  SYS');
      // If entry byte at 0x1E is RET (0xC9) or SCF+RET (0x37 0xC9), it's a non-booting data disk
      const b1e = this.data[0x1E];
      const isImmediateRet = (b1e === 0xC9) || (b1e === 0x37 && this.data[0x1F] === 0xC9) || (b1e === 0x00 && this.data[0x1F] === 0x00);
      const mediaId = (this.data.length >= 513 && this.data[512] >= 0xF8) ? this.data[512] : (this.data[0x15] || 0xF9);
      return {
        hasBootJump: hasBootJump && !isImmediateRet,
        isStockMsxDosBoot: hasMsxDosSysStr,
        entryAddr: 0xC01E,
        mediaId
      };
    }

    parseBpb() {
      const is360 = this.data.length <= 368640;
      const def = {
        bytesPerSec: 512,
        secPerClus: 2,
        reservedSec: 1,
        numFats: 2,
        rootEntries: 112,
        totalSectors: this.sectorCount || (is360 ? 720 : 1440),
        mediaId: is360 ? 0xF8 : 0xF9,
        secPerFat: is360 ? 2 : 3
      };
      if (this.data.length < 1024) return def;
      const r16 = (o) => this.data[o] | (this.data[o + 1] << 8);
      const bps = r16(0x0B);
      const spc = this.data[0x0D];
      const res = r16(0x0E);
      const nf = this.data[0x10];
      const root = r16(0x11);
      const tot = r16(0x13);
      const mid = this.data[0x15];
      const spf = r16(0x16);
      if (bps === 512 && spc >= 1 && spc <= 8 && res >= 1 && nf >= 1 && nf <= 2 && root >= 16 && root <= 512 && spf >= 1 && spf <= 12) {
        return {
          bytesPerSec: bps, secPerClus: spc, reservedSec: res, numFats: nf,
          rootEntries: root, totalSectors: tot || def.totalSectors, mediaId: mid || def.mediaId, secPerFat: spf
        };
      }
      // Fallback via FAT[0] media descriptor byte for older MSX1 disks lacking BPB
      const fat0 = this.data[512];
      if (fat0 === 0xF8) return { ...def, mediaId: 0xF8, secPerFat: 2, totalSectors: 720 };
      if (fat0 === 0xF9) return { ...def, mediaId: 0xF9, secPerFat: 3, totalSectors: 1440 };
      return def;
    }

    isFat12() {
      if (this.data.length < 4096) return false;
      const fatOff = this.bpb.reservedSec * 512;
      if (fatOff + 3 > this.data.length) return false;
      const m = this.data[fatOff];
      return m >= 0xF0 && this.data[fatOff + 1] === 0xFF && this.data[fatOff + 2] === 0xFF;
    }

    getFat12Entry(cluster) {
      const fatOff = this.bpb.reservedSec * 512;
      const idx = fatOff + Math.floor((cluster * 3) / 2);
      if (idx + 1 >= this.data.length) return 0xFFF;
      const raw = this.data[idx] | (this.data[idx + 1] << 8);
      return (cluster & 1) ? ((raw >> 4) & 0x0FFF) : (raw & 0x0FFF);
    }

    listFiles() {
      if (!this.isFat12()) return [];
      const b = this.bpb;
      const rootStart = (b.reservedSec + b.numFats * b.secPerFat) * b.bytesPerSec;
      const files = [];
      for (let i = 0; i < b.rootEntries; i++) {
        const off = rootStart + i * 32;
        if (off + 32 > this.data.length) break;
        const first = this.data[off];
        if (first === 0x00) break;
        if (first === 0xE5) continue;
        const attr = this.data[off + 11];
        if ((attr & 0x08) || (attr & 0x10)) continue; // Volume label or directory
        let base = '';
        for (let j = 0; j < 8; j++) base += String.fromCharCode(this.data[off + j]);
        let ext = '';
        for (let j = 8; j < 11; j++) ext += String.fromCharCode(this.data[off + j]);
        base = base.trim();
        ext = ext.trim();
        if (!base) continue;
        const name = ext ? `${base}.${ext}` : base;
        const startCluster = this.data[off + 26] | (this.data[off + 27] << 8);
        const size = (this.data[off + 28] | (this.data[off + 29] << 8) | (this.data[off + 30] << 16) | (this.data[off + 31] << 24)) >>> 0;
        files.push({ name: name.toUpperCase(), size, startCluster, attr });
      }
      return files;
    }

    readFile(targetName) {
      const norm = String(targetName || '').trim().toUpperCase().replace(/^[A-Z]:/, '');
      const files = this.listFiles();
      const entry = files.find((f) => f.name === norm);
      if (!entry) return null;
      const b = this.bpb;
      const rootSectors = Math.ceil((b.rootEntries * 32) / b.bytesPerSec);
      const dataStartSec = b.reservedSec + b.numFats * b.secPerFat + rootSectors;
      const clusBytes = b.secPerClus * b.bytesPerSec;
      const out = new Uint8Array(entry.size);
      let written = 0;
      let clus = entry.startCluster;
      let guard = 0;
      while (written < entry.size && clus >= 2 && clus < 0xFF8 && guard < 2048) {
        const off = (dataStartSec + (clus - 2) * b.secPerClus) * b.bytesPerSec;
        const chunk = Math.min(clusBytes, entry.size - written);
        if (off >= 0 && off + chunk <= this.data.length) {
          out.set(this.data.subarray(off, off + chunk), written);
        }
        written += chunk;
        clus = this.getFat12Entry(clus);
        guard++;
      }
      return out;
    }

    static toFat83Name(rawName, usedSet) {
      const cleaned = String(rawName || 'FILE')
        .replace(/\\/g, '/')
        .split('/')
        .pop()
        .toUpperCase()
        .replace(/[^A-Z0-9!#$%&'()\-\@^_`{}~.]/g, '_');
      const dot = cleaned.lastIndexOf('.');
      let base = (dot >= 0 ? cleaned.slice(0, dot) : cleaned).replace(/\./g, '') || 'FILE';
      let ext = (dot >= 0 ? cleaned.slice(dot + 1) : '').replace(/\./g, '');
      base = base.slice(0, 8);
      ext = ext.slice(0, 3);
      let candidate = ext ? `${base}.${ext}` : base;
      let seq = 1;
      while (usedSet.has(candidate) && seq < 999) {
        const suffix = `~${seq++}`;
        const trimmed = base.slice(0, Math.max(1, 8 - suffix.length)) + suffix;
        candidate = ext ? `${trimmed}.${ext}` : trimmed;
      }
      usedSet.add(candidate);
      const bPad = (candidate.includes('.') ? candidate.split('.')[0] : candidate).padEnd(8, ' ').slice(0, 8);
      const ePad = (candidate.includes('.') ? candidate.split('.')[1] : '').padEnd(3, ' ').slice(0, 3);
      return { displayName: candidate, name11: bPad + ePad };
    }

    static buildFat12Bytes(files) {
      if (!Array.isArray(files) || files.length === 0) {
        throw new Error('仮想ディスクに含めるファイルがありません');
      }
      if (files.length > 112) {
        throw new Error(`ファイル数が多すぎます (${files.length}件 / 上限112件)`);
      }
      const img = new Uint8Array(720 * 1024); // Standard 2DD 720KB MSX floppy
      // MSX-DOS compatible BPB with RET (0xC9) at 0x1E so custom boot is skipped cleanly
      img[0] = 0xEB; img[1] = 0xFE; img[2] = 0x90;
      const oem = '-ZIPDSK-';
      for (let i = 0; i < 8; i++) img[3 + i] = oem.charCodeAt(i);
      img[11] = 0x00; img[12] = 0x02; // 512 bytes/sector
      img[13] = 2;                    // 2 sectors/cluster (1024B)
      img[14] = 1; img[15] = 0;       // 1 reserved sector
      img[16] = 2;                    // 2 FATs
      img[17] = 112; img[18] = 0;     // 112 root entries (7 sectors)
      img[19] = 0xA0; img[20] = 0x05; // 1440 sectors
      img[21] = 0xF9;                 // Media ID 2DD 720KB
      img[22] = 3; img[23] = 0;       // 3 sectors/FAT
      img[24] = 9; img[25] = 0;       // 9 sectors/track
      img[26] = 2; img[27] = 0;       // 2 heads
      img[0x1E] = 0xC9;               // RET

      for (const fatOff of [512, 512 * 4]) {
        img[fatOff] = 0xF9; img[fatOff + 1] = 0xFF; img[fatOff + 2] = 0xFF;
      }
      const rootOff = 512 * 7;  // Sector 7..13
      const dataOff = 512 * 14; // Sector 14..1439 (713 clusters)
      const maxClusters = 713;
      let nextClus = 2;
      const setFat12 = (c, val) => {
        for (const fatOff of [512, 512 * 4]) {
          const idx = fatOff + Math.floor((c * 3) / 2);
          if (c & 1) {
            img[idx] = (img[idx] & 0x0F) | ((val & 0x0F) << 4);
            img[idx + 1] = (val >> 4) & 0xFF;
          } else {
            img[idx] = val & 0xFF;
            img[idx + 1] = (img[idx + 1] & 0xF0) | ((val >> 8) & 0x0F);
          }
        }
      };

      const usedNames = new Set();
      files.forEach((f, idx) => {
        const raw = f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes || []);
        const clusNeeded = raw.length > 0 ? Math.ceil(raw.length / 1024) : 0;
        if ((nextClus - 2) + clusNeeded > maxClusters) {
          throw new Error('仮想フロッピー(720KB)の容量を超えています');
        }
        const { name11 } = MSXDiskImage.toFat83Name(f.name, usedNames);
        const ent = rootOff + idx * 32;
        for (let i = 0; i < 11; i++) img[ent + i] = name11.charCodeAt(i);
        img[ent + 11] = 0x20; // Archive attribute
        const firstClus = clusNeeded > 0 ? nextClus : 0;
        img[ent + 26] = firstClus & 0xFF;
        img[ent + 27] = (firstClus >> 8) & 0xFF;
        img[ent + 28] = raw.length & 0xFF;
        img[ent + 29] = (raw.length >> 8) & 0xFF;
        img[ent + 30] = (raw.length >> 16) & 0xFF;
        img[ent + 31] = (raw.length >> 24) & 0xFF;
        for (let c = 0; c < clusNeeded; c++) {
          const cur = nextClus++;
          setFat12(cur, c + 1 < clusNeeded ? cur + 1 : 0xFFF);
          const dst = dataOff + (cur - 2) * 1024;
          const slice = raw.subarray(c * 1024, Math.min(raw.length, (c + 1) * 1024));
          img.set(slice, dst);
        }
      });
      return img;
    }
  }

  const MSX_Z80_CLOCK_HZ = 3579545; // Authentic MSX1/MSX2 Z80 clock (3.579545 MHz)

  // MSX Z80 base opcode T-state table (includes MSX's 1 M1 wait state per opcode fetch)
  const MSX_OP_TSTATES = new Uint8Array([
    5,11, 8, 7, 5, 5, 8, 5,  5,12, 8, 7, 5, 5, 8, 5, // 00..0F
    9,11, 8, 7, 5, 5, 8, 5, 13,12, 8, 7, 5, 5, 8, 5, // 10..1F
    8,11,17, 7, 5, 5, 8, 5,  8,12,17, 7, 5, 5, 8, 5, // 20..2F
    8,11,14, 7,12,12,11, 5,  8,12,14, 7, 5, 5, 8, 5, // 30..3F
    5, 5, 5, 5, 5, 5, 8, 5,  5, 5, 5, 5, 5, 5, 8, 5, // 40..4F
    5, 5, 5, 5, 5, 5, 8, 5,  5, 5, 5, 5, 5, 5, 8, 5, // 50..5F
    5, 5, 5, 5, 5, 5, 8, 5,  5, 5, 5, 5, 5, 5, 8, 5, // 60..6F
    8, 8, 8, 8, 8, 8, 5, 8,  5, 5, 5, 5, 5, 5, 8, 5, // 70..7F
    5, 5, 5, 5, 5, 5, 8, 5,  5, 5, 5, 5, 5, 5, 8, 5, // 80..8F
    5, 5, 5, 5, 5, 5, 8, 5,  5, 5, 5, 5, 5, 5, 8, 5, // 90..9F
    5, 5, 5, 5, 5, 5, 8, 5,  5, 5, 5, 5, 5, 5, 8, 5, // A0..AF
    5, 5, 5, 5, 5, 5, 8, 5,  5, 5, 5, 5, 5, 5, 8, 5, // B0..BF
    6,11,11,11,11,12, 8,12,  6,11,11, 5,11,18, 8,12, // C0..CF
    6,11,11,12,11,12, 8,12,  6, 5,11,12,11, 5, 8,12, // D0..DF
    6,11,11,20,11,12, 8,12,  6, 5,11, 5,11, 5, 8,12, // E0..EF
    6,11,11, 5,11,12, 8,12,  6, 7,11, 5,11, 5, 8,12  // F0..FF
  ]);

  class MSXR800 {
    constructor(host = {}) {
      this.host = host; // { display, audio, interp, onTrace }
      this.memory = new Uint8Array(65536);    // Live 64KB CPU view
      this.mapperRam = new Uint8Array(256 * 1024); // Slot 3: 256KB MSX2 Memory Mapper RAM (16 x 16KB)
      this.mapperRegs = [3, 2, 1, 0];         // Ports &HFC..&HFF (MSX2 boot defaults: P0=3, P1=2, P2=1, P3=0)
      this.ram = this.mapperRam;              // Alias for compatibility
      this.biosRom = new Uint8Array(32768);   // Slot 0: Main-ROM BIOS + Font (&H1BBF)
      this.diskRom = new Uint8Array(16384);   // Slot 2: Virtual Disk-ROM (&H4000..&H7FFF, PHYDIO at &H4010)
      this.cartridge = null;                  // Slot 1: Mounted MSXCartridge
      this.disks = [null, null];              // Drive 0 (A:) & Drive 1 (B:) MSXDiskImage
      this.activeDiskDrive = 0;               // Current floppy drive (0=A:, 1=B:)
      this.diskChanged = [false, false];      // DSKCHG flags for hot-swap detection
      this.slotBankingActive = false;         // True during ROM cartridge or DSK bootloader execution
      this.bdosDma = 0x0080;                  // Disk-BASIC / MSX-DOS BDOS (&HF37D) DMA buffer
      this.bdosOpenFiles = new Map();         // FCB addr -> { driveIdx, name, bytes }
      this.bdosSearchState = null;            // BDOS 0x11/0x12 directory search cursor
      this.bdosLineInput = null;              // BDOS 0x0A buffered console line input state
      this.msxDosActive = false;              // True during MSX-DOS COMMAND.COM / .COM execution
      this.chputEscState = 0;                 // VT52 ESC sequence state for COMMAND.COM
      this.chputEscCmd = 0;
      this.chputEscRow = 0;
      this.waitingForInterrupt = false;
      this.irqContextStack = [];
      this.clockHz = MSX_Z80_CLOCK_HZ;        // Target CPU clock in Hz (3579545 = MSX実機, 0 = MAX)
      this.tStates = 0;                       // Cumulative MSX Z80 T-states executed

      // Registers
      this.a = 0; this.b = 0; this.c = 0; this.d = 0; this.e = 0; this.h = 0; this.l = 0;
      this.ix = 0; this.iy = 0;
      this.sp = 0xF380;
      this.pc = 0xC000;
      this.wz = 0;
      this.flags = { s: 0, z: 0, ac: 0, p: 0, cy: 0, n: 0, f3: 0, f5: 0 };
      this.altA = 0; this.altF = 0x02;
      this.altBC = 0; this.altDE = 0; this.altHL = 0;
      this.i = 0; this.r = 0; this.im = 0;
      this.iff1 = false; this.iff2 = false;

      // Execution state
      this.halted = false;
      this.totalCycles = 0;
      this.returnSentinel = 0xFFFF;
      this.waitingForKey = false;
      this.biosTrace = [];
      this.dos2Hook = null;
      this.onGraphicsActivity = null;
      this.keyIntDepth = 0;
      this.slotCallFrames = [];

      // VDP I/O port (&H98 / &H99) state
      this.vdpAddr = 0;
      this.vdpLatch = 0;
      this.vdpLatchSecond = false;
      this.vdpReadBuf = 0;
      this.vdpRegs = new Uint8Array(64);
      this.vdpHighAddr = 0; // R#14 bits 0..2 -> VRAM A14..A16
      this.vdpPaletteIdx = 0;
      this.vdpPaletteRB = 0;
      this.vdpPaletteSecond = false;
      this.vdpIndReg = 0;     // R#17 indirect VDP register pointer
      this.vdpIndNoInc = false;
      this.vdpStatus2 = 0;    // S#2 (bit 4 = BD search found, bit 7 = TR, bit 0 = CE)
      this.vdpStatus7 = 0;    // S#7 (POINT color result)
      this.vdpSearchX = 0;    // S#8 / S#9 (SRCH match X)
      this.vdpTransfer = null; // Active LMMC (0xB) / HMMC (0xF) / LMCM (0xA) VDP transfer state
      this.vdpHBlankLine = 0;  // V9938 R#19 H-Blank interrupt line
      this.chputGraphPrefix = false;
      this.ppiPortC = 0;    // PPI 8255 Port C (bits 0..3 = keyboard matrix row)
      this.primarySlotReg = 0xFF; // PPI Port A (&HA8) Primary Slot Register
      this.cpuMode = 1;     // MSX turboR CPU mode (0=Z80, 1=R800 ROM, 2=R800 DRAM)
      this.s1990Addr = 0;   // MSX turboR Panasonic S1990 register select (&HE4)
      this.s1990Regs = new Uint8Array(16); // S1990 internal registers (&HE5)
      this.s1990CounterBaseCycles = 0;     // S1990 16-bit 255.68kHz free-running counter (&HE6/&HE7)
      this.s1990CounterBaseMs = Date.now();
      this.pauseSwitch = false;
      this.rtcRam = new Uint8Array(64); // MSX2 RP-5C01 RTC 4 blocks x 16 nibbles
      this.rtcAddr = 0;     // RP-5C01 RTC register latch (&HB4)
      this.rtcBlock = 0;    // RP-5C01 active block 0..3 (Mode Reg 13 bits 0..1)
      this.rtcTimeOffsetMs = 0; // Offset from host clock for SET DATE / SET TIME
      this.cassette = null;   // Mounted MSXCassette (.CAS) tape deck
      this.cassetteBuf = [];  // Virtual cassette tape buffer (TAPOON/TAPOUT -> TAPION/TAPIN)
      this.cassettePos = 0;
      this.cassetteMotor = false;
      this.queues = [[], [], [], []]; // MSX system queues (LFTQ / PUTQ)
      this.inlinActive = false;
      this.inlinBuf = [];
      this.lptLog = [];
      this.lastTickMs = 0;

      // Precomputed parity table
      this.parityTable = new Uint8Array(256);
      for (let i = 0; i < 256; i++) {
        let cnt = 0;
        for (let b = 0; b < 8; b++) if ((i >> b) & 1) cnt++;
        this.parityTable[i] = (cnt % 2 === 0) ? 1 : 0;
      }

      this.reset();
    }

    reset() {
      this.memory.fill(0);
      this.a = 0; this.b = 0; this.c = 0; this.d = 0; this.e = 0; this.h = 0; this.l = 0;
      this.ix = 0; this.iy = 0;
      this.sp = 0xF380;
      this.pc = 0xC000;
      this.wz = 0;
      this.flags = { s: 0, z: 0, ac: 0, p: 0, cy: 0, n: 0, f3: 0, f5: 0 };
      this.altA = 0; this.altF = 0x02;
      this.altBC = 0; this.altDE = 0; this.altHL = 0;
      this.i = 0; this.r = 0; this.im = 0;
      this.iff1 = false; this.iff2 = false;
      this.halted = false;
      this.totalCycles = 0;
      this.tStates = 0;
      this.waitingForKey = false;
      this.waitingForInterrupt = false;
      this.irqContextStack = [];
      this.biosTrace = [];
      this.dos2Hook = null;
      this.keyIntDepth = 0;
      this.slotCallFrames = [];
      this.mapperRam.fill(0);
      this.mapperRegs = [3, 2, 1, 0];
      this.cartridge = null;
      this.slotBankingActive = false;
      this.bdosDma = 0x0080;
      this.bdosOpenFiles = new Map();
      this.bdosSearchState = null;
      this.bdosLineInput = null;
      this.msxDosActive = false;
      this.chputEscState = 0;

      this.vdpAddr = 0;
      this.vdpLatch = 0;
      this.vdpLatchSecond = false;
      this.vdpReadBuf = 0;
      this.vdpRegs.fill(0);
      this.vdpHighAddr = 0;
      this.vdpPaletteIdx = 0;
      this.vdpPaletteRB = 0;
      this.vdpPaletteSecond = false;
      this.vdpIndReg = 0;
      this.vdpIndNoInc = false;
      this.vdpStatus2 = 0;
      this.vdpStatus7 = 0;
      this.vdpTransfer = null;
      this.vdpHBlankLine = 0;
      this.vdpSearchX = 0;
      this.chputGraphPrefix = false;
      this.ppiPortC = 0;
      this.primarySlotReg = 0xFF;
      this.cpuMode = 1;
      this.s1990Addr = 0;
      this.s1990Regs.fill(0);
      this.s1990CounterBaseCycles = 0;
      this.s1990CounterBaseMs = Date.now();
      this.pauseSwitch = false;
      this.rtcRam.fill(0);
      this.rtcAddr = 0;
      this.rtcBlock = 0;
      this.rtcTimeOffsetMs = 0;
      this.cassetteBuf = [];
      this.cassettePos = 0;
      this.cassetteMotor = false;
      this.queues = [[], [], [], []];
      this.inlinActive = false;
      this.inlinBuf = [];
      this.lptLog = [];

      this.initSystemRomAndWorkArea();
    }

    initSystemRomAndWorkArea() {
      // Fill BIOS entry area (0x0000-0x0190) with RET (0xC9) placeholders
      for (let a = 0x0000; a < 0x0190; a++) this.memory[a] = 0xC9;

      // MSX Main-ROM standard header constants
      this.memory[0x0006] = 0x98; // VDP Data Read Port
      this.memory[0x0007] = 0x98; // VDP Data Write Port
      this.memory[0x002B] = 0x00; // 60Hz NTSC, Japanese charset
      this.memory[0x002C] = 0x00; // Basic version / keyboard
      this.memory[0x002D] = 0x03; // MSX turboR ID (0=MSX1, 1=MSX2, 2=MSX2+, 3=turboR)
      this.memory[0x002E] = 0x00;

      // Standard MSX-BASIC & MSX2 system work area defaults
      this.memory[0xF341] = 0x03; // RAMAD0
      this.memory[0xF342] = 0x03; // RAMAD1
      this.memory[0xF343] = 0x03; // RAMAD2
      this.memory[0xF344] = 0x03; // RAMAD3
      this.memory[0xF348] = 0x02; // DISKS (Virtual Disk-ROM in Slot 2)
      this.memory[0xF37D] = 0xC9; // BDOS Disk-BASIC entry point (intercepted in step())
      this.memory[0xF3B0] = 40;   // LINLEN
      this.memory[0xF3B1] = 24;   // CRTCNT
      // Default VRAM table bases (T32ATR/T32PAT/GRPATR/GRPPAT)
      this.memory[0xF3C3] = 0x00; this.memory[0xF3C4] = 0x1B; // T32ATR = &H1B00
      this.memory[0xF3C5] = 0x00; this.memory[0xF3C6] = 0x38; // T32PAT = &H3800
      this.memory[0xF3C9] = 0x00; this.memory[0xF3CA] = 0x1B; // GRPATR = &H1B00
      this.memory[0xF3CB] = 0x00; this.memory[0xF3CC] = 0x38; // GRPPAT = &H3800
      this.memory[0xF3DB] = 1;    // CLIKSW
      this.memory[0xF3DC] = 1;    // CSRY (1-based)
      this.memory[0xF3DD] = 1;    // CSRX (1-based)
      this.memory[0xF3DE] = 1;    // CNSDFG (function key visible)
      this.memory[0xF3DF] = 0x00; // RG0SAV
      this.memory[0xF3E0] = 0xE0; // RG1SAV (Display ON, IE ON, 8x8 sprites)
      this.memory[0xF3E1] = 0x06; // RG2SAV
      this.memory[0xF3E2] = 0x80; // RG3SAV
      this.memory[0xF3E3] = 0x00; // RG4SAV
      this.memory[0xF3E4] = 0x36; // RG5SAV (SAT = &H1B00)
      this.memory[0xF3E5] = 0x07; // RG6SAV (SPT = &H3800)
      this.memory[0xF3E6] = 0xF4; // RG7SAV (FG=15, BG=4)
      this.memory[0xF3E9] = 15;   // FORCLR
      this.memory[0xF3EA] = 4;    // BAKCLR
      this.memory[0xF3EB] = 4;    // BDRCLR
      this.memory[0xF3F2] = 15;   // ATRBYT (graphic attribute color)
      this.memory[0xFAF5] = 0;    // DPPAGE
      this.memory[0xFAF6] = 0;    // ACPAGE
      this.memory[0xFAF8] = 0x81; // EXBRSA (MSX2 Sub-ROM slot ID)
      this.memory[0xF91F] = 0x00; // CGPNT slot = Slot 0 (Main-ROM)
      this.memory[0xF920] = 0xBF; this.memory[0xF921] = 0x1B; // CGPNT addr = &H1BBF
      const setWork16 = (addr, val) => {
        this.memory[addr & 0xFFFF] = val & 0xFF;
        this.memory[(addr + 1) & 0xFFFF] = (val >> 8) & 0xFF;
      };
      setWork16(0xFC48, 0x8000);       // BOTTOM = &H8000 (start of usable BASIC RAM)
      setWork16(0xFC4A, 0xF380);       // HIMEM  = &HF380 (top of usable RAM + 1)
      setWork16(0xF672, 0xF380);       // MEMSIZ = &HF380 (top of BASIC area; updated by CLEAR)
      setWork16(0xF674, 0xF380 - 200); // STKTOP = MEMSIZ - 200 (default 200B string space)
      setWork16(0xF676, 0x8001);       // TXTTAB = &H8001 (start of BASIC program text)
      setWork16(0xF6C2, 0x8003);       // VARTAB = &H8003
      setWork16(0xF6C4, 0x8003);       // ARYTAB = &H8003
      setWork16(0xF6C6, 0x8003);       // STREND = &H8003
      this.memory[0xFCA6] = 0;    // GRPHED
      this.memory[0xFCA9] = 1;    // CSRSW (cursor display switch: 1=ON, 0=OFF)
      this.memory[0xFCAB] = 0;    // CAPST
      this.memory[0xFCAF] = 0;    // SCRMOD
      this.memory[0xFCC1] = 0x80; // EXPTBL[0] (slot 0 expanded)
      this.memory[0xFD9F] = 0xC9; // H.TIMI (RET)
      this.memory[0xFD9A] = 0xC9; // H.KEYI (RET)
      this.memory[0xFFFF] = 0xC9; // Return sentinel
      this.vdpRegs[1] = 0xE0;
      this.vdpRegs[5] = 0x36;
      this.vdpRegs[6] = 0x07;
      this.vdpRegs[7] = 0xF4;

      // Populate Slot 0 Main-ROM image (BIOS header + MSX standard 8x8 font at &H1BBF)
      this.biosRom.fill(0xC9);
      this.biosRom[0x0006] = 0x98;
      this.biosRom[0x0007] = 0x98;
      this.biosRom[0x002B] = 0x00;
      this.biosRom[0x002C] = 0x00;
      this.biosRom[0x002D] = 0x03;
      this.biosRom[0x002E] = 0x00;
      this.syncFontToBiosRom();
      // Populate Slot 2 Virtual Disk-ROM (header "AB" + RET placeholders at &H4010..&H401F)
      this.diskRom.fill(0xC9);
      this.diskRom[0x0000] = 0x41; // 'A'
      this.diskRom[0x0001] = 0x42; // 'B'
      // Sync initial 64KB memory into active mapper segments
      this.syncMemoryToMapperRam();
    }

    syncMemoryToMapperRam() {
      for (let p = 0; p < 4; p++) {
        const seg = this.mapperRegs[p] & 15;
        this.mapperRam.set(this.memory.subarray(p * 16384, (p + 1) * 16384), seg * 16384);
      }
    }

    syncMapperRamToMemory() {
      for (let p = 0; p < 4; p++) {
        const seg = this.mapperRegs[p] & 15;
        this.memory.set(this.mapperRam.subarray(seg * 16384, seg * 16384 + 16384), p * 16384);
      }
    }

    saveMappedPage(page) {
      if (!this.slotBankingActive) return;
      const p = page & 3;
      if (((this.primarySlotReg >> (p * 2)) & 3) === 3) {
        const seg = this.mapperRegs[p] & 15;
        this.mapperRam.set(this.memory.subarray(p * 16384, (p + 1) * 16384), seg * 16384);
      }
    }

    setMapperReg(page, seg) {
      const p = page & 3;
      const nextSeg = seg & 15;
      if (this.mapperRegs[p] === nextSeg) return;
      this.saveMappedPage(p);
      this.mapperRegs[p] = nextSeg;
      if (this.slotBankingActive && ((this.primarySlotReg >> (p * 2)) & 3) === 3) {
        this.refreshMappedPage(p);
      }
    }

    setClockHz(hz) {
      const n = Number(hz);
      this.clockHz = (!isFinite(n) || n <= 0) ? 0 : Math.max(100000, Math.round(n));
    }

    mountCassette(bytes, name = 'TAPE.CAS') {
      if (typeof MSXCassette !== 'function') return null;
      this.cassette = new MSXCassette(bytes, name);
      this.cassetteMotor = false;
      return this.cassette;
    }

    getCassette() {
      return this.cassette;
    }

    ejectCassette() {
      this.cassette = null;
      this.cassetteMotor = false;
    }

    syncFontToBiosRom() {
      const display = this.host.display;
      if (display && display.defaultFont && display.defaultFont.length >= 2048) {
        const charsetId = (typeof display.fontCharsetId === 'number') ? (display.fontCharsetId & 0x0F) : 0;
        this.biosRom[0x002B] = (this.biosRom[0x002B] & 0xF0) | charsetId;
        this.biosRom.set(display.defaultFont.subarray(0, 2048), 0x1BBF);
        if (!this.slotBankingActive || (this.primarySlotReg & 3) === 0) {
          this.memory[0x002B] = this.biosRom[0x002B];
          this.memory.set(display.defaultFont.subarray(0, 2048), 0x1BBF);
        }
      }
    }

    restoreBasicSlotState() {
      // Restore MSX-BASIC memory map: Page 0-1 (0000h-7FFFh) = Slot 0 Main-ROM BIOS, Page 2-3 (8000h-FFFFh) = RAM
      this.msxDosActive = false;
      this.dos2Hook = null;
      this.slotBankingActive = false;
      this.slotCallFrames = [];
      this.primarySlotReg = 0xF0;
      this.mapperRegs = [3, 2, 1, 0];
      this.halted = false;
      this.waitingForInterrupt = false;
      this.waitingForKey = false;
      this.memory.set(this.biosRom.subarray(0, 32768), 0);
      this.syncFontToBiosRom();
      this.memory[0xFD9F] = 0xC9; // H.TIMI (clear any stale DOS2 .COM hook)
      this.memory[0xFD9A] = 0xC9; // H.KEYI
      this.memory[0xFFFF] = 0xC9; // Return sentinel
    }

    /* --- 4-Page Slot Banking, MSX2 Memory Mapper & ROM/DSK Mounting --- */
    refreshMappedPage(page) {
      if (!this.slotBankingActive) return;
      const p = page & 3;
      const slot = (this.primarySlotReg >> (p * 2)) & 3;
      const base = p * 16384;
      if (slot === 0) {
        if (p < 2) this.memory.set(this.biosRom.subarray(base, base + 16384), base);
        else this.memory.fill(0xFF, base, base + 16384);
      } else if (slot === 1) {
        if (this.cartridge) this.cartridge.readPage(p, this.memory.subarray(base, base + 16384));
        else this.memory.fill(0xFF, base, base + 16384);
      } else if (slot === 2) {
        if (p === 1 && this.disk) this.memory.set(this.diskRom, base);
        else this.memory.fill(0xFF, base, base + 16384);
      } else {
        const seg = this.mapperRegs[p] & 15;
        this.memory.set(this.mapperRam.subarray(seg * 16384, seg * 16384 + 16384), base);
      }
    }

    refreshCartridgePages() {
      if (!this.cartridge || !this.slotBankingActive) return;
      for (let p = 0; p < 4; p++) {
        if (((this.primarySlotReg >> (p * 2)) & 3) === 1) {
          this.refreshMappedPage(p);
        }
      }
    }

    setPrimarySlotReg(val) {
      const next = val & 0xFF;
      const prev = this.primarySlotReg;
      if (next === prev) return;
      if (this.slotBankingActive) {
        for (let p = 0; p < 4; p++) {
          if (((prev >> (p * 2)) & 3) !== ((next >> (p * 2)) & 3)) {
            this.saveMappedPage(p);
          }
        }
      }
      this.primarySlotReg = next;
      if (!this.slotBankingActive) return;
      for (let p = 0; p < 4; p++) {
        if (((prev >> (p * 2)) & 3) !== ((next >> (p * 2)) & 3)) {
          this.refreshMappedPage(p);
        }
      }
    }

    readSlotByte(slot, addr) {
      const a = addr & 0xFFFF;
      const p = (a >> 14) & 3;
      const primary = slot & 3;
      if (primary === 1 && this.cartridge && this.cartridge.isSccAddr(a)) {
        const audio = this.host.audio;
        if (audio && typeof audio.sccRead === 'function') {
          return audio.sccRead(a, this.cartridge.sccPlusEnabled) & 0xFF;
        }
      }
      if (this.slotBankingActive && primary === ((this.primarySlotReg >> (p * 2)) & 3)) {
        return this.memory[a];
      }
      if (primary === 0) return a < 32768 ? this.biosRom[a] : 0xFF;
      if (primary === 1 && this.cartridge) {
        return this.cartridge.readByte(a);
      }
      if (primary === 2 && p === 1 && this.disk) return this.diskRom[a - 0x4000];
      if (primary === 3) {
        if (!this.slotBankingActive) return this.memory[a];
        const seg = this.mapperRegs[p] & 15;
        return this.mapperRam[seg * 16384 + (a & 0x3FFF)];
      }
      return 0xFF;
    }

    mountCartridge(romBytes, forcedMapper = 'AUTO') {
      this.reset();
      this.cartridge = new MSXCartridge(romBytes, forcedMapper);
      this.slotBankingActive = true;
      this.syncFontToBiosRom();
      this.syncMemoryToMapperRam();
      // Standard MSX Slot 1 Cartridge Boot Mapping:
      // Page 0 = Slot 0 (BIOS ROM + Font), Page 1 = Slot 1 (ROM), Page 2 = Slot 1 (ROM), Page 3 = Slot 3 (RAM)
      // Binary: 11_01_01_00 = 0xD4
      this.primarySlotReg = 0xD4;
      for (let p = 0; p < 4; p++) this.refreshMappedPage(p);
      // Enable interrupts (EI) as real MSX boot does before calling cartridge INIT
      this.iff1 = true;
      this.iff2 = true;
      this.im = 1;
      return {
        mapper: this.cartridge.mapper,
        size: this.cartridge.size,
        entryPoint: this.cartridge.getEntryPoint(),
        hasAB: this.cartridge.header.hasAB
      };
    }

    ejectCartridge() {
      if (!this.cartridge && !this.slotBankingActive) return;
      this.cartridge = null;
      this.slotBankingActive = false;
      this.bdosDma = 0x0080;
      this.bdosOpenFiles = new Map();
      this.bdosSearchState = null;
      this.bdosLineInput = null;
      this.msxDosActive = false;
      this.chputEscState = 0;
      this.primarySlotReg = 0xFF;
      this.irqContextStack = [];
      this.waitingForInterrupt = false;
      this.syncMapperRamToMemory();
      for (let a = 0x0000; a < 0x0190; a++) this.memory[a] = 0xC9;
      this.memory[0x0006] = 0x98;
      this.memory[0x0007] = 0x98;
      this.memory[0x002D] = 0x03;
      this.memory[0xFFFF] = 0xC9;
    }

    get disk() {
      return this.disks[this.activeDiskDrive] || this.disks[0] || this.disks[1] || null;
    }

    set disk(v) {
      this.disks[this.activeDiskDrive & 1] = v || null;
    }

    getDisk(driveIdx = 0) {
      return this.disks[driveIdx & 1] || null;
    }

    clearBdosHandlesForDrive(driveIdx) {
      const d = driveIdx & 1;
      for (const [k, rec] of this.bdosOpenFiles.entries()) {
        if (rec && rec.driveIdx === d) this.bdosOpenFiles.delete(k);
      }
    }

    mountDisk(dskBytes, name = 'DISK.DSK', driveIdx = 0) {
      const d = driveIdx & 1;
      this.clearBdosHandlesForDrive(d);
      this.disks[d] = new MSXDiskImage(dskBytes, name);
      this.diskChanged[d] = true;
      return this.disks[d];
    }

    ejectDisk(driveIdx = 0) {
      const d = driveIdx & 1;
      this.clearBdosHandlesForDrive(d);
      this.disks[d] = null;
      this.diskChanged[d] = true;
    }

    enableDiskBloadBanking() {
      // Enable 4-page slot banking + 256KB MSX2 Memory Mapper for BLOAD ,R loaders on a mounted .DSK
      // Preserve currently loaded 64KB RAM image into mapper segments [3, 2, 1, 0]
      this.mapperRegs = [3, 2, 1, 0];
      this.syncFontToBiosRom();
      this.syncMemoryToMapperRam();
      this.slotBankingActive = true;
      // Page 0 = Slot 0 (BIOS), Page 1 = Slot 2 (Virtual Disk-ROM), Page 2 = Slot 3 (RAM seg 1), Page 3 = Slot 3 (RAM seg 0)
      this.primarySlotReg = 0xF8;
      for (let p = 0; p < 4; p++) this.refreshMappedPage(p);
      this.memory[0xF37D] = 0xC9;
      this.mapperRam[0 * 16384 + 0x337D] = 0xC9;
    }

    resolveBdosDrive(fcbAddr) {
      const drvByte = this.memory[fcbAddr & 0xFFFF] & 0x7F; // Bit 7 used by MSX-DOS DIR/extended FCB
      if (drvByte === 0) return this.activeDiskDrive & 1;
      if (drvByte === 1) return 0; // A:
      if (drvByte === 2) return 1; // B:
      return -1;
    }

    bdosMatchFcbPattern(name11, pat11) {
      for (let i = 0; i < 11; i++) {
        const p = pat11.charCodeAt(i);
        if (p === 0x3F) continue; // '?' wildcard
        if (p !== name11.charCodeAt(i)) return false;
      }
      return true;
    }

    bdosWriteDirMatchToDma(driveIdx, fileEntry) {
      const [b, e = ''] = fileEntry.name.toUpperCase().split('.');
      const name11 = b.padEnd(8, ' ').slice(0, 8) + e.padEnd(3, ' ').slice(0, 3);
      const dma = this.bdosDma & 0xFFFF;
      for (let i = 0; i < 33; i++) this.writeMem((dma + i) & 0xFFFF, 0);
      this.writeMem(dma, (driveIdx & 1) + 1); // 1=A:, 2=B:
      for (let i = 0; i < 11; i++) this.writeMem((dma + 1 + i) & 0xFFFF, name11.charCodeAt(i));
      this.writeMem((dma + 12) & 0xFFFF, 0x20); // archive attr
      const clus = fileEntry.startCluster || 0;
      this.writeMem((dma + 27) & 0xFFFF, clus & 0xFF);
      this.writeMem((dma + 28) & 0xFFFF, (clus >> 8) & 0xFF);
      const sz = fileEntry.size >>> 0;
      this.writeMem((dma + 29) & 0xFFFF, sz & 0xFF);
      this.writeMem((dma + 30) & 0xFFFF, (sz >> 8) & 0xFF);
      this.writeMem((dma + 31) & 0xFFFF, (sz >> 16) & 0xFF);
      this.writeMem((dma + 32) & 0xFFFF, (sz >> 24) & 0xFF);
    }

    /* --- Disk-BASIC / MSX-DOS 1 BDOS (&HF37D / &H0005) --- */
    handleBdosCall() {
      const fn = this.c & 0xFF;
      const de = this.getDE();
      const interp = this.host.interp;

      if (fn === 0x00) { // System Reset / Program Terminate
        this.halted = true;
        return true;
      }
      if (fn === 0x01 || fn === 0x07 || fn === 0x08) { // Console Input (0x01=echo, 0x07/0x08=no-echo)
        if (interp && interp.keyQueue && interp.keyQueue.length > 0) {
          const ch = interp.popInkey();
          const code = ch ? (ch.charCodeAt(0) & 0xFF) : 0;
          this.a = code;
          this.l = code;
          if (fn === 0x01 && code >= 0x20) this.doChput(code);
          this.waitingForKey = false;
          return true;
        }
        this.waitingForKey = true;
        return false;
      }
      if (fn === 0x02) { // Console Output (E)
        this.doChput(this.e & 0xFF);
        return true;
      }
      if (fn === 0x06) { // Direct Console I/O
        const ev = this.e & 0xFF;
        if (ev === 0xFF) {
          if (interp && interp.keyQueue && interp.keyQueue.length > 0) {
            const ch = interp.popInkey();
            this.a = ch ? (ch.charCodeAt(0) & 0xFF) : 0;
          } else {
            this.a = 0;
          }
          this.l = this.a;
        } else {
          this.doChput(ev);
        }
        return true;
      }
      if (fn === 0x09) { // Print '$'-terminated string at DE
        for (let i = 0; i < 4096; i++) {
          const ch = this.memory[(de + i) & 0xFFFF];
          if (ch === 0x24) break; // '$'
          this.doChput(ch);
        }
        return true;
      }
      if (fn === 0x0A) { // Buffered Console Line Input (DE -> [maxLen, len, chars...])
        const maxLen = Math.max(1, this.memory[de & 0xFFFF] & 0xFF);
        if (!this.bdosLineInput || this.bdosLineInput.de !== de) {
          this.bdosLineInput = { de, maxLen, buf: [] };
        }
        while (interp && interp.keyQueue && interp.keyQueue.length > 0) {
          const ch = interp.popInkey();
          if (!ch) continue;
          const code = ch.charCodeAt(0) & 0xFF;
          if (code === 0x03) { // Ctrl+C -> cancel line
            this.doChput(0x5E); this.doChput(0x43); this.doChput(0x0D); this.doChput(0x0A);
            this.bdosLineInput = null;
            this.writeMem((de + 1) & 0xFFFF, 0);
            this.writeMem((de + 2) & 0xFFFF, 0x0D);
            this.waitingForKey = false;
            return true;
          }
          if (code === 0x0D || code === 0x0A) { // Enter -> commit
            const buf = this.bdosLineInput.buf;
            this.writeMem((de + 1) & 0xFFFF, buf.length & 0xFF);
            for (let i = 0; i < buf.length; i++) this.writeMem((de + 2 + i) & 0xFFFF, buf[i]);
            this.writeMem((de + 2 + buf.length) & 0xFFFF, 0x0D);
            this.doChput(0x0D);
            this.bdosLineInput = null;
            this.waitingForKey = false;
            return true;
          }
          if (code === 0x08) { // Backspace
            if (this.bdosLineInput.buf.length > 0) {
              this.bdosLineInput.buf.pop();
              this.doChput(0x08);
            }
          } else if (code >= 0x20 && code <= 0x7E && this.bdosLineInput.buf.length < maxLen) {
            this.bdosLineInput.buf.push(code);
            this.doChput(code);
          }
        }
        this.waitingForKey = true;
        return false;
      }
      if (fn === 0x0B) { // Console Status
        const hasKey = !!(interp && interp.keyQueue && interp.keyQueue.length > 0);
        this.a = hasKey ? 0xFF : 0x00;
        this.l = this.a;
        return true;
      }
      if (fn === 0x0D) { // Disk Reset
        this.bdosDma = 0x0080;
        this.a = 0;
        return true;
      }
      if (fn === 0x0E) { // Select Default Drive (E: 0=A:, 1=B:)
        const req = this.e & 0xFF;
        if (req <= 1 && this.disks[req]) this.activeDiskDrive = req;
        this.a = 2; // Number of floppy drives (A:, B:)
        this.l = this.a;
        return true;
      }
      if (fn === 0x18) { // Get Login Vector (bit0=A:, bit1=B:)
        const mask = (this.disks[0] ? 1 : 0) | (this.disks[1] ? 2 : 0);
        this.setHL(mask);
        this.a = mask & 0xFF;
        return true;
      }
      if (fn === 0x19) { // Get Current Drive (0=A:, 1=B:)
        this.a = this.activeDiskDrive & 1;
        this.l = this.a;
        return true;
      }
      if (fn === 0x1A) { // Set DMA address
        this.bdosDma = de;
        return true;
      }
      if (fn === 0x1B) { // Get Allocation Information (E: 0=default, 1=A:, 2=B:)
        const ev = this.e & 0xFF;
        const dIdx = ev === 0 ? (this.activeDiskDrive & 1) : (ev - 1);
        const dsk = (dIdx === 0 || dIdx === 1) ? this.disks[dIdx] : null;
        if (!dsk) { this.a = 0xFF; return true; }
        const files = dsk.isFat12() ? dsk.listFiles() : [];
        let usedClus = 0;
        for (const f of files) usedClus += Math.ceil(f.size / 1024);
        const totalClus = 713;
        const freeClus = Math.max(0, totalClus - usedClus);
        this.a = 2;             // sectors per cluster
        this.setBC(512);        // bytes per sector
        this.setDE(totalClus);  // total clusters
        this.setHL(freeClus);   // free clusters
        return true;
      }
      if (fn === 0x11) { // Search for First (FCB at DE)
        const driveIdx = this.resolveBdosDrive(de);
        const dsk = driveIdx >= 0 ? this.disks[driveIdx] : null;
        if (!dsk || !dsk.isFat12()) {
          this.bdosSearchState = null;
          this.a = 0xFF;
          return true;
        }
        let pat11 = '';
        for (let i = 0; i < 11; i++) pat11 += String.fromCharCode(this.memory[(de + 1 + i) & 0xFFFF] & 0x7F).toUpperCase();
        const matches = dsk.listFiles().filter((f) => {
          const [b, e = ''] = f.name.toUpperCase().split('.');
          const n11 = b.padEnd(8, ' ').slice(0, 8) + e.padEnd(3, ' ').slice(0, 3);
          return this.bdosMatchFcbPattern(n11, pat11);
        });
        if (matches.length === 0) {
          this.bdosSearchState = null;
          this.a = 0xFF;
          return true;
        }
        this.bdosSearchState = { driveIdx, matches, idx: 1 };
        this.bdosWriteDirMatchToDma(driveIdx, matches[0]);
        this.a = 0x00;
        return true;
      }
      if (fn === 0x12) { // Search for Next
        const st = this.bdosSearchState;
        if (!st || st.idx >= st.matches.length) {
          this.bdosSearchState = null;
          this.a = 0xFF;
          return true;
        }
        this.bdosWriteDirMatchToDma(st.driveIdx, st.matches[st.idx++]);
        this.a = 0x00;
        return true;
      }
      if (fn === 0x2A) { // Get Date
        const d = this.getRtcNow();
        this.setHL(d.getFullYear());
        this.d = d.getMonth() + 1;
        this.e = d.getDate();
        this.a = d.getDay();
        return true;
      }
      if (fn === 0x2B) { // Set Date
        const ok = this.setRtcDate(this.getHL(), this.d, this.e);
        this.a = ok ? 0x00 : 0xFF;
        return true;
      }
      if (fn === 0x2C) { // Get Time
        const d = this.getRtcNow();
        this.h = d.getHours();
        this.l = d.getMinutes();
        this.d = d.getSeconds();
        this.e = Math.floor(d.getMilliseconds() / 10);
        return true;
      }
      if (fn === 0x2D) { // Set Time
        const ok = this.setRtcTime(this.h, this.l, this.d);
        this.a = ok ? 0x00 : 0xFF;
        return true;
      }
      if (fn === 0x6F) { // Get MSX-DOS Version (MSX-DOS 1 -> BC=0x0000)
        this.setBC(0x0000);
        this.setDE(0x0000);
        this.a = 0x00;
        return true;
      }
      if (fn === 0x0F) { // Open File (FCB at DE)
        const driveIdx = this.resolveBdosDrive(de);
        const dsk = driveIdx >= 0 ? this.disks[driveIdx] : null;
        let base = '', ext = '';
        for (let i = 0; i < 8; i++) base += String.fromCharCode(this.memory[(de + 1 + i) & 0xFFFF] & 0x7F);
        for (let i = 0; i < 3; i++) ext += String.fromCharCode(this.memory[(de + 9 + i) & 0xFFFF] & 0x7F);
        base = base.trim();
        ext = ext.trim();
        const name = (ext ? `${base}.${ext}` : base).toUpperCase();
        const bytes = (dsk && typeof dsk.readFile === 'function') ? dsk.readFile(name) : null;
        if (!bytes) {
          this.a = 0xFF;
          return true;
        }
        this.bdosOpenFiles.set(de, { driveIdx, name, bytes });
        this.writeMem((de + 12) & 0xFFFF, 0);
        this.writeMem((de + 13) & 0xFFFF, 0);
        this.writeMem((de + 14) & 0xFFFF, 128);
        this.writeMem((de + 15) & 0xFFFF, 0);
        const sz = bytes.length >>> 0;
        this.writeMem((de + 16) & 0xFFFF, sz & 0xFF);
        this.writeMem((de + 17) & 0xFFFF, (sz >> 8) & 0xFF);
        this.writeMem((de + 18) & 0xFFFF, (sz >> 16) & 0xFF);
        this.writeMem((de + 19) & 0xFFFF, (sz >> 24) & 0xFF);
        this.writeMem((de + 32) & 0xFFFF, 0);
        this.a = 0x00;
        return true;
      }
      if (fn === 0x10) { // Close File
        this.bdosOpenFiles.delete(de);
        this.a = 0x00;
        return true;
      }
      if (fn === 0x27) { // Random Block Read (DE=FCB, HL=record count)
        let entry = this.bdosOpenFiles.get(de);
        if (!entry) {
          const driveIdx = this.resolveBdosDrive(de);
          const dsk = driveIdx >= 0 ? this.disks[driveIdx] : null;
          let base = '', ext = '';
          for (let i = 0; i < 8; i++) base += String.fromCharCode(this.memory[(de + 1 + i) & 0xFFFF] & 0x7F);
          for (let i = 0; i < 3; i++) ext += String.fromCharCode(this.memory[(de + 9 + i) & 0xFFFF] & 0x7F);
          const name = (ext.trim() ? `${base.trim()}.${ext.trim()}` : base.trim()).toUpperCase();
          const bytes = (dsk && typeof dsk.readFile === 'function') ? dsk.readFile(name) : null;
          if (bytes) { entry = { driveIdx, name, bytes }; this.bdosOpenFiles.set(de, entry); }
        }
        if (!entry) {
          this.setHL(0);
          this.a = 0x01;
          return true;
        }
        const count = this.getHL();
        let recSize = this.memory[(de + 14) & 0xFFFF] | (this.memory[(de + 15) & 0xFFFF] << 8);
        if (recSize === 0) recSize = 128;
        const r0 = this.memory[(de + 33) & 0xFFFF];
        const r1 = this.memory[(de + 34) & 0xFFFF];
        const r2 = this.memory[(de + 35) & 0xFFFF];
        const r3 = (recSize < 64) ? this.memory[(de + 36) & 0xFFFF] : 0;
        const recIdx = (r0 | (r1 << 8) | (r2 << 16) | (r3 << 24)) >>> 0;
        const startByte = recIdx * recSize;
        const reqBytes = count * recSize;
        const availBytes = Math.max(0, Math.min(reqBytes, entry.bytes.length - startByte));
        for (let i = 0; i < availBytes; i++) {
          this.writeMem((this.bdosDma + i) & 0xFFFF, entry.bytes[startByte + i]);
        }
        const recsRead = Math.ceil(availBytes / recSize);
        const nextRec = (recIdx + recsRead) >>> 0;
        this.writeMem((de + 33) & 0xFFFF, nextRec & 0xFF);
        this.writeMem((de + 34) & 0xFFFF, (nextRec >> 8) & 0xFF);
        this.writeMem((de + 35) & 0xFFFF, (nextRec >> 16) & 0xFF);
        if (recSize < 64) this.writeMem((de + 36) & 0xFFFF, (nextRec >> 24) & 0xFF);
        this.setHL(recsRead & 0xFFFF);
        this.a = (availBytes < reqBytes) ? 0x01 : 0x00;
        return true;
      }
      if (fn === 0x14) { // Sequential Read (128 bytes)
        const entry = this.bdosOpenFiles.get(de);
        if (!entry) { this.a = 0x01; return true; }
        const extNum = this.memory[(de + 12) & 0xFFFF];
        const curRec = this.memory[(de + 32) & 0xFFFF];
        const startByte = (extNum * 128 + curRec) * 128;
        if (startByte >= entry.bytes.length) { this.a = 0x01; return true; }
        for (let i = 0; i < 128; i++) {
          const b = (startByte + i < entry.bytes.length) ? entry.bytes[startByte + i] : 0x1A;
          this.writeMem((this.bdosDma + i) & 0xFFFF, b);
        }
        const nextRec = curRec + 1;
        if (nextRec >= 128) {
          this.writeMem((de + 32) & 0xFFFF, 0);
          this.writeMem((de + 12) & 0xFFFF, (extNum + 1) & 0xFF);
        } else {
          this.writeMem((de + 32) & 0xFFFF, nextRec);
        }
        this.a = 0x00;
        return true;
      }
      this.a = 0x00;
      return true;
    }

    async bootMsxDosAsync(driveIdx = 0, shouldStop = () => false) {
      const d = driveIdx & 1;
      const disk = this.disks[d];
      if (!disk) throw new Error('Disk offline');
      const cmdCom = disk.readFile('COMMAND.COM');
      if (!cmdCom) throw new Error('COMMAND.COM not found');
      const dosSys = disk.readFile('MSXDOS.SYS');

      const savedA = this.disks[0];
      const savedB = this.disks[1];
      this.reset();
      this.disks[0] = savedA;
      this.disks[1] = savedB;
      this.activeDiskDrive = d;
      this.slotBankingActive = true;
      this.syncFontToBiosRom();
      this.syncMemoryToMapperRam();
      // Full 64KB TPA RAM for MSX-DOS (Page 0..3 = Slot 3 RAM)
      this.primarySlotReg = 0xFF;
      for (let p = 0; p < 4; p++) this.refreshMappedPage(p);

      // Install CP/M / MSX-DOS Page 0 vectors: 0x0000 = JP 0xFFFF (exit), 0x0005 = JP 0xF37D (BDOS)
      this.writeMem(0x0000, 0xC3); this.writeMem(0x0001, 0xFF); this.writeMem(0x0002, 0xFF);
      this.writeMem(0x0005, 0xC3); this.writeMem(0x0006, 0x7D); this.writeMem(0x0007, 0xF3);
      this.writeMem(0xF37D, 0xC9);
      this.writeMem(0x0080, 0x00);

      for (let i = 0; i < cmdCom.length; i++) {
        this.writeMem((0x0100 + i) & 0xFFFF, cmdCom[i]);
      }

      const display = this.host.display;
      if (display) {
        if (typeof display.setScreen === 'function') display.setScreen(0);
        if (typeof display.setWidth === 'function') display.setWidth(80);
        if (typeof display.cls === 'function') display.cls();
        // Extract authentic version banner from MSXDOS.SYS if present
        let banner = 'MSX-DOS 1 (Wine BDOS + Real COMMAND.COM)';
        if (dosSys) {
          const ascii = Array.from(dosSys).map((b) => (b >= 32 && b < 127) ? String.fromCharCode(b) : '\n').join('');
          const vm = ascii.match(/MSX-DOS version [0-9.]+/);
          if (vm) banner = `${vm[0]} (Real COMMAND.COM)`;
        }
        if (typeof display.print === 'function') display.print(banner);
      }

      this.iff1 = true;
      this.iff2 = true;
      this.im = 1;
      this.msxDosActive = true;
      try {
        await this.runAsync(0x0100, 0, shouldStop, true);
      } finally {
        this.msxDosActive = false;
        this.ejectCartridge();
      }
      return { mode: 'MSXDOS', disk, driveIdx: d };
    }

    async runCartridgeAsync(romBytes, forcedMapper = 'AUTO', shouldStop = () => false) {
      const info = this.mountCartridge(romBytes, forcedMapper);
      const display = this.host.display;
      if (display && typeof display.setScreen === 'function') {
        display.setScreen(0);
        display.cls();
      }
      this.syncWorkAreaFromHost();
      const seg3 = this.mapperRegs[3] & 15;
      this.mapperRam.set(this.memory.subarray(0xC000, 0x10000), seg3 * 16384);
      try {
        await this.runAsync(info.entryPoint, 0, shouldStop, true);
      } finally {
        this.ejectCartridge();
      }
      return info;
    }

    async bootDiskAsync(dskBytes, name = 'DISK.DSK', shouldStop = () => false, driveIdx = 0) {
      const d = driveIdx & 1;
      const otherDrive = 1 - d;
      const savedOther = this.disks[otherDrive];
      const disk = this.mountDisk(dskBytes, name, d);
      this.activeDiskDrive = d;
      const boot = disk.inspectBootSector();
      if (!boot.hasBootJump || boot.isStockMsxDosBoot) {
        return { mode: 'FALLBACK_FAT12', disk, boot, driveIdx: d };
      }

      this.reset();
      this.disks[d] = disk;
      this.disks[otherDrive] = savedOther;
      this.activeDiskDrive = d;
      this.diskChanged[d] = false;
      this.slotBankingActive = true;
      this.syncFontToBiosRom();
      this.syncMemoryToMapperRam();
      // Standard MSX Disk-ROM Boot Mapping:
      // Page 0 = Slot 0 (BIOS ROM), Page 1 = Slot 2 (Virtual Disk-ROM &H4010), Page 2 = Slot 3 (RAM), Page 3 = Slot 3 (RAM)
      // Binary: 11_11_10_00 = 0xF8
      this.primarySlotReg = 0xF8;
      for (let p = 0; p < 4; p++) this.refreshMappedPage(p);

      // Load Sector 0 (512 bytes) into &HC000..&HC1FF per MSX Disk-ROM boot specification
      const sec0 = disk.readSector(0);
      if (sec0) {
        for (let i = 0; i < 512; i++) this.writeMem(0xC000 + i, sec0[i]);
      }

      const display = this.host.display;
      if (display && typeof display.setScreen === 'function') {
        display.setScreen(0);
        display.cls();
      }
      this.syncWorkAreaFromHost();
      const seg3 = this.mapperRegs[3] & 15;
      this.mapperRam.set(this.memory.subarray(0xC000, 0x10000), seg3 * 16384);

      this.iff1 = true;
      this.iff2 = true;
      this.im = 1;
      // Authentic MSX Disk-ROM 2-pass boot protocol:
      // Pass 1 (CY=0): called before Disk-BASIC/BDOS init (DSKIO-only boot sectors run here;
      //   BDOS &HF37D boot sectors start with RET NC (0xD0) and return immediately).
      // Pass 2 (CY=1): called after Disk-BASIC/BDOS init (RET NC falls through and runs boot loader).
      this.flags.cy = 0;
      this.c = boot.mediaId & 0xFF;

      let cyclesBefore = this.totalCycles + this.tStates;
      let ranCycles = 0;
      try {
        await this.runAsync(boot.entryAddr, 0, shouldStop, true);
        ranCycles = (this.totalCycles + this.tStates) - cyclesBefore;
        if (!shouldStop() && this.flags.cy === 0 && ranCycles < 200) {
          this.flags.cy = 1;
          this.c = boot.mediaId & 0xFF;
          cyclesBefore = this.totalCycles + this.tStates;
          await this.runAsync(boot.entryAddr, 0, shouldStop, true);
          ranCycles = (this.totalCycles + this.tStates) - cyclesBefore;
        }
      } finally {
        this.ejectCartridge();
      }

      // If boot sector returned with CY=1 (declined custom boot) without user stopping, fall back to FAT12
      if (!shouldStop() && this.flags.cy === 1 && ranCycles < 50000) {
        return { mode: 'FALLBACK_FAT12', disk, boot };
      }
      return { mode: 'CUSTOM_BOOT', disk, boot, cycles: ranCycles };
    }

    syncWorkAreaFromHost() {
      const display = this.host.display;
      const interp = this.host.interp;
      if (interp && typeof interp.getTimeTicks === 'function') {
        const jiffy = interp.getTimeTicks() & 0xFFFF;
        this.memory[0xFC9E] = jiffy & 0xFF;
        this.memory[0xFC9F] = (jiffy >> 8) & 0xFF;
      }
      if (display) {
        this.memory[0xF3B0] = (display.cols || 40) & 0xFF;
        this.memory[0xF3B1] = (display.rows || 24) & 0xFF;
        this.memory[0xF3DC] = ((display.cursorY || 0) + 1) & 0xFF;
        this.memory[0xF3DD] = ((display.cursorX || 0) + 1) & 0xFF;
        this.memory[0xF3DE] = display.keyOn ? 1 : 0;
        this.memory[0xF3E9] = (display.fgColor ?? 15) & 0xFF;
        this.memory[0xF3EA] = (display.bgColor ?? 4) & 0xFF;
        this.memory[0xF3EB] = (display.borderColor ?? 4) & 0xFF;
        this.memory[0xFCAF] = (display.screenMode || 0) & 0xFF;
        this.syncVdpModeRegs(display.screenMode || 0);
        const spBits = ((display.spriteSize >= 2) ? 0x02 : 0) | ((display.spriteSize & 1) ? 0x01 : 0);
        this.vdpRegs[1] = (this.vdpRegs[1] & 0xFC) | spBits;
        this.memory[0xF3E0] = this.vdpRegs[1];
      }
    }

    syncVdpModeRegs(mode) {
      const m = mode & 0x0F;
      let r0Bits = 0x00, r1Bits = 0x00;
      switch (m) {
        case 0: r0Bits = (this.host.display && this.host.display.cols === 80) ? 0x04 : 0x00; r1Bits = 0x10; break;
        case 1: r0Bits = 0x00; r1Bits = 0x00; break;
        case 2: r0Bits = 0x02; r1Bits = 0x00; break;
        case 3: r0Bits = 0x00; r1Bits = 0x08; break;
        case 4: r0Bits = 0x04; r1Bits = 0x00; break;
        case 5: r0Bits = 0x06; r1Bits = 0x00; break;
        case 6: r0Bits = 0x08; r1Bits = 0x00; break;
        case 7: r0Bits = 0x0A; r1Bits = 0x00; break;
        case 8: r0Bits = 0x0E; r1Bits = 0x00; break;
        default: return;
      }
      this.vdpRegs[0] = (this.vdpRegs[0] & ~0x0E) | r0Bits;
      this.vdpRegs[1] = (this.vdpRegs[1] & ~0x18) | r1Bits;
      this.memory[0xF3DF] = this.vdpRegs[0];
      this.memory[0xF3E0] = this.vdpRegs[1];
    }

    readMem(addr) {
      const a = addr & 0xFFFF;
      if (this.slotBankingActive && this.cartridge && this.cartridge.isSccAddr(a)) {
        const page = (a >> 14) & 3;
        if (((this.primarySlotReg >> (page * 2)) & 3) === 1) {
          const audio = this.host.audio;
          if (audio && typeof audio.sccRead === 'function') {
            return audio.sccRead(a, this.cartridge.sccPlusEnabled) & 0xFF;
          }
        }
      }
      if (a === 0xFC9E || a === 0xFC9F) {
        const interp = this.host.interp;
        if (interp && typeof interp.getTimeTicks === 'function') {
          const jiffy = interp.getTimeTicks() & 0xFFFF;
          this.memory[0xFC9E] = jiffy & 0xFF;
          this.memory[0xFC9F] = (jiffy >> 8) & 0xFF;
        }
      }
      return this.memory[a];
    }

    writeMem(addr, val) {
      const a = addr & 0xFFFF;
      const v = val & 0xFF;
      if (this.slotBankingActive) {
        const page = (a >> 14) & 3;
        const slot = (this.primarySlotReg >> (page * 2)) & 3;
        if (slot === 3) {
          const seg = this.mapperRegs[page] & 15;
          this.mapperRam[seg * 16384 + (a & 0x3FFF)] = v;
          this.memory[a] = v;
        } else if (slot === 1 && this.cartridge) {
          if (this.cartridge.isSccAddr(a)) {
            const audio = this.host.audio;
            if (audio && typeof audio.sccWrite === 'function') {
              audio.sccWrite(a, v, this.cartridge.sccPlusEnabled);
            }
            return;
          }
          const patch = this.cartridge.write(a, v);
          if (patch) {
            const targetPage = (patch.base >> 14) & 3;
            if (((this.primarySlotReg >> (targetPage * 2)) & 3) === 1) {
              this.cartridge.copyRomSlice(patch.romOff, this.memory, patch.base, patch.len);
            }
          }
          return;
        } else {
          return; // Slot 0 (BIOS ROM), Slot 2 (Disk-ROM/Empty), or unmounted Slot 1 is read-only
        }
      } else {
        this.memory[a] = v;
      }
      if (a === 0xFC9E || a === 0xFC9F) {
        const interp = this.host.interp;
        if (interp && typeof interp.setTimeTicks === 'function') {
          const jiffy = this.memory[0xFC9E] | (this.memory[0xFC9F] << 8);
          interp.setTimeTicks(jiffy);
        }
      } else if (a === 0xFCA9) {
        // CSRSW (&HFCA9): MSX cursor display switch (0=OFF, non-zero=ON)
        const display = this.host.display;
        if (display) {
          display.cursorVisible = (v !== 0);
          if (typeof display.renderCursor === 'function') display.renderCursor();
        }
      }
    }

    loadBytes(addr, bytes) {
      for (let i = 0; i < bytes.length; i++) {
        const a = (addr + i) & 0xFFFF;
        const v = bytes[i] & 0xFF;
        this.memory[a] = v;
        const page = (a >> 14) & 3;
        const seg = this.mapperRegs[page] & 15;
        this.mapperRam[seg * 16384 + (a & 0x3FFF)] = v;
      }
    }

    /* --- Register & Flag Helpers --- */
    getBC() { return (this.b << 8) | this.c; }
    setBC(v) { this.b = (v >> 8) & 0xFF; this.c = v & 0xFF; }
    getDE() { return (this.d << 8) | this.e; }
    setDE(v) { this.d = (v >> 8) & 0xFF; this.e = v & 0xFF; }
    getHL() { return (this.h << 8) | this.l; }
    setHL(v) { this.h = (v >> 8) & 0xFF; this.l = v & 0xFF; }

    push16(val) {
      this.sp = (this.sp - 1) & 0xFFFF;
      this.writeMem(this.sp, (val >> 8) & 0xFF);
      this.sp = (this.sp - 1) & 0xFFFF;
      this.writeMem(this.sp, val & 0xFF);
    }

    pop16() {
      const lo = this.memory[this.sp];
      this.sp = (this.sp + 1) & 0xFFFF;
      const hi = this.memory[this.sp];
      this.sp = (this.sp + 1) & 0xFFFF;
      return (hi << 8) | lo;
    }

    getPSW() {
      let psw = this.flags.n ? 0x02 : 0x00;
      if (this.flags.s)  psw |= 0x80;
      if (this.flags.z)  psw |= 0x40;
      if (this.flags.f5) psw |= 0x20;
      if (this.flags.ac) psw |= 0x10;
      if (this.flags.f3) psw |= 0x08;
      if (this.flags.p)  psw |= 0x04;
      if (this.flags.cy) psw |= 0x01;
      return (this.a << 8) | psw;
    }

    setPSW(val) {
      this.a = (val >> 8) & 0xFF;
      const psw = val & 0xFF;
      this.flags.s  = (psw & 0x80) ? 1 : 0;
      this.flags.z  = (psw & 0x40) ? 1 : 0;
      this.flags.f5 = (psw & 0x20) ? 1 : 0;
      this.flags.ac = (psw & 0x10) ? 1 : 0;
      this.flags.f3 = (psw & 0x08) ? 1 : 0;
      this.flags.p  = (psw & 0x04) ? 1 : 0;
      this.flags.cy = (psw & 0x01) ? 1 : 0;
      this.flags.n  = (psw & 0x02) ? 1 : 0;
    }

    getReg(r) {
      switch (r) {
        case 0: return this.b; case 1: return this.c;
        case 2: return this.d; case 3: return this.e;
        case 4: return this.h; case 5: return this.l;
        case 6: return this.memory[this.getHL()];
        case 7: return this.a;
      }
      return 0;
    }

    setReg(r, val) {
      val &= 0xFF;
      switch (r) {
        case 0: this.b = val; break; case 1: this.c = val; break;
        case 2: this.d = val; break; case 3: this.e = val; break;
        case 4: this.h = val; break; case 5: this.l = val; break;
        case 6: this.writeMem(this.getHL(), val); break;
        case 7: this.a = val; break;
      }
    }

    getRP(p) {
      switch (p) {
        case 0: return this.getBC(); case 1: return this.getDE();
        case 2: return this.getHL(); case 3: return this.sp;
      }
      return 0;
    }

    setRP(p, val) {
      val &= 0xFFFF;
      switch (p) {
        case 0: this.setBC(val); break; case 1: this.setDE(val); break;
        case 2: this.setHL(val); break; case 3: this.sp = val; break;
      }
    }

    zSet35(v) { this.flags.f3 = (v >> 3) & 1; this.flags.f5 = (v >> 5) & 1; }

    setSZP(res) {
      this.zSet35(res & 255);
      this.flags.z = ((res & 0xFF) === 0) ? 1 : 0;
      this.flags.s = (res & 0x80) ? 1 : 0;
      this.flags.p = this.parityTable[res & 0xFF];
    }

    zSetSZ(v) {
      this.flags.s = (v >> 7) & 1;
      this.flags.z = (v & 255) === 0 ? 1 : 0;
      this.zSet35(v & 255);
    }

    zSetOverflowAdd(a, b, c, res) { this.flags.p = ((~(a ^ b) & (a ^ res) & 128) !== 0) ? 1 : 0; }
    zSetOverflowSub(a, b, c, res) { this.flags.p = (((a ^ b) & (a ^ res) & 128) !== 0) ? 1 : 0; }

    add8(val, carry) {
      const c = carry ? this.flags.cy : 0;
      const res = this.a + val + c;
      this.flags.cy = (res > 0xFF) ? 1 : 0;
      this.flags.ac = (((this.a & 0x0F) + (val & 0x0F) + c) > 0x0F) ? 1 : 0;
      this.flags.n = 0;
      const previous = this.a;
      this.a = res & 0xFF;
      this.setSZP(this.a);
      this.zSetOverflowAdd(previous, val, c, this.a);
    }

    sub8(val, borrow) {
      const b = borrow ? this.flags.cy : 0;
      const res = this.a - val - b;
      this.flags.cy = (res < 0) ? 1 : 0;
      this.flags.ac = ((this.a & 0x0F) < ((val & 0x0F) + b)) ? 1 : 0;
      this.flags.n = 1;
      const previous = this.a;
      this.a = res & 0xFF;
      this.setSZP(this.a);
      this.zSetOverflowSub(previous, val, b, this.a);
    }

    ana8(val) {
      this.a &= val;
      this.flags.cy = 0; this.flags.ac = 1; this.flags.n = 0;
      this.setSZP(this.a);
    }

    xra8(val) { this.a ^= val; this.flags.cy = 0; this.flags.ac = 0; this.flags.n = 0; this.setSZP(this.a); }
    ora8(val) { this.a |= val; this.flags.cy = 0; this.flags.ac = 0; this.flags.n = 0; this.setSZP(this.a); }

    cmp8(val) {
      const res = this.a - val;
      this.flags.cy = (res < 0) ? 1 : 0;
      this.flags.ac = ((this.a & 0x0F) < (val & 0x0F)) ? 1 : 0;
      this.flags.n = 1;
      this.setSZP(res & 0xFF);
      this.zSet35(val & 255);
      this.flags.p = (((this.a ^ val) & (this.a ^ res) & 0x80) !== 0) ? 1 : 0;
    }

    testCond(cc) {
      switch (cc) {
        case 0: return this.flags.z === 0;
        case 1: return this.flags.z === 1;
        case 2: return this.flags.cy === 0;
        case 3: return this.flags.cy === 1;
        case 4: return this.flags.p === 0;
        case 5: return this.flags.p === 1;
        case 6: return this.flags.s === 0;
        case 7: return this.flags.s === 1;
      }
      return false;
    }

    /* --- Z80 / R800 Instruction Helpers --- */
    zFetch() { const v = this.memory[this.pc]; this.pc = (this.pc + 1) & 65535; return v; }
    zWord() { const l = this.zFetch(); return l | (this.zFetch() << 8); }
    zAbsoluteAddress() { const addr = this.zWord(); this.wz = (addr + 1) & 65535; return addr; }
    zSigned(v) { return (v & 128) ? v - 256 : v; }
    zRead16(a) { return this.readMem(a) | (this.readMem(a + 1) << 8); }
    zWrite16(a, v) { this.writeMem(a, v & 255); this.writeMem(a + 1, (v >> 8) & 255); }

    zAdd16(a, b, carry = 0, subtract = false) {
      this.wz = (a + 1) & 0xFFFF;
      const v = subtract ? (a - b - carry) : (a + b + carry);
      const r = v & 65535;
      this.flags.ac = subtract
        ? ((a & 4095) < ((b & 4095) + carry) ? 1 : 0)
        : (((a & 4095) + (b & 4095) + carry) > 4095 ? 1 : 0);
      this.flags.cy = subtract ? (v < 0 ? 1 : 0) : (v > 65535 ? 1 : 0);
      this.flags.n = subtract ? 1 : 0;
      this.flags.s = (r >> 15) & 1;
      this.flags.z = r === 0 ? 1 : 0;
      this.flags.p = subtract
        ? (((a ^ b) & (a ^ r) & 32768) ? 1 : 0)
        : ((~(a ^ b) & (a ^ r) & 32768) ? 1 : 0);
      this.zSet35((r >> 8) & 255);
      return r;
    }

    zRotateShift(v, kind) {
      const old = this.flags.cy;
      let c, r;
      switch (kind) {
        case 0: c = v >> 7; r = (v << 1) | c; break;            // RLC
        case 1: c = v & 1;  r = (v >> 1) | (c << 7); break;     // RRC
        case 2: c = v >> 7; r = (v << 1) | old; break;          // RL
        case 3: c = v & 1;  r = (v >> 1) | (old << 7); break;   // RR
        case 4: c = v >> 7; r = v << 1; break;                  // SLA
        case 5: c = v & 1;  r = (v >> 1) | (v & 128); break;    // SRA
        case 6: c = v >> 7; r = (v << 1) | 1; break;            // SLL (undocumented)
        default: c = v & 1; r = v >> 1; break;                  // SRL
      }
      r &= 255;
      this.flags.cy = c; this.flags.ac = 0; this.flags.n = 0;
      this.setSZP(r);
      return r;
    }

    zCB(op, addr = null) {
      if (addr !== null) this.wz = addr;
      const x = op >> 6, y = (op >> 3) & 7, z = op & 7;
      const v = addr === null ? this.getReg(z) : this.memory[addr];
      if (x === 0) {
        const r = this.zRotateShift(v, y);
        if (addr !== null) { this.writeMem(addr, r); if (z !== 6) this.setReg(z, r); }
        else this.setReg(z, r);
      } else if (x === 1) {
        const bit = (v >> y) & 1;
        this.flags.z = bit ? 0 : 1;
        this.flags.p = this.flags.z;
        this.flags.ac = 1; this.flags.n = 0;
        this.flags.s = (y === 7 && bit) ? 1 : 0;
        this.zSet35(addr !== null || z === 6 ? (this.wz >>> 8) : v);
      } else {
        const r = x === 2 ? (v & ~(1 << y)) : (v | (1 << y));
        if (addr !== null) { this.writeMem(addr, r); if (z !== 6) this.setReg(z, r); }
        else this.setReg(z, r);
      }
    }

    zRepeatBlock() {
      this.pc = (this.pc - 2) & 65535;
      this.wz = (this.pc + 1) & 65535;
    }

    zED(op) {
      // R800 hardware multipliers
      if ([0xC1, 0xC9, 0xD1, 0xD9, 0xE1, 0xE9, 0xF9].includes(op)) {
        this.execMULUB(this.getReg((op >> 3) & 7));
        return;
      }
      if (op === 0xC3 || op === 0xF3) {
        this.execMULUW(this.getRP((op >> 4) & 3));
        return;
      }
      const y = (op >> 3) & 7, p = y >> 1;
      if ((op & 0xC6) === 0x40) this.wz = (this.getBC() + 1) & 65535;
      if ((op & 0xC7) === 0x40) { // IN r,(C)
        const v = this.zPortIn(this.getBC());
        if (y !== 6) this.setReg(y, v);
        const cy = this.flags.cy;
        this.setSZP(v);
        this.flags.cy = cy; this.flags.ac = 0; this.flags.n = 0;
        return;
      }
      if ((op & 0xC7) === 0x41) { this.zPortOut(this.getBC(), y === 6 ? 0 : this.getReg(y)); return; }
      if ((op & 0xCF) === 0x42) { this.setHL(this.zAdd16(this.getHL(), this.getRP(p), this.flags.cy, true)); return; }
      if ((op & 0xCF) === 0x4A) { this.setHL(this.zAdd16(this.getHL(), this.getRP(p), this.flags.cy, false)); return; }
      if ((op & 0xCF) === 0x43) { const a = this.zAbsoluteAddress(); this.zWrite16(a, this.getRP(p)); return; }
      if ((op & 0xCF) === 0x4B) { const a = this.zAbsoluteAddress(); this.setRP(p, this.zRead16(a)); return; }
      if ((op & 0xC7) === 0x44) { const a = this.a; this.a = 0; this.sub8(a, false); return; } // NEG
      if ((op & 0xC7) === 0x45) { this.wz = this.pc = this.pop16(); this.iff1 = this.iff2; return; } // RETN/RETI
      if ((op & 0xC7) === 0x46) { this.im = ([0, 0, 1, 2, 0, 0, 1, 2])[y]; return; }
      if (op === 0x47) { this.i = this.a; return; }
      if (op === 0x4F) { this.r = this.a; return; }
      if (op === 0x57 || op === 0x5F) {
        this.a = op === 0x57 ? this.i : this.r;
        const cy = this.flags.cy;
        this.zSetSZ(this.a);
        this.flags.p = this.iff2 ? 1 : 0;
        this.flags.cy = cy; this.flags.ac = 0; this.flags.n = 0;
        return;
      }
      if (op === 0x67 || op === 0x6F) { // RRD / RLD
        const addr = this.getHL(), v = this.memory[addr], a = this.a;
        this.wz = (addr + 1) & 65535;
        if (op === 0x67) { this.writeMem(addr, ((a & 15) << 4) | (v >> 4)); this.a = (a & 240) | (v & 15); }
        else { this.writeMem(addr, ((v << 4) & 240) | (a & 15)); this.a = (a & 240) | (v >> 4); }
        const cy = this.flags.cy;
        this.setSZP(this.a);
        this.flags.cy = cy; this.flags.ac = 0; this.flags.n = 0;
        return;
      }
      if ([0xA0,0xA8,0xB0,0xB8,0xA1,0xA9,0xB1,0xB9,0xA2,0xAA,0xB2,0xBA,0xA3,0xAB,0xB3,0xBB].includes(op)) {
        const dir = (op & 8) ? -1 : 1, repeat = (op & 16) !== 0, group = op & 3;
        if (group === 0) { // LDI / LDD / LDIR / LDDR
          const srcByte = this.memory[this.getHL()];
          this.writeMem(this.getDE(), srcByte);
          this.setDE((this.getDE() + dir) & 65535);
          this.setHL((this.getHL() + dir) & 65535);
          this.setBC((this.getBC() - 1) & 65535);
          this.flags.ac = 0; this.flags.n = 0; this.flags.p = this.getBC() ? 1 : 0;
          const sum = (this.a + srcByte) & 255;
          this.flags.f3 = (sum >> 3) & 1; this.flags.f5 = (sum >> 1) & 1;
          if (repeat && this.getBC()) this.zRepeatBlock();
        } else if (group === 1) { // CPI / CPD / CPIR / CPDR
          const a = this.a, b = this.memory[this.getHL()], v = (a - b) & 255, cy = this.flags.cy;
          this.setHL((this.getHL() + dir) & 65535);
          this.setBC((this.getBC() - 1) & 65535);
          this.zSetSZ(v);
          this.flags.ac = ((a & 15) < (b & 15)) ? 1 : 0;
          this.flags.n = 1; this.flags.p = this.getBC() ? 1 : 0; this.flags.cy = cy;
          const adj = (v - this.flags.ac) & 255;
          this.flags.f3 = (adj >> 3) & 1; this.flags.f5 = (adj >> 1) & 1;
          if (repeat && this.getBC() && !this.flags.z) this.zRepeatBlock();
          else this.wz = (this.wz + dir) & 65535;
        } else { // INI / IND / INIR / INDR / OUTI / OUTD / OTIR / OTDR
          const oldHL = this.getHL();
          const oldBC = this.getBC();
          this.b = (this.b - 1) & 255;
          const value = group === 2 ? this.zPortIn(this.getBC()) : this.memory[oldHL];
          if (group === 2) this.writeMem(oldHL, value);
          else this.zPortOut(oldBC, value);
          this.setHL((oldHL + dir) & 65535);
          const k = value + (group === 2 ? ((this.c + dir) & 255) : (this.l & 255));
          this.flags.s = (this.b >> 7) & 1;
          this.flags.z = this.b === 0 ? 1 : 0;
          this.flags.f5 = (this.b >> 5) & 1;
          this.flags.f3 = (this.b >> 3) & 1;
          this.flags.ac = k > 255 ? 1 : 0;
          this.flags.cy = this.flags.ac;
          this.flags.p = this.parityTable[((k & 7) ^ this.b) & 255];
          this.flags.n = (value >> 7) & 1;
          if (repeat && this.b) this.zRepeatBlock();
          else this.wz = ((group === 2 ? oldBC : this.getBC()) + dir) & 65535;
        }
      }
    }

    zIndex(which) { return which === 0xDD ? this.ix : this.iy; }
    zSetIndex(which, v) { if (which === 0xDD) this.ix = v & 65535; else this.iy = v & 65535; }

    zIndexed(which) {
      let op = this.zFetch();
      while (op === 0xDD || op === 0xFD) { which = op; op = this.zFetch(); }
      if (op === 0xCB) {
        const d = this.zSigned(this.zFetch());
        const cb = this.zFetch();
        this.zCB(cb, (this.zIndex(which) + d) & 65535);
        return;
      }
      if (op === 0xED) { this.zED(this.zFetch()); return; }
      let ix = this.zIndex(which), disp = null;
      const addr = () => { if (disp === null) disp = this.zSigned(this.zFetch()); return this.wz = (ix + disp) & 65535; };
      const get = (r) => r === 4 ? (ix >> 8) & 255 : r === 5 ? ix & 255 : r === 6 ? this.memory[addr()] : this.getReg(r);
      const put = (r, v) => {
        v &= 255;
        if (r === 4) { ix = (ix & 255) | (v << 8); this.zSetIndex(which, ix); }
        else if (r === 5) { ix = (ix & 65280) | v; this.zSetIndex(which, ix); }
        else if (r === 6) this.writeMem(addr(), v);
        else this.setReg(r, v);
      };
      if (op === 0x21) { this.zSetIndex(which, this.zWord()); return; }
      if (op === 0x22) { this.zWrite16(this.zAbsoluteAddress(), ix); return; }
      if (op === 0x2A) { this.zSetIndex(which, this.zRead16(this.zAbsoluteAddress())); return; }
      if (op === 0x23 || op === 0x2B) { this.zSetIndex(which, (ix + (op === 0x23 ? 1 : -1)) & 65535); return; }
      if ((op & 0xCF) === 0x09) {
        const p = (op >> 4) & 3, v = p === 2 ? ix : this.getRP(p), sum = ix + v;
        this.wz = (ix + 1) & 65535;
        this.flags.cy = sum > 65535 ? 1 : 0;
        this.flags.ac = (((ix & 4095) + (v & 4095)) > 4095) ? 1 : 0;
        this.flags.n = 0;
        this.zSet35((sum >> 8) & 255);
        this.zSetIndex(which, sum);
        return;
      }
      if (op === 0xE1) { this.zSetIndex(which, this.pop16()); return; }
      if (op === 0xE5) { this.push16(ix); return; }
      if (op === 0xE3) { const v = this.zRead16(this.sp); this.zWrite16(this.sp, ix); this.wz = v; this.zSetIndex(which, v); return; }
      if (op === 0xE9) { this.pc = ix; return; }
      if (op === 0xF9) { this.sp = ix; return; }
      if ((op & 0xC7) === 0x04) {
        const r = (op >> 3) & 7;
        if (r >= 4 && r <= 6) {
          const old = get(r), v = (old + 1) & 255;
          this.flags.ac = (old & 15) === 15 ? 1 : 0; this.flags.n = 0;
          this.zSetSZ(v); this.flags.p = old === 127 ? 1 : 0; this.zSet35(v);
          put(r, v); return;
        }
      }
      if ((op & 0xC7) === 0x05) {
        const r = (op >> 3) & 7;
        if (r >= 4 && r <= 6) {
          const old = get(r), v = (old - 1) & 255;
          this.flags.ac = (old & 15) === 0 ? 1 : 0; this.flags.n = 1;
          this.zSetSZ(v); this.flags.p = old === 128 ? 1 : 0; this.zSet35(v);
          put(r, v); return;
        }
      }
      if ((op & 0xC7) === 0x06) {
        const r = (op >> 3) & 7;
        if (r >= 4 && r <= 6) { if (r === 6) addr(); put(r, this.zFetch()); return; }
      }
      if (op >= 0x40 && op <= 0x7F && op !== 0x76) {
        const y = (op >> 3) & 7, z = op & 7;
        if ((y >= 4 && y <= 6) || (z >= 4 && z <= 6)) {
          if (y === 6 || z === 6) {
            const a = addr();
            const v = z === 6 ? this.memory[a] : z === 4 ? this.h : z === 5 ? this.l : this.getReg(z);
            if (y === 6) this.writeMem(a, v);
            else if (y === 4) this.h = v;
            else if (y === 5) this.l = v;
            else this.setReg(y, v);
          } else {
            put(y, get(z));
          }
          return;
        }
      }
      if (op >= 0x80 && op <= 0xBF) {
        const r = op & 7;
        if (r >= 4 && r <= 6) { this.zAlu((op >> 3) & 7, get(r)); return; }
      }
      this.pc = (this.pc - 1) & 65535;
      this.step();
    }

    zAlu(y, v) {
      switch (y) {
        case 0: this.add8(v, false); break; case 1: this.add8(v, true); break;
        case 2: this.sub8(v, false); break; case 3: this.sub8(v, true); break;
        case 4: this.ana8(v); break; case 5: this.xra8(v); break;
        case 6: this.ora8(v); break; case 7: this.cmp8(v); break;
      }
    }

    zBaseSpecial(op) {
      if (op === 0x08) { // EX AF,AF'
        const a = this.a, f = this.getPSW() & 255;
        this.a = this.altA; this.setPSW((this.a << 8) | this.altF);
        this.altA = a; this.altF = f;
        return true;
      }
      if (op === 0xD9) { // EXX
        let v = this.getBC(); this.setBC(this.altBC); this.altBC = v;
        v = this.getDE(); this.setDE(this.altDE); this.altDE = v;
        v = this.getHL(); this.setHL(this.altHL); this.altHL = v;
        return true;
      }
      if (op === 0x10) { // DJNZ
        const d = this.zSigned(this.zFetch());
        this.b = (this.b - 1) & 255;
        if (this.b) this.wz = this.pc = (this.pc + d) & 65535;
        return true;
      }
      if (op === 0x18 || op === 0x20 || op === 0x28 || op === 0x30 || op === 0x38) { // JR
        const d = this.zSigned(this.zFetch());
        if (op === 0x18 || this.testCond(({ 0x20: 0, 0x28: 1, 0x30: 2, 0x38: 3 })[op])) {
          this.wz = this.pc = (this.pc + d) & 65535;
        }
        return true;
      }
      if (op === 0xF3) { this.iff1 = false; this.iff2 = false; return true; }
      if (op === 0xFB) { this.iff1 = true; this.iff2 = true; return true; }
      if (op === 0xD3) { // OUT (n),A
        const port = (this.a << 8) | this.zFetch();
        this.wz = (port & 0xFF00) | ((port + 1) & 255);
        this.zPortOut(port, this.a);
        return true;
      }
      if (op === 0xDB) { // IN A,(n)
        const port = (this.a << 8) | this.zFetch();
        this.wz = (port + 1) & 65535;
        this.a = this.zPortIn(port);
        return true;
      }
      return false;
    }

    execMULUB(rVal) {
      const prod = (this.a * rVal) & 0xFFFF;
      this.setHL(prod);
      this.setR800MultiplyFlags(prod, 0xFF);
    }

    execMULUW(ssVal) {
      const prod = this.getHL() * ssVal;
      this.setHL(prod & 0xFFFF);
      this.setDE(Math.floor(prod / 65536) & 0xFFFF);
      this.setR800MultiplyFlags(prod, 0xFFFF);
    }

    setR800MultiplyFlags(product, operandMax) {
      this.flags.s = 0;
      this.flags.z = product === 0 ? 1 : 0;
      this.flags.p = 0;
      this.flags.cy = product > operandMax ? 1 : 0;
    }

    readKeyMatrixRow(row) {
      const r = row & 0x0F;
      let bits = 0xFF;
      const interp = this.host.interp;
      const pressed = interp && interp.pressedKeys ? interp.pressedKeys : null;
      if (pressed && r < MSX_KEY_MATRIX.length) {
        const rowKeys = MSX_KEY_MATRIX[r];
        for (let b = 0; b < 8; b++) {
          const code = rowKeys[b];
          if (!code) continue;
          if (pressed.has(code)) bits &= ~(1 << b);
          if (code === 'ShiftLeft' && pressed.has('ShiftRight')) bits &= ~(1 << b);
          if (code === 'ControlLeft' && pressed.has('ControlRight')) bits &= ~(1 << b);
        }
      }
      return bits;
    }

    readJoystickPort(portIdx) {
      // Active-low bits: 0=Up, 1=Down, 2=Left, 3=Right, 4=TrigA, 5=TrigB
      if (portIdx !== 0) return 0x3F;
      const interp = this.host.interp;
      const pressed = interp && interp.pressedKeys ? interp.pressedKeys : null;
      const mouse = interp && interp.mouse ? interp.mouse : null;
      let bits = 0x3F;
      if (pressed) {
        if (pressed.has('ArrowUp')) bits &= ~0x01;
        if (pressed.has('ArrowDown')) bits &= ~0x02;
        if (pressed.has('ArrowLeft')) bits &= ~0x04;
        if (pressed.has('ArrowRight')) bits &= ~0x08;
        if (pressed.has('Space') || pressed.has('KeyZ')) bits &= ~0x10;
        if (pressed.has('KeyX')) bits &= ~0x20;
      }
      if (mouse) {
        if (mouse.leftBtn) bits &= ~0x10;
        if (mouse.rightBtn) bits &= ~0x20;
      }
      return bits;
    }

    /* --- Unified VDP / VRAM / Sprite / RTC Helpers --- */
    decodeVdpScreenMode() {
      const r0 = this.vdpRegs[0];
      const r1 = this.vdpRegs[1];
      const m1 = (r1 >> 4) & 1;
      const m2 = (r1 >> 3) & 1;
      const m3 = (r0 >> 1) & 1;
      const m4 = (r0 >> 2) & 1;
      const m5 = (r0 >> 3) & 1;
      const bits = (m5 << 4) | (m4 << 3) | (m3 << 2) | (m2 << 1) | m1;
      switch (bits) {
        case 0b00001: return 0; // TEXT 1 (40)
        case 0b01001: return 0; // TEXT 2 (80)
        case 0b00000: return 1; // GRAPHIC 1
        case 0b00100: return 2; // GRAPHIC 2
        case 0b00010: return 3; // MULTICOLOR
        case 0b01000: return 4; // GRAPHIC 3
        case 0b01100: return 5; // GRAPHIC 4 (SCREEN 5)
        case 0b10000: return 6; // GRAPHIC 5 (SCREEN 6)
        case 0b10100: return 7; // GRAPHIC 6 (SCREEN 7)
        case 0b11100: {         // GRAPHIC 7 (SCREEN 8 / V9958 SCREEN 10, 11, 12)
          const r25 = this.vdpRegs[25] & 0xFF;
          if ((r25 & 0x18) === 0x18) return 10; // YJK + YAE (SCREEN 10/11)
          if ((r25 & 0x08) === 0x08) return 12; // Pure YJK (SCREEN 12)
          return 8;
        }
        default: return -1;
      }
    }

    syncVdpSpriteTables() {
      const display = this.host.display;
      if (!display) return;
      const sat = (((this.vdpRegs[11] & 0x03) << 15) | ((this.vdpRegs[5] & 0xFC) << 7)) & 0x1FFFF;
      display.vdpSatBase = sat;
      display.vdpSctBase = (sat - 0x200) & 0x1FFFF;
      display.vdpSptBase = ((this.vdpRegs[6] & 0x3F) << 11) & 0x1FFFF;
    }

    writeVdpRegister(reg, val, updateSysVars = false) {
      const r = reg & 0x3F;
      const v = val & 0xFF;
      const display = this.host.display;
      this.vdpRegs[r] = v;
      if (updateSysVars) {
        if (r <= 7) this.memory[0xF3DF + r] = v; // RG0SAV..RG7SAV
        else if (r >= 8 && r <= 23) this.memory[0xFFE7 + (r - 8)] = v; // RG8SAV..RG23SAV
        else if (r >= 25 && r <= 27) this.memory[0xFFFA + (r - 25)] = v; // RG25SAV..RG27SAV (V9958)
      }

      if ((r === 0 || r === 1) && display) {
        const spSize = ((this.vdpRegs[1] & 0x02) ? 2 : 0) | (this.vdpRegs[1] & 0x01);
        const decoded = this.decodeVdpScreenMode();
        if (decoded >= 0 && decoded !== display.screenMode && (this.cartridge || this.dos2Hook || decoded >= 4)) {
          try {
            display.setScreen(decoded, spSize);
            this.memory[0xFCAF] = decoded;
            if (decoded >= 1 && this.onGraphicsActivity) this.onGraphicsActivity('VDP_MODE');
          } catch (_) {}
        } else {
          display.spriteSize = spSize;
          if (r === 1 && typeof display.renderSprites === 'function') display.renderSprites();
        }
      } else if (r === 2 && display && display.screenMode >= 5) {
        const dp = (display.screenMode >= 7) ? ((v >> 5) & 1) : ((v >> 5) & 3);
        if (dp < display.pages.length && dp !== display.displayPage) {
          display.displayPage = dp;
          display.gfxDirty = true;
        }
      } else if ((r === 5 || r === 6 || r === 11) && display) {
        this.syncVdpSpriteTables();
      } else if (r === 7 && display && typeof display.setColor === 'function') {
        const fg = (v >> 4) & 0x0F;
        const bg = v & 0x0F;
        display.setColor(fg || null, bg, bg);
      } else if (r === 9 && display) {
        // V9938 R#9 bit 7 = LN (0 = 192 lines, 1 = 212 lines)
        if (display.screenMode >= 5 && typeof display.setDisplayHeight === 'function') {
          display.setDisplayHeight((v & 0x80) ? 212 : 192);
        }
      } else if (r === 14) {
        this.vdpHighAddr = (v & 0x07) << 14;
      } else if (r === 16) {
        this.vdpPaletteIdx = v & 0x0F;
        this.vdpPaletteSecond = false;
      } else if (r === 17) {
        this.vdpIndReg = v & 0x3F;
        this.vdpIndNoInc = (v & 0x80) !== 0;
      } else if (r === 19) {
        this.vdpHBlankLine = v & 0xFF;
      } else if (r === 23 && display) {
        display.vScroll = v & 0xFF;
        display.gfxDirty = true;
        display.spritesDirty = true;
      } else if (r === 25 && display) {
        // V9958 R#25: bit0=SP2 (2-page H-scroll), bit1=MSK (8px left mask), bit3=YJK, bit4=YAE
        display.hScrollTwoPage = (v & 0x01) !== 0;
        display.hScrollMask8 = (v & 0x02) !== 0;
        display.yjkMode = (v & 0x08) !== 0;
        display.yaeMode = (v & 0x10) !== 0;
        if (display.screenMode === 8 || display.screenMode >= 10) {
          if (display.yjkMode && display.yaeMode) {
            if (display.screenMode !== 10 && display.screenMode !== 11) display.screenMode = 10;
          } else if (display.yjkMode) {
            display.screenMode = 12;
          } else {
            display.screenMode = 8;
          }
          this.memory[0xFCAF] = display.screenMode;
        }
        display.gfxDirty = true;
        display.spritesDirty = true;
      } else if (r === 26 && display) {
        // V9958 R#26: Coarse Horizontal Scroll (bits 0..5 = 0..63 in 8-pixel units)
        display.hScrollCoarse = v & 0x3F;
        display.gfxDirty = true;
        display.spritesDirty = true;
      } else if (r === 27 && display) {
        // V9958 R#27: Fine Horizontal Scroll (bits 0..2 = 0..7 pixels)
        display.hScrollFine = v & 0x07;
        display.gfxDirty = true;
        display.spritesDirty = true;
      } else if (r === 44 && this.vdpTransfer) {
        this.vdpTransferStep(v);
      } else if (r === 46) {
        this.executeVdpCommand(v);
      }
    }

    vdpTransferStep(val) {
      const tr = this.vdpTransfer;
      if (!tr) return;
      const v = val & 0xFF;
      if (tr.cmd === 0xB) { // LMMC: 1 pixel per R#44 write
        this.vdpSetPixel(tr.dx + tr.ix * tr.stepX, tr.dy + tr.iy * tr.stepY, v, tr.logOp);
        tr.ix++;
      } else if (tr.cmd === 0xF) { // HMMC: packed pixels per R#44 write (byte-aligned on V9938)
        const mode = tr.mode;
        const py = tr.dy + tr.iy * tr.stepY;
        if (mode === 5 || mode === 7) {
          const baseX = tr.dx + tr.ix * tr.stepX;
          this.vdpSetPixel(baseX, py, (v >> 4) & 0x0F, 'PSET');
          this.vdpSetPixel(baseX + 1, py, v & 0x0F, 'PSET');
          tr.ix += 2;
        } else if (mode === 6) {
          const baseX = tr.dx + tr.ix * tr.stepX;
          for (let k = 0; k < 4; k++) {
            this.vdpSetPixel(baseX + k, py, (v >> ((3 - k) * 2)) & 3, 'PSET');
          }
          tr.ix += 4;
        } else {
          this.vdpSetPixel(tr.dx + tr.ix * tr.stepX, py, v, 'PSET');
          tr.ix += 1;
        }
      }
      if (tr.ix >= tr.nx) {
        tr.ix = 0;
        tr.iy++;
      }
      if (tr.iy >= tr.ny) {
        this.vdpTransfer = null;
        this.vdpStatus2 &= ~0x81; // Clear TR (bit 7) and CE (bit 0)
      } else {
        this.vdpStatus2 |= 0x81; // Keep TR=1, CE=1
      }
    }

    getVdpLogOpName(opIdx) {
      const table = [
        'PSET', 'AND', 'OR', 'XOR', 'PRESET', 'PSET', 'PSET', 'PSET',
        'TPSET', 'TAND', 'TOR', 'TXOR', 'TPRESET', 'TPSET', 'TPSET', 'TPSET'
      ];
      return table[opIdx & 0x0F];
    }

    vdpGetPixel(x, yFull) {
      const display = this.host.display;
      if (!display || !display.pages || !display.pages.length) return 0;
      const mode = display.screenMode || 0;
      const gw = display.gfxWidth || 256;
      const maxH = mode >= 5 ? 256 : (display.gfxHeight || 192);
      const page = mode >= 5 ? ((yFull >> 8) & (mode >= 7 ? 1 : 3)) : (display.activePage || 0);
      const y = mode >= 5 ? (yFull & 0xFF) : yFull;
      const buf = display.pages[page];
      if (!buf || x < 0 || x >= gw || y < 0 || y >= maxH) return 0;
      return buf[y * gw + x] & 0xFF;
    }

    vdpSetPixel(x, yFull, color, logOp = 'PSET') {
      const display = this.host.display;
      if (!display || !display.pages || !display.pages.length) return;
      const mode = display.screenMode || 0;
      const gw = display.gfxWidth || 256;
      const maxH = mode >= 5 ? 256 : (display.gfxHeight || 192);
      const page = mode >= 5 ? ((yFull >> 8) & (mode >= 7 ? 1 : 3)) : (display.activePage || 0);
      const y = mode >= 5 ? (yFull & 0xFF) : yFull;
      const buf = display.pages[page];
      if (!buf || x < 0 || x >= gw || y < 0 || y >= maxH) return;
      const idx = y * gw + x;
      const next = (typeof display.applyLogOp === 'function')
        ? display.applyLogOp(buf[idx], color, logOp)
        : (color & (mode >= 8 ? 0xFF : 0x0F));
      buf[idx] = next;
      if (page === display.displayPage) display.gfxDirty = true;
    }

    executeVdpCommand(cmr) {
      const display = this.host.display;
      const cmd = (cmr >> 4) & 0x0F;
      const logOp = this.getVdpLogOpName(cmr & 0x0F);
      const r = this.vdpRegs;
      const sx = r[32] | ((r[33] & 1) << 8);
      const sy = r[34] | ((r[35] & 3) << 8);
      const dx = r[36] | ((r[37] & 1) << 8);
      const dy = r[38] | ((r[39] & 3) << 8);
      const nx = (r[40] | ((r[41] & 1) << 8)) || 512;
      const ny = (r[42] | ((r[43] & 3) << 8)) || 1024;
      const clr = r[44] & 0xFF;
      const arg = r[45] & 0xFF;
      const stepX = (arg & 0x04) ? -1 : 1; // DIX
      const stepY = (arg & 0x08) ? -1 : 1; // DIY
      const mode = display ? (display.screenMode || 0) : 0;
      const gw = display ? (display.gfxWidth || 256) : 256;
      // V9938 High-Speed commands (H*/Y*) operate on VRAM bytes and mask low X bit(s)
      const ppb = (mode === 5 || mode === 7) ? 2 : (mode === 6 ? 4 : 1);
      const bMask = ~(ppb - 1);

      if (cmd === 0x0) { // STOP
        this.vdpTransfer = null;
        this.vdpStatus2 &= ~0x81;
        return;
      }
      if (cmd >= 0x4 && this.onGraphicsActivity) this.onGraphicsActivity('VDP_CMD');
      if (cmd === 0xA) { // LMCM (Logical VRAM-to-CPU pixel transfer via S#7)
        this.vdpTransfer = { cmd: 0xA, sx, sy, nx, ny, stepX, stepY, ix: 0, iy: 0 };
        this.vdpStatus7 = this.vdpGetPixel(sx, sy);
        this.vdpStatus2 |= 0x81; // TR=1, CE=1
        return;
      }
      if (cmd === 0xB || cmd === 0xF) { // LMMC / HMMC (CPU -> VRAM transfer via R#44)
        const tDx = (cmd === 0xF) ? (dx & bMask) : dx;
        const tNx = (cmd === 0xF) ? (((nx + ppb - 1) & bMask) || ppb) : nx;
        this.vdpTransfer = { cmd, dx: tDx, dy, nx: tNx, ny, stepX, stepY, logOp, mode, ix: 0, iy: 0 };
        this.vdpTransferStep(clr); // First data byte is already in R#44
        return;
      }
      if (cmd === 0x4) { // POINT
        this.vdpStatus7 = this.vdpGetPixel(sx, sy);
        return;
      }
      if (cmd === 0x5) { // PSET
        this.vdpSetPixel(dx, dy, clr, logOp);
        return;
      }
      if (cmd === 0x6) { // SRCH
        const wantNeq = (arg & 0x02) !== 0;
        const mask = mode >= 8 ? 0xFF : (mode === 6 ? 3 : 15);
        const target = clr & mask;
        let found = false;
        let x = sx;
        for (let i = 0; i < gw; i++) {
          if (x < 0 || x >= gw) break;
          const p = this.vdpGetPixel(x, sy) & mask;
          if (wantNeq ? (p !== target) : (p === target)) {
            this.vdpSearchX = x;
            found = true;
            break;
          }
          x += stepX;
        }
        this.vdpStatus2 = found ? (this.vdpStatus2 | 0x10) : (this.vdpStatus2 & ~0x10);
        return;
      }
      if (cmd === 0x7) { // LINE (Bresenham: NX=major, NY=minor, ARG bit0=MAJ)
        const majY = (arg & 0x01) !== 0;
        const maj = r[40] | ((r[41] & 1) << 8);
        const min = r[42] | ((r[43] & 3) << 8);
        let x = dx, y = dy;
        let err = Math.floor(maj / 2);
        for (let i = 0; i <= maj; i++) {
          this.vdpSetPixel(x, y, clr, logOp);
          if (majY) y += stepY; else x += stepX;
          err += min;
          if (err >= maj && maj > 0) {
            err -= maj;
            if (majY) x += stepX; else y += stepY;
          }
        }
        return;
      }
      if (cmd === 0x8) { // LMMV (Logical fill rectangle)
        for (let iy = 0; iy < ny; iy++) {
          for (let ix = 0; ix < nx; ix++) {
            this.vdpSetPixel(dx + ix * stepX, dy + iy * stepY, clr, logOp);
          }
        }
        return;
      }
      if (cmd === 0xC) { // HMMV (High-speed fill rectangle, byte-aligned packed color byte in 4bpp/2bpp)
        const hDx = dx & bMask;
        const numBytes = Math.ceil(nx / ppb);
        for (let iy = 0; iy < ny; iy++) {
          const py = dy + iy * stepY;
          for (let ib = 0; ib < numBytes; ib++) {
            const baseX = hDx + ib * ppb * stepX;
            if (mode === 5 || mode === 7) {
              this.vdpSetPixel(baseX, py, (clr >> 4) & 0x0F, 'PSET');
              this.vdpSetPixel(baseX + 1, py, clr & 0x0F, 'PSET');
            } else if (mode === 6) {
              for (let k = 0; k < 4; k++) {
                this.vdpSetPixel(baseX + k, py, (clr >> ((3 - k) * 2)) & 3, 'PSET');
              }
            } else {
              this.vdpSetPixel(baseX, py, clr, 'PSET');
            }
          }
        }
        return;
      }
      if (cmd === 0x9) { // LMMM (Logical VRAM-to-VRAM block copy, pixel-accurate)
        const tmp = new Uint8Array(nx * ny);
        for (let iy = 0; iy < ny; iy++) {
          for (let ix = 0; ix < nx; ix++) {
            tmp[iy * nx + ix] = this.vdpGetPixel(sx + ix * stepX, sy + iy * stepY);
          }
        }
        for (let iy = 0; iy < ny; iy++) {
          for (let ix = 0; ix < nx; ix++) {
            this.vdpSetPixel(dx + ix * stepX, dy + iy * stepY, tmp[iy * nx + ix], logOp);
          }
        }
        return;
      }
      if (cmd === 0xD) { // HMMM (High-speed VRAM-to-VRAM block copy, byte-aligned)
        const hSx = sx & bMask;
        const hDx = dx & bMask;
        const numBytes = Math.ceil(nx / ppb);
        const alignedW = numBytes * ppb;
        const tmp = new Uint8Array(alignedW * ny);
        for (let iy = 0; iy < ny; iy++) {
          const srcY = sy + iy * stepY;
          for (let ib = 0; ib < numBytes; ib++) {
            const baseSX = hSx + ib * ppb * stepX;
            for (let k = 0; k < ppb; k++) {
              tmp[iy * alignedW + ib * ppb + k] = this.vdpGetPixel(baseSX + k, srcY);
            }
          }
        }
        for (let iy = 0; iy < ny; iy++) {
          const dstY = dy + iy * stepY;
          for (let ib = 0; ib < numBytes; ib++) {
            const baseDX = hDx + ib * ppb * stepX;
            for (let k = 0; k < ppb; k++) {
              this.vdpSetPixel(baseDX + k, dstY, tmp[iy * alignedW + ib * ppb + k], 'PSET');
            }
          }
        }
        return;
      }
      if (cmd === 0xE) { // YMMM (High-speed Y-only copy from byte-aligned DX to screen edge)
        const hDx = dx & bMask;
        const startX = stepX > 0 ? hDx : 0;
        const endX = stepX > 0 ? gw : Math.min(gw, hDx + ppb);
        const countX = Math.max(0, endX - startX);
        const tmp = new Uint8Array(countX * ny);
        for (let iy = 0; iy < ny; iy++) {
          for (let ix = 0; ix < countX; ix++) {
            tmp[iy * countX + ix] = this.vdpGetPixel(startX + ix, sy + iy * stepY);
          }
        }
        for (let iy = 0; iy < ny; iy++) {
          for (let ix = 0; ix < countX; ix++) {
            this.vdpSetPixel(startX + ix, dy + iy * stepY, tmp[iy * countX + ix], 'PSET');
          }
        }
      }
    }

    readVdpStatus(reg = 0) {
      const r = reg & 0x0F;
      const display = this.host.display;
      if (r === 0) {
        let status = 0x80; // VBlank flag
        if (display && typeof display.hasSpriteCollision === 'function' && display.hasSpriteCollision()) {
          status |= 0x20;
        }
        this.memory[0xF3E7] = status; // STATFL
        return status;
      }
      if (r === 1) return 0x04; // V9958 ID=2 (bits 5..1 = 00010b -> 0x04), FH=0
      if (r === 2) return this.vdpStatus2 & 0xFF; // CE=0 (ready), bit4=BD (SRCH found)
      if (r === 7) {
        const val = this.vdpStatus7 & 0xFF;
        if (this.vdpTransfer && this.vdpTransfer.cmd === 0xA) {
          const tr = this.vdpTransfer;
          tr.ix++;
          if (tr.ix >= tr.nx) {
            tr.ix = 0;
            tr.iy++;
          }
          if (tr.iy >= tr.ny) {
            this.vdpTransfer = null;
            this.vdpStatus2 &= ~0x81; // Clear TR and CE
          } else {
            this.vdpStatus7 = this.vdpGetPixel(tr.sx + tr.ix * tr.stepX, tr.sy + tr.iy * tr.stepY);
          }
        }
        return val;
      }
      if (r === 8) return this.vdpSearchX & 0xFF; // SRCH X low 8 bits
      if (r === 9) return 0xFE | ((this.vdpSearchX >> 8) & 1); // SRCH X bit 8
      return 0x00;
    }

    getVramAddr17FromHL(hl) {
      const display = this.host.display;
      const acpage = this.memory[0xFAF6] & 0x03;
      const mode = display ? (display.screenMode || 0) : 0;
      if (mode <= 4) return hl & 0x3FFF;
      const highBit16 = (mode >= 7) ? ((acpage & 1) << 16) : ((acpage & 2) << 15);
      return (highBit16 | (hl & 0xFFFF)) & 0x1FFFF;
    }

    vramRead17(addr17) {
      const display = this.host.display;
      if (!display) return 0;
      if (typeof display.vpeekEx === 'function') return display.vpeekEx(addr17) & 0xFF;
      if (typeof display.vpeek === 'function') return display.vpeek(addr17 & 0x3FFF) & 0xFF;
      return 0;
    }

    vramWrite17(addr17, val, deferRender = false) {
      const display = this.host.display;
      if (!display) return;
      if (typeof display.vpokeEx === 'function') display.vpokeEx(addr17, val, deferRender);
      else if (typeof display.vpoke === 'function') display.vpoke(addr17 & 0x3FFF, val, deferRender);
    }

    getSpriteSizeBytes() {
      const display = this.host.display;
      const is16 = ((this.vdpRegs[1] & 0x02) !== 0) || !!(display && display.spriteSize >= 2);
      return is16 ? 32 : 8;
    }

    getSpriteAttrBase() {
      const display = this.host.display;
      const mode = display ? (display.screenMode || 0) : 0;
      if (mode >= 4) return (this.vdpRegs[5] ? ((this.vdpRegs[5] & 0xF8) << 7) : 0x7600);
      return (this.memory[0xF3C3] | (this.memory[0xF3C4] << 8)) || 0x1B00;
    }

    getSpritePatBase() {
      const display = this.host.display;
      const mode = display ? (display.screenMode || 0) : 0;
      if (mode >= 4) return (this.vdpRegs[6] ? ((this.vdpRegs[6] & 0x3F) << 11) : 0x7800);
      return (this.memory[0xF3C5] | (this.memory[0xF3C6] << 8)) || 0x3800;
    }

    clearAllSprites() {
      const display = this.host.display;
      const mode = display ? (display.screenMode || 0) : 0;
      const yOff = mode >= 4 ? 217 : 209;
      const fg = this.memory[0xF3E9] & 0x0F;
      const is16 = this.getSpriteSizeBytes() === 32;
      const sat = this.getSpriteAttrBase();
      if (display && typeof display.resetSprites === 'function') {
        display.resetSprites();
      }
      if (mode <= 3) {
        for (let i = 0; i < 32; i++) {
          const base = sat + i * 4;
          this.vramWrite17(base, yOff, true);
          this.vramWrite17(base + 1, 0, true);
          this.vramWrite17(base + 2, is16 ? (i * 4) : i, true);
          this.vramWrite17(base + 3, fg, true);
        }
      }
      if (display && typeof display.renderSprites === 'function') display.renderSprites();
    }

    doGrpPrt(ch) {
      const display = this.host.display;
      const c = ch & 0xFF;
      if (!display) return;
      if (typeof display.isBitmapMode === 'function' && display.isBitmapMode()) {
        let gx = this.memory[0xFCB7] | (this.memory[0xFCB8] << 8);
        let gy = this.memory[0xFCB9] | (this.memory[0xFCBA] << 8);
        const col = this.memory[0xF3F2] & (display.screenMode >= 8 ? 0xFF : 0x0F);
        if (c === 0x0D) {
          gx = 0;
        } else if (c === 0x0A) {
          gy = (gy + 8) % (display.gfxHeight || 192);
        } else if (typeof display.drawGrpChar === 'function') {
          const logOp = this.getVdpLogOpName(this.memory[0xFB02]);
          const bgCol = this.memory[0xF3EA] & (display.screenMode >= 8 ? 0xFF : 0x0F);
          display.drawGrpChar(c, gx, gy, col, logOp, bgCol);
          gx += 8;
          const gw = display.gfxWidth || 256;
          if (gx >= gw) {
            gx = 0;
            gy = (gy + 8) % (display.gfxHeight || 192);
          }
        }
        this.memory[0xFCB7] = gx & 0xFF;
        this.memory[0xFCB8] = (gx >> 8) & 0xFF;
        this.memory[0xFCB9] = gy & 0xFF;
        this.memory[0xFCBA] = (gy >> 8) & 0xFF;
      } else {
        this.doChput(c);
      }
    }

    doChput(ch) {
      const display = this.host.display;
      const c = ch & 0xFF;
      // Handle MSX VT52 ESC sequences (used by COMMAND.COM e.g. ESC x 5, ESC Y r c, ESC E, ESC K)
      if (this.chputEscState === 1) {
        this.chputEscState = 0;
        if (c === 0x78 || c === 0x79) { this.chputEscState = 2; this.chputEscCmd = c; return; } // ESC x/y <arg>
        if (c === 0x59) { this.chputEscState = 3; return; } // ESC Y <row> <col>
        if (display) {
          if (c === 0x45 && typeof display.cls === 'function') display.cls();
          else if (c === 0x48) { display.cursorX = 0; display.cursorY = 0; }
          else if (c === 0x4B && typeof display.clearToEol === 'function') display.clearToEol();
          else if (c === 0x4A && typeof display.clearToEol === 'function') display.clearToEol();
          if (typeof display.renderCursor === 'function') display.renderCursor();
        }
        return;
      }
      if (this.chputEscState === 2) { this.chputEscState = 0; return; } // consume arg of ESC x/y
      if (this.chputEscState === 3) { this.chputEscRow = Math.max(0, c - 32); this.chputEscState = 4; return; }
      if (this.chputEscState === 4) {
        this.chputEscState = 0;
        if (display) {
          display.cursorY = Math.min((display.rows || 24) - 1, this.chputEscRow);
          display.cursorX = Math.min((display.cols || 40) - 1, Math.max(0, c - 32));
          if (typeof display.renderCursor === 'function') display.renderCursor();
        }
        return;
      }
      if (c === 0x1B) { this.chputEscState = 1; return; }

      if (this.chputGraphPrefix) {
        this.chputGraphPrefix = false;
        const gcode = (c >= 0x40 && c <= 0x5F) ? (c - 0x40) : c;
        if (display) {
          if (typeof display.putRawChar === 'function') display.putRawChar(gcode);
          else if (typeof display.putChar === 'function') display.putChar(String.fromCharCode(gcode));
          if (typeof display.renderCursor === 'function') display.renderCursor();
        }
        this.syncWorkAreaFromHost();
        return;
      }
      if (c === 0x01) {
        this.chputGraphPrefix = true;
        return;
      }
      if (display) {
        if (c === 0x0C) {
          if (typeof display.cls === 'function') display.cls();
        } else if (c === 0x0D) {
          display.cursorX = 0;
          if (typeof display.renderCursor === 'function') display.renderCursor();
        } else if (c === 0x0A) {
          if (typeof display.putChar === 'function') display.putChar('\n');
          if (typeof display.renderCursor === 'function') display.renderCursor();
        } else if (c === 0x08) {
          if (typeof display.backspace === 'function') display.backspace();
        } else if (c >= 0x20) {
          if (typeof display.putRawChar === 'function') display.putRawChar(c);
          else if (typeof display.putChar === 'function') display.putChar(String.fromCharCode(c));
          if (typeof display.renderCursor === 'function') display.renderCursor();
        }
      }
      this.syncWorkAreaFromHost();
    }

    doLineInput(isQInlin = false) {
      const interp = this.host.interp;
      if (!this.inlinActive) {
        this.inlinActive = true;
        this.inlinBuf = [];
        if (isQInlin) {
          this.doChput(0x3F); // '?'
          this.doChput(0x20); // ' '
        }
      }
      while (interp && interp.keyQueue && interp.keyQueue.length > 0) {
        const ch = interp.popInkey();
        if (!ch) continue;
        const code = ch.charCodeAt(0) & 0xFF;
        if (code === 0x03 || code === 0x1B) { // Ctrl+C / ESC -> cancel (CY=1)
          this.inlinActive = false;
          this.inlinBuf = [];
          this.memory[0xF55E] = 0;
          this.setHL(0xF55D);
          this.flags.cy = 1;
          this.waitingForKey = false;
          return true;
        }
        if (code === 0x0D || code === 0x0A) { // Enter -> commit into BUF (&HF55E)
          for (let i = 0; i < this.inlinBuf.length && i < 255; i++) {
            this.memory[0xF55E + i] = this.inlinBuf[i];
          }
          this.memory[0xF55E + Math.min(255, this.inlinBuf.length)] = 0x00;
          this.doChput(0x0D);
          this.doChput(0x0A);
          this.inlinActive = false;
          this.inlinBuf = [];
          this.setHL(0xF55D); // BUF - 1 per MSX BIOS spec
          this.flags.cy = 0;
          this.waitingForKey = false;
          return true;
        }
        if (code === 0x08) { // Backspace
          if (this.inlinBuf.length > 0) {
            this.inlinBuf.pop();
            this.doChput(0x08);
          }
        } else if (code >= 0x20 && this.inlinBuf.length < 255) {
          this.inlinBuf.push(code);
          this.doChput(code);
        }
      }
      this.waitingForKey = true;
      return false;
    }

    getRtcNow() {
      return new Date(Date.now() + (this.rtcTimeOffsetMs || 0));
    }

    setRtcDate(year, month, day) {
      let y = Math.floor(Number(year));
      const m = Math.floor(Number(month));
      const d = Math.floor(Number(day));
      if (isNaN(y) || isNaN(m) || isNaN(d)) return false;
      if (y >= 0 && y < 100) y = (y >= 80) ? (1900 + y) : (2000 + y);
      if (y < 1980 || y > 2079 || m < 1 || m > 12 || d < 1 || d > 31) return false;
      const cur = this.getRtcNow();
      const next = new Date(y, m - 1, d, cur.getHours(), cur.getMinutes(), cur.getSeconds(), cur.getMilliseconds());
      if (next.getMonth() !== m - 1 || next.getDate() !== d) return false;
      this.rtcTimeOffsetMs = next.getTime() - Date.now();
      return true;
    }

    setRtcTime(hour, minute, second) {
      const h = Math.floor(Number(hour));
      const m = Math.floor(Number(minute));
      const s = Math.floor(Number(second));
      if (isNaN(h) || isNaN(m) || isNaN(s) || h < 0 || h > 23 || m < 0 || m > 59 || s < 0 || s > 59) return false;
      const cur = this.getRtcNow();
      const next = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate(), h, m, s, 0);
      this.rtcTimeOffsetMs = next.getTime() - Date.now();
      return true;
    }

    readRtcReg(blockAndReg) {
      const block = (blockAndReg >> 4) & 0x03;
      const reg = blockAndReg & 0x0F;
      if (reg === 13) return (this.rtcBlock & 0x03) | 0x08;
      if (block === 0) {
        const d = this.getRtcNow();
        const yr = Math.max(0, d.getFullYear() - 1980) % 100;
        switch (reg) {
          case 0: return d.getSeconds() % 10;
          case 1: return Math.floor(d.getSeconds() / 10);
          case 2: return d.getMinutes() % 10;
          case 3: return Math.floor(d.getMinutes() / 10);
          case 4: return d.getHours() % 10;
          case 5: return Math.floor(d.getHours() / 10);
          case 6: return d.getDay() & 0x07;
          case 7: return d.getDate() % 10;
          case 8: return Math.floor(d.getDate() / 10);
          case 9: return (d.getMonth() + 1) % 10;
          case 10: return Math.floor((d.getMonth() + 1) / 10);
          case 11: return yr % 10;
          case 12: return Math.floor(yr / 10);
          default: return this.rtcRam[reg] & 0x0F;
        }
      }
      return this.rtcRam[(block << 4) | reg] & 0x0F;
    }

    writeRtcReg(blockAndReg, val) {
      const block = (blockAndReg >> 4) & 0x03;
      const reg = blockAndReg & 0x0F;
      const v = val & 0x0F;
      if (reg === 13) {
        this.rtcBlock = v & 0x03;
      }
      this.rtcRam[(block << 4) | reg] = v;
      if (block === 0 && reg <= 12) {
        const d = this.getRtcNow();
        let sec = d.getSeconds(), min = d.getMinutes(), hr = d.getHours();
        let day = d.getDate(), mon = d.getMonth() + 1, yr = Math.max(0, d.getFullYear() - 1980) % 100;
        if (reg === 0) sec = Math.floor(sec / 10) * 10 + (v % 10);
        else if (reg === 1) sec = (v % 6) * 10 + (sec % 10);
        else if (reg === 2) min = Math.floor(min / 10) * 10 + (v % 10);
        else if (reg === 3) min = (v % 6) * 10 + (min % 10);
        else if (reg === 4) hr = Math.floor(hr / 10) * 10 + (v % 10);
        else if (reg === 5) hr = Math.min(23, (v & 3) * 10 + (hr % 10));
        else if (reg === 7) day = Math.max(1, Math.floor(day / 10) * 10 + (v % 10));
        else if (reg === 8) day = Math.max(1, Math.min(31, (v & 3) * 10 + (day % 10)));
        else if (reg === 9) mon = Math.max(1, Math.min(12, Math.floor(mon / 10) * 10 + (v % 10)));
        else if (reg === 10) mon = Math.max(1, Math.min(12, (v & 1) * 10 + (mon % 10)));
        else if (reg === 11) yr = Math.floor(yr / 10) * 10 + (v % 10);
        else if (reg === 12) yr = (v % 10) * 10 + (yr % 10);
        const next = new Date(1980 + yr, mon - 1, day, hr, min, sec, d.getMilliseconds());
        if (!isNaN(next.getTime())) this.rtcTimeOffsetMs = next.getTime() - Date.now();
      }
    }

    /* --- MSX2 Sub-ROM Dispatcher (called via SUBROM &H015C / EXTROM &H015F / CALLF) --- */
    handleSubROM(subEntry) {
      const display = this.host.display;
      const audio = this.host.audio;
      const interp = this.host.interp;

      switch (subEntry & 0xFFFF) {
        case 0x0085: { // DOGRPH: draw line from (GXPOS, GYPOS) to (BC, DE)
          if (display && typeof display.drawLine === 'function') {
            const x1 = this.memory[0xFCB3] | (this.memory[0xFCB4] << 8);
            const y1 = this.memory[0xFCB5] | (this.memory[0xFCB6] << 8);
            const x2 = this.getBC();
            const y2 = this.getDE();
            const col = this.memory[0xF3F2] & (display.screenMode >= 8 ? 0xFF : 0x0F);
            const logOp = this.getVdpLogOpName(this.memory[0xFB02]);
            try { display.drawLine(x1, y1, x2, y2, col, '', logOp); } catch (_) {}
          }
          return true;
        }
        case 0x0089: // GRPPRT (Sub-ROM)
          this.doGrpPrt(this.a);
          return true;
        case 0x00C9: // NVBXLN: Box outline from (GXPOS &HFCB3, GYPOS &HFCB5) to (BC, DE)
        case 0x00CD: { // NVBXFL: Filled box
          if (display && typeof display.drawLine === 'function') {
            const x1 = this.memory[0xFCB3] | (this.memory[0xFCB4] << 8);
            const y1 = this.memory[0xFCB5] | (this.memory[0xFCB6] << 8);
            const x2 = this.getBC();
            const y2 = this.getDE();
            const col = this.memory[0xF3F2] & (display.screenMode >= 8 ? 0xFF : 0x0F);
            const logOp = this.getVdpLogOpName(this.memory[0xFB02]);
            const mode = (subEntry === 0x00CD) ? 'BF' : 'B';
            try { display.drawLine(x1, y1, x2, y2, col, mode, logOp); } catch (_) {}
          }
          return true;
        }
        case 0x00D1: { // CHGMOD (MSX2/2+ SCREEN 0..8, 10..12)
          const m = this.a & 0xFF;
          if (display && typeof display.setScreen === 'function') {
            try { display.setScreen(m); } catch (_) {}
          }
          const r25 = (m === 10 || m === 11) ? 0x18 : (m === 12 ? 0x08 : 0x00);
          this.vdpRegs[25] = r25;
          this.memory[0xFFFA] = r25;
          this.syncWorkAreaFromHost();
          if (m >= 1 && this.onGraphicsActivity) this.onGraphicsActivity('SUB_CHGMOD');
          return true;
        }
        case 0x00D5: // INITXT
          if (display && typeof display.setScreen === 'function') display.setScreen(0);
          this.syncWorkAreaFromHost();
          return true;
        case 0x00D9: // INIT32
          if (display && typeof display.setScreen === 'function') display.setScreen(1);
          this.syncWorkAreaFromHost();
          return true;
        case 0x00DD: // INIGRP
          if (display && typeof display.setScreen === 'function') display.setScreen(2);
          this.syncWorkAreaFromHost();
          return true;
        case 0x00E1: // INIMLT
          if (display && typeof display.setScreen === 'function') display.setScreen(3);
          this.syncWorkAreaFromHost();
          return true;
        case 0x00E5: // SETTXT
          if (display && display.screenMode !== 0 && typeof display.setScreen === 'function') display.setScreen(0);
          this.syncWorkAreaFromHost();
          return true;
        case 0x00E9: // SETT32
          if (display && display.screenMode !== 1 && typeof display.setScreen === 'function') display.setScreen(1);
          this.syncWorkAreaFromHost();
          return true;
        case 0x00ED: // SETGRP
          if (display && display.screenMode !== 2 && typeof display.setScreen === 'function') display.setScreen(2);
          this.syncWorkAreaFromHost();
          return true;
        case 0x00F1: // SETMLT
          if (display && display.screenMode !== 3 && typeof display.setScreen === 'function') display.setScreen(3);
          this.syncWorkAreaFromHost();
          return true;
        case 0x00F5: // CLRSPR (Sub-ROM)
          this.clearAllSprites();
          return true;
        case 0x00F9: // CALPAT (Sub-ROM)
          this.setHL((this.getSpritePatBase() + (this.a & 0xFF) * this.getSpriteSizeBytes()) & 0xFFFF);
          return true;
        case 0x00FD: // CALATR (Sub-ROM)
          this.setHL((this.getSpriteAttrBase() + ((this.a & 0x1F) * 4)) & 0xFFFF);
          return true;
        case 0x0101: { // GSPSIZ (Sub-ROM)
          const sz = this.getSpriteSizeBytes();
          this.a = sz;
          this.flags.cy = sz === 32 ? 1 : 0;
          return true;
        }
        case 0x0105: { // GETPAT: copy 8-byte font pattern for char A to PATWRK (&HFC40)
          const base = (this.a & 0xFF) * 8;
          const font = (display && display.defaultFont) ? display.defaultFont : null;
          for (let i = 0; i < 8; i++) {
            this.memory[0xFC40 + i] = font ? (font[base + i] & 0xFF) : 0;
          }
          return true;
        }
        case 0x0109: // WRTVRM (Sub-ROM)
          this.vramWrite17(this.getVramAddr17FromHL(this.getHL()), this.a);
          return true;
        case 0x010D: // RDVRM (Sub-ROM)
          this.a = this.vramRead17(this.getVramAddr17FromHL(this.getHL()));
          return true;
        case 0x0111: // CHGCLR (Sub-ROM)
          if (display && typeof display.setColor === 'function') {
            display.setColor(this.memory[0xF3E9] & 15, this.memory[0xF3EA] & 15, this.memory[0xF3EB] & 15);
          }
          return true;
        case 0x0115: // CLSSUB (Sub-ROM: clear graphic screen)
          if (display && typeof display.cls === 'function') display.cls();
          return true;
        case 0x0119: // DSPFNK (Sub-ROM)
          if (display && typeof display.setKeyVisible === 'function') display.setKeyVisible(true);
          return true;
        case 0x012D: // WRTVDP (Sub-ROM): B=data, C=reg
          this.writeVdpRegister(this.c, this.b, true);
          return true;
        case 0x0131: // VDPSTA (Sub-ROM): A=status reg -> A=value
          this.a = this.readVdpStatus(this.a);
          return true;
        case 0x013D: { // SETPAG (Sub-ROM): apply DPPAGE (&HFAF5), ACPAGE (&HFAF6)
          if (display && typeof display.setPage === 'function') {
            const maxPage = Math.max(0, (display.pages ? display.pages.length : 1) - 1);
            const dp = Math.min(maxPage, this.memory[0xFAF5] & 3);
            const ap = Math.min(maxPage, this.memory[0xFAF6] & 3);
            try { display.setPage(dp, ap); } catch (_) {}
            if (display.screenMode >= 5) {
              this.vdpRegs[2] = ((dp & 3) << 5) | 0x1F;
              this.memory[0xF3E1] = this.vdpRegs[2];
            }
          }
          return true;
        }
        case 0x0141: // INIPLT (Sub-ROM: initialize default MSX2 palette)
        case 0x0145: // RSTPLT (Sub-ROM: restore palette)
          if (display && typeof display.restorePalette === 'function') display.restorePalette();
          return true;
        case 0x0149: { // GETPLT (Sub-ROM): A=color(0..15) -> B=(R<<4)|B, C=G
          const idx = this.a & 0x0F;
          const p = (display && display.palette && display.palette[idx]) ? display.palette[idx] : null;
          if (p && p.rgb) {
            const r = Math.round((p.rgb[0] * 7) / 255) & 7;
            const g = Math.round((p.rgb[1] * 7) / 255) & 7;
            const b = Math.round((p.rgb[2] * 7) / 255) & 7;
            this.b = (r << 4) | b;
            this.c = g;
          } else {
            this.b = 0; this.c = 0;
          }
          return true;
        }
        case 0x014D: { // SETPLT (Sub-ROM): D=color(0..15), A=(R<<4)|B, E=G
          const idx = this.d & 0x0F;
          const r = (this.a >> 4) & 7;
          const b = this.a & 7;
          const g = this.e & 7;
          if (display && typeof display.setPaletteColor === 'function') {
            display.setPaletteColor(idx, r, g, b, true);
          }
          return true;
        }
        case 0x017D: // BEEP (Sub-ROM)
          if (audio && typeof audio.beep === 'function') audio.beep();
          return true;
        case 0x0181: // PROMPT (Sub-ROM: print "Ok\r\n")
          for (const ch of 'Ok\r\n') this.doChput(ch.charCodeAt(0));
          return true;
        case 0x01AD: { // NEWPAD (Sub-ROM): A=id -> A=val
          let pv = 0;
          if (interp && typeof interp.getPad === 'function') {
            try { pv = interp.getPad(this.a) & 0xFF; } catch (_) {}
          }
          this.a = pv;
          return true;
        }
        case 0x01B5: { // CHGMDP (Sub-ROM: change screen mode preserving palette)
          if (display && typeof display.setScreen === 'function') {
            const savedPal = display.palette ? display.palette.map((p) => ({ hex: p.hex, rgb: [...p.rgb] })) : null;
            try { display.setScreen(this.a & 0xFF); } catch (_) {}
            if (savedPal) {
              display.palette = savedPal;
              display.paletteDirty = true;
            }
          }
          this.syncWorkAreaFromHost();
          return true;
        }
        case 0x01BD: { // KNJPRT (Sub-ROM): BC=JIS Kanji code, A=mode -> draw at (GRPACX, GRPACY)
          if (display && typeof display.putKanji === 'function') {
            const gx = this.memory[0xFCB7] | (this.memory[0xFCB8] << 8);
            const gy = this.memory[0xFCB9] | (this.memory[0xFCBA] << 8);
            const col = this.memory[0xF3F2] & (display.screenMode >= 8 ? 0xFF : 0x0F);
            const logOp = this.getVdpLogOpName(this.memory[0xFB02]);
            try { display.putKanji(gx, gy, this.getBC(), col, logOp, this.a & 3); } catch (_) {}
            const nextX = (gx + 16) % (display.gfxWidth || 256);
            this.memory[0xFCB7] = nextX & 0xFF;
            this.memory[0xFCB8] = (nextX >> 8) & 0xFF;
          }
          return true;
        }
        case 0x01F5: // REDCLK (Sub-ROM): C=(block<<4)|reg -> A=4-bit val
          this.a = this.readRtcReg(this.c) & 0x0F;
          return true;
        case 0x01F9: // WRTCLK (Sub-ROM): C=(block<<4)|reg, A=4-bit val
          this.writeRtcReg(this.c, this.a);
          return true;
        default:
          if (this.biosTrace.length < 100) {
            this.biosTrace.push(`UNIMPL SUBROM &H${(subEntry & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')}`);
          }
          return true;
      }
    }

    /* --- I/O Port Bridge (VDP &H98/&H99/&H9A, PSG &HA0-&HA2, PPI &HA8-&HAA, FM OPLL &H7C/&H7D) --- */
    zPortIn(port) {
      const low = port & 0xFF;
      const display = this.host.display;
      const audio = this.host.audio;

      if (low === 0x98) {
        // VDP Data Read (14-bit in SCREEN 0..4, 17-bit in SCREEN 5..8)
        // Return prefetched byte, then prefetch VRAM[curAddr] BEFORE post-incrementing curAddr!
        const val = this.vdpReadBuf;
        const mode = display ? (display.screenMode || 0) : 0;
        if (mode >= 5) {
          const cur17 = (this.vdpHighAddr & 0x1C000) | (this.vdpAddr & 0x3FFF);
          this.vdpReadBuf = this.vramRead17(cur17);
          const next17 = (cur17 + 1) & 0x1FFFF;
          this.vdpHighAddr = next17 & 0x1C000;
          this.vdpAddr = next17 & 0x3FFF;
        } else if (display && typeof display.vpeek === 'function') {
          this.vdpReadBuf = display.vpeek(this.vdpAddr & 0x3FFF);
          this.vdpAddr = (this.vdpAddr + 1) & 0x3FFF;
        }
        this.vdpLatchSecond = false;
        return val & 0xFF;
      }
      if (low === 0x99) {
        // VDP Status Register S#(R#15)
        this.vdpLatchSecond = false;
        return this.readVdpStatus(this.vdpRegs[15] & 0x0F);
      }
      if (low === 0xA2) {
        // PSG Data Read (R#14 = Joystick port)
        if (audio && audio.psgRegs) {
          const reg = audio.psgAddrLatch & 0x0F;
          if (reg === 14) {
            const joyIdx = (audio.psgRegs[15] & 0x40) ? 1 : 0;
            return this.readJoystickPort(joyIdx);
          }
          return audio.psgRegs[reg] & 0xFF;
        }
        return 0xFF;
      }
      if (low === 0xA4) {
        // MSX turboR PCM Data Read
        return (audio && typeof audio.inPcmData === 'function') ? (audio.inPcmData() & 0xFF) : 0x80;
      }
      if (low === 0xA5) {
        // MSX turboR PCM Status/Control Read (bits 4..5 = 15.75kHz counter, bit 1 = MUTE, bit 0 = ADC comp)
        const cpuHz = this.cpuMode === 0 ? 3579545 : 7159090;
        return (audio && typeof audio.inPcmCtrl === 'function')
          ? (audio.inPcmCtrl(this.totalCycles + this.tStates, cpuHz) & 0xFF)
          : 0x00;
      }
      if (low === 0xA8) return this.primarySlotReg & 0xFF; // Primary Slot Register
      if (low === 0xA9) return this.readKeyMatrixRow(this.ppiPortC & 0x0F); // PPI Port B (Keyboard matrix)
      if (low === 0xAA) return this.ppiPortC & 0xFF; // PPI Port C
      if (low === 0xB4) return this.rtcAddr & 0x0F; // MSX2 RP-5C01 RTC Address Latch
      if (low === 0xB5) return this.readRtcReg((this.rtcBlock << 4) | (this.rtcAddr & 0x0F)) & 0x0F; // RP-5C01 RTC Data Read
      if (low === 0xC0) {
        // MSX-AUDIO (Y8950) Status Register
        return (audio && typeof audio.inY8950Status === 'function')
          ? (audio.inY8950Status(this.totalCycles + this.tStates) & 0xFF)
          : 0xFF;
      }
      if (low === 0xC1) {
        // MSX-AUDIO (Y8950) Data / ADPCM RAM Read
        return (audio && typeof audio.inY8950Data === 'function') ? (audio.inY8950Data() & 0xFF) : 0xFF;
      }
      if (low === 0xE4) return this.s1990Addr & 0xFF; // S1990 Register Select
      if (low === 0xE5) {
        // S1990 Register Data Read
        const r = this.s1990Addr & 0x0F;
        if (r === 6) {
          const z80Bit = this.cpuMode === 0 ? 0x20 : 0x00;
          const dramBit = this.cpuMode === 2 ? 0x40 : 0x00;
          return (this.s1990Regs[6] & 0x9F) | z80Bit | dramBit;
        }
        return this.s1990Regs[r] & 0xFF;
      }
      if (low === 0xE6 || low === 0xE7) {
        // S1990 16-bit 255.68kHz (3.911us) Free-Running Counter
        const cnt = this.getS1990Counter();
        return low === 0xE6 ? (cnt & 0xFF) : ((cnt >> 8) & 0xFF);
      }
      if (low === 0xE8) {
        // MSX-MIDI 8251 UART Data Read (RX FIFO)
        return (audio && typeof audio.inMidiData === 'function') ? (audio.inMidiData() & 0xFF) : 0x00;
      }
      if (low === 0xE9) {
        // MSX-MIDI 8251 UART Status Read
        return (audio && typeof audio.inMidiStatus === 'function') ? (audio.inMidiStatus() & 0xFF) : 0x05;
      }
      if (low === 0xEA || low === 0xEB) {
        return (audio && typeof audio.inMidiCtrl === 'function') ? (audio.inMidiCtrl(low) & 0xFF) : 0x00;
      }
      if (low >= 0xEC && low <= 0xEF) {
        return (audio && typeof audio.inMidiPit === 'function') ? (audio.inMidiPit(low - 0xEC) & 0xFF) : 0x00;
      }
      if (low >= 0xFC && low <= 0xFF) {
        const seg = this.mapperRegs[low - 0xFC] & 0x0F;
        return this.dos2Hook ? seg : (0xF0 | seg);
      }
      return 0xFF;
    }

    zPortOut(port, val) {
      const low = port & 0xFF;
      const v = val & 0xFF;
      const display = this.host.display;
      const audio = this.host.audio;

      if (low === 0x98) {
        // VDP Data Write (14-bit in SCREEN 0..4, 17-bit in SCREEN 5..8)
        const mode = display ? (display.screenMode || 0) : 0;
        if (mode >= 5) {
          const cur17 = (this.vdpHighAddr & 0x1C000) | (this.vdpAddr & 0x3FFF);
          this.vramWrite17(cur17, v, true);
          const next17 = (cur17 + 1) & 0x1FFFF;
          this.vdpHighAddr = next17 & 0x1C000;
          this.vdpAddr = next17 & 0x3FFF;
        } else {
          if (display && typeof display.vpoke === 'function') {
            display.vpoke(this.vdpAddr & 0x3FFF, v);
          }
          this.vdpAddr = (this.vdpAddr + 1) & 0x3FFF;
        }
        this.vdpReadBuf = v;
        this.vdpLatchSecond = false;
        return;
      }
      if (low === 0x99) {
        // VDP Control / Register Write
        if (!this.vdpLatchSecond) {
          this.vdpLatch = v;
          this.vdpLatchSecond = true;
        } else {
          this.vdpLatchSecond = false;
          if (v & 0x80) {
            this.writeVdpRegister(v & 0x3F, this.vdpLatch);
          } else {
            this.vdpAddr = ((v & 0x3F) << 8) | this.vdpLatch;
            if ((v & 0x40) === 0) {
              const mode = display ? (display.screenMode || 0) : 0;
              if (mode >= 5) {
                const cur17 = (this.vdpHighAddr & 0x1C000) | (this.vdpAddr & 0x3FFF);
                this.vdpReadBuf = this.vramRead17(cur17);
                const next17 = (cur17 + 1) & 0x1FFFF;
                this.vdpHighAddr = next17 & 0x1C000;
                this.vdpAddr = next17 & 0x3FFF;
              } else if (display && typeof display.vpeek === 'function') {
                this.vdpReadBuf = display.vpeek(this.vdpAddr & 0x3FFF);
                this.vdpAddr = (this.vdpAddr + 1) & 0x3FFF;
              }
            }
          }
        }
        return;
      }
      if (low === 0x9A) {
        // V9938 Color Palette Data Port: 1st byte = (R<<4)|B, 2nd byte = G (3-bit each 0..7)
        if (!this.vdpPaletteSecond) {
          this.vdpPaletteRB = v;
          this.vdpPaletteSecond = true;
        } else {
          this.vdpPaletteSecond = false;
          const r = (this.vdpPaletteRB >> 4) & 0x07;
          const b = this.vdpPaletteRB & 0x07;
          const g = v & 0x07;
          if (display && typeof display.setPaletteColor === 'function') {
            display.setPaletteColor(this.vdpPaletteIdx, r, g, b, true);
          }
          this.vdpPaletteIdx = (this.vdpPaletteIdx + 1) & 0x0F;
        }
        return;
      }
      if (low === 0x9B) {
        // V9938 Indirect VDP Register Write (pointed by R#17; R#17 itself is skipped)
        const targetReg = this.vdpIndReg & 0x3F;
        if (targetReg !== 17) {
          this.writeVdpRegister(targetReg, v, false);
        }
        if (!this.vdpIndNoInc) {
          this.vdpIndReg = (this.vdpIndReg + 1) & 0x3F;
        }
        return;
      }
      if (low === 0xA8) { this.setPrimarySlotReg(v); return; }
      if (low === 0xAA) {
        const prevBit7 = (this.ppiPortC >> 7) & 1;
        this.ppiPortC = v;
        const newBit7 = (v >> 7) & 1;
        if (newBit7 !== prevBit7 && audio && typeof audio.outKeyClick === 'function') {
          audio.outKeyClick(newBit7);
        }
        return;
      }
      if (low === 0xB4) { this.rtcAddr = v & 0x0F; return; } // MSX2 RP-5C01 RTC Address Latch
      if (low === 0xB5) { this.writeRtcReg((this.rtcBlock << 4) | (this.rtcAddr & 0x0F), v & 0x0F); return; } // RP-5C01 RTC Data Write
      if (low === 0xC0 && audio && typeof audio.outY8950Addr === 'function') { audio.outY8950Addr(v); return; }
      if (low === 0xC1 && audio && typeof audio.outY8950Data === 'function') { audio.outY8950Data(v, this.totalCycles + this.tStates); return; }
      if (low >= 0xFC && low <= 0xFF) { this.setMapperReg(low - 0xFC, v); return; } // MSX2 Memory Mapper
      if (low === 0xA0 && audio && typeof audio.outPsgAddr === 'function') { audio.outPsgAddr(v); return; }
      if (low === 0xA1 && audio && typeof audio.outPsgData === 'function') { audio.outPsgData(v); return; }
      if (low === 0xA4 && audio && typeof audio.outPcmData === 'function') { audio.outPcmData(v); return; }
      if (low === 0xA5 && audio && typeof audio.outPcmCtrl === 'function') { audio.outPcmCtrl(v, this.totalCycles + this.tStates); return; }
      if (low === 0x7C && audio && typeof audio.outOpllAddr === 'function') { audio.outOpllAddr(v); return; }
      if (low === 0x7D && audio && typeof audio.outOpllData === 'function') { audio.outOpllData(v); return; }
      if (low === 0xE4) { this.s1990Addr = v & 0x0F; return; }
      if (low === 0xE5) {
        const r = this.s1990Addr & 0x0F;
        this.s1990Regs[r] = v;
        if (r === 6) {
          this.cpuMode = (v & 0x20) ? 0 : ((v & 0x40) ? 2 : 1);
          if (typeof this.onCpuModeChange === 'function') this.onCpuModeChange(this.cpuMode);
        }
        return;
      }
      if (low === 0xE6) {
        this.s1990CounterBaseCycles = this.totalCycles + this.tStates;
        this.s1990CounterBaseMs = Date.now();
        return;
      }
      if (low === 0xE8 && audio && typeof audio.outMidiData === 'function') { audio.outMidiData(v); return; }
      if (low === 0xE9 && audio && typeof audio.outMidiCmd === 'function') { audio.outMidiCmd(v); return; }
      if ((low === 0xEA || low === 0xEB) && audio && typeof audio.outMidiCtrl === 'function') { audio.outMidiCtrl(low, v); return; }
      if (low >= 0xEC && low <= 0xEF && audio && typeof audio.outMidiPit === 'function') { audio.outMidiPit(low - 0xEC, v); return; }
    }

    getS1990Counter() {
      const cpuHz = this.cpuMode === 0 ? 3579545 : 7159090;
      const cycDelta = Math.max(0, (this.totalCycles + this.tStates) - this.s1990CounterBaseCycles);
      if (cycDelta > 0) {
        return Math.floor((cycDelta * 255682) / cpuHz) & 0xFFFF;
      }
      const wallTicks = Math.floor(Math.max(0, Date.now() - this.s1990CounterBaseMs) * 255.682);
      return wallTicks & 0xFFFF;
    }

    /* --- Virtual Disk-ROM & PHYDIO (&H0144 / Slot 2 &H4010..&H401F) --- */
    handlePhyDio() {
      const isWrite = this.flags.cy === 1;
      const drive = this.a & 0xFF;
      const count = this.b & 0xFF;
      const startSec = this.getDE();
      let addr = this.getHL();
      const dsk = (drive === 0 || drive === 1) ? this.disks[drive] : null;
      if (!dsk) {
        this.a = 2; // Not ready
        this.flags.cy = 1;
        return;
      }
      if (count === 0) {
        this.a = 0;
        this.flags.cy = 0;
        return;
      }
      if (startSec + count > dsk.sectorCount) {
        this.a = 8; // Record not found
        this.flags.cy = 1;
        return;
      }
      if (isWrite) {
        const tmp = new Uint8Array(512);
        for (let s = 0; s < count; s++) {
          for (let i = 0; i < 512; i++) tmp[i] = this.memory[(addr + i) & 0xFFFF];
          dsk.writeSector(startSec + s, tmp);
          addr = (addr + 512) & 0xFFFF;
        }
      } else {
        for (let s = 0; s < count; s++) {
          const sec = dsk.readSector(startSec + s);
          if (!sec) { this.a = 8; this.flags.cy = 1; return; }
          for (let i = 0; i < 512; i++) this.writeMem((addr + i) & 0xFFFF, sec[i]);
          addr = (addr + 512) & 0xFFFF;
        }
      }
      this.b = 0;
      this.a = 0;
      this.flags.cy = 0;
      this.tStates += count * 512;
    }

    handleDiskRomCall(entry) {
      switch (entry & 0xFFFF) {
        case 0x4010: // PHYDIO (Disk-ROM)
          this.handlePhyDio();
          return true;
        case 0x4013: { // DSKCHG (Disk change check: A=drive -> B=1 unchanged, B=0xFF changed, CY=0)
          const d = this.a & 0xFF;
          if ((d !== 0 && d !== 1) || !this.disks[d]) {
            this.a = 2;
            this.flags.cy = 1;
            return true;
          }
          this.b = this.diskChanged[d] ? 0xFF : 0x01;
          this.diskChanged[d] = false;
          this.a = 0;
          this.flags.cy = 0;
          return true;
        }
        case 0x4016: { // GETDPB: A=drive, HL=DPB dest (18 bytes)
          const hl = this.getHL();
          const d = this.a & 1;
          const dsk = this.disks[d] || this.disk;
          const bpb = dsk ? dsk.bpb : { mediaId: 0xF9, secPerFat: 3, rootEntries: 112, secPerClus: 2 };
          const dpb = [
            bpb.mediaId & 0xFF, 0x00, 0x02, 0x0F, 0x04, (bpb.secPerClus - 1) & 0xFF, 0x01,
            0x01, 0x00, 0x02, bpb.rootEntries & 0xFF, 0x0E, 0x00, 0xCA, 0x02, bpb.secPerFat & 0xFF, 0x07, 0x00
          ];
          for (let i = 0; i < dpb.length; i++) this.writeMem((hl + i) & 0xFFFF, dpb[i]);
          this.flags.cy = 0;
          return true;
        }
        case 0x4019: // CHOICE
          this.setHL(0x0000);
          this.flags.cy = 0;
          return true;
        case 0x401C: // DSKFMT
          this.flags.cy = 1;
          return true;
        case 0x401F: // MTOFF (Motor off)
          this.flags.cy = 0;
          return true;
        default:
          return false;
      }
    }

    /* --- MSX-BIOS High-Level Interception (Wine-style) --- */
    handleMSXBIOS(entry) {
      const display = this.host.display;
      const audio = this.host.audio;
      const interp = this.host.interp;

      switch (entry) {
        case 0x0008: { // SYNCHR (RST &H08): check (HL) == inline expected byte, advance via CHRGTR
          const retAddr = this.pop16();
          const expected = this.memory[retAddr];
          const hl = this.getHL();
          if (this.memory[hl] === expected) {
            let p = (hl + 1) & 0xFFFF;
            while (this.memory[p] === 0x20) p = (p + 1) & 0xFFFF;
            this.setHL(p);
            const ch = this.memory[p];
            this.a = ch;
            this.flags.z = (ch === 0 || ch === 0x3A) ? 1 : 0;
            this.flags.cy = (ch >= 0x30 && ch <= 0x39) ? 1 : 0;
          } else {
            this.flags.z = 0;
          }
          this.pc = (retAddr + 1) & 0xFFFF;
          return true;
        }
        case 0x000C: { // RDSLT: A=slot, HL=addr -> A=value
          this.a = this.slotBankingActive ? this.readSlotByte(this.a, this.getHL()) : this.readMem(this.getHL());
          this.pc = this.pop16();
          return true;
        }
        case 0x0010: { // CHRGTR (RST &H10): advance HL past spaces -> A=(HL), Z=(0/':'), CY=(digit)
          let p = (this.getHL() + 1) & 0xFFFF;
          while (this.memory[p] === 0x20) p = (p + 1) & 0xFFFF;
          this.setHL(p);
          const ch = this.memory[p];
          this.a = ch;
          this.flags.z = (ch === 0 || ch === 0x3A) ? 1 : 0;
          this.flags.cy = (ch >= 0x30 && ch <= 0x39) ? 1 : 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x0014: { // WRSLT: A=slot, HL=addr, E=value
          if (this.slotBankingActive) {
            const prim = this.a & 3;
            const hl = this.getHL();
            const page = (hl >> 14) & 3;
            if (prim === 3) {
              const seg = this.mapperRegs[page] & 15;
              this.mapperRam[seg * 16384 + (hl & 0x3FFF)] = this.e & 0xFF;
              if (((this.primarySlotReg >> (page * 2)) & 3) === 3) this.memory[hl] = this.e & 0xFF;
            } else if (prim === 1 && this.cartridge) {
              if (this.cartridge.isSccAddr(hl)) {
                const audio = this.host.audio;
                if (audio && typeof audio.sccWrite === 'function') {
                  audio.sccWrite(hl, this.e, this.cartridge.sccPlusEnabled);
                }
                this.pc = this.pop16();
                return true;
              }
              const patch = this.cartridge.write(hl, this.e);
              if (patch) {
                const tp = (patch.base >> 14) & 3;
                if (((this.primarySlotReg >> (tp * 2)) & 3) === 1) {
                  this.cartridge.copyRomSlice(patch.romOff, this.memory, patch.base, patch.len);
                }
              }
            }
          } else {
            this.writeMem(this.getHL(), this.e);
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x0018: { // OUTDO: output char in A (delegates to CHPUT)
          this.doChput(this.a);
          this.pc = this.pop16();
          return true;
        }
        case 0x001C: { // CALSLT: IY(high)=slot, IX=addr (saves & restores caller's slot register)
          const slot = (this.iy >> 8) & 0xFF;
          if (slot === this.memory[0xFAF8]) { // MSX2 Sub-ROM slot (EXBRSA)
            this.handleSubROM(this.ix);
            this.pc = this.pop16();
            return true;
          }
          if ((slot & 3) === 0 && this.ix >= 0x0008 && this.ix < 0x018C) { // Main-ROM BIOS (Page 0 switches to Slot 0 & restores to RAM on return)
            return this.handleMSXBIOS(this.ix);
          }
          if ((slot & 3) === 2 && this.disk && this.ix >= 0x4010 && this.ix <= 0x401F) {
            this.handleDiskRomCall(this.ix);
            this.pc = this.pop16();
            return true;
          }
          if (this.slotBankingActive) {
            const retAddr = this.memory[this.sp] | (this.memory[(this.sp + 1) & 0xFFFF] << 8);
            this.slotCallFrames.push({ ret: retAddr, sp: (this.sp + 2) & 0xFFFF, slots: this.primarySlotReg });
            const page = (this.ix >> 14) & 3;
            const mask = ~(3 << (page * 2));
            this.setPrimarySlotReg((this.primarySlotReg & mask) | ((slot & 3) << (page * 2)));
          }
          this.pc = this.ix;
          return true;
        }
        case 0x0020: { // DCOMPR: unsigned compare HL with DE (Z: HL==DE, CY: HL<DE)
          this.a = this.h;
          this.sub8(this.d, false);
          if (this.flags.z) {
            this.a = this.l;
            this.sub8(this.e, false);
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x0024: { // ENASLT: A=slot, H=addr (bits 7..6 = page 0..3)
          if (this.slotBankingActive) {
            const page = (this.h >> 6) & 3;
            const mask = ~(3 << (page * 2));
            this.setPrimarySlotReg((this.primarySlotReg & mask) | ((this.a & 3) << (page * 2)));
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x0028: { // GETYPR (RST &H28): exact MSX VALTYP (&HF663) flag table (2=Int, 3=Str, 4=Sng, 8=Dbl)
          const vt = this.memory[0xF663];
          this.a = vt;
          this.flags.cy = (vt === 2) ? 1 : 0;
          this.flags.z = (vt === 3) ? 1 : 0;
          this.flags.s = (vt === 2) ? 1 : 0;
          this.flags.p = (vt === 4) ? 0 : 1; // PO for Single(4), PE for Int(2)/Str(3)/Dbl(8)
          this.flags.n = 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x0030: { // CALLF: inline DB slot, DW addr after RST &H30
          const retAddr = this.pop16();
          const slot = this.memory[retAddr];
          const target = this.memory[(retAddr + 1) & 0xFFFF] | (this.memory[(retAddr + 2) & 0xFFFF] << 8);
          const nextRet = (retAddr + 3) & 0xFFFF;
          if (slot === this.memory[0xFAF8]) {
            this.handleSubROM(target);
            this.pc = nextRet;
          } else if ((slot & 3) === 0 && target >= 0x0008 && target < 0x018C) {
            this.push16(nextRet);
            return this.handleMSXBIOS(target);
          } else {
            if (this.slotBankingActive) {
              this.slotCallFrames.push({ ret: nextRet, sp: this.sp & 0xFFFF, slots: this.primarySlotReg });
              const page = (target >> 14) & 3;
              const mask = ~(3 << (page * 2));
              this.setPrimarySlotReg((this.primarySlotReg & mask) | ((slot & 3) << (page * 2)));
            }
            this.push16(nextRet);
            this.pc = target;
          }
          return true;
        }
        case 0x0038: { // KEYINT: VBlank / Timer interrupt routine
          this.pc = this.pop16();
          return true;
        }
        case 0x003B: { // INITIO: initialize I/O (PSG/PPI)
          if (audio && typeof audio.stopAll === 'function') audio.stopAll();
          this.pc = this.pop16();
          return true;
        }
        case 0x0041: { // DISSCR: disable display (VDP R#1 bit 6 = 0)
          this.writeVdpRegister(1, this.vdpRegs[1] & ~0x40, true);
          this.pc = this.pop16();
          return true;
        }
        case 0x0044: { // ENASCR: enable display (VDP R#1 bit 6 = 1)
          this.writeVdpRegister(1, this.vdpRegs[1] | 0x40, true);
          this.pc = this.pop16();
          return true;
        }
        case 0x0047: { // WRTVDP: B=data, C=reg
          this.writeVdpRegister(this.c, this.b, true);
          this.pc = this.pop16();
          return true;
        }
        case 0x004A: { // RDVRM: HL=vram (14-bit) -> A
          this.a = (display && typeof display.vpeek === 'function') ? (display.vpeek(this.getHL() & 0x3FFF) & 0xFF) : 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x004D: { // WRTVRM: HL=vram (14-bit), A=val
          if (display && typeof display.vpoke === 'function') {
            display.vpoke(this.getHL() & 0x3FFF, this.a);
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x0050: { // SETRD: HL=vram (14-bit)
          this.vdpAddr = this.getHL() & 0x3FFF;
          if (display && typeof display.vpeek === 'function') {
            this.vdpReadBuf = display.vpeek(this.vdpAddr);
          }
          this.vdpLatchSecond = false;
          this.pc = this.pop16();
          return true;
        }
        case 0x0053: { // SETWRT: HL=vram (14-bit)
          this.vdpAddr = this.getHL() & 0x3FFF;
          this.vdpLatchSecond = false;
          this.pc = this.pop16();
          return true;
        }
        case 0x0056: { // FILVRM: HL=vram, BC=count, A=val
          let addr = this.getHL() & 0x3FFF;
          const count = this.getBC();
          const val = this.a & 0xFF;
          if (display && typeof display.vpoke === 'function') {
            for (let i = 0; i < count; i++) {
              display.vpoke((addr + i) & 0x3FFF, val, true);
            }
            if (display.screenMode === 1 && typeof display.renderScreen1All === 'function') display.renderScreen1All();
            if (typeof display.renderSprites === 'function') display.renderSprites();
          }
          this.setBC(0);
          this.setHL((addr + count) & 0xFFFF);
          this.pc = this.pop16();
          return true;
        }
        case 0x0059: { // LDIRMV: HL=vram src, DE=ram dst, BC=count
          const src = this.getHL();
          const dst = this.getDE();
          const count = this.getBC();
          const base17 = this.getVramAddr17FromHL(src);
          for (let i = 0; i < count; i++) {
            this.writeMem((dst + i) & 0xFFFF, this.vramRead17(base17 + i));
          }
          this.setBC(0);
          this.setHL((src + count) & 0xFFFF);
          this.setDE((dst + count) & 0xFFFF);
          this.pc = this.pop16();
          return true;
        }
        case 0x005C: { // LDIRVM: HL=ram src, DE=vram dst, BC=count
          const src = this.getHL();
          const dst = this.getDE();
          const count = this.getBC();
          const base17 = this.getVramAddr17FromHL(dst);
          for (let i = 0; i < count; i++) {
            this.vramWrite17(base17 + i, this.memory[(src + i) & 0xFFFF], true);
          }
          if (display) {
            if (display.screenMode === 1 && typeof display.renderScreen1All === 'function') display.renderScreen1All();
            else if (typeof display.isBitmapMode === 'function' && display.isBitmapMode()) display.gfxDirty = true;
            if (typeof display.renderSprites === 'function') display.renderSprites();
          }
          this.setBC(0);
          this.setHL((src + count) & 0xFFFF);
          this.setDE((dst + count) & 0xFFFF);
          this.pc = this.pop16();
          return true;
        }
        case 0x005F: { // CHGMOD: A=screen mode
          const m = this.a & 0xFF;
          if (display && typeof display.setScreen === 'function') {
            try { display.setScreen(m); } catch (_) {}
          }
          this.syncWorkAreaFromHost();
          if (m >= 1 && this.onGraphicsActivity) this.onGraphicsActivity('CHGMOD');
          this.pc = this.pop16();
          return true;
        }
        case 0x0062: { // CHGCLR: uses FORCLR/BAKCLR/BDRCLR
          if (display && typeof display.setColor === 'function') {
            display.setColor(this.memory[0xF3E9] & 15, this.memory[0xF3EA] & 15, this.memory[0xF3EB] & 15);
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x0066: { // NMI: non-maskable interrupt (dispatch H.NMI &HFDD6 if hooked)
          if (this.memory[0xFDD6] && this.memory[0xFDD6] !== 0xC9) {
            this.pc = 0xFDD6;
          } else {
            this.pc = this.pop16();
          }
          return true;
        }
        case 0x0069: { // CLRSPR: clear all sprites
          this.clearAllSprites();
          this.pc = this.pop16();
          return true;
        }
        case 0x006C: { // INITXT (SCREEN 0)
          if (display && typeof display.setScreen === 'function') display.setScreen(0);
          this.syncWorkAreaFromHost();
          this.pc = this.pop16();
          return true;
        }
        case 0x006F: { // INIT32 (SCREEN 1)
          if (display && typeof display.setScreen === 'function') display.setScreen(1);
          this.syncWorkAreaFromHost();
          if (this.onGraphicsActivity) this.onGraphicsActivity('INIT32');
          this.pc = this.pop16();
          return true;
        }
        case 0x0072: { // INIGRP (SCREEN 2)
          if (display && typeof display.setScreen === 'function') display.setScreen(2);
          this.syncWorkAreaFromHost();
          if (this.onGraphicsActivity) this.onGraphicsActivity('INIGRP');
          this.pc = this.pop16();
          return true;
        }
        case 0x0075: { // INIMLT (SCREEN 3)
          if (display && typeof display.setScreen === 'function') display.setScreen(3);
          this.syncWorkAreaFromHost();
          if (this.onGraphicsActivity) this.onGraphicsActivity('INIMLT');
          this.pc = this.pop16();
          return true;
        }
        case 0x0078: { // SETTXT (SCREEN 0 without full clear if already in mode 0)
          if (display && display.screenMode !== 0 && typeof display.setScreen === 'function') display.setScreen(0);
          this.syncWorkAreaFromHost();
          this.pc = this.pop16();
          return true;
        }
        case 0x007B: { // SETT32 (SCREEN 1)
          if (display && display.screenMode !== 1 && typeof display.setScreen === 'function') display.setScreen(1);
          this.syncWorkAreaFromHost();
          this.pc = this.pop16();
          return true;
        }
        case 0x007E: { // SETGRP (SCREEN 2)
          if (display && display.screenMode !== 2 && typeof display.setScreen === 'function') display.setScreen(2);
          this.syncWorkAreaFromHost();
          this.pc = this.pop16();
          return true;
        }
        case 0x0081: { // SETMLT (SCREEN 3)
          if (display && display.screenMode !== 3 && typeof display.setScreen === 'function') display.setScreen(3);
          this.syncWorkAreaFromHost();
          this.pc = this.pop16();
          return true;
        }
        case 0x0084: { // CALPAT: A=pattern -> HL=VRAM addr
          this.setHL((this.getSpritePatBase() + (this.a & 0xFF) * this.getSpriteSizeBytes()) & 0xFFFF);
          this.pc = this.pop16();
          return true;
        }
        case 0x0087: { // CALATR: A=plane(0..31) -> HL=VRAM addr
          this.setHL((this.getSpriteAttrBase() + ((this.a & 0x1F) * 4)) & 0xFFFF);
          this.pc = this.pop16();
          return true;
        }
        case 0x008A: { // GSPSIZ: -> A=8(CY=0) or 32(CY=1)
          const sz = this.getSpriteSizeBytes();
          this.a = sz;
          this.flags.cy = sz === 32 ? 1 : 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x008D: { // GRPPRT: put char A on graphic screen
          this.doGrpPrt(this.a);
          this.pc = this.pop16();
          return true;
        }
        case 0x0090: { // GICINI (Init PSG)
          if (audio && typeof audio.stopAll === 'function') audio.stopAll();
          this.pc = this.pop16();
          return true;
        }
        case 0x0093: { // WRTPSG: A=reg, E=val
          const reg = this.a & 0x0F;
          if (reg === 15) this.psgReg15 = this.e & 0xFF;
          if (audio && typeof audio.sound === 'function') {
            try { audio.sound(reg, this.e); } catch (_) {}
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x0096: { // RDPSG: A=reg -> A=val (R#14 = Joystick port selected by R#15 bit 6)
          const reg = this.a & 0x0F;
          if (reg === 14) {
            const r15 = (audio && audio.psgRegs) ? (audio.psgRegs[15] & 0xFF) : (this.psgReg15 || 0);
            this.a = this.readJoystickPort((r15 & 0x40) ? 1 : 0);
          } else {
            this.a = (audio && audio.psgRegs) ? (audio.psgRegs[reg] & 0xFF) : 0;
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x0099: { // STRTMS: start background music (safe no-op)
          this.pc = this.pop16();
          return true;
        }
        case 0x009C: { // CHSNS: Z=1 if no key, Z=0 & A=0xFF if key ready
          const hasKey = interp && interp.keyQueue && interp.keyQueue.length > 0;
          this.flags.z = hasKey ? 0 : 1;
          this.a = hasKey ? 0xFF : 0x00;
          this.pc = this.pop16();
          return true;
        }
        case 0x009F: { // CHGET: wait/read 1 char -> A
          if (interp && interp.keyQueue && interp.keyQueue.length > 0) {
            const ch = interp.popInkey();
            this.a = ch ? (ch.charCodeAt(0) & 0xFF) : 0;
            this.waitingForKey = false;
            this.pc = this.pop16();
            return true;
          }
          // Pause CPU at 0x009F until async runner supplies a key
          this.waitingForKey = true;
          return false;
        }
        case 0x00A2: { // CHPUT: output char in A (supports 0x01 graphic char prefix)
          this.doChput(this.a);
          this.pc = this.pop16();
          return true;
        }
        case 0x00A5: // LPTOUT: output char A to printer (CY=0 OK)
        case 0x014D: { // OUTDLP: output char A to printer
          if (this.lptLog.length < 4096) this.lptLog.push(this.a & 0xFF);
          this.flags.cy = 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x00A8: { // LPTSTT: printer status -> A=0xFF, Z=0 (ready)
          this.a = 0xFF;
          this.flags.z = 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x00AB: { // CNVCHR: graphic header char conversion
          const c = this.a & 0xFF;
          if (this.memory[0xFCA6] !== 0) {
            this.memory[0xFCA6] = 0;
            this.a = (c - 0x40) & 0xFF;
            this.flags.cy = 1;
            this.flags.z = 1;
          } else if (c === 0x01) {
            this.memory[0xFCA6] = 1;
            this.flags.cy = 0;
            this.flags.z = 0;
          } else {
            this.flags.cy = 1;
            this.flags.z = 0;
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x00AE: // PINLIN: line input into BUF (&HF55E)
        case 0x00B1: // INLIN
        case 0x00B4: { // QINLIN (prints "? " first)
          if (this.doLineInput(entry === 0x00B4)) {
            this.pc = this.pop16();
            return true;
          }
          return false; // Wait for next key in async runner
        }
        case 0x00B7: // BREAKX: CY=1 if CTRL+STOP pressed, else CY=0
        case 0x00BA: // ISCNTC
        case 0x00BD: { // CKCNTC
          const pressed = interp && interp.pressedKeys ? interp.pressedKeys : null;
          const isBreak = !!(interp && interp.stopRequested) ||
            !!(pressed && pressed.has('Escape') && (pressed.has('ControlLeft') || pressed.has('ControlRight')));
          this.flags.cy = isBreak ? 1 : 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x00C0: { // BEEP
          if (audio && typeof audio.beep === 'function') audio.beep();
          this.pc = this.pop16();
          return true;
        }
        case 0x00C3: { // CLS
          if (display && typeof display.cls === 'function') display.cls();
          this.syncWorkAreaFromHost();
          this.pc = this.pop16();
          return true;
        }
        case 0x00C6: { // POSIT: H=X(1-based), L=Y(1-based)
          if (display && typeof display.locate === 'function') {
            const x = Math.max(0, Math.min((display.cols || 40) - 1, (this.h || 1) - 1));
            const y = Math.max(0, Math.min((display.rows || 24) - 1, (this.l || 1) - 1));
            try { display.locate(x, y); } catch (_) {}
          }
          this.syncWorkAreaFromHost();
          this.pc = this.pop16();
          return true;
        }
        case 0x00C9: { // FNKSB: show function keys if CNSDFG (&HF3DE) != 0
          if (display && typeof display.setKeyVisible === 'function') {
            display.setKeyVisible(this.memory[0xF3DE] !== 0);
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x00CC: { // ERAFNK (KEY OFF)
          this.memory[0xF3DE] = 0;
          if (display && typeof display.setKeyVisible === 'function') display.setKeyVisible(false);
          this.pc = this.pop16();
          return true;
        }
        case 0x00CF: { // DSPFNK (KEY ON)
          this.memory[0xF3DE] = 1;
          if (display && typeof display.setKeyVisible === 'function') display.setKeyVisible(true);
          this.pc = this.pop16();
          return true;
        }
        case 0x00D2: { // TOTEXT (return to SCREEN 0 if graphic)
          if (display && display.screenMode >= 2 && typeof display.setScreen === 'function') {
            display.setScreen(0);
          }
          this.syncWorkAreaFromHost();
          this.pc = this.pop16();
          return true;
        }
        case 0x00D5: { // GTSTCK: A=port -> A=dir(0..8)
          this.a = (interp && typeof interp.getStick === 'function') ? (interp.getStick(this.a) & 0xFF) : 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x00D8: { // GTTRIG: A=port -> A=0xFF / 0x00
          const trig = (interp && typeof interp.getStrig === 'function') ? interp.getStrig(this.a) : 0;
          this.a = trig ? 0xFF : 0x00;
          this.pc = this.pop16();
          return true;
        }
        case 0x00DB: { // GTPAD: A=id -> A=val
          let pv = 0;
          if (interp && typeof interp.getPad === 'function') {
            try { pv = interp.getPad(this.a) & 0xFF; } catch (_) {}
          }
          this.a = pv;
          this.pc = this.pop16();
          return true;
        }
        case 0x00DE: { // GTPDL: A=paddle(1..12) -> A=0..255
          const mouse = interp && interp.mouse ? interp.mouse : null;
          if (mouse && (this.a === 1 || this.a === 2)) {
            this.a = (this.a === 1 ? Math.round(mouse.x || 128) : Math.round(mouse.y || 128)) & 0xFF;
          } else {
            this.a = 128;
          }
          this.pc = this.pop16();
          return true;
        }
        /* --- Virtual Cassette Tape BIOS (&H00E1..&H00F3) --- */
        case 0x00E1: { // TAPION: open tape for read (CY=0 if header found, CY=1 if EOF/empty)
          this.cassetteMotor = true;
          if (this.cassette) {
            this.flags.cy = this.cassette.advanceToNextHeader() ? 0 : 1;
          } else {
            this.cassettePos = 0;
            this.flags.cy = this.cassetteBuf.length > 0 ? 0 : 1;
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x00E4: { // TAPIN: read 1 byte from tape -> A (CY=1 on EOF)
          if (this.cassette) {
            const b = this.cassette.readByte();
            if (b >= 0) {
              this.a = b & 0xFF;
              this.flags.cy = 0;
            } else {
              this.a = 0;
              this.flags.cy = 1;
            }
          } else if (this.cassettePos < this.cassetteBuf.length) {
            this.a = this.cassetteBuf[this.cassettePos++] & 0xFF;
            this.flags.cy = 0;
          } else {
            this.a = 0;
            this.flags.cy = 1;
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x00E7: { // TAPIOF: stop tape read (preserves tape head position)
          this.cassetteMotor = false;
          this.flags.cy = 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x00EA: { // TAPOON: open tape for write (appends sync header if cassette mounted)
          this.cassetteMotor = true;
          if (this.cassette) {
            this.cassette.beginRawWriteBlock();
          } else {
            this.cassetteBuf = [];
            this.cassettePos = 0;
          }
          this.flags.cy = 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x00ED: { // TAPOUT: write byte A to virtual tape
          if (this.cassette) {
            this.cassette.writeRawByte(this.a & 0xFF);
          } else {
            this.cassetteBuf.push(this.a & 0xFF);
          }
          this.flags.cy = 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x00F0: { // TAPOOF: finish tape write
          this.cassetteMotor = false;
          if (this.cassette) this.cassette.endRawWriteBlock();
          this.flags.cy = 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x00F3: { // STMOTR: tape motor control (A=0 off, A=1 on, A=0xFF toggle)
          if (this.a === 0xFF) this.cassetteMotor = !this.cassetteMotor;
          else this.cassetteMotor = (this.a !== 0);
          this.pc = this.pop16();
          return true;
        }
        /* --- System Queue & Graphic Cursor / Pixel / Scan BIOS (&H00F6..&H012F) --- */
        case 0x00F6: { // LFTQ: get free bytes in queue A -> HL
          const q = this.queues[this.a & 3];
          this.setHL(Math.max(0, 255 - q.length));
          this.pc = this.pop16();
          return true;
        }
        case 0x00F9: { // PUTQ: push byte E to queue A
          const q = this.queues[this.a & 3];
          if (q.length < 255) q.push(this.e & 0xFF);
          this.pc = this.pop16();
          return true;
        }
        case 0x00FC: { // RIGHTC: move graphic cursor right 1px
          const gw = (display && display.gfxWidth) ? display.gfxWidth : 256;
          const gx = ((this.memory[0xFCB7] | (this.memory[0xFCB8] << 8)) + 1) % gw;
          this.memory[0xFCB7] = gx & 0xFF; this.memory[0xFCB8] = (gx >> 8) & 0xFF;
          this.pc = this.pop16();
          return true;
        }
        case 0x00FF: { // LEFTC: move graphic cursor left 1px
          const gw = (display && display.gfxWidth) ? display.gfxWidth : 256;
          const gx = ((this.memory[0xFCB7] | (this.memory[0xFCB8] << 8)) - 1 + gw) % gw;
          this.memory[0xFCB7] = gx & 0xFF; this.memory[0xFCB8] = (gx >> 8) & 0xFF;
          this.pc = this.pop16();
          return true;
        }
        case 0x0102: { // UPC: move graphic cursor up 1px
          const gy = Math.max(0, (this.memory[0xFCB9] | (this.memory[0xFCBA] << 8)) - 1);
          this.memory[0xFCB9] = gy & 0xFF; this.memory[0xFCBA] = (gy >> 8) & 0xFF;
          this.pc = this.pop16();
          return true;
        }
        case 0x0105: { // TUPC: test & move graphic cursor up 1px (CY=1 if at top edge)
          const gy = this.memory[0xFCB9] | (this.memory[0xFCBA] << 8);
          if (gy <= 0) {
            this.flags.cy = 1;
          } else {
            const ny = gy - 1;
            this.memory[0xFCB9] = ny & 0xFF; this.memory[0xFCBA] = (ny >> 8) & 0xFF;
            this.flags.cy = 0;
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x0108: { // DOWNC: move graphic cursor down 1px
          const gh = (display && display.gfxHeight) ? display.gfxHeight : 192;
          const gy = Math.min(gh - 1, (this.memory[0xFCB9] | (this.memory[0xFCBA] << 8)) + 1);
          this.memory[0xFCB9] = gy & 0xFF; this.memory[0xFCBA] = (gy >> 8) & 0xFF;
          this.pc = this.pop16();
          return true;
        }
        case 0x010B: { // TDOWNC: test & move graphic cursor down 1px (CY=1 if at bottom edge)
          const gh = (display && display.gfxHeight) ? display.gfxHeight : 192;
          const gy = this.memory[0xFCB9] | (this.memory[0xFCBA] << 8);
          if (gy >= gh - 1) {
            this.flags.cy = 1;
          } else {
            const ny = gy + 1;
            this.memory[0xFCB9] = ny & 0xFF; this.memory[0xFCBA] = (ny >> 8) & 0xFF;
            this.flags.cy = 0;
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x010E: { // SCALXY: clip signed BC(X), DE(Y) to screen bounds (CY=1 if clipped)
          const gw = (display && display.gfxWidth) ? display.gfxWidth : 256;
          const gh = (display && display.gfxHeight) ? display.gfxHeight : 192;
          let x = this.getBC(); if (x & 0x8000) x -= 65536;
          let y = this.getDE(); if (y & 0x8000) y -= 65536;
          let clipped = false;
          if (x < 0) { x = 0; clipped = true; } else if (x >= gw) { x = gw - 1; clipped = true; }
          if (y < 0) { y = 0; clipped = true; } else if (y >= gh) { y = gh - 1; clipped = true; }
          this.setBC(x & 0xFFFF);
          this.setDE(y & 0xFFFF);
          this.flags.cy = clipped ? 1 : 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x0111: { // MAPXY: set graphic cursor to BC(X), DE(Y) and compute CLOC/CMASK
          const x = this.getBC();
          const y = this.getDE();
          this.memory[0xFCB7] = x & 0xFF; this.memory[0xFCB8] = (x >> 8) & 0xFF;
          this.memory[0xFCB9] = y & 0xFF; this.memory[0xFCBA] = (y >> 8) & 0xFF;
          const cloc = ((y >> 3) * 256 + (x & 0xF8) + (y & 7)) & 0xFFFF;
          const cmask = 0x80 >> (x & 7);
          this.memory[0xF92A] = cloc & 0xFF; this.memory[0xF92B] = (cloc >> 8) & 0xFF;
          this.memory[0xF92C] = cmask;
          this.pc = this.pop16();
          return true;
        }
        case 0x0114: { // FETCHC: -> HL=CLOC, A=CMASK
          this.setHL(this.memory[0xF92A] | (this.memory[0xF92B] << 8));
          this.a = this.memory[0xF92C];
          this.pc = this.pop16();
          return true;
        }
        case 0x0117: { // STOREC: HL=CLOC, A=CMASK
          const hl = this.getHL();
          this.memory[0xF92A] = hl & 0xFF; this.memory[0xF92B] = (hl >> 8) & 0xFF;
          this.memory[0xF92C] = this.a & 0xFF;
          this.pc = this.pop16();
          return true;
        }
        case 0x011A: { // SETATR: set ATRBYT (&HF3F2) = A (CY=1 if invalid)
          const maxCol = (display && display.screenMode >= 8) ? 255 : (display && display.screenMode === 6 ? 3 : 15);
          if ((this.a & 0xFF) <= maxCol) {
            this.memory[0xF3F2] = this.a & 0xFF;
            this.flags.cy = 0;
          } else {
            this.flags.cy = 1;
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x011D: { // READC: read pixel color at (GRPACX, GRPACY) -> A
          const gx = this.memory[0xFCB7] | (this.memory[0xFCB8] << 8);
          const gy = this.memory[0xFCB9] | (this.memory[0xFCBA] << 8);
          const acp = (display && display.screenMode >= 5) ? ((this.memory[0xFAF6] & 3) << 8) : 0;
          this.a = this.vdpGetPixel(gx, acp + gy);
          this.pc = this.pop16();
          return true;
        }
        case 0x0120: { // SETC: plot pixel at (GRPACX, GRPACY) with ATRBYT & LOGOPR
          const gx = this.memory[0xFCB7] | (this.memory[0xFCB8] << 8);
          const gy = this.memory[0xFCB9] | (this.memory[0xFCBA] << 8);
          const acp = (display && display.screenMode >= 5) ? ((this.memory[0xFAF6] & 3) << 8) : 0;
          const logOp = this.getVdpLogOpName(this.memory[0xFB02]);
          this.vdpSetPixel(gx, acp + gy, this.memory[0xF3F2], logOp);
          this.pc = this.pop16();
          return true;
        }
        case 0x0123: { // NSETCX: plot HL horizontal pixels starting at (GRPACX, GRPACY)
          const count = this.getHL();
          const gx = this.memory[0xFCB7] | (this.memory[0xFCB8] << 8);
          const gy = this.memory[0xFCB9] | (this.memory[0xFCBA] << 8);
          const acp = (display && display.screenMode >= 5) ? ((this.memory[0xFAF6] & 3) << 8) : 0;
          const col = this.memory[0xF3F2];
          const logOp = this.getVdpLogOpName(this.memory[0xFB02]);
          for (let i = 0; i < count; i++) {
            this.vdpSetPixel(gx + i, acp + gy, col, logOp);
          }
          const nx = (gx + count) & 0xFFFF;
          this.memory[0xFCB7] = nx & 0xFF; this.memory[0xFCB8] = (nx >> 8) & 0xFF;
          this.pc = this.pop16();
          return true;
        }
        case 0x0126: { // GTASPC: get screen aspect ratio -> DE=256, HL=256
          this.setDE(256);
          this.setHL(256);
          this.pc = this.pop16();
          return true;
        }
        case 0x0129: { // PNTINI: initialize PAINT border color from ATRBYT
          this.memory[0xFCB2] = this.memory[0xF3F2]; // BDRATR
          this.pc = this.pop16();
          return true;
        }
        case 0x012C: // SCANR: scan right until BDRATR (C=0) or non-BDRATR (C!=0) -> HL=count
        case 0x012F: { // SCANL: scan left
          const dir = (entry === 0x012C) ? 1 : -1;
          const gw = (display && display.gfxWidth) ? display.gfxWidth : 256;
          let gx = this.memory[0xFCB7] | (this.memory[0xFCB8] << 8);
          const gy = this.memory[0xFCB9] | (this.memory[0xFCBA] << 8);
          const acp = (display && display.screenMode >= 5) ? ((this.memory[0xFAF6] & 3) << 8) : 0;
          const bdr = this.memory[0xFCB2];
          const skipBdr = (this.c !== 0);
          let cnt = 0;
          while (gx >= 0 && gx < gw) {
            const p = this.vdpGetPixel(gx, acp + gy);
            if (skipBdr ? (p !== bdr) : (p === bdr)) break;
            gx += dir;
            cnt++;
          }
          const clampedX = Math.max(0, Math.min(gw - 1, gx));
          this.memory[0xFCB7] = clampedX & 0xFF; this.memory[0xFCB8] = (clampedX >> 8) & 0xFF;
          this.setHL(cnt & 0xFFFF);
          this.flags.z = (cnt === 0) ? 1 : 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x0132: { // CHGCAP: A=0 off, else on
          this.memory[0xFCAB] = this.a ? 0xFF : 0x00;
          this.pc = this.pop16();
          return true;
        }
        case 0x0135: { // CHGSND: 1-bit key click sound
          this.ppiPortC = this.a ? (this.ppiPortC | 0x80) : (this.ppiPortC & ~0x80);
          this.pc = this.pop16();
          return true;
        }
        case 0x0138: { // RSLREG: read primary slot register -> A
          this.a = this.primarySlotReg & 0xFF;
          this.pc = this.pop16();
          return true;
        }
        case 0x013B: { // WSLREG: write primary slot register <- A
          this.setPrimarySlotReg(this.a);
          this.pc = this.pop16();
          return true;
        }
        case 0x013E: { // RDVDP: read VDP S#0 -> A
          this.a = this.readVdpStatus(0);
          this.pc = this.pop16();
          return true;
        }
        case 0x0141: { // SNSMAT: A=row(0..10) -> A=key bits (0=pressed, 1=released)
          this.a = this.readKeyMatrixRow(this.a & 0x0F);
          this.pc = this.pop16();
          return true;
        }
        case 0x0144: { // PHYDIO: physical disk sector read/write (CY=0 read, CY=1 write)
          this.handlePhyDio();
          this.pc = this.pop16();
          return true;
        }
        case 0x0147: { // FORMAT: disk format stub (returns CY=1)
          this.flags.cy = 1;
          this.pc = this.pop16();
          return true;
        }
        case 0x014A: { // ISFLIO: file I/O check -> A=0, Z=1
          this.a = 0;
          this.flags.z = 1;
          this.pc = this.pop16();
          return true;
        }
        case 0x0150: { // GETVCP: voice control block ptr (B=offset, A=voice) -> HL
          const base = 0xFB40 + ((this.a & 3) * 37) + (this.b & 0xFF);
          this.setHL(base & 0xFFFF);
          this.pc = this.pop16();
          return true;
        }
        case 0x0153: { // GETVC2: voice control block ptr (A=offset) -> HL
          const base = 0xFB40 + (this.a & 0xFF);
          this.setHL(base & 0xFFFF);
          this.pc = this.pop16();
          return true;
        }
        case 0x0156: { // KILBUF
          if (interp && interp.keyQueue) interp.keyQueue.length = 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x0159: { // CALBAS: call BASIC ROM routine at IX (handled safely)
          if (this.biosTrace.length < 100) {
            this.biosTrace.push(`CALBAS IX=&H${this.ix.toString(16).toUpperCase().padStart(4, '0')}`);
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x015C: // SUBROM: call MSX2 Sub-ROM routine at IX (pushes/pops IX)
        case 0x015F: { // EXTROM: call MSX2 Sub-ROM routine at IX
          this.handleSubROM(this.ix);
          this.pc = this.pop16();
          return true;
        }
        case 0x0162: { // CHKSLZ: search slots for Sub-ROM (no-op)
          this.pc = this.pop16();
          return true;
        }
        case 0x0165: { // CHKNEW: CY=0 if MSX2 bitmap mode (SCREEN 5..8), CY=1 otherwise
          const mode = display ? (display.screenMode || 0) : 0;
          this.flags.cy = (mode >= 5) ? 0 : 1;
          this.pc = this.pop16();
          return true;
        }
        case 0x0168: { // EOL: clear to end of line from H=X(1-based), L=Y(1-based)
          if (display && typeof display.clearToEol === 'function') {
            const col = Math.max(0, (this.h || 1) - 1);
            const row = Math.max(0, (this.l || 1) - 1);
            display.clearToEol(col, row);
          }
          this.pc = this.pop16();
          return true;
        }
        case 0x016B: { // BIGFIL: fill BC bytes in 128KB VRAM at HL (+ACPAGE) with A
          const base17 = this.getVramAddr17FromHL(this.getHL());
          const count = this.getBC();
          const val = this.a & 0xFF;
          for (let i = 0; i < count; i++) {
            this.vramWrite17((base17 + i) & 0x1FFFF, val, true);
          }
          if (display) {
            if (display.screenMode === 1 && typeof display.renderScreen1All === 'function') display.renderScreen1All();
            else if (typeof display.isBitmapMode === 'function' && display.isBitmapMode()) display.gfxDirty = true;
            if (typeof display.renderSprites === 'function') display.renderSprites();
          }
          this.setBC(0);
          this.setHL((this.getHL() + count) & 0xFFFF);
          this.pc = this.pop16();
          return true;
        }
        case 0x016E: { // NSETRD: set 17-bit VRAM read addr HL (+ACPAGE)
          const addr17 = this.getVramAddr17FromHL(this.getHL());
          this.vdpHighAddr = addr17 & 0x1C000;
          this.vdpAddr = addr17 & 0x3FFF;
          this.vdpReadBuf = this.vramRead17(addr17);
          this.vdpLatchSecond = false;
          this.pc = this.pop16();
          return true;
        }
        case 0x0171: { // NSTWRT: set 17-bit VRAM write addr HL (+ACPAGE)
          const addr17 = this.getVramAddr17FromHL(this.getHL());
          this.vdpHighAddr = addr17 & 0x1C000;
          this.vdpAddr = addr17 & 0x3FFF;
          this.vdpLatchSecond = false;
          this.pc = this.pop16();
          return true;
        }
        case 0x0174: { // NRDVRM (MSX2 17-bit VRAM read): HL (+ACPAGE) -> A
          this.a = this.vramRead17(this.getVramAddr17FromHL(this.getHL()));
          this.pc = this.pop16();
          return true;
        }
        case 0x0177: { // NWRVRM (MSX2 17-bit VRAM write): HL (+ACPAGE), A=val
          this.vramWrite17(this.getVramAddr17FromHL(this.getHL()), this.a);
          this.pc = this.pop16();
          return true;
        }
        case 0x017A: // RDBTST: read bit test (safe return)
        case 0x017D: { // WRBTST: write bit test (safe return)
          this.pc = this.pop16();
          return true;
        }
        case 0x0180: { // CHGCPU (MSX turboR): A bits 0..1 = CPU mode (0:Z80, 1:R800 ROM, 2:R800 DRAM)
          this.cpuMode = this.a & 0x03;
          this.s1990Regs[6] = (this.s1990Regs[6] & 0x9F) | (this.cpuMode === 0 ? 0x20 : (this.cpuMode === 2 ? 0x40 : 0x00));
          if (typeof this.onCpuModeChange === 'function') this.onCpuModeChange(this.cpuMode);
          this.pc = this.pop16();
          return true;
        }
        case 0x0183: { // GETCPU (MSX turboR): -> A = CPU mode
          this.a = this.cpuMode & 0x03;
          this.pc = this.pop16();
          return true;
        }
        case 0x0186: { // PCMPLY (MSX turboR): A=speed(bits 7..6)/VRAM(bit0=0)/RAM(bit0=1), HL=addr, BC=len, D=ext
          const speedCode = (this.a >> 6) & 0x03;
          const isRam = (this.a & 0x01) !== 0;
          const startLow = this.getHL();
          const startAddr = isRam ? startLow : (((this.d & 0x01) << 16) | startLow);
          const len = this.getBC() || 0x10000;
          const safeLen = Math.min(len, isRam ? 0x10000 : 0x20000);
          const samples = new Uint8Array(safeLen);
          for (let i = 0; i < safeLen; i++) {
            samples[i] = isRam
              ? (this.readMem((startAddr + i) & 0xFFFF) & 0xFF)
              : (this.vramRead17((startAddr + i) & 0x1FFFF) & 0xFF);
          }
          if (audio && typeof audio.playPcmBuffer === 'function') {
            const rate = typeof audio.getPcmRateFromCode === 'function' ? audio.getPcmRateFromCode(speedCode) : 15750;
            audio.playPcmBuffer(samples, rate);
          }
          this.flags.cy = 0;
          this.pc = this.pop16();
          return true;
        }
        case 0x0189: { // PCMREC (MSX turboR): record 8-bit PCM into VRAM (bit0=0) or RAM (bit0=1)
          const isRam = (this.a & 0x01) !== 0;
          const startLow = this.getHL();
          const startAddr = isRam ? startLow : (((this.d & 0x01) << 16) | startLow);
          const len = this.getBC() || 0x10000;
          const safeLen = Math.min(len, isRam ? 0x10000 : 0x20000);
          const fillVal = (audio && typeof audio.pcmRecFillByte === 'number') ? (audio.pcmRecFillByte & 0xFF) : 0x80;
          for (let i = 0; i < safeLen; i++) {
            if (isRam) this.writeMem((startAddr + i) & 0xFFFF, fillVal);
            else this.vramWrite17((startAddr + i) & 0x1FFFF, fillVal, true);
          }
          this.flags.cy = 0;
          this.pc = this.pop16();
          return true;
        }
        default: {
          // Safe fallback for unimplemented BIOS addresses (< 0x018C)
          if (this.biosTrace.length < 100) {
            this.biosTrace.push(`UNIMPL BIOS &H${entry.toString(16).toUpperCase().padStart(4, '0')}`);
          }
          this.pc = this.pop16();
          return true;
        }
      }
    }

    /* --- Single CPU Instruction Step --- */
    step() {
      if (this.halted || this.waitingForInterrupt) return false;
      // Restore caller's primary slot mapping when returning from an inter-slot CALSLT/CALLF call
      if (this.slotCallFrames.length > 0) {
        const f = this.slotCallFrames[this.slotCallFrames.length - 1];
        if (this.pc === f.ret && this.sp === f.sp) {
          this.setPrimarySlotReg(f.slots);
          this.slotCallFrames.pop();
        }
      }
      if (this.dos2Hook) {
        const hookRes = this.dos2Hook.beforeStep(this);
        if (hookRes === 'stop') return false;
        if (hookRes === 'handled') return true;
      }
      if (this.pc === this.returnSentinel) {
        this.halted = true;
        return false;
      }

      // Intercept Disk-BASIC / MSX-DOS BDOS entry (&HF37D)
      if (this.pc === 0xF37D) {
        this.tStates += 64;
        if (this.handleBdosCall()) {
          this.pc = this.pop16();
        }
        return true;
      }

      // Internal KEYINT return sentinels (ONLY active inside BIOS KEYINT with Page 0 = Slot 0 ROM;
      // NEVER intercept 0x01C0/0x01C1 when Page 0 = TPA RAM in CP/M / MSX-DOS .COM programs!)
      if (this.keyIntDepth > 0 && (!this.slotBankingActive || (this.primarySlotReg & 3) === 0)) {
        if (this.pc === 0x01C0) {
          if (this.memory[0xFD9F] !== 0xC9 && this.memory[0xFD9F] !== 0x00) {
            this.push16(0x01C1);
            this.pc = 0xFD9F;
          } else {
            this.popKeyIntFrame();
          }
          return true;
        }
        if (this.pc === 0x01C1) {
          this.popKeyIntFrame();
          return true;
        }
      }

      // In MSX-DOS mode (Page 0 = RAM), standard Page 0 inter-slot vectors remain callable
      if (this.msxDosActive && (this.pc === 0x000C || this.pc === 0x0014 || this.pc === 0x001C || this.pc === 0x0024 || this.pc === 0x0030)) {
        this.tStates += 32;
        return this.handleMSXBIOS(this.pc);
      }

      // Intercept MSX-BIOS entry points (0x0008..0x018B) ONLY when Page 0 is Slot 0 (BIOS ROM)
      if (this.pc >= 0x0008 && this.pc < 0x018C && (!this.slotBankingActive || (this.primarySlotReg & 3) === 0)) {
        this.tStates += 32;
        return this.handleMSXBIOS(this.pc);
      }

      // Intercept Virtual Disk-ROM entries (&H4010..&H401F when Slot 2 is active in Page 1)
      if (this.slotBankingActive && this.disk && this.pc >= 0x4010 && this.pc <= 0x401F && (((this.primarySlotReg >> 2) & 3) === 2)) {
        if (this.handleDiskRomCall(this.pc)) {
          this.pc = this.pop16();
          return true;
        }
      }

      const op = this.memory[this.pc];
      this.pc = (this.pc + 1) & 0xFFFF;
      this.totalCycles++;
      this.tStates += MSX_OP_TSTATES[op];
      this.r = (this.r & 128) | ((this.r + 1) & 127);

      if (op === 0xCB) { this.tStates += 5; this.zCB(this.zFetch()); return true; }
      if (op === 0xDD || op === 0xFD) { this.tStates += 6; this.zIndexed(op); return true; }
      if (op === 0xED) { this.tStates += 10; this.zED(this.zFetch()); return true; }
      if (this.zBaseSpecial(op)) return true;

      const x = op >> 6, y = (op >> 3) & 7, z = op & 7, p = y >> 1, q = y & 1;

      if (x === 0) {
        if (z === 0) { /* NOP */ }
        else if (z === 1) {
          if (q === 0) {
            const lo = this.zFetch();
            const hi = this.zFetch();
            this.setRP(p, (hi << 8) | lo);
          } else {
            const hl = this.getHL();
            const val = this.getRP(p);
            const res = hl + val;
            this.wz = (hl + 1) & 65535;
            this.flags.cy = (res > 0xFFFF) ? 1 : 0;
            this.flags.ac = (((hl & 0x0FFF) + (val & 0x0FFF)) > 0x0FFF) ? 1 : 0;
            this.flags.n = 0;
            this.zSet35((res >> 8) & 0xFF);
            this.setHL(res & 0xFFFF);
          }
        } else if (z === 2) {
          const addr = p === 0 ? this.getBC() : p === 1 ? this.getDE() : this.zWord();
          if (p === 2) {
            this.wz = (addr + 1) & 65535;
            if (q) this.setHL(this.zRead16(addr));
            else this.zWrite16(addr, this.getHL());
          } else if (q) {
            this.wz = (addr + 1) & 65535;
            this.a = this.readMem(addr);
          } else {
            this.wz = (this.a << 8) | ((addr + 1) & 255);
            this.writeMem(addr, this.a);
          }
        } else if (z === 3) {
          if (q === 0) this.setRP(p, (this.getRP(p) + 1) & 0xFFFF);
          else this.setRP(p, (this.getRP(p) - 1) & 0xFFFF);
        } else if (z === 4) {
          const old = this.getReg(y);
          const v = (old + 1) & 0xFF;
          this.flags.ac = ((old & 0x0F) === 0x0F) ? 1 : 0;
          this.setSZP(v);
          this.flags.p = (old === 0x7F) ? 1 : 0;
          this.flags.n = 0;
          this.setReg(y, v);
        } else if (z === 5) {
          const old = this.getReg(y);
          const v = (old - 1) & 0xFF;
          this.flags.ac = ((old & 0x0F) === 0) ? 1 : 0;
          this.setSZP(v);
          this.flags.p = (old === 0x80) ? 1 : 0;
          this.flags.n = 1;
          this.setReg(y, v);
        } else if (z === 6) {
          this.setReg(y, this.zFetch());
        } else if (z === 7) {
          switch (y) {
            case 0: { const cy = (this.a >> 7) & 1; this.a = ((this.a << 1) | cy) & 0xFF; this.flags.cy = cy; this.flags.ac = 0; this.flags.n = 0; this.zSet35(this.a); break; }
            case 1: { const cy = this.a & 1; this.a = (this.a >> 1) | (cy << 7); this.flags.cy = cy; this.flags.ac = 0; this.flags.n = 0; this.zSet35(this.a); break; }
            case 2: { const cy = (this.a >> 7) & 1; this.a = ((this.a << 1) | this.flags.cy) & 0xFF; this.flags.cy = cy; this.flags.ac = 0; this.flags.n = 0; this.zSet35(this.a); break; }
            case 3: { const cy = this.a & 1; this.a = (this.a >> 1) | (this.flags.cy << 7); this.flags.cy = cy; this.flags.ac = 0; this.flags.n = 0; this.zSet35(this.a); break; }
            case 4: { // DAA
              const before = this.a, oldH = this.flags.ac, oldC = this.flags.cy;
              let adjust = 0, carry = oldC;
              if (oldH || (before & 0x0F) > 9) adjust |= 0x06;
              if (oldC || before > 0x99) { adjust |= 0x60; carry = 1; }
              this.a = this.flags.n ? ((before - adjust) & 0xFF) : ((before + adjust) & 0xFF);
              this.flags.ac = ((before ^ this.a) & 0x10) ? 1 : 0;
              this.flags.cy = carry;
              this.setSZP(this.a);
              break;
            }
            case 5: this.a = (~this.a) & 0xFF; this.flags.ac = 1; this.flags.n = 1; this.zSet35(this.a); break;
            case 6: this.flags.cy = 1; this.flags.ac = 0; this.flags.n = 0; this.zSet35(this.a); break;
            case 7: this.flags.ac = this.flags.cy; this.flags.cy ^= 1; this.flags.n = 0; this.zSet35(this.a); break;
          }
        }
      } else if (x === 1) {
        if (y === 6 && z === 6) { // HALT (0x76)
          if (this.iff1) {
            this.waitingForInterrupt = true;
            return false;
          }
          this.halted = true;
          return false;
        }
        else this.setReg(y, this.getReg(z));
      } else if (x === 2) {
        this.zAlu(y, this.getReg(z));
      } else if (x === 3) {
        if (z === 0) {
          if (this.testCond(y)) this.wz = this.pc = this.pop16();
        } else if (z === 1) {
          if (q === 0) {
            if (p === 3) this.setPSW(this.pop16());
            else this.setRP(p, this.pop16());
          } else {
            if (p === 0) this.wz = this.pc = this.pop16();
            else if (p === 2) this.pc = this.getHL();
            else if (p === 3) this.sp = this.getHL();
          }
        } else if (z === 2) {
          this.wz = this.zWord();
          if (this.testCond(y)) this.pc = this.wz;
        } else if (z === 3) {
          switch (y) {
            case 0: this.wz = this.zWord(); this.pc = this.wz; break;
            case 4: { // EX (SP),HL
              const lo = this.memory[this.sp], hi = this.memory[(this.sp + 1) & 0xFFFF];
              this.writeMem(this.sp, this.l); this.writeMem((this.sp + 1) & 0xFFFF, this.h);
              this.l = lo; this.h = hi; this.wz = this.getHL();
              break;
            }
            case 5: { // EX DE,HL
              const th = this.d, tl = this.e;
              this.d = this.h; this.e = this.l; this.h = th; this.l = tl;
              break;
            }
            default: break;
          }
        } else if (z === 4) {
          this.wz = this.zWord();
          if (this.testCond(y)) { this.push16(this.pc); this.pc = this.wz; }
        } else if (z === 5) {
          if (q === 0) {
            if (p === 3) this.push16(this.getPSW());
            else this.push16(this.getRP(p));
          } else if (p === 0) {
            this.wz = this.zWord();
            this.push16(this.pc);
            this.pc = this.wz;
          }
        } else if (z === 6) {
          this.zAlu(y, this.zFetch());
        } else if (z === 7) {
          this.push16(this.pc);
          this.wz = this.pc = y * 8;
        }
      }
      return true;
    }

    /* --- Prepare Call Frame & Run (Sync for USR, Async for BLOAD ,R) --- */
    prepareCall(entryAddr, argVal = null) {
      this.syncWorkAreaFromHost();
      this.halted = false;
      this.waitingForKey = false;
      this.sp = 0xF380;
      this.push16(this.returnSentinel);
      this.pc = entryAddr & 0xFFFF;

      if (typeof argVal === 'string') {
        // String descriptor at 0xF7F8: [len, addrLo, addrHi], body at 0xF000
        const s = argVal.slice(0, 255);
        const bodyAddr = 0xF000;
        for (let i = 0; i < s.length; i++) this.memory[bodyAddr + i] = s.charCodeAt(i) & 0xFF;
        this.memory[0xF663] = 3; // VALTYP = String
        this.memory[0xF7F8] = s.length & 0xFF;
        this.memory[0xF7F9] = bodyAddr & 0xFF;
        this.memory[0xF7FA] = (bodyAddr >> 8) & 0xFF;
        this.a = 3;
        this.setDE(0xF7F8);
        this.setHL(0xF7F8);
      } else {
        // Integer argument (signed 16-bit) in DAC+2 (&HF7F8..&HF7F9), VALTYP=2
        const iv = Math.trunc(Number(argVal || 0)) & 0xFFFF;
        this.memory[0xF663] = 2; // VALTYP = Integer
        this.memory[0xF7F6] = iv & 0xFF;
        this.memory[0xF7F7] = (iv >> 8) & 0xFF;
        this.memory[0xF7F8] = iv & 0xFF;
        this.memory[0xF7F9] = (iv >> 8) & 0xFF;
        this.a = 2;
        this.setDE(iv);
        this.setHL(0xF7F6);
      }
    }

    readUsrReturnValue() {
      const valtyp = this.memory[0xF663];
      if (valtyp === 3) {
        const len = this.memory[0xF7F8];
        const ptr = this.memory[0xF7F9] | (this.memory[0xF7FA] << 8);
        let out = '';
        for (let i = 0; i < len; i++) out += String.fromCharCode(this.memory[(ptr + i) & 0xFFFF]);
        return out;
      }
      const raw = this.memory[0xF7F8] | (this.memory[0xF7F9] << 8);
      return (raw & 0x8000) ? (raw - 65536) : raw;
    }

    callUsrSync(entryAddr, argVal = 0, maxSteps = 500000) {
      this.prepareCall(entryAddr, argVal);
      let steps = 0;
      while (!this.halted && steps < maxSteps) {
        if (!this.step()) {
          if (this.waitingForKey) break;
          break;
        }
        steps++;
      }
      if (this.host.display && typeof this.host.display.flushGfx === 'function') {
        this.host.display.flushGfx();
      }
      return this.readUsrReturnValue();
    }

    pushKeyIntFrame() {
      this.keyIntDepth++;
      // Exact MSX Main-ROM KEYINT (&H0038) register save frame:
      // PUSH HL, DE, BC, AF -> EXX, EX AF,AF' -> PUSH HL, DE, BC, AF, IY, IX
      this.push16(this.pc);
      this.push16(this.getHL());
      this.push16(this.getDE());
      this.push16(this.getBC());
      this.push16(this.getPSW());
      let tmp = this.getBC(); this.setBC(this.altBC); this.altBC = tmp;
      tmp = this.getDE(); this.setDE(this.altDE); this.altDE = tmp;
      tmp = this.getHL(); this.setHL(this.altHL); this.altHL = tmp;
      const a0 = this.a, f0 = this.getPSW() & 0xFF;
      this.setPSW(((this.altA & 0xFF) << 8) | (this.altF & 0xFF));
      this.altA = a0; this.altF = f0;
      this.push16(this.getHL());
      this.push16(this.getDE());
      this.push16(this.getBC());
      this.push16(this.getPSW());
      this.push16(this.iy);
      this.push16(this.ix);
    }

    popKeyIntFrame() {
      if (this.keyIntDepth > 0) this.keyIntDepth--;
      this.ix = this.pop16();
      this.iy = this.pop16();
      this.setPSW(this.pop16());
      this.setBC(this.pop16());
      this.setDE(this.pop16());
      this.setHL(this.pop16());
      const a0 = this.a, f0 = this.getPSW() & 0xFF;
      this.setPSW(((this.altA & 0xFF) << 8) | (this.altF & 0xFF));
      this.altA = a0; this.altF = f0;
      let tmp = this.getBC(); this.setBC(this.altBC); this.altBC = tmp;
      tmp = this.getDE(); this.setDE(this.altDE); this.altDE = tmp;
      tmp = this.getHL(); this.setHL(this.altHL); this.altHL = tmp;
      this.setPSW(this.pop16());
      this.setBC(this.pop16());
      this.setDE(this.pop16());
      this.setHL(this.pop16());
      this.iff1 = true;
      this.iff2 = true;
      this.pc = this.pop16();
    }

    tickVBlankTicks(elapsedTicks) {
      if (elapsedTicks <= 0) return;

      // Update JIFFY (&HFC9E..&HFC9F)
      const interp = this.host.interp;
      if (interp && typeof interp.getTimeTicks === 'function' && (!this.clockHz || this.clockHz >= MSX_Z80_CLOCK_HZ)) {
        const jiffy = interp.getTimeTicks() & 0xFFFF;
        this.memory[0xFC9E] = jiffy & 0xFF;
        this.memory[0xFC9F] = (jiffy >> 8) & 0xFF;
      } else {
        const jiffy = ((this.memory[0xFC9E] | (this.memory[0xFC9F] << 8)) + elapsedTicks) & 0xFFFF;
        this.memory[0xFC9E] = jiffy & 0xFF;
        this.memory[0xFC9F] = (jiffy >> 8) & 0xFF;
      }
      if (this.slotBankingActive) {
        const seg3 = this.mapperRegs[3] & 15;
        this.mapperRam[seg3 * 16384 + 0x3C9E] = this.memory[0xFC9E];
        this.mapperRam[seg3 * 16384 + 0x3C9F] = this.memory[0xFC9F];
      }

      // Decrement INTCNT (&HFCA2..&HFCA3) on every VBlank tick
      const intcnt = (this.memory[0xFCA2] | (this.memory[0xFCA3] << 8));
      const nextCnt = (intcnt - elapsedTicks) & 0xFFFF;
      this.memory[0xFCA2] = nextCnt & 0xFF;
      this.memory[0xFCA3] = (nextCnt >> 8) & 0xFF;
      if (this.slotBankingActive) {
        const seg3 = this.mapperRegs[3] & 15;
        this.mapperRam[seg3 * 16384 + 0x3CA2] = this.memory[0xFCA2];
        this.mapperRam[seg3 * 16384 + 0x3CA3] = this.memory[0xFCA3];
      }

      // Wake CPU from EI+HALT wait
      this.waitingForInterrupt = false;

      // Dispatch VBlank IRQ: Page 0 RAM &H0038 vector OR MSX BIOS KEYINT (H.KEYI -> H.TIMI)
      if (this.iff1) {
        const page0Slot = this.slotBankingActive ? (this.primarySlotReg & 3) : 0;
        const hasRamIrq = (page0Slot === 3) && this.memory[0x0038] !== 0xC9 && this.memory[0x0038] !== 0x00;
        const hasKeyi = this.memory[0xFD9A] !== 0xC9 && this.memory[0xFD9A] !== 0x00;
        const hasTimi = this.memory[0xFD9F] !== 0xC9 && this.memory[0xFD9F] !== 0x00;
        if (hasRamIrq) {
          this.iff1 = false;
          this.iff2 = false;
          this.push16(this.pc);
          this.pc = 0x0038;
        } else if (page0Slot === 0 && (hasKeyi || hasTimi)) {
          this.iff1 = false;
          this.iff2 = false;
          this.pushKeyIntFrame();
          if (hasKeyi) {
            this.push16(0x01C0); // KEYINT_AFTER_KEYI -> chains to H.TIMI
            this.pc = 0xFD9A;
          } else {
            this.push16(0x01C1); // KEYINT_RET
            this.pc = 0xFD9F;
          }
        }
      }
    }

    tickVBlank(nowMs) {
      if (!this.lastTickMs) {
        this.lastTickMs = nowMs;
        return;
      }
      const elapsedTicks = Math.floor(((nowMs - this.lastTickMs) * 60) / 1000);
      if (elapsedTicks <= 0) return;
      this.lastTickMs += (elapsedTicks * 1000) / 60;
      this.tickVBlankTicks(elapsedTicks);
    }

    async runAsync(entryAddr, argVal = 0, shouldStop = () => false, isCartBoot = false) {
      if (isCartBoot) {
        this.halted = false;
        this.waitingForKey = false;
        this.waitingForInterrupt = false;
        this.irqContextStack = [];
        this.sp = 0xF380;
        this.push16(this.returnSentinel);
        this.pc = entryAddr & 0xFFFF;
      } else {
        this.prepareCall(entryAddr, argVal);
      }
      const nowFn = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
      const waitFrame60 = (targetMs) => new Promise((r) => {
        const waitMs = targetMs - nowFn();
        if (typeof requestAnimationFrame === 'function' && (typeof document === 'undefined' || !document.hidden) && waitMs > 2 && waitMs <= 24) {
          let done = false;
          const finish = () => { if (!done) { done = true; r(); } };
          requestAnimationFrame(finish);
          setTimeout(finish, Math.ceil(waitMs) + 4);
        } else if (waitMs > 1) {
          setTimeout(r, Math.min(waitMs, 20));
        } else {
          setTimeout(r, 0);
        }
      });
      let nextFrameMs = nowFn();
      let vblankAcc = 0;
      this.lastTickMs = nextFrameMs;

      while (!this.halted && !shouldStop()) {
        const hz = this.clockHz;

        // Unlimited MAX speed mode (clockHz === 0)
        if (!hz || hz <= 0) {
          let sliceSteps = 0;
          const sliceStart = nowFn();
          while (!this.halted && !shouldStop()) {
            if (!this.step()) {
              if (this.waitingForInterrupt) {
                if (this.host.display && typeof this.host.display.flushGfx === 'function') this.host.display.flushGfx();
                await new Promise((r) => setTimeout(r, 8));
                this.tickVBlank(nowFn());
                break;
              }
              if (this.waitingForKey) {
                this.tickVBlank(nowFn());
                if (this.host.display && typeof this.host.display.flushGfx === 'function') this.host.display.flushGfx();
                await new Promise((r) => setTimeout(r, 16));
                this.waitingForKey = false;
                break;
              }
              break;
            }
            sliceSteps++;
            if (sliceSteps >= 4000) {
              const now = nowFn();
              this.tickVBlank(now);
              if (now - sliceStart > 12 || this.clockHz > 0) {
                if (this.host.display && typeof this.host.display.flushGfx === 'function') this.host.display.flushGfx();
                await new Promise((r) => setTimeout(r, 0));
                break;
              }
              sliceSteps = 0;
            }
          }
          nextFrameMs = nowFn();
          vblankAcc = 0;
          continue;
        }

        // Continuous 60Hz loop (16.67ms cadence) at ALL clocks — no 133ms slow-motion freezes!
        // Each 16.67ms slice runs (hz / 60) T-states and advances VBlank smoothly at min(1, hz / 3.58MHz).
        const isSlowMo = hz < MSX_Z80_CLOCK_HZ;
        const frameMs = 1000 / 60;
        const tBudget = Math.max(256, Math.round(hz / 60));
        const frameStartT = this.tStates;
        const wallStart = nowFn();
        let ops = 0;

        while (!this.halted && !this.waitingForInterrupt && !this.waitingForKey && !shouldStop()) {
          if (!this.step()) break;
          ops++;
          if ((this.tStates - frameStartT) >= tBudget) break;
          if ((ops & 2047) === 0 && (nowFn() - wallStart) > 14) break;
        }

        if (this.host.display && typeof this.host.display.flushGfx === 'function') {
          this.host.display.flushGfx();
        }
        if (this.halted || shouldStop()) break;

        nextFrameMs += frameMs;
        const nowAfter = nowFn();
        if (nowAfter - nextFrameMs > 60) nextFrameMs = nowAfter;
        await waitFrame60(nextFrameMs);

        if (this.waitingForKey) {
          this.waitingForKey = false;
        }
        if (!this.halted && !shouldStop()) {
          vblankAcc += isSlowMo ? (hz / MSX_Z80_CLOCK_HZ) : 1;
          if (vblankAcc >= 1) {
            const ticks = Math.floor(vblankAcc);
            vblankAcc -= ticks;
            this.tickVBlankTicks(ticks);
          }
        }
      }
      if (this.host.display && typeof this.host.display.flushGfx === 'function') {
        this.host.display.flushGfx();
      }
      return this.readUsrReturnValue();
    }
  }

  /* =========================================================================
     Lazy ZIP Reader (Central-Directory Inspection + Single-Entry Extraction)
     Only decompresses the single selected .ROM / .DSK entry in memory.
     ========================================================================= */
  class MSXZipReader {
    constructor(rawBytes) {
      this.bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
      this.view = new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength);
      this.entries = this.parseCentralDirectory();
    }

    decodeEntryName(nameBytes, isUtf8) {
      if (isUtf8) {
        return new TextDecoder('utf-8').decode(nameBytes);
      }
      try {
        return new TextDecoder('utf-8', { fatal: true }).decode(nameBytes);
      } catch (_) {}
      try {
        return new TextDecoder('shift_jis').decode(nameBytes);
      } catch (_) {}
      let out = '';
      for (let i = 0; i < nameBytes.length; i++) out += String.fromCharCode(nameBytes[i]);
      return out;
    }

    parseCentralDirectory() {
      const len = this.bytes.length;
      if (len < 22) throw new Error('ZIPファイルが小さすぎます');
      const minEocd = Math.max(0, len - 65557);
      let eocdPos = -1;
      for (let pos = len - 22; pos >= minEocd; pos--) {
        if (this.view.getUint32(pos, true) === 0x06054B50) {
          const commentLen = this.view.getUint16(pos + 20, true);
          if (pos + 22 + commentLen === len) {
            eocdPos = pos;
            break;
          }
        }
      }
      if (eocdPos < 0) throw new Error('ZIPのディレクトリ情報(EOCD)が見つかりません');

      const totalEntries = this.view.getUint16(eocdPos + 10, true);
      const cdSize = this.view.getUint32(eocdPos + 12, true);
      const cdOffset = this.view.getUint32(eocdPos + 16, true);
      if (totalEntries === 0xFFFF || cdSize === 0xFFFFFFFF || cdOffset === 0xFFFFFFFF) {
        throw new Error('ZIP64形式には対応していません');
      }
      if (cdOffset + cdSize > len) throw new Error('ZIPのディレクトリ範囲が不正です');

      const entries = [];
      let pos = cdOffset;
      for (let i = 0; i < totalEntries && pos + 46 <= cdOffset + cdSize; i++) {
        if (this.view.getUint32(pos, true) !== 0x02014B50) {
          throw new Error('ZIPエントリヘッダが破損しています');
        }
        const flags = this.view.getUint16(pos + 8, true);
        const method = this.view.getUint16(pos + 10, true);
        const compSize = this.view.getUint32(pos + 20, true);
        const uncompSize = this.view.getUint32(pos + 24, true);
        const nameLen = this.view.getUint16(pos + 28, true);
        const extraLen = this.view.getUint16(pos + 30, true);
        const commentLen = this.view.getUint16(pos + 32, true);
        const extAttr = this.view.getUint32(pos + 38, true);
        const localHeaderOffset = this.view.getUint32(pos + 42, true);

        const nameBytes = this.bytes.subarray(pos + 46, pos + 46 + nameLen);
        const rawName = this.decodeEntryName(nameBytes, (flags & 0x0800) !== 0).replace(/\\/g, '/');
        const parts = rawName.split('/');
        const baseName = parts[parts.length - 1] || rawName;
        const isDir = rawName.endsWith('/') || ((extAttr & 0x10) !== 0 && uncompSize === 0 && compSize === 0);

        entries.push({
          name: rawName,
          baseName,
          isDir,
          encrypted: (flags & 0x0001) !== 0,
          method,
          compSize,
          uncompSize,
          localHeaderOffset
        });
        pos += 46 + nameLen + extraLen + commentLen;
      }
      return entries;
    }

    listBootableEntries() {
      const result = [];
      for (const e of this.entries) {
        if (e.isDir) continue;
        if (/(^|\/)__MACOSX\//i.test(e.name)) continue;
        if (e.baseName.startsWith('._')) continue;
        const lower = e.baseName.toLowerCase();
        if (lower.endsWith('.rom')) {
          result.push({ ...e, type: 'ROM' });
        } else if (lower.endsWith('.dsk')) {
          result.push({ ...e, type: 'DSK' });
        } else if (lower.endsWith('.cas')) {
          result.push({ ...e, type: 'CAS' });
        }
      }
      return result;
    }

    listAllRegularFiles() {
      const result = [];
      for (const e of this.entries) {
        if (e.isDir) continue;
        if (/(^|\/)__MACOSX\//i.test(e.name)) continue;
        if (e.baseName.startsWith('._')) continue;
        result.push(e);
      }
      return result;
    }

    async extractEntry(entry) {
      if (!entry) throw new Error('解凍対象が指定されていません');
      if (entry.encrypted) throw new Error('暗号化(パスワード付き)ZIPには対応していません');
      const off = entry.localHeaderOffset;
      if (off + 30 > this.bytes.length || this.view.getUint32(off, true) !== 0x04034B50) {
        throw new Error(`ZIPローカルヘッダが不正です (${entry.name})`);
      }
      const lfNameLen = this.view.getUint16(off + 26, true);
      const lfExtraLen = this.view.getUint16(off + 28, true);
      const dataStart = off + 30 + lfNameLen + lfExtraLen;
      const dataEnd = dataStart + entry.compSize;
      if (dataEnd > this.bytes.length) {
        throw new Error(`ZIP圧縮データ範囲が不正です (${entry.name})`);
      }
      const compData = this.bytes.subarray(dataStart, dataEnd);

      if (entry.method === 0) {
        return new Uint8Array(compData);
      }
      if (entry.method === 8) {
        if (typeof DecompressionStream !== 'function') {
          throw new Error('このブラウザはZIP(Deflate)解凍に対応していません');
        }
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        const writePromise = writer.write(compData).then(() => writer.close());
        writePromise.catch(() => {});
        const reader = ds.readable.getReader();
        const chunks = [];
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          total += value.byteLength;
        }
        await writePromise;
        const out = new Uint8Array(total);
        let cursor = 0;
        for (const chunk of chunks) {
          out.set(chunk, cursor);
          cursor += chunk.byteLength;
        }
        return out;
      }
      throw new Error(`未対応のZIP圧縮方式です (method=${entry.method})`);
    }
  }

  /* ============================================================================
   * 6. MSXCassette: Authentic MSX .CAS Tape Image Reader / Writer / Deck
   *    Sync header (8 bytes): 1F A6 DE BA CC 13 7D 74
   *    Standard file headers (10 type bytes + 6 ASCII name bytes):
   *      - 0xD3 x 10 : Tokenized MSX-BASIC (CLOAD / RUN "CAS:")
   *      - 0xD0 x 10 : Binary machine code (BLOAD "CAS:",R)
   *      - 0xEA x 10 : ASCII text / ASCII BASIC (RUN "CAS:" / LOAD "CAS:")
   * ============================================================================ */
  const MSX_CAS_HEADER = new Uint8Array([0x1F, 0xA6, 0xDE, 0xBA, 0xCC, 0x13, 0x7D, 0x74]);

  class MSXCassette {
    constructor(bytes, name = 'TAPE.CAS') {
      this.name = String(name || 'TAPE.CAS');
      this.bytes = bytes ? new Uint8Array(bytes) : new Uint8Array(0);
      this.pos = 0;
      this._rawWriteBuf = null;
      this.blocks = this.scanBlocks();
    }

    static isCasBytes(bytes) {
      if (!bytes || bytes.length < 8) return false;
      for (let i = 0; i < 8; i++) {
        if (bytes[i] !== MSX_CAS_HEADER[i]) return false;
      }
      return true;
    }

    static matchSyncAt(bytes, off) {
      if (off < 0 || off + 8 > bytes.length) return false;
      for (let i = 0; i < 8; i++) {
        if (bytes[off + i] !== MSX_CAS_HEADER[i]) return false;
      }
      return true;
    }

    scanBlocks() {
      const blocks = [];
      const b = this.bytes;
      const offsets = [];
      // First pass: standard 8-byte-aligned MSX .CAS sync headers
      for (let i = 0; i + 8 <= b.length; i += 8) {
        if (MSXCassette.matchSyncAt(b, i)) offsets.push(i);
      }
      // Fallback: unaligned sync headers if none found on 8-byte boundaries
      if (offsets.length === 0) {
        for (let i = 0; i + 8 <= b.length; i++) {
          if (MSXCassette.matchSyncAt(b, i)) {
            offsets.push(i);
            i += 7;
          }
        }
      }
      for (let idx = 0; idx < offsets.length; idx++) {
        const hdrOff = offsets[idx];
        const dataStart = hdrOff + 8;
        const dataEnd = (idx + 1 < offsets.length) ? offsets[idx + 1] : b.length;
        blocks.push({ hdrOff, dataStart, dataEnd });
      }
      return blocks;
    }

    rewind() {
      this.pos = 0;
    }

    advanceToNextHeader() {
      for (let i = 0; i < this.blocks.length; i++) {
        const blk = this.blocks[i];
        if (blk.hdrOff >= this.pos) {
          this.pos = blk.dataStart;
          return true;
        }
      }
      return false;
    }

    readByte() {
      if (this.pos >= this.bytes.length) return -1;
      return this.bytes[this.pos++];
    }

    parseHeaderBlock(blk) {
      if (!blk) return null;
      const len = blk.dataEnd - blk.dataStart;
      if (len < 16) return null;
      const t = this.bytes[blk.dataStart];
      if (t !== 0xD3 && t !== 0xD0 && t !== 0xEA) return null;
      for (let i = 1; i < 10; i++) {
        if (this.bytes[blk.dataStart + i] !== t) return null;
      }
      let name = '';
      for (let i = 10; i < 16; i++) {
        const ch = this.bytes[blk.dataStart + i];
        name += (ch >= 0x20 && ch <= 0x7E) ? String.fromCharCode(ch) : ' ';
      }
      const kind = t === 0xD0 ? 'BINARY' : (t === 0xD3 ? 'BASIC_BIN' : 'ASCII');
      return { kind, typeByte: t, name: name.trimEnd(), rawName: name };
    }

    parseStandardFileAtBlock(blkIdx) {
      if (blkIdx < 0 || blkIdx >= this.blocks.length) return null;
      const hdr = this.parseHeaderBlock(this.blocks[blkIdx]);
      if (!hdr) return null;
      if (hdr.kind === 'ASCII') {
        // ASCII cassette files consist of 1 or more 256-byte chunks terminated by 0x1A
        const out = [];
        let endIdx = blkIdx;
        let foundEof = false;
        for (let j = blkIdx + 1; j < this.blocks.length; j++) {
          const nextHdr = this.parseHeaderBlock(this.blocks[j]);
          if (nextHdr) break;
          const b = this.blocks[j];
          endIdx = j;
          for (let p = b.dataStart; p < b.dataEnd; p++) {
            const v = this.bytes[p];
            if (v === 0x1A) { foundEof = true; break; }
            out.push(v);
          }
          if (foundEof) break;
        }
        return {
          kind: 'ASCII',
          name: hdr.name,
          rawName: hdr.rawName,
          data: new Uint8Array(out),
          nextBlockIdx: endIdx + 1
        };
      }
      // BASIC_BIN (0xD3) or BINARY (0xD0): payload is in the immediately following block
      if (blkIdx + 1 >= this.blocks.length) return null;
      const dataBlk = this.blocks[blkIdx + 1];
      const rawData = this.bytes.subarray(dataBlk.dataStart, dataBlk.dataEnd);
      if (hdr.kind === 'BINARY') {
        if (rawData.length < 6) return null;
        const startAddr = rawData[0] | (rawData[1] << 8);
        const endAddr = rawData[2] | (rawData[3] << 8);
        const execAddr = rawData[4] | (rawData[5] << 8);
        const bodyLen = ((endAddr - startAddr + 1) & 0xFFFF) || 0x10000;
        const actualBodyLen = Math.min(rawData.length - 6, bodyLen);
        // Build standard 0xFE BLOAD-compatible buffer
        const feBuf = new Uint8Array(7 + actualBodyLen);
        feBuf[0] = 0xFE;
        feBuf.set(rawData.subarray(0, 6 + actualBodyLen), 1);
        return {
          kind: 'BINARY',
          name: hdr.name,
          rawName: hdr.rawName,
          startAddr,
          endAddr,
          execAddr,
          data: feBuf,
          nextBlockIdx: blkIdx + 2
        };
      }
      // BASIC_BIN: prepend 0xFF header so detokenizeMsxBasic() decodes it directly
      const basBuf = new Uint8Array(1 + rawData.length);
      basBuf[0] = 0xFF;
      basBuf.set(rawData, 1);
      return {
        kind: 'BASIC_BIN',
        name: hdr.name,
        rawName: hdr.rawName,
        data: basBuf,
        nextBlockIdx: blkIdx + 2
      };
    }

    peekFirstFile() {
      for (let i = 0; i < this.blocks.length; i++) {
        const f = this.parseStandardFileAtBlock(i);
        if (f) return f;
      }
      return null;
    }

    readNextStandardFile(filterName = '', expectedKind = null, onSkip = null) {
      const want = String(filterName || '').trim().toUpperCase().slice(0, 6);
      const searchFrom = (startPos) => {
        for (let i = 0; i < this.blocks.length; i++) {
          if (this.blocks[i].hdrOff < startPos) continue;
          const file = this.parseStandardFileAtBlock(i);
          if (!file) continue;
          const kindOk = !expectedKind || (Array.isArray(expectedKind) ? expectedKind.includes(file.kind) : file.kind === expectedKind);
          const nameOk = !want || file.name.toUpperCase().startsWith(want);
          if (kindOk && nameOk) {
            this.pos = (file.nextBlockIdx < this.blocks.length)
              ? this.blocks[file.nextBlockIdx].hdrOff
              : this.bytes.length;
            return file;
          }
          if (typeof onSkip === 'function') onSkip(file);
        }
        return null;
      };
      let found = searchFrom(this.pos);
      if (!found && this.pos > 0) {
        // Auto-rewind once if tape head was past the target (convenient virtual tape deck behavior)
        this.rewind();
        found = searchFrom(0);
      }
      return found;
    }

    appendBlock(dataBytes) {
      const padBase = (this.bytes.length + 7) & ~7;
      const newLen = padBase + 8 + dataBytes.length;
      const alignedLen = (newLen + 7) & ~7;
      const next = new Uint8Array(alignedLen);
      next.set(this.bytes, 0);
      next.set(MSX_CAS_HEADER, padBase);
      next.set(dataBytes, padBase + 8);
      this.bytes = next;
      this.blocks = this.scanBlocks();
      this.pos = this.bytes.length;
    }

    writeStandardFile(kind, rawName, payloadBytes) {
      const typeByte = kind === 'BINARY' ? 0xD0 : (kind === 'BASIC_BIN' ? 0xD3 : 0xEA);
      const name6 = String(rawName || 'NONAME').toUpperCase().slice(0, 6).padEnd(6, ' ');
      const hdr = new Uint8Array(16);
      hdr.fill(typeByte, 0, 10);
      for (let i = 0; i < 6; i++) hdr[10 + i] = name6.charCodeAt(i) & 0x7F;
      this.appendBlock(hdr);
      if (kind === 'ASCII') {
        const src = payloadBytes instanceof Uint8Array ? payloadBytes : new TextEncoder().encode(String(payloadBytes || ''));
        const withEof = new Uint8Array(src.length + 1);
        withEof.set(src, 0);
        withEof[src.length] = 0x1A;
        for (let off = 0; off < withEof.length; off += 256) {
          const chunk = new Uint8Array(256);
          chunk.fill(0x1A);
          chunk.set(withEof.subarray(off, Math.min(off + 256, withEof.length)), 0);
          this.appendBlock(chunk);
        }
      } else {
        this.appendBlock(payloadBytes instanceof Uint8Array ? payloadBytes : new Uint8Array(payloadBytes));
      }
    }

    beginRawWriteBlock() {
      this._rawWriteBuf = [];
    }

    writeRawByte(b) {
      if (!this._rawWriteBuf) this._rawWriteBuf = [];
      this._rawWriteBuf.push(b & 0xFF);
    }

    endRawWriteBlock() {
      if (this._rawWriteBuf) {
        this.appendBlock(new Uint8Array(this._rawWriteBuf));
        this._rawWriteBuf = null;
      }
    }
  }

  const MSX_BUILTIN_CR3_B64 = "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";

  const MSX_BUILTIN_CR3COM_B64 = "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";

  const MSX_BUILTIN_SPC3COM_B64 = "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MqVOPggypk4+CDKnTj4IMqhOPggyqU4+CDKqTj4IMqtOPggyrE4+CDKtTj4IMq5OPggyr04+AjKwTj4CMrFOPggysk4+CDKzTj4IMrROPggytU4+CDK2Tj4IMrdOPggyuE4+CDK5Tj4IMrpOPggyu04+CDK8Tj4IMr1OPgIyvk4+CDK/Tj4IMsBOPggywU4+CDLCTj4IMsNOPggyxE4+CDLFTj4IMsZOPggyx04+CDLITj4IMslOPggyyk4+CDLLTj4CMsxOPggyzU4+CDLOTj4IMs9OPggy0E4+CDLRTj4IMtJOPggy004+CDLUTj4IMtVOPggy1k4+CDLXTj4IMthOPggy2U4+CDLaTj4IMttOPggy3E4+CDLdTj4IMt5OPggy304+CDLgTj4IMuFOPggy4k4+CDLjTj4IMuROPggy5U4+CDLmTj4IMudOPggy6E4+CDLpTj4IMupOPggy604+CDLsTj4IMu1OPggy7k4+CDLvTj4IMvBOPggy8U4+CDLyTj4CMvNOPggy9E4+CDL1Tj4IMvZOPggy904+CDL4Tj4IMvlOPggy+k4+CDL7Tj4IMvxOPggy/U4+CDL+Tj4IMv9OPggyAE8+AjIBTz4IMgJPPggyA08+CTIETz4IMgVPPggyBk8+CDIHTz4IMghPPggyCU8+CDIKTz4IMgtPPggyDE8+CDINTz4IMg5PPgIyD08+CDIQTz4IMhFPPggyEk8+CTITTz4JMhRPPggyFU8+CDIWTz4IMhdPPggyGE8+CDIZTz4IMhpPPggyG08+AjIcTz4CMh1PPggyHk8+ATIfTz4IMiBPPggyIU8+CTIiTz4JMiNPPgkyJE8+CDIlTz4IMiZPPggyJ08+AjIoTz4CMilPPgIyKk8+CDIrTz4BMixPPgEyLU8+ATIuTz4BMi9PPggyME8+CDIxTz4IMjJPPggyM08+CDI0Tz4IMjVPPggyNk8+CDI3Tz4BMjhPPgEyOU8+ATI6T80cJ811KMHJxSHEAOUhO0/lIXdO5c2fL9HR0SHEAOUh/0/lIXdO5c2fL9HR0SHEAOUhw1DlIXdO5c2fL9HR0SHEAOUhh1HlIXdO5c2fL9HR0SHEAOUhS1LlIXdO5c2fL9HR0SHEAOUhD1PlIXdO5c2fL9HR0T4AMtNTKtNTJgARPP8ZfBfScygq01MmABGzTRk2ASrTUyYAEXdOGW59/gjC/Ccq01MmABE7Txk2AirTUyYAEf9PGTYEKtNTJgARw1AZNg0q01MmABGHURk2CirTUyYAEUtSGTYHKtNTJgARD1MZNg7DbCgq01MmABF3Thluff4CwjAoKtNTJgARO08ZNgsq01MmABH/Txk2DirTUyYAEUtSGTYNw2woKtNTJgARd04Zbn3+CcJsKCrTUyYAEcNQGTYOKtNTJgARS1IZNg4q01MmABH/Txk2CirTUyYAEYdRGTYFIdNTNMOOJ8HJxRGzS+sisUsqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgQqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgQqsUsjIrFLKzYBKrFLIyKxSys2ASqxSyMisUsrNgEqsUsjIrFLKzYBKrFLIyKxSys2ASqxSyMisUsrNgQqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgQqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgQqsUsjIrFLKzYDKrFLIyKxSys2AyqxSyMisUsrNgMqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgQqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgQqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgQqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgMqsUsjIrFLKzYDKrFLIyKxSys2AyqxSyMisUsrNgQqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgQqsUsjIrFLKzYEKrFLIyKxSys2ASqxSyMisUsrNgEqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgQ+LTLTUyrTUyYAEbv/GXwX0mQqKtNTJgARs0sZNgMh01M0w0QqKrFLERgAGSKxSyqxSyMisUsrNgQqsUsjIrFLKzYEKrFLIyKxSys2BCqxSyMisUsrNgEqsUsjIrFLKzYBPkoy01Mq01MmABGZ/xl8F9LFKirTUyYAEbNLGTYDIdNTNMOlKiqxSxEdABkisUsqsUsjIrFLKzYEKrFLIyKxSys2ASqxSyMisUsrNgEqsUsjIrFLKzYEPmsy01Mq01MmABF6/xl8F9IcKyrTUyYAEbNLGTYDIdNTNMP8KiqxSxEbABkisUsqsUsjIrFLKzYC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";

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { MSXR800, MSXCartridge, MSXDiskImage, MSXZipReader, MSXCassette, MSX_KEY_MATRIX, MSX_Z80_CLOCK_HZ, MSX_BUILTIN_CR3_B64, MSX_BUILTIN_CR3COM_B64, MSX_BUILTIN_SPC3COM_B64 };
  }
  if (root) {
    root.MSXR800 = MSXR800;
    root.MSXCartridge = MSXCartridge;
    root.MSXDiskImage = MSXDiskImage;
    root.MSXZipReader = MSXZipReader;
    root.MSXCassette = MSXCassette;
    root.MSX_Z80_CLOCK_HZ = MSX_Z80_CLOCK_HZ;
    root.MSX_BUILTIN_CR3_B64 = MSX_BUILTIN_CR3_B64;
    root.MSX_BUILTIN_CR3COM_B64 = MSX_BUILTIN_CR3COM_B64;
    root.MSX_BUILTIN_SPC3COM_B64 = MSX_BUILTIN_SPC3COM_B64;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
