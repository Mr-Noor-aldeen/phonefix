/* Run with: node test.js */
const assert = require('assert');
const P = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

const JO = { country: '962' };

test('a US number with brackets and dashes keeps its country code', () => {
  assert.strictEqual(P.normalizePhone('+1 (555) 123-4567', JO).e164, '+15551234567');
});

test('a double zero prefix is the same as a plus', () => {
  assert.strictEqual(P.normalizePhone('00962 79 000 0000', JO).e164, '+962790000000');
});

test('a leading zero is a trunk prefix and is dropped', () => {
  assert.strictEqual(P.normalizePhone('0790000000', JO).e164, '+962790000000');
});

test('a national number with no zero gets the country code', () => {
  assert.strictEqual(P.normalizePhone('790000000', JO).e164, '+962790000000');
});

test('a number that already has the country code is not given it twice', () => {
  assert.strictEqual(P.normalizePhone('962790000000', JO).e164, '+962790000000');
});

test('dots and slashes and spaces are all stripped', () => {
  assert.strictEqual(P.normalizePhone(' 079.000.0000 ', JO).e164, '+962790000000');
});

test('an extension is lifted out of the number', () => {
  const out = P.normalizePhone('079 000 0000 ext 12', JO);
  assert.strictEqual(out.e164, '+962790000000');
  assert.strictEqual(out.extension, '12');
});

test('an x extension is lifted out too', () => {
  assert.strictEqual(P.normalizePhone('0790000000x7', JO).extension, '7');
});

test('letters in the number are refused, not guessed at', () => {
  const out = P.normalizePhone('call Sam', JO);
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.reason, 'letters in the number');
});

test('a number too short to be a phone is refused', () => {
  const out = P.normalizePhone('12345', JO);
  assert.strictEqual(out.ok, false);
  assert.match(out.reason, /too short/);
});

test('a number longer than fifteen digits is refused', () => {
  const out = P.normalizePhone('+1234567890123456', JO);
  assert.strictEqual(out.ok, false);
  assert.match(out.reason, /too long/);
});

test('fifteen digits, the longest allowed, is accepted', () => {
  const out = P.normalizePhone('+123456789012345', JO);
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.digits.length, 15);
});

test('without a country code a bare national number is refused', () => {
  const out = P.normalizePhone('0790000000', {});
  assert.strictEqual(out.ok, false);
  assert.strictEqual(out.reason, 'no country code chosen');
});

test('without a country code an international number still works', () => {
  assert.strictEqual(P.normalizePhone('+962790000000', {}).e164, '+962790000000');
});

test('an empty cell is not a failure', () => {
  assert.strictEqual(P.normalizePhone('', JO).reason, 'empty');
});

test('a number already in the right format counts as unchanged', () => {
  const out = P.normalizePhone('+962790000000', JO);
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.changed, false);
});

test('digits format writes no plus', () => {
  const out = P.normalizePhone('0790000000', JO);
  assert.strictEqual(P.formatValue(out, 'digits'), '962790000000');
});

test('international format groups the national part', () => {
  const out = P.normalizePhone('0790000000', JO);
  assert.strictEqual(P.formatValue(out, 'international'), '+962 790 000 000');
});

test('national format puts the trunk zero back', () => {
  const out = P.normalizePhone('+962790000000', JO);
  assert.strictEqual(P.formatValue(out, 'national'), '0790000000');
});

test('a number from another country is left in its own country', () => {
  const out = P.normalizePhone('+44 20 7946 0958', JO);
  assert.strictEqual(out.e164, '+442079460958');
  assert.strictEqual(out.knownCountry, false);
});

test('invisible direction marks and non-breaking spaces are cleaned', () => {
  assert.strictEqual(P.normalizePhone('\u200f079\u00a0000\u00a00000\u200e', JO).e164, '+962790000000');
});

const ROWS = [
  ['name', 'phone', 'city'],
  ['Ana', '079 000 0000', 'Amman'],
  ['Ben', '+962790000000', 'Amman'],
  ['Cara', '0790 000 001', 'Irbid'],
  ['Dan', 'ask Dan', 'Aqaba'],
  ['Eve', '', 'Zarqa']
];

test('the column is rewritten and the other columns are untouched', () => {
  const out = P.fixColumn(ROWS, { column: 1, country: '962', format: 'e164' });
  assert.deepStrictEqual(out.rows[1], ['Ana', '+962790000000', 'Amman']);
  assert.deepStrictEqual(out.rows[3], ['Cara', '+962790000001', 'Irbid']);
  assert.deepStrictEqual(out.rows[1].length, 3);
});

test('a row it cannot fix keeps the text it had', () => {
  const out = P.fixColumn(ROWS, { column: 1, country: '962' });
  assert.deepStrictEqual(out.rows[4], ['Dan', 'ask Dan', 'Aqaba']);
  assert.strictEqual(out.failed.length, 1);
  assert.strictEqual(out.failed[0].row, 5);
});

test('empty cells are counted apart from failures', () => {
  const out = P.fixColumn(ROWS, { column: 1, country: '962' });
  assert.strictEqual(out.empty, 1);
  assert.strictEqual(out.failed.length, 1);
});

test('two rows with the same number are reported as duplicates', () => {
  const out = P.fixColumn(ROWS, { column: 1, country: '962' });
  assert.strictEqual(out.duplicates.length, 1);
  assert.strictEqual(out.duplicates[0].number, '+962790000000');
  assert.deepStrictEqual(out.duplicates[0].rows, [2, 3]);
});

test('changed and already-fine rows are counted apart', () => {
  const out = P.fixColumn(ROWS, { column: 1, country: '962' });
  assert.strictEqual(out.changed, 2);
  assert.strictEqual(out.already, 1);
});

test('the header row is never treated as a number', () => {
  const out = P.fixColumn(ROWS, { column: 1, country: '962' });
  assert.strictEqual(out.rows[0][1], 'phone');
  assert.strictEqual(out.total, 5);
});

test('a column that is not in the file is refused with a reason', () => {
  const out = P.fixColumn(ROWS, { column: 9, country: '962' });
  assert.strictEqual(out.reason, 'that column is not in the file');
});

test('the file that was loaded is not modified', () => {
  P.fixColumn(ROWS, { column: 1, country: '962' });
  assert.strictEqual(ROWS[1][1], '079 000 0000');
});

test('a semicolon file is read as columns', () => {
  const rows = P.parseCsv('name;phone\nAna;0790000000');
  assert.deepStrictEqual(rows[1], ['Ana', '0790000000']);
});

test('quoted commas survive a round trip', () => {
  const text = P.toCsv([['name', 'phone'], ['Ana, A.', '0790000000']]);
  assert.strictEqual(P.parseCsv(text)[1][0], 'Ana, A.');
});

test('a cell with a leading plus is quoted on the way out', () => {
  assert.strictEqual(P.toCsv([['+962790000000']]), '"+962790000000"');
});

test('reads a phone number written in Arabic-Indic digits', () => {
  assert.strictEqual(P.normalizePhone('\u0660\u0667\u0669\u0660\u0660\u0660\u0660\u0660\u0660\u0660', JO).e164, '+962790000000');
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = P.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = P.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
if (passed !== 35) { console.error('expected 35 checks, ran ' + passed); process.exitCode = 1; }
