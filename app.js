(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };

  var SAMPLE = [
    'name,phone,city',
    'Ana,079 000 0000,Amman',
    'Ben,+962 79 000 0000,Amman',
    'Cara,(079) 000-0001,Irbid',
    'Dan,00962 79 000 0002,Aqaba',
    'Eve,0790000003 ext 21,Zarqa',
    'Fay,ask Fay at the desk,Madaba',
    'Gus,962790000004,Salt'
  ].join('\n');

  var state = { rows: null, output: null, fileName: 'data.csv' };

  function toCSV(rows) {
    return '\uFEFF' + rows.map(function (row) {
      return row.map(function (cell) {
        var s = String(cell == null ? '' : cell);
        return /[",\r\n]/.test(s) || /^[+=@\t]/.test(s)
          ? '"' + s.replace(/"/g, '""') + '"'
          : s;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function options() {
    return {
      column: $('column').value,
      country: $('country').value === 'none' ? '' : $('country').value,
      format: $('format').value
    };
  }

  function guessColumn(head) {
    for (var i = 0; i < head.length; i++) {
      if (/phone|mobile|whatsapp|cell|tel/i.test(head[i])) return i;
    }
    return 0;
  }

  function buildControls() {
    var head = PHONEFIX.headerNames(state.rows);
    var select = $('column');
    select.innerHTML = '';
    head.forEach(function (name, index) {
      var option = document.createElement('option');
      option.value = String(index);
      option.textContent = name;
      select.appendChild(option);
    });
    select.value = String(guessColumn(head));
  }

  function load(text, name) {
    var rows = PHONEFIX.parseCsv(text);
    if (!rows.length) { alert('That file is empty.'); return; }
    state.rows = rows;
    if (name) state.fileName = name;
    buildControls();
    $('workspace').classList.remove('hidden');
    $('result').classList.remove('hidden');
    render();
    $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function render() {
    if (!state.rows) return;
    var out = PHONEFIX.fixColumn(state.rows, options());
    var column = Number(out.column);

    if (out.reason) {
      $('summary').innerHTML = '<span class="warn">' + escapeHtml(out.reason) + '</span>';
      $('preview').innerHTML = '';
      $('more').textContent = '';
      $('failed').innerHTML = '';
      $('dupes').innerHTML = '';
      $('download').disabled = true;
      state.output = null;
      return;
    }

    var summary = '<span class="count">' + out.ok + '</span> of <span class="count">' + out.total +
      '</span> ' + (out.total === 1 ? 'number' : 'numbers') + ' written in one format: <span class="count">' + out.changed +
      '</span> changed, <span class="count">' + out.already + '</span> ' + (out.already === 1 ? 'was' : 'were') + ' already right.';
    if (out.empty) summary += ' <span class="count">' + out.empty + '</span> ' + (out.empty === 1 ? 'cell was' : 'cells were') + ' empty and left empty.';
    if (out.failed.length) {
      summary += ' <span class="warn"><span class="count">' + out.failed.length + '</span> ' + (out.failed.length === 1 ? 'could not be read and kept the text it had.' : 'could not be read and kept the text they had.') + '</span>';
    }
    $('summary').innerHTML = summary;

    var rows = out.rows;
    var html = '<tr>' + (rows[0] || []).map(function (name) { return '<th>' + escapeHtml(name) + '</th>'; }).join('') + '</tr>';
    var limit = Math.min(rows.length, 11);
    for (var r = 1; r < limit; r++) {
      html += '<tr>' + rows[r].map(function (cell, index) {
        var cellHtml = escapeHtml(cell);
        if (index === column) {
          var before = state.rows[r][column];
          if (String(before) !== String(cell)) {
            cellHtml = '<span class="was">' + escapeHtml(before) + '</span> <span class="arrow">&rarr;</span> <strong>' + cellHtml + '</strong>';
          }
        }
        return '<td class="mono">' + cellHtml + '</td>';
      }).join('') + '</tr>';
    }
    $('preview').innerHTML = html;
    $('more').textContent = rows.length > limit
      ? 'Showing the first ' + (limit - 1) + ' rows. The download has all of them.'
      : '';

    var failed = out.failed.length
      ? '<h3>Left as they were</h3><ul class="list">' + out.failed.slice(0, 20).map(function (item) {
          return '<li>Row ' + item.row + ': <span class="mono">' + escapeHtml(item.value) +
            '</span> <span class="muted">(' + escapeHtml(item.reason) + ')</span></li>';
        }).join('') + '</ul>' + (out.failed.length > 20 ? '<p class="note">and ' + (out.failed.length - 20) + ' more in the file.</p>' : '')
      : '';
    $('failed').innerHTML = failed;

    var dupes = out.duplicates.length
      ? '<h3>The same number more than once</h3><ul class="list">' + out.duplicates.slice(0, 20).map(function (item) {
          return '<li><span class="mono">' + escapeHtml(item.number) + '</span> in rows ' + item.rows.join(', ') + '</li>';
        }).join('') + '</ul>'
      : '';
    $('dupes').innerHTML = dupes;

    state.output = toCSV(rows);
    $('download').disabled = false;
  }

  // Reads a file as text. UTF-8 first, and only when the bytes are not valid UTF-8 does it
  // fall back: Windows-1256 when the high bytes look Arabic, Windows-1252 otherwise.
  // Reads a file as text. The sniffing lives in core.js so it can be tested: UTF-8
  // first, then the UTF-16 byte order marks Excel writes, then the code-page guess.
  function readFileText(file, done) {
    var reader = new FileReader();
    reader.onload = function () {
      var result = PHONEFIX.decodeBytes(new Uint8Array(reader.result));
      done(result.text, result.encoding);
    };
    reader.readAsArrayBuffer(file);
  }

  function showEncoding(encoding) {
    var note = $('encoding-note');
    if (!note) return;
    if (encoding === 'utf-8') {
      note.textContent = '';
      note.classList.add('hidden');
      return;
    }
    note.textContent = 'Read as ' + encoding + '. If the text looks wrong, save the file as CSV UTF-8 and load it again.';
    note.classList.remove('hidden');
  }

  $('drop').addEventListener('click', function () { $('file').click(); });
  $('drop').addEventListener('dragover', function (e) { e.preventDefault(); $('drop').classList.add('hot'); });
  $('drop').addEventListener('dragleave', function () { $('drop').classList.remove('hot'); });
  $('drop').addEventListener('drop', function (e) {
    e.preventDefault();
    $('drop').classList.remove('hot');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      var file = e.dataTransfer.files[0];
      readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
    }
  });
  $('file').addEventListener('change', function () {
    if (!this.files || !this.files[0]) return;
    var file = this.files[0];
    readFileText(file, function (text, encoding) { showEncoding(encoding); load(text, file.name); });
  });
  $('sample').addEventListener('click', function () { load(SAMPLE, 'sample-numbers.csv'); });
  $('paste-toggle').addEventListener('click', function () { $('paste-wrap').classList.toggle('hidden'); });
  $('paste-go').addEventListener('click', function () {
    if (!$('paste').value.trim()) return;
    load($('paste').value, 'pasted.csv');
  });

  ['column', 'country', 'format'].forEach(function (id) {
    $(id).addEventListener('change', function () { if (state.rows) render(); });
  });

  $('download').addEventListener('click', function () {
    if (!state.output) return;
    var blob = new Blob([state.output], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = state.fileName.replace(/\.(csv|txt)$/i, '') + '-phones.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  });

  $('reset').addEventListener('click', function () {
    state.rows = null;
    state.output = null;
    $('workspace').classList.add('hidden');
    $('result').classList.add('hidden');
    $('paste').value = '';
    $('file').value = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
})();
