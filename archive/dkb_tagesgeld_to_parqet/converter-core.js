(function (root) {
    'use strict';

    const REQUIRED_COLUMNS = ['Buchungsdatum', 'Betrag (€)', 'Umsatztyp', 'Zahlungspflichtige*r'];
    const CSV_HEADER = 'date;amount;tax;fee;type;holding';

    // A classic script also works when index.html is opened directly from disk.
    // CommonJS exposes the same conversion logic to Node's built-in test runner.
    function parseCsv(text) {
        const records = [];
        let values = [];
        let field = '';
        let quoted = false;
        let closedQuote = false;
        let line = 1;
        let recordLine = 1;
        text = text.replace(/^\uFEFF/, '');

        function finishField() {
            values.push(field.trim());
            field = '';
            closedQuote = false;
        }

        function finishRecord() {
            finishField();
            records.push({ values, line: recordLine });
            values = [];
        }

        for (let index = 0; index < text.length; index++) {
            const character = text[index];
            if (quoted) {
                if (character === '"') {
                    if (text[index + 1] === '"') {
                        field += '"';
                        index++;
                    } else {
                        quoted = false;
                        closedQuote = true;
                    }
                } else if (character === '\r' || character === '\n') {
                    if (character === '\r' && text[index + 1] === '\n') index++;
                    field += '\n';
                    line++;
                } else {
                    field += character;
                }
                continue;
            }

            if (character === ';') {
                finishField();
            } else if (character === '\r' || character === '\n') {
                finishRecord();
                if (character === '\r' && text[index + 1] === '\n') index++;
                line++;
                recordLine = line;
            } else if (closedQuote) {
                if (!/[ \t]/.test(character)) {
                    throw new Error(`Line ${line}: unexpected text after a quoted CSV field.`);
                }
            } else if (character === '"') {
                if (field.trim() !== '') throw new Error(`Line ${line}: misplaced quote in CSV field.`);
                field = '';
                quoted = true;
            } else {
                field += character;
            }
        }

        if (quoted) throw new Error(`Line ${recordLine}: a quoted CSV field was not closed.`);
        if (field !== '' || values.length || closedQuote) finishRecord();
        return records;
    }

    function parseDate(value, line) {
        const match = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(value);
        if (!match) throw new Error(`Line ${line}: invalid booking date. Expected DD.MM.YY or DD.MM.YYYY.`);
        const day = Number(match[1]);
        const month = Number(match[2]);
        const year = Number(match[3]) + (match[3].length === 2 ? 2000 : 0);
        const date = new Date(Date.UTC(year, month - 1, day));
        if (year < 1900 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
            throw new Error(`Line ${line}: the booking date is not a valid calendar date.`);
        }
        return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }

    function parseAmount(value, line, absolute) {
        const match = /^([+-]?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(value);
        if (!match) throw new Error(`Line ${line}: invalid amount. Expected a German number such as 1.234,56.`);
        const whole = match[2].replace(/\./g, '').replace(/^0+(?=\d)/, '');
        const decimals = (match[3] || '').padEnd(2, '0');
        const negative = !absolute && match[1] === '-' && (whole !== '0' || decimals !== '00');
        return `${negative ? '-' : ''}${whole}.${decimals}`;
    }

    function decodeStatement(buffer) {
        const bytes = new Uint8Array(buffer);
        if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le', { fatal: true }).decode(bytes);
        if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be', { fatal: true }).decode(bytes);
        try {
            return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        } catch {
            return new TextDecoder('windows-1252').decode(bytes);
        }
    }

    function readStatement(text) {
        if (!text.trim()) throw new Error('This CSV is empty. Choose a DKB Tagesgeld transaction export.');
        if (text.includes('\0')) throw new Error('This file is not a supported text CSV. Export your transactions as CSV from DKB.');
        const records = parseCsv(text);
        const headerIndex = records.findIndex(record => REQUIRED_COLUMNS.every(column => record.values.includes(column)));
        if (headerIndex === -1) {
            throw new Error('The DKB transaction header was not found. Expected Buchungsdatum, Betrag (€), Umsatztyp, and Zahlungspflichtige*r in a semicolon-separated CSV.');
        }
        const headers = records[headerIndex].values;
        if (new Set(headers).size !== headers.length) throw new Error('The CSV contains duplicate column headers. Please use an original DKB export.');
        const columns = Object.fromEntries(REQUIRED_COLUMNS.map(column => [column, headers.indexOf(column)]));
        const transactions = [];
        const counts = { TransferIn: 0, TransferOut: 0, Interest: 0 };
        let balanceCents = 0n;
        let earliestDate = '';
        let latestDate = '';

        for (const { values, line } of records.slice(headerIndex + 1)) {
            if (values.every(value => value === '')) continue;
            if (values.length !== headers.length) throw new Error(`Line ${line}: the number of fields does not match the DKB header.`);
            let type;
            if (values[columns['Zahlungspflichtige*r']] === 'DKB AG') {
                type = 'Interest';
            } else if (values[columns.Umsatztyp] === 'Eingang') {
                type = 'TransferIn';
            } else if (values[columns.Umsatztyp] === 'Ausgang') {
                type = 'TransferOut';
            } else {
                throw new Error(`Line ${line}: the transaction type has no mapping. Expected Eingang, Ausgang, or DKB AG as payer. No CSV has been generated.`);
            }
            const date = parseDate(values[columns.Buchungsdatum], line);
            const amount = parseAmount(values[columns['Betrag (€)']], line, type !== 'Interest');
            transactions.push({ date, amount, type });
            counts[type]++;
            const cents = BigInt(amount.replace('.', ''));
            balanceCents += type === 'TransferOut' ? -cents : cents;
            if (!earliestDate || date < earliestDate) earliestDate = date;
            if (!latestDate || date > latestDate) latestDate = date;
        }

        if (!transactions.length) throw new Error('This statement contains no transactions. Choose a DKB export with booked transactions.');
        const absoluteBalance = balanceCents < 0n ? -balanceCents : balanceCents;
        const balance = `${balanceCents < 0n ? '-' : ''}${absoluteBalance / 100n}.${String(absoluteBalance % 100n).padStart(2, '0')}`;
        return { transactions, counts, earliestDate, latestDate, balance };
    }

    function validateHoldingId(value) {
        const holdingId = value.trim();
        if (!holdingId) throw new Error('Paste your Parqet Holding ID to continue.');
        if (holdingId.toUpperCase() === 'HOLDING_ID') throw new Error('Replace HOLDING_ID with the actual ID from your Parqet cash holding.');
        if (!/^[A-Za-z0-9_-]+$/.test(holdingId) || !/[A-Za-z0-9]/.test(holdingId)) {
            throw new Error('Paste only the Holding ID: letters, numbers, hyphens, or underscores, without spaces or a URL.');
        }
        return holdingId;
    }

    function createParqetCsv(statement, value) {
        const holdingId = validateHoldingId(value);
        return [CSV_HEADER, ...statement.transactions.map(({ date, amount, type }) => `${date};${amount};0;0;${type};${holdingId}`)].join('\r\n') + '\r\n';
    }

    const api = { parseCsv, decodeStatement, readStatement, validateHoldingId, createParqetCsv };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.DkbParqet = Object.freeze(api);
})(globalThis);
