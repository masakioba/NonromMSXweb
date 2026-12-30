/* ============================================================================
 * MSX-DOS 2 Built-in Virtual OS Module (msx_dos2.js)
 * Ported & unified from msxdos2vm.html for msx2_basic.html + msx_r800.js.
 *
 * Provides:
 *   - MSXDos2VFS   : Unified 3-drive filesystem (A:/B: mounted FAT12 .DSK/.ZIP,
 *                    C: persistent IndexedDB "MSXDOS_DiskA_DB" with subdirs)
 *   - MSXDos2Kernel: Full CP/M + MSX-DOS 1 FCB (00h-30h), MSX-DOS 2 Handle/Path/
 *                    Env (40h-70h), EXTBIO (FFCAh) + 256KB Memory Mapper routines
 *                    (supports BDS C, M80, Z80ASM, ZSM, MSX-C 1.2, and MSX2 games
 *                    such as SPC2.COM via MSXR800 BIOS/VDP/PSG integration)
 *   - MSXDos2Shell : COMMAND2-compatible shell (DIR, CD, MD, RD, COPY, COPY CON,
 *                    DEL, REN, TYPE, DUMP, CR0D0A, IHEX2COM, SET, BAT, BASIC/EXIT)
 * ============================================================================ */
(function (globalScope) {
  'use strict';

  /* --------------------------------------------------------------------------
   * 1. MSXDos2VFS: Unified 3-Drive Virtual Filesystem (A:, B:, C:)
   * -------------------------------------------------------------------------- */
  class MSXDos2VFS {
    constructor(opts = {}) {
      this.getCpu = opts.getCpu || (() => null);
      this.getBasicStorage = opts.getBasicStorage || (() => null);
      this.onFilesChanged = opts.onFilesChanged || (() => {});
      this.cFiles = new Map(); // fullPath ("/FOO.COM", "/SUB/BAR.C") -> record
      this.floppyOverlays = [new Map(), new Map()]; // in-memory write/delete overlay for A:/B:
      this.floppyRefs = [null, null];
      this.db = null;
      this.currentDrive = 'C'; // 'A' | 'B' | 'C'
      this.cwd = { A: '/', B: '/', C: '/' };
      this.initialized = false;
    }

    async init() {
      await this.openIndexedDB();
      await this.loadAllFromC();
      await this.syncFromBasicStorage();
      this.initialized = true;
    }

    openIndexedDB() {
      return new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') { resolve(); return; }
        try {
          const req = indexedDB.open('MSXDOS_DiskA_DB', 1);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains('files')) {
              db.createObjectStore('files', { keyPath: 'name' });
            }
          };
          req.onsuccess = (e) => { this.db = e.target.result; resolve(); };
          req.onerror = () => resolve();
        } catch (_) { resolve(); }
      });
    }

    async loadAllFromC() {
      if (!this.db) return;
      return new Promise((resolve) => {
        try {
          const tx = this.db.transaction('files', 'readonly');
          const req = tx.objectStore('files').getAll();
          req.onsuccess = () => {
            for (const rec of (req.result || [])) {
              let fullPath = String(rec.name || '');
              if (!fullPath) continue;
              let isDir = !!rec.isDir;
              let dir = '/';
              let fileName = fullPath;
              if (!fullPath.startsWith('/')) {
                fullPath = '/' + fullPath.toUpperCase();
                fileName = fullPath.slice(1);
                dir = '/';
              } else {
                const parts = fullPath.split('/').filter(Boolean).map((p) => p.toUpperCase());
                if (!parts.length) continue;
                fullPath = '/' + parts.join('/');
                fileName = parts[parts.length - 1];
                dir = parts.length === 1 ? '/' : '/' + parts.slice(0, -1).join('/');
              }
              const bytes = rec.data instanceof Uint8Array
                ? rec.data
                : (rec.data ? new Uint8Array(rec.data) : new Uint8Array(0));
              this.cFiles.set(fullPath, {
                fullPath,
                name: fileName,
                dir,
                displayName: fileName,
                data: bytes,
                isDir,
                modifiedAt: Number.isFinite(rec.modifiedAt) ? rec.modifiedAt : null
              });
            }
            resolve();
          };
          req.onerror = () => resolve();
        } catch (_) { resolve(); }
      });
    }

    async syncFromBasicStorage() {
      const store = this.getBasicStorage();
      if (!store) return;
      try {
        const records = store.files instanceof Map
          ? Array.from(store.files.values())
          : (typeof store.list === 'function' ? await store.list() : []);
        for (const item of (records || [])) {
          const upper = String(item.name || '').toUpperCase().trim();
          if (!upper) continue;
          const fullPath = '/' + upper;
          const rawBytes = item.data || item.bytes;
          if (!this.cFiles.has(fullPath) && rawBytes) {
            const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes);
            this.cFiles.set(fullPath, {
              fullPath,
              name: upper,
              dir: '/',
              displayName: upper,
              data: bytes,
              isDir: false,
              modifiedAt: item.updatedAt || null
            });
          }
        }
      } catch (_) {}
    }

    getFloppyDisk(driveLetter) {
      const cpu = this.getCpu();
      if (!cpu) return null;
      const idx = driveLetter === 'A' ? 0 : (driveLetter === 'B' ? 1 : -1);
      if (idx < 0) return null;
      const dsk = cpu.getDisk ? cpu.getDisk(idx) : null;
      if (this.floppyRefs[idx] !== dsk) {
        this.floppyRefs[idx] = dsk;
        this.floppyOverlays[idx].clear();
        this.cwd[driveLetter] = '/';
      }
      return dsk;
    }

    isDriveReady(driveLetter) {
      const d = String(driveLetter || this.currentDrive).toUpperCase();
      if (d === 'C') return true;
      if (d === 'A' || d === 'B') return !!this.getFloppyDisk(d);
      return false;
    }

    driveNumToLetter(num) {
      const n = num & 0x7F;
      if (n === 0) return this.currentDrive;
      if (n === 1) return 'A';
      if (n === 2) return 'B';
      if (n === 3) return 'C';
      return null;
    }

    driveLetterToNum(letter) {
      const d = String(letter || this.currentDrive).toUpperCase();
      if (d === 'A') return 1;
      if (d === 'B') return 2;
      if (d === 'C') return 3;
      return 0;
    }

    getCurrentDir(drive = this.currentDrive) {
      const d = String(drive || this.currentDrive).toUpperCase();
      return this.cwd[d] || '/';
    }

    setCurrentDir(drive, dirPath) {
      const d = String(drive || this.currentDrive).toUpperCase();
      this.cwd[d] = this.resolvePath('/', dirPath);
    }

    resolvePath(current, target) {
      let clean = (target || '').replace(/\\/g, '/').trim().toUpperCase();
      let full = clean.startsWith('/') ? clean : ((current === '/' ? '/' : current + '/') + clean);
      const parts = full.split('/').filter((p) => p.length > 0);
      const resolved = [];
      for (const p of parts) {
        if (p === '.') continue;
        if (p === '..') {
          if (resolved.length > 0) resolved.pop();
        } else {
          resolved.push(p);
        }
      }
      return '/' + resolved.join('/');
    }

    parseDriveAndPath(raw) {
      const trimmed = String(raw || '').trim();
      const m = /^([A-Za-z]):(.*)$/.exec(trimmed);
      let drive = this.currentDrive;
      let rest = trimmed;
      if (m) {
        drive = m[1].toUpperCase();
        rest = m[2];
        if (drive !== 'A' && drive !== 'B' && drive !== 'C') return null;
      }
      if (!this.isDriveReady(drive)) return null;
      const base = this.getCurrentDir(drive);
      const path = this.resolvePath(base, rest);
      return { drive, path };
    }

    getFloppyEntries(driveLetter) {
      const idx = driveLetter === 'A' ? 0 : 1;
      const dsk = this.getFloppyDisk(driveLetter);
      if (!dsk) return [];
      const overlay = this.floppyOverlays[idx];
      const map = new Map();
      const fatList = typeof dsk.listFiles === 'function' ? dsk.listFiles() : [];
      for (const f of fatList) {
        const upper = f.name.toUpperCase();
        const fullPath = '/' + upper;
        const data = typeof dsk.readFile === 'function' ? (dsk.readFile(upper) || new Uint8Array(0)) : new Uint8Array(0);
        map.set(fullPath, {
          fullPath,
          name: upper,
          dir: '/',
          displayName: upper,
          data,
          isDir: false,
          modifiedAt: null
        });
      }
      for (const [k, rec] of overlay.entries()) {
        if (rec === null) map.delete(k);
        else map.set(k, rec);
      }
      return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
    }

    getEntry(drive, fullPath) {
      const d = String(drive || this.currentDrive).toUpperCase();
      const norm = this.resolvePath('/', fullPath);
      if (d === 'C') return this.cFiles.get(norm) || null;
      if (d === 'A' || d === 'B') {
        const idx = d === 'A' ? 0 : 1;
        const dsk = this.getFloppyDisk(d);
        if (!dsk) return null;
        const overlay = this.floppyOverlays[idx];
        if (overlay.has(norm)) return overlay.get(norm); // may be null if deleted
        if (norm.lastIndexOf('/') > 0) return null; // FAT12 floppy root only
        const name = norm.slice(1);
        if (!name) return null;
        const data = typeof dsk.readFile === 'function' ? dsk.readFile(name) : null;
        if (!data) return null;
        return { fullPath: norm, name, dir: '/', displayName: name, data, isDir: false, modifiedAt: null };
      }
      return null;
    }

    getEntriesInDir(drive, dir) {
      const d = String(drive || this.currentDrive).toUpperCase();
      const norm = this.resolvePath('/', dir);
      if (d === 'A' || d === 'B') {
        if (norm !== '/') return [];
        return this.getFloppyEntries(d);
      }
      const result = [];
      for (const [, item] of this.cFiles) {
        if (item.dir === norm) result.push(item);
      }
      result.sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      return result;
    }

    async createDir(drive, fullPath) {
      const d = String(drive || this.currentDrive).toUpperCase();
      const norm = this.resolvePath('/', fullPath);
      if (norm === '/' || d !== 'C') return false;
      const parts = norm.split('/').filter(Boolean);
      const dirName = parts[parts.length - 1];
      const parentDir = parts.length === 1 ? '/' : '/' + parts.slice(0, -1).join('/');
      const record = {
        fullPath: norm,
        name: dirName,
        dir: parentDir,
        displayName: dirName,
        data: new Uint8Array(0),
        isDir: true,
        modifiedAt: Date.now()
      };
      this.cFiles.set(norm, record);
      if (this.db) {
        try {
          const tx = this.db.transaction('files', 'readwrite');
          tx.objectStore('files').put({ name: norm, data: record.data, isDir: true, modifiedAt: record.modifiedAt });
        } catch (_) {}
      }
      this.onFilesChanged();
      return true;
    }

    async putFileInDir(drive, dir, rawName, data, modifiedAt = Date.now()) {
      const d = String(drive || this.currentDrive).toUpperCase();
      const normDir = this.resolvePath('/', dir);
      const fileName = String(rawName || '').toUpperCase().trim();
      const fullPath = (normDir === '/' ? '/' : normDir + '/') + fileName;

      let bytes;
      if (data instanceof Uint8Array) {
        bytes = data;
      } else {
        const str = typeof data === 'string' ? data : '';
        const encoded = new TextEncoder().encode(str);
        if (encoded.length === 0 || encoded[encoded.length - 1] !== 0x1A) {
          bytes = new Uint8Array(encoded.length + 1);
          bytes.set(encoded, 0);
          bytes[encoded.length] = 0x1A;
        } else {
          bytes = encoded;
        }
      }

      const record = {
        fullPath,
        name: fileName,
        dir: normDir,
        displayName: fileName,
        data: bytes,
        isDir: false,
        modifiedAt: Number.isFinite(modifiedAt) && modifiedAt >= 0 ? modifiedAt : Date.now()
      };

      if (d === 'A' || d === 'B') {
        const idx = d === 'A' ? 0 : 1;
        if (!this.getFloppyDisk(d)) return false;
        this.floppyOverlays[idx].set(fullPath, record);
        this.onFilesChanged();
        return true;
      }

      this.cFiles.set(fullPath, record);
      if (this.db) {
        try {
          const tx = this.db.transaction('files', 'readwrite');
          tx.objectStore('files').put({ name: fullPath, data: bytes, isDir: false, modifiedAt: record.modifiedAt });
        } catch (_) {}
      }
      // Keep msx2_basic.html root C: storage in sync for root-level files
      if (normDir === '/') {
        const store = this.getBasicStorage();
        if (store && typeof store.save === 'function') {
          try { await store.save(fileName, bytes); } catch (_) {}
        }
      }
      this.onFilesChanged();
      return true;
    }

    async deleteEntry(drive, fullPath) {
      const d = String(drive || this.currentDrive).toUpperCase();
      const norm = this.resolvePath('/', fullPath);
      if (d === 'A' || d === 'B') {
        const idx = d === 'A' ? 0 : 1;
        if (!this.getEntry(d, norm)) return false;
        this.floppyOverlays[idx].set(norm, null);
        this.onFilesChanged();
        return true;
      }
      const item = this.cFiles.get(norm);
      if (!item) return false;
      this.cFiles.delete(norm);
      if (this.db) {
        try {
          const tx = this.db.transaction('files', 'readwrite');
          tx.objectStore('files').delete(norm);
        } catch (_) {}
      }
      if (!item.isDir && item.dir === '/') {
        const store = this.getBasicStorage();
        if (store && typeof store.remove === 'function') {
          try { await store.remove(item.name); } catch (_) {}
        }
      }
      this.onFilesChanged();
      return true;
    }

    findInDir(drive, dir, fcbKey) {
      const d = String(drive || this.currentDrive).toUpperCase();
      const norm = this.resolvePath('/', dir);
      const entries = this.getEntriesInDir(d, norm);
      for (const item of entries) {
        if (!item.isDir && this.toFcbKey(item.name) === fcbKey) return item;
      }
      if (norm !== '/') {
        for (const item of this.getEntriesInDir(d, '/')) {
          if (!item.isDir && this.toFcbKey(item.name) === fcbKey) return item;
        }
      }
      return null;
    }

    toFcbKey(raw) {
      const clean = (raw || '').toUpperCase().trim();
      const dotIdx = clean.indexOf('.');
      const p0 = dotIdx >= 0 ? clean.slice(0, dotIdx) : clean;
      const p1 = dotIdx >= 0 ? clean.slice(dotIdx + 1) : '';
      return p0.padEnd(8, ' ').slice(0, 8) + p1.padEnd(3, ' ').slice(0, 3);
    }

    toFcbMask(pat) {
      const clean = (pat || '').toUpperCase().trim();
      if (!clean || clean === '*.*' || clean === '*') return '???????????';
      const dotIdx = clean.indexOf('.');
      const namePart = dotIdx >= 0 ? clean.slice(0, dotIdx) : clean;
      const extPart = dotIdx >= 0 ? clean.slice(dotIdx + 1) : '';
      let n = '';
      for (let i = 0; i < namePart.length && n.length < 8; i++) {
        if (namePart[i] === '*') { while (n.length < 8) n += '?'; break; }
        n += namePart[i];
      }
      while (n.length < 8) n += ' ';
      let e = '';
      for (let i = 0; i < extPart.length && e.length < 3; i++) {
        if (extPart[i] === '*') { while (e.length < 3) e += '?'; break; }
        e += extPart[i];
      }
      while (e.length < 3) e += ' ';
      return n.slice(0, 8) + e.slice(0, 3);
    }

    matchFcb(mask, key) {
      if (!mask || !key || mask.length !== 11 || key.length !== 11) return false;
      for (let i = 0; i < 11; i++) {
        if (mask[i] !== '?' && mask[i] !== key[i]) return false;
      }
      return true;
    }
  }

  /* --------------------------------------------------------------------------
   * 2. MSXDos2Kernel: CP/M + MSX-DOS 1 + MSX-DOS 2 + Mapper Support for MSXR800
   * -------------------------------------------------------------------------- */
  class MSXDos2Kernel {
    constructor(vfs, terminal) {
      this.vfs = vfs;
      this.term = terminal;
      this.dta = 0x0080;
      this.warmBootEntry = 0xF203;
      this.mapperTable = 0xFBC0;
      this.mapperJumps = 0xFBE0;
      this.mapperAllocated = new Uint8Array(16);
      this.mapperCallFrames = [];
      this.secondarySlots = 0;

      // Persistent across .COM executions (just like MSX-DOS 2)
      this.dos2Environment = new Map();
      this.dosClockOffset = 0;
      this.dosVerify = false;

      // Per-execution runtime state
      this.openWriteBuffers = new Map();
      this.dosInput = [];
      this.dosWaiting = null;
      this.dosLineBuffer = 0;
      this.dosLineText = '';
      this.dosResumeLine = false;
      this.dosSearch = [];
      this.dos2Handles = new Map();
      this.dos2DeviceModes = new Map();
      this.dos2LastError = 0;
      this.dos2Searches = new Map();
      this.dos2FibPaths = new Map();
      this.dos2DiskCheck = 0;
      this.dos2Redirection = 0;
      this.dos2WholePath = null;
      this.dos2AbortVector = 0;
      this.dos2DiskErrorVector = 0;
      this.onPromptChange = null;
    }

    setEnvironment(name, value) {
      if (!/^[A-Z0-9_]+$/.test(name) || name.length >= 255) return 0xC0;
      if (value.length >= 255) return 0xBF;
      if (value) this.dos2Environment.set(name, value);
      else this.dos2Environment.delete(name);
      return 0;
    }

    prepareCom(cpu, comBytes, rawTail, arg1, arg2) {
      // Reset per-execution DOS state
      this.openWriteBuffers.clear();
      this.dosInput.length = 0;
      this.dosWaiting = null;
      this.dosLineBuffer = 0;
      this.dosLineText = '';
      this.dosResumeLine = false;
      this.dosSearch = [];
      this.dos2Handles.clear();
      this.dos2DeviceModes.clear();
      this.dos2LastError = 0;
      this.dos2Searches.clear();
      this.dos2FibPaths.clear();
      this.dos2WholePath = null;
      this.mapperCallFrames = [];
      this.secondarySlots = 0;
      this.dta = 0x0080;

      // Configure MSXR800 for 64KB TPA + 256KB Mapper RAM + MSX2 BIOS access via CALSLT
      if (cpu.host && cpu.host.interp) {
        cpu.host.interp.stopRequested = false;
        if (cpu.host.interp.keyQueue) cpu.host.interp.keyQueue.length = 0;
      }
      cpu.reset();
      cpu.cartridge = null;
      cpu.slotBankingActive = true;
      cpu.msxDosActive = true;
      cpu.primarySlotReg = 0xFF; // All 4 pages = Slot 3 (RAM Mapper)
      cpu.mapperRegs = [0, 1, 2, 3];
      cpu.mapperRam.fill(0);
      this.mapperAllocated.fill(0);
      this.mapperAllocated.set([1, 1, 1, 1]);

      // Clear TPA (0x0000..0xF37F) cleanly while setting MSX system work area
      cpu.memory.fill(0, 0x0000, 0xF380);
      this.warmBootEntry = 0xF203;
      cpu.memory[0x0000] = 0xC3;
      cpu.memory[0x0001] = this.warmBootEntry & 0xFF;
      cpu.memory[0x0002] = (this.warmBootEntry >> 8) & 0xFF;
      cpu.memory[0x0004] = Math.max(0, this.vfs.driveLetterToNum(this.vfs.currentDrive) - 1);
      cpu.memory[0x0005] = 0xC3; // JP F000H (TPA top = 0xF000)
      cpu.memory[0x0006] = 0x00;
      cpu.memory[0x0007] = 0xF0;
      cpu.memory[0xF000] = 0xD7; // RST 10H placeholder
      cpu.memory[0xF001] = 0xC9; // RET

      // Standard MSX-DOS 2 RAM slot table (all 4 pages = Slot 3 RAM in DOS mode!)
      cpu.memory[0xF341] = 0x03; // RAMAD0 (Page 0 RAM slot)
      cpu.memory[0xF342] = 0x03; // RAMAD1 (Page 1 RAM slot)
      cpu.memory[0xF343] = 0x03; // RAMAD2 (Page 2 RAM slot)
      cpu.memory[0xF344] = 0x03; // RAMAD3 (Page 3 RAM slot)
      cpu.memory[0xF348] = 0x02; // MASTERS (Disk-ROM slot)

      // Standard MSX2 work area for both DOS tools & MSX graphical games (e.g. SPC2.COM)
      cpu.memory[0xF3B0] = 80;   // LINLEN
      cpu.memory[0xF3B1] = 24;   // CRTCNT
      cpu.memory[0xF3DC] = 1;    // CSRY
      cpu.memory[0xF3DD] = 1;    // CSRX
      cpu.memory[0xF3DE] = 0;    // CNSDFG
      cpu.memory[0xF3E9] = 15;   // FORCLR
      cpu.memory[0xF3EA] = 1;    // BAKCLR
      cpu.memory[0xF3EB] = 1;    // BDRCLR
      cpu.memory[0xF3F2] = 15;   // ATRBYT
      cpu.memory[0xFAF5] = 0;    // DPPAGE
      cpu.memory[0xFAF6] = 0;    // ACPAGE
      cpu.memory[0xFAF8] = 0x81; // EXBRSA (Sub-ROM slot)
      cpu.memory[0xF91F] = 0x00; // CGPNT slot = Main-ROM
      cpu.memory[0xF920] = 0xBF; cpu.memory[0xF921] = 0x1B; // CGPNT = &H1BBF
      cpu.memory[0xFCC1] = 0x00; // EXPTBL[0] = Slot 0 Main-ROM (unexpanded, matches MSX-DOS 2)
      cpu.memory[0xFCC2] = 0x00; // EXPTBL[1]
      cpu.memory[0xFCC3] = 0x00; // EXPTBL[2]
      cpu.memory[0xFCC4] = 0x00; // EXPTBL[3]
      cpu.memory[0xFD9A] = 0xC9; // H.KEYI
      cpu.memory[0xFD9F] = 0xC9; // H.TIMI

      // MSX-DOS 2 Extended BIOS & Mapper Support Table (required by MSX-C 1.2)
      cpu.memory[0xFB20] |= 1; // HOKVLD bit 0: Extended BIOS present
      cpu.memory[0xFFCA] = 0xC9; // EXTBIO entry (intercepted in beforeStep)
      cpu.memory[this.mapperTable] = 0x03;     // Primary mapper slot ID
      cpu.memory[this.mapperTable + 1] = 16;   // Total 16KB segments (256KB)
      cpu.memory[this.mapperTable + 2] = 12;   // Free segments
      cpu.memory[this.mapperTable + 3] = 4;    // System segments
      cpu.memory[this.mapperTable + 4] = 0;    // User allocated
      cpu.memory[this.mapperTable + 8] = 0;    // End of table
      for (let i = 0; i < 16; i++) {
        const a = this.mapperJumps + i * 3;
        // Emit "JP a" so programs that LDIR-copy the 48-byte jump table (like MSX-C 1.2) jump right back into beforeStep!
        cpu.memory[a] = 0xC3;
        cpu.memory[a + 1] = a & 0xFF;
        cpu.memory[a + 2] = (a >> 8) & 0xFF;
      }

      // Sync Main-ROM 8x8 font into Slot 0 biosRom
      cpu.syncFontToBiosRom();

      // Load .COM image at 0x0100
      const maxLen = Math.min(comBytes.length, 0xEE00);
      for (let i = 0; i < maxLen; i++) cpu.memory[0x0100 + i] = comBytes[i];

      // Setup FCB1 (0x005C), FCB2 (0x006C), and command tail (0x0080)
      this.setupCommandLine(cpu, rawTail, arg1, arg2);

      // Sync initial 64KB RAM into mapper segments 0..3
      cpu.syncMemoryToMapperRam();

      // Start execution at 0x0100 with SP=0xF000 and return address 0x0000
      cpu.sp = 0xF000;
      cpu.push16(0x0000);
      cpu.pc = 0x0100;
      cpu.iff1 = true;
      cpu.iff2 = true;
      cpu.im = 1;
      cpu.halted = false;
      cpu.waitingForKey = false;
      cpu.waitingForInterrupt = false;
      cpu.dos2Hook = this;
    }

    setupCommandLine(cpu, rawTail, arg1, arg2) {
      for (let i = 0x005C; i < 0x0080; i++) cpu.memory[i] = 0x00;
      this.writeFcb16(cpu, 0x005C, arg1 || '');
      this.writeFcb16(cpu, 0x006C, arg2 || '');
      const trimmed = (rawTail || '').trim();
      if (trimmed.length > 0) {
        const tail = ' ' + trimmed;
        const len = Math.min(tail.length, 126);
        cpu.memory[0x0080] = len & 0xFF;
        for (let i = 0; i < len; i++) cpu.memory[0x0081 + i] = tail.charCodeAt(i) & 0xFF;
        cpu.memory[0x0081 + len] = 0x0D;
      } else {
        cpu.memory[0x0080] = 0;
        cpu.memory[0x0081] = 0x0D;
      }
      this.dta = 0x0080;
    }

    writeFcb16(cpu, addr, arg) {
      if (!arg) {
        cpu.memory[addr] = 0;
        for (let i = 1; i <= 11; i++) cpu.memory[addr + i] = 0x20;
        return;
      }
      const upper = arg.toUpperCase().trim();
      let drive = 0;
      let namePart = upper;
      if (upper.length >= 2 && upper[1] === ':') {
        drive = upper.charCodeAt(0) - 64;
        namePart = upper.slice(2);
      }
      // Strip leading path if present for legacy FCB
      const slash = Math.max(namePart.lastIndexOf('/'), namePart.lastIndexOf('\\'));
      if (slash >= 0) namePart = namePart.slice(slash + 1);
      cpu.memory[addr] = drive;
      const dotIdx = namePart.indexOf('.');
      const fName = (dotIdx >= 0 ? namePart.slice(0, dotIdx) : namePart).padEnd(8, ' ').slice(0, 8);
      const fExt = (dotIdx >= 0 ? namePart.slice(dotIdx + 1) : '').padEnd(3, ' ').slice(0, 3);
      for (let i = 0; i < 8; i++) cpu.memory[addr + 1 + i] = fName.charCodeAt(i);
      for (let i = 0; i < 3; i++) cpu.memory[addr + 9 + i] = fExt.charCodeAt(i);
    }

    refreshMapperTable(cpu) {
      let used = 0;
      for (let i = 0; i < 16; i++) if (this.mapperAllocated[i]) used++;
      const free = 16 - used;
      cpu.memory[this.mapperTable + 2] = free;
      cpu.memory[this.mapperTable + 3] = 4;
      cpu.memory[this.mapperTable + 4] = Math.max(0, 12 - free);
    }

    handleExtendedBIOS(cpu) {
      if (cpu.d === 4 && (cpu.e === 1 || cpu.e === 2)) {
        this.refreshMapperTable(cpu);
        if (cpu.e === 1) {
          cpu.a = 3;
          cpu.setHL(this.mapperTable);
        } else {
          cpu.a = 16;
          cpu.b = 3;
          cpu.c = cpu.memory[this.mapperTable + 2];
          cpu.setHL(this.mapperJumps);
        }
      }
      cpu.pc = cpu.pop16();
    }

    handleMapperSupport(cpu, index) {
      const page = (index === 6 || index === 7) ? ((cpu.h >>> 6) & 3) : (index >= 8 ? ((index - 8) >> 1) : 0);
      const isGet = index === 7 || (index >= 8 && (index & 1));
      if (index === 0) { // ALL_SEG
        let seg = -1;
        for (let i = 0; i < 16; i++) { if (!this.mapperAllocated[i]) { seg = i; break; } }
        if (seg < 0) cpu.flags.cy = 1;
        else {
          this.mapperAllocated[seg] = (cpu.a === 1) ? 2 : 1;
          cpu.a = seg;
          cpu.flags.cy = 0;
          this.refreshMapperTable(cpu);
        }
        cpu.b = 0;
      } else if (index === 1) { // FRE_SEG
        const seg = cpu.a & 15;
        cpu.flags.cy = (cpu.a >= 16 || !this.mapperAllocated[seg] || seg < 4) ? 1 : 0;
        if (!cpu.flags.cy) {
          this.mapperAllocated[seg] = 0;
          this.refreshMapperTable(cpu);
        }
      } else if (index === 2) { // RD_SEG
        const seg = cpu.a & 15;
        const off = cpu.getHL() & 0x3FFF;
        // Flush any mapped page matching seg before reading
        for (let p = 0; p < 4; p++) {
          if (((cpu.primarySlotReg >> (p * 2)) & 3) === 3 && (cpu.mapperRegs[p] & 15) === seg) {
            cpu.saveMappedPage(p);
          }
        }
        cpu.a = cpu.mapperRam[(seg << 14) | off];
      } else if (index === 3) { // WR_SEG
        const seg = cpu.a & 15;
        const off = cpu.getHL() & 0x3FFF;
        cpu.mapperRam[(seg << 14) | off] = cpu.e & 0xFF;
        for (let p = 0; p < 4; p++) {
          if (((cpu.primarySlotReg >> (p * 2)) & 3) === 3 && (cpu.mapperRegs[p] & 15) === seg) {
            cpu.memory[p * 16384 + off] = cpu.e & 0xFF;
          }
        }
      } else if (index === 4 || index === 5) { // CAL_SEG / CALLS
        const stackRet = cpu.memory[cpu.sp] | (cpu.memory[(cpu.sp + 1) & 0xFFFF] << 8);
        const target = index === 4
          ? cpu.ix
          : (cpu.memory[(stackRet + 1) & 0xFFFF] | (cpu.memory[(stackRet + 2) & 0xFFFF] << 8));
        const segment = index === 4 ? ((cpu.iy >>> 8) & 0xFF) : cpu.memory[stackRet];
        const returnPC = index === 4 ? stackRet : ((stackRet + 3) & 0xFFFF);
        const targetPage = (target >>> 14) & 3;
        if (index === 5) {
          cpu.memory[cpu.sp] = returnPC & 0xFF;
          cpu.memory[(cpu.sp + 1) & 0xFFFF] = (returnPC >> 8) & 0xFF;
        }
        if (targetPage !== 3 && ((cpu.primarySlotReg >> (targetPage * 2)) & 3) === 3) {
          const previous = cpu.mapperRegs[targetPage] & 15;
          cpu.setMapperReg(targetPage, segment);
          this.mapperCallFrames.push({ ret: returnPC, sp: (cpu.sp + 2) & 0xFFFF, page: targetPage, segment: previous });
        }
        cpu.pc = target;
        return;
      } else if (index >= 6) {
        if (isGet) cpu.a = cpu.mapperRegs[page] & 15;
        else if (page !== 3) cpu.setMapperReg(page, cpu.a);
      }
      cpu.pc = cpu.pop16();
    }

    beforeStep(cpu) {
      if (cpu.pc === this.warmBootEntry) {
        cpu.pc = 0x0100;
        cpu.halted = true;
        return 'stop';
      }
      if (this.dosWaiting !== null) return 'stop';

      // Restore caller mapper segment on return from CAL_SEG / CALLS
      if (this.mapperCallFrames.length) {
        const f = this.mapperCallFrames[this.mapperCallFrames.length - 1];
        if (cpu.pc === f.ret && cpu.sp === f.sp) {
          cpu.setMapperReg(f.page, f.segment);
          this.mapperCallFrames.pop();
        }
      }

      // MSX-DOS 2 Extended BIOS (&HFFCA)
      if (cpu.pc === 0xFFCA) {
        cpu.tStates += 32;
        this.handleExtendedBIOS(cpu);
        return 'handled';
      }

      // MSX-DOS 2 Mapper Jump Table (&HFBE0..&HFC0F)
      if (cpu.pc >= this.mapperJumps && cpu.pc < this.mapperJumps + 0x30 && ((cpu.pc - this.mapperJumps) % 3 === 0)) {
        cpu.tStates += 32;
        this.handleMapperSupport(cpu, (cpu.pc - this.mapperJumps) / 3);
        return 'handled';
      }

      // BDOS entry (&H0005 or &HF000)
      if (cpu.pc === 0xF000 || cpu.pc === 0x0005) {
        cpu.tStates += 64;
        const callPC = cpu.pc;
        this.handleBDOS(cpu);
        if (cpu.halted || this.dosWaiting !== null) return 'stop';
        if (callPC === 0x0005 || callPC === 0xF000) {
          cpu.pc = cpu.pop16();
        }
        return 'handled';
      }

      // Secondary slot register (&HFFFF) read/write
      const op = cpu.memory[cpu.pc];
      if (op === 0x32 && cpu.memory[(cpu.pc + 1) & 0xFFFF] === 0xFF && cpu.memory[(cpu.pc + 2) & 0xFFFF] === 0xFF) {
        this.secondarySlots = cpu.a & 0xFF;
        cpu.wz = cpu.a << 8;
        cpu.pc = (cpu.pc + 3) & 0xFFFF;
        cpu.totalCycles++;
        cpu.tStates += 13;
        return 'handled';
      }
      if (op === 0x3A && cpu.memory[(cpu.pc + 1) & 0xFFFF] === 0xFF && cpu.memory[(cpu.pc + 2) & 0xFFFF] === 0xFF) {
        cpu.a = (~this.secondarySlots) & 0xFF;
        cpu.wz = 0;
        cpu.pc = (cpu.pc + 3) & 0xFFFF;
        cpu.totalCycles++;
        cpu.tStates += 13;
        return 'handled';
      }

      return null;
    }

    /* --- Memory Helpers --- */
    dosGet8(cpu, addr) { return cpu.memory[addr & 0xFFFF]; }
    dosPut8(cpu, addr, v) { cpu.writeMem(addr & 0xFFFF, v & 0xFF); }
    dosGet16(cpu, addr) { return this.dosGet8(cpu, addr) | (this.dosGet8(cpu, addr + 1) << 8); }
    dosPut16(cpu, addr, v) { this.dosPut8(cpu, addr, v); this.dosPut8(cpu, addr + 1, v >> 8); }
    dosGet32(cpu, addr) { return (this.dosGet16(cpu, addr) + this.dosGet16(cpu, addr + 2) * 65536) >>> 0; }
    dosPut32(cpu, addr, v) { this.dosPut16(cpu, addr, v); this.dosPut16(cpu, addr + 2, Math.floor(v / 65536)); }

    /* --- MSX-DOS 1 / CP/M FCB Services (00h..30h) --- */
    dosFcbDrive(cpu, fcb) {
      return this.vfs.driveNumToLetter(this.dosGet8(cpu, fcb));
    }
    dosFcbKey(cpu, fcb) {
      let key = '';
      for (let i = 1; i <= 11; i++) key += String.fromCharCode(this.dosGet8(cpu, fcb + i) & 0x7F);
      return key.toUpperCase();
    }
    dosFcbName(key) {
      const base = key.slice(0, 8).trimEnd();
      const ext = key.slice(8).trimEnd();
      return ext ? base + '.' + ext : base;
    }
    dosMatches(drive, key) {
      if (!drive || !this.vfs.isDriveReady(drive)) return [];
      const dir = this.vfs.getCurrentDir(drive);
      return this.vfs.getEntriesInDir(drive, dir).filter(
        (e) => !e.isDir && this.vfs.matchFcb(key, this.vfs.toFcbKey(e.name))
      );
    }
    dosFile(cpu, fcb) {
      const writer = this.openWriteBuffers.get(fcb);
      if (writer) return writer;
      const drive = this.dosFcbDrive(cpu, fcb);
      if (!drive || !this.vfs.isDriveReady(drive)) return null;
      const found = this.vfs.findInDir(drive, this.vfs.getCurrentDir(drive), this.dosFcbKey(cpu, fcb));
      return found ? { drive, name: found.name, path: found.fullPath, data: found.data, dirty: false } : null;
    }
    dosOpen(cpu, fcb, drive, file, create = false) {
      if (!file || !drive) { cpu.a = 255; cpu.l = 255; return; }
      const dir = this.vfs.getCurrentDir(drive);
      const obj = {
        drive,
        name: file.name,
        path: file.fullPath || this.vfs.resolvePath(dir, file.name),
        data: create ? new Uint8Array(0) : new Uint8Array(file.data),
        dirty: !!create
      };
      const prev = this.openWriteBuffers.get(fcb);
      if (prev && prev.dirty) this.dosSave(fcb);
      this.openWriteBuffers.set(fcb, obj);
      this.dosPut16(cpu, fcb + 14, 128);
      this.dosPut32(cpu, fcb + 16, obj.data.length);
      this.dosPut8(cpu, fcb + 13, 0);
      this.dosPut8(cpu, fcb + 15, Math.min(128, Math.max(0, Math.ceil(obj.data.length / 128) - (this.dosGet8(cpu, fcb + 12) * 128))));
      cpu.a = 0; cpu.l = 0;
    }
    dosSyncFile(file) {
      const existing = this.vfs.getEntry(file.drive, file.path);
      if (existing && !existing.isDir) existing.data = file.data;
    }
    dosSave(fcb) {
      const file = this.openWriteBuffers.get(fcb);
      if (!file || !file.dirty) return;
      this.dosSyncFile(file);
      const parts = file.path.split('/').filter(Boolean);
      const name = parts.pop();
      const dir = '/' + parts.join('/');
      this.vfs.putFileInDir(file.drive, dir, name, file.data);
      file.dirty = false;
    }
    dosResize(file, length) {
      if (length > 16 * 1024 * 1024 || length < 0) return false;
      if (file.data.length !== length) {
        const a = new Uint8Array(length);
        a.set(file.data.subarray(0, Math.min(length, file.data.length)));
        file.data = a;
        file.dirty = true;
      }
      return true;
    }
    dosRead(cpu, file, pos, len, dest) {
      if (!file || pos >= file.data.length) return 0;
      const n = Math.min(len, file.data.length - pos);
      for (let i = 0; i < n; i++) this.dosPut8(cpu, dest + i, file.data[pos + i]);
      for (let i = n; i < len; i++) this.dosPut8(cpu, dest + i, 0);
      return n;
    }
    dosWrite(cpu, file, pos, len, src) {
      if (!file || !this.dosResize(file, Math.max(file.data.length, pos + len))) return false;
      for (let i = 0; i < len; i++) file.data[pos + i] = this.dosGet8(cpu, src + i);
      file.dirty = true;
      this.dosSyncFile(file);
      return true;
    }
    dosSeqRecord(cpu, fcb) {
      return (this.dosGet8(cpu, fcb + 12) + (this.dosGet8(cpu, fcb + 13) << 8)) * 128 + this.dosGet8(cpu, fcb + 32);
    }
    dosSetSeq(cpu, fcb, n) {
      this.dosPut8(cpu, fcb + 12, (n >> 7) & 255);
      this.dosPut8(cpu, fcb + 13, (n >> 15) & 255);
      this.dosPut8(cpu, fcb + 32, n & 127);
    }
    dosRecord(cpu, fcb, size = 128) {
      return this.dosGet32(cpu, fcb + 33) & (size < 64 ? 0xFFFFFFFF : 0xFFFFFF);
    }
    dosSetRecord(cpu, fcb, n, size = 128) {
      const keep = this.dosGet8(cpu, fcb + 36);
      this.dosPut32(cpu, fcb + 33, n >>> 0);
      if (size >= 64) this.dosPut8(cpu, fcb + 36, keep);
    }
    dosSearchNext(cpu) {
      const item = this.dosSearch && this.dosSearch.shift();
      if (!item) { cpu.a = 255; cpu.l = 255; return; }
      const { drive, entry } = item;
      const key = this.vfs.toFcbKey(entry.name);
      const d = this.dta;
      for (let i = 0; i < 36; i++) this.dosPut8(cpu, d + i, 0);
      this.dosPut8(cpu, d, this.vfs.driveLetterToNum(drive));
      for (let i = 0; i < 11; i++) this.dosPut8(cpu, d + 1 + i, key.charCodeAt(i));
      this.dosPut16(cpu, d + 14, 128);
      this.dosPut32(cpu, d + 16, entry.data.length);
      this.dosPut8(cpu, d + 15, Math.min(128, Math.ceil(entry.data.length / 128)));
      cpu.a = 0; cpu.l = 0;
    }
    dosBreak(cpu) {
      this.dosInput.length = 0;
      this.dosWaiting = null;
      this.dosResumeLine = false;
      cpu.halted = true;
      if (this.term) this.term.print('^C\r\n');
    }

    dos1(cpu, fn) {
      const f = cpu.getDE();
      const result = (v) => { cpu.a = v & 0xFF; cpu.l = cpu.a; };
      let file, n, size, rec, ok;

      switch (fn) {
        case 0x00: cpu.halted = true; return true;
        case 0x01: case 0x07: case 0x08: case 0x03: {
          const key = this.dosInput.length ? this.dosInput.shift() : null;
          if (key === 0x03 && (fn === 0x01 || fn === 0x08)) { this.dosBreak(cpu); return true; }
          if (key === null && fn !== 0x03) { this.dosWaiting = fn; return true; }
          result(key === null ? 0x1A : key);
          if (fn === 0x01 && this.term) this.term.printChar(cpu.a);
          return true;
        }
        case 0x02:
          if (this.term) this.term.printChar(cpu.e & 0xFF);
          return true;
        case 0x04: case 0x05: return true;
        case 0x06: {
          if (cpu.e !== 0xFF) { if (this.term) this.term.printChar(cpu.e & 0xFF); }
          else {
            let code = this.dosInput.length ? this.dosInput.shift() : 0;
            if (!code && cpu.host && cpu.host.interp && cpu.host.interp.keyQueue && cpu.host.interp.keyQueue.length > 0) {
              const ch = cpu.host.interp.popInkey();
              if (ch) code = ch.charCodeAt(0) & 0xFF;
            }
            result(code);
          }
          return true;
        }
        case 0x09: {
          let addr = f;
          let str = '';
          let limit = 65536;
          while (cpu.memory[addr] !== 0x24 && limit-- > 0) {
            let b = cpu.memory[addr];
            if (b >= 0xA1 && b <= 0xDF) b += 0xFEC0;
            str += String.fromCharCode(b);
            addr = (addr + 1) & 0xFFFF;
          }
          if (this.term) this.term.print(str);
          return true;
        }
        case 0x0A: {
          if (this.dosResumeLine) { this.dosResumeLine = false; return true; }
          this.dosWaiting = fn;
          this.dosLineBuffer = f;
          this.dosLineText = '';
          return true;
        }
        case 0x0B: {
          if (this.dosInput[0] === 0x03) { this.dosBreak(cpu); return true; }
          const hasHostKey = !!(cpu.host && cpu.host.interp && cpu.host.interp.keyQueue && cpu.host.interp.keyQueue.length > 0);
          result((this.dosInput.length || hasHostKey) ? 255 : 0);
          return true;
        }
        case 0x0C: cpu.b = 0; cpu.h = 0; result(0x22); return true;
        case 0x0D:
          this.dta = 0x80;
          for (const addr of this.openWriteBuffers.keys()) this.dosSave(addr);
          return true;
        case 0x0E: {
          const drvLetter = ['A', 'B', 'C'][cpu.e & 0xFF] || null;
          if (drvLetter && this.vfs.isDriveReady(drvLetter)) {
            this.vfs.currentDrive = drvLetter;
            this.dosPut8(cpu, 4, cpu.e & 0xFF);
          }
          let count = 1; // C: always exists
          if (this.vfs.isDriveReady('A')) count = Math.max(count, 3);
          result(3); // Report 3 drive slots (A:, B:, C:)
          return true;
        }
        case 0x0F: {
          const drive = this.dosFcbDrive(cpu, f);
          const key = this.dosFcbKey(cpu, f);
          file = drive ? this.dosMatches(drive, key)[0] : null;
          if (!file && drive) file = this.vfs.findInDir(drive, this.vfs.getCurrentDir(drive), key);
          this.dosOpen(cpu, f, drive, file);
          return true;
        }
        case 0x10:
          file = this.dosFile(cpu, f);
          if (!file) { result(255); return true; }
          this.dosSave(f);
          this.openWriteBuffers.delete(f);
          result(0);
          return true;
        case 0x11: {
          const drive = this.dosFcbDrive(cpu, f);
          const matches = drive ? this.dosMatches(drive, this.dosFcbKey(cpu, f)) : [];
          this.dosSearch = matches.map((entry) => ({ drive, entry }));
          this.dosSearchNext(cpu);
          return true;
        }
        case 0x12: this.dosSearchNext(cpu); return true;
        case 0x13: {
          const drive = this.dosFcbDrive(cpu, f);
          const matches = drive ? this.dosMatches(drive, this.dosFcbKey(cpu, f)) : [];
          for (const entry of matches) this.vfs.deleteEntry(drive, entry.fullPath);
          result(matches.length ? 0 : 255);
          return true;
        }
        case 0x14: case 0x15: case 0x21: case 0x22: case 0x28: {
          file = this.dosFile(cpu, f);
          if (!file) { result(1); return true; }
          rec = (fn === 0x14 || fn === 0x15) ? this.dosSeqRecord(cpu, f) : this.dosRecord(cpu, f);
          if (fn === 0x14 || fn === 0x21) {
            n = this.dosRead(cpu, file, rec * 128, 128, this.dta);
            if (n > 0 && n < 128) {
              for (let i = n; i < 128; i++) this.dosPut8(cpu, this.dta + i, 0x1A);
            }
            result(n ? 0 : 1);
            cpu.b = cpu.h;
          } else {
            ok = this.dosWrite(cpu, file, rec * 128, 128, this.dta);
            result(ok ? 0 : 1);
            if (ok) this.dosPut32(cpu, f + 16, file.data.length);
          }
          if (fn === 0x14 || fn === 0x15) {
            if (cpu.a === 0) this.dosSetSeq(cpu, f, rec + 1);
          } else {
            this.dosSetSeq(cpu, f, rec);
          }
          return true;
        }
        case 0x16: {
          const drive = this.dosFcbDrive(cpu, f);
          const key = this.dosFcbKey(cpu, f);
          const name = this.dosFcbName(key);
          if (!drive || !this.vfs.isDriveReady(drive) || key.includes('?') || !name || name.includes('/')) {
            result(255); return true;
          }
          const dir = this.vfs.getCurrentDir(drive);
          const existing = this.vfs.findInDir(drive, dir, key);
          if (existing && this.dosGet8(cpu, f + 12) !== 0) {
            this.dosOpen(cpu, f, drive, existing);
            return true;
          }
          this.vfs.putFileInDir(drive, dir, name, new Uint8Array(0));
          this.dosOpen(cpu, f, drive, { name, fullPath: this.vfs.resolvePath(dir, name), data: new Uint8Array(0) }, true);
          return true;
        }
        case 0x17: {
          const drive = this.dosFcbDrive(cpu, f);
          const old = drive ? this.dosMatches(drive, this.dosFcbKey(cpu, f)) : [];
          let count = 0;
          let mask = '';
          for (let i = 17; i <= 27; i++) mask += String.fromCharCode(this.dosGet8(cpu, f + i)).toUpperCase();
          const dir = drive ? this.vfs.getCurrentDir(drive) : '/';
          for (const entry of old) {
            const key = this.vfs.toFcbKey(entry.name);
            const nk = [...mask].map((c, i) => (c === '?' ? key[i] : c)).join('');
            const name = this.dosFcbName(nk);
            const path = this.vfs.resolvePath(dir, name);
            if (this.vfs.getEntry(drive, path) || name.includes('/')) continue;
            this.vfs.deleteEntry(drive, entry.fullPath);
            this.vfs.putFileInDir(drive, dir, name, entry.data);
            count++;
          }
          result(count ? 0 : 255);
          return true;
        }
        case 0x18: {
          let vec = 0x04; // C: always online
          if (this.vfs.isDriveReady('A')) vec |= 0x01;
          if (this.vfs.isDriveReady('B')) vec |= 0x02;
          cpu.setHL(vec);
          return true;
        }
        case 0x19:
          result(Math.max(0, this.vfs.driveLetterToNum(this.vfs.currentDrive) - 1));
          return true;
        case 0x1A: this.dta = f; return true;
        case 0x1B: {
          const drv = this.vfs.driveNumToLetter(cpu.e);
          if (!drv || !this.vfs.isDriveReady(drv)) { result(255); return true; }
          cpu.setBC(512); cpu.setDE(1440); cpu.setHL(1400); cpu.ix = 0; cpu.iy = 0;
          cpu.a = 2;
          return true;
        }
        case 0x23: {
          const drive = this.dosFcbDrive(cpu, f);
          file = drive ? this.dosMatches(drive, this.dosFcbKey(cpu, f))[0] : null;
          if (!file) { result(255); return true; }
          const recs = Math.ceil(file.data.length / 128);
          this.dosPut8(cpu, f + 33, recs & 255);
          this.dosPut8(cpu, f + 34, (recs >> 8) & 255);
          this.dosPut8(cpu, f + 35, (recs >> 16) & 255);
          result(0);
          return true;
        }
        case 0x24: this.dosSetRecord(cpu, f, this.dosSeqRecord(cpu, f)); return true;
        case 0x26: case 0x27: {
          file = this.dosFile(cpu, f);
          size = this.dosGet16(cpu, f + 14);
          n = cpu.getHL();
          rec = this.dosRecord(cpu, f, size);
          if (!file || !size || n * size > 65535) {
            result(1);
            if (fn === 0x27) cpu.setHL(0);
            return true;
          }
          const pos = rec * size;
          if (fn === 0x26) {
            ok = n === 0 ? this.dosResize(file, pos) : this.dosWrite(cpu, file, pos, n * size, this.dta);
            if (ok) { this.dosSetRecord(cpu, f, rec + n, size); this.dosPut32(cpu, f + 16, file.data.length); }
            result(ok ? 0 : 1);
          } else {
            const avail = Math.max(0, file.data.length - pos);
            const records = Math.min(n, Math.ceil(avail / size));
            if (records) this.dosRead(cpu, file, pos, records * size, this.dta);
            this.dosSetRecord(cpu, f, rec + records, size);
            result(records === n ? 0 : 1);
            cpu.setHL(records);
          }
          return true;
        }
        case 0x2A: case 0x2C: {
          const date = new Date(Date.now() + this.dosClockOffset);
          if (fn === 0x2A) {
            cpu.setHL(date.getFullYear()); cpu.d = date.getMonth() + 1; cpu.e = date.getDate(); cpu.a = date.getDay();
          } else {
            cpu.h = date.getHours(); cpu.l = date.getMinutes(); cpu.d = date.getSeconds(); cpu.e = 0;
          }
          return true;
        }
        case 0x2B: case 0x2D: {
          const date = new Date(Date.now() + this.dosClockOffset);
          const test = new Date(date);
          if (fn === 0x2B) {
            const year = cpu.getHL(), month = cpu.d, day = cpu.e;
            test.setFullYear(year, month - 1, day);
            ok = year >= 1980 && year <= 2079 && test.getFullYear() === year && test.getMonth() === month - 1 && test.getDate() === day;
          } else {
            ok = cpu.h < 24 && cpu.l < 60 && cpu.d < 60;
            if (ok) test.setHours(cpu.h, cpu.l, cpu.d, 0);
          }
          if (ok) this.dosClockOffset += test.getTime() - date.getTime();
          result(ok ? 0 : 255);
          return true;
        }
        case 0x2E: this.dosVerify = !!cpu.e; return true;
        case 0x2F: case 0x30: result(1); return true;
        case 0x1C: case 0x1D: case 0x1E: case 0x1F: case 0x20:
        case 0x25: case 0x29:
          cpu.a = 0;
          return true;
        default: return false;
      }
    }

    /* --- MSX-DOS 2 Handle, Path, Directory & Environment Calls (40h..70h) --- */
    dos2ReadString(cpu, ptr, max = 255) {
      let text = '';
      for (let i = 0; i < max; i++) {
        const ch = this.dosGet8(cpu, ptr + i);
        if (ch === 0 || ch === 13) break;
        text += String.fromCharCode(ch);
      }
      return text;
    }
    dos2WriteString(cpu, ptr, str, max = 64) {
      const len = Math.min(str.length, max - 1);
      for (let i = 0; i < len; i++) this.dosPut8(cpu, ptr + i, str.charCodeAt(i));
      this.dosPut8(cpu, ptr + len, 0);
    }
    dos2Error(cpu, code) {
      cpu.a = code & 0xFF;
      if (cpu.a) this.dos2LastError = cpu.a;
      return true;
    }
    dos2ParseLoc(cpu, ptr) {
      if (this.dosGet8(cpu, ptr) === 0xFF) return this.dos2FibPaths.get(ptr) || null;
      const raw = this.dos2ReadString(cpu, ptr);
      return this.vfs.parseDriveAndPath(raw);
    }
    dos2ParentExists(loc) {
      if (!loc || !loc.path || loc.path === '/') return false;
      const idx = loc.path.lastIndexOf('/');
      const parent = idx <= 0 ? '/' : loc.path.slice(0, idx);
      if (parent === '/') return this.vfs.isDriveReady(loc.drive);
      return this.vfs.getEntry(loc.drive, parent)?.isDir === true;
    }
    dos2SourceLoc(cpu, ptr, filenamePtr) {
      if (this.dosGet8(cpu, ptr) !== 0xFF) return this.dos2ParseLoc(cpu, ptr);
      const fibLoc = this.dos2FibPaths.get(ptr);
      if (!fibLoc) return null;
      if (fibLoc.path !== '/' && !this.vfs.getEntry(fibLoc.drive, fibLoc.path)?.isDir) return null;
      const rel = this.dos2ReadString(cpu, filenamePtr);
      return { drive: fibLoc.drive, path: this.vfs.resolvePath(fibLoc.path, rel) };
    }
    dos2Handle(h) { return this.dos2Handles.get(h) || null; }
    dos2Slot() { for (let i = 6; i < 64; i++) if (!this.dos2Handles.has(i)) return i; return -1; }
    dos2Persist(file) {
      if (!file || !file.dirty || !file.path) return;
      file.dirty = false;
      const parts = file.path.split('/').filter(Boolean);
      const name = parts.pop();
      const dir = '/' + parts.join('/');
      this.vfs.putFileInDir(file.drive, dir, name, file.buffer);
    }
    dos2MoveEntry(drive, oldPath, newPath) {
      const entry = this.vfs.getEntry(drive, oldPath);
      if (!entry || this.vfs.getEntry(drive, newPath) || newPath === '/' || (entry.isDir && newPath.startsWith(oldPath + '/'))) return false;
      if (drive !== 'C') {
        this.vfs.deleteEntry(drive, oldPath);
        const parts = newPath.split('/').filter(Boolean);
        const name = parts.pop();
        this.vfs.putFileInDir(drive, '/' + parts.join('/'), name, entry.data);
        return true;
      }
      const targets = [...this.vfs.cFiles.values()].filter(
        (e) => e.fullPath === oldPath || (entry.isDir && e.fullPath.startsWith(oldPath + '/'))
      );
      for (const e of targets) this.vfs.deleteEntry(drive, e.fullPath);
      for (const e of targets) {
        const path = newPath + e.fullPath.slice(oldPath.length);
        const p = path.split('/').filter(Boolean);
        const name = p.pop();
        const dir = '/' + p.join('/');
        if (e.isDir) this.vfs.createDir(drive, path);
        else this.vfs.putFileInDir(drive, dir, name, e.data);
      }
      return true;
    }
    dos2Fib(cpu, ptr, drive, entry) {
      for (let i = 0; i < 64; i++) this.dosPut8(cpu, ptr + i, 0);
      this.dosPut8(cpu, ptr, 255);
      this.dos2WriteString(cpu, ptr + 1, entry.name, 13);
      this.dosPut8(cpu, ptr + 14, entry.attrs ?? (entry.isDir ? 0x10 : 0x20));
      this.dosPut16(cpu, ptr + 15, entry.time ?? 0);
      this.dosPut16(cpu, ptr + 17, entry.date ?? 0);
      this.dosPut32(cpu, ptr + 21, entry.isDir ? 0 : entry.data.length);
      this.dosPut8(cpu, ptr + 25, this.vfs.driveLetterToNum(drive));
      this.dos2FibPaths.set(ptr, { drive, path: entry.fullPath });
    }
    dos2SearchNext(cpu, ptr) {
      const state = this.dos2Searches.get(ptr);
      if (!state || state.index >= state.matches.length) return this.dos2Error(cpu, 0xD7);
      const match = state.matches[state.index++];
      this.dos2Fib(cpu, ptr, state.drive, match);
      this.dos2WholePath = { drive: state.drive, path: match.fullPath };
      return this.dos2Error(cpu, 0);
    }
    closeDeletedCfStream(cpu, handle, path) {
      // MSX-C CF 1.20p cleanup compatibility (ported from msxdos2vm.html)
      if (!path.endsWith('.TCO') || this.dosGet16(cpu, cpu.sp) !== 0x05A6) return;
      const cleanup = [0x2A, 0xD9, 0x05, 0x01, 0x08, 0x00, 0x09, 0x7E, 0x23, 0x66, 0x6F, 0xCD, 0xED, 0x1B, 0x21, 0, 0, 0x22, 0xD9, 0x05];
      const hdelete = [0x45, 0x0E, 0x52, 0xC3, 0x05, 0x00];
      if (!cleanup.every((v, i) => this.dosGet8(cpu, 0x0598 + i) === v) ||
          !hdelete.every((v, i) => this.dosGet8(cpu, 0x1BED + i) === v)) return;
      const stream = this.dosGet16(cpu, 0x05D9);
      if (stream < 0x013D || stream >= 0x0185 || (stream - 0x0119) % 12 !== 0) return;
      if (this.dosGet16(cpu, stream + 8) === handle && (this.dosGet8(cpu, stream + 1) & 2)) {
        this.dosPut8(cpu, stream + 1, 0);
      }
    }

    dos2Call(cpu, fn) {
      const h = cpu.b;
      const f = this.dos2Handle(h);
      const ok = () => this.dos2Error(cpu, 0);
      const fail = () => this.dos2Error(cpu, 0xC2);
      let loc, entry, mode, size, count;

      switch (fn) {
        case 0x40: case 0x41: { // FFIRST / FNEXT
          if (fn === 0x41) return this.dos2SearchNext(cpu, cpu.ix);
          const ptr = cpu.getDE();
          const raw = this.dosGet8(cpu, ptr) === 0xFF ? this.dos2ReadString(cpu, cpu.getHL()) : this.dos2ReadString(cpu, ptr);
          loc = this.dos2SourceLoc(cpu, ptr, cpu.getHL());
          if (!loc) return this.dos2Error(cpu, 0xD5);
          const slash = loc.path.lastIndexOf('/');
          const dir = loc.path.slice(0, slash) || '/';
          const pat = raw.endsWith('/') || raw.endsWith('\\') ? '*.*' : (loc.path.slice(slash + 1) || '*.*');
          if (dir !== '/' && !this.vfs.getEntry(loc.drive, dir)?.isDir) return this.dos2Error(cpu, 0xD5);
          const mask = this.vfs.toFcbMask(pat);
          const attrs = cpu.b;
          const matches = this.vfs.getEntriesInDir(loc.drive, dir).filter((e) => {
            const a = e.attrs ?? (e.isDir ? 0x10 : 0x20);
            return !(a & 0x10 && !(attrs & 0x10)) && !(a & 0x02 && !(attrs & 0x02)) && !(a & 0x04 && !(attrs & 0x04))
              && this.vfs.matchFcb(mask, this.vfs.toFcbKey(e.name));
          });
          this.dos2Searches.set(cpu.ix, { drive: loc.drive, matches, index: 0 });
          return this.dos2SearchNext(cpu, cpu.ix);
        }
        case 0x42: { // FNEW
          loc = this.dos2SourceLoc(cpu, cpu.getDE(), cpu.getHL());
          if (!this.dos2ParentExists(loc)) return this.dos2Error(cpu, 0xD5);
          const existing = this.vfs.getEntry(loc.drive, loc.path);
          if (existing && (cpu.b & 0x80)) return this.dos2Error(cpu, 0xCB);
          if (!loc.path || loc.path === '/' || loc.path.includes('*') || loc.path.includes('?')) return this.dos2Error(cpu, 0xDA);
          if (!existing) {
            if (cpu.b & 0x10) this.vfs.createDir(loc.drive, loc.path);
            else {
              const pp = loc.path.split('/').filter(Boolean);
              const name = pp.pop();
              this.vfs.putFileInDir(loc.drive, '/' + pp.join('/'), name, new Uint8Array(0));
            }
          }
          entry = this.vfs.getEntry(loc.drive, loc.path);
          if (!entry) return this.dos2Error(cpu, 0xD7);
          this.dos2Fib(cpu, cpu.ix, loc.drive, entry);
          this.dos2WholePath = { drive: loc.drive, path: entry.fullPath };
          return ok();
        }
        case 0x43: case 0x44: { // OPEN / CREATE
          mode = cpu.a;
          loc = this.dos2ParseLoc(cpu, cpu.getDE());
          entry = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
          if (!this.dos2ParentExists(loc)) return this.dos2Error(cpu, 0xD5);
          if (fn === 0x43 && (!entry || entry.isDir)) return this.dos2Error(cpu, 0xD7);
          if (fn === 0x44 && (!loc.path || loc.path === '/' || entry?.isDir)) return this.dos2Error(cpu, 0xD8);
          if (fn === 0x44 && (cpu.b & 0x80) && entry) return this.dos2Error(cpu, 0xCB);
          const slot = this.dos2Slot();
          if (slot < 0) return this.dos2Error(cpu, 0xC4);
          if (mode & 0xF8) return this.dos2Error(cpu, 0xB8);
          const obj = {
            drive: loc.drive,
            path: loc.path,
            buffer: fn === 0x44 ? new Uint8Array(0) : new Uint8Array(entry.data),
            pos: 0,
            mode,
            dirty: fn === 0x44
          };
          this.dos2Handles.set(slot, obj);
          cpu.b = slot;
          if (fn === 0x44) this.dos2Persist(obj);
          return ok();
        }
        case 0x45: case 0x46: { // CLOSE / ENSURE
          if (h < 6) return ok();
          if (!f) return fail();
          this.dos2Persist(f);
          if (fn === 0x45) this.dos2Handles.delete(h);
          return ok();
        }
        case 0x47: { // DUP
          if (!f) return fail();
          const slot = this.dos2Slot();
          if (slot < 0) return this.dos2Error(cpu, 0xC4);
          this.dos2Handles.set(slot, f);
          cpu.b = slot;
          return ok();
        }
        case 0x48: { // READ
          size = cpu.getHL();
          const dest = cpu.getDE();
          if (!f) { cpu.setHL(0); return h === 0 ? this.dos2Error(cpu, 0xC7) : fail(); }
          if (f.mode & 2) { cpu.setHL(0); return this.dos2Error(cpu, 0xC6); }
          count = Math.min(size, Math.max(0, f.buffer.length - f.pos));
          for (let i = 0; i < count; i++) this.dosPut8(cpu, dest + i, f.buffer[f.pos + i]);
          f.pos += count;
          cpu.setHL(count);
          return this.dos2Error(cpu, (count === 0 && size > 0) ? 0xC7 : 0);
        }
        case 0x49: { // WRITE
          size = cpu.getHL();
          const src = cpu.getDE();
          if (h === 1 || h === 2) {
            for (let i = 0; i < size; i++) {
              const ch = this.dosGet8(cpu, src + i);
              if (ch !== 0x1A && this.term) this.term.printChar(ch);
            }
            return ok();
          }
          if (!f) { cpu.setHL(0); return fail(); }
          if (f.mode & 1) { cpu.setHL(0); return this.dos2Error(cpu, 0xC6); }
          if (f.pos + size > 16 * 1024 * 1024) { cpu.setHL(0); return this.dos2Error(cpu, 0xD4); }
          if (f.pos + size > f.buffer.length) {
            const expanded = new Uint8Array(f.pos + size);
            expanded.set(f.buffer);
            f.buffer = expanded;
          }
          for (let i = 0; i < size; i++) f.buffer[f.pos + i] = this.dosGet8(cpu, src + i);
          f.pos += size;
          f.dirty = true;
          cpu.setHL(size);
          return ok();
        }
        case 0x4A: { // SEEK
          if (!f) return fail();
          const offset = ((cpu.getDE() * 65536 + cpu.getHL()) >>> 0) | 0;
          const base = cpu.a === 0 ? 0 : (cpu.a === 1 ? f.pos : (cpu.a === 2 ? f.buffer.length : NaN));
          const pos = base + offset;
          if (!Number.isFinite(pos) || pos < 0 || pos > 0xFFFFFFFF) return this.dos2Error(cpu, 0xB8);
          f.pos = pos;
          cpu.setDE(Math.floor(pos / 65536));
          cpu.setHL(pos & 65535);
          return ok();
        }
        case 0x4B: { // IOCTL
          if (!f && h > 5) return fail();
          const sub = cpu.a;
          const device = !f;
          if (sub === 0) {
            if (!device) { cpu.setDE(f.pos >= f.buffer.length ? 0x40 : 0); return ok(); }
            const ascii = this.dos2DeviceModes.get(h) ?? true;
            const flags = 0x80 | (ascii ? 0x20 : 0) | (h === 0 ? 1 : (h === 1 || h === 2 ? 2 : 0));
            cpu.setDE(flags);
            return ok();
          }
          if (sub === 1) {
            if (!device) return this.dos2Error(cpu, 0xB8);
            this.dos2DeviceModes.set(h, (cpu.e & 0x20) !== 0);
            return ok();
          }
          if (sub === 2 || sub === 3) {
            const ready = sub === 3
              ? (device ? (h === 0 ? 0 : 255) : 255)
              : (device ? (h === 0 && this.dosInput.length ? 255 : 0) : (f.pos < f.buffer.length ? 255 : 0));
            cpu.e = ready;
            return ok();
          }
          if (sub === 4) {
            cpu.d = device && (h === 0 || h === 1 || h === 2) ? 25 : 0;
            cpu.e = device && (h === 0 || h === 1 || h === 2) ? 80 : 0;
            return ok();
          }
          return this.dos2Error(cpu, 0xB8);
        }
        case 0x4C: { // HTEST
          if (!f) return fail();
          const tLoc = this.dos2ParseLoc(cpu, cpu.getDE());
          cpu.b = (tLoc && tLoc.drive === f.drive && tLoc.path === f.path) ? 255 : 0;
          return ok();
        }
        case 0x4D: { // DELETE
          loc = this.dos2ParseLoc(cpu, cpu.getDE());
          entry = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
          if (!entry) return this.dos2Error(cpu, 0xD7);
          if (loc.path === '/' || (entry.isDir && this.vfs.getEntriesInDir(loc.drive, loc.path).length)) {
            return this.dos2Error(cpu, 0xD9);
          }
          if ([...this.dos2Handles.values()].some((x) => x.drive === loc.drive && x.path === loc.path)) {
            return this.dos2Error(cpu, 0xCA);
          }
          this.vfs.deleteEntry(loc.drive, loc.path);
          return ok();
        }
        case 0x4E: case 0x4F: { // RENAME / MOVE
          loc = this.dos2ParseLoc(cpu, cpu.getDE());
          entry = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
          if (!entry) return this.dos2Error(cpu, 0xD7);
          if ([...this.dos2Handles.values()].some((x) => x.drive === loc.drive && x.path === loc.path)) {
            return this.dos2Error(cpu, 0xCA);
          }
          const target = this.dos2ReadString(cpu, cpu.getHL());
          if (fn === 0x4E && (target.includes('/') || target.includes('\\') || target.includes(':'))) {
            return this.dos2Error(cpu, 0xDA);
          }
          const dest = fn === 0x4E
            ? loc.path.slice(0, loc.path.lastIndexOf('/') + 1) + target
            : this.vfs.resolvePath(this.vfs.getCurrentDir(loc.drive), target) + (target.toUpperCase().endsWith(entry.name) ? '' : '/' + entry.name);
          if (!this.dos2MoveEntry(loc.drive, loc.path, this.vfs.resolvePath('/', dest))) {
            return this.dos2Error(cpu, 0xCB);
          }
          return ok();
        }
        case 0x50: case 0x55: { // ATTR / HATTR
          if (fn === 0x50) {
            loc = this.dos2ParseLoc(cpu, cpu.getDE());
            entry = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
          } else {
            entry = f ? this.vfs.getEntry(f.drive, f.path) : null;
          }
          if (!entry) return this.dos2Error(cpu, 0xD7);
          const attr = entry.attrs ?? (entry.isDir ? 0x10 : 0x20);
          if (cpu.a === 0) { cpu.l = attr; return ok(); }
          if (cpu.a !== 1) return this.dos2Error(cpu, 0xB8);
          const mask = entry.isDir ? 0x02 : 0x27;
          if (((cpu.l ^ attr) & ~mask) !== 0) return this.dos2Error(cpu, 0xB8);
          entry.attrs = (attr & ~mask) | (cpu.l & mask);
          cpu.l = entry.attrs;
          return ok();
        }
        case 0x51: case 0x56: { // FTIME / HFTIME
          if (fn === 0x51) {
            loc = this.dos2ParseLoc(cpu, cpu.getDE());
            entry = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
          } else {
            entry = f ? this.vfs.getEntry(f.drive, f.path) : null;
          }
          if (!entry) return this.dos2Error(cpu, 0xD7);
          if (cpu.a === 1) { entry.time = cpu.ix; entry.date = cpu.getHL(); return ok(); }
          if (cpu.a !== 0) return this.dos2Error(cpu, 0xB8);
          cpu.setDE(entry.time || 0);
          cpu.setHL(entry.date || 0);
          return ok();
        }
        case 0x52: { // HDELETE
          if (!f) return fail();
          if ([...this.dos2Handles.values()].filter((x) => x.drive === f.drive && x.path === f.path && x !== f).length) {
            return this.dos2Error(cpu, 0xCA);
          }
          for (const [id, x] of this.dos2Handles) if (x === f) this.dos2Handles.delete(id);
          this.vfs.deleteEntry(f.drive, f.path);
          this.closeDeletedCfStream(cpu, h, f.path);
          return ok();
        }
        case 0x53: case 0x54: { // HRENAME / HMOVE
          if (!f) return fail();
          const old = f.path;
          entry = this.vfs.getEntry(f.drive, old);
          if (!entry) return this.dos2Error(cpu, 0xD7);
          const target = this.dos2ReadString(cpu, cpu.getHL());
          const name = fn === 0x53 ? target : entry.name;
          const base = fn === 0x53 ? (old.slice(0, old.lastIndexOf('/')) || '/') : this.vfs.resolvePath(this.vfs.getCurrentDir(f.drive), target);
          const newPath = this.vfs.resolvePath(base, name);
          this.dos2Persist(f);
          if (!this.dos2MoveEntry(f.drive, old, newPath)) return this.dos2Error(cpu, 0xCB);
          f.path = newPath;
          return ok();
        }
        case 0x57: cpu.setDE(this.dta); return ok();
        case 0x58: cpu.b = this.dosVerify ? 255 : 0; return ok();
        case 0x59: { // GETCD
          const drv = this.vfs.driveNumToLetter(cpu.b);
          if (!drv || !this.vfs.isDriveReady(drv)) return this.dos2Error(cpu, 0xB5);
          let cur = this.vfs.getCurrentDir(drv);
          if (cur !== '/' && !this.vfs.getEntry(drv, cur)?.isDir) {
            cur = '/';
            this.vfs.setCurrentDir(drv, '/');
          }
          this.dos2WriteString(cpu, cpu.getDE(), cur === '/' ? '' : cur.slice(1).replace(/\//g, '\\'));
          return ok();
        }
        case 0x5A: { // CHDIR
          loc = this.dos2ParseLoc(cpu, cpu.getDE());
          entry = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
          if (!loc || (loc.path !== '/' && (!entry || !entry.isDir))) return this.dos2Error(cpu, 0xD5);
          this.vfs.setCurrentDir(loc.drive, loc.path);
          if (this.onPromptChange) this.onPromptChange();
          return ok();
        }
        case 0x5B: { // PARSE pathname
          const ptr = cpu.getDE();
          const text = this.dos2ReadString(cpu, ptr);
          const matched = (text.match(/^[A-Za-z]:?[\\\/A-Za-z0-9_.?*\-]*/) || [''])[0];
          const off = matched.length;
          let last = Math.max(matched.lastIndexOf('\\'), matched.lastIndexOf('/')) + 1;
          const hasDrive = /^[A-Za-z]:/.test(matched);
          if (hasDrive) last = Math.max(last, 2);
          const item = matched.slice(last);
          let flags = (matched.length > 2 ? 1 : 0) | (last > 2 ? 2 : 0) | (hasDrive ? 4 : 0);
          if (item && item !== '..' && item !== '.') flags |= 8;
          if (item.includes('.')) flags |= 16;
          if (/[?*]/.test(item)) flags |= 32;
          if (item === '.' || item === '..') flags |= 64;
          if (item === '..') flags |= 128;
          cpu.b = flags;
          cpu.c = hasDrive ? (matched.toUpperCase().charCodeAt(0) - 64) : this.vfs.driveLetterToNum(this.vfs.currentDrive);
          cpu.setHL((ptr + last) & 0xFFFF);
          cpu.setDE((ptr + off) & 0xFFFF);
          return ok();
        }
        case 0x5C: { // PFILE
          const ptr = cpu.getDE();
          const text = this.dos2ReadString(cpu, ptr);
          const part = (text.match(/^[A-Za-z0-9_.?*\-]*/) || [''])[0];
          const mask = this.vfs.toFcbMask(part);
          for (let i = 0; i < 11; i++) this.dosPut8(cpu, cpu.getHL() + i, mask.charCodeAt(i));
          cpu.b = (part ? 8 : 0) | (part.includes('.') ? 16 : 0) | (/[?*]/.test(part) ? 32 : 0);
          cpu.setDE((ptr + part.length) & 0xFFFF);
          return ok();
        }
        case 0x5D: { // CHKCHR
          const original = cpu.e;
          const ch = String.fromCharCode(original);
          const flag = cpu.d & 9;
          cpu.e = (flag & 1) ? original : (ch.toUpperCase().charCodeAt(0) & 0xFF);
          cpu.d = flag | (/[\\/:;=,+<>|"?* ]/.test(ch) ? 16 : 0);
          return ok();
        }
        case 0x5E: { // WPATH
          if (!this.dos2WholePath) return this.dos2Error(cpu, 0xD7);
          const text = this.dos2WholePath.path.slice(1).replace(/\//g, '\\');
          this.dos2WriteString(cpu, cpu.getDE(), text, 64);
          cpu.setHL((cpu.getDE() + text.lastIndexOf('\\') + 1) & 0xFFFF);
          return ok();
        }
        case 0x5F: { // FLUSH
          if (cpu.b === 0 || cpu.b === 255 || this.vfs.driveNumToLetter(cpu.b)) return ok();
          return this.dos2Error(cpu, 0xB5);
        }
        case 0x62: this.dos2LastError = cpu.b; cpu.halted = true; return true;
        case 0x63: this.dos2AbortVector = cpu.getDE(); return ok();
        case 0x64: this.dos2DiskErrorVector = cpu.getDE(); return ok();
        case 0x65: cpu.b = this.dos2LastError || 0; this.dos2LastError = 0; return ok();
        case 0x66: { // EXPLAIN
          const messages = {
            0xC7: 'End of file', 0xC6: 'File access violation', 0xC4: 'No spare file handles',
            0xC2: 'File handle not open', 0xD7: 'File not found', 0xD5: 'Directory not found'
          };
          const msg = messages[cpu.b] || ((cpu.b >= 0x40 ? 'System error ' : 'User error ') + cpu.b);
          if (messages[cpu.b]) cpu.b = 0;
          this.dos2WriteString(cpu, cpu.getDE(), msg, 64);
          return ok();
        }
        case 0x69: if (cpu.b !== 0) return this.dos2Error(cpu, 0xFF); cpu.b = 2; return ok();
        case 0x6B: { // GENV
          const name = this.dos2ReadString(cpu, cpu.getHL()).toUpperCase();
          const val = this.dos2Environment.get(name) || '';
          if (!name) return this.dos2Error(cpu, 0xC0);
          if (val.length + 1 > cpu.b) {
            for (let i = 0; i < cpu.b; i++) this.dosPut8(cpu, cpu.getDE() + i, val.charCodeAt(i));
            return this.dos2Error(cpu, 0xBF);
          }
          this.dos2WriteString(cpu, cpu.getDE(), val, Math.max(1, cpu.b));
          return ok();
        }
        case 0x6C: { // SENV
          const name = this.dos2ReadString(cpu, cpu.getHL()).toUpperCase();
          const val = this.dos2ReadString(cpu, cpu.getDE());
          const err = this.setEnvironment(name, val);
          return err ? this.dos2Error(cpu, err) : ok();
        }
        case 0x6D: { // FENV
          const entryKey = [...this.dos2Environment.keys()][cpu.getDE() - 1] || '';
          this.dos2WriteString(cpu, cpu.getHL(), entryKey, 255);
          return ok();
        }
        case 0x6E: { if (cpu.a === 1) this.dos2DiskCheck = cpu.b ? 255 : 0; cpu.b = this.dos2DiskCheck; return ok(); }
        case 0x6F: cpu.setBC(0x0220); cpu.setDE(0x0220); return ok();
        case 0x70: { const old = this.dos2Redirection; if (cpu.a === 1) this.dos2Redirection = cpu.b & 3; cpu.b = old; return ok(); }
        default: return this.dos2Error(cpu, 0xFF);
      }
    }

    handleBDOS(cpu) {
      const fn = cpu.c & 0xFF;
      if (fn >= 0x40 && fn <= 0x70) {
        this.dos2Call(cpu, fn);
        // MSX-DOS 2 sets Z/NZ according to A (OR A)
        cpu.setSZP(cpu.a);
        cpu.flags.ac = 0;
        cpu.flags.n = 0;
        cpu.flags.cy = 0;
        return;
      }
      if (fn <= 0x30 && this.dos1(cpu, fn)) {
        if (!cpu.halted && this.dosWaiting === null) {
          // Real MSX-DOS 1/2 BDOS returns with Z/S/P matching A (OR A) — relied on by ASM.COM (BDOS 0Bh JR Z)
          cpu.setSZP(cpu.a);
          cpu.flags.ac = 0;
          cpu.flags.n = 0;
          cpu.flags.cy = 0;
        }
        return;
      }
      cpu.a = 0xFF;
      cpu.setSZP(cpu.a);
      cpu.flags.ac = 0;
      cpu.flags.n = 0;
      cpu.flags.cy = 0;
    }

    flushAll() {
      for (const addr of this.openWriteBuffers.keys()) this.dosSave(addr);
      this.openWriteBuffers.clear();
      for (const [, f] of this.dos2Handles.entries()) this.dos2Persist(f);
      this.dos2Handles.clear();
    }
  }

  /* --------------------------------------------------------------------------
   * 3. MSXDos2Shell: Interactive Command Interpreter + .BAT + .COM Launcher
   * -------------------------------------------------------------------------- */
  class MSXDos2Shell {
    constructor(opts = {}) {
      this.vfs = opts.vfs;
      this.kernel = opts.kernel;
      this.terminal = opts.terminal;
      this.getCpu = opts.getCpu;
      this.onExitToBasic = opts.onExitToBasic || (() => {});
      this.onResetPalette = opts.onResetPalette || null;
      this.onBloadInBasic = opts.onBloadInBasic || null;
      this.onRunBasInBasic = opts.onRunBasInBasic || null;
      this.onComStart = opts.onComStart || (() => {});
      this.onComEnd = opts.onComEnd || (() => {});
      this.onDownloadFile = opts.onDownloadFile || (() => false);
      this.onDriveChange = opts.onDriveChange || (() => {});
      this.onOpenVi = opts.onOpenVi || (() => false);
      this.isViOpen = opts.isViOpen || (() => false);
      this.getBdscBase64 = opts.getBdscBase64 || (() => (typeof globalScope !== 'undefined' && typeof globalScope.BDSC_ZIP_BASE64 === 'string' ? globalScope.BDSC_ZIP_BASE64 : ''));
      this.bdscLoading = false;
      this.comActive = false;
      this.abortRequested = false;
      this.batch = null;
      this.graphicsActive = false;

      if (this.kernel) {
        this.kernel.onPromptChange = () => {
          if (this.terminal) this.terminal.setPrompt(this.getPromptStr());
        };
      }
    }

    getPromptStr() {
      const d = this.vfs.currentDrive;
      const cur = this.vfs.getCurrentDir(d);
      const dosPath = cur === '/' ? '\\' : cur.replace(/\//g, '\\');
      return `${d}:${dosPath}>`;
    }

    expandLine(line, args) {
      const pattern = args ? /%%|%([A-Z_][A-Z0-9_]*)%|%([0-9])/gi : /%([A-Z0-9_]+)%/gi;
      return line.replace(pattern, (token, key, index) => {
        if (key) return this.kernel.dos2Environment.get(key.toUpperCase()) || '';
        return token === '%%' ? '%' : (args[Number(index)] || '');
      });
    }

    shellParent(path) {
      const parts = path.split('/').filter(Boolean);
      const name = parts.pop() || '';
      return { dir: '/' + parts.join('/'), name };
    }

    shellDirExists(drive, path) {
      if (path === '/') return this.vfs.isDriveReady(drive);
      return this.vfs.getEntry(drive, path)?.isDir === true;
    }

    shellFileMatches(rawPattern) {
      const loc = this.vfs.parseDriveAndPath(rawPattern || '*.*');
      if (!loc) return null;
      let dir, pat;
      if (this.shellDirExists(loc.drive, loc.path)) {
        dir = loc.path;
        pat = '*.*';
      } else {
        const p = this.shellParent(loc.path);
        dir = p.dir;
        pat = p.name || '*.*';
      }
      if (!this.shellDirExists(loc.drive, dir)) return null;
      const mask = this.vfs.toFcbMask(pat);
      const matches = this.vfs.getEntriesInDir(loc.drive, dir).filter(
        (item) => this.vfs.matchFcb(mask, this.vfs.toFcbKey(item.name))
      );
      return { drive: loc.drive, dir, matches };
    }

    intelHexToBinary(bytes) {
      const lines = new TextDecoder('ascii').decode(bytes).replace(/^\uFEFF/, '').replace(/[\s\x1A]+$/g, '').split(/\r\n|\n|\r/);
      const records = [];
      let base = 0, min = Infinity, max = -1, eof = false;
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const fail = (msg) => { throw new Error(`Line ${i + 1}: ${msg}`); };
        if (eof) fail('data after EOF record');
        if (!/^:[0-9a-fA-F]+$/.test(line) || (line.length - 1) % 2) fail('invalid Intel HEX record');
        const v = [];
        for (let p = 1; p < line.length; p += 2) v.push(parseInt(line.slice(p, p + 2), 16));
        if (v.length < 5 || v.length !== v[0] + 5) fail('incorrect record length');
        if ((v.reduce((a, b) => a + b, 0) & 255) !== 0) fail('checksum mismatch');
        const count = v[0], addr = (v[1] << 8) | v[2], type = v[3];
        if (type === 0) {
          const start = base + addr, end = start + count;
          if (count) { records.push({ start, data: v.slice(4, 4 + count) }); min = Math.min(min, start); max = Math.max(max, end); }
        } else if (type === 1) {
          if (count !== 0 || addr !== 0) fail('invalid EOF record');
          eof = true;
        } else if (type === 2 || type === 4) {
          const value = (v[4] << 8) | v[5];
          base = type === 2 ? value * 16 : value * 65536;
        }
      }
      if (!records.length) throw new Error('no data records');
      const output = new Uint8Array(max - min);
      for (const r of records) output.set(r.data, r.start - min);
      return { output, start: min, end: max - 1 };
    }

    findExecutable(cmdToken) {
      const explicitLoc = this.vfs.parseDriveAndPath(cmdToken);
      const tryLoc = (loc) => {
        if (!loc) return null;
        const parent = this.shellParent(loc.path);
        const hasExt = parent.name.includes('.');
        if (hasExt) {
          const e = this.vfs.getEntry(loc.drive, loc.path);
          if (e && !e.isDir && (e.name.endsWith('.COM') || e.name.endsWith('.BAT') || e.name.endsWith('.BAS'))) {
            const kind = e.name.endsWith('.COM') ? 'COM' : (e.name.endsWith('.BAT') ? 'BAT' : 'BAS');
            return { drive: loc.drive, entry: e, kind };
          }
          return null;
        }
        const com = this.vfs.getEntry(loc.drive, loc.path + '.COM');
        if (com && !com.isDir) return { drive: loc.drive, entry: com, kind: 'COM' };
        const bat = this.vfs.getEntry(loc.drive, loc.path + '.BAT');
        if (bat && !bat.isDir) return { drive: loc.drive, entry: bat, kind: 'BAT' };
        return null;
      };

      const direct = tryLoc(explicitLoc);
      if (direct) return direct;

      // Search PATH environment variable if no explicit path separator/drive
      if (!/[\\/:]/.test(cmdToken)) {
        const pathVar = this.kernel.dos2Environment.get('PATH') || '';
        for (const dirSpec of pathVar.split(';').map((s) => s.trim()).filter(Boolean)) {
          const joined = dirSpec.replace(/[\\/]$/, '') + '/' + cmdToken;
          const hit = tryLoc(this.vfs.parseDriveAndPath(joined));
          if (hit) return hit;
        }
      }
      return null;
    }

    async runBatch(file, args) {
      if (this.batch) throw new Error('Nested BAT files are not supported');
      const eof = file.data.indexOf(0x1A);
      const bytes = eof < 0 ? file.data : file.data.subarray(0, eof);
      const lines = new TextDecoder().decode(bytes).split(/\r\n?|\n/);
      const batch = { echo: true, cancelled: false, resume: null };
      this.batch = batch;
      if (this.terminal) this.terminal.isWaitingInput = false;
      let lineNumber = 0;
      try {
        for (const line of lines) {
          lineNumber++;
          if (lineNumber % 32 === 0) await new Promise((r) => setTimeout(r, 0));
          if (batch.cancelled) break;
          const quiet = line.trimStart().startsWith('@');
          const raw = line.trim().replace(/^@/, '').trimStart();
          if (!raw || /^REM(?:\s|$)/i.test(raw) || raw.startsWith('::')) continue;
          const command = this.expandLine(raw, args).trim();
          if (!command) continue;
          if (batch.echo && !quiet && this.terminal) {
            this.terminal.print(this.getPromptStr() + command + '\r\n');
          }
          await this.executeCommand(command);
          if (!batch.cancelled && (this.comActive || this.isViOpen() || (this.terminal && this.terminal.inputMode === 'copy_con'))) {
            await new Promise((resolve) => { batch.resume = resolve; });
            batch.resume = null;
          }
        }
      } catch (err) {
        if (this.terminal) this.terminal.print(`BAT ${file.name} line ${lineNumber}: ${err.message}\r\n`);
      } finally {
        this.batch = null;
        if (this.terminal) {
          this.terminal.setPrompt(this.getPromptStr());
          this.terminal.showPrompt();
        }
      }
    }

    abort() {
      this.abortRequested = true;
      if (this.batch) {
        this.batch.cancelled = true;
        if (this.batch.resume) this.batch.resume();
      }
      const cpu = this.getCpu();
      if (cpu) {
        cpu.halted = true;
        cpu.waitingForInterrupt = false;
        cpu.waitingForKey = false;
      }
      if (this.kernel) this.kernel.dosWaiting = null;
    }

    async executeCom(file, rawTail, argParts) {
      const cpu = this.getCpu();
      if (!cpu) return;
      this.abortRequested = false;
      this.comActive = true;
      this.graphicsActive = false;
      if (this.terminal) this.terminal.isWaitingInput = false;

      this.kernel.prepareCom(cpu, file.data, rawTail, argParts[0], argParts[1]);
      this.onComStart(file);

      const nowFn = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
      let nextFrameMs = nowFn();
      cpu.lastTickMs = nextFrameMs;

      try {
        while (!cpu.halted && !this.abortRequested) {
          if (this.kernel.dosWaiting !== null) {
            await new Promise((r) => setTimeout(r, 16));
            continue;
          }
          // When MSX graphics mode is active, respect clockHz (e.g. 3.58MHz for games like SPC2.COM);
          // for pure CLI tools (BDS C, M80, MSX-C 1.2, Z80ASM, ZSM), run at full speed!
          const hz = this.graphicsActive ? cpu.clockHz : 0;

          if (!hz || hz <= 0) {
            let steps = 0;
            const t0 = nowFn();
            while (!cpu.halted && !this.abortRequested && this.kernel.dosWaiting === null && steps < 25000) {
              if (!cpu.step()) {
                if (cpu.waitingForInterrupt) {
                  if (cpu.host && cpu.host.display && cpu.host.display.flushGfx) cpu.host.display.flushGfx();
                  await new Promise((r) => setTimeout(r, 8));
                  cpu.tickVBlank(nowFn());
                  break;
                }
                if (cpu.waitingForKey) {
                  cpu.tickVBlank(nowFn());
                  await new Promise((r) => setTimeout(r, 16));
                  cpu.waitingForKey = false;
                  break;
                }
                break;
              }
              steps++;
              if ((steps & 4095) === 0) {
                const now = nowFn();
                cpu.tickVBlank(now);
                if (now - t0 > 12) break;
              }
            }
            if (this.graphicsActive && cpu.host && cpu.host.display && cpu.host.display.flushGfx) {
              cpu.host.display.flushGfx();
            }
            if (!cpu.halted && !this.abortRequested) {
              await new Promise((r) => setTimeout(r, 0));
            }
          } else {
            const frameTStates = Math.max(1000, Math.round(hz / 60));
            const targetT = cpu.tStates + frameTStates;
            while (!cpu.halted && !this.abortRequested && this.kernel.dosWaiting === null && cpu.tStates < targetT) {
              if (!cpu.step()) {
                if (cpu.waitingForInterrupt) {
                  cpu.tStates = targetT;
                  break;
                }
                if (cpu.waitingForKey) {
                  await new Promise((r) => setTimeout(r, 16));
                  cpu.waitingForKey = false;
                  break;
                }
                break;
              }
            }
            cpu.tickVBlankTicks(1);
            if (cpu.host && cpu.host.display && cpu.host.display.flushGfx) cpu.host.display.flushGfx();
            nextFrameMs += 1000 / 60;
            const now = nowFn();
            const delay = nextFrameMs - now;
            if (delay > 1) await new Promise((r) => setTimeout(r, Math.min(delay, 34)));
            else {
              if (delay < -100) nextFrameMs = now;
              await new Promise((r) => setTimeout(r, 0));
            }
          }
        }
      } finally {
        this.kernel.flushAll();
        cpu.dos2Hook = null;
        cpu.msxDosActive = false;
        this.comActive = false;
        this.onComEnd(file, this.abortRequested);
        if (this.terminal) {
          this.terminal.print('\r\n');
          this.terminal.setPrompt(this.getPromptStr());
          if (this.batch && !this.batch.cancelled && this.batch.resume) {
            this.batch.resume();
          } else {
            this.terminal.showPrompt();
          }
        }
      }
    }

    async unpackBdscZip(bytes) {
      const BDSC_FILES = ['CC.COM', 'CC2.COM', 'CLINK.COM', 'C.CCC', 'DEFF.CRL', 'DEFF2.CRL', 'STDIO.H'];
      const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      const u16 = (p) => view[p] | (view[p + 1] << 8);
      const u32 = (p) => (view[p] | (view[p + 1] << 8) | (view[p + 2] << 16) | (view[p + 3] << 24)) >>> 0;
      let end = -1;
      for (let p = view.length - 22; p >= Math.max(0, view.length - 65557); p--) {
        if (u32(p) === 0x06054b50 && p + 22 + u16(p + 20) <= view.length) { end = p; break; }
      }
      if (end < 0) throw new Error('Invalid ZIP: end record not found');
      if (u16(end + 4) || u16(end + 6)) throw new Error('Multi-disk ZIP is unsupported');
      const count = u16(end + 10), cdSize = u32(end + 12), cdPos = u32(end + 16);
      if (count > 100 || cdPos + cdSize > view.length) throw new Error('Invalid ZIP directory');
      const result = new Map();
      let p = cdPos;
      for (let i = 0; i < count; i++) {
        if (p + 46 > view.length || u32(p) !== 0x02014b50) throw new Error('Invalid ZIP entry');
        const flags = u16(p + 8), method = u16(p + 10), size = u32(p + 20), rawSize = u32(p + 24);
        const nameLen = u16(p + 28), extra = u16(p + 30), comment = u16(p + 32);
        const next = p + 46 + nameLen + extra + comment;
        if (next > view.length) throw new Error('Truncated ZIP entry');
        const name = new TextDecoder('utf-8').decode(view.subarray(p + 46, p + 46 + nameLen)).toUpperCase();
        if (BDSC_FILES.includes(name)) {
          if (result.has(name)) throw new Error('Duplicate ZIP entry: ' + name);
          if (flags & 1) throw new Error('Encrypted ZIP unsupported');
          if (rawSize > 8 * 1024 * 1024 || size > 8 * 1024 * 1024) throw new Error('ZIP entry too large');
          const off = u32(p + 42);
          if (off + 30 > view.length || u32(off) !== 0x04034b50) throw new Error('Invalid ZIP local header');
          const dataPos = off + 30 + u16(off + 26) + u16(off + 28);
          if (dataPos + size > view.length) throw new Error('Truncated ZIP data');
          const stored = view.subarray(dataPos, dataPos + size);
          let data;
          if (method === 0) {
            data = new Uint8Array(stored);
          } else if (method === 8) {
            if (typeof DecompressionStream === 'undefined') throw new Error('ZIP deflate is unavailable in this browser');
            const stream = new Blob([stored]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
            data = new Uint8Array(await new Response(stream).arrayBuffer());
          } else {
            throw new Error('Unsupported ZIP compression method: ' + method);
          }
          if (data.length !== rawSize) throw new Error('Incorrect ZIP entry size: ' + name);
          result.set(name, data);
        }
        p = next;
      }
      const missing = BDSC_FILES.filter((n) => !result.has(n));
      if (missing.length) throw new Error('Missing BDS C files: ' + missing.join(', '));
      return result;
    }

    async loadBdsc() {
      const term = this.terminal;
      if (this.bdscLoading) {
        if (term) term.print('BDS C load already running\r\n');
        return;
      }
      this.bdscLoading = true;
      try {
        const b64Raw = this.getBdscBase64();
        if (!b64Raw) throw new Error('bdsc.js not found or BDSC_ZIP_BASE64 is missing');
        const base64 = b64Raw.replace(/\s/g, '');
        const decoded = atob(base64);
        const bytes = new Uint8Array(decoded.length);
        for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
        const entries = await this.unpackBdscZip(bytes);
        const drv = this.vfs.currentDrive;
        const dest = this.vfs.getCurrentDir(drv);
        for (const [fname, fdata] of entries.entries()) {
          await this.vfs.putFileInDir(drv, dest, fname, fdata);
        }
        if (term) term.print(`7 BDS C file(s) loaded into ${drv}:${dest.replace(/\//g, '\\')}\r\n`);
      } catch (e) {
        if (term) term.print('Load BDS C failed: ' + e.message + '\r\n');
      } finally {
        this.bdscLoading = false;
      }
    }

    async executeCommand(cmd) {
      const term = this.terminal;
      const showPrompt = () => {
        if (!term) return;
        term.setPrompt(this.getPromptStr());
        if (!this.batch) term.showPrompt();
      };

      const raw = (this.batch ? cmd : this.expandLine(cmd)).trim();
      const parts = raw.split(/\s+/).filter(Boolean);
      const name = (parts[0] || '').toUpperCase();
      if (!name) { showPrompt(); return; }

      // Drive switch: A: / B: / C:
      if (/^[A-C]:$/.test(name) && parts.length === 1) {
        const drv = name[0];
        if (!this.vfs.isDriveReady(drv)) {
          term.print(`Drive ${drv}: not ready (insert a .DSK/.ZIP first)\r\n`);
        } else {
          this.vfs.currentDrive = drv;
          this.onDriveChange(drv);
        }
        showPrompt();
        return;
      }

      if (name === 'BASIC' || name === 'EXIT') {
        if (this.batch) this.batch.cancelled = true;
        this.onExitToBasic();
        return;
      }

      if (name === 'VER') {
        term.print('MSX-DOS 2 Like (R800 / 256KB Mapper)\r\n');
        term.print('Drives: A:/B: Floppy (.DSK/.ZIP), C: Persistent Browser Storage\r\n');
        showPrompt();
        return;
      }

      if (name === 'SET') {
        const arg = raw.slice(name.length).trimStart();
        const env = this.kernel.dos2Environment;
        if (!arg) {
          for (const [k, v] of env) term.print(`${k}=${v}\r\n`);
        } else {
          const eq = arg.indexOf('=');
          const key = (eq < 0 ? arg : arg.slice(0, eq)).trim().toUpperCase();
          if (eq < 0) {
            term.print((env.has(key) ? `${key}=${env.get(key)}` : `Undefined variable: ${key}`) + '\r\n');
          } else {
            const err = this.kernel.setEnvironment(key, arg.slice(eq + 1));
            if (err) term.print((err === 0xBF ? 'Value too long' : 'Invalid variable name') + '\r\n');
          }
        }
        showPrompt();
        return;
      }

      if (name === 'REM' || name === 'ECHO' || name === 'ECHO.') {
        const msg = raw.slice(name.length).trimStart();
        if (name === 'ECHO' || name === 'ECHO.') {
          if (this.batch && /^(on|off)$/i.test(msg)) {
            this.batch.echo = msg.toUpperCase() === 'ON';
          } else {
            term.print(msg + '\r\n');
          }
        }
        showPrompt();
        return;
      }

      if (name === 'CLS') {
        term.clear();
        showPrompt();
        return;
      }

      if (name === 'COLRESET') {
        if (typeof this.onResetPalette === 'function') {
          this.onResetPalette();
        } else {
          const cpu = typeof this.getCpu === 'function' ? this.getCpu() : null;
          if (cpu) {
            cpu.vdpPaletteIdx = 0;
            cpu.vdpPaletteSecond = false;
            if (cpu.memory) {
              cpu.memory[0xF3E9] = 15;
              cpu.memory[0xF3EA] = 4;
              cpu.memory[0xF3EB] = 4;
            }
            if (cpu.vdpRegs) cpu.vdpRegs[7] = 0xF4;
            if (cpu.display) {
              if (typeof cpu.display.restorePalette === 'function') cpu.display.restorePalette();
              if (typeof cpu.display.setColor === 'function') cpu.display.setColor(15, 4, 4);
            }
          }
        }
        term.print('Colors & palette restored (15,4,4).\r\n');
        showPrompt();
        return;
      }

      if (name === 'DIR' || name === 'LS') {
        const dirOnly = parts.slice(1).some((p) => p.toUpperCase() === '/AD');
        const pathArgs = parts.slice(1).filter((p) => p.toUpperCase() !== '/AD');
        if (pathArgs.length > 1) {
          term.print('Usage: DIR [path|mask] [/AD]\r\n');
          showPrompt();
          return;
        }
        const query = this.shellFileMatches(pathArgs[0] || '*.*');
        if (!query) {
          term.print('Drive or path not found\r\n');
          showPrompt();
          return;
        }
        const items = dirOnly ? query.matches.filter((i) => i.isDir) : query.matches;
        const dosPath = query.dir === '/' ? '\\' : query.dir.replace(/\//g, '\\');
        term.print(` Volume in drive ${query.drive} has no label\r\n Directory of ${query.drive}:${dosPath}\r\n\r\n`);
        let totalBytes = 0;
        for (const item of items) {
          const stamp = Number.isFinite(item.modifiedAt)
            ? (() => {
                const d = new Date(item.modifiedAt);
                const pad = (n) => String(n).padStart(2, '0');
                return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
              })()
            : '----/--/-- --:--';
          if (item.isDir) {
            term.print(`${stamp}  <DIR>       ${item.name}\r\n`);
          } else {
            const size = item.data ? item.data.length : 0;
            term.print(`${stamp}  ${size.toString().padStart(10, ' ')}  ${item.name}\r\n`);
            totalBytes += size;
          }
        }
        if (!items.length) term.print('File not found\r\n');
        else term.print(`\r\n       ${items.length} File(s)    ${totalBytes} bytes\r\n`);
        showPrompt();
        return;
      }

      if (name === 'DEL' || name === 'ERASE') {
        if (!parts[1]) { term.print('Invalid parameter\r\n'); showPrompt(); return; }
        const query = this.shellFileMatches(parts[1]);
        if (!query) { term.print('Path not found\r\n'); showPrompt(); return; }
        let deleted = 0;
        for (const item of query.matches) {
          if (item.isDir) continue;
          if (await this.vfs.deleteEntry(query.drive, item.fullPath)) deleted++;
        }
        if (!deleted) term.print('File not found\r\n');
        showPrompt();
        return;
      }

      if (name === 'REN' || name === 'RENAME') {
        if (parts.length !== 3) { term.print('Usage: REN oldname newname\r\n'); showPrompt(); return; }
        const src = this.vfs.parseDriveAndPath(parts[1]);
        const entry = src ? this.vfs.getEntry(src.drive, src.path) : null;
        if (!entry) { term.print('File not found\r\n'); showPrompt(); return; }
        const newName = parts[2].toUpperCase().trim();
        if (/[\\/:*?]/.test(newName)) { term.print('Invalid filename\r\n'); showPrompt(); return; }
        const parent = this.shellParent(src.path);
        const destPath = (parent.dir === '/' ? '/' : parent.dir + '/') + newName;
        if (!this.kernel.dos2MoveEntry(src.drive, src.path, destPath)) {
          term.print('Cannot rename file\r\n');
        }
        showPrompt();
        return;
      }

      if (name === 'MD' || name === 'MKDIR') {
        if (!parts[1]) { term.print('Invalid parameter\r\n'); showPrompt(); return; }
        const loc = this.vfs.parseDriveAndPath(parts[1]);
        if (!loc || loc.drive !== 'C') {
          term.print('Subdirectories are supported on drive C:\r\n');
        } else if (this.vfs.getEntry(loc.drive, loc.path)) {
          term.print('Directory already exists\r\n');
        } else {
          await this.vfs.createDir(loc.drive, loc.path);
        }
        showPrompt();
        return;
      }

      if (name === 'CD' || name === 'CHDIR') {
        const target = parts[1];
        if (!target) {
          const d = this.vfs.currentDrive;
          const cur = this.vfs.getCurrentDir(d);
          term.print(`${d}:${cur === '/' ? '\\' : cur.replace(/\//g, '\\')}\r\n`);
        } else {
          const loc = this.vfs.parseDriveAndPath(target);
          if (loc && this.shellDirExists(loc.drive, loc.path)) {
            this.vfs.setCurrentDir(loc.drive, loc.path);
          } else {
            term.print('Path not found\r\n');
          }
        }
        showPrompt();
        return;
      }

      if (name === 'RD' || name === 'RMDIR') {
        if (!parts[1]) { term.print('Invalid parameter\r\n'); showPrompt(); return; }
        const loc = this.vfs.parseDriveAndPath(parts[1]);
        const entry = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
        if (!entry || !entry.isDir) {
          term.print('Path not found\r\n');
        } else if (this.vfs.getEntriesInDir(loc.drive, loc.path).length > 0) {
          term.print('Directory not empty\r\n');
        } else {
          await this.vfs.deleteEntry(loc.drive, loc.path);
        }
        showPrompt();
        return;
      }

      if (name === 'COPY' || name === 'CP') {
        const fromCon = parts[1]?.toUpperCase() === 'CON';
        if (parts.length !== 3 && (parts.length !== 2 || fromCon)) {
          term.print('Usage: COPY source [destination] | COPY CON filename\r\n');
          showPrompt();
          return;
        }
        if (fromCon) {
          const target = this.vfs.parseDriveAndPath(parts[2]);
          if (!target) { term.print('Invalid drive or path\r\n'); showPrompt(); return; }
          const loc = this.shellParent(target.path);
          if (!loc.name || !this.shellDirExists(target.drive, loc.dir)) {
            term.print('Path not found\r\n'); showPrompt(); return;
          }
          term.startCopyCon(`${target.drive}:${target.path}`);
          return;
        }
        const src = this.vfs.parseDriveAndPath(parts[1]);
        const dst = parts[2]
          ? this.vfs.parseDriveAndPath(parts[2])
          : { drive: this.vfs.currentDrive, path: this.vfs.getCurrentDir(this.vfs.currentDrive) };
        if (!src || !dst || /[*?]/.test(parts[1] + (parts[2] || ''))) {
          term.print('Invalid parameter or drive\r\n'); showPrompt(); return;
        }
        const source = this.vfs.getEntry(src.drive, src.path);
        if (!source || source.isDir) { term.print('File not found\r\n'); showPrompt(); return; }
        const dstIsDir = this.shellDirExists(dst.drive, dst.path);
        const outPath = dstIsDir
          ? (dst.path === '/' ? '/' : dst.path + '/') + source.name
          : dst.path;
        const out = this.shellParent(outPath);
        if (!out.name || !this.shellDirExists(dst.drive, out.dir)) {
          term.print('Path not found\r\n'); showPrompt(); return;
        }
        if ((src.drive === dst.drive && src.path === outPath) || this.vfs.getEntry(dst.drive, outPath)?.isDir) {
          term.print('Cannot copy file onto itself or directory\r\n'); showPrompt(); return;
        }
        await this.vfs.putFileInDir(dst.drive, out.dir, out.name, new Uint8Array(source.data));
        term.print('        1 File(s) copied\r\n');
        showPrompt();
        return;
      }

      if (name === 'TYPE') {
        const loc = parts[1] ? this.vfs.parseDriveAndPath(parts[1]) : null;
        const f = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
        if (f && !f.isDir) {
          const eof = f.data.indexOf(0x1A);
          const bytes = eof >= 0 ? f.data.subarray(0, eof) : f.data;
          term.print(new TextDecoder().decode(bytes) + '\r\n');
        } else {
          term.print('File not found\r\n');
        }
        showPrompt();
        return;
      }

      if (name === 'DUMP') {
        if (parts.length !== 2 || /[*?]/.test(parts[1])) { term.print('Usage: DUMP filename\r\n'); showPrompt(); return; }
        const loc = this.vfs.parseDriveAndPath(parts[1]);
        const f = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
        if (!f || f.isDir) { term.print('File not found\r\n'); showPrompt(); return; }
        for (let off = 0; off < f.data.length; off += 16) {
          const slice = f.data.subarray(off, off + 16);
          const hex = Array.from(slice, (x) => x.toString(16).toUpperCase().padStart(2, '0')).join(' ').padEnd(47, ' ');
          const asc = Array.from(slice, (x) => (x >= 0x20 && x <= 0x7E ? String.fromCharCode(x) : '.')).join('');
          term.print(off.toString(16).toUpperCase().padStart(8, '0') + ':' + hex + '   ' + asc + '\r\n');
        }
        showPrompt();
        return;
      }

      if (name === 'CR0D0A') {
        if (parts.length !== 2 || /[*?]/.test(parts[1])) { term.print('Usage: CR0D0A filename\r\n'); showPrompt(); return; }
        const loc = this.vfs.parseDriveAndPath(parts[1]);
        const f = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
        if (!f || f.isDir) { term.print('File not found\r\n'); showPrompt(); return; }
        const src = f.data;
        let added = 0;
        for (let i = 0; i < src.length; i++) if (src[i] === 0x0A && (i === 0 || src[i - 1] !== 0x0D)) added++;
        if (added) {
          const conv = new Uint8Array(src.length + added);
          let out = 0;
          for (let i = 0; i < src.length; i++) {
            if (src[i] === 0x0A && (i === 0 || src[i - 1] !== 0x0D)) conv[out++] = 0x0D;
            conv[out++] = src[i];
          }
          const parent = this.shellParent(loc.path);
          await this.vfs.putFileInDir(loc.drive, parent.dir, parent.name, conv);
        }
        term.print(`Converted ${added} LF line ending(s)\r\n`);
        showPrompt();
        return;
      }

      if (name === 'IHEX2COM') {
        if (parts.length !== 2 || /[*?]/.test(parts[1])) { term.print('Usage: IHEX2COM filename[.HEX]\r\n'); showPrompt(); return; }
        const supplied = this.vfs.parseDriveAndPath(parts[1]);
        if (!supplied) { term.print('Invalid drive or path\r\n'); showPrompt(); return; }
        const loc = this.shellParent(supplied.path);
        const dot = loc.name.lastIndexOf('.');
        const stem = dot > 0 ? loc.name.slice(0, dot) : loc.name;
        const inputPath = dot > 0 ? supplied.path : supplied.path + '.HEX';
        const input = this.vfs.getEntry(supplied.drive, inputPath);
        if (!input || input.isDir) { term.print('File not found\r\n'); showPrompt(); return; }
        try {
          const res = this.intelHexToBinary(input.data);
          await this.vfs.putFileInDir(supplied.drive, loc.dir, stem + '.COM', res.output);
          term.print(`Created ${stem}.COM (${res.output.length} bytes, HEX ${res.start.toString(16).toUpperCase()}-${res.end.toString(16).toUpperCase()})\r\n`);
        } catch (e) {
          term.print('IHEX2COM: ' + e.message + '\r\n');
        }
        showPrompt();
        return;
      }

      if (name === 'LOADBDSC') {
        await this.loadBdsc();
        showPrompt();
        return;
      }

      if (name === 'VI') {
        const encAliases = new Map([
          ['utf8', 'utf8'], ['utf-8', 'utf8'], ['65001', 'utf8'], ['cp65001', 'utf8'],
          ['sjis', 'sjis'], ['cp932', 'sjis'], ['932', 'sjis'], ['shift_jis', 'sjis'],
          ['shift-jis', 'sjis'], ['windows-31j', 'sjis']
        ]);
        if (parts.length === 1) {
          if (!this.onOpenVi(null, null)) showPrompt();
          return;
        }
        const opt = /^\+\+enc=(.+)$/i.exec(parts[1]);
        const encoding = opt ? encAliases.get(opt[1].toLowerCase()) : null;
        if (opt && !encoding) {
          term.print('vi: unsupported encoding ' + opt[1] + '\r\n');
          showPrompt();
          return;
        }
        const filename = parts[opt ? 2 : 1];
        if (!filename) {
          if (opt && parts.length === 2) {
            if (!this.onOpenVi(null, encoding)) showPrompt();
            return;
          }
          term.print('Usage: VI [++enc=sjis|utf8] [filename]\r\n');
          showPrompt();
          return;
        }
        if (parts.length !== (opt ? 3 : 2) || /[*?]/.test(filename)) {
          term.print('Usage: VI [++enc=sjis|utf8] [filename]\r\n');
          showPrompt();
          return;
        }
        const loc = this.vfs.parseDriveAndPath(filename);
        const parent = loc ? this.shellParent(loc.path) : null;
        if (!loc || !parent.name || !this.shellDirExists(loc.drive, parent.dir)) {
          term.print('Path not found\r\n');
          showPrompt();
          return;
        }
        if (!this.onOpenVi(loc, encoding)) showPrompt();
        return;
      }

      if (name === 'BLOAD') {
        const rawArgs = raw.slice(parts[0].length).trim();
        if (!rawArgs) {
          term.print('Usage: BLOAD "filename"[,R][,offset]\r\n');
          showPrompt();
          return;
        }
        if (typeof this.onBloadInBasic === 'function') {
          await this.onBloadInBasic(rawArgs);
          return;
        }
        term.print('BLOAD is not available\r\n');
        showPrompt();
        return;
      }

      if (name === 'DOWNLOAD') {
        if (parts.length !== 2 || /[*?]/.test(parts[1])) {
          term.print('Usage: DOWNLOAD filename\r\n');
        } else {
          const loc = this.vfs.parseDriveAndPath(parts[1]);
          const f = loc ? this.vfs.getEntry(loc.drive, loc.path) : null;
          if (!f || f.isDir || !this.onDownloadFile(f)) term.print('File not found\r\n');
        }
        showPrompt();
        return;
      }

      if (name === 'HELP') {
        term.print(
          'MSX-DOS 2 Like Shell Commands:\r\n' +
          '  A: / B: / C:                    Switch drive (A:/B: floppy, C: browser storage)\r\n' +
          '  DIR [path|mask] [/AD], LS       List files (/AD: directories only)\r\n' +
          '  COPY src [dst], COPY CON file   Copy file (supports cross-drive) / create text (^Z+Enter)\r\n' +
          '  TYPE file / DUMP file           Display text / hexadecimal dump\r\n' +
          '  DEL mask / REN old new          Delete / rename files\r\n' +
          '  MD dir / CD [dir] / RD dir      Create / change / remove directory (on C:)\r\n' +
          '  CR0D0A file / IHEX2COM file     Convert LF->CRLF / Intel HEX -> .COM\r\n' +
          '  DOWNLOAD file                   Save file to PC\r\n' +
          '  VI [++enc=sjis|utf8] [filename] Open editor (:help, :set fenc=sjis|utf8, :w, :q!)\r\n' +
          '  LOADBDSC                        Load BDS C from bdsc.js into current drive/dir\r\n' +
          '  SET [NAME[=value]] / ECHO / REM Environment variables & batch utilities\r\n' +
          '  name[.COM] / name[.BAT] [args]  Run CP/M, MSX-DOS 1/2 .COM or .BAT\r\n' +
          '  CLS / COLRESET / VER / HELP     Clear screen / reset color palette / version / help\r\n' +
          '  BASIC / EXIT                    Return to MSX-BASIC\r\n' +
          '  BLOAD "file"[,R][,off]          Switch to MSX-BASIC and execute BLOAD\r\n' +
          '  xxxx.BAS                        Switch to MSX-BASIC and execute xxxx.BAS\r\n'
        );
        showPrompt();
        return;
      }

      // Otherwise look up .COM, .BAT, or explicit .BAS executable
      const found = this.findExecutable(parts[0]);
      if (found && found.kind === 'BAT') {
        await this.runBatch(found.entry, parts);
        return;
      }
      if (found && found.kind === 'COM') {
        const rawArgs = raw.slice(parts[0].length).trim();
        await this.executeCom(found.entry, rawArgs, parts.slice(1));
        return;
      }
      if (found && found.kind === 'BAS') {
        if (typeof this.onRunBasInBasic === 'function') {
          await this.onRunBasInBasic(found);
          return;
        }
        term.print('BASIC is not available\r\n');
        showPrompt();
        return;
      }

      if (this.batch) throw new Error('Bad command or file name: ' + parts[0]);
      term.print('Bad command or file name\r\n');
      showPrompt();
    }
  }

  /* --------------------------------------------------------------------------
   * Export to browser global & CommonJS (Node.js test harness)
   * -------------------------------------------------------------------------- */
  const exportsObj = { MSXDos2VFS, MSXDos2Kernel, MSXDos2Shell };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObj;
  }
  if (globalScope && typeof globalScope === 'object') {
    globalScope.MSXDos2VFS = MSXDos2VFS;
    globalScope.MSXDos2Kernel = MSXDos2Kernel;
    globalScope.MSXDos2Shell = MSXDos2Shell;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
