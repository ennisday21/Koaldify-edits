/* ==========================================================================
   Koaldify Edits v1.0 — 100% Local, Offline-Capable Indie Creative Studio
   Zero external CDNs • Zero watermarks • Zero ads • Pure-JS GIF89a Encoder
   ========================================================================== */
(() => {
  'use strict';

  /* ---------- Safe Storage Helpers ---------- */
  const ls = {
    get(key, fallback = null) {
      try {
        const raw = localStorage.getItem(key);
        return raw !== null ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    },
    set(key, val) {
      try {
        localStorage.setItem(key, JSON.stringify(val));
        return true;
      } catch (_) {
        return false;
      }
    }
  };

  /* ---------- IndexedDB Project Store (with localStorage fallback) ---------- */
  const ProjectDB = {
    dbName: 'koaldify_edits_db_v1',
    storeName: 'projects',
    db: null,
    mode: 'IndexedDB',

    init() {
      return new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') {
          this.mode = 'localStorage';
          return resolve(this.mode);
        }
        try {
          const req = indexedDB.open(this.dbName, 1);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(this.storeName)) {
              db.createObjectStore(this.storeName, { keyPath: 'id' });
            }
          };
          req.onsuccess = (e) => {
            this.db = e.target.result;
            this.mode = 'IndexedDB';
            resolve(this.mode);
          };
          req.onerror = () => {
            this.mode = 'localStorage';
            resolve(this.mode);
          };
        } catch (_) {
          this.mode = 'localStorage';
          resolve(this.mode);
        }
      });
    },

    list() {
      return new Promise((resolve) => {
        if (this.db) {
          try {
            const tx = this.db.transaction(this.storeName, 'readonly');
            const req = tx.objectStore(this.storeName).getAll();
            req.onsuccess = () => {
              const items = (req.result || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
              resolve(items);
            };
            req.onerror = () => resolve(ls.get('koaldify_projects_fallback', []));
            return;
          } catch (_) { /* fall through */ }
        }
        const items = ls.get('koaldify_projects_fallback', []);
        resolve(items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
      });
    },

    save(record) {
      return new Promise((resolve, reject) => {
        if (this.db) {
          try {
            const tx = this.db.transaction(this.storeName, 'readwrite');
            const req = tx.objectStore(this.storeName).put(record);
            req.onsuccess = () => resolve(true);
            req.onerror = () => reject(new Error('IndexedDB write failed (storage may be full).'));
            return;
          } catch (_) { /* fall through */ }
        }
        const list = ls.get('koaldify_projects_fallback', []);
        const idx = list.findIndex((p) => p.id === record.id);
        if (idx >= 0) list[idx] = record;
        else list.unshift(record);
        if (ls.set('koaldify_projects_fallback', list)) resolve(true);
        else reject(new Error('Browser storage quota exceeded. Try exporting a JSON backup instead.'));
      });
    },

    remove(id) {
      return new Promise((resolve) => {
        if (this.db) {
          try {
            const tx = this.db.transaction(this.storeName, 'readwrite');
            const req = tx.objectStore(this.storeName).delete(id);
            req.onsuccess = () => resolve(true);
            req.onerror = () => resolve(false);
            return;
          } catch (_) { /* fall through */ }
        }
        const list = ls.get('koaldify_projects_fallback', []).filter((p) => p.id !== id);
        ls.set('koaldify_projects_fallback', list);
        resolve(true);
      });
    }
  };

  /* ---------- Pure-JS Offline Animated GIF89a Encoder ---------- */
  // Supports median-cut quantization (<= 256 colors), nearest-color cache,
  // LZW compression, and NETSCAPE2.0 infinite looping.
  const GifEncoder = (() => {
    function ByteWriter() {
      this.bytes = [];
    }
    ByteWriter.prototype.writeByte = function (b) {
      this.bytes.push(b & 0xff);
    };
    ByteWriter.prototype.writeShort = function (s) {
      this.bytes.push(s & 0xff, (s >> 8) & 0xff);
    };
    ByteWriter.prototype.writeBytes = function (arr) {
      for (let i = 0; i < arr.length; i++) this.bytes.push(arr[i] & 0xff);
    };
    ByteWriter.prototype.writeString = function (str) {
      for (let i = 0; i < str.length; i++) this.bytes.push(str.charCodeAt(i) & 0xff);
    };
    ByteWriter.prototype.toUint8Array = function () {
      return new Uint8Array(this.bytes);
    };

    function medianCutQuantize(rgba, maxColors) {
      const pixelCount = rgba.length / 4;
      const step = Math.max(1, Math.floor(pixelCount / 16000));
      const samples = [];
      for (let i = 0; i < pixelCount; i += step) {
        const o = i * 4;
        if (rgba[o + 3] < 16) continue;
        samples.push([rgba[o], rgba[o + 1], rgba[o + 2]]);
      }
      if (samples.length === 0) {
        return { palette: [[0, 0, 0], [255, 255, 255]], colorTableSize: 2, depth: 1 };
      }

      const boxes = [samples];
      while (boxes.length < maxColors) {
        let bestIdx = -1;
        let bestRange = -1;
        let bestCh = 0;
        for (let i = 0; i < boxes.length; i++) {
          const box = boxes[i];
          if (box.length < 2) continue;
          let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
          for (let j = 0; j < box.length; j++) {
            const p = box[j];
            if (p[0] < rMin) rMin = p[0];
            if (p[0] > rMax) rMax = p[0];
            if (p[1] < gMin) gMin = p[1];
            if (p[1] > gMax) gMax = p[1];
            if (p[2] < bMin) bMin = p[2];
            if (p[2] > bMax) bMax = p[2];
          }
          const rr = rMax - rMin, gr = gMax - gMin, br = bMax - bMin;
          const m = Math.max(rr, gr, br);
          if (m > bestRange) {
            bestRange = m;
            bestIdx = i;
            bestCh = rr >= gr && rr >= br ? 0 : (gr >= br ? 1 : 2);
          }
        }
        if (bestIdx === -1 || bestRange === 0) break;
        const box = boxes.splice(bestIdx, 1)[0];
        box.sort((a, b) => a[bestCh] - b[bestCh]);
        const mid = box.length >> 1;
        boxes.push(box.slice(0, mid), box.slice(mid));
      }

      const palette = boxes.map((box) => {
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < box.length; i++) {
          r += box[i][0];
          g += box[i][1];
          b += box[i][2];
        }
        const n = box.length || 1;
        return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
      });

      let depth = 1;
      while ((1 << depth) < palette.length && depth < 8) depth++;
      const colorTableSize = 1 << depth;
      while (palette.length < colorTableSize) palette.push([0, 0, 0]);
      return { palette, colorTableSize, depth };
    }

    function mapPixelsToPalette(rgba, palette) {
      const len = rgba.length / 4;
      const indices = new Uint8Array(len);
      const cache = new Int16Array(32768);
      cache.fill(-1);
      const pLen = palette.length;

      for (let i = 0; i < len; i++) {
        const o = i * 4;
        const r = rgba[o];
        const g = rgba[o + 1];
        const b = rgba[o + 2];
        const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        let idx = cache[key];
        if (idx === -1) {
          let bestDist = 0x7fffffff;
          idx = 0;
          for (let j = 0; j < pLen; j++) {
            const p = palette[j];
            const dr = r - p[0];
            const dg = g - p[1];
            const db = b - p[2];
            const dist = dr * dr + dg * dg + db * db;
            if (dist < bestDist) {
              bestDist = dist;
              idx = j;
              if (dist === 0) break;
            }
          }
          cache[key] = idx;
        }
        indices[i] = idx;
      }
      return indices;
    }

    function lzwEncode(indices, minCodeSize) {
      const clearCode = 1 << minCodeSize;
      const eoiCode = clearCode + 1;
      let codeSize = minCodeSize + 1;
      let nextCode = eoiCode + 1;
      let dict = new Map();

      const out = [];
      let curByte = 0;
      let curBits = 0;

      function emit(code) {
        curByte |= (code << curBits);
        curBits += codeSize;
        while (curBits >= 8) {
          out.push(curByte & 0xff);
          curByte >>= 8;
          curBits -= 8;
        }
      }

      emit(clearCode);
      if (indices.length > 0) {
        let prefix = indices[0];
        for (let i = 1; i < indices.length; i++) {
          const k = indices[i];
          const key = (prefix << 8) | k;
          if (dict.has(key)) {
            prefix = dict.get(key);
          } else {
            emit(prefix);
            if (nextCode < 4096) {
              dict.set(key, nextCode++);
              if (nextCode > (1 << codeSize) && codeSize < 12) {
                codeSize++;
              }
            } else {
              emit(clearCode);
              dict = new Map();
              codeSize = minCodeSize + 1;
              nextCode = eoiCode + 1;
            }
            prefix = k;
          }
        }
        emit(prefix);
      }
      emit(eoiCode);
      if (curBits > 0) out.push(curByte & 0xff);
      return out;
    }

    function create(width, height, loopCount = 0) {
      const w = new ByteWriter();
      // Header
      w.writeString('GIF89a');
      // Logical Screen Descriptor
      w.writeShort(width);
      w.writeShort(height);
      w.writeByte(0x70); // No global color table; 8-bit color resolution flag
      w.writeByte(0);    // Background color index
      w.writeByte(0);    // Pixel aspect ratio
      // NETSCAPE2.0 looping extension
      w.writeByte(0x21);
      w.writeByte(0xff);
      w.writeByte(11);
      w.writeString('NETSCAPE2.0');
      w.writeByte(3);
      w.writeByte(1);
      w.writeShort(loopCount);
      w.writeByte(0);

      return {
        width,
        height,
        addFrame(rgba, delayMs) {
          const delayCs = Math.max(2, Math.round((delayMs || 100) / 10));
          const { palette, colorTableSize, depth } = medianCutQuantize(rgba, 256);
          const minCodeSize = Math.max(2, depth);
          const indices = mapPixelsToPalette(rgba, palette);
          const lzwBytes = lzwEncode(indices, minCodeSize);

          // Graphic Control Extension
          w.writeByte(0x21);
          w.writeByte(0xf9);
          w.writeByte(4);
          w.writeByte(0x04); // Disposal method 1 (do not dispose)
          w.writeShort(delayCs);
          w.writeByte(0);    // No transparent color index
          w.writeByte(0);

          // Image Descriptor
          w.writeByte(0x2c);
          w.writeShort(0);
          w.writeShort(0);
          w.writeShort(width);
          w.writeShort(height);
          // Local Color Table flag + size (depth - 1)
          const lctFlag = 0x80 | ((depth - 1) & 0x07);
          w.writeByte(lctFlag);

          // Local Color Table
          for (let i = 0; i < colorTableSize; i++) {
            const c = palette[i];
            w.writeByte(c[0]);
            w.writeByte(c[1]);
            w.writeByte(c[2]);
          }

          // LZW Image Data sub-blocks
          w.writeByte(minCodeSize);
          let pos = 0;
          while (pos < lzwBytes.length) {
            const chunk = Math.min(255, lzwBytes.length - pos);
            w.writeByte(chunk);
            for (let i = 0; i < chunk; i++) w.writeByte(lzwBytes[pos + i]);
            pos += chunk;
          }
          w.writeByte(0); // Block terminator
        },
        finish() {
          w.writeByte(0x3b); // GIF trailer
          return w.toUint8Array();
        }
      };
    }

    return { create };
  })();

  /* ---------- Application State ---------- */
  const CREW_SVGS = {
    koala: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNDAgMjYwIiB3aWR0aD0iMjQwIiBoZWlnaHQ9IjI2MCI+CiAgPCEtLSBTa2F0ZWJvYXJkIHBlZWtpbmcgYmVsb3cgLS0+CiAgPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTIwIDIyOCkgcm90YXRlKC03KSI+CiAgICA8cmVjdCB4PSItODYiIHk9Ii0xMiIgd2lkdGg9IjE3MiIgaGVpZ2h0PSIyMCIgcng9IjEwIiBmaWxsPSIjQTY1RTQ2IiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNiIvPgogICAgPHJlY3QgeD0iLTc4IiB5PSItNiIgd2lkdGg9IjE1NiIgaGVpZ2h0PSI2IiByeD0iMyIgZmlsbD0iI0Y1QjgyRSIgb3BhY2l0eT0iMC42NSIvPgogICAgPGNpcmNsZSBjeD0iLTU0IiBjeT0iMTQiIHI9IjEwIiBmaWxsPSIjNERFRUVBIiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNC41Ii8+CiAgICA8Y2lyY2xlIGN4PSI1NCIgY3k9IjE0IiByPSIxMCIgZmlsbD0iIzRERUVFQSIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjQuNSIvPgogIDwvZz4KICA8IS0tIEVhcnMgLS0+CiAgPGNpcmNsZSBjeD0iNTYiIGN5PSI5NiIgcj0iMzIiIGZpbGw9IiM4RTk1OTkiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI3Ii8+CiAgPGNpcmNsZSBjeD0iNTYiIGN5PSI5NiIgcj0iMTciIGZpbGw9IiNENUM4QzAiLz4KICA8Y2lyY2xlIGN4PSIxODQiIGN5PSI5NiIgcj0iMzIiIGZpbGw9IiM4RTk1OTkiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI3Ii8+CiAgPGNpcmNsZSBjeD0iMTg0IiBjeT0iOTYiIHI9IjE3IiBmaWxsPSIjRDVDOEMwIi8+CiAgPCEtLSBHcmF5IEhvb2RpZSBib2R5IC0tPgogIDxwYXRoIGQ9Ik02OCAxNTggTDE3MiAxNTggTDE4NiAyMTggTDU0IDIxOCBaIiBmaWxsPSIjNjg3Mjc3IiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNyIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPgogIDxwYXRoIGQ9Ik0xMDYgMTY0IEwxMDIgMTk4IE0xMzQgMTY0IEwxMzggMTk4IiBzdHJva2U9IiNGMkI3MDUiIHN0cm9rZS13aWR0aD0iNC41IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz4KICA8cmVjdCB4PSI5MiIgeT0iMTg2IiB3aWR0aD0iNTYiIGhlaWdodD0iMjIiIHJ4PSI4IiBmaWxsPSIjNTI1QjYwIiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNCIvPgogIDwhLS0gSGVhZHBob25lcyBiYW5kIC0tPgogIDxwYXRoIGQ9Ik02MiA4NCBDNjIgMzIsIDE3OCAzMiwgMTc4IDg0IiBmaWxsPSJub25lIiBzdHJva2U9IiMyRDNFNDUiIHN0cm9rZS13aWR0aD0iMTQiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogIDwhLS0gSGVhZCAtLT4KICA8ZWxsaXBzZSBjeD0iMTIwIiBjeT0iMTE2IiByeD0iNTgiIHJ5PSI1MCIgZmlsbD0iIzhFOTU5OSIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjciLz4KICA8IS0tIEJhY2t3YXJkcyByZWQgY2FwIC0tPgogIDxwYXRoIGQ9Ik02OCA5MiBDNzQgNTIsIDE2NiA1MiwgMTcyIDkyIFoiIGZpbGw9IiNCMjIyMjIiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI2LjUiLz4KICA8cmVjdCB4PSIxNDgiIHk9Ijc2IiB3aWR0aD0iMzgiIGhlaWdodD0iMTYiIHJ4PSI4IiBmaWxsPSIjOEExODE4IiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNS41Ii8+CiAgPCEtLSBIZWFkcGhvbmVzIGN1cHMgLS0+CiAgPHJlY3QgeD0iNDQiIHk9Ijg4IiB3aWR0aD0iMjYiIGhlaWdodD0iNDgiIHJ4PSIxMSIgZmlsbD0iIzJBMzk0MCIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjYiLz4KICA8cmVjdCB4PSI1MiIgeT0iOTgiIHdpZHRoPSI5IiBoZWlnaHQ9IjI2IiByeD0iNC41IiBmaWxsPSIjMkVFNkE4Ii8+CiAgPHJlY3QgeD0iMTcwIiB5PSI4OCIgd2lkdGg9IjI2IiBoZWlnaHQ9IjQ4IiByeD0iMTEiIGZpbGw9IiMyQTM5NDAiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI2Ii8+CiAgPHJlY3QgeD0iMTc5IiB5PSI5OCIgd2lkdGg9IjkiIGhlaWdodD0iMjYiIHJ4PSI0LjUiIGZpbGw9IiM0REVFRUEiLz4KICA8IS0tIEV5ZXMgLS0+CiAgPGNpcmNsZSBjeD0iOTgiIGN5PSIxMTIiIHI9IjYuNSIgZmlsbD0iIzBDMTQxOCIvPgogIDxjaXJjbGUgY3g9Ijk2IiBjeT0iMTA5LjUiIHI9IjIuNSIgZmlsbD0iI0ZGRkZGRiIvPgogIDxjaXJjbGUgY3g9IjE0MiIgY3k9IjExMiIgcj0iNi41IiBmaWxsPSIjMEMxNDE4Ii8+CiAgPGNpcmNsZSBjeD0iMTQwIiBjeT0iMTA5LjUiIHI9IjIuNSIgZmlsbD0iI0ZGRkZGRiIvPgogIDwhLS0gRXVjYWx5cHR1cyBsZWFmIC0tPgogIDxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDE0NCAxNDIpIHJvdGF0ZSgtMjApIj4KICAgIDxwYXRoIGQ9Ik0wIDAgQzE0IC0xMiwgMzIgLTgsIDM4IDYgQzIyIDE0LCA4IDEwLCAwIDAgWiIgZmlsbD0iIzJFRTZBOCIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjMuNSIvPgogICAgPHBhdGggZD0iTTMgMSBMMjYgNCIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogIDwvZz4KICA8IS0tIE5vc2UgJiBncmluIC0tPgogIDxlbGxpcHNlIGN4PSIxMjAiIGN5PSIxMjYiIHJ4PSIxNiIgcnk9IjIyIiBmaWxsPSIjMUUyODJDIiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNSIvPgogIDxlbGxpcHNlIGN4PSIxMTQiIGN5PSIxMTgiIHJ4PSI0LjUiIHJ5PSI2IiBmaWxsPSIjNEI1QjYzIi8+CiAgPHBhdGggZD0iTTEwMiAxNTIgUTEyMCAxNjIgMTM4IDE1MCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgo8L3N2Zz4K",
    raccoon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNDAgMjYwIiB3aWR0aD0iMjQwIiBoZWlnaHQ9IjI2MCI+CiAgPCEtLSBTdHJpcGVkIHRhaWwgLS0+CiAgPHBhdGggZD0iTTE2OCAxODggQzIwNiAxODYsIDIxNCAxNDgsIDE5OCAxMzQgQzE4MiAxMjIsIDE2NiAxNTQsIDE1OCAxNzYiIGZpbGw9IiM3RDgyODYiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI2LjUiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz4KICA8cGF0aCBkPSJNMTgwIDE3NiBMMTk1IDE2MiBNMTg2IDE1OCBMMjAwIDE0NiIgc3Ryb2tlPSIjMUUyNDI4IiBzdHJva2Utd2lkdGg9IjgiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogIDwhLS0gRWFycyAtLT4KICA8cG9seWdvbiBwb2ludHM9IjYyLDg0IDUyLDM4IDk4LDY0IiBmaWxsPSIjN0Q4Mjg2IiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNi41IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+CiAgPHBvbHlnb24gcG9pbnRzPSI2OCw3OCA2Miw1MCA4OCw2NiIgZmlsbD0iI0Q0Q0NDOCIvPgogIDxwb2x5Z29uIHBvaW50cz0iMTc4LDg0IDE4OCwzOCAxNDIsNjQiIGZpbGw9IiM3RDgyODYiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI2LjUiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz4KICA8cG9seWdvbiBwb2ludHM9IjE3Miw3OCAxNzgsNTAgMTUyLDY2IiBmaWxsPSIjRDRDQ0M4Ii8+CiAgPCEtLSBCb2R5ICsgQnJvd24gbGVhdGhlciB1dGlsaXR5IHZlc3QgLS0+CiAgPHBhdGggZD0iTTY4IDE1OCBMMTcyIDE1OCBMMTg0IDIzMCBMNTYgMjMwIFoiIGZpbGw9IiM4RTk1OTkiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI3IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+CiAgPHBhdGggZD0iTTY4IDE1OCBMMTA4IDE1OCBMMTA0IDIxMiBMNjIgMjEyIFoiIGZpbGw9IiM2RTQ0MjciIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+CiAgPHBhdGggZD0iTTE3MiAxNTggTDEzMiAxNTggTDEzNiAyMTIgTDE3OCAyMTIgWiIgZmlsbD0iIzZFNDQyNyIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz4KICA8IS0tIFV0aWxpdHkgYmVsdCArIHBvdWNoZXMgLS0+CiAgPHJlY3QgeD0iNTYiIHk9IjIwNiIgd2lkdGg9IjEyOCIgaGVpZ2h0PSIxNiIgcng9IjYiIGZpbGw9IiM0QTJFMTkiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI1Ii8+CiAgPHJlY3QgeD0iMTA4IiB5PSIyMDMiIHdpZHRoPSIyNCIgaGVpZ2h0PSIyMiIgcng9IjQiIGZpbGw9IiNGMkI3MDUiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI0LjUiLz4KICA8cmVjdCB4PSI2OCIgeT0iMjAyIiB3aWR0aD0iMjIiIGhlaWdodD0iMjQiIHJ4PSI1IiBmaWxsPSIjN0E0QzJBIiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNC41Ii8+CiAgPHJlY3QgeD0iMTUwIiB5PSIyMDIiIHdpZHRoPSIyMiIgaGVpZ2h0PSIyNCIgcng9IjUiIGZpbGw9IiM3QTRDMkEiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI0LjUiLz4KICA8IS0tIEhlYWQgLS0+CiAgPGVsbGlwc2UgY3g9IjEyMCIgY3k9IjExMiIgcng9IjYwIiByeT0iNDgiIGZpbGw9IiM4RTk1OTkiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI3Ii8+CiAgPCEtLSBDaGVlayB0dWZ0cyAtLT4KICA8cG9seWdvbiBwb2ludHM9IjU2LDExOCA0MiwxMDggNTgsMTA0IiBmaWxsPSIjRTNFNkU4IiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPgogIDxwb2x5Z29uIHBvaW50cz0iMTg0LDExOCAxOTgsMTA4IDE4MiwxMDQiIGZpbGw9IiNFM0U2RTgiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI1IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+CiAgPCEtLSBSYWNjb29uIGV5ZSBtYXNrIC0tPgogIDxwYXRoIGQ9Ik03MCAxMTIgUTkyIDk0IDEyMCAxMTAgUTE0OCA5NCAxNzAgMTEyIFExNjAgMTMyIDEyMCAxMjQgUTgwIDEzMiA3MCAxMTIgWiIgZmlsbD0iIzFDMjQyOSIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjQiLz4KICA8IS0tIEV5ZXMgLS0+CiAgPGNpcmNsZSBjeD0iOTYiIGN5PSIxMTQiIHI9IjciIGZpbGw9IiNGRkZGRkYiLz4KICA8Y2lyY2xlIGN4PSI5NyIgY3k9IjExNCIgcj0iNCIgZmlsbD0iIzBDMTQxOCIvPgogIDxjaXJjbGUgY3g9IjE0NCIgY3k9IjExNCIgcj0iNyIgZmlsbD0iI0ZGRkZGRiIvPgogIDxjaXJjbGUgY3g9IjE0MyIgY3k9IjExNCIgcj0iNCIgZmlsbD0iIzBDMTQxOCIvPgogIDwhLS0gTXV6emxlICYgbm9zZSAtLT4KICA8ZWxsaXBzZSBjeD0iMTIwIiBjeT0iMTM2IiByeD0iMjYiIHJ5PSIxOCIgZmlsbD0iI0U2RTlFQiIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjQuNSIvPgogIDxlbGxpcHNlIGN4PSIxMjAiIGN5PSIxMjgiIHJ4PSI5IiByeT0iNyIgZmlsbD0iIzBDMTQxOCIvPgogIDxwYXRoIGQ9Ik0xMDYgMTQxIFExMjAgMTQ5IDEzNCAxMzkiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI0IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz4KICA8IS0tIEJyYXNzIGF2aWF0b3IgZ29nZ2xlcyBwdXNoZWQgdXAgb24gZm9yZWhlYWQgLS0+CiAgPHBhdGggZD0iTTY4IDgyIEwxNzIgODIiIHN0cm9rZT0iIzRBMkUxOSIgc3Ryb2tlLXdpZHRoPSI5IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz4KICA8Y2lyY2xlIGN4PSI5NiIgY3k9IjgwIiByPSIyMCIgZmlsbD0iI0I4ODkzQSIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjUuNSIvPgogIDxjaXJjbGUgY3g9Ijk2IiBjeT0iODAiIHI9IjEzIiBmaWxsPSIjNERFRUVBIiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iMy41Ii8+CiAgPHBhdGggZD0iTTg4IDc0IEw5NiA3MCIgc3Ryb2tlPSIjRkZGRkZGIiBzdHJva2Utd2lkdGg9IjMiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogIDxjaXJjbGUgY3g9IjE0NCIgY3k9IjgwIiByPSIyMCIgZmlsbD0iI0I4ODkzQSIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjUuNSIvPgogIDxjaXJjbGUgY3g9IjE0NCIgY3k9IjgwIiByPSIxMyIgZmlsbD0iIzRERUVFQSIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjMuNSIvPgogIDxwYXRoIGQ9Ik0xMzYgNzQgTDE0NCA3MCIgc3Ryb2tlPSIjRkZGRkZGIiBzdHJva2Utd2lkdGg9IjMiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogIDxyZWN0IHg9IjExNCIgeT0iNzYiIHdpZHRoPSIxMiIgaGVpZ2h0PSI4IiByeD0iMyIgZmlsbD0iI0I4ODkzQSIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjMiLz4KPC9zdmc+Cg==",
    turtle: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNjAgMjcwIiB3aWR0aD0iMjYwIiBoZWlnaHQ9IjI3MCI+CiAgPCEtLSBPbGl2ZS1ncmVlbiBzaGVsbCBwZWVraW5nIGJlaGluZCAtLT4KICA8ZWxsaXBzZSBjeD0iMTM2IiBjeT0iMTg0IiByeD0iNzQiIHJ5PSI1OCIgZmlsbD0iIzVENzMzNiIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjciLz4KICA8cGF0aCBkPSJNOTAgMTU2IFExMzYgMTM4IDE4MiAxNTYgTTc2IDE5MCBRMTM2IDE3MiAxOTYgMTkwIE0xMzYgMTI4IEwxMzYgMjM2IiBmaWxsPSJub25lIiBzdHJva2U9IiMzRDRFMjEiIHN0cm9rZS13aWR0aD0iNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+CiAgPCEtLSBMb25nIHdhdnkgZGFyay1icm93biBoYWlyIChiYWNrIGxheWVyKSB3aXRoIGNhcmFtZWwgaGlnaGxpZ2h0cyAtLT4KICA8cGF0aCBkPSJNNjIgODggQzQyIDEyNiwgNDggMTgwLCA2OCAyMDIgQzgyIDE4NCwgODYgMTM4LCA4NiAxMDYgWiIgZmlsbD0iIzNEMjYxOCIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjYiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz4KICA8cGF0aCBkPSJNMTc4IDg4IEMyMDIgMTI0LCAxOTggMTgyLCAxNzQgMjA0IEMxNjIgMTg0LCAxNTggMTM4LCAxNTYgMTA2IFoiIGZpbGw9IiMzRDI2MTgiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+CiAgPCEtLSBDYXJhbWVsIGhpZ2hsaWdodCByaWJib25zIC0tPgogIDxwYXRoIGQ9Ik02MiAxMDYgUTUyIDE0NiA2NiAxODQiIGZpbGw9Im5vbmUiIHN0cm9rZT0iI0I2N0EzRCIgc3Ryb2tlLXdpZHRoPSI1IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz4KICA8cGF0aCBkPSJNMTc4IDEwNiBRMTg4IDE0NiAxNzIgMTg2IiBmaWxsPSJub25lIiBzdHJva2U9IiNDNjg5NEEiIHN0cm9rZS13aWR0aD0iNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+CiAgPCEtLSBHb2xkZW4tdGFuIHBsYXN0cm9uIGJlbGx5IC0tPgogIDxlbGxpcHNlIGN4PSIxMjIiIGN5PSIxOTYiIHJ4PSI0NiIgcnk9IjQ0IiBmaWxsPSIjRTNDMzdEIiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNi41Ii8+CiAgPHBhdGggZD0iTTg4IDE4NCBMMTU2IDE4NCBNODggMjA2IEwxNTYgMjA2IE0xMjIgMTU0IEwxMjIgMjM4IiBmaWxsPSJub25lIiBzdHJva2U9IiNBNjg2NDYiIHN0cm9rZS13aWR0aD0iNCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+CiAgPCEtLSBDcm9zc2JvZHkgc3RyYXAgdG8gd2Fpc3QtbGV2ZWwgY3JvY2hldCBwb3VjaCBvbiByaWdodCBzaWRlIC0tPgogIDxwYXRoIGQ9Ik04NCAxNTYgTDE3NiAyMDYiIHN0cm9rZT0iI0E2NUU0NiIgc3Ryb2tlLXdpZHRoPSI5IiBzdHJva2UtbGluZWNhcD0icm91bmQiLz4KICA8cGF0aCBkPSJNODQgMTU2IEwxNzYgMjA2IiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iMi41IiBzdHJva2UtZGFzaGFycmF5PSIxMCw2IiBvcGFjaXR5PSIwLjUiLz4KICA8IS0tIExlZnQgJiByaWdodCBncmVlbiB0dXJ0bGUgaGFuZHMgd2l0aCBwaW5rLWFuZC13aGl0ZSBGcmVuY2ggdGlwIG5haWxzIC0tPgogIDxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKDY0IDE5MCkiPgogICAgPHBhdGggZD0iTTE2IC02IEMtMiAtOCwgLTE2IDYsIC0xMiAyMiBDLTggMzAsIDggMjgsIDIwIDE0IFoiIGZpbGw9IiM1OEE4NUMiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI1LjUiLz4KICAgIDwhLS0gRnJlbmNoIHRpcCBuYWlscyAtLT4KICAgIDxlbGxpcHNlIGN4PSItOCIgY3k9IjEwIiByeD0iNC41IiByeT0iMy41IiBmaWxsPSIjRjRBN0I5IiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iMS41Ii8+CiAgICA8cGF0aCBkPSJNLTExIDkgUS04IDYgLTUgOSIgc3Ryb2tlPSIjRkZGRkZGIiBzdHJva2Utd2lkdGg9IjIiIGZpbGw9Im5vbmUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogICAgPGVsbGlwc2UgY3g9Ii05IiBjeT0iMTkiIHJ4PSI0LjUiIHJ5PSIzLjUiIGZpbGw9IiNGNEE3QjkiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSIxLjUiLz4KICAgIDxwYXRoIGQ9Ik0tMTIgMTggUS05IDE1IC02IDE4IiBzdHJva2U9IiNGRkZGRkYiIHN0cm9rZS13aWR0aD0iMiIgZmlsbD0ibm9uZSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+CiAgPC9nPgogIDwhLS0gRmVldCB3aXRoIHBpbmstYW5kLXdoaXRlIEZyZW5jaCB0aXAgbmFpbHMgLS0+CiAgPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoOTYgMjQyKSI+CiAgICA8ZWxsaXBzZSBjeD0iMCIgY3k9IjAiIHJ4PSIyMiIgcnk9IjEzIiBmaWxsPSIjNThBODVDIiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNS41Ii8+CiAgICA8ZWxsaXBzZSBjeD0iLTEwIiBjeT0iLTQiIHJ4PSI0IiByeT0iMyIgZmlsbD0iI0Y0QTdCOSIvPgogICAgPHBhdGggZD0iTS0xMyAtNSBRLTEwIC04IC03IC01IiBzdHJva2U9IiNGRkZGRkYiIHN0cm9rZS13aWR0aD0iMS44IiBmaWxsPSJub25lIi8+CiAgICA8ZWxsaXBzZSBjeD0iMCIgY3k9Ii02IiByeD0iNCIgcnk9IjMiIGZpbGw9IiNGNEE3QjkiLz4KICAgIDxwYXRoIGQ9Ik0tMyAtNyBRMCAtMTAgMyAtNyIgc3Ryb2tlPSIjRkZGRkZGIiBzdHJva2Utd2lkdGg9IjEuOCIgZmlsbD0ibm9uZSIvPgogIDwvZz4KICA8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxNTAgMjQyKSI+CiAgICA8ZWxsaXBzZSBjeD0iMCIgY3k9IjAiIHJ4PSIyMiIgcnk9IjEzIiBmaWxsPSIjNThBODVDIiBzdHJva2U9IiMwQzE0MTgiIHN0cm9rZS13aWR0aD0iNS41Ii8+CiAgICA8ZWxsaXBzZSBjeD0iMCIgY3k9Ii02IiByeD0iNCIgcnk9IjMiIGZpbGw9IiNGNEE3QjkiLz4KICAgIDxwYXRoIGQ9Ik0tMyAtNyBRMCAtMTAgMyAtNyIgc3Ryb2tlPSIjRkZGRkZGIiBzdHJva2Utd2lkdGg9IjEuOCIgZmlsbD0ibm9uZSIvPgogICAgPGVsbGlwc2UgY3g9IjEwIiBjeT0iLTQiIHJ4PSI0IiByeT0iMyIgZmlsbD0iI0Y0QTdCOSIvPgogICAgPHBhdGggZD0iTTcgLTUgUTEwIC04IDEzIC01IiBzdHJva2U9IiNGRkZGRkYiIHN0cm9rZS13aWR0aD0iMS44IiBmaWxsPSJub25lIi8+CiAgPC9nPgogIDwhLS0gV2Fpc3QtbGV2ZWwgcG91Y2ggb24gaGVyIHJpZ2h0IHNpZGUgYmVzaWRlIHNoZWxsIHdpdGggeWFybiBiYWxsICYgd29vZGVuIGNyb2NoZXQgaG9vayAtLT4KICA8ZyB0cmFuc2Zvcm09InRyYW5zbGF0ZSgxOTQgMjA4KSI+CiAgICA8IS0tIFdvb2RlbiBjcm9jaGV0IGhvb2sgcG9raW5nIG91dCAtLT4KICAgIDxsaW5lIHgxPSI4IiB5MT0iLTI4IiB4Mj0iMjYiIHkyPSItNTYiIHN0cm9rZT0iI0M4OTM1RSIgc3Ryb2tlLXdpZHRoPSI2LjUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogICAgPGxpbmUgeDE9IjgiIHkxPSItMjgiIHgyPSIyNiIgeTI9Ii01NiIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjEuOCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+CiAgICA8cGF0aCBkPSJNMjYgLTU2IFEzMSAtNTggMjkgLTUxIiBmaWxsPSJub25lIiBzdHJva2U9IiNDODkzNUUiIHN0cm9rZS13aWR0aD0iNCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+CiAgICA8IS0tIENvcmFsLXBpbmsvY3JlYW0geWFybiBiYWxsIC0tPgogICAgPGNpcmNsZSBjeD0iNCIgY3k9Ii0yNCIgcj0iMTgiIGZpbGw9IiNGMDgwODAiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI1Ii8+CiAgICA8cGF0aCBkPSJNLTggLTM0IFE2IC0yMCAxNCAtMzYgTS0xMiAtMjAgUTYgLTI4IDE4IC0xNCBNLTQgLTEwIFE4IC0xNiAxNCAtMjQiIGZpbGw9Im5vbmUiIHN0cm9rZT0iI0ZGRjJFNiIgc3Ryb2tlLXdpZHRoPSIzLjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogICAgPCEtLSBQb3VjaCAtLT4KICAgIDxyZWN0IHg9Ii0yMiIgeT0iLTE0IiB3aWR0aD0iNDgiIGhlaWdodD0iMzYiIHJ4PSIxMCIgZmlsbD0iI0E2NUU0NiIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjUuNSIvPgogICAgPHBhdGggZD0iTS0yMiAtNCBMMjYgLTQiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI0Ii8+CiAgICA8Y2lyY2xlIGN4PSIyIiBjeT0iMTAiIHI9IjQiIGZpbGw9IiNGMkI3MDUiLz4KICA8L2c+CiAgPCEtLSBGcmllbmRseSBncmVlbiB0dXJ0bGUgaGVhZCAtLT4KICA8ZWxsaXBzZSBjeD0iMTIyIiBjeT0iMTA2IiByeD0iNTIiIHJ5PSI0NCIgZmlsbD0iIzYzQjg2NiIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjciLz4KICA8IS0tIE9mZi1jZW50ZXIgcGFydGVkIHdhdnkgZGFyay1icm93biBoYWlyIHdpdGggY2FyYW1lbCBoaWdobGlnaHRzIC0tPgogIDxwYXRoIGQ9Ik02OCAxMDAgQzcwIDUwLCAxNzQgNDgsIDE3NiAxMDAgQzE1OCA3NiwgMTM0IDY2LCAxMDggNjYgQzk0IDY2LCA3OCA4MCwgNjggMTAwIFoiIGZpbGw9IiMzRDI2MTgiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI2IiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+CiAgPHBhdGggZD0iTTEwOCA2NiBDMTIyIDUyLCAxNTIgNTQsIDE2OCA4MiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjQzY4OTRBIiBzdHJva2Utd2lkdGg9IjUuNSIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+CiAgPHBhdGggZD0iTTc2IDg0IFE5MiA2NiAxMDYgNjYiIGZpbGw9Im5vbmUiIHN0cm9rZT0iI0I2N0EzRCIgc3Ryb2tlLXdpZHRoPSI0LjUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogIDwhLS0gRXllcyB3aXRoIGZsdWZmeSBjdXJ2ZWQgYmxhY2sgbGFzaCBleHRlbnNpb25zIC0tPgogIDxjaXJjbGUgY3g9IjEwMiIgY3k9IjEwNiIgcj0iNy41IiBmaWxsPSIjMEMxNDE4Ii8+CiAgPGNpcmNsZSBjeD0iOTkuNSIgY3k9IjEwMyIgcj0iMi42IiBmaWxsPSIjRkZGRkZGIi8+CiAgPHBhdGggZD0iTTkyIDEwMCBROTggOTEgMTA4IDk3IE05MCAxMDIgTDg0IDk1IE05NCA5NyBMOTAgODkgTTEwMSA5NiBMOTkgODgiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSIzLjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgogIDxjaXJjbGUgY3g9IjE0NCIgY3k9IjEwNiIgcj0iNy41IiBmaWxsPSIjMEMxNDE4Ii8+CiAgPGNpcmNsZSBjeD0iMTQxLjUiIGN5PSIxMDMiIHI9IjIuNiIgZmlsbD0iI0ZGRkZGRiIvPgogIDxwYXRoIGQ9Ik0xMzggOTcgUTE0OCA5MSAxNTQgMTAwIE0xNTYgMTAyIEwxNjIgOTUgTTE1MiA5NyBMMTU2IDg5IE0xNDUgOTYgTDE0NyA4OCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjMEMxNDE4IiBzdHJva2Utd2lkdGg9IjMuMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+CiAgPCEtLSBSb3N5IGNoZWVrcyAmIHN3ZWV0IHNtaWxlIC0tPgogIDxlbGxpcHNlIGN4PSI4NiIgY3k9IjEyMCIgcng9IjgiIHJ5PSI0LjUiIGZpbGw9IiNGMDgwODAiIG9wYWNpdHk9IjAuNDUiLz4KICA8ZWxsaXBzZSBjeD0iMTU4IiBjeT0iMTIwIiByeD0iOCIgcnk9IjQuNSIgZmlsbD0iI0YwODA4MCIgb3BhY2l0eT0iMC40NSIvPgogIDxwYXRoIGQ9Ik0xMDggMTI0IFExMjIgMTM1IDEzNiAxMjMiIGZpbGw9Im5vbmUiIHN0cm9rZT0iIzBDMTQxOCIgc3Ryb2tlLXdpZHRoPSI0LjUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgo8L3N2Zz4K"
  };

  const CREW_TOASTS = [
    'Koala landed a clean kickflip — exported',
    'Raccoon tightened every pixel bolt — exported',
    'Turtle crocheted that frame cleanly — exported',
    'Zero watermarks. Zero quotas. Exported'
  ];

  const DEFAULT_KITS = [
    {
      id: 'kit_myapps_crew',
      name: 'My Apps — Koala Krew',
      colors: ['#1C2E35', '#F2B705', '#2EE6A8', '#4DEEEA', '#B22222', '#A65E46', '#F5B82E', '#8E9599'],
      font: "'Bangers', Impact, 'Arial Black', sans-serif"
    },
    {
      id: 'kit_fitildim',
      name: 'F.I.T.I.L.D.I.M.',
      colors: ['#1C2E35', '#F2B705', '#2EE6A8', '#B22222'],
      font: "'Bangers', Impact, 'Arial Black', sans-serif"
    }
  ];

  const DEFAULT_AI_CONFIG = {
    primary: 'gemini',
    order: ['gemini', 'openai', 'replicate', 'fal', 'custom'],
    providers: {
      gemini: { name: 'Google Gemini', key: '', endpoint: '' },
      openai: { name: 'OpenAI', key: '', endpoint: '' },
      replicate: { name: 'Replicate', key: '', endpoint: '' },
      fal: { name: 'fal.ai', key: '', endpoint: '' },
      custom: { name: 'Custom OpenAI-Compatible / Local', key: '', endpoint: '' }
    }
  };

  const state = {
    activeTab: 'studio',
    projectId: 'proj_' + Date.now(),
    projectName: 'Koaldify Draft',
    canvasW: 1080,
    canvasH: 1350,
    ratioLabel: '4:5',
    fitMode: 'fit', // 'fit' | 'fill'
    bgType: 'edge', // 'edge' | 'solid' | 'gradient' | 'blur'
    bgColor1: '#1C2E35',
    bgGradA: '#122026',
    bgGradB: '#2D4752',
    bgGradAngle: 135,
    bgBlur: 28,
    fillScale: 1,
    fillPanX: 0,
    fillPanY: 0,
    edgeColor: '#1C2E35',
    filters: {
      brightness: 0,
      contrast: 0,
      saturation: 0,
      sharpness: 0,
      warmth: 0,
      vignette: 0
    },
    mainImage: null,
    mainImageDataUrl: null,
    layers: [],
    selectedLayerId: null,
    toolMode: 'layers', // 'layers' | 'paint' | 'eyedrop'
    eyedropTarget: 'bg', // 'bg' | 'brush'
    brushColor: '#1C2E35',
    brushSize: 28,
    brushHardness: 65,
    strokes: [], // [{ color, size, hardness, points: [{x,y}] }]
    undoStack: [],
    redoStack: [],
    showChecker: true,
    // Motion Timeline
    scenes: [], // [{ id, name, dataUrl, img, duration, motion, caption }]
    crossfade: 0.4,
    motionPlaying: false,
    motionTime: 0,
    motionRaf: null,
    motionLastTs: 0,
    dragSceneId: null,
    // Audio
    audioFile: null,
    audioBuffer: null,
    audioCtx: null,
    audioSource: null,
    audioStart: 0,
    audioEnd: 10,
    audioFadeOut: 0.8,
    // Kits / AI / Promo
    kits: ls.get('koaldify_kits_v2', DEFAULT_KITS),
    activeKitId: ls.get('koaldify_active_kit_v2', 'kit_myapps_crew'),
    aiConfig: ls.get('koaldify_ai_v1', DEFAULT_AI_CONFIG),
    exportCount: Number(ls.get('koaldify_export_count_v1', 0)) || 0,
    promoDismissedForever: Boolean(ls.get('koaldify_promo_never_v1', false)),
    promoLastShownAt: Number(ls.get('koaldify_promo_last_v1', 0)) || 0,
    isExporting: false
  };

  /* ---------- DOM References ---------- */
  const $ = (id) => document.getElementById(id);
  const studioCanvas = $('studioCanvas');
  const sCtx = studioCanvas.getContext('2d', { willReadFrequently: true });
  const motionCanvas = $('motionCanvas');
  const mCtx = motionCanvas.getContext('2d', { willReadFrequently: true });
  const workCanvas = document.createElement('canvas');
  const wCtx = workCanvas.getContext('2d', { willReadFrequently: true });

  /* ---------- Utilities ---------- */
  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function toast(msg, type = 'info') {
    const container = $('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${type === 'error' ? 'error' : type === 'ok' ? 'ok' : ''}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function rgbToHex(r, g, b) {
    return '#' + [r, g, b].map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join('');
  }

  function sampleEdgeColor(img) {
    try {
      const c = document.createElement('canvas');
      c.width = 48;
      c.height = 48;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, 48, 48);
      const data = ctx.getImageData(0, 0, 48, 48).data;
      let r = 0, g = 0, b = 0, count = 0;
      for (let x = 0; x < 48; x++) {
        for (const y of [0, 1, 46, 47]) {
          const i = (y * 48 + x) * 4;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; count++;
        }
      }
      for (let y = 2; y < 46; y++) {
        for (const x of [0, 1, 46, 47]) {
          const i = (y * 48 + x) * 4;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; count++;
        }
      }
      return rgbToHex(r / count, g / count, b / count);
    } catch (_) {
      return '#1C2E35';
    }
  }

  function loadImageFromDataUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode image.'));
      img.src = url;
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.readAsDataURL(file);
    });
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1500);
  }

  /* ---------- Gentle Cross-Promo Tracker ---------- */
  function recordCompletedExport(label) {
    state.exportCount += 1;
    ls.set('koaldify_export_count_v1', state.exportCount);
    $('exportCounterBadge').textContent = `${state.exportCount} export${state.exportCount === 1 ? '' : 's'}`;
    const rx = CREW_TOASTS[state.exportCount % CREW_TOASTS.length]; toast(`${rx}: ${label}`, 'ok');

    // Never show during active edit or block download; show warmly after 3 completed exports
    if (!state.promoDismissedForever && state.exportCount >= 3 && state.exportCount !== state.promoLastShownAt) {
      if (state.exportCount === 3 || (state.exportCount - state.promoLastShownAt) >= 5) {
        state.promoLastShownAt = state.exportCount;
        ls.set('koaldify_promo_last_v1', state.promoLastShownAt);
        setTimeout(() => {
          $('promoExportCount').textContent = String(state.exportCount);
          $('promoModal').classList.add('open');
        }, 700);
      }
    }
  }

  /* ---------- Built-In Demo Comic Graphic Generators ---------- */
  async function buildDemoImageDataUrl(variant = 1) {
    const c = document.createElement('canvas');
    c.width = 1080;
    c.height = 1080;
    const ctx = c.getContext('2d');

    // Halftone slate-teal comic backdrop
    const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, '#122026');
    grad.addColorStop(0.55, '#1C2E35');
    grad.addColorStop(1, '#223740');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    // Subtle comic halftone dots
    ctx.fillStyle = variant === 1 ? 'rgba(77, 238, 234, 0.11)' : 'rgba(242, 183, 5, 0.11)';
    for (let y = 36; y < 1080; y += 44) {
      for (let x = 36; x < 1080; x += 44) {
        ctx.beginPath();
        ctx.arc(x, y, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Load the crisp vector crew SVGs
    const [kImg, rImg, tImg] = await Promise.all([
      loadImageFromDataUrl(CREW_SVGS.koala).catch(() => null),
      loadImageFromDataUrl(CREW_SVGS.raccoon).catch(() => null),
      loadImageFromDataUrl(CREW_SVGS.turtle).catch(() => null)
    ]);

    if (variant === 1) {
      // Sunburst behind lead Koala
      ctx.save();
      ctx.translate(540, 490);
      ctx.fillStyle = 'rgba(242, 183, 5, 0.14)';
      for (let i = 0; i < 12; i++) {
        ctx.rotate((Math.PI * 2) / 12);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-44, -520); ctx.lineTo(44, -520); ctx.closePath(); ctx.fill();
      }
      ctx.restore();

      // Electric cyan ring
      ctx.strokeStyle = '#4DEEEA';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(540, 480, 290, 0, Math.PI * 2); ctx.stroke();

      // Sidekicks peeking in!
      if (rImg) ctx.drawImage(rImg, 64, 340, 300, 325);
      if (tImg) ctx.drawImage(tImg, 704, 340, 325, 338);
      // Lead Koala front & center
      if (kImg) ctx.drawImage(kImg, 320, 220, 440, 476);

      // Top Crimson Promo Banner
      ctx.fillStyle = '#B22222';
      ctx.strokeStyle = '#0C1418';
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.roundRect(230, 82, 620, 82, 41); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.font = '700 40px "Bangers", Impact, "Arial Black", sans-serif';
      ctx.fillText('ZERO WATERMARKS • ZERO QUOTAS', 540, 136);

      // Main Title
      ctx.fillStyle = '#F2B705';
      ctx.strokeStyle = '#0C1418';
      ctx.lineWidth = 14;
      ctx.font = '700 108px "Bangers", Impact, "Arial Black", sans-serif';
      ctx.strokeText('KOALDIFY EDITS', 540, 845);
      ctx.fillText('KOALDIFY EDITS', 540, 845);

      ctx.fillStyle = '#2EE6A8';
      ctx.font = '800 34px "Nunito", ui-rounded, system-ui, sans-serif';
      ctx.fillText('JUST CRISP PIXELS • 100% OFFLINE STUDIO', 540, 916);

      ctx.fillStyle = '#8E9599';
      ctx.font = '800 24px "Nunito", ui-rounded, system-ui, sans-serif';
      ctx.fillText('Koala Krew (Koala • Raccoon • Turtle) • Built for Indie Devs', 540, 968);
    } else {
      // Scene 2: Humorous Raccoon + Turtle Motion Comic Panel
      ctx.fillStyle = '#A65E46';
      ctx.strokeStyle = '#0C1418';
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.roundRect(78, 120, 924, 620, 38); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#122026';
      ctx.beginPath(); ctx.roundRect(108, 150, 864, 560, 26); ctx.fill(); ctx.stroke();

      if (rImg) ctx.drawImage(rImg, 130, 240, 360, 390);
      if (tImg) ctx.drawImage(tImg, 570, 236, 390, 405);

      // Comic speech bubble from Raccoon
      ctx.fillStyle = '#F3F6F8';
      ctx.strokeStyle = '#0C1418';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.roundRect(150, 174, 360, 94, 24); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0C1418';
      ctx.textAlign = 'center';
      ctx.font = '700 32px "Bangers", Impact, sans-serif';
      ctx.fillText('NO SERVER? NO PROBLEM!', 330, 232);

      // Comic speech bubble from Turtle
      ctx.fillStyle = '#F5B82E';
      ctx.beginPath(); ctx.roundRect(560, 174, 370, 94, 24); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0C1418';
      ctx.fillText('CROCHETED IN PURE JS!', 745, 232);

      ctx.fillStyle = '#F2B705';
      ctx.strokeStyle = '#0C1418';
      ctx.lineWidth = 12;
      ctx.font = '700 84px "Bangers", Impact, "Arial Black", sans-serif';
      ctx.strokeText('GIF • VIDEO • BANNERS', 540, 858);
      ctx.fillText('GIF • VIDEO • BANNERS', 540, 858);

      ctx.fillStyle = '#4DEEEA';
      ctx.font = '800 34px "Nunito", ui-rounded, system-ui, sans-serif';
      ctx.fillText('Edit offline on Pixel 9 Pro, iPhone & Desktop', 540, 926);
    }
    return c.toDataURL('image/png');
  }

  /* ---------- Undo / Redo Stack ---------- */
  function snapshotState() {
    return JSON.stringify({
      layers: state.layers.map((l) => ({
        ...l,
        img: undefined // keep dataUrl
      })),
      strokes: state.strokes,
      selectedLayerId: state.selectedLayerId
    });
  }

  function pushUndo() {
    state.undoStack.push(snapshotState());
    if (state.undoStack.length > 35) state.undoStack.shift();
    state.redoStack = [];
    updateUndoButtons();
  }

  async function restoreSnapshot(raw) {
    if (!raw) return;
    const snap = JSON.parse(raw);
    const restoredLayers = [];
    for (const l of snap.layers || []) {
      const copy = { ...l };
      if (copy.type === 'sticker' && copy.dataUrl) {
        try {
          copy.img = await loadImageFromDataUrl(copy.dataUrl);
        } catch (_) {
          copy.img = null;
        }
      }
      restoredLayers.push(copy);
    }
    state.layers = restoredLayers;
    state.strokes = snap.strokes || [];
    state.selectedLayerId = snap.selectedLayerId || null;
    updateUndoButtons();
    renderLayerList();
    syncSelectedLayerForm();
    renderStudioCanvas();
  }

  function updateUndoButtons() {
    const canUndo = state.undoStack.length > 0;
    const canRedo = state.redoStack.length > 0;
    $('btnUndo').disabled = !canUndo;
    $('btnQuickUndo').disabled = !canUndo;
    $('btnRedo').disabled = !canRedo;
    $('btnQuickRedo').disabled = !canRedo;
  }

  async function doUndo() {
    if (!state.undoStack.length) return;
    state.redoStack.push(snapshotState());
    await restoreSnapshot(state.undoStack.pop());
    toast('Undid last change');
  }

  async function doRedo() {
    if (!state.redoStack.length) return;
    state.undoStack.push(snapshotState());
    await restoreSnapshot(state.redoStack.pop());
    toast('Redid change');
  }

  /* ---------- Pixel Convolution & Image Enhancements ---------- */
  function applySharpness(ctx, w, h, amount) {
    if (amount <= 0) return;
    const k = clamp(amount / 100, 0, 1) * 1.4;
    const imgData = ctx.getImageData(0, 0, w, h);
    const src = imgData.data;
    const dst = new Uint8ClampedArray(src.length);
    const center = 1 + 4 * k;
    const side = -k;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
          dst[i] = src[i]; dst[i + 1] = src[i + 1]; dst[i + 2] = src[i + 2]; dst[i + 3] = src[i + 3];
          continue;
        }
        const up = ((y - 1) * w + x) * 4;
        const dn = ((y + 1) * w + x) * 4;
        const lf = (y * w + (x - 1)) * 4;
        const rt = (y * w + (x + 1)) * 4;

        dst[i] = src[i] * center + (src[up] + src[dn] + src[lf] + src[rt]) * side;
        dst[i + 1] = src[i + 1] * center + (src[up + 1] + src[dn + 1] + src[lf + 1] + src[rt + 1]) * side;
        dst[i + 2] = src[i + 2] * center + (src[up + 2] + src[dn + 2] + src[lf + 2] + src[rt + 2]) * side;
        dst[i + 3] = src[i + 3];
      }
    }
    imgData.data.set(dst);
    ctx.putImageData(imgData, 0, 0);
  }

  function applyColorFilters(ctx, w, h, flt) {
    const hasBasic = flt.brightness !== 0 || flt.contrast !== 0 || flt.saturation !== 0 || flt.warmth !== 0;
    if (hasBasic) {
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const bOff = flt.brightness * 2.55;
      const cVal = flt.contrast * 2.55;
      const cFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
      const sat = 1 + flt.saturation / 100;
      const warm = flt.warmth * 0.7;

      for (let i = 0; i < d.length; i += 4) {
        let r = d[i];
        let g = d[i + 1];
        let b = d[i + 2];

        // Brightness
        r += bOff; g += bOff; b += bOff;
        // Contrast
        r = cFactor * (r - 128) + 128;
        g = cFactor * (g - 128) + 128;
        b = cFactor * (b - 128) + 128;
        // Warmth
        r += warm;
        b -= warm;
        // Saturation
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = lum + (r - lum) * sat;
        g = lum + (g - lum) * sat;
        b = lum + (b - lum) * sat;

        d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
        d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
        d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    if (flt.sharpness > 0) {
      applySharpness(ctx, w, h, flt.sharpness);
    }

    if (flt.vignette > 0) {
      const alpha = clamp(flt.vignette / 100, 0, 1) * 0.85;
      const cx = w / 2, cy = h / 2;
      const innerR = Math.min(w, h) * 0.28;
      const outerR = Math.hypot(cx, cy) * 1.02;
      const grad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(6,10,12,${alpha})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }
  }

  /* ---------- Overlay Layer Drawing ---------- */
  function drawSpeechBubblePath(ctx, w, h, style, tailSide) {
    const hw = w / 2;
    const hh = h / 2;
    const tailH = tailSide === 'none' ? 0 : Math.min(48, h * 0.32);

    ctx.beginPath();
    if (style === 'jagged') {
      const spikes = 16;
      const outerRx = hw * 1.12;
      const outerRy = hh * 1.12;
      const innerRx = hw * 0.90;
      const innerRy = hh * 0.88;
      for (let i = 0; i < spikes * 2; i++) {
        const angle = (i * Math.PI) / spikes;
        const rx = i % 2 === 0 ? outerRx : innerRx;
        const ry = i % 2 === 0 ? outerRy : innerRy;
        const x = Math.cos(angle) * rx;
        const y = Math.sin(angle) * ry;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      return;
    }

    if (style === 'round') {
      ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
      if (tailSide !== 'none') {
        const tx = tailSide === 'left' ? -hw * 0.42 : tailSide === 'right' ? hw * 0.42 : 0;
        const tipX = tailSide === 'left' ? -hw * 0.62 : tailSide === 'right' ? hw * 0.62 : 0;
        ctx.moveTo(tx - 20, hh * 0.72);
        ctx.lineTo(tipX, hh + tailH);
        ctx.lineTo(tx + 20, hh * 0.72);
      }
      return;
    }

    // Rounded box
    const r = Math.min(28, hw * 0.3, hh * 0.4);
    ctx.moveTo(-hw + r, -hh);
    ctx.lineTo(hw - r, -hh);
    ctx.quadraticCurveTo(hw, -hh, hw, -hh + r);
    ctx.lineTo(hw, hh - r);
    ctx.quadraticCurveTo(hw, hh, hw - r, hh);
    if (tailSide === 'right') {
      ctx.lineTo(hw * 0.56, hh);
      ctx.lineTo(hw * 0.66, hh + tailH);
      ctx.lineTo(hw * 0.28, hh);
    } else if (tailSide === 'center') {
      ctx.lineTo(22, hh);
      ctx.lineTo(0, hh + tailH);
      ctx.lineTo(-22, hh);
    } else if (tailSide === 'left') {
      ctx.lineTo(-hw * 0.28, hh);
      ctx.lineTo(-hw * 0.66, hh + tailH);
      ctx.lineTo(-hw * 0.56, hh);
    }
    ctx.lineTo(-hw + r, hh);
    ctx.quadraticCurveTo(-hw, hh, -hw, hh - r);
    ctx.lineTo(-hw, -hh + r);
    ctx.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxWidth) {
    const rawLines = String(text || '').split('\n');
    const lines = [];
    for (const para of rawLines) {
      const words = para.split(' ');
      let cur = '';
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && cur) {
          lines.push(cur);
          cur = word;
        } else {
          cur = test;
        }
      }
      lines.push(cur);
    }
    return lines;
  }

  function measureLayerBox(ctx, layer) {
    if (layer.type === 'sticker' && layer.img) {
      const maxDim = Math.min(state.canvasW, state.canvasH) * 0.38;
      const ratio = layer.img.width / (layer.img.height || 1);
      const w = ratio >= 1 ? maxDim : maxDim * ratio;
      const h = ratio >= 1 ? maxDim / ratio : maxDim;
      return { w, h };
    }
    const text = layer.uppercase ? String(layer.text || '').toUpperCase() : String(layer.text || '');
    const fontSize = layer.fontSize || 54;
    ctx.font = `900 ${fontSize}px ${layer.fontFamily || 'system-ui, sans-serif'}`;
    const maxW = state.canvasW * 0.78;
    const lines = wrapLines(ctx, text, maxW);
    let widest = 0;
    for (const ln of lines) {
      widest = Math.max(widest, ctx.measureText(ln).width);
    }
    const lineH = fontSize * 1.18;
    const textH = lines.length * lineH;
    if (layer.type === 'banner') {
      return { w: Math.max(220, widest + 86), h: Math.max(82, textH + 40), lines, lineH };
    }
    if (layer.type === 'bubble') {
      return { w: Math.max(240, widest + 98), h: Math.max(130, textH + 74), lines, lineH };
    }
    return { w: Math.max(100, widest + 24), h: Math.max(fontSize, textH + 16), lines, lineH };
  }

  function drawLayer(ctx, layer, isSelected) {
    if (layer.visible === false) return;
    ctx.save();
    ctx.translate(layer.x, layer.y);
    ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);
    ctx.scale(layer.scale || 1, layer.scale || 1);
    ctx.globalAlpha = clamp((layer.opacity ?? 100) / 100, 0.05, 1);

    const box = measureLayerBox(ctx, layer);

    if (layer.type === 'sticker' && layer.img) {
      ctx.drawImage(layer.img, -box.w / 2, -box.h / 2, box.w, box.h);
    } else if (layer.type === 'banner') {
      ctx.fillStyle = layer.fillColor || '#B22222';
      ctx.strokeStyle = layer.strokeColor || '#0C1418';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(-box.w / 2, -box.h / 2, box.w, box.h, box.h / 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = `900 ${layer.fontSize || 50}px ${layer.fontFamily || "'Arial Black', Impact, sans-serif"}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = layer.textColor || '#FFFFFF';
      const startY = -((box.lines.length - 1) * box.lineH) / 2;
      box.lines.forEach((ln, idx) => {
        ctx.fillText(ln, 0, startY + idx * box.lineH);
      });
    } else if (layer.type === 'bubble') {
      drawSpeechBubblePath(ctx, box.w, box.h, layer.bubbleStyle || 'round', layer.bubbleTail || 'left');
      ctx.fillStyle = layer.fillColor || '#F3F6F8';
      ctx.strokeStyle = layer.strokeColor || '#0C1418';
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      ctx.fill();
      ctx.stroke();

      ctx.font = `900 ${layer.fontSize || 44}px ${layer.fontFamily || "'Arial Black', Impact, sans-serif"}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = layer.textColor || '#0C1418';
      const startY = -((box.lines.length - 1) * box.lineH) / 2;
      box.lines.forEach((ln, idx) => {
        ctx.fillText(ln, 0, startY + idx * box.lineH);
      });
    } else {
      // Crisp text layer
      ctx.font = `900 ${layer.fontSize || 66}px ${layer.fontFamily || "'Arial Black', Impact, sans-serif"}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(4, (layer.fontSize || 66) * 0.14);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = layer.strokeColor || '#0C1418';
      ctx.fillStyle = layer.textColor || '#F2B705';
      const startY = -((box.lines.length - 1) * box.lineH) / 2;
      box.lines.forEach((ln, idx) => {
        const y = startY + idx * box.lineH;
        ctx.strokeText(ln, 0, y);
        ctx.fillText(ln, 0, y);
      });
    }

    if (isSelected && !state.cropActive && !state.isExporting) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#2EE6A8';
      ctx.lineWidth = 4 / (layer.scale || 1);
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(-box.w / 2 - 12, -box.h / 2 - 12, box.w + 24, box.h + 24);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  function drawRetouchStrokes(ctx) {
    for (const st of state.strokes) {
      if (!st.points || st.points.length === 0) continue;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const softness = 1 - clamp((st.hardness ?? 65) / 100, 0, 1);
      if (softness > 0.12) {
        ctx.shadowColor = st.color;
        ctx.shadowBlur = st.size * softness * 0.85;
      }
      ctx.strokeStyle = st.color;
      ctx.fillStyle = st.color;
      ctx.lineWidth = st.size;
      if (st.points.length === 1) {
        const p = st.points[0];
        ctx.beginPath();
        ctx.arc(p.x, p.y, st.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(st.points[0].x, st.points[0].y);
        for (let i = 1; i < st.points.length; i++) {
          ctx.lineTo(st.points[i].x, st.points[i].y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ---------- Core Studio Render ---------- */
  function renderStudioCanvas(includeSelection = true) {
    const W = state.canvasW;
    const H = state.canvasH;
    if (studioCanvas.width !== W || studioCanvas.height !== H) {
      studioCanvas.width = W;
      studioCanvas.height = H;
    }

    sCtx.clearRect(0, 0, W, H);

    // 1. Background Fill
    if (state.bgType === 'gradient') {
      const rad = (state.bgGradAngle * Math.PI) / 180;
      const cx = W / 2, cy = H / 2;
      const len = Math.max(W, H) * 0.72;
      const grad = sCtx.createLinearGradient(
        cx - Math.cos(rad) * len, cy - Math.sin(rad) * len,
        cx + Math.cos(rad) * len, cy + Math.sin(rad) * len
      );
      grad.addColorStop(0, state.bgGradA);
      grad.addColorStop(1, state.bgGradB);
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, W, H);
    } else if (state.bgType === 'blur' && state.mainImage) {
      sCtx.save();
      const img = state.mainImage;
      const coverScale = Math.max(W / img.width, H / img.height) * 1.15;
      const dw = img.width * coverScale;
      const dh = img.height * coverScale;
      sCtx.filter = `blur(${state.bgBlur}px)`;
      sCtx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
      sCtx.filter = 'none';
      sCtx.fillStyle = 'rgba(0,0,0,0.18)';
      sCtx.fillRect(0, 0, W, H);
      sCtx.restore();
    } else {
      sCtx.fillStyle = state.bgType === 'edge' ? state.edgeColor : state.bgColor1;
      sCtx.fillRect(0, 0, W, H);
    }

    // 2. Main Photo with Enhancements
    if (state.mainImage) {
      const img = state.mainImage;
      let dx = 0, dy = 0, dw = W, dh = H;
      if (state.fitMode === 'fit') {
        const s = Math.min(W / img.width, H / img.height);
        dw = Math.round(img.width * s);
        dh = Math.round(img.height * s);
        dx = Math.round((W - dw) / 2);
        dy = Math.round((H - dh) / 2);
      } else {
        const s = Math.max(W / img.width, H / img.height) * state.fillScale;
        dw = Math.round(img.width * s);
        dh = Math.round(img.height * s);
        const maxPanX = Math.max(0, (dw - W) / 2);
        const maxPanY = Math.max(0, (dh - H) / 2);
        dx = Math.round((W - dw) / 2 - (state.fillPanX / 100) * maxPanX);
        dy = Math.round((H - dh) / 2 - (state.fillPanY / 100) * maxPanY);
      }

      const flt = state.filters;
      const anyFilter = flt.brightness !== 0 || flt.contrast !== 0 || flt.saturation !== 0 ||
        flt.sharpness > 0 || flt.warmth !== 0 || flt.vignette > 0;

      if (anyFilter) {
        workCanvas.width = Math.max(1, dw);
        workCanvas.height = Math.max(1, dh);
        wCtx.clearRect(0, 0, workCanvas.width, workCanvas.height);
        wCtx.drawImage(img, 0, 0, workCanvas.width, workCanvas.height);
        applyColorFilters(wCtx, workCanvas.width, workCanvas.height, flt);
        sCtx.drawImage(workCanvas, dx, dy, dw, dh);
      } else {
        sCtx.drawImage(img, dx, dy, dw, dh);
      }
    }

    // 3. Spot Retouch / Paint-Over Strokes
    drawRetouchStrokes(sCtx);

    // 4. Overlay Layers
    for (const layer of state.layers) {
      drawLayer(sCtx, layer, includeSelection && layer.id === state.selectedLayerId);
    }

    // Update Stage Badges
    $('stageDimBadge').textContent = `${W} × ${H}`;
    $('stageRatioBadge').textContent = state.ratioLabel;
    const modeLabel = state.fitMode === 'fit'
      ? `Fit • ${{ edge: 'Auto Edge', solid: 'Solid', gradient: 'Gradient', blur: 'Blur' }[state.bgType]}`
      : `Fill • ${state.fillScale.toFixed(2)}×`;
    $('stageModeBadge').textContent = modeLabel;
  }

  /* ---------- Canvas Pointer Interaction (Drag Layers / Paint / Eyedrop) ---------- */
  let pointerActive = false;
  let draggingLayer = null;
  let dragOffset = { x: 0, y: 0 };
  let activeStroke = null;
  let dragPushedUndo = false;

  function getCanvasCoords(e) {
    const rect = studioCanvas.getBoundingClientRect();
    const scaleX = studioCanvas.width / (rect.width || 1);
    const scaleY = studioCanvas.height / (rect.height || 1);
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  }

  function hitTestLayer(pt) {
    for (let i = state.layers.length - 1; i >= 0; i--) {
      const l = state.layers[i];
      if (l.visible === false) continue;
      const box = measureLayerBox(sCtx, l);
      const dx = pt.x - l.x;
      const dy = pt.y - l.y;
      const rad = -((l.rotation || 0) * Math.PI) / 180;
      const lx = (dx * Math.cos(rad) - dy * Math.sin(rad)) / (l.scale || 1);
      const ly = (dx * Math.sin(rad) + dy * Math.cos(rad)) / (l.scale || 1);
      if (Math.abs(lx) <= box.w / 2 + 18 && Math.abs(ly) <= box.h / 2 + 18) {
        return l;
      }
    }
    return null;
  }

  studioCanvas.addEventListener('pointerdown', (e) => {
    if (state.activeTab === 'motion') return;
    const pt = getCanvasCoords(e);

    if (state.toolMode === 'eyedrop') {
      const px = clamp(Math.floor(pt.x), 0, studioCanvas.width - 1);
      const py = clamp(Math.floor(pt.y), 0, studioCanvas.height - 1);
      const d = sCtx.getImageData(px, py, 1, 1).data;
      const hex = rgbToHex(d[0], d[1], d[2]);
      if (state.eyedropTarget === 'brush') {
        state.brushColor = hex;
        $('brushColor').value = hex;
        setToolMode('paint');
      } else {
        state.bgType = 'solid';
        state.bgColor1 = hex;
        $('selectBgType').value = 'solid';
        $('inputBgColor1').value = hex;
        $('inputBgHex1').value = hex;
        updateBgTypeUI();
        setToolMode('layers');
        renderStudioCanvas();
      }
      toast(`Picked color ${hex.toUpperCase()}`, 'ok');
      return;
    }

    pointerActive = true;
    studioCanvas.setPointerCapture(e.pointerId);

    if (state.toolMode === 'paint') {
      pushUndo();
      activeStroke = {
        color: state.brushColor,
        size: state.brushSize,
        hardness: state.brushHardness,
        points: [pt]
      };
      state.strokes.push(activeStroke);
      renderStudioCanvas();
      return;
    }

    // Move layers mode
    const hit = hitTestLayer(pt);
    if (hit) {
      state.selectedLayerId = hit.id;
      draggingLayer = hit;
      dragOffset = { x: pt.x - hit.x, y: pt.y - hit.y };
      dragPushedUndo = false;
      renderLayerList();
      syncSelectedLayerForm();
      renderStudioCanvas();
    } else if (state.selectedLayerId) {
      state.selectedLayerId = null;
      renderLayerList();
      syncSelectedLayerForm();
      renderStudioCanvas();
    }
  });

  studioCanvas.addEventListener('pointermove', (e) => {
    if (!pointerActive) return;
    const pt = getCanvasCoords(e);
    if (state.toolMode === 'paint' && activeStroke) {
      activeStroke.points.push(pt);
      renderStudioCanvas();
    } else if (draggingLayer) {
      if (!dragPushedUndo) {
        pushUndo();
        dragPushedUndo = true;
      }
      draggingLayer.x = clamp(pt.x - dragOffset.x, 0, state.canvasW);
      draggingLayer.y = clamp(pt.y - dragOffset.y, 0, state.canvasH);
      renderStudioCanvas();
    }
  });

  function endPointer() {
    pointerActive = false;
    draggingLayer = null;
    activeStroke = null;
    dragPushedUndo = false;
  }
  studioCanvas.addEventListener('pointerup', endPointer);
  studioCanvas.addEventListener('pointercancel', endPointer);

  /* ---------- Tab Navigation ---------- */
  function setStageMode(isMotion) {
    studioCanvas.classList.toggle('hidden', isMotion);
    motionCanvas.classList.toggle('hidden', !isMotion);
    $('motionTransportBar').style.display = isMotion ? 'flex' : 'none';
    if (isMotion) {
      $('canvasHint').textContent = 'Motion preview — tap Play or export GIF89a';
      renderMotionFrame(state.motionTime);
    } else {
      stopMotionPlayback();
      $('canvasHint').textContent = state.cropActive
        ? 'Crop mode: drag box to move, corner to resize'
        : state.toolMode === 'paint'
          ? 'Spot Retouch: drag to paint over blemishes'
          : 'Zero watermarks. Zero quotas. Just crisp pixels.';
      renderStudioCanvas();
    }
  }

  function switchTab(tab) {
    const mapped = tab === 'motion' ? 'studio' : (tab === 'layers' || tab === 'frame' || tab === 'kits') ? 'advanced' : tab;
    state.activeTab = mapped;
    document.querySelectorAll('.desktop-tab-btn, .bottom-nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === mapped);
    });
    document.querySelectorAll('.tab-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.id === `pane-${mapped}`);
    });
    if (tab !== 'motion') {
      setStageMode(false);
    } else {
      setStageMode(true);
    }
  }

  document.querySelectorAll('.desktop-tab-btn, .bottom-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  function setToolMode(mode, eyedropTarget = 'bg') {
    state.toolMode = mode;
    state.eyedropTarget = eyedropTarget;
    $('btnToolLayers').classList.toggle('active', mode === 'layers');
    $('btnToolPaint').classList.toggle('active', mode === 'paint');
    $('retouchControls').classList.toggle('hidden', mode !== 'paint');
    studioCanvas.classList.remove('mode-paint', 'mode-eyedrop', 'mode-move');
    if (mode === 'paint') studioCanvas.classList.add('mode-paint');
    else if (mode === 'eyedrop') studioCanvas.classList.add('mode-eyedrop');
    else studioCanvas.classList.add('mode-move');
    if (state.activeTab !== 'motion') {
      $('canvasHint').textContent = mode === 'eyedrop'
        ? 'Tap anywhere on the canvas to sample a color'
        : mode === 'paint'
          ? 'Spot Retouch active — drag to paint over blemishes'
          : 'Drop an image here or drag overlays directly';
    }
  }

  /* ---------- Frame & Ratio Controls ---------- */
  function updateBgTypeUI() {
    $('bgSolidControls').classList.toggle('hidden', state.bgType !== 'solid');
    $('bgGradientControls').classList.toggle('hidden', state.bgType !== 'gradient');
    $('bgBlurControls').classList.toggle('hidden', state.bgType !== 'blur');
  }

  async function setMainImageFromUrl(dataUrl) {
    try {
      const img = await loadImageFromDataUrl(dataUrl);
      state.mainImage = img;
      state.mainImageDataUrl = dataUrl;
      state.edgeColor = sampleEdgeColor(img);
      renderStudioCanvas();
    } catch (err) {
      toast(err.message || 'Could not load image', 'error');
    }
  }

  $('inputMainImage').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    if (files.length === 1) {
      const url = await readFileAsDataUrl(files[0]);
      await setMainImageFromUrl(url);
      toast(`Loaded ${files[0].name}`, 'ok');
    } else {
      const firstUrl = await readFileAsDataUrl(files[0]);
      await setMainImageFromUrl(firstUrl);
      const newScenes = [];
      for (const file of files) {
        const url = await readFileAsDataUrl(file);
        const img = await loadImageFromDataUrl(url);
        newScenes.push({
          id: uid('scene'),
          name: file.name,
          dataUrl: url,
          img,
          duration: Number($('studioGifSpeed').value || 15) / 10,
          motion: 'none'
        });
      }
      state.scenes = newScenes;
      renderSceneList();
      if (typeof renderStudioFrameStrip === 'function') renderStudioFrameStrip();
      toast(`Loaded ${files.length} frames into GIF maker!`, 'ok');
    }
    e.target.value = '';
  });

  // Drag & Drop onto viewport or dropzone
  [$('canvasViewport'), $('imageDropzone')].forEach((el) => {
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('drop-active', 'drag-over');
    });
    el.addEventListener('dragleave', () => {
      el.classList.remove('drop-active', 'drag-over');
    });
    el.addEventListener('drop', async (e) => {
      e.preventDefault();
      el.classList.remove('drop-active', 'drag-over');
      const file = e.dataTransfer?.files?.[0];
      if (!file || !file.type.startsWith('image/')) return;
      const url = await readFileAsDataUrl(file);
      await setMainImageFromUrl(url);
      toast(`Dropped ${file.name}`, 'ok');
    });
  });

  $('btnLoadDemoArt').addEventListener('click', async () => {
    await setMainImageFromUrl(await buildDemoImageDataUrl(1));
    toast('Loaded Koaldify demo comic graphic', 'ok');
  });

  $('ratioPresetGrid').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    document.querySelectorAll('#ratioPresetGrid .chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    const oldW = state.canvasW, oldH = state.canvasH;
    state.canvasW = Number(chip.dataset.w);
    state.canvasH = Number(chip.dataset.h);
    state.ratioLabel = chip.dataset.label;
    $('inputCanvasW').value = state.canvasW;
    $('inputCanvasH').value = state.canvasH;
    // Keep overlays proportionally positioned
    const sx = state.canvasW / (oldW || 1);
    const sy = state.canvasH / (oldH || 1);
    state.layers.forEach((l) => { l.x *= sx; l.y *= sy; });
    renderStudioCanvas();
    if (state.activeTab === 'motion') renderMotionFrame(state.motionTime);
  });

  $('btnApplyCustomSize').addEventListener('click', () => {
    const w = clamp(parseInt($('inputCanvasW').value, 10) || 1080, 64, 4096);
    const h = clamp(parseInt($('inputCanvasH').value, 10) || 1350, 64, 4096);
    const oldW = state.canvasW, oldH = state.canvasH;
    state.canvasW = w;
    state.canvasH = h;
    state.ratioLabel = 'Custom';
    $('inputCanvasW').value = w;
    $('inputCanvasH').value = h;
    document.querySelectorAll('#ratioPresetGrid .chip').forEach((c) => c.classList.remove('active'));
    const sx = w / (oldW || 1), sy = h / (oldH || 1);
    state.layers.forEach((l) => { l.x *= sx; l.y *= sy; });
    renderStudioCanvas();
    toast(`Canvas set to ${w}×${h}px`);
  });

  $('btnModeFit').addEventListener('click', () => {
    state.fitMode = 'fit';
    $('btnModeFit').classList.add('active');
    $('btnModeFill').classList.remove('active');
    $('fitOptionsBox').classList.remove('hidden');
    $('fillOptionsBox').classList.add('hidden');
    renderStudioCanvas();
  });

  $('btnModeFill').addEventListener('click', () => {
    state.fitMode = 'fill';
    $('btnModeFill').classList.add('active');
    $('btnModeFit').classList.remove('active');
    $('fillOptionsBox').classList.remove('hidden');
    $('fitOptionsBox').classList.add('hidden');
    renderStudioCanvas();
  });

  $('selectBgType').addEventListener('change', (e) => {
    state.bgType = e.target.value;
    updateBgTypeUI();
    renderStudioCanvas();
  });

  $('inputBgColor1').addEventListener('input', (e) => {
    state.bgColor1 = e.target.value;
    $('inputBgHex1').value = e.target.value.toUpperCase();
    renderStudioCanvas();
  });

  $('inputBgHex1').addEventListener('change', (e) => {
    const val = e.target.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(val)) {
      state.bgColor1 = val;
      $('inputBgColor1').value = val;
      renderStudioCanvas();
    }
  });

  $('btnBgEyedrop').addEventListener('click', () => {
    setToolMode('eyedrop', 'bg');
    toast('Tap the canvas to pick a fill color');
  });

  $('btnStageEyedrop').addEventListener('click', () => {
    setToolMode('eyedrop', state.toolMode === 'paint' ? 'brush' : 'bg');
    toast('Tap the canvas to sample a color');
  });

  $('btnToggleChecker').addEventListener('click', () => {
    state.showChecker = !state.showChecker;
    $('canvasViewport').style.backgroundImage = state.showChecker ? '' : 'none';
  });

  $('inputBgGradA').addEventListener('input', (e) => { state.bgGradA = e.target.value; renderStudioCanvas(); });
  $('inputBgGradB').addEventListener('input', (e) => { state.bgGradB = e.target.value; renderStudioCanvas(); });
  $('inputGradAngle').addEventListener('input', (e) => {
    state.bgGradAngle = Number(e.target.value);
    $('valGradAngle').textContent = `${state.bgGradAngle}°`;
    renderStudioCanvas();
  });
  $('inputBgBlur').addEventListener('input', (e) => {
    state.bgBlur = Number(e.target.value);
    $('valBgBlur').textContent = `${state.bgBlur}px`;
    renderStudioCanvas();
  });

  $('inputFillScale').addEventListener('input', (e) => {
    state.fillScale = Number(e.target.value) / 100;
    $('valFillScale').textContent = `${state.fillScale.toFixed(2)}×`;
    renderStudioCanvas();
  });
  $('inputFillPanX').addEventListener('input', (e) => {
    state.fillPanX = Number(e.target.value);
    $('valFillPanX').textContent = `${state.fillPanX}%`;
    renderStudioCanvas();
  });
  $('inputFillPanY').addEventListener('input', (e) => {
    state.fillPanY = Number(e.target.value);
    $('valFillPanY').textContent = `${state.fillPanY}%`;
    renderStudioCanvas();
  });

  // Image Enhancement Sliders
  const filterBind = [
    ['fltBrightness', 'brightness', 'valBrightness'],
    ['fltContrast', 'contrast', 'valContrast'],
    ['fltSaturation', 'saturation', 'valSaturation'],
    ['fltSharpness', 'sharpness', 'valSharpness'],
    ['fltWarmth', 'warmth', 'valWarmth'],
    ['fltVignette', 'vignette', 'valVignette']
  ];
  filterBind.forEach(([id, key, labelId]) => {
    $(id).addEventListener('input', (e) => {
      state.filters[key] = Number(e.target.value);
      $(labelId).textContent = e.target.value;
      renderStudioCanvas();
    });
  });

  $('btnResetFilters').addEventListener('click', () => {
    filterBind.forEach(([id, key, labelId]) => {
      state.filters[key] = 0;
      $(id).value = 0;
      $(labelId).textContent = '0';
    });
    renderStudioCanvas();
    toast('Enhancements reset');
  });

  // Export Format & Full-Res Image Export
  $('exportFormat').addEventListener('change', (e) => {
    const isPng = e.target.value === 'image/png';
    $('exportQualityRow').classList.toggle('hidden', isPng);
  });
  $('exportQualityRow').classList.add('hidden');
  $('exportQuality').addEventListener('input', (e) => {
    $('valExportQuality').textContent = `${e.target.value}%`;
  });

  function exportFullResImage() {
    const mime = $('exportFormat').value;
    const ext = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png';
    const quality = Number($('exportQuality').value) / 100;
    const base = ($('exportFilename').value.trim() || 'koaldify-edit').replace(/[^\w\-]+/g, '-');
    const filename = `${base}-${state.canvasW}x${state.canvasH}.${ext}`;

    state.isExporting = true;
    renderStudioCanvas(false);
    studioCanvas.toBlob((blob) => {
      state.isExporting = false;
      renderStudioCanvas(true);
      if (!blob) {
        toast('Export failed in this browser format. Try PNG.', 'error');
        return;
      }
      triggerDownload(blob, filename);
      recordCompletedExport(filename);
    }, mime, mime === 'image/png' ? undefined : quality);
  }

  $('btnExportImage').addEventListener('click', exportFullResImage);
  $('btnQuickExport').addEventListener('click', () => {
    if (state.activeTab === 'motion') {
      $('btnExportGif').click();
    } else {
      exportFullResImage();
    }
  });

  /* ---------- Overlays & Spot Retouch Controls ---------- */
  $('btnToolLayers').addEventListener('click', () => setToolMode('layers'));
  $('btnToolPaint').addEventListener('click', () => setToolMode('paint'));
  $('brushColor').addEventListener('input', (e) => { state.brushColor = e.target.value; });
  $('btnBrushEyedrop').addEventListener('click', () => {
    setToolMode('eyedrop', 'brush');
    toast('Tap canvas to sample paint-over color');
  });
  $('brushSize').addEventListener('input', (e) => {
    state.brushSize = Number(e.target.value);
    $('valBrushSize').textContent = `${state.brushSize}px`;
  });
  $('brushHardness').addEventListener('input', (e) => {
    state.brushHardness = Number(e.target.value);
    $('valBrushHardness').textContent = `${state.brushHardness}%`;
  });
  $('btnClearStrokes').addEventListener('click', () => {
    if (!state.strokes.length) return;
    pushUndo();
    state.strokes = [];
    renderStudioCanvas();
    toast('Cleared paint-over strokes');
  });

  $('btnUndo').addEventListener('click', doUndo);
  $('btnQuickUndo').addEventListener('click', doUndo);
  $('btnRedo').addEventListener('click', doRedo);
  $('btnQuickRedo').addEventListener('click', doRedo);

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.target.matches('input,textarea')) {
      e.preventDefault();
      if (e.shiftKey) doRedo();
      else doUndo();
    }
  });

  function getActiveKit() {
    return state.kits.find((k) => k.id === state.activeKitId) || state.kits[0] || DEFAULT_KITS[0];
  }

  function addOverlay(type, extra = {}) {
    pushUndo();
    const kit = getActiveKit();
    const layer = {
      id: uid('layer'),
      type,
      visible: true,
      x: state.canvasW / 2,
      y: type === 'banner' ? state.canvasH * 0.16 : type === 'bubble' ? state.canvasH * 0.25 : state.canvasH * 0.80,
      scale: 1,
      rotation: 0,
      opacity: 100,
      uppercase: type === 'banner',
      fontFamily: kit.font || "'Arial Black', Impact, sans-serif",
      fontSize: type === 'banner' ? 50 : type === 'bubble' ? 44 : 66,
      text: type === 'banner' ? 'NEW RELEASE' : type === 'bubble' ? 'ZERO WATERMARKS!' : 'KOALDIFY',
      fillColor: type === 'banner' ? (kit.colors[3] || '#B22222') : '#F3F6F8',
      textColor: type === 'banner' ? '#FFFFFF' : type === 'bubble' ? '#0C1418' : (kit.colors[1] || '#F2B705'),
      strokeColor: '#0C1418',
      bubbleStyle: 'round',
      bubbleTail: 'left',
      ...extra
    };
    state.layers.push(layer);
    state.selectedLayerId = layer.id;
    setToolMode('layers');
    renderLayerList();
    syncSelectedLayerForm();
    renderStudioCanvas();
    renderStudioCanvas();
  }

  $('btnAddText').addEventListener('click', () => addOverlay('text'));
  $('btnAddBubble').addEventListener('click', () => addOverlay('bubble'));
  $('btnAddBanner').addEventListener('click', () => addOverlay('banner'));

  async function addCrewSticker(key, label) {
    const uri = CREW_SVGS[key];
    if (!uri) return;
    const img = await loadImageFromDataUrl(uri);
    addOverlay('sticker', { dataUrl: uri, img, text: label, y: state.canvasH / 2, scale: 0.9 });
    toast(`Dropped in ${label}!`, 'ok');
  }
  if ($('btnCrewKoala')) $('btnCrewKoala').addEventListener('click', () => addCrewSticker('koala', 'Koala'));
  if ($('btnCrewRaccoon')) $('btnCrewRaccoon').addEventListener('click', () => addCrewSticker('raccoon', 'Raccoon'));
  if ($('btnCrewTurtle')) $('btnCrewTurtle').addEventListener('click', () => addCrewSticker('turtle', 'Turtle'));

  $('inputAddSticker').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await readFileAsDataUrl(file);
    const img = await loadImageFromDataUrl(dataUrl);
    addOverlay('sticker', { dataUrl, img, text: file.name, y: state.canvasH / 2 });
    toast(`Added sticker: ${file.name}`, 'ok');
    e.target.value = '';
  });

  function getSelectedLayer() {
    return state.layers.find((l) => l.id === state.selectedLayerId) || null;
  }

  function syncSelectedLayerForm() {
    const l = getSelectedLayer();
    $('selectedLayerType').textContent = l ? l.type.toUpperCase() : 'None';
    $('layerPropsEmpty').classList.toggle('hidden', Boolean(l));
    $('layerPropsForm').classList.toggle('hidden', !l);
    if (!l) return;

    const isSticker = l.type === 'sticker';
    $('propTextWrap').classList.toggle('hidden', isSticker);
    $('propColorsWrap').classList.toggle('hidden', isSticker);
    $('propUppercaseWrap').classList.toggle('hidden', isSticker);
    $('propBubbleWrap').classList.toggle('hidden', l.type !== 'bubble');

    $('propText').value = l.text || '';
    $('propBubbleStyle').value = l.bubbleStyle || 'round';
    $('propBubbleTail').value = l.bubbleTail || 'left';
    $('propFillColor').value = l.fillColor || '#B22222';
    $('propTextColor').value = l.textColor || '#FFFFFF';
    $('propStrokeColor').value = l.strokeColor || '#0C1418';
    $('propFontFamily').value = l.fontFamily || 'system-ui, -apple-system, sans-serif';
    $('propScale').value = Math.round((l.scale || 1) * 100);
    $('valPropScale').textContent = `${(l.scale || 1).toFixed(2)}×`;
    $('propRotation').value = Math.round(l.rotation || 0);
    $('valPropRotation').textContent = `${Math.round(l.rotation || 0)}°`;
    $('propOpacity').value = Math.round(l.opacity ?? 100);
    $('valPropOpacity').textContent = `${Math.round(l.opacity ?? 100)}%`;
    $('btnToggleUppercase').textContent = `AA Uppercase: ${l.uppercase ? 'ON' : 'OFF'}`;
  }

  $('propText').addEventListener('input', (e) => {
    const l = getSelectedLayer(); if (!l) return;
    l.text = e.target.value; renderLayerList(); renderStudioCanvas();
  });
  $('propBubbleStyle').addEventListener('change', (e) => {
    const l = getSelectedLayer(); if (!l) return;
    pushUndo(); l.bubbleStyle = e.target.value; renderStudioCanvas();
  });
  $('propBubbleTail').addEventListener('change', (e) => {
    const l = getSelectedLayer(); if (!l) return;
    pushUndo(); l.bubbleTail = e.target.value; renderStudioCanvas();
  });
  $('propFillColor').addEventListener('input', (e) => {
    const l = getSelectedLayer(); if (!l) return;
    l.fillColor = e.target.value; renderStudioCanvas();
  });
  $('propTextColor').addEventListener('input', (e) => {
    const l = getSelectedLayer(); if (!l) return;
    l.textColor = e.target.value; renderStudioCanvas();
  });
  $('propStrokeColor').addEventListener('input', (e) => {
    const l = getSelectedLayer(); if (!l) return;
    l.strokeColor = e.target.value; renderStudioCanvas();
  });
  $('propFontFamily').addEventListener('change', (e) => {
    const l = getSelectedLayer(); if (!l) return;
    pushUndo(); l.fontFamily = e.target.value; renderStudioCanvas();
  });
  $('propScale').addEventListener('input', (e) => {
    const l = getSelectedLayer(); if (!l) return;
    l.scale = Number(e.target.value) / 100;
    $('valPropScale').textContent = `${l.scale.toFixed(2)}×`;
    renderStudioCanvas();
  });
  $('propRotation').addEventListener('input', (e) => {
    const l = getSelectedLayer(); if (!l) return;
    l.rotation = Number(e.target.value);
    $('valPropRotation').textContent = `${l.rotation}°`;
    renderStudioCanvas();
  });
  $('propOpacity').addEventListener('input', (e) => {
    const l = getSelectedLayer(); if (!l) return;
    l.opacity = Number(e.target.value);
    $('valPropOpacity').textContent = `${l.opacity}%`;
    renderStudioCanvas();
  });
  $('btnToggleUppercase').addEventListener('click', () => {
    const l = getSelectedLayer(); if (!l) return;
    pushUndo(); l.uppercase = !l.uppercase;
    syncSelectedLayerForm(); renderStudioCanvas();
  });
  $('btnLayerDup').addEventListener('click', () => {
    const l = getSelectedLayer(); if (!l) return;
    pushUndo();
    const copy = { ...l, id: uid('layer'), x: l.x + 34, y: l.y + 34 };
    state.layers.push(copy);
    state.selectedLayerId = copy.id;
    renderLayerList(); syncSelectedLayerForm(); renderStudioCanvas();
  });
  $('btnLayerDelete').addEventListener('click', () => {
    const l = getSelectedLayer(); if (!l) return;
    pushUndo();
    state.layers = state.layers.filter((x) => x.id !== l.id);
    state.selectedLayerId = null;
    renderLayerList(); syncSelectedLayerForm(); renderStudioCanvas();
  });

  function renderLayerList() {
    $('layerCountBadge').textContent = `${state.layers.length} layer${state.layers.length === 1 ? '' : 's'}`;
    const list = $('layerList');
    if (state.layers.length === 0) {
      list.innerHTML = '<div class="card-sub" style="margin:0;">No overlays yet. Add text, a speech bubble, banner, or sticker above.</div>';
      return;
    }
    // Display top layer first
    list.innerHTML = '';
    for (let i = state.layers.length - 1; i >= 0; i--) {
      const l = state.layers[i];
      const item = document.createElement('div');
      item.className = `list-item ${l.id === state.selectedLayerId ? 'selected' : ''}`;
      const icon = l.type === 'bubble' ? '💬' : l.type === 'banner' ? '🏷' : l.type === 'sticker' ? '🧩' : 'T';
      item.innerHTML = `
        <div style="font-size:16px;width:24px;text-align:center;">${icon}</div>
        <div class="list-item-main">
          <div class="list-item-title">${escapeHtml(l.text || l.type)}</div>
          <div class="list-item-sub">${l.type} • ${l.visible === false ? 'Hidden' : 'Visible'}</div>
        </div>
        <div class="list-item-actions">
          <button type="button" class="btn btn-sm btn-icon btn-ghost" data-act="up" title="Bring Forward">▲</button>
          <button type="button" class="btn btn-sm btn-icon btn-ghost" data-act="dn" title="Send Back">▼</button>
          <button type="button" class="btn btn-sm btn-icon btn-ghost" data-act="vis" title="Toggle Visibility">${l.visible === false ? '🚫' : '👁'}</button>
          <button type="button" class="btn btn-sm btn-icon btn-crimson" data-act="del" title="Delete">✕</button>
        </div>
      `;
      item.addEventListener('click', (ev) => {
        const actBtn = ev.target.closest('button[data-act]');
        if (actBtn) {
          ev.stopPropagation();
          const act = actBtn.dataset.act;
          const idx = state.layers.findIndex((x) => x.id === l.id);
          if (idx < 0) return;
          pushUndo();
          if (act === 'vis') l.visible = l.visible === false;
          else if (act === 'del') {
            state.layers.splice(idx, 1);
            if (state.selectedLayerId === l.id) state.selectedLayerId = null;
          } else if (act === 'up' && idx < state.layers.length - 1) {
            [state.layers[idx], state.layers[idx + 1]] = [state.layers[idx + 1], state.layers[idx]];
          } else if (act === 'dn' && idx > 0) {
            [state.layers[idx], state.layers[idx - 1]] = [state.layers[idx - 1], state.layers[idx]];
          }
          renderLayerList();
          syncSelectedLayerForm();
          renderStudioCanvas();
          return;
        }
        state.selectedLayerId = l.id;
        renderLayerList();
        syncSelectedLayerForm();
        renderStudioCanvas();
      });
      list.appendChild(item);
    }
  }

  /* ---------- Splash & Motion Timeline (Scenes, Audio, GIF/Video Export) ---------- */
  function getTotalMotionDuration() {
    if (state.scenes.length === 0) return 0;
    let total = 0;
    for (let i = 0; i < state.scenes.length; i++) {
      total += Number(state.scenes[i].duration) || 2;
    }
    return Math.max(0.5, total);
  }

  function renderSceneList() {
    const list = $('sceneList');
    if (state.scenes.length === 0) {
      list.innerHTML = '<div class="card-sub" style="margin:0;">Add one or more images to build your motion timeline.</div>';
      updateMotionTimeUI();
      return;
    }
    list.innerHTML = '';
    state.scenes.forEach((sc, idx) => {
      const card = document.createElement('div');
      card.className = 'scene-card';
      card.draggable = true;
      card.innerHTML = `
        <div class="scene-top">
          <img class="scene-thumb" src="${sc.dataUrl}" alt="${escapeHtml(sc.name)}" />
          <div style="flex:1;min-width:0;">
            <div class="list-item-title">Scene ${idx + 1}: ${escapeHtml(sc.name)}</div>
            <div class="btn-row" style="margin-top:5px;gap:5px;">
              <button type="button" class="btn btn-sm btn-ghost" data-sc="m1">1×</button>
              <button type="button" class="btn btn-sm btn-ghost" data-sc="m2">2×</button>
              <button type="button" class="btn btn-sm btn-ghost" data-sc="m3">3×</button>
              <button type="button" class="btn btn-sm btn-icon btn-ghost" data-sc="up" ${idx === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="btn btn-sm btn-icon btn-ghost" data-sc="dn" ${idx === state.scenes.length - 1 ? 'disabled' : ''}>↓</button>
              <button type="button" class="btn btn-sm btn-icon btn-ghost" data-sc="dup" title="Duplicate">⧉</button>
              <button type="button" class="btn btn-sm btn-icon btn-crimson" data-sc="del" title="Remove">✕</button>
            </div>
          </div>
        </div>
        <div class="scene-controls-grid">
          <div class="field" style="margin:0;">
            <label>Hold (0.5–20s)</label>
            <input type="number" data-sc-dur min="0.5" max="20" step="0.5" value="${sc.duration}" />
          </div>
          <div class="field" style="margin:0;">
            <label>Motion Preset</label>
            <select data-sc-motion>
              <option value="none" ${sc.motion === 'none' ? 'selected' : ''}>None</option>
              <option value="zoom-in" ${sc.motion === 'zoom-in' ? 'selected' : ''}>Slow Zoom In</option>
              <option value="zoom-out" ${sc.motion === 'zoom-out' ? 'selected' : ''}>Slow Zoom Out</option>
              <option value="pan-up" ${sc.motion === 'pan-up' ? 'selected' : ''}>Pan Up</option>
              <option value="pan-down" ${sc.motion === 'pan-down' ? 'selected' : ''}>Pan Down</option>
            </select>
          </div>
        </div>
      `;

      // Drag reorder
      card.addEventListener('dragstart', () => {
        state.dragSceneId = sc.id;
        card.classList.add('dragging');
      });
      card.addEventListener('dragend', () => {
        state.dragSceneId = null;
        card.classList.remove('dragging');
      });
      card.addEventListener('dragover', (e) => e.preventDefault());
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        if (!state.dragSceneId || state.dragSceneId === sc.id) return;
        const fromIdx = state.scenes.findIndex((x) => x.id === state.dragSceneId);
        const toIdx = state.scenes.findIndex((x) => x.id === sc.id);
        if (fromIdx < 0 || toIdx < 0) return;
        const [moved] = state.scenes.splice(fromIdx, 1);
        state.scenes.splice(toIdx, 0, moved);
        renderSceneList();
        renderMotionFrame(state.motionTime);
      });

      card.querySelector('[data-sc-dur]').addEventListener('change', (e) => {
        sc.duration = clamp(parseFloat(e.target.value) || 2, 0.5, 20);
        e.target.value = sc.duration;
        updateMotionTimeUI();
        renderMotionFrame(state.motionTime);
      });
      card.querySelector('[data-sc-motion]').addEventListener('change', (e) => {
        sc.motion = e.target.value;
        renderMotionFrame(state.motionTime);
      });
      card.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-sc]');
        if (!b) return;
        const act = b.dataset.sc;
        if (act === 'm1') sc.duration = 1.5;
        else if (act === 'm2') sc.duration = clamp(Math.round(sc.duration * 2 * 2) / 2, 0.5, 20);
        else if (act === 'm3') sc.duration = clamp(Math.round(sc.duration * 3 * 2) / 2, 0.5, 20);
        else if (act === 'up' && idx > 0) {
          [state.scenes[idx], state.scenes[idx - 1]] = [state.scenes[idx - 1], state.scenes[idx]];
        } else if (act === 'dn' && idx < state.scenes.length - 1) {
          [state.scenes[idx], state.scenes[idx + 1]] = [state.scenes[idx + 1], state.scenes[idx]];
        } else if (act === 'dup') {
          state.scenes.splice(idx + 1, 0, { ...sc, id: uid('scene') });
        } else if (act === 'del') {
          state.scenes.splice(idx, 1);
        }
        renderSceneList();
        renderMotionFrame(state.motionTime);
      });
      list.appendChild(card);
    });
    updateMotionTimeUI();
  }

  $('inputAddScenes').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    for (const file of files) {
      try {
        const url = await readFileAsDataUrl(file);
        const img = await loadImageFromDataUrl(url);
        state.scenes.push({
          id: uid('scene'),
          name: file.name,
          dataUrl: url,
          img,
          duration: 2.5,
          motion: state.scenes.length % 2 === 0 ? 'zoom-in' : 'pan-up'
        });
      } catch (_) {
        toast(`Skipped unreadable file: ${file.name}`, 'error');
      }
    }
    renderSceneList();
    renderMotionFrame(0);
    toast(`Added ${files.length} scene${files.length === 1 ? '' : 's'}`, 'ok');
    e.target.value = '';
  });

  $('inputCrossfade').addEventListener('input', (e) => {
    state.crossfade = Number(e.target.value) / 10;
    $('valCrossfade').textContent = `${state.crossfade.toFixed(1)}s`;
    renderMotionFrame(state.motionTime);
  });

  function drawSceneWithMotion(ctx, sc, progress, alpha, W, H) {
    if (!sc || !sc.img) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    const img = sc.img;
    let scale = 1;
    let panY = 0;

    if (sc.motion === 'zoom-in') scale = 1 + 0.14 * progress;
    else if (sc.motion === 'zoom-out') scale = 1.14 - 0.14 * progress;
    else if (sc.motion === 'pan-up') { scale = 1.12; panY = (0.5 - progress) * H * 0.08; }
    else if (sc.motion === 'pan-down') { scale = 1.12; panY = (progress - 0.5) * H * 0.08; }

    // Cover background with subtle darkened blur or fit inside
    const baseScale = Math.max(W / img.width, H / img.height);
    const dw = img.width * baseScale * scale;
    const dh = img.height * baseScale * scale;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2 + panY, dw, dh);
    ctx.restore();
  }

  function renderMotionFrame(t, targetCtx = mCtx, targetCanvas = motionCanvas) {
    const W = targetCanvas === motionCanvas ? state.canvasW : targetCanvas.width;
    const H = targetCanvas === motionCanvas ? state.canvasH : targetCanvas.height;
    if (targetCanvas === motionCanvas && (targetCanvas.width !== W || targetCanvas.height !== H)) {
      targetCanvas.width = W;
      targetCanvas.height = H;
    }

    targetCtx.fillStyle = state.bgColor1 || '#122026';
    targetCtx.fillRect(0, 0, W, H);
    if (state.scenes.length === 0) return;

    const total = getTotalMotionDuration();
    const curT = clamp(t, 0, total);
    let acc = 0;
    let sceneIdx = state.scenes.length - 1;
    let localT = 0;

    for (let i = 0; i < state.scenes.length; i++) {
      const dur = Number(state.scenes[i].duration) || 2;
      if (curT <= acc + dur || i === state.scenes.length - 1) {
        sceneIdx = i;
        localT = clamp(curT - acc, 0, dur);
        break;
      }
      acc += dur;
    }

    const sc = state.scenes[sceneIdx];
    const dur = Number(sc.duration) || 2;
    const progress = dur > 0 ? localT / dur : 0;
    const xf = Math.min(state.crossfade, dur * 0.45);

    if (xf > 0 && sceneIdx > 0 && localT < xf) {
      const prev = state.scenes[sceneIdx - 1];
      const blend = localT / xf;
      drawSceneWithMotion(targetCtx, prev, 1, 1, W, H);
      drawSceneWithMotion(targetCtx, sc, progress, blend, W, H);
    } else {
      drawSceneWithMotion(targetCtx, sc, progress, 1, W, H);
    }
  }

  function updateMotionTimeUI() {
    const total = getTotalMotionDuration();
    $('motionTimeReadout').textContent = `${state.motionTime.toFixed(1)} / ${total.toFixed(1)}s`;
    $('motionScrub').value = total > 0 ? Math.round((state.motionTime / total) * 1000) : 0;
  }

  function stopMotionAudio() {
    if (state.audioSource) {
      try { state.audioSource.stop(); } catch (_) {}
      state.audioSource = null;
    }
  }

  function startMotionAudio(offsetSec = 0) {
    stopMotionAudio();
    if (!state.audioBuffer) return;
    try {
      if (!state.audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        state.audioCtx = new AC();
      }
      if (state.audioCtx.state === 'suspended') state.audioCtx.resume();
      const src = state.audioCtx.createBufferSource();
      const gain = state.audioCtx.createGain();
      src.buffer = state.audioBuffer;
      const playLen = Math.max(0.2, state.audioEnd - state.audioStart);
      const startAt = state.audioStart + (offsetSec % playLen);
      const remain = Math.max(0.1, state.audioEnd - startAt);
      gain.gain.setValueAtTime(1, state.audioCtx.currentTime);
      if (state.audioFadeOut > 0 && remain > state.audioFadeOut) {
        gain.gain.setValueAtTime(1, state.audioCtx.currentTime + remain - state.audioFadeOut);
        gain.gain.linearRampToValueAtTime(0.001, state.audioCtx.currentTime + remain);
      }
      src.connect(gain);
      gain.connect(state.audioCtx.destination);
      src.start(0, startAt, remain);
      state.audioSource = src;
    } catch (_) {}
  }

  function stopMotionPlayback() {
    state.motionPlaying = false;
    $('btnMotionPlay').textContent = '▶ Play';
    if (state.motionRaf) cancelAnimationFrame(state.motionRaf);
    state.motionRaf = null;
    stopMotionAudio();
  }

  function stepMotion(ts) {
    if (!state.motionPlaying) return;
    if (!state.motionLastTs) state.motionLastTs = ts;
    const dt = Math.min(0.1, (ts - state.motionLastTs) / 1000);
    state.motionLastTs = ts;
    const total = getTotalMotionDuration();
    state.motionTime += dt;
    if (state.motionTime >= total) {
      state.motionTime = 0;
      if (state.audioBuffer) startMotionAudio(0);
    }
    renderMotionFrame(state.motionTime);
    updateMotionTimeUI();
    state.motionRaf = requestAnimationFrame(stepMotion);
  }

  $('btnMotionPlay').addEventListener('click', () => {
    if (state.scenes.length === 0) {
      toast('Add at least one scene first', 'error');
      return;
    }
    if (state.motionPlaying) {
      stopMotionPlayback();
    } else {
      state.motionPlaying = true;
      state.motionLastTs = 0;
      $('btnMotionPlay').textContent = '⏸ Pause';
      startMotionAudio(state.motionTime);
      state.motionRaf = requestAnimationFrame(stepMotion);
    }
  });

  $('btnMotionRestart').addEventListener('click', () => {
    state.motionTime = 0;
    renderMotionFrame(0);
    updateMotionTimeUI();
    if (state.motionPlaying) startMotionAudio(0);
  });

  $('motionScrub').addEventListener('input', (e) => {
    const total = getTotalMotionDuration();
    state.motionTime = (Number(e.target.value) / 1000) * total;
    renderMotionFrame(state.motionTime);
    updateMotionTimeUI();
  });

  /* ---------- Local Audio Track & Waveform ---------- */
  function drawWaveform() {
    const c = $('waveformCanvas');
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0F1A1F';
    ctx.fillRect(0, 0, c.width, c.height);
    if (!state.audioBuffer) return;

    const data = state.audioBuffer.getChannelData(0);
    const step = Math.ceil(data.length / c.width);
    const dur = state.audioBuffer.duration || 1;
    const startX = (state.audioStart / dur) * c.width;
    const endX = (state.audioEnd / dur) * c.width;

    // Active trim highlight
    ctx.fillStyle = 'rgba(46, 230, 168, 0.14)';
    ctx.fillRect(startX, 0, Math.max(2, endX - startX), c.height);

    ctx.fillStyle = '#2EE6A8';
    for (let x = 0; x < c.width; x++) {
      let min = 1, max = -1;
      for (let i = 0; i < step; i++) {
        const v = data[x * step + i] || 0;
        if (v < min) min = v;
        if (v > max) max = v;
      }
      const yTop = ((1 - max) / 2) * c.height;
      const h = Math.max(1, ((max - min) / 2) * c.height);
      ctx.fillRect(x, yTop, 1, h);
    }
    // Trim markers
    ctx.fillStyle = '#F2B705';
    ctx.fillRect(startX, 0, 2, c.height);
    ctx.fillRect(Math.min(c.width - 2, endX), 0, 2, c.height);
  }

  $('inputAudioFile').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new Error('Web Audio API unavailable in this browser.');
      if (!state.audioCtx) state.audioCtx = new AC();
      const arrBuf = await file.arrayBuffer();
      const decoded = await state.audioCtx.decodeAudioData(arrBuf);
      state.audioFile = file;
      state.audioBuffer = decoded;
      const maxDur = Math.max(1, decoded.duration);
      state.audioStart = 0;
      state.audioEnd = Math.min(maxDur, getTotalMotionDuration() || maxDur);
      $('audioStart').max = maxDur.toFixed(1);
      $('audioEnd').max = maxDur.toFixed(1);
      $('audioStart').value = state.audioStart;
      $('audioEnd').value = state.audioEnd.toFixed(1);
      $('valAudioStart').textContent = '0.0s';
      $('valAudioEnd').textContent = `${state.audioEnd.toFixed(1)}s`;
      $('audioFileLabel').textContent = `${file.name} (${maxDur.toFixed(1)}s)`;
      $('audioControls').classList.remove('hidden');
      $('btnRemoveAudio').disabled = false;
      drawWaveform();
      toast('Audio track loaded locally', 'ok');
    } catch (err) {
      toast('Could not decode audio file: ' + (err.message || 'unsupported format'), 'error');
    }
    e.target.value = '';
  });

  $('btnRemoveAudio').addEventListener('click', () => {
    stopMotionAudio();
    state.audioFile = null;
    state.audioBuffer = null;
    $('audioFileLabel').textContent = 'Tap to load MP3 / WAV / M4A / OGG';
    $('audioControls').classList.add('hidden');
    $('btnRemoveAudio').disabled = true;
    toast('Audio removed');
  });

  $('audioStart').addEventListener('input', (e) => {
    state.audioStart = Number(e.target.value);
    if (state.audioStart >= state.audioEnd - 0.5) {
      state.audioEnd = Math.min(Number($('audioEnd').max), state.audioStart + 0.5);
      $('audioEnd').value = state.audioEnd.toFixed(1);
      $('valAudioEnd').textContent = `${state.audioEnd.toFixed(1)}s`;
    }
    $('valAudioStart').textContent = `${state.audioStart.toFixed(1)}s`;
    drawWaveform();
  });
  $('audioEnd').addEventListener('input', (e) => {
    state.audioEnd = Math.max(state.audioStart + 0.5, Number(e.target.value));
    $('valAudioEnd').textContent = `${state.audioEnd.toFixed(1)}s`;
    drawWaveform();
  });
  $('audioFadeOut').addEventListener('input', (e) => {
    state.audioFadeOut = Number(e.target.value);
    $('valAudioFadeOut').textContent = `${state.audioFadeOut.toFixed(1)}s`;
  });

  /* ---------- Video MIME Detection ---------- */
  function detectSupportedVideoMime() {
    if (typeof MediaRecorder === 'undefined') return null;
    const candidates = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm'
    ];
    for (const mime of candidates) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(mime)) return mime;
    }
    return '';
  }

  function updateVideoFormatBadge() {
    const mime = detectSupportedVideoMime();
    const badge = $('videoFormatBadge');
    if (mime === null) {
      badge.textContent = 'No MediaRecorder';
      $('btnExportVideo').disabled = true;
    } else if (mime.includes('mp4')) {
      badge.textContent = 'Browser: MP4';
    } else if (mime.includes('webm')) {
      badge.textContent = 'Browser: WebM';
    } else {
      badge.textContent = 'Auto Video';
    }
  }

  /* ---------- Pure-JS Offline Animated GIF Export ---------- */
  $('btnExportGif').addEventListener('click', () => {
    if (state.scenes.length === 0) {
      toast('Add at least one scene before exporting GIF', 'error');
      return;
    }
    stopMotionPlayback();
    const outW = Number($('gifWidth').value) || 480;
    const outH = Math.max(64, Math.round((outW * state.canvasH) / state.canvasW));
    const fps = Number($('gifFps').value) || 10;
    const total = getTotalMotionDuration();
    const frameCount = Math.max(2, Math.min(240, Math.ceil(total * fps)));
    const delayMs = Math.round(1000 / fps);

    const off = document.createElement('canvas');
    off.width = outW;
    off.height = outH;
    const offCtx = off.getContext('2d', { willReadFrequently: true });
    const encoder = GifEncoder.create(outW, outH, 0);

    const status = $('motionExportStatus');
    const bar = $('motionExportBar');
    const pct = $('motionExportPct');
    const lbl = $('motionExportLabel');
    status.classList.remove('hidden');
    $('btnExportGif').disabled = true;
    $('btnExportVideo').disabled = true;
    lbl.textContent = `Encoding GIF (${outW}×${outH}, ${frameCount} frames)…`;

    let i = 0;
    function nextFrame() {
      if (i >= frameCount) {
        const bytes = encoder.finish();
        const blob = new Blob([bytes], { type: 'image/gif' });
        const fname = `koaldify-motion-${outW}x${outH}.gif`;
        triggerDownload(blob, fname);
        status.classList.add('hidden');
        $('btnExportGif').disabled = false;
        $('btnExportVideo').disabled = false;
        recordCompletedExport(fname);
        return;
      }
      const t = (i / Math.max(1, frameCount - 1)) * total;
      renderMotionFrame(t, offCtx, off);
      const rgba = offCtx.getImageData(0, 0, outW, outH).data;
      encoder.addFrame(rgba, delayMs);
      i++;
      const p = Math.round((i / frameCount) * 100);
      bar.style.width = `${p}%`;
      pct.textContent = `${p}%`;
      setTimeout(nextFrame, 0);
    }
    setTimeout(nextFrame, 10);
  });

  /* ---------- MediaRecorder Video Export (WebM / MP4 + Web Audio) ---------- */
  $('btnExportVideo').addEventListener('click', () => {
    if (state.scenes.length === 0) {
      toast('Add at least one scene before exporting video', 'error');
      return;
    }
    const mime = detectSupportedVideoMime();
    if (mime === null) {
      toast('MediaRecorder is unavailable in this browser. Use Animated GIF export instead.', 'error');
      return;
    }
    stopMotionPlayback();
    switchTab('motion');

    const total = getTotalMotionDuration();
    const stream = motionCanvas.captureStream(30);
    let audioNode = null;
    let recAudioCtx = null;

    if (state.audioBuffer) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        recAudioCtx = new AC();
        const dest = recAudioCtx.createMediaStreamDestination();
        const src = recAudioCtx.createBufferSource();
        const gain = recAudioCtx.createGain();
        src.buffer = state.audioBuffer;
        const playLen = Math.min(total, Math.max(0.2, state.audioEnd - state.audioStart));
        gain.gain.setValueAtTime(1, recAudioCtx.currentTime);
        if (state.audioFadeOut > 0 && playLen > state.audioFadeOut) {
          gain.gain.setValueAtTime(1, recAudioCtx.currentTime + playLen - state.audioFadeOut);
          gain.gain.linearRampToValueAtTime(0.001, recAudioCtx.currentTime + playLen);
        }
        src.connect(gain);
        gain.connect(dest);
        dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        src.start(0, state.audioStart, playLen);
        audioNode = src;
      } catch (_) {}
    }

    const opts = mime ? { mimeType: mime } : undefined;
    let recorder;
    try {
      recorder = new MediaRecorder(stream, opts);
    } catch (_) {
      recorder = new MediaRecorder(stream);
    }
    const chunks = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const status = $('motionExportStatus');
    const bar = $('motionExportBar');
    const pct = $('motionExportPct');
    const lbl = $('motionExportLabel');
    status.classList.remove('hidden');
    $('btnExportGif').disabled = true;
    $('btnExportVideo').disabled = true;
    const isMp4 = (recorder.mimeType || mime).includes('mp4');
    lbl.textContent = `Recording ${isMp4 ? 'MP4' : 'WebM'} video (${total.toFixed(1)}s)…`;

    recorder.onstop = () => {
      if (audioNode) { try { audioNode.stop(); } catch (_) {} }
      if (recAudioCtx) { try { recAudioCtx.close(); } catch (_) {} }
      const finalMime = recorder.mimeType || mime || 'video/webm';
      const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: finalMime });
      const fname = `koaldify-motion-${state.canvasW}x${state.canvasH}.${ext}`;
      triggerDownload(blob, fname);
      status.classList.add('hidden');
      $('btnExportGif').disabled = false;
      $('btnExportVideo').disabled = false;
      recordCompletedExport(fname);
    };

    recorder.start(100);
    const startMs = performance.now();
    function tick() {
      const elapsed = (performance.now() - startMs) / 1000;
      renderMotionFrame(elapsed);
      const p = clamp(Math.round((elapsed / total) * 100), 0, 100);
      bar.style.width = `${p}%`;
      pct.textContent = `${p}%`;
      if (elapsed >= total) {
        recorder.stop();
      } else {
        requestAnimationFrame(tick);
      }
    }
    requestAnimationFrame(tick);
  });

  /* ---------- Projects, Brand Kits & BYOK AI Router ---------- */
  function serializeProject() {
    return {
      id: state.projectId,
      name: state.projectName,
      updatedAt: Date.now(),
      canvasW: state.canvasW,
      canvasH: state.canvasH,
      ratioLabel: state.ratioLabel,
      fitMode: state.fitMode,
      bgType: state.bgType,
      bgColor1: state.bgColor1,
      bgGradA: state.bgGradA,
      bgGradB: state.bgGradB,
      bgGradAngle: state.bgGradAngle,
      bgBlur: state.bgBlur,
      fillScale: state.fillScale,
      fillPanX: state.fillPanX,
      fillPanY: state.fillPanY,
      filters: { ...state.filters },
      mainImageDataUrl: state.mainImageDataUrl,
      layers: state.layers.map((l) => ({ ...l, img: undefined })),
      strokes: state.strokes,
      scenes: state.scenes.map((s) => ({
        id: s.id, name: s.name, dataUrl: s.dataUrl, duration: s.duration, motion: s.motion
      })),
      crossfade: state.crossfade
    };
  }

  async function applyProjectObject(p) {
    if (!p) return;
    state.projectId = p.id || uid('proj');
    state.projectName = p.name || 'Loaded Project';
    $('projectNameInput').value = state.projectName;
    $('headerProjectName').textContent = state.projectName;
    state.canvasW = p.canvasW || 1080;
    state.canvasH = p.canvasH || 1350;
    state.ratioLabel = p.ratioLabel || 'Custom';
    $('inputCanvasW').value = state.canvasW;
    $('inputCanvasH').value = state.canvasH;
    state.fitMode = p.fitMode || 'fit';
    state.bgType = p.bgType || 'edge';
    state.bgColor1 = p.bgColor1 || '#1C2E35';
    state.bgGradA = p.bgGradA || '#122026';
    state.bgGradB = p.bgGradB || '#2D4752';
    state.bgGradAngle = p.bgGradAngle ?? 135;
    state.bgBlur = p.bgBlur ?? 28;
    state.fillScale = p.fillScale ?? 1;
    state.fillPanX = p.fillPanX ?? 0;
    state.fillPanY = p.fillPanY ?? 0;
    state.filters = { brightness: 0, contrast: 0, saturation: 0, sharpness: 0, warmth: 0, vignette: 0, ...(p.filters || {}) };
    state.strokes = p.strokes || [];
    state.crossfade = p.crossfade ?? 0.4;

    $('selectBgType').value = state.bgType;
    updateBgTypeUI();
    filterBind.forEach(([id, key, labelId]) => {
      $(id).value = state.filters[key] || 0;
      $(labelId).textContent = String(state.filters[key] || 0);
    });
    if (p.mainImageDataUrl) {
      await setMainImageFromUrl(p.mainImageDataUrl);
    }
    const restoredLayers = [];
    for (const l of p.layers || []) {
      const c = { ...l };
      if (c.type === 'sticker' && c.dataUrl) {
        try { c.img = await loadImageFromDataUrl(c.dataUrl); } catch (_) { c.img = null; }
      }
      restoredLayers.push(c);
    }
    state.layers = restoredLayers;
    state.selectedLayerId = null;

    const restoredScenes = [];
    for (const sc of p.scenes || []) {
      try {
        const img = await loadImageFromDataUrl(sc.dataUrl);
        restoredScenes.push({ ...sc, img });
      } catch (_) {}
    }
    state.scenes = restoredScenes;
    renderLayerList();
    syncSelectedLayerForm();
    renderSceneList();
    renderStudioCanvas();
    renderMotionFrame(0);
  }

  async function refreshProjectList() {
    const list = $('projectList');
    const items = await ProjectDB.list();
    if (!items.length) {
      list.innerHTML = '<div class="card-sub" style="margin:0;">No saved projects yet. Tap Save Project above.</div>';
      return;
    }
    list.innerHTML = '';
    items.forEach((p) => {
      const dt = p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : '';
      const row = document.createElement('div');
      row.className = 'list-item';
      row.innerHTML = `
        <div class="list-item-main">
          <div class="list-item-title">${escapeHtml(p.name)}</div>
          <div class="list-item-sub">${p.canvasW || 1080}×${p.canvasH || 1350} • ${dt}</div>
        </div>
        <div class="list-item-actions">
          <button type="button" class="btn btn-sm btn-emerald" data-p="load">Load</button>
          <button type="button" class="btn btn-sm btn-icon btn-crimson" data-p="del">✕</button>
        </div>
      `;
      row.querySelector('[data-p="load"]').addEventListener('click', async () => {
        await applyProjectObject(p);
        toast(`Loaded "${p.name}"`, 'ok');
      });
      row.querySelector('[data-p="del"]').addEventListener('click', async () => {
        await ProjectDB.remove(p.id);
        await refreshProjectList();
        toast(`Deleted "${p.name}"`);
      });
      list.appendChild(row);
    });
  }

  $('projectNameInput').addEventListener('input', (e) => {
    state.projectName = e.target.value;
    $('headerProjectName').textContent = state.projectName || 'Untitled Project';
  });

  $('btnSaveProject').addEventListener('click', async () => {
    state.projectName = $('projectNameInput').value.trim() || 'Koaldify Draft';
    $('headerProjectName').textContent = state.projectName;
    try {
      await ProjectDB.save(serializeProject());
      await refreshProjectList();
      toast(`Saved "${state.projectName}" locally`, 'ok');
    } catch (err) {
      toast(err.message || 'Save failed', 'error');
    }
  });

  $('btnNewProject').addEventListener('click', async () => {
    state.projectId = uid('proj');
    state.projectName = 'New Koaldify Project';
    $('projectNameInput').value = state.projectName;
    $('headerProjectName').textContent = state.projectName;
    state.layers = [];
    state.strokes = [];
    state.selectedLayerId = null;
    renderLayerList();
    syncSelectedLayerForm();
    renderStudioCanvas();
    toast('Started a fresh draft');
  });

  $('btnExportJson').addEventListener('click', () => {
    const data = JSON.stringify(serializeProject(), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const safeName = (state.projectName || 'koaldify-project').replace(/[^\w\-]+/g, '-');
    triggerDownload(blob, `${safeName}.koaldify.json`);
    toast('Exported portable JSON backup', 'ok');
  });

  $('inputImportJson').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const obj = JSON.parse(text);
      await applyProjectObject(obj);
      toast(`Imported "${obj.name || file.name}"`, 'ok');
    } catch (_) {
      toast('Invalid JSON project backup file.', 'error');
    }
    e.target.value = '';
  });

  /* ---------- Brand Kits ---------- */
  function renderQuickSwatches() {
    const kit = getActiveKit();
    const wrap = $('quickPaletteSwatches1');
    wrap.innerHTML = '';
    (kit.colors || []).forEach((col) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'swatch-dot';
      dot.style.background = col;
      dot.title = `Use ${col}`;
      dot.addEventListener('click', () => {
        state.bgType = 'solid';
        state.bgColor1 = col;
        $('inputBgColor1').value = col;
        $('inputBgHex1').value = col.toUpperCase();
        renderStudioCanvas();
      });
      wrap.appendChild(dot);
    });
  }

  function renderKitList() {
    const list = $('kitList');
    list.innerHTML = '';
    state.kits.forEach((kit) => {
      const card = document.createElement('div');
      card.className = `list-item ${kit.id === state.activeKitId ? 'selected' : ''}`;
      card.innerHTML = `
        <div class="list-item-main">
          <div class="list-item-title">${escapeHtml(kit.name)} ${kit.id === state.activeKitId ? '<span style="color:var(--emerald);font-size:10px;">● ACTIVE</span>' : ''}</div>
          <div class="kit-swatches">${kit.colors.map((c) => `<span class="kit-swatch" style="background:${c}"></span>`).join('')}</div>
        </div>
        <div class="list-item-actions">
          <button type="button" class="btn btn-sm btn-emerald" data-k="apply">Apply</button>
          <button type="button" class="btn btn-sm btn-icon btn-crimson" data-k="del">✕</button>
        </div>
      `;
      card.querySelector('[data-k="apply"]').addEventListener('click', () => {
        state.activeKitId = kit.id;
        ls.set('koaldify_active_kit_v2', kit.id);
        renderKitList();
        renderQuickSwatches();
        toast(`Applied "${kit.name}" brand kit`, 'ok');
      });
      card.querySelector('[data-k="del"]').addEventListener('click', () => {
        if (state.kits.length <= 1) {
          toast('Keep at least one brand kit', 'error');
          return;
        }
        state.kits = state.kits.filter((x) => x.id !== kit.id);
        if (state.activeKitId === kit.id) state.activeKitId = state.kits[0].id;
        ls.set('koaldify_kits_v2', state.kits);
        ls.set('koaldify_active_kit_v2', state.activeKitId);
        renderKitList();
        renderQuickSwatches();
      });
      list.appendChild(card);
    });
  }

  $('btnToggleNewKit').addEventListener('click', () => $('newKitForm').classList.toggle('hidden'));
  $('btnCancelKit').addEventListener('click', () => $('newKitForm').classList.add('hidden'));
  $('btnSaveKit').addEventListener('click', () => {
    const name = $('kitNameInput').value.trim();
    if (!name) { toast('Enter a brand kit name', 'error'); return; }
    const newKit = {
      id: uid('kit'),
      name,
      colors: [$('kitCol1').value, $('kitCol2').value, $('kitCol3').value, $('kitCol4').value],
      font: $('kitFontInput').value
    };
    state.kits.push(newKit);
    state.activeKitId = newKit.id;
    ls.set('koaldify_kits_v2', state.kits);
    ls.set('koaldify_active_kit_v2', newKit.id);
    $('kitNameInput').value = '';
    $('newKitForm').classList.add('hidden');
    renderKitList();
    renderQuickSwatches();
    toast(`Saved & applied "${name}"`, 'ok');
  });

  /* ---------- BYOK Multi-Provider AI Router (Local Settings Only) ---------- */
  function renderAiProviders() {
    if (!$('aiPrimaryProvider') || !$('providerList')) return;
    $('aiPrimaryProvider').value = state.aiConfig.primary || 'gemini';
    const list = $('providerList');
    list.innerHTML = '';
    (state.aiConfig.order || ['gemini', 'openai', 'replicate', 'fal', 'custom']).forEach((pid, idx) => {
      const p = state.aiConfig.providers[pid] || { name: pid, key: '', endpoint: '' };
      const card = document.createElement('div');
      card.className = 'provider-card';
      card.innerHTML = `
        <div class="provider-head">
          <span class="provider-name">#${idx + 1} ${escapeHtml(p.name)}</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="btn btn-sm btn-icon btn-ghost" data-ai="up" ${idx === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="btn btn-sm btn-icon btn-ghost" data-ai="dn" ${idx === state.aiConfig.order.length - 1 ? 'disabled' : ''}>↓</button>
          </div>
        </div>
        <div style="display:flex;gap:6px;">
          <input type="password" data-ai-key="${pid}" placeholder="API key (stored locally only)" value="${escapeHtml(p.key)}" />
          <button type="button" class="btn btn-sm btn-ghost" data-ai="eye">Show</button>
        </div>
        ${pid === 'custom' ? `<input type="url" data-ai-ep="${pid}" placeholder="https://your-endpoint.example/v1" value="${escapeHtml(p.endpoint)}" />` : ''}
      `;
      const keyInput = card.querySelector(`[data-ai-key="${pid}"]`);
      keyInput.addEventListener('input', (e) => { state.aiConfig.providers[pid].key = e.target.value; });
      const epInput = card.querySelector(`[data-ai-ep="${pid}"]`);
      if (epInput) epInput.addEventListener('input', (e) => { state.aiConfig.providers[pid].endpoint = e.target.value; });

      card.querySelector('[data-ai="eye"]').addEventListener('click', (e) => {
        const isPw = keyInput.type === 'password';
        keyInput.type = isPw ? 'text' : 'password';
        e.target.textContent = isPw ? 'Hide' : 'Show';
      });
      card.querySelector('[data-ai="up"]').addEventListener('click', () => {
        if (idx === 0) return;
        const o = state.aiConfig.order;
        [o[idx], o[idx - 1]] = [o[idx - 1], o[idx]];
        renderAiProviders();
      });
      card.querySelector('[data-ai="dn"]').addEventListener('click', () => {
        const o = state.aiConfig.order;
        if (idx >= o.length - 1) return;
        [o[idx], o[idx + 1]] = [o[idx + 1], o[idx]];
        renderAiProviders();
      });
      list.appendChild(card);
    });
  }

  if ($('aiPrimaryProvider')) $('aiPrimaryProvider').addEventListener('change', (e) => {
    state.aiConfig.primary = e.target.value;
  });

  if ($('btnSaveAiSettings')) $('btnSaveAiSettings').addEventListener('click', () => {
    ls.set('koaldify_ai_v1', state.aiConfig);
    toast('Saved local BYOK AI router settings', 'ok');
  });

  /* ---------- Promo Modal Actions ---------- */
  $('btnPromoLater').addEventListener('click', () => {
    $('promoModal').classList.remove('open');
  });
  $('btnPromoNever').addEventListener('click', () => {
    state.promoDismissedForever = true;
    ls.set('koaldify_promo_never_v1', true);
    $('promoModal').classList.remove('open');
    toast("Got it — we won't show that popup again.");
  });
  $('btnResetPromoState').addEventListener('click', () => {
    state.promoDismissedForever = false;
    state.exportCount = 0;
    state.promoLastShownAt = 0;
    ls.set('koaldify_promo_never_v1', false);
    ls.set('koaldify_export_count_v1', 0);
    ls.set('koaldify_promo_last_v1', 0);
    $('exportCounterBadge').textContent = '0 exports';
    toast('Promo counter reset to 0 exports');
  });

  /* ---------- App Initialization ---------- */
  async function init() {
    updateBgTypeUI();
    updateVideoFormatBadge();
    renderQuickSwatches();
    renderKitList();
    renderAiProviders();
    $('exportCounterBadge').textContent = `${state.exportCount} export${state.exportCount === 1 ? '' : 's'}`;

    const mode = await ProjectDB.init();
    $('storageBackendBadge').textContent = mode;
    await refreshProjectList();

    // Seed initial demo image + 2 demo motion scenes so the studio is instantly alive
    const [demo1, demo2] = await Promise.all([buildDemoImageDataUrl(1), buildDemoImageDataUrl(2)]);
    await setMainImageFromUrl(demo1);

    const [img1, img2] = await Promise.all([
      loadImageFromDataUrl(demo1),
      loadImageFromDataUrl(demo2)
    ]);
    state.scenes = [
      { id: uid('scene'), name: 'Koaldify Intro', dataUrl: demo1, img: img1, duration: 2.5, motion: 'zoom-in' },
      { id: uid('scene'), name: 'Ship Fast Slide', dataUrl: demo2, img: img2, duration: 2.5, motion: 'zoom-out' }
    ];
    renderSceneList();
    renderLayerList();
    renderMotionFrame(0);

    // Register Service Worker safely for offline PWA use
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }


  /* ======================================================================
     KOALDIFY EDITS v1.1 — Pure-JS ZIP Store, Interactive Crop, Grid Split,
     Auto-Enhance, Studio GIF/Sparkles, Job/Drive Handoff, Live Gemini API,
     and Android PWA Share Target Reader
     ====================================================================== */

  /* ---------- Pure-JS STORE ZIP Builder (with CRC32, zero CDN) ---------- */
  const ZipStore = (() => {
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c >>> 0;
    }
    function crc32(bytes) {
      let c = 0xffffffff;
      for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    }
    function u16(arr, v) { arr.push(v & 0xff, (v >>> 8) & 0xff); }
    function u32(arr, v) { arr.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff); }

    function build(entries) {
      // entries: [{ name: string, data: Uint8Array }]
      const enc = new TextEncoder();
      const localParts = [];
      const centralParts = [];
      let offset = 0;

      for (const entry of entries) {
        const nameBytes = enc.encode(entry.name);
        const data = entry.data;
        const crc = crc32(data);
        const len = data.length;

        const lh = [];
        u32(lh, 0x04034b50); // Local file header signature
        u16(lh, 20);         // Version needed
        u16(lh, 0);          // Flags
        u16(lh, 0);          // STORE (no compression)
        u16(lh, 0); u16(lh, 0x5421); // Time/Date
        u32(lh, crc);
        u32(lh, len);
        u32(lh, len);
        u16(lh, nameBytes.length);
        u16(lh, 0);

        const lhBuf = new Uint8Array(lh);
        localParts.push(lhBuf, nameBytes, data);

        const ch = [];
        u32(ch, 0x02014b50); // Central directory signature
        u16(ch, 20); u16(ch, 20);
        u16(ch, 0); u16(ch, 0);
        u16(ch, 0); u16(ch, 0x5421);
        u32(ch, crc);
        u32(ch, len);
        u32(ch, len);
        u16(ch, nameBytes.length);
        u16(ch, 0); u16(ch, 0);
        u16(ch, 0); u16(ch, 0);
        u32(ch, 0);
        u32(ch, offset);
        centralParts.push(new Uint8Array(ch), nameBytes);

        offset += lhBuf.length + nameBytes.length + len;
      }

      const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
      const end = [];
      u32(end, 0x06054b50);
      u16(end, 0); u16(end, 0);
      u16(end, entries.length);
      u16(end, entries.length);
      u32(end, centralSize);
      u32(end, offset);
      u16(end, 0);

      const all = [...localParts, ...centralParts, new Uint8Array(end)];
      const total = all.reduce((s, p) => s + p.length, 0);
      const out = new Uint8Array(total);
      let pos = 0;
      for (const p of all) { out.set(p, pos); pos += p.length; }
      return out;
    }
    return { build };
  })();

  /* ---------- Interactive Crop Box Overlay ---------- */
  state.cropActive = false;
  state.cropAspect = 'free';
  state.cropRect = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 }; // normalized 0..1 of canvasW/H
  let cropDragMode = null; // 'move' | 'resize'
  let cropStartPt = null;
  let cropStartRect = null;

  const origRenderStudio = renderStudioCanvas;
  renderStudioCanvas = function (includeSelection = true) {
    origRenderStudio(includeSelection && !state.cropActive);
    if (state.cropActive && !state.isExporting) {
      const W = state.canvasW, H = state.canvasH;
      const rx = state.cropRect.x * W;
      const ry = state.cropRect.y * H;
      const rw = state.cropRect.w * W;
      const rh = state.cropRect.h * H;
      sCtx.save();
      // Dim outside crop box
      sCtx.fillStyle = 'rgba(12, 20, 24, 0.62)';
      sCtx.beginPath();
      sCtx.rect(0, 0, W, H);
      sCtx.rect(rx, ry, rw, rh);
      sCtx.fill('evenodd');
      // Rule of thirds grid
      sCtx.strokeStyle = 'rgba(77, 238, 234, 0.45)';
      sCtx.lineWidth = Math.max(2, W * 0.0025);
      for (const f of [1 / 3, 2 / 3]) {
        sCtx.beginPath(); sCtx.moveTo(rx + rw * f, ry); sCtx.lineTo(rx + rw * f, ry + rh); sCtx.stroke();
        sCtx.beginPath(); sCtx.moveTo(rx, ry + rh * f); sCtx.lineTo(rx + rw, ry + rh * f); sCtx.stroke();
      }
      // Bright crop border
      sCtx.strokeStyle = '#F2B705';
      sCtx.lineWidth = Math.max(4, W * 0.005);
      sCtx.strokeRect(rx, ry, rw, rh);
      // Corner resize handle (bottom-right)
      const hs = Math.max(28, W * 0.036);
      sCtx.fillStyle = '#4DEEEA';
      sCtx.strokeStyle = '#0C1418';
      sCtx.lineWidth = 4;
      sCtx.fillRect(rx + rw - hs / 2, ry + rh - hs / 2, hs, hs);
      sCtx.strokeRect(rx + rw - hs / 2, ry + rh - hs / 2, hs, hs);
      sCtx.restore();
    }
  };

  studioCanvas.addEventListener('pointerdown', (e) => {
    if (!state.cropActive) return;
    e.stopImmediatePropagation();
    const pt = getCanvasCoords(e);
    const W = state.canvasW, H = state.canvasH;
    const rx = state.cropRect.x * W, ry = state.cropRect.y * H;
    const rw = state.cropRect.w * W, rh = state.cropRect.h * H;
    const hs = Math.max(44, W * 0.06);
    if (Math.abs(pt.x - (rx + rw)) < hs && Math.abs(pt.y - (ry + rh)) < hs) {
      cropDragMode = 'resize';
    } else if (pt.x >= rx && pt.x <= rx + rw && pt.y >= ry && pt.y <= ry + rh) {
      cropDragMode = 'move';
    } else {
      cropDragMode = null;
      return;
    }
    cropStartPt = pt;
    cropStartRect = { ...state.cropRect };
    studioCanvas.setPointerCapture(e.pointerId);
  }, true);

  studioCanvas.addEventListener('pointermove', (e) => {
    if (!state.cropActive || !cropDragMode) return;
    e.stopImmediatePropagation();
    const pt = getCanvasCoords(e);
    const dx = (pt.x - cropStartPt.x) / state.canvasW;
    const dy = (pt.y - cropStartPt.y) / state.canvasH;
    if (cropDragMode === 'move') {
      state.cropRect.x = clamp(cropStartRect.x + dx, 0, 1 - state.cropRect.w);
      state.cropRect.y = clamp(cropStartRect.y + dy, 0, 1 - state.cropRect.h);
    } else if (cropDragMode === 'resize') {
      let nw = clamp(cropStartRect.w + dx, 0.12, 1 - cropStartRect.x);
      let nh = clamp(cropStartRect.h + dy, 0.12, 1 - cropStartRect.y);
      if (state.cropAspect !== 'free') {
        const target = parseFloat(state.cropAspect);
        const pxW = nw * state.canvasW;
        const pxH = pxW / target;
        nh = pxH / state.canvasH;
        if (state.cropRect.y + nh > 1) {
          nh = 1 - state.cropRect.y;
          nw = ((nh * state.canvasH) * target) / state.canvasW;
        }
      }
      state.cropRect.w = clamp(nw, 0.12, 1 - state.cropRect.x);
      state.cropRect.h = clamp(nh, 0.12, 1 - state.cropRect.y);
    }
    renderStudioCanvas();
  }, true);

  studioCanvas.addEventListener('pointerup', (e) => {
    if (!state.cropActive) return;
    cropDragMode = null;
  }, true);

  function setCropActive(active) {
    state.cropActive = active;
    $('btnToggleCrop').classList.toggle('active', active);
    $('cropBoxPanel').classList.toggle('hidden', !active);
    if (active) {
      setStageMode(false);
      state.cropRect = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
      $('canvasHint').textContent = 'Drag crop box to move • Drag cyan corner to resize';
    } else {
      $('canvasHint').textContent = 'Zero watermarks. Zero quotas. Just crisp pixels.';
    }
    renderStudioCanvas();
  }

  $('btnToggleCrop').addEventListener('click', () => setCropActive(!state.cropActive));
  $('btnCancelCrop').addEventListener('click', () => setCropActive(false));

  $('cropLockGrid').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    document.querySelectorAll('#cropLockGrid .chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    state.cropAspect = chip.dataset.cropLock;
    if (state.cropAspect !== 'free') {
      const target = parseFloat(state.cropAspect);
      const pxW = state.cropRect.w * state.canvasW;
      let nh = (pxW / target) / state.canvasH;
      if (nh > 0.9) {
        nh = 0.84;
        state.cropRect.w = clamp((nh * state.canvasH * target) / state.canvasW, 0.15, 0.94);
      }
      state.cropRect.h = clamp(nh, 0.15, 0.94);
      state.cropRect.x = clamp((1 - state.cropRect.w) / 2, 0, 1 - state.cropRect.w);
      state.cropRect.y = clamp((1 - state.cropRect.h) / 2, 0, 1 - state.cropRect.h);
      renderStudioCanvas();
    }
  });

  async function applyCurrentCrop() {
    const rx = Math.round(state.cropRect.x * state.canvasW);
    const ry = Math.round(state.cropRect.y * state.canvasH);
    const rw = Math.max(32, Math.round(state.cropRect.w * state.canvasW));
    const rh = Math.max(32, Math.round(state.cropRect.h * state.canvasH));
    state.isExporting = true;
    renderStudioCanvas(false);
    const c = document.createElement('canvas');
    c.width = rw;
    c.height = rh;
    c.getContext('2d').drawImage(studioCanvas, rx, ry, rw, rh, 0, 0, rw, rh);
    state.isExporting = false;
    const dataUrl = c.toDataURL('image/png');
    state.canvasW = rw;
    state.canvasH = rh;
    state.ratioLabel = 'Cropped';
    $('inputCanvasW').value = rw;
    $('inputCanvasH').value = rh;
    state.layers = [];
    state.strokes = [];
    state.cropActive = false;
    $('btnToggleCrop').classList.remove('active');
    $('cropBoxPanel').classList.add('hidden');
    await setMainImageFromUrl(dataUrl);
    renderLayerList();
    syncSelectedLayerForm();
    toast(`Cropped cleanly to ${rw}×${rh}px`, 'ok');
  }
  $('btnApplyCrop').addEventListener('click', applyCurrentCrop);

  /* ---------- 1-Tap Auto-Enhance ---------- */
  function runAutoEnhance() {
    const preset = { brightness: 8, contrast: 16, saturation: 12, sharpness: 28, warmth: 4, vignette: 8 };
    Object.assign(state.filters, preset);
    filterBind.forEach(([id, key, labelId]) => {
      if ($(id)) {
        $(id).value = state.filters[key];
        $(labelId).textContent = String(state.filters[key]);
      }
    });
    renderStudioCanvas();
    toast('Auto-Enhance applied! (Tweak anytime in Advanced)', 'ok');
  }
  $('btnAutoEnhance').addEventListener('click', runAutoEnhance);

  /* ---------- 2×2 & 3×3 Grid Split + Pure-JS ZIP Download ---------- */
  let lastSplitTiles = []; // [{ name, dataUrl, bytes }]

  async function runGridSplit(gridN = 2) {
    if (!state.mainImage) {
      toast('Load a sprite sheet or image first', 'error');
      return;
    }
    const img = state.mainImage;
    const tileW = Math.floor(img.width / gridN);
    const tileH = Math.floor(img.height / gridN);
    const side = Math.min(tileW, tileH);
    const offX = Math.floor((img.width - side * gridN) / 2);
    const offY = Math.floor((img.height - side * gridN) / 2);

    lastSplitTiles = [];
    const gridEl = $('splitTilesGrid');
    gridEl.className = `split-tiles cols-${gridN}`;
    gridEl.innerHTML = '';
    $('splitPreviewTitle').textContent = `${gridN}×${gridN} Split (${gridN * gridN} PNGs • ${side}×${side}px each)`;
    $('splitPreviewWrap').classList.remove('hidden');

    let idx = 1;
    for (let r = 0; r < gridN; r++) {
      for (let col = 0; col < gridN; col++) {
        const c = document.createElement('canvas');
        c.width = side;
        c.height = side;
        c.getContext('2d').drawImage(img, offX + col * side, offY + r * side, side, side, 0, 0, side, side);
        const dataUrl = c.toDataURL('image/png');
        const b64 = dataUrl.split(',')[1];
        const binStr = atob(b64);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        const name = `koaldify-tile-r${r + 1}c${col + 1}.png`;
        const tileObj = { name, dataUrl, bytes };
        lastSplitTiles.push(tileObj);

        const card = document.createElement('div');
        card.className = 'split-tile';
        card.innerHTML = `<img src="${dataUrl}" alt="Tile ${idx}" /><button type="button" class="btn btn-sm btn-ghost">Tile ${idx} PNG</button>`;
        card.querySelector('button').addEventListener('click', () => {
          triggerDownload(new Blob([bytes], { type: 'image/png' }), name);
          recordCompletedExport(name);
        });
        gridEl.appendChild(card);
        idx++;
      }
    }
    toast(`Sliced into ${gridN * gridN} crisp PNG tiles!`, 'ok');
  }

  $('btnGridSplit2').addEventListener('click', () => runGridSplit(2));
  $('btnGridSplit3').addEventListener('click', () => runGridSplit(3));
  $('btnCloseSplit').addEventListener('click', () => $('splitPreviewWrap').classList.add('hidden'));
  $('btnDownloadSplitZip').addEventListener('click', () => {
    if (!lastSplitTiles.length) return;
    const zipBytes = ZipStore.build(lastSplitTiles.map((t) => ({ name: t.name, data: t.bytes })));
    const fname = `koaldify-split-${lastSplitTiles.length}-tiles.zip`;
    triggerDownload(new Blob([zipBytes], { type: 'application/zip' }), fname);
    recordCompletedExport(fname);
  });

  /* ---------- Studio 1-Tap GIF / Motion-Comic Strip & Transitions ---------- */
  function renderStudioFrameStrip() {
    const strip = $('studioFrameStrip');
    if (!strip) return;
    strip.innerHTML = '';
    if (!state.scenes.length) {
      strip.innerHTML = '<span style="font-size:11.5px;color:var(--text-muted);padding:6px;">Add 2+ frames to make a looping GIF89a or motion-comic clip.</span>';
      return;
    }
    state.scenes.forEach((sc, idx) => {
      const chip = document.createElement('div');
      chip.className = 'frame-chip';
      chip.innerHTML = `<img src="${sc.dataUrl}" alt="Frame ${idx + 1}" /><span style="font-size:10px;color:var(--cyan);">#${idx + 1}</span><button type="button" title="Remove">×</button>`;
      chip.querySelector('button').addEventListener('click', () => {
        state.scenes.splice(idx, 1);
        renderStudioFrameStrip();
        renderSceneList();
        renderMotionFrame(0);
      });
      strip.appendChild(chip);
    });
  }

  $('inputStudioFrames').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) return;
    const dur = Number($('studioGifSpeed').value || 15) / 10;
    for (const file of files) {
      const url = await readFileAsDataUrl(file);
      const img = await loadImageFromDataUrl(url);
      state.scenes.push({ id: uid('scene'), name: file.name, dataUrl: url, img, duration: dur, motion: 'none' });
    }
    renderStudioFrameStrip();
    renderSceneList();
    setStageMode(true);
    toast(`Added ${files.length} frame${files.length === 1 ? '' : 's'} to GIF maker`, 'ok');
    e.target.value = '';
  });

  $('studioGifSpeed').addEventListener('input', (e) => {
    const sec = Number(e.target.value) / 10;
    $('valStudioGifSpeed').textContent = `${sec.toFixed(1)}s`;
    state.scenes.forEach((s) => { s.duration = sec; });
    renderSceneList();
    updateMotionTimeUI();
  });

  $('studioTransition').addEventListener('change', (e) => {
    const mode = e.target.value;
    state.studioTransition = mode;
    if (mode === 'cut') {
      state.crossfade = 0;
      state.scenes.forEach((s) => { s.motion = 'none'; });
    } else if (mode === 'crossfade') {
      state.crossfade = 0.4;
      state.scenes.forEach((s) => { s.motion = 'none'; });
    } else if (mode === 'pop') {
      state.crossfade = 0.25;
      state.scenes.forEach((s, i) => { s.motion = i % 2 === 0 ? 'zoom-in' : 'zoom-out'; });
    } else if (mode === 'sparkles') {
      state.crossfade = 0.35;
      state.scenes.forEach((s, i) => { s.motion = i % 2 === 0 ? 'zoom-in' : 'pan-up'; });
    }
    $('inputCrossfade').value = Math.round(state.crossfade * 10);
    $('valCrossfade').textContent = `${state.crossfade.toFixed(1)}s`;
    renderSceneList();
    renderMotionFrame(state.motionTime);
  });

  // Add subtle animated comic sparkles overlay when transition === 'sparkles'
  const origRenderMotion = renderMotionFrame;
  renderMotionFrame = function (t, targetCtx = mCtx, targetCanvas = motionCanvas) {
    origRenderMotion(t, targetCtx, targetCanvas);
    if (state.studioTransition === 'sparkles') {
      const W = targetCanvas.width, H = targetCanvas.height;
      targetCtx.save();
      for (let i = 0; i < 6; i++) {
        const phase = (t * 2.2 + i * 1.15) % 2;
        const alpha = Math.max(0, Math.sin((phase / 2) * Math.PI)) * 0.85;
        const sx = ((i * 197 + 110) % 900) / 1000 * W;
        const sy = ((i * 313 + 90) % 860) / 1000 * H;
        const r = (10 + (i % 3) * 6) * (W / 720) * (0.6 + alpha * 0.5);
        targetCtx.globalAlpha = alpha;
        targetCtx.fillStyle = i % 2 === 0 ? '#F5B82E' : '#4DEEEA';
        targetCtx.beginPath();
        targetCtx.moveTo(sx, sy - r);
        targetCtx.lineTo(sx + r * 0.28, sy - r * 0.28);
        targetCtx.lineTo(sx + r, sy);
        targetCtx.lineTo(sx + r * 0.28, sy + r * 0.28);
        targetCtx.lineTo(sx, sy + r);
        targetCtx.lineTo(sx - r * 0.28, sy + r * 0.28);
        targetCtx.lineTo(sx - r, sy);
        targetCtx.lineTo(sx - r * 0.28, sy - r * 0.28);
        targetCtx.closePath();
        targetCtx.fill();
      }
      targetCtx.restore();
    }
  };

  $('btnStudioPreviewMotion').addEventListener('click', () => {
    setStageMode(true);
    if (!state.motionPlaying) $('btnMotionPlay').click();
  });
  $('btnStudioExportGif').addEventListener('click', () => $('btnExportGif').click());
  $('btnStudioExportVideo').addEventListener('click', () => $('btnExportVideo').click());
  $('btnQuickSaveDone').addEventListener('click', () => {
    exportFullResImage();
    toast('Saved! Upload to Drive → Koaldify App → Done anytime.', 'ok');
  });
  $('btnExportToDone').addEventListener('click', () => {
    exportFullResImage();
    toast('Exported for Drive → Koaldify App → Done!', 'ok');
  });

  /* ---------- Receive Job / Drive Mailbox + Recipe Runner ---------- */
  function logJob(msg) {
    const el = $('jobStatusLog');
    el.classList.remove('hidden');
    el.textContent = msg;
  }

  async function executeJobRecipe(recipe) {
    if (!recipe || typeof recipe !== 'object') {
      toast('Invalid job.json object', 'error');
      return;
    }
    const steps = Array.isArray(recipe.steps) ? recipe.steps : [recipe];
    const done = [];
    for (const step of steps) {
      const act = String(step.action || '').toLowerCase();
      if (act === 'resize') {
        const w = clamp(Number(step.width) || 1080, 64, 4096);
        const h = clamp(Number(step.height) || 1080, 64, 4096);
        state.canvasW = w; state.canvasH = h; state.ratioLabel = step.label || 'Job Resize';
        $('inputCanvasW').value = w; $('inputCanvasH').value = h;
        renderStudioCanvas();
        done.push(`resized ${w}×${h}`);
      } else if (act === 'auto_enhance') {
        runAutoEnhance();
        done.push('auto_enhance');
      } else if (act === 'grid_split') {
        const n = Number(step.grid) === 3 ? 3 : 2;
        await runGridSplit(n);
        done.push(`grid_split ${n}×${n}`);
      } else if (act === 'crop') {
        state.cropRect = {
          x: clamp(Number(step.x ?? 0.1), 0, 0.8),
          y: clamp(Number(step.y ?? 0.1), 0, 0.8),
          w: clamp(Number(step.w ?? 0.8), 0.15, 1),
          h: clamp(Number(step.h ?? 0.8), 0.15, 1)
        };
        await applyCurrentCrop();
        done.push('crop');
      } else if (act === 'make_gif') {
        if (step.speed) {
          const sec = clamp(Number(step.speed), 0.5, 5);
          state.scenes.forEach((s) => { s.duration = sec; });
          $('studioGifSpeed').value = Math.round(sec * 10);
          $('valStudioGifSpeed').textContent = `${sec.toFixed(1)}s`;
        }
        if (step.transition) {
          $('studioTransition').value = step.transition;
          $('studioTransition').dispatchEvent(new Event('change'));
        }
        setStageMode(true);
        if (step.auto_export) $('btnExportGif').click();
        done.push('make_gif ready');
      }
    }
    const summary = done.length ? `Completed job: ${done.join(' → ')}` : 'Recipe parsed (no recognized actions).';
    logJob(summary);
    toast(summary, done.length ? 'ok' : 'info');
  }

  $('inputImportJob').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    let jobFile = null;
    const imgFiles = [];
    for (const f of files) {
      if (f.name.toLowerCase().endsWith('.json') || f.type === 'application/json') jobFile = f;
      else if (f.type.startsWith('image/')) imgFiles.push(f);
    }
    if (imgFiles.length === 1) {
      await setMainImageFromUrl(await readFileAsDataUrl(imgFiles[0]));
    } else if (imgFiles.length > 1) {
      await setMainImageFromUrl(await readFileAsDataUrl(imgFiles[0]));
      const loaded = [];
      for (const imf of imgFiles) {
        const u = await readFileAsDataUrl(imf);
        const im = await loadImageFromDataUrl(u);
        loaded.push({ id: uid('scene'), name: imf.name, dataUrl: u, img: im, duration: 1.5, motion: 'none' });
      }
      state.scenes = loaded;
      renderStudioFrameStrip();
      renderSceneList();
    }
    if (jobFile) {
      try {
        const txt = await jobFile.text();
        $('pasteJobJson').value = txt;
        await executeJobRecipe(JSON.parse(txt));
      } catch (err) {
        toast('Could not parse job.json: ' + err.message, 'error');
      }
    } else if (imgFiles.length) {
      logJob(`Imported ${imgFiles.length} image(s) from picker.`);
      toast(`Imported ${imgFiles.length} image(s)!`, 'ok');
    }
    e.target.value = '';
  });

  $('btnRunPastedJob').addEventListener('click', async () => {
    const raw = $('pasteJobJson').value.trim();
    if (!raw) { toast('Paste a job.json recipe first', 'error'); return; }
    try {
      await executeJobRecipe(JSON.parse(raw));
    } catch (err) {
      toast('Invalid JSON: ' + err.message, 'error');
    }
  });

  /* ---------- 1-Tap AI Handoff Bundle ---------- */
  $('btnAiHandoff').addEventListener('click', async () => {
    const bundle = {
      app: 'Koaldify Edits v1.1',
      project: state.projectName,
      canvas: { width: state.canvasW, height: state.canvasH, ratio: state.ratioLabel, fitMode: state.fitMode },
      filters: state.filters,
      sceneCount: state.scenes.length,
      brandKit: getActiveKit().name,
      promptNote: 'Paste this into Gemini, ChatGPT, or Claude to brainstorm edits or generate a Koaldify job.json recipe (actions: crop, resize, auto_enhance, grid_split, make_gif).'
    };
    const text = JSON.stringify(bundle, null, 2);
    try {
      await navigator.clipboard.writeText(text);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (__) {}
      ta.remove();
    }
    triggerDownload(new Blob([text], { type: 'application/json' }), 'koaldify-ai-handoff.json');
    toast('Copied & downloaded AI handoff bundle!', 'ok');
  });

  /* ---------- Live Gemini API Integration (AI Tab) ---------- */
  let lastAiRecipeJson = null;

  function syncGeminiKeyStatus() {
    const key = (ls.get('koaldify_gemini_key_v1', '') || '').trim();
    const model = (ls.get('koaldify_gemini_model_v1', 'gemini-2.5-flash') || 'gemini-2.5-flash').trim();
    $('geminiApiKeyInput').value = key;
    $('geminiModelInput').value = model;
    $('aiStatusDot').classList.toggle('ready', key.length > 8);
    $('aiStatusText').textContent = key.length > 8 ? 'Key saved' : 'No key';
  }

  $('btnToggleGeminiKey').addEventListener('click', (e) => {
    const inp = $('geminiApiKeyInput');
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    e.target.textContent = isPw ? 'Hide' : 'Show';
  });
  $('btnSaveGeminiKey').addEventListener('click', () => {
    const k = $('geminiApiKeyInput').value.trim();
    const m = $('geminiModelInput').value.trim() || 'gemini-2.5-flash';
    ls.set('koaldify_gemini_key_v1', k);
    ls.set('koaldify_gemini_model_v1', m);
    syncGeminiKeyStatus();
    toast('Saved Gemini key locally on device', 'ok');
  });
  $('btnClearGeminiKey').addEventListener('click', () => {
    ls.set('koaldify_gemini_key_v1', '');
    syncGeminiKeyStatus();
    toast('Cleared Gemini API key');
  });

  function getCanvasJpegBase64(maxDim = 768) {
    const scale = Math.min(1, maxDim / Math.max(state.canvasW, state.canvasH));
    const c = document.createElement('canvas');
    c.width = Math.max(64, Math.round(state.canvasW * scale));
    c.height = Math.max(64, Math.round(state.canvasH * scale));
    c.getContext('2d').drawImage(studioCanvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82).split(',')[1];
  }

  async function callGemini(prompt, includeImage = false) {
    const key = ($('geminiApiKeyInput').value || '').trim();
    const model = ($('geminiModelInput').value || 'gemini-2.5-flash').trim();
    if (!key) {
      toast('Enter your Google AI Studio API key first', 'error');
      return null;
    }
    const parts = [{ text: prompt }];
    if (includeImage && state.mainImage) {
      parts.push({
        inlineData: { mimeType: 'image/jpeg', data: getCanvasJpegBase64(768) }
      });
    }
    const box = $('aiResponseBox');
    box.classList.remove('hidden');
    $('aiResponseActions').classList.remove('hidden');
    $('btnApplyAiRecipe').disabled = true;
    lastAiRecipeJson = null;
    box.textContent = `Calling Gemini (${model})…`;

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts }] })
      });
      const json = await res.json();
      if (!res.ok) {
        const msg = json?.error?.message || `HTTP ${res.status}`;
        box.textContent = `Error: ${msg}`;
        toast('Gemini API error — check key/quota', 'error');
        return null;
      }
      const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n').trim() || '(No text returned)';
      box.textContent = text;
      // Extract JSON recipe if present
      const m = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/(\{[\s\S]*"action"[\s\S]*\})/);
      if (m) {
        try {
          lastAiRecipeJson = JSON.parse(m[1]);
          $('btnApplyAiRecipe').disabled = false;
        } catch (_) {}
      }
      return text;
    } catch (err) {
      box.textContent = `Network error: ${err.message}. Verify your connection and API key.`;
      return null;
    }
  }

  $('btnTestGemini').addEventListener('click', () => callGemini('Reply in one short upbeat sentence confirming Koaldify Edits v1.1 API connection works.', false));
  $('btnAiAnalyze').addEventListener('click', () => {
    const extra = $('aiExtraNotes').value.trim();
    callGemini(`Analyze this indie app graphic concisely (composition, contrast, readability, and 2 quick improvements). ${extra}`, true);
  });
  $('btnAiPolish').addEventListener('click', () => {
    const extra = $('aiExtraNotes').value.trim();
    callGemini(`Suggest a crisp crop/polish strategy for this image. Include one \`\`\`json block using Koaldify Edits recipe actions (auto_enhance, resize with width/height, crop with x/y/w/h 0..1, or grid_split with grid 2 or 3). ${extra}`, true);
  });
  $('btnAiRecipe').addEventListener('click', () => {
    const extra = $('aiExtraNotes').value.trim();
    callGemini(`Create an animation job.json recipe for Koaldify Edits v1.1 wrapped in a \`\`\`json code block. Valid actions in "steps": auto_enhance, resize (width, height), make_gif (speed 0.5-5, transition: "cut"|"crossfade"|"pop"|"sparkles"). User note: ${extra || 'fun promo loop'}`, true);
  });
  $('btnAiCaption').addEventListener('click', () => {
    const extra = $('aiExtraNotes').value.trim();
    callGemini(`Write 1 short, punchy indie-dev app store/social caption (with 3 relevant hashtags) for this graphic. ${extra}`, true);
  });
  $('btnApplyAiRecipe').addEventListener('click', async () => {
    if (!lastAiRecipeJson) return;
    $('pasteJobJson').value = JSON.stringify(lastAiRecipeJson, null, 2);
    switchTab('studio');
    await executeJobRecipe(lastAiRecipeJson);
  });
  $('btnCopyAiOutput').addEventListener('click', async () => {
    const t = $('aiResponseBox').textContent || '';
    try { await navigator.clipboard.writeText(t); } catch (_) {}
    toast('Copied AI output!', 'ok');
  });

  /* ---------- Android PWA Share Target Reader ---------- */
  async function checkSharedTarget() {
    try {
      const params = new URLSearchParams(location.search);
      if (params.get('shared') !== '1' || typeof caches === 'undefined') return;
      const cache = await caches.open('koaldify-shared-v1.1');
      const res = await cache.match('./__shared_image__');
      if (!res) return;
      const blob = await res.blob();
      const url = await readFileAsDataUrl(blob);
      await setMainImageFromUrl(url);
      await cache.delete('./__shared_image__');
      history.replaceState(null, '', './index.html');
      toast('Opened shared image straight in Studio!', 'ok');
    } catch (_) {}
  }

  /* ---------- Hook v1.1 init ---------- */
  const origInit = init;
  init = async function () {
    await origInit();
    syncGeminiKeyStatus();
    renderStudioFrameStrip();
    await checkSharedTarget();
  };

  init();
})();
