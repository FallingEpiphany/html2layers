"use strict";
var HTML2Layers = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/browser.ts
  var browser_exports = {};
  __export(browser_exports, {
    CaptureError: () => CaptureError,
    archive: () => archive,
    capabilities: () => capabilities,
    capture: () => capture,
    captureAndDownload: () => captureAndDownload,
    download: () => download,
    inspect: () => inspect,
    packageFiles: () => packageFiles,
    version: () => version
  });

  // node_modules/fflate/esm/browser.js
  var u8 = Uint8Array;
  var u16 = Uint16Array;
  var i32 = Int32Array;
  var fleb = new u8([
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    1,
    1,
    1,
    1,
    2,
    2,
    2,
    2,
    3,
    3,
    3,
    3,
    4,
    4,
    4,
    4,
    5,
    5,
    5,
    5,
    0,
    /* unused */
    0,
    0,
    /* impossible */
    0
  ]);
  var fdeb = new u8([
    0,
    0,
    0,
    0,
    1,
    1,
    2,
    2,
    3,
    3,
    4,
    4,
    5,
    5,
    6,
    6,
    7,
    7,
    8,
    8,
    9,
    9,
    10,
    10,
    11,
    11,
    12,
    12,
    13,
    13,
    /* unused */
    0,
    0
  ]);
  var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
  var freb = function(eb, start) {
    var b = new u16(31);
    for (var i2 = 0; i2 < 31; ++i2) {
      b[i2] = start += 1 << eb[i2 - 1];
    }
    var r = new i32(b[30]);
    for (var i2 = 1; i2 < 30; ++i2) {
      for (var j = b[i2]; j < b[i2 + 1]; ++j) {
        r[j] = j - b[i2] << 5 | i2;
      }
    }
    return { b, r };
  };
  var _a = freb(fleb, 2);
  var fl = _a.b;
  var revfl = _a.r;
  fl[28] = 258, revfl[258] = 28;
  var _b = freb(fdeb, 0);
  var fd = _b.b;
  var revfd = _b.r;
  var rev = new u16(32768);
  for (i = 0; i < 32768; ++i) {
    x = (i & 43690) >> 1 | (i & 21845) << 1;
    x = (x & 52428) >> 2 | (x & 13107) << 2;
    x = (x & 61680) >> 4 | (x & 3855) << 4;
    rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
  }
  var x;
  var i;
  var hMap = (function(cd, mb, r) {
    var s = cd.length;
    var i2 = 0;
    var l = new u16(mb);
    for (; i2 < s; ++i2) {
      if (cd[i2])
        ++l[cd[i2] - 1];
    }
    var le = new u16(mb);
    for (i2 = 1; i2 < mb; ++i2) {
      le[i2] = le[i2 - 1] + l[i2 - 1] << 1;
    }
    var co;
    if (r) {
      co = new u16(1 << mb);
      var rvb = 15 - mb;
      for (i2 = 0; i2 < s; ++i2) {
        if (cd[i2]) {
          var sv = i2 << 4 | cd[i2];
          var r_1 = mb - cd[i2];
          var v = le[cd[i2] - 1]++ << r_1;
          for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
            co[rev[v] >> rvb] = sv;
          }
        }
      }
    } else {
      co = new u16(s);
      for (i2 = 0; i2 < s; ++i2) {
        if (cd[i2]) {
          co[i2] = rev[le[cd[i2] - 1]++] >> 15 - cd[i2];
        }
      }
    }
    return co;
  });
  var flt = new u8(288);
  for (i = 0; i < 144; ++i)
    flt[i] = 8;
  var i;
  for (i = 144; i < 256; ++i)
    flt[i] = 9;
  var i;
  for (i = 256; i < 280; ++i)
    flt[i] = 7;
  var i;
  for (i = 280; i < 288; ++i)
    flt[i] = 8;
  var i;
  var fdt = new u8(32);
  for (i = 0; i < 32; ++i)
    fdt[i] = 5;
  var i;
  var flm = /* @__PURE__ */ hMap(flt, 9, 0);
  var fdm = /* @__PURE__ */ hMap(fdt, 5, 0);
  var shft = function(p) {
    return (p + 7) / 8 | 0;
  };
  var slc = function(v, s, e) {
    if (s == null || s < 0)
      s = 0;
    if (e == null || e > v.length)
      e = v.length;
    return new u8(v.subarray(s, e));
  };
  var ec = [
    "unexpected EOF",
    "invalid block type",
    "invalid length/literal",
    "invalid distance",
    "stream finished",
    "no stream handler",
    ,
    // determined by compression function
    "no callback",
    "invalid UTF-8 data",
    "invalid extra field",
    "date not in range 1980-2099",
    "filename too long",
    "stream finishing",
    "invalid zip data",
    // determined by unknown compression method
    "comment too long"
  ];
  var err = function(ind, msg, nt) {
    var e = new Error(msg || ec[ind]);
    e.code = ind;
    if (Error.captureStackTrace)
      Error.captureStackTrace(e, err);
    if (!nt)
      throw e;
    return e;
  };
  var wbits = function(d, p, v) {
    v <<= p & 7;
    var o = p / 8 | 0;
    d[o] |= v;
    d[o + 1] |= v >> 8;
  };
  var wbits16 = function(d, p, v) {
    v <<= p & 7;
    var o = p / 8 | 0;
    d[o] |= v;
    d[o + 1] |= v >> 8;
    d[o + 2] |= v >> 16;
  };
  var hTree = function(d, mb) {
    var t = [];
    for (var i2 = 0; i2 < d.length; ++i2) {
      if (d[i2])
        t.push({ s: i2, f: d[i2] });
    }
    var s = t.length;
    var t2 = t.slice();
    if (s <= 1) {
      var c = s && t[0].s;
      var v = new u8(c + 1);
      v[c] = 1;
      return { t: v, l: 1 };
    }
    t.sort(function(a, b) {
      return a.f - b.f;
    });
    t.push({ s: -1, f: 25001 });
    var l = t[0], r = t[1], i0 = 0, i1 = 1, i22 = 2;
    t[0] = { s: -1, f: l.f + r.f, l, r };
    while (i1 != s - 1) {
      l = t[t[i0].f < t[i22].f ? i0++ : i22++];
      r = t[i0 != i1 && t[i0].f < t[i22].f ? i0++ : i22++];
      t[i1++] = { s: -1, f: l.f + r.f, l, r };
    }
    var maxSym = t2[0].s;
    for (var i2 = 1; i2 < s; ++i2) {
      if (t2[i2].s > maxSym)
        maxSym = t2[i2].s;
    }
    var tr = new u16(maxSym + 1);
    var mbt = ln(t[i1 - 1], tr, 0);
    if (mbt > mb) {
      var i2 = 0, dt = 0;
      var lft = mbt - mb, cst = 1 << lft;
      t2.sort(function(a, b) {
        return tr[b.s] - tr[a.s] || a.f - b.f;
      });
      for (; i2 < s; ++i2) {
        var i2_1 = t2[i2].s;
        if (tr[i2_1] > mb) {
          dt += cst - (1 << mbt - tr[i2_1]);
          tr[i2_1] = mb;
        } else
          break;
      }
      dt >>= lft;
      while (dt > 0) {
        var i2_2 = t2[i2].s;
        if (tr[i2_2] < mb)
          dt -= 1 << mb - tr[i2_2]++ - 1;
        else
          ++i2;
      }
      for (; i2 >= 0 && dt; --i2) {
        var i2_3 = t2[i2].s;
        if (tr[i2_3] == mb) {
          --tr[i2_3];
          ++dt;
        }
      }
      mbt = mb;
    }
    return { t: new u8(tr), l: mbt };
  };
  var ln = function(n, l, d) {
    return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
  };
  var lc = function(c) {
    var s = c.length;
    while (s && !c[--s])
      ;
    var cl = new u16(++s);
    var cli = 0, cln = c[0], cls = 1;
    var w = function(v) {
      cl[cli++] = v;
    };
    for (var i2 = 1; i2 <= s; ++i2) {
      if (c[i2] == cln && i2 != s)
        ++cls;
      else {
        if (!cln && cls > 2) {
          for (; cls > 138; cls -= 138)
            w(32754);
          if (cls > 2) {
            w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
            cls = 0;
          }
        } else if (cls > 3) {
          w(cln), --cls;
          for (; cls > 6; cls -= 6)
            w(8304);
          if (cls > 2)
            w(cls - 3 << 5 | 8208), cls = 0;
        }
        while (cls--)
          w(cln);
        cls = 1;
        cln = c[i2];
      }
    }
    return { c: cl.subarray(0, cli), n: s };
  };
  var clen = function(cf, cl) {
    var l = 0;
    for (var i2 = 0; i2 < cl.length; ++i2)
      l += cf[i2] * cl[i2];
    return l;
  };
  var wfblk = function(out, pos, dat) {
    var s = dat.length;
    var o = shft(pos + 2);
    out[o] = s;
    out[o + 1] = s >> 8;
    out[o + 2] = out[o] ^ 255;
    out[o + 3] = out[o + 1] ^ 255;
    for (var i2 = 0; i2 < s; ++i2)
      out[o + i2 + 4] = dat[i2];
    return (o + 4 + s) * 8;
  };
  var wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
    wbits(out, p++, final);
    ++lf[256];
    var _a2 = hTree(lf, 15), dlt = _a2.t, mlb = _a2.l;
    var _b2 = hTree(df, 15), ddt = _b2.t, mdb = _b2.l;
    var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
    var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
    var lcfreq = new u16(19);
    for (var i2 = 0; i2 < lclt.length; ++i2)
      ++lcfreq[lclt[i2] & 31];
    for (var i2 = 0; i2 < lcdt.length; ++i2)
      ++lcfreq[lcdt[i2] & 31];
    var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
    var nlcc = 19;
    for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc)
      ;
    var flen = bl + 5 << 3;
    var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
    var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
    if (bs >= 0 && flen <= ftlen && flen <= dtlen)
      return wfblk(out, p, dat.subarray(bs, bs + bl));
    var lm, ll, dm, dl;
    wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
    if (dtlen < ftlen) {
      lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
      var llm = hMap(lct, mlcb, 0);
      wbits(out, p, nlc - 257);
      wbits(out, p + 5, ndc - 1);
      wbits(out, p + 10, nlcc - 4);
      p += 14;
      for (var i2 = 0; i2 < nlcc; ++i2)
        wbits(out, p + 3 * i2, lct[clim[i2]]);
      p += 3 * nlcc;
      var lcts = [lclt, lcdt];
      for (var it = 0; it < 2; ++it) {
        var clct = lcts[it];
        for (var i2 = 0; i2 < clct.length; ++i2) {
          var len = clct[i2] & 31;
          wbits(out, p, llm[len]), p += lct[len];
          if (len > 15)
            wbits(out, p, clct[i2] >> 5 & 127), p += clct[i2] >> 12;
        }
      }
    } else {
      lm = flm, ll = flt, dm = fdm, dl = fdt;
    }
    for (var i2 = 0; i2 < li; ++i2) {
      var sym = syms[i2];
      if (sym > 255) {
        var len = sym >> 18 & 31;
        wbits16(out, p, lm[len + 257]), p += ll[len + 257];
        if (len > 7)
          wbits(out, p, sym >> 23 & 31), p += fleb[len];
        var dst = sym & 31;
        wbits16(out, p, dm[dst]), p += dl[dst];
        if (dst > 3)
          wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
      } else {
        wbits16(out, p, lm[sym]), p += ll[sym];
      }
    }
    wbits16(out, p, lm[256]);
    return p + ll[256];
  };
  var deo = /* @__PURE__ */ new i32([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]);
  var et = /* @__PURE__ */ new u8(0);
  var dflt = function(dat, lvl, plvl, pre, post, st) {
    var s = st.z == null ? dat.length : st.z;
    var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7e3)) + post);
    var w = o.subarray(pre, o.length - post);
    var lst = st.l;
    var pos = (st.r || 0) & 7, wi = st.w || 0;
    if (lvl) {
      if (pos)
        w[0] = st.r >> 3;
      var opt = deo[lvl - 1];
      var n = opt >> 13, c = opt & 8191;
      var msk_1 = (1 << plvl) - 1;
      var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
      var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
      var hsh = function(i3) {
        return (dat[i3] ^ dat[i3 + 1] << bs1_1 ^ dat[i3 + 2] << bs2_1) & msk_1;
      };
      var syms = new i32(25e3);
      var lf = new u16(288), df = new u16(32);
      var lc_1 = 0, eb = 0, i2 = st.i || 0, li = 0, bs = wi;
      for (; i2 + 2 < s; ++i2) {
        var hv = hsh(i2);
        var imod = i2 & 32767, pimod = head[hv];
        prev[imod] = pimod;
        head[hv] = imod;
        if (wi <= i2) {
          var rem = s - i2;
          if ((lc_1 > 7e3 || li > 24576) && (rem > 423 || !lst)) {
            pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i2 - bs, pos);
            li = lc_1 = eb = 0, bs = i2;
            for (var j = 0; j < 286; ++j)
              lf[j] = 0;
            for (var j = 0; j < 30; ++j)
              df[j] = 0;
          }
          var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
          if (rem > 2 && hv == hsh(i2 - dif)) {
            var maxn = Math.min(n, rem) - 1;
            var maxd = Math.min(32767, i2);
            var ml = Math.min(258, rem);
            while (dif <= maxd && --ch_1 && imod != pimod) {
              if (dat[i2 + l] == dat[i2 + l - dif]) {
                var nl = 0;
                for (; nl < ml && dat[i2 + nl] == dat[i2 + nl - dif]; ++nl)
                  ;
                if (nl > l) {
                  l = nl, d = dif;
                  if (nl > maxn)
                    break;
                  var mmd = Math.min(dif, nl - 2);
                  var md = 0;
                  for (var j = 0; j < mmd; ++j) {
                    var ti = i2 - dif + j & 32767;
                    var pti = prev[ti];
                    var cd = ti - pti & 32767;
                    if (cd > md)
                      md = cd, pimod = ti;
                  }
                }
              }
              imod = pimod, pimod = prev[imod];
              dif += imod - pimod & 32767;
            }
          }
          if (d) {
            syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
            var lin = revfl[l] & 31, din = revfd[d] & 31;
            eb += fleb[lin] + fdeb[din];
            ++lf[257 + lin];
            ++df[din];
            wi = i2 + l;
            ++lc_1;
          } else {
            syms[li++] = dat[i2];
            ++lf[dat[i2]];
          }
        }
      }
      for (i2 = Math.max(i2, wi); i2 < s; ++i2) {
        syms[li++] = dat[i2];
        ++lf[dat[i2]];
      }
      pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i2 - bs, pos);
      if (!lst) {
        st.r = pos & 7 | w[pos / 8 | 0] << 3;
        pos -= 7;
        st.h = head, st.p = prev, st.i = i2;
      }
    } else {
      var z = Math.max(s, wi + lst);
      for (var i2 = wi; i2 < z; i2 += 65535) {
        var e = i2 + 65535;
        if (e >= s) {
          w[pos / 8 | 0] = lst;
          e = s;
        }
        pos = wfblk(w, pos + 1, dat.subarray(i2, e));
      }
      st.i = s;
    }
    return slc(o, 0, pre + shft(pos) + post);
  };
  var crct = /* @__PURE__ */ (function() {
    var t = new Int32Array(256);
    for (var i2 = 0; i2 < 256; ++i2) {
      var c = i2, k = 9;
      while (--k)
        c = (c & 1 && -306674912) ^ c >>> 1;
      t[i2] = c;
    }
    return t;
  })();
  var crc = function() {
    var c = -1;
    return {
      p: function(d) {
        var cr = c;
        for (var i2 = 0; i2 < d.length; ++i2)
          cr = crct[cr & 255 ^ d[i2]] ^ cr >>> 8;
        c = cr;
      },
      d: function() {
        return ~c;
      }
    };
  };
  var dopt = function(dat, opt, pre, post, st) {
    if (!st) {
      st = { l: 1 };
      if (opt.dictionary) {
        var dict = opt.dictionary.subarray(-32768);
        var newDat = new u8(dict.length + dat.length);
        newDat.set(dict);
        newDat.set(dat, dict.length);
        dat = newDat;
        st.w = dict.length;
      }
    }
    return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
  };
  var mrg = function(a, b) {
    var o = {};
    for (var k in a)
      o[k] = a[k];
    for (var k in b)
      o[k] = b[k];
    return o;
  };
  var wbytes = function(d, b, v) {
    for (; v; ++b)
      d[b] = v, v >>>= 8;
  };
  var wbytes8 = function(d, b, v) {
    for (; v; ++b)
      v -= d[b] = v % 256, v /= 256;
  };
  function deflateSync(data, opts) {
    return dopt(data, opts || {}, 0, 0);
  }
  var fltn = function(d, p, t, o) {
    for (var k in d) {
      var val = d[k], n = p + k, op = o;
      if (Array.isArray(val))
        op = mrg(o, val[1]), val = val[0];
      if (ArrayBuffer.isView(val))
        t[n] = [val, op];
      else {
        t[n += "/"] = [new u8(0), op];
        fltn(val, n, t, o);
      }
    }
  };
  var te = typeof TextEncoder != "undefined" && /* @__PURE__ */ new TextEncoder();
  var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
  var tds = 0;
  try {
    td.decode(et, { stream: true });
    tds = 1;
  } catch (e) {
  }
  function strToU8(str, latin1) {
    if (latin1) {
      var ar_1 = new u8(str.length);
      for (var i2 = 0; i2 < str.length; ++i2)
        ar_1[i2] = str.charCodeAt(i2);
      return ar_1;
    }
    if (te)
      return te.encode(str);
    var l = str.length;
    var ar = new u8(str.length + (str.length >> 1));
    var ai = 0;
    var w = function(v) {
      ar[ai++] = v;
    };
    for (var i2 = 0; i2 < l; ++i2) {
      if (ai + 5 > ar.length) {
        var n = new u8(ai + 8 + (l - i2 << 1));
        n.set(ar);
        ar = n;
      }
      var c = str.charCodeAt(i2);
      if (c < 128 || latin1)
        w(c);
      else if (c < 2048)
        w(192 | c >> 6), w(128 | c & 63);
      else if (c > 55295 && c < 57344)
        c = 65536 + ((c & 1023) << 10) | str.charCodeAt(++i2) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
      else
        w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
    }
    return slc(ar, 0, ai);
  }
  var exfl = function(ex) {
    var le = 0;
    if (ex) {
      for (var k in ex) {
        var l = ex[k].length;
        le += l + 4;
      }
    }
    if (le > 65535)
      err(9);
    return le;
  };
  var z64es = function(su, sc, lh) {
    return Math.max(su, sc, lh) > 4294967295 ? lh < 0 ? 20 : 28 : 0;
  };
  var wzh = function(d, b, f, fn, u, c, ce, co) {
    var fl2 = fn.length, col = co && co.length;
    var ex = f.extra, su = f.size;
    if (ex && ex[1])
      err(9);
    wbytes(d, b, ce >= 0 ? 33639248 : 67324752), b += 4;
    if (ce >= 0)
      d[b++] = 20, d[b++] = f.os;
    d[b] = 20, b += 2;
    d[b++] = f.flag << 1 | (c < 0 && 8), d[b++] = u && 8;
    d[b++] = f.compression, d[b++] = f.compression >> 8;
    var dt = new Date(f.mtime == null ? Date.now() : f.mtime), y = dt.getFullYear() - 1980;
    if (y < 0 || y > 119)
      err(10);
    wbytes(d, b, y << 25 | dt.getMonth() + 1 << 21 | dt.getDate() << 16 | dt.getHours() << 11 | dt.getMinutes() << 5 | dt.getSeconds() >> 1), b += 4;
    if (c >= 0) {
      var z64s = z64es(su, c, ce);
      if (z64s) {
        var z64e = new u8(z64s - 4);
        ex = mrg(ex || {}, { 1: z64e });
        wbytes8(z64e, 0, su);
        wbytes8(z64e, 8, c);
        if (ce >= 0) {
          wbytes8(z64e, 16, ce);
          ce = 4294967295;
        }
        su = c = 4294967295;
      }
      wbytes(d, b, f.crc);
      wbytes(d, b + 4, c);
      wbytes(d, b + 8, su);
    }
    wbytes(d, b + 12, fl2);
    wbytes(d, b + 14, exfl(ex)), b += 16;
    if (ce >= 0) {
      wbytes(d, b, col);
      wbytes(d, b + 6, f.attrs);
      wbytes(d, b + 10, ce), b += 14;
    }
    d.set(fn, b);
    b += fl2;
    for (var k in ex) {
      var exf = ex[k], l = exf.length;
      wbytes(d, b, +k);
      wbytes(d, b + 2, l);
      d.set(exf, b + 4), b += 4 + l;
    }
    if (col)
      d.set(co, b), b += col;
    return b;
  };
  var zfl = function(c, e) {
    return c > 65535 || e > 4294967295 ? 98 : 22;
  };
  var wzf = function(o, b, p, c, d, e) {
    if (c > 65535 || e > 4294967295) {
      wbytes(o, b, 101075792);
      o[b + 4] = 44;
      o[b + 12] = o[b + 14] = 45;
      wbytes8(o, b + 24, c);
      wbytes8(o, b + 32, c);
      wbytes8(o, b + 40, d);
      wbytes8(o, b + 48, e);
      wbytes(o, b + 56, 117853008);
      wbytes8(o, b + 64, b + p);
      o[b + 72] = 1;
      c = 65535, d = e = 4294967295, b += 76;
    }
    wbytes(o, b, 101010256);
    wbytes(o, b + 8, c);
    wbytes(o, b + 10, c);
    wbytes(o, b + 12, d);
    wbytes(o, b + 16, e);
  };
  function zipSync(data, opts) {
    if (!opts)
      opts = {};
    var r = /* @__PURE__ */ Object.create(null);
    var files = [];
    fltn(data, "", r, opts);
    var o = 0;
    var tot = 0;
    for (var fn in r) {
      var _a2 = r[fn], file = _a2[0], p = _a2[1];
      var compression = p.level == 0 ? 0 : 8;
      var f = strToU8(fn), s = f.length;
      var com = p.comment, m = com && strToU8(com), ms = m ? m.length : 0;
      var exl = exfl(p.extra);
      if (s > 65535)
        err(11);
      if (ms > 65535)
        err(15);
      var d = compression ? deflateSync(file, p) : file, l = d.length;
      var c = crc();
      c.p(file);
      files.push(mrg(p, {
        size: file.length,
        crc: c.d(),
        c: d,
        f,
        m,
        u: s != fn.length || m && com.length != ms,
        o,
        compression
      }));
      var linc = 30 + s + exl + z64es(file.length, l, -1) + l;
      tot += linc + 46 + s + exl + z64es(file.length, l, o) + ms;
      o += linc;
    }
    var out = new u8(tot + zfl(files.length, o)), oe = o, cdl = tot - o;
    for (var i2 = 0; i2 < files.length; ++i2) {
      var f = files[i2];
      out.set(f.c, wzh(out, f.o, f, f.f, f.u, f.c.length, -1));
      o = wzh(out, o, f, f.f, f.u, f.c.length, f.o, f.m);
    }
    wzf(out, o, 0, files.length, cdl, oe);
    return out;
  }

  // blender/import_layers.py
  var import_layers_default = `"""Import schema-2 native layers as a real parented Blender object hierarchy.

SPDX-License-Identifier: MIT
Copyright (c) 2026 FallingEpiphany
Run this script in Blender, or use --python import_layers.py -- layers.json --output scene.blend.
"""

import argparse
from contextlib import contextmanager
import json
import math
from pathlib import Path
import re
import struct
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile, is_zipfile

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector


def number(value):
    if (
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not math.isfinite(value)
    ):
        raise ValueError(f"Expected a finite number, got {value!r}")
    return float(value)


def set_enum(owner, property_name, value):
    # Context-dependent enums can under-report through RNA in background mode.
    choices = [
        item.identifier for item in owner.bl_rna.properties[property_name].enum_items
    ]
    try:
        setattr(owner, property_name, value)
    except TypeError as error:
        raise ValueError(
            f"{property_name}: {value!r}; choices {choices}; {error}"
        ) from error


def asset_name(layer):
    name = layer["texture"]["file"]
    if not isinstance(name, str) or not re.fullmatch(r"layers/layer-\\d+\\.png", name):
        raise ValueError(f"Invalid declared PNG path: {name!r}")
    return name


@contextmanager
def capture_files(source):
    source = Path(source).resolve()
    if source.is_dir():
        source = source / "layers.json"
    if is_zipfile(source):
        with TemporaryDirectory(prefix="html2layers-") as temporary, ZipFile(
            source
        ) as archive:
            folder = Path(temporary)
            data = json.loads(archive.read("layers.json").decode("utf-8-sig"))
            validate_tree(data)
            for layer in data["layers"]:
                name = asset_name(layer)
                destination = folder / name
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(archive.read(name))
            yield data, folder
    else:
        data = json.loads(source.read_text(encoding="utf-8-sig"))
        validate_tree(data)
        yield data, source.parent


def validate_tree(data):
    if data.get("schema") != "html2layers/2":
        raise ValueError("The current importer requires html2layers/2 / layers.json")
    if not isinstance(data.get("layers"), list) or not data["layers"]:
        raise ValueError("The capture must contain layers")
    layers = {}
    for layer in data["layers"]:
        identifier = layer.get("id")
        if not isinstance(identifier, str) or not identifier or identifier in layers:
            raise ValueError("Layer IDs must be unique nonempty strings")
        layers[identifier] = layer
        asset_name(layer)
    visited, active = set(), set()

    def visit(identifier):
        if identifier in active:
            raise ValueError("Layer parent cycle")
        if identifier in visited:
            return
        active.add(identifier)
        parent = layers[identifier].get("parentId")
        if parent is not None:
            if parent not in layers:
                raise ValueError(f"Missing parent: {parent}")
            visit(parent)
        active.remove(identifier)
        visited.add(identifier)

    for identifier in layers:
        visit(identifier)
    return layers


def angle(value):
    match = re.fullmatch(
        r"([+-]?(?:\\d*\\.)?\\d+(?:[eE][+-]?\\d+)?)(deg|rad|grad|turn)", value
    )
    if not match:
        raise ValueError(f"Unsupported rotation: {value}")
    return (
        float(match[1])
        * {"deg": math.pi / 180, "rad": 1, "grad": math.pi / 200, "turn": 2 * math.pi}[
            match[2]
        ]
    )


def css_linear(effect):
    if effect.get("perspective", "none") != "none":
        raise ValueError(
            "Perspective needs a separate consumer; this importer supports 2D affine layout"
        )
    transform = effect.get("transform", "none")
    matrix = Matrix.Identity(2)
    if transform != "none":
        match = re.fullmatch(r"(matrix|matrix3d)\\(([^)]+)\\)", transform)
        if not match:
            raise ValueError(f"Unsupported CSS transform: {transform}")
        values = [number(float(part.strip())) for part in match[2].split(",")]
        if match[1] == "matrix" and len(values) == 6:
            matrix = Matrix(((values[0], values[2]), (values[1], values[3])))
        elif match[1] == "matrix3d" and len(values) == 16:
            if (
                any(abs(values[i]) > 1e-7 for i in (2, 3, 6, 7, 8, 9, 11, 14))
                or abs(values[10] - 1) > 1e-7
                or abs(values[15] - 1) > 1e-7
            ):
                raise ValueError(
                    "Non-planar CSS transforms are retained in JSON but not replayed by this 2D consumer"
                )
            matrix = Matrix(((values[0], values[4]), (values[1], values[5])))
        else:
            raise ValueError(f"Invalid CSS transform: {transform}")
    rotate = effect.get("rotate", "none")
    if rotate != "none":
        parts = rotate.split()
        if len(parts) == 2 and parts[0] == "z":
            parts = parts[1:]
        if len(parts) != 1:
            raise ValueError("Only planar individual rotate is supported")
        theta = angle(parts[0])
        rotation = Matrix(
            ((math.cos(theta), -math.sin(theta)), (math.sin(theta), math.cos(theta)))
        )
    else:
        rotation = Matrix.Identity(2)
    scale = effect.get("scale", "none")
    scaling = Matrix.Identity(2)
    if scale != "none":
        values = [
            float(p[:-1]) / 100 if p.endswith("%") else float(p) for p in scale.split()
        ]
        if len(values) not in (1, 2):
            raise ValueError("Only planar individual scale is supported")
        scaling[0][0], scaling[1][1] = number(values[0]), number(values[-1])
    translate = effect.get("translate", "none")
    if translate != "none" and len(translate.split()) > 2:
        raise ValueError("Only planar individual translate is supported")
    return rotation @ scaling @ matrix


def placement(layer, pixels_per_unit, layer_gap):
    local = layer["geometry"]["nativeBorderBox"]
    if not local:
        raise ValueError(
            "Native local size is missing; inspect-only metadata is not a captured package"
        )
    width, height = number(local["width"]), number(local["height"])
    if width <= 0 or height <= 0:
        raise ValueError("Native layer dimensions must be positive")
    linear = Matrix.Identity(2)
    for ancestor in reversed(layer.get("ancestors", [])):
        linear = linear @ css_linear(ancestor["effects"])
    linear = linear @ css_linear(layer["effects"])
    if abs(linear.determinant()) < 1e-9:
        raise ValueError("A singular transform cannot form an editable layer hierarchy")
    corners = [
        linear @ Vector(p) for p in ((0, 0), (width, 0), (width, height), (0, height))
    ]
    min_x, min_y = min(p.x for p in corners), min(p.y for p in corners)
    rect = layer["geometry"]["relativeRect"]
    for predicted, actual in (
        (max(p.x for p in corners) - min_x, rect["width"]),
        (max(p.y for p in corners) - min_y, rect["height"]),
    ):
        if abs(predicted - number(actual)) > max(0.25, abs(actual) * 0.0001):
            raise ValueError(
                f"{layer['id']}: DOM AABB and recorded planar transform disagree; no coordinate fitting is performed"
            )
    x, y = (number(rect["x"]) - min_x) / pixels_per_unit, -(
        number(rect["y"]) - min_y
    ) / pixels_per_unit
    z = number(layer["order"]) * layer_gap
    return Matrix(
        (
            (linear[0][0], -linear[0][1], 0, x),
            (-linear[1][0], linear[1][1], 0, y),
            (0, 0, 1, z),
            (0, 0, 0, 1),
        )
    )


def texture_material(identifier, image):
    material = bpy.data.materials.new(identifier + " - native RGBA")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    emission = nodes.new("ShaderNodeEmission")
    transparent = nodes.new("ShaderNodeBsdfTransparent")
    mix = nodes.new("ShaderNodeMixShader")
    texture = nodes.new("ShaderNodeTexImage")
    texture.image = image
    set_enum(texture, "extension", "CLIP")
    links.new(texture.outputs["Color"], emission.inputs["Color"])
    links.new(texture.outputs["Alpha"], mix.inputs[0])
    links.new(transparent.outputs[0], mix.inputs[1])
    links.new(emission.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], output.inputs["Surface"])
    return material


def layer_object(collection, layer, folder, pixels_per_unit):
    texture = layer["texture"]
    path = (folder / asset_name(layer)).resolve()
    if not path.is_relative_to(folder.resolve()):
        raise ValueError("PNG path escaped the capture directory")
    header = path.read_bytes()[:24]
    if (
        len(header) != 24
        or header[:8] != b"\\x89PNG\\r\\n\\x1a\\n"
        or struct.unpack(">II", header[16:24]) != (texture["width"], texture["height"])
    ):
        raise ValueError(f"PNG dimensions disagree with metadata: {path.name}")
    scale = number(texture["pixelsPerCssPixel"])
    if scale <= 0:
        raise ValueError("Texture scale must be positive")
    width, height = (
        number(texture["width"]) / scale / pixels_per_unit,
        number(texture["height"]) / scale / pixels_per_unit,
    )
    x, y = (
        number(texture["origin"]["x"]) / pixels_per_unit,
        -number(texture["origin"]["y"]) / pixels_per_unit,
    )
    image = bpy.data.images.load(str(path), check_existing=False)
    set_enum(image, "alpha_mode", "STRAIGHT")
    image.pack()
    mesh = bpy.data.meshes.new(layer["id"])
    mesh.from_pydata(
        [(x, y - height, 0), (x + width, y - height, 0), (x + width, y, 0), (x, y, 0)],
        [],
        [(0, 1, 2, 3)],
    )
    uv = mesh.uv_layers.new(name="UVMap")
    for index, coordinate in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[index].uv = coordinate
    obj = bpy.data.objects.new(layer["id"] + " | " + layer["name"], mesh)
    collection.objects.link(obj)
    obj.data.materials.append(texture_material(layer["id"], image))
    obj["html2layers_id"] = layer["id"]
    obj["html2layers_parent_id"] = layer["parentId"] or ""
    obj["html2layers_layer_json"] = json.dumps(layer, ensure_ascii=False)
    return obj


def frame_camera(scene, collection, objects, view):
    points = [
        obj.matrix_world @ vertex.co for obj in objects for vertex in obj.data.vertices
    ]
    target = sum(points, Vector()) / len(points)
    direction = Vector((1, -1, 1) if view == "isometric" else (0, 0, 1)).normalized()
    data = bpy.data.cameras.new("Capture orthographic camera")
    set_enum(data, "type", "ORTHO")
    camera = bpy.data.objects.new("Capture camera", data)
    collection.objects.link(camera)
    scene.camera = camera
    camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    rotation = camera.rotation_euler.to_matrix()
    for axis in (rotation @ Vector((1, 0, 0)), rotation @ Vector((0, 1, 0))):
        projections = [p.dot(axis) for p in points]
        target += axis * ((min(projections) + max(projections)) / 2 - target.dot(axis))
    extent = max((p - target).length for p in points)
    camera.location = target + direction * max(10, extent * 4)
    data.clip_end = max(1000, extent * 10)
    data.ortho_scale = max(1, extent * 2)
    scene.view_layers[0].update()
    for _ in range(3):
        projected = [world_to_camera_view(scene, camera, p) for p in points]
        data.ortho_scale *= (
            max(max(abs(p.x - 0.5), abs(p.y - 0.5)) for p in projected) / 0.45
        )


def configure_render(scene, data, transparent):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.cycles.transparent_max_bounces = min(1024, max(64, len(data["layers"]) + 1))
    scene.render.threads_mode = "FIXED"
    scene.render.threads = 8
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try:
            set_enum(preferences, "compute_device_type", backend)
            preferences.refresh_devices()
            devices = [
                device for device in preferences.devices if device.type == backend
            ]
            if not devices:
                continue
            for device in preferences.devices:
                device.use = device in devices
            set_enum(scene.cycles, "device", "GPU")
            break
        except (TypeError, ValueError, RuntimeError):
            continue
    viewport = data["source"]["rootViewportRect"]
    scale = data["layers"][0]["texture"]["pixelsPerCssPixel"]
    scene.render.resolution_x, scene.render.resolution_y = max(
        16, math.ceil(viewport["width"] * scale)
    ), max(16, math.ceil(viewport["height"] * scale))
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    set_enum(scene.render.image_settings, "file_format", "PNG")
    set_enum(scene.render.image_settings, "color_mode", "RGBA")
    set_enum(scene.view_settings, "view_transform", "Standard")
    set_enum(scene.view_settings, "look", "None")
    world = bpy.data.worlds.new("Capture preview background")
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == "BACKGROUND").inputs[
        "Color"
    ].default_value = (0.035, 0.035, 0.035, 1)
    scene.world = world


def import_capture(
    source, pixels_per_unit=100, layer_gap=0.001, view="front", transparent=False
):
    if number(pixels_per_unit) <= 0 or number(layer_gap) < 0:
        raise ValueError("pixels-per-unit must be positive and layer-gap nonnegative")
    with capture_files(source) as (data, folder):
        layers = validate_tree(data)
        placements = {
            identifier: placement(layer, pixels_per_unit, layer_gap)
            for identifier, layer in layers.items()
        }
        scene = bpy.data.scenes.new("html2layers capture")
        collection = bpy.data.collections.new("Captured layer hierarchy")
        scene.collection.children.link(collection)
        stage = bpy.data.collections.new("Consumer camera")
        scene.collection.children.link(stage)
        root = bpy.data.objects.new("HTML Capture", None)
        collection.objects.link(root)
        objects = {
            identifier: layer_object(collection, layer, folder, pixels_per_unit)
            for identifier, layer in layers.items()
        }
        for identifier, obj in objects.items():
            parent_id = layers[identifier]["parentId"]
            obj.parent = objects[parent_id] if parent_id else root
            parent_world = placements[parent_id] if parent_id else Matrix.Identity(4)
            # Preserve affine placement, including shear, and give animation offsets an identity baseline.
            obj.matrix_parent_inverse = parent_world.inverted() @ placements[identifier]
            obj.matrix_basis = Matrix.Identity(4)
        scene.view_layers[0].update()
        configure_render(scene, data, transparent)
        frame_camera(scene, stage, objects.values(), view)
        manifest = bpy.data.texts.new("layers.json")
        manifest.write(json.dumps(data, ensure_ascii=False, indent=2))
        scene["html2layers_manifest_text"] = manifest.name
        scene["html2layers_schema"] = data["schema"]
        scene["html2layers_note"] = (
            "Native PNG alpha is used once. Parent links preserve selected-layer hierarchy. Ancestor opacity/clipping and external backdrop effects remain metadata; this is not a CSS compositor."
        )
        root["html2layers_pixels_per_unit"] = pixels_per_unit
        if bpy.context.window:
            bpy.context.window.scene = scene
        return scene, root, objects


def main():
    default_input = (
        Path(globals().get("__file__", Path.cwd() / "import_blender.py"))
        .resolve()
        .with_name("layers.json")
    )
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "input",
        nargs="?",
        default=str(default_input),
        help="layers.json, capture directory, or ZIP",
    )
    parser.add_argument("--output")
    parser.add_argument("--render")
    parser.add_argument("--view", choices=("front", "isometric"), default="front")
    parser.add_argument("--pixels-per-unit", type=float, default=100)
    parser.add_argument("--layer-gap", type=float, default=0.001)
    parser.add_argument("--transparent", action="store_true")
    parser.add_argument("--overwrite", action="store_true")
    args = parser.parse_args(
        sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    )
    output = Path(args.output).resolve() if args.output else None
    render = Path(args.render).resolve() if args.render else None
    for destination in (output, render):
        if destination:
            if destination.exists() and not args.overwrite:
                raise FileExistsError(
                    f"Refusing to overwrite {destination}; choose another file or --overwrite"
                )
            destination.parent.mkdir(parents=True, exist_ok=True)
    scene, root, objects = import_capture(
        args.input, args.pixels_per_unit, args.layer_gap, args.view, args.transparent
    )
    if render:
        scene.render.filepath = str(render)
    if output:
        # Save only this scene and its dependencies, not other scenes in a live project.
        render_device = scene.cycles.device
        set_enum(scene.cycles, "device", "CPU")
        try:
            bpy.data.libraries.write(
                str(output),
                {scene, bpy.data.texts[scene["html2layers_manifest_text"]]},
                path_remap="RELATIVE",
                fake_user=True,
                compress=True,
            )
        finally:
            set_enum(scene.cycles, "device", render_device)
    if render:
        bpy.ops.render.render(write_still=True, scene=scene.name)
    result = {
        "sceneFile": str(output) if output else None,
        "renderFile": str(render) if render else None,
        "layerCount": len(objects),
        "rootObject": root.name,
        "parents": {
            identifier: obj.parent.get("html2layers_id")
            for identifier, obj in objects.items()
        },
    }
    print("HTML2LAYERS_RESULT " + json.dumps(result))


if __name__ == "__main__":
    main()
`;

  // blender/README.md
  var README_default = '# Blender quick import, schema 2\n\nThis is an optional consumer of `layers.json` and native layer PNGs. Capture returns independently of Blender. The importer accepts a capture directory, its JSON manifest, or a capture/Blender ZIP. It never controls a browser.\n\n## From a delivered Blender bundle\n\nThe browser call `h.captureAndDownload(target, { blender: true })` creates the delivery ZIP without Node or Blender. Extract it, open `import_blender.py` in Blender\'s Text Editor and run it; it defaults to the adjacent `layers.json`. Switch the viewport to Material Preview or Rendered to see the native PNGs and alpha. Or run installed Blender from a terminal:\n\n```sh\nblender --background --factory-startup --python-exit-code 1 --python import_blender.py -- --output scene.blend\n```\n\nUse `--view isometric` for an orthographic isometric camera, and optional `--render preview.png`. Existing scene/preview files require explicit `--overwrite`. Blender 4.2+ with Cycles is required by this consumer.\n\n## From an installed npm package\n\n```js\nconst { exportBlender } = require("@fallingepiphany/html2layers/blender");\n\nexportBlender("./capture-output", {\n  blenderPath: "blender", // installed executable or its absolute path\n  output: "./capture-output/scene.blend",\n  view: "front", // or "isometric"\n})\n  .then(console.log)\n  .catch(console.error);\n```\n\nThese calls also have ESM exports. `saveBlenderBundle()` writes the ordinary data files and `capture.zip`, then adds a separate `blender.zip` with `import_blender.py`, `BLENDER.md`, and `LICENSE.html2layers`. It does not require or start Blender. `exportBlender()` explicitly starts an installed executable and creates the self-contained `.blend`.\n\n## Real object hierarchy\n\nEach captured layer becomes one textured mesh. Meshes are parented to the mesh identified by `parentId`; selected roots are children of one `HTML Capture` Empty. This is actual Blender parenting, not merely a flat collection with formatted names. Parent animation affects descendants.\n\n```text\nHTML Capture\n\u2514\u2500\u2500 layer-000 | root component\n    \u2514\u2500\u2500 layer-001 | selected container\n        \u2514\u2500\u2500 layer-002 | selected child\n```\n\nThe capture JSON is a flat list with explicit tree links. Only selected nodes become meshes; it is not the entire DOM. To expose meaningful intermediate groups, the Agent can select existing containers and their children in independent mode before capture.\n\nImages are packed into the scene. Layer IDs, parent IDs and original layer JSON are retained on objects; the complete manifest is also stored in a Text datablock. Base affine placement is stored in `matrix_parent_inverse`, while ordinary object transforms start at identity for animation offsets. The scene file includes only the exported scene and dependencies, not unrelated scenes in a live Blender project.\n\n## Geometry and effects\n\nThe consumer uses DOM-relative geometry and native texture size/origin/padding. It supports recorded 2D affine transforms, including ancestor scale/rotation, without stretching a texture to its transformed AABB. This calculation belongs to the consumer, not the capture path. Unsupported perspective/non-planar transforms or inconsistent dimensions fail explicitly rather than image-fitting coordinates.\n\nNative PNG alpha is used once: own baked opacity/filter/clipping are not reapplied. Ancestor group effects, external backdrop blending, paint order and clipping replay are not a complete CSS compositor. Use appropriate atomic capture boundaries for effect groups. Presentation layer depth and camera choices do not change the source JSON.\n\nThe software importer is MIT licensed; `LICENSE.html2layers` travels with the delivered helper. Captured page assets retain their own rights.\n';

  // blender/LICENSE.txt
  var LICENSE_default = 'MIT License\n\nCopyright (c) 2026 FallingEpiphany\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the "Software"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n';

  // src/blender-assets.ts
  var blenderAssets = {
    "import_blender.py": import_layers_default,
    "BLENDER.md": README_default,
    "LICENSE.html2layers": LICENSE_default
  };

  // src/plan.ts
  var CaptureError = class extends Error {
    constructor(code, message, details) {
      super(message);
      this.code = code;
      this.details = details;
      this.name = "CaptureError";
    }
    code;
    details;
  };
  function box(e) {
    const r = e.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }
  function domPath(e) {
    const parts = [];
    for (let n = e; n; ) {
      const parent = n.parentElement;
      parts.unshift(
        n.localName + (parent ? `:nth-child(${Array.from(parent.children).indexOf(n) + 1})` : "")
      );
      if (parent) n = parent;
      else {
        const scope = n.getRootNode();
        if (scope instanceof ShadowRoot) {
          parts.unshift("::shadow");
          n = scope.host;
        } else n = null;
      }
    }
    return parts.join(" > ");
  }
  function effects(e) {
    const s = getComputedStyle(e);
    return {
      backgroundColor: s.backgroundColor,
      backgroundImage: s.backgroundImage,
      opacity: Number(s.opacity),
      mixBlendMode: s.mixBlendMode,
      backgroundBlendMode: s.backgroundBlendMode,
      filter: s.filter,
      backdropFilter: s.backdropFilter,
      clipPath: s.clipPath,
      maskImage: s.maskImage,
      overflow: s.overflow,
      overflowX: s.overflowX,
      overflowY: s.overflowY,
      borderRadius: s.borderRadius,
      boxShadow: s.boxShadow,
      transform: s.transform,
      transformOrigin: s.transformOrigin,
      translate: s.translate,
      rotate: s.rotate,
      scale: s.scale,
      perspective: s.perspective,
      isolation: s.isolation,
      position: s.position,
      zIndex: s.zIndex
    };
  }
  function elementsIn(root) {
    const all = [];
    const visit = (e) => {
      all.push(e);
      for (const child of e.children) visit(child);
      if (e.shadowRoot) for (const child of e.shadowRoot.children) visit(child);
    };
    visit(root);
    return all;
  }
  function parentOf(e) {
    const scope = e.getRootNode();
    return e.parentElement ?? (scope instanceof ShadowRoot ? scope.host : null);
  }
  function visible(e) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (r.width <= 0 || r.height <= 0 || s.display === "none" || s.visibility !== "visible")
      return false;
    if (r.width <= 1 && r.height <= 1 && (s.clipPath !== "none" || s.clip !== "auto")) return false;
    for (let n = e; n; n = parentOf(n))
      if (Number(getComputedStyle(n).opacity) === 0) return false;
    return true;
  }
  function clipGroup(e) {
    return e.clipPath !== "none" || e.maskImage !== "none" || ["hidden", "clip"].includes(e.overflow) && parseFloat(e.borderRadius) > 0;
  }
  function effectGroup(e) {
    return clipGroup(e) || e.opacity !== 1 || e.filter !== "none" || e.mixBlendMode !== "normal" || e.backdropFilter !== "none";
  }
  function plan(target, options = {}) {
    const root = typeof target === "string" ? document.querySelector(target) : target;
    if (!root?.isConnected)
      throw new CaptureError("TARGET_NOT_FOUND", "Capture a connected component in this document.");
    const rootRect = box(root);
    if (rootRect.width <= 0 || rootRect.height <= 0)
      throw new CaptureError("TARGET_NOT_VISIBLE", "The component has no rendered area.");
    const scale = options.scale ?? devicePixelRatio, padding = options.padding ?? 8, mode = options.mode ?? "independent";
    if (!Number.isFinite(scale) || scale <= 0 || scale > 8 || !Number.isFinite(padding) || padding < 0 || padding > 256)
      throw new CaptureError("INVALID_OPTIONS", "scale must be in (0,8] and padding in [0,256].");
    if (mode !== "independent" && mode !== "composite")
      throw new CaptureError("INVALID_OPTIONS", "Unknown boundary selection mode.");
    const names = /* @__PURE__ */ new Map(), requested = /* @__PURE__ */ new Set([root]);
    if (options.layers)
      for (const spec of options.layers) {
        const matches = spec.selector === ":scope" ? [root] : Array.from(root.querySelectorAll(spec.selector));
        if (!matches.length)
          throw new CaptureError("LAYER_NOT_FOUND", `No layer matches ${spec.selector}`);
        for (const e of matches) {
          if (visible(e)) requested.add(e);
          if (spec.name) names.set(e, spec.name);
        }
      }
    const chosen = /* @__PURE__ */ new Set([root]), reasons = /* @__PURE__ */ new Map();
    const visit = (e) => {
      const style = getComputedStyle(e);
      if (style.display === "none" || /^(script|style|link|meta|noscript)$/.test(e.localName)) return;
      const shown = visible(e), fx = effects(e);
      if (mode === "composite" && shown && effectGroup(fx)) {
        chosen.add(e);
        reasons.set(e, "Outermost native effect subtree retained as one boundary.");
        return;
      }
      if (options.layers) {
        if (requested.has(e)) chosen.add(e);
      } else if (e !== root && shown) {
        const atomic = clipGroup(fx) || Boolean(e.shadowRoot) || e.matches(
          "img,svg,video,canvas,iframe,input,textarea,select,button,[role=button],[data-layer],h1,h2,h3,h4,h5,h6,p"
        ) || Array.from(e.childNodes).some(
          (n) => n.nodeType === Node.TEXT_NODE && Boolean(n.textContent?.trim())
        );
        if (atomic) {
          chosen.add(e);
          if (clipGroup(fx)) reasons.set(e, "The component owns its clipping boundary.");
          return;
        }
        if (effectGroup(fx)) chosen.add(e);
      }
      for (const child of e.children) visit(child);
    };
    visit(root);
    const selected = elementsIn(root).filter((e) => chosen.has(e));
    if (selected.length > (options.maxLayers ?? 160))
      throw new CaptureError(
        "TOO_MANY_LAYERS",
        "Select coarser component boundaries or increase maxLayers."
      );
    const ids = new Map(selected.map((e, i2) => [e, `layer-${String(i2).padStart(3, "0")}`]));
    const layers = selected.map((e, i2) => {
      let parent = parentOf(e);
      while (parent && !ids.has(parent)) parent = parentOf(parent);
      const rect = box(e), ancestors = [];
      for (let n = parentOf(e); n; n = parentOf(n))
        ancestors.push({
          domPath: domPath(n),
          layerId: ids.get(n) ?? null,
          viewportRect: box(n),
          effects: effects(n),
          scroll: { x: n.scrollLeft, y: n.scrollTop },
          treatment: "recorded"
        });
      return {
        id: ids.get(e),
        parentId: parent ? ids.get(parent) : null,
        order: i2,
        name: names.get(e) ?? e.getAttribute("data-layer") ?? e.getAttribute("aria-label") ?? e.localName,
        domPath: domPath(e),
        tag: e.localName,
        text: e.textContent?.trim().slice(0, 500) || null,
        geometry: {
          viewportRect: rect,
          relativeRect: { ...rect, x: rect.x - rootRect.x, y: rect.y - rootRect.y },
          nativeBorderBox: null
        },
        texture: {
          file: `layers/${ids.get(e)}.png`,
          width: null,
          height: null,
          pixelsPerCssPixel: scale,
          padding,
          origin: { x: -padding, y: -padding },
          localRect: null,
          coordinateSpace: "element-local-before-transform"
        },
        effects: effects(e),
        effectTreatment: {
          opacity: "baked",
          filter: "baked",
          ownClip: "baked",
          mixBlendMode: "recorded",
          backdropFilter: "recorded",
          transform: "recorded",
          ancestors: "recorded"
        },
        ancestors,
        groupReason: reasons.get(e) ?? null,
        media: e instanceof HTMLVideoElement ? { kind: "video", currentTime: e.currentTime, paused: e.paused } : null
      };
    });
    const manifest = {
      schema: "html2layers/2",
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      source: {
        url: location.href,
        title: document.title,
        domPath: domPath(root),
        viewport: { width: innerWidth, height: innerHeight, devicePixelRatio },
        rootViewportRect: rootRect,
        scroll: { x: scrollX, y: scrollY }
      },
      coordinateSystems: {
        dom: "viewport-css-pixels-transformed-aabb",
        relative: "dom-aabb-minus-root-viewport-origin",
        native: "element-border-box-before-own-css-transform",
        texture: "png-pixels-with-local-css-origin",
        order: "dom-preorder-not-guaranteed-paint-order"
      },
      mode,
      engine: "native",
      layers,
      intervention: { method: "state-preserving-original-dom", restored: false, adaptations: [] },
      warnings: []
    };
    for (const l of layers) {
      if (l.effects.mixBlendMode !== "normal" || l.effects.backdropFilter !== "none")
        manifest.warnings.push({
          code: "BACKDROP_DEPENDENCY_RECORDED",
          layerId: l.id,
          message: "The layer's external backdrop dependency is metadata; a detached native image cannot include its original external backdrop."
        });
      if (l.ancestors.some((a) => clipGroup(a.effects)))
        manifest.warnings.push({
          code: "ANCESTOR_CLIP_RECORDED",
          layerId: l.id,
          message: "Ancestor clipping is recorded separately. Select the clipping component to bake its complete native subtree."
        });
    }
    return { root, elements: selected, manifest };
  }

  // src/browser.ts
  var version = "0.3.0";
  var busy = false;
  function capabilities() {
    return {
      native: typeof HTMLCanvasElement !== "undefined" && "captureElementImage" in HTMLCanvasElement.prototype && "getElementImageDefaultSize" in HTMLCanvasElement.prototype && "requestPaint" in HTMLCanvasElement.prototype && typeof OffscreenCanvasRenderingContext2D !== "undefined" && "drawElementImage" in OffscreenCanvasRenderingContext2D.prototype,
      statePreservingMove: typeof Element !== "undefined" && "moveBefore" in Element.prototype
    };
  }
  function inspect(target, options = {}) {
    return plan(target, options).manifest;
  }
  function activeSignal(options, owner) {
    const signals = [owner.signal, AbortSignal.timeout(options.timeoutMs ?? 1e4)];
    if (options.signal) signals.push(options.signal);
    return AbortSignal.any(signals);
  }
  async function until(operation, signal) {
    signal.throwIfAborted();
    const promise = operation();
    let abort = () => {
    };
    try {
      return await Promise.race([
        promise,
        new Promise((_, reject) => {
          abort = () => reject(signal.reason);
          signal.addEventListener("abort", abort, { once: true });
        })
      ]);
    } finally {
      signal.removeEventListener("abort", abort);
    }
  }
  function waitPaint(canvas, signal) {
    return new Promise((resolve, reject) => {
      const clean = () => {
        canvas.removeEventListener("paint", paint);
        signal.removeEventListener("abort", abort);
      };
      const paint = () => {
        clean();
        resolve();
      };
      const abort = () => {
        clean();
        reject(signal.reason);
      };
      if (signal.aborted) {
        abort();
        return;
      }
      canvas.addEventListener("paint", paint, { once: true });
      signal.addEventListener("abort", abort, { once: true });
      canvas.requestPaint();
    });
  }
  function painted(e) {
    const s = getComputedStyle(e), r = e.getBoundingClientRect();
    if (s.visibility !== "visible" || r.width <= 0 || r.height <= 0) return false;
    for (let n = e; n; n = n.parentElement)
      if (getComputedStyle(n).display === "none" || Number(getComputedStyle(n).opacity) === 0)
        return false;
    return true;
  }
  function readable(source) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const ctx = c.getContext("2d");
    try {
      ctx.drawImage(source, 0, 0, 1, 1);
      ctx.getImageData(0, 0, 1, 1);
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === "SecurityError") return false;
      throw e;
    }
  }
  function resources(nodes, manifest) {
    const patches = [];
    for (const e of nodes) {
      if (!painted(e)) continue;
      if (e instanceof HTMLIFrameElement)
        throw new CaptureError(
          "IFRAME_UNSUPPORTED",
          "Capture a component from the iframe's own document."
        );
      if (e instanceof HTMLImageElement) {
        if (!e.complete || !e.naturalWidth)
          throw new CaptureError("IMAGE_NOT_READY", "A component image has not decoded yet.", {
            domPath: domPath(e)
          });
        if (!readable(e)) {
          patches.push({ element: e });
          manifest.intervention.adaptations.push({
            kind: "cors-image",
            domPath: domPath(e),
            reason: "The loaded image failed an origin-clean probe. Temporarily request the same URL in anonymous CORS mode; src/srcset remain unchanged."
          });
        }
      } else if (e instanceof HTMLVideoElement) {
        if (e.readyState < 2)
          throw new CaptureError("MEDIA_NOT_READY", "No current video frame is available.");
        if (!readable(e))
          throw new CaptureError(
            "MEDIA_NOT_READABLE",
            "The current video frame cannot be read by page JavaScript."
          );
      } else if (e instanceof HTMLCanvasElement && !readable(e))
        throw new CaptureError("CANVAS_NOT_READABLE", "A source canvas is not origin-clean.");
      const s = getComputedStyle(e);
      for (const property of ["background-image", "mask-image", "border-image-source"]) {
        for (const match of s.getPropertyValue(property).matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
          const url = new URL(match[1], location.href);
          if (!["data:", "blob:"].includes(url.protocol) && url.origin !== location.origin)
            throw new CaptureError(
              "CSS_IMAGE_NOT_READABLE",
              "A cross-origin CSS image cannot be assumed readable. Provide an origin-clean CSS resource.",
              { domPath: domPath(e), property }
            );
        }
      }
    }
    return patches;
  }
  var contextProperties = [
    "display",
    "visibility",
    "box-sizing",
    "width",
    "height",
    "color",
    "background-color",
    "background-image",
    "background-size",
    "background-position",
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "line-height",
    "letter-spacing",
    "word-spacing",
    "white-space",
    "text-transform",
    "text-align",
    "text-decoration-line",
    "text-decoration-color",
    "writing-mode",
    "direction",
    "opacity",
    "filter",
    "backdrop-filter",
    "mix-blend-mode",
    "clip-path",
    "mask-image",
    "overflow-x",
    "overflow-y",
    "border-radius",
    "border-top-width",
    "border-right-width",
    "border-bottom-width",
    "border-left-width",
    "border-top-style",
    "border-top-color",
    "box-shadow",
    "padding-top",
    "padding-right",
    "padding-bottom",
    "padding-left",
    "margin-top",
    "margin-right",
    "margin-bottom",
    "margin-left",
    "object-fit",
    "object-position",
    "fill",
    "stroke",
    "stroke-width",
    "transform",
    "transform-origin",
    "translate",
    "rotate",
    "scale",
    "perspective",
    "position",
    "top",
    "right",
    "bottom",
    "left",
    "z-index",
    "isolation"
  ];
  function styleValues(e, pseudo) {
    const s = getComputedStyle(e, pseudo);
    if (pseudo && ["none", "normal"].includes(s.content)) return { content: "no-generated-content" };
    return Object.fromEntries(
      [...contextProperties, ...pseudo ? ["content"] : []].map((p) => [p, s.getPropertyValue(p)])
    );
  }
  function samples(nodes) {
    const result = [];
    for (const element of nodes) {
      result.push({ element, pseudo: null, values: styleValues(element, null) });
      if (element instanceof HTMLElement)
        for (const pseudo of [
          "::before",
          "::after",
          ...element.matches("input,textarea") ? ["::placeholder"] : []
        ])
          result.push({ element, pseudo, values: styleValues(element, pseudo) });
    }
    return result;
  }
  function checkContext(before, p) {
    const selected = new Set(p.elements);
    for (const sample of before) {
      const after = getComputedStyle(sample.element, sample.pseudo);
      for (const [property, value] of Object.entries(sample.values)) {
        if (property === "content" && value === "no-generated-content" && ["none", "normal"].includes(after.content))
          continue;
        if (sample.pseudo === null && sample.element === p.root && (property === "position" || ["top", "right", "bottom", "left"].includes(property) || property.startsWith("inset-")))
          continue;
        if (sample.pseudo === null && selected.has(sample.element) && property === "isolation")
          continue;
        if (after.getPropertyValue(property) !== value)
          throw new CaptureError(
            "DOM_CONTEXT_CHANGED",
            "The native wrapper changed a component's computed CSS. Capture an enclosing component or adapt that layout explicitly; styles are not frozen or recreated.",
            {
              domPath: domPath(sample.element),
              pseudo: sample.pseudo,
              property,
              before: value,
              after: after.getPropertyValue(property)
            }
          );
      }
    }
  }
  function borderSize(e) {
    const s = getComputedStyle(e);
    const axis = (name) => {
      const value = parseFloat(s[name]);
      if (Number.isFinite(value)) {
        const edges = name === "width" ? ["padding-left", "padding-right", "border-left-width", "border-right-width"] : ["padding-top", "padding-bottom", "border-top-width", "border-bottom-width"];
        return value + (s.boxSizing === "border-box" ? 0 : edges.reduce((n, p) => n + (parseFloat(s.getPropertyValue(p)) || 0), 0));
      }
      const h = e;
      return name === "width" ? h.offsetWidth : h.offsetHeight;
    };
    return { width: axis("width"), height: axis("height") };
  }
  function setAttribute(patches, element, name, value) {
    const before = element.getAttribute(name);
    if (before === value) return;
    patches.push({ element, name, before, applied: value });
    if (value === null) element.removeAttribute(name);
    else element.setAttribute(name, value);
  }
  function nativeSurface(root, size) {
    const source = getComputedStyle(root), margin = (p) => parseFloat(source.getPropertyValue(p)) || 0;
    const width = size.width + margin("margin-left") + margin("margin-right"), height = size.height + margin("margin-top") + margin("margin-bottom");
    const canvas = document.createElement("canvas");
    canvas.setAttribute("data-html2layers-surface", "");
    canvas.setAttribute("content", "drawable");
    const inline = source.display.startsWith("inline");
    canvas.style.cssText = `all:unset!important;display:${inline ? "inline-block" : "block"}!important;box-sizing:content-box!important;width:${width}px!important;height:${height}px!important;margin:0!important;padding:0!important;border:0!important;`;
    for (const p of ["flex", "order", "align-self", "grid-area"])
      canvas.style.setProperty(p, source.getPropertyValue(p), "important");
    if (["absolute", "fixed"].includes(source.position))
      for (const p of ["position", "top", "right", "bottom", "left"])
        canvas.style.setProperty(p, source.getPropertyValue(p), "important");
    canvas.width = Math.max(1, Math.ceil(width));
    canvas.height = Math.max(1, Math.ceil(height));
    return canvas;
  }
  function restoreAttributes(patches) {
    const conflicts = [];
    for (const patch of patches.slice().reverse()) {
      const current = patch.element.getAttribute(patch.name);
      if (current !== patch.applied) {
        conflicts.push({ domPath: domPath(patch.element), attribute: patch.name });
        continue;
      }
      if (patch.before === null) patch.element.removeAttribute(patch.name);
      else patch.element.setAttribute(patch.name, patch.before);
    }
    if (conflicts.length)
      throw new CaptureError(
        "RESTORE_CONFLICT",
        "Application code changed attributes owned by the capture transaction; its changes were preserved.",
        conflicts
      );
  }
  function pinSize(root, original, pins, manifest) {
    const current = borderSize(root);
    const s = getComputedStyle(root), style = root.style;
    for (const name of ["width", "height"]) {
      if (Math.abs(current[name] - original[name]) <= 0.01) continue;
      const value = s.boxSizing === "border-box" ? original[name] : original[name] - (name === "width" ? ["padding-left", "padding-right", "border-left-width", "border-right-width"] : ["padding-top", "padding-bottom", "border-top-width", "border-bottom-width"]).reduce((n, p) => n + (parseFloat(s.getPropertyValue(p)) || 0), 0);
      const applied = `${value}px`;
      pins.push({
        element: root,
        name,
        value: style.getPropertyValue(name),
        priority: style.getPropertyPriority(name),
        applied
      });
      style.setProperty(name, applied, "important");
      manifest.intervention.adaptations.push({
        kind: name === "width" ? "width-pin" : "height-pin",
        domPath: manifest.source.domPath,
        reason: `Wrapping changed the used ${name}; temporarily retain its measured CSS border box.`
      });
    }
  }
  function localTransforms(p, pins) {
    for (let i2 = 0; i2 < p.elements.length; i2++) {
      const element = p.elements[i2], layer = p.manifest.layers[i2], style = element.style;
      const changed = [];
      for (const name of ["transform", "translate", "rotate", "scale"])
        if (layer.effects[name] !== "none") {
          pins.push({
            element,
            name,
            value: style.getPropertyValue(name),
            priority: style.getPropertyPriority(name),
            applied: "none"
          });
          style.setProperty(name, "none", "important");
          changed.push(name);
        }
      if (changed.length)
        p.manifest.intervention.adaptations.push({
          kind: "transform-reset",
          domPath: layer.domPath,
          reason: `Native local-image probe required clearing selected own ${changed.join(", ")} during sampling. Original DOM bounds and CSS values remain metadata; no ancestor matrix is applied.`
        });
    }
  }
  function restoreStyles(pins, originals) {
    for (const pin of pins.slice().reverse()) {
      const style = pin.element.style;
      if (style.getPropertyValue(pin.name) !== pin.applied) continue;
      if (pin.value) style.setProperty(pin.name, pin.value, pin.priority);
      else style.removeProperty(pin.name);
    }
    for (const [element, text] of originals) {
      if (text === null && element.getAttribute("style") === null) continue;
      const original = document.createElement("div");
      if (text !== null) original.setAttribute("style", text);
      if (element.style.cssText === original.style.cssText) {
        if (text === null) element.removeAttribute("style");
        else element.setAttribute("style", text);
      }
    }
  }
  async function dataURL(blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i2 = 0; i2 < bytes.length; i2 += 16384)
      binary += String.fromCharCode(...bytes.subarray(i2, i2 + 16384));
    return `data:image/png;base64,${btoa(binary)}`;
  }
  async function capture(target, options = {}) {
    if (busy)
      throw new CaptureError(
        "CAPTURE_IN_PROGRESS",
        "Wait for the current original-DOM transaction to finish."
      );
    const supported = capabilities();
    if (!supported.native || !supported.statePreservingMove)
      throw new CaptureError(
        "NATIVE_UNAVAILABLE",
        "Native HTML-in-Canvas, OffscreenCanvas and state-preserving moveBefore are required."
      );
    const owner = new AbortController(), signal = activeSignal(options, owner);
    busy = true;
    let p, canvas, parent, next = null;
    const attrs = [], pins = [], images = [], originalLayerStyles = /* @__PURE__ */ new Map();
    let resourcePatches = [], moved = false, result, failure;
    const moveBack = () => {
      if (!moved || !p || !canvas || !parent) return;
      if (p.root.parentNode !== canvas)
        throw new CaptureError(
          "RESTORE_CONFLICT",
          "Application code moved the source component during capture."
        );
      if (parent.isConnected && p.root.isConnected)
        parent.moveBefore(
          p.root,
          canvas.parentNode === parent ? canvas : next?.parentNode === parent ? next : null
        );
      else parent.insertBefore(p.root, next?.parentNode === parent ? next : null);
      canvas.remove();
      moved = false;
    };
    try {
      signal.throwIfAborted();
      options.onProgress?.({ phase: "prepare" });
      p = plan(target, options);
      const root = p.root;
      if (root === document.documentElement || root === document.body || root.closest("canvas"))
        throw new CaptureError(
          "UNSUPPORTED_ROOT",
          "Capture a component below body and outside another canvas."
        );
      parent = root.parentNode;
      if (typeof parent?.moveBefore !== "function")
        throw new CaptureError(
          "UNSUPPORTED_ROOT",
          "This component's parent cannot preserve DOM move state."
        );
      const nodes = elementsIn(root), styles = samples(nodes), size = borderSize(root);
      const anchored = nodes.filter(
        (e) => e !== root && e instanceof HTMLElement && ["absolute", "fixed"].includes(getComputedStyle(e).position)
      ).map((e) => ({ e, parent: e.offsetParent }));
      const neighbours = Array.from(parent.children).filter((e) => e !== root).map((e) => ({ e, rect: box(e) }));
      for (const e of p.elements) originalLayerStyles.set(e, e.getAttribute("style"));
      options.onProgress?.({ phase: "resources" });
      resourcePatches = resources(nodes, p.manifest);
      signal.throwIfAborted();
      options.onProgress?.({ phase: "attach" });
      canvas = nativeSurface(root, size);
      next = root.nextSibling;
      parent.insertBefore(canvas, root);
      canvas.moveBefore(root, null);
      moved = true;
      pinSize(root, size, pins, p.manifest);
      for (const patch of resourcePatches) {
        setAttribute(attrs, patch.element, "crossorigin", "anonymous");
        await until(() => patch.element.decode(), signal);
        if (!readable(patch.element))
          throw new CaptureError(
            "IMAGE_NOT_READABLE",
            "The image is still unreadable after its ordinary CORS load."
          );
      }
      for (const { e, rect } of neighbours) {
        const now = box(e);
        if (Math.max(
          Math.abs(now.x - rect.x),
          Math.abs(now.y - rect.y),
          Math.abs(now.width - rect.width),
          Math.abs(now.height - rect.height)
        ) > 0.1)
          throw new CaptureError(
            "LAYOUT_CHANGED",
            "The native wrapper moved a neighbouring component.",
            { domPath: domPath(e) }
          );
      }
      for (const e of p.elements) setAttribute(attrs, e, "drawable", "");
      checkContext(styles, p);
      for (const { e, parent: old } of anchored)
        if (e.offsetParent !== old)
          throw new CaptureError(
            "CONTAINING_BLOCK_CHANGED",
            "A drawable boundary changed an absolutely/fixed positioned descendant's containing block. Select its existing positioned component.",
            { domPath: domPath(e) }
          );
      localTransforms(p, pins);
      options.onProgress?.({ phase: "paint" });
      await waitPaint(canvas, signal);
      signal.throwIfAborted();
      options.onProgress?.({ phase: "snapshot" });
      const css = getComputedStyle(canvas), ratioX = canvas.width / parseFloat(css.width), ratioY = canvas.height / parseFloat(css.height);
      for (let i2 = 0; i2 < p.elements.length; i2++) {
        const image = canvas.captureElementImage(p.elements[i2]);
        images.push(image);
        const native = canvas.getElementImageDefaultSize(image), local = { width: native.width / ratioX, height: native.height / ratioY }, layer = p.manifest.layers[i2], pad = layer.texture.padding, scale = layer.texture.pixelsPerCssPixel;
        layer.geometry.nativeBorderBox = local;
        layer.texture.localRect = {
          x: -pad,
          y: -pad,
          width: local.width + pad * 2,
          height: local.height + pad * 2
        };
        layer.texture.width = Math.ceil(layer.texture.localRect.width * scale);
        layer.texture.height = Math.ceil(layer.texture.localRect.height * scale);
        if (layer.texture.width > 16384 || layer.texture.height > 16384 || layer.texture.width * layer.texture.height > 64e6)
          throw new CaptureError(
            "TEXTURE_TOO_LARGE",
            "Select a smaller component or reduce the output scale.",
            { layerId: layer.id }
          );
      }
      options.onProgress?.({ phase: "restore" });
      restoreAttributes(attrs);
      attrs.length = 0;
      moveBack();
      restoreStyles(pins, originalLayerStyles);
      const offscreen = canvas.transferControlToOffscreen(), ctx = offscreen.getContext("2d");
      const assets = {};
      for (let i2 = 0; i2 < images.length; i2++) {
        signal.throwIfAborted();
        const layer = p.manifest.layers[i2], r = layer.texture.localRect, scale = layer.texture.pixelsPerCssPixel;
        offscreen.width = layer.texture.width;
        offscreen.height = layer.texture.height;
        ctx.drawElementImage(
          images[i2],
          r.x,
          r.y,
          r.width,
          r.height,
          0,
          0,
          r.width * scale,
          r.height * scale,
          { preserveElementGeometry: true }
        );
        options.onProgress?.({ phase: "encode", layerId: layer.id });
        const blob = await until(() => offscreen.convertToBlob({ type: "image/png" }), signal);
        const url = await dataURL(blob);
        signal.throwIfAborted();
        assets[layer.texture.file] = url;
      }
      result = { manifest: p.manifest, assets };
    } catch (error) {
      failure = error;
    } finally {
      owner.abort();
      const cleanupErrors = [];
      for (const image of images)
        try {
          image.close();
        } catch (error) {
          cleanupErrors.push(error);
        }
      try {
        restoreAttributes(attrs);
      } catch (error) {
        cleanupErrors.push(error);
      }
      try {
        moveBack();
      } catch (error) {
        cleanupErrors.push(error);
      }
      try {
        restoreStyles(pins, originalLayerStyles);
      } catch (error) {
        cleanupErrors.push(error);
      }
      canvas?.remove();
      busy = false;
      if (cleanupErrors.length)
        failure = failure ? new AggregateError(
          [failure, ...cleanupErrors],
          "Capture and original-DOM restoration failed."
        ) : new AggregateError(cleanupErrors, "Original-DOM restoration failed.");
      if (result && !failure) result.manifest.intervention.restored = true;
    }
    if (failure) throw failure;
    return result;
  }
  function packageFiles(result, options = {}) {
    if (result.manifest.schema !== "html2layers/2")
      throw new CaptureError(
        "UNSUPPORTED_SCHEMA",
        "Only newly captured schema-2 packages can be written by this version."
      );
    const files = {
      "layers.json": strToU8(JSON.stringify(result.manifest, null, 2) + "\n")
    };
    const expected = new Set(result.manifest.layers.map((l) => l.texture.file));
    for (const [name, url] of Object.entries(result.assets)) {
      if (!/^layers\/layer-\d+\.png$/.test(name) || !expected.has(name))
        throw new CaptureError("INVALID_ASSET_PATH", `Unexpected asset path: ${name}`);
      if (!url.startsWith("data:image/png;base64,"))
        throw new CaptureError("INVALID_ASSET", "Layer assets must be PNG data URLs.");
      files[name] = Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
      expected.delete(name);
    }
    if (expected.size)
      throw new CaptureError("MISSING_ASSET", "Some declared layer PNGs are missing.");
    if (options.blender)
      for (const [name, text] of Object.entries(blenderAssets)) files[name] = strToU8(text);
    return files;
  }
  function archive(result, options = {}) {
    return zipSync(packageFiles(result, options), { level: 1 });
  }
  function downloadBytes(bytes, name) {
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" })), a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  }
  function download(result, name = "html2layers.zip", options = {}) {
    downloadBytes(archive(result, options), name);
  }
  async function captureAndDownload(target, options = {}) {
    const {
      name = options.blender ? "layers-blender.zip" : "layers.zip",
      blender = false,
      ...captureOptions
    } = options;
    const result = await capture(target, captureOptions);
    const bytes = archive(result, { blender });
    downloadBytes(bytes, name);
    return {
      version,
      schema: result.manifest.schema,
      name,
      layerCount: result.manifest.layers.length,
      bytes: bytes.byteLength,
      blender,
      sourceURL: result.manifest.source.url,
      restored: result.manifest.intervention.restored,
      downloadRequested: true,
      warnings: result.manifest.warnings
    };
  }
  return __toCommonJS(browser_exports);
})();
globalThis.HTML2Layers = HTML2Layers;
