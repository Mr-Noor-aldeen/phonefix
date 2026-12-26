/* Getting every phone number in a column into one format. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PHONEFIX = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Arabic-locale Excel writes digits as U+0660..U+0669, Persian as U+06F0..U+06F9, and uses
  // U+066B, U+066C and U+066A for the decimal point, thousands mark and percent sign.
  // Read them as the ordinary characters so a file straight out of an Arabic spreadsheet works.
  function asciiDigits(text) {
    return String(text == null ? '' : text)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06f0-\u06f9]/g, function (d) { return String(d.charCodeAt(0) - 0x06f0); })
      .replace(/\u066b/g, '.')
      .replace(/\u066c/g, ',')
      .replace(/\u066a/g, '%');
  }


  function parseCsv(text) {
    var source = String(text == null ? '' : text).replace(/^\uFEFF/, '');
    var firstLine = source.split(/\r?\n/)[0] || '';
    var delimiter = ',';
    var best = 0;
    [',', ';', '\t', '|'].forEach(function (candidate) {
      var count = firstLine.split(candidate).length - 1;
      if (count > best) { best = count; delimiter = candidate; }
    });

    var rows = [], row = [], field = '', inQuotes = false, i = 0;
    while (i < source.length) {
      var ch = source[i];
      if (inQuotes) {
        if (ch === '"') {
          if (source[i + 1] === '"') { field += '"'; i += 2; continue; }
          inQuotes = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { inQuotes = true; i++; continue; }
      if (ch === delimiter) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function toCsv(rows) {
    return rows.map(function (row) {
      return row.map(function (cell) {
        var text = cell == null ? '' : String(cell);
        return /[",\n\r]/.test(text) || /^\s|\s$/.test(text) || /^[+=@\t]/.test(text)
          ? '"' + text.replace(/"/g, '""') + '"'
          : text;
      }).join(',');
    }).join('\n');
  }

  function headerNames(rows) {
    return (rows && rows[0] ? rows[0] : []).map(function (name, i) {
      return String(name == null || name === '' ? 'column ' + (i + 1) : name);
    });
  }

  // Removes the invisible characters that arrive with copied numbers: RTL marks,
  // non-breaking spaces, zero-width spaces and a stray byte order mark.
  function cleanRaw(value) {
    return asciiDigits(String(value == null ? '' : value)
      .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
      .replace(/\u00a0/g, ' ')
      .trim());
  }

  function splitExtension(text) {
    var match = text.match(/^(.*\d[^\d]*?)\s*(?:ext\.?|extension|x|#)\s*([0-9]{1,6})\s*$/i);
    if (match) return { number: match[1], extension: match[2] };
    return { number: text, extension: '' };
  }

  function groupDigits(digits) {
    var out = [];
    for (var i = 0; i < digits.length; i += 3) out.push(digits.slice(i, i + 3));
    return out.join(' ');
  }

  function normalizePhone(raw, options) {
    options = options || {};
    var country = options.country ? String(options.country).replace(/\D/g, '') : '';
    var original = cleanRaw(raw);
    var result = {
      input: original, ok: false, e164: '', digits: '', national: '',
      international: '', extension: '', reason: '', changed: false, knownCountry: false
    };
    if (!original) { result.reason = 'empty'; return result; }

    var parts = splitExtension(original);
    result.extension = parts.extension;
    var text = parts.number;
    if (/[a-z]/i.test(text)) { result.reason = 'letters in the number'; return result; }

    var compact = text.replace(/[\s().\-\/]/g, '');
    if (!/\d/.test(compact)) { result.reason = 'no digits'; return result; }

    var e164digits = '';
    var digits = compact.replace(/\D/g, '');

    if (/^\+/.test(compact)) {
      e164digits = digits;
    } else if (/^00/.test(compact)) {
      e164digits = digits.slice(2);
    } else {
      if (!country) { result.reason = 'no country code chosen'; result.digits = digits; return result; }
      if (digits.indexOf(country) === 0 && digits.length >= country.length + 7) {
        e164digits = digits;
      } else {
        var nationalPart = digits.replace(/^0+/, '');
        if (!nationalPart) { result.reason = 'only zeros'; return result; }
        e164digits = country + nationalPart;
      }
    }

    if (!e164digits) { result.reason = 'no digits'; return result; }

    var knownCountry = false;
    var nationalDigits = e164digits;
    if (country && e164digits.indexOf(country) === 0) {
      knownCountry = true;
      nationalDigits = e164digits.slice(country.length);
      if (nationalDigits.length < 6) {
        result.reason = 'too short (' + nationalDigits.length + ' digits after the country code)';
        return result;
      }
    }

    if (e164digits.length < 7) { result.reason = 'too short (' + e164digits.length + ' digits)'; return result; }
    if (e164digits.length > 15) { result.reason = 'too long (' + e164digits.length + ' digits)'; return result; }

    result.ok = true;
    result.digits = e164digits;
    result.e164 = '+' + e164digits;
    result.knownCountry = knownCountry;
    result.national = knownCountry ? '0' + nationalDigits : nationalDigits;
    result.international = knownCountry
      ? '+' + country + ' ' + groupDigits(nationalDigits)
      : '+' + e164digits;
    result.changed = result.e164 !== original;
    return result;
  }

  function formatValue(normalized, format) {
    if (!normalized || !normalized.ok) return normalized && normalized.input ? normalized.input : '';
    if (format === 'digits') return normalized.digits;
    if (format === 'international') return normalized.international;
    if (format === 'national') return normalized.national;
    return normalized.e164;
  }

  // Rewrites one column in place and reports what it could not fix.
  function fixColumn(rows, options) {
    options = options || {};
    var column = Number(options.column);
    var format = options.format || 'e164';
    var out = {
      rows: (rows || []).map(function (row) { return row.slice(); }),
      column: column,
      changed: 0, already: 0, empty: 0,
      failed: [], duplicates: [], total: 0, ok: 0
    };
    if (!rows || !rows.length) return out;
    if (isNaN(column) || column < 0 || column >= (rows[0] || []).length) {
      out.reason = 'that column is not in the file';
      return out;
    }

    var seen = {};
    for (var r = 1; r < rows.length; r++) {
      var cell = rows[r][column];
      out.total++;
      var normalized = normalizePhone(cell, options);
      if (normalized.reason === 'empty') { out.empty++; continue; }
      if (!normalized.ok) {
        out.failed.push({ row: r + 1, value: normalized.input, reason: normalized.reason });
        continue;
      }
      out.ok++;
      out.rows[r][column] = formatValue(normalized, format);
      if (normalized.changed) out.changed++; else out.already++;
      if (!seen[normalized.e164]) seen[normalized.e164] = [];
      seen[normalized.e164].push(r + 1);
    }

    Object.keys(seen).forEach(function (key) {
      if (seen[key].length > 1) out.duplicates.push({ number: key, rows: seen[key] });
    });
    out.duplicates.sort(function (a, b) { return b.rows.length - a.rows.length; });
    return out;
  }

    // Reading the bytes of a file the person dropped in. UTF-8 first, then the two byte order
  // marks that mean UTF-16 - which is what Excel's "Unicode Text" export writes, and the export
  // Arabic speakers reach for because it is the one that keeps Arabic intact. Without this the
  // UTF-16 file falls through to the code-page guess and every character arrives as garbage.
  // Scores a decoding: Arabic letters and ordinary printable text count in its favour,
  // control characters and replacement characters count hard against it.
  function badness(text) {
    var bad = 0, good = 0, n = text.length;
    for (var i = 0; i < n; i++) {
      var c = text.charCodeAt(i);
      if (c === 0 || (c < 0x20 && c !== 9 && c !== 10 && c !== 13) || c === 0xFFFD) { bad++; continue; }
      if (c < 0x7F) { good++; continue; }
      if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0xFB50 && c <= 0xFEFF)) { good += 2; continue; }
      if ((c >= 0x00A0 && c <= 0x024F) || (c >= 0x2000 && c <= 0x206F) || (c >= 0x0600 && c <= 0x065F)) { good++; continue; }
      if (c === 0x20AC || c === 0x2018 || c === 0x2019 || c === 0x201C || c === 0x201D || c === 0x2013 || c === 0x2014) { good++; continue; }
      // Anything else - CJK, Hangul, private use, symbols - is what a single-byte Arabic file
      // turns into when it is read as UTF-16, so it counts against the reading.
      bad += 2;
    }
    return { bad: bad, score: good - bad * 4 };
  }

  function decodeBytes(bytes) {
    var b = bytes || new Uint8Array(0);
    if (!b.length) return { text: '', encoding: 'utf-8' };
    if (b.length >= 2 && b[0] === 0xFF && b[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(b.subarray(2)), encoding: 'utf-16le' };
    }
    if (b.length >= 2 && b[0] === 0xFE && b[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(b.subarray(2)), encoding: 'utf-16be' };
    }
    // No byte order mark. Excel and several ERP exports write UTF-16 without one, and an
    // Arabic file in that shape is mostly ASCII bytes in the low position plus 0x06 in the
    // high one, so a NUL count alone does not catch it and UTF-8 "succeeds" on the noise.
    // Decode every plausible way and keep the one with the fewest control characters.
    var evenNul = 0, oddNul = 0, pairs = 0;
    for (var i = 0; i + 1 < b.length; i += 2) {
      pairs++;
      if (b[i] === 0) evenNul++;
      if (b[i + 1] === 0) oddNul++;
    }
    if (pairs > 4 && oddNul > pairs * 0.6) return { text: new TextDecoder('utf-16le').decode(b), encoding: 'utf-16le' };
    if (pairs > 4 && evenNul > pairs * 0.6) return { text: new TextDecoder('utf-16be').decode(b), encoding: 'utf-16be' };

    var candidates = [];
    if (pairs > 4 && b.length % 2 === 0) {
      try {
        var le = new TextDecoder('utf-16le').decode(b);
        var sl = badness(le);
        candidates.push({ encoding: 'utf-16le', text: le, bad: sl.bad, score: sl.score });
      } catch (error) { /* ignore */ }
      try {
        var be = new TextDecoder('utf-16be').decode(b);
        var sb = badness(be);
        candidates.push({ encoding: 'utf-16be', text: be, bad: sb.bad, score: sb.score });
      } catch (error) { /* ignore */ }
    }
    var utf8 = null;
    try {
      var u = new TextDecoder('utf-8', { fatal: true }).decode(b);
      var su = badness(u);
      utf8 = { encoding: 'utf-8', text: u, bad: su.bad, score: su.score };
    } catch (error) { /* not UTF-8 */ }
    if (utf8) candidates.push(utf8);

    if (candidates.length) {
      var best = candidates[0];
      for (var k = 1; k < candidates.length; k++) {
        // A UTF-16 reading wins only if it scores strictly better, so ordinary UTF-8 text
        // that happens to be even-length is never pulled into UTF-16 by a tie.
        if (candidates[k].score > best.score) best = candidates[k];
      }
      if (best.bad === 0 || best.encoding === 'utf-8') return { text: best.text, encoding: best.encoding };
      // every reading has control characters: fall through to the legacy single-byte path
    }
    var high = 0, run = 0, longestRun = 0;
    for (var j = 0; j < b.length; j++) {
      if (b[j] < 0x80) { run = 0; continue; }
      high++;
      run++;
      if (run > longestRun) longestRun = run;
    }
    var encoding = high && longestRun >= 2 ? 'windows-1256' : 'windows-1252';
    return { text: new TextDecoder(encoding).decode(b), encoding: encoding };
  }

return {
    parseCsv: parseCsv,
    toCsv: toCsv,
    headerNames: headerNames,
    cleanRaw: cleanRaw,
    splitExtension: splitExtension,
    normalizePhone: normalizePhone,
    formatValue: formatValue,
    fixColumn: fixColumn,
    decodeBytes: decodeBytes
  };
});
