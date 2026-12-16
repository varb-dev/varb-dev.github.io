'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readStatement, decodeStatement, validateHoldingId, createParqetCsv } = require('./converter-core.js');

const headers = ['Buchungsdatum', 'Wertstellung', 'Status', 'Zahlungspflichtige*r', 'Zahlungsempfänger*in', 'Verwendungszweck', 'Umsatztyp', 'IBAN', 'Betrag (€)', 'Gläubiger-ID', 'Mandatsreferenz', 'Kundenreferenz'];
const quote = value => /[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
const transaction = (changes = {}) => ({
    Buchungsdatum: '23.09.26', Wertstellung: '23.09.26', Status: 'Gebucht',
    'Zahlungspflichtige*r': 'Example payer', 'Zahlungsempfänger*in': 'Example recipient',
    Verwendungszweck: 'Synthetic test transaction', Umsatztyp: 'Eingang', IBAN: '',
    'Betrag (€)': '1.234,56', 'Gläubiger-ID': '', Mandatsreferenz: '', Kundenreferenz: '', ...changes
});
function fixture(records, { columns = headers, preamble = true, newline = '\r\n' } = {}) {
    return (preamble ? ['"Synthetic account";"not real account data"', '', 'Zeitraum;Test', ''] : [])
        .concat([columns.join(';')], records.map(record => columns.map(key => quote(record[key])).join(';')))
        .join(newline) + newline;
}

test('matches the Parqet template, including transfer direction and signed interest', () => {
    const statement = readStatement(fixture([
        transaction({ Buchungsdatum: '04.01.2021', 'Betrag (€)': '1.000' }),
        transaction({ Buchungsdatum: '04.02.21', 'Betrag (€)': '-1', 'Zahlungspflichtige*r': 'DKB AG', Umsatztyp: 'Ausgang' }),
        transaction({ Buchungsdatum: '04.10.21', 'Betrag (€)': '10', 'Zahlungspflichtige*r': 'DKB AG' }),
        transaction({ Buchungsdatum: '04.12.21', 'Betrag (€)': '-1.000', Umsatztyp: 'Ausgang' })
    ]));
    assert.equal(createParqetCsv(statement, ' test-holding_ID-123 '), [
        'date;amount;tax;fee;type;holding',
        '2021-01-04;1000.00;0;0;TransferIn;test-holding_ID-123',
        '2021-02-04;-1.00;0;0;Interest;test-holding_ID-123',
        '2021-10-04;10.00;0;0;Interest;test-holding_ID-123',
        '2021-12-04;1000.00;0;0;TransferOut;test-holding_ID-123', ''
    ].join('\r\n'));
    assert.deepEqual(statement.counts, { TransferIn: 1, TransferOut: 1, Interest: 2 });
    assert.equal(statement.earliestDate, '2021-01-04');
    assert.equal(statement.latestDate, '2021-12-04');
});

test('handles escaped quotes, semicolons, and newlines in quoted DKB descriptions', () => {
    const text = fixture([transaction({ Verwendungszweck: 'A "quoted" description; with\r\na second line' })]);
    assert.equal(readStatement(text).transactions.length, 1);
});

test('accepts reordered columns, a BOM, blank rows, and LF line endings', () => {
    const text = '\uFEFF' + fixture([transaction()], { columns: [...headers].reverse(), newline: '\n' }) + '\n;;;;;;\n';
    assert.equal(readStatement(text).transactions[0].date, '2026-09-23');
});

test('preserves source order and repeated transactions', () => {
    const statement = readStatement(fixture([transaction(), transaction()]));
    assert.equal(statement.transactions.length, 2);
    assert.deepEqual(statement.transactions[0], statement.transactions[1]);
});

test('retains exact cents without floating point rounding', () => {
    const amounts = ['0', '-0,00', '12,3', '+1.000', '9.007.199.254.740.993,99'];
    const result = readStatement(fixture(amounts.map(amount => transaction({ 'Betrag (€)': amount, 'Zahlungspflichtige*r': 'DKB AG' }))));
    assert.deepEqual(result.transactions.map(record => record.amount), ['0.00', '0.00', '12.30', '1000.00', '9007199254740993.99']);
});

test('accepts valid leap days and both DKB year formats', () => {
    const result = readStatement(fixture([
        transaction({ Buchungsdatum: '29.02.24' }),
        transaction({ Buchungsdatum: '29.02.2000' })
    ]));
    assert.deepEqual(result.transactions.map(record => record.date), ['2024-02-29', '2000-02-29']);
});

test('calculates the holding balance from transfers and signed interest', () => {
    const statement = readStatement(fixture([
        transaction({ 'Betrag (€)': '1.000,10' }),
        transaction({ 'Betrag (€)': '-200,20', Umsatztyp: 'Ausgang' }),
        transaction({ 'Betrag (€)': '3,45', 'Zahlungspflichtige*r': 'DKB AG' }),
        transaction({ 'Betrag (€)': '-0,01', 'Zahlungspflichtige*r': 'DKB AG', Umsatztyp: 'Ausgang' })
    ]));
    assert.equal(statement.balance, '803.34');
});

test('preserves negative balances, including a negative cent', () => {
    assert.equal(readStatement(fixture([transaction({ 'Betrag (€)': '-0,01', Umsatztyp: 'Ausgang' })])).balance, '-0.01');
    assert.equal(readStatement(fixture([transaction({ 'Betrag (€)': '-100,50', 'Zahlungspflichtige*r': 'DKB AG' })])).balance, '-100.50');
});

test('adds cents exactly and normalizes a balanced holding to zero', () => {
    const statement = readStatement(fixture([
        transaction({ 'Betrag (€)': '0,10' }),
        transaction({ 'Betrag (€)': '0,20' }),
        transaction({ 'Betrag (€)': '-0,30', Umsatztyp: 'Ausgang' })
    ]));
    assert.equal(statement.balance, '0.00');
});

test('keeps the balance exact beyond the safe integer range', () => {
    const statement = readStatement(fixture([
        transaction({ 'Betrag (€)': '9.007.199.254.740.993,99' }),
        transaction({ 'Betrag (€)': '0,01' })
    ]));
    assert.equal(statement.balance, '9007199254740994.00');
});

test('rejects impossible or malformed dates', () => {
    for (const date of ['29.02.2025', '31.04.26', '00.01.26', '01.13.26', '2026-09-23', '', '01.01.0000']) {
        assert.throws(() => readStatement(fixture([transaction({ Buchungsdatum: date })])), /date/);
    }
});

test('rejects ambiguous or malformed amounts', () => {
    for (const amount of ['', 'NaN', 'Infinity', '1,234.56', '12.34', '1,234', '1 234,56', '10EUR', '--1']) {
        assert.throws(() => readStatement(fixture([transaction({ 'Betrag (€)': amount })])), /amount/);
    }
});

test('fails the whole import on an unmapped transaction, with the original line number', () => {
    assert.throws(() => readStatement(fixture([transaction(), transaction({ Umsatztyp: 'Other' })])), /Line 7:.*no mapping/);
});

test('matches DKB AG as the payer, not the recipient or description', () => {
    const result = readStatement(fixture([
        transaction({ 'Zahlungsempfänger*in': 'DKB AG', Verwendungszweck: 'DKB AG', Umsatztyp: 'Ausgang' }),
        transaction({ 'Zahlungspflichtige*r': 'DKB AG', Umsatztyp: 'Other' })
    ]));
    assert.deepEqual(result.transactions.map(record => record.type), ['TransferOut', 'Interest']);
});

test('rejects empty statements and missing or duplicate headers', () => {
    assert.throws(() => readStatement(' \n'), /empty/);
    assert.throws(() => readStatement('date;amount;holding\n'), /header/);
    assert.throws(() => readStatement(fixture([])), /no transactions/);
    assert.throws(() => readStatement(fixture([transaction()], { columns: [...headers, 'Buchungsdatum'] })), /duplicate/);
});

test('rejects damaged CSV rows and unterminated or misplaced quotes', () => {
    assert.throws(() => readStatement(fixture([transaction()]) + 'not;a;complete;row\n'), /number of fields/);
    assert.throws(() => readStatement(fixture([]) + '"unfinished'), /not closed/);
    assert.throws(() => readStatement(fixture([]) + '"closed"unexpected;value'), /unexpected text/);
    assert.throws(() => readStatement(fixture([]) + 'unquoted"quote'), /misplaced quote/);
    assert.throws(() => readStatement('\0binary'), /not a supported text CSV/);
});

test('decodes UTF-8, Windows-1252, and BOM-marked UTF-16 exports', () => {
    const text = fixture([transaction()]);
    const utf8 = Buffer.from('\uFEFF' + text, 'utf8');
    const windows1252 = Uint8Array.from([...text].map(character => character === '€' ? 0x80 : character.charCodeAt(0)));
    const utf16le = Buffer.from('\uFEFF' + text, 'utf16le');
    const utf16be = Buffer.from(utf16le).swap16();
    for (const bytes of [utf8, windows1252, utf16le, utf16be]) {
        assert.equal(readStatement(decodeStatement(bytes)).transactions[0].amount, '1234.56');
    }
});

test('requires an actual Holding ID and prevents extra CSV cells or records', () => {
    assert.equal(validateHoldingId(' cash-holding_ID123 '), 'cash-holding_ID123');
    for (const id of ['', '  ', 'HOLDING_ID', 'holding_id', 'https://example.com/holding', 'id;extra', 'id\nextra', 'two ids', '"quoted"', '__']) {
        assert.throws(() => validateHoldingId(id), /Holding ID|HOLDING_ID/);
    }
    const statement = readStatement(fixture([transaction()]));
    assert.throws(() => createParqetCsv(statement, ''), /Holding ID/);
});
