(() => {
    'use strict';

    const { decodeStatement, readStatement, validateHoldingId, createParqetCsv } = window.DkbParqet;
    const byId = id => document.getElementById(id);
    const fileInput = byId('file-input');
    const chooseFile = byId('choose-file');
    const dropZone = byId('drop-zone');
    const dialog = byId('holding-dialog');
    const holdingInput = byId('holding-id');
    const errorMessage = byId('error-message');
    const holdingError = byId('holding-error');
    const fileSummary = byId('file-summary');
    const successMessage = byId('success-message');
    const downloadAgain = byId('download-again');
    const continueButton = byId('continue-button');
    const status = byId('status-message');
    let statement = null;
    let downloadUrl = null;
    let reading = false;
    let dragDepth = 0;

    const formatDate = value => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`));

    function formatBalance(balance) {
        const [whole, cents] = balance.replace(/^-/, '').split('.');
        const euros = new Intl.NumberFormat('en-GB').format(BigInt(whole));
        return `${balance.startsWith('-') ? '-' : ''}€${euros}.${cents}`;
    }

    function renderYearlySummary(transactions) {
        const years = new Map();
        for (const { date, type } of transactions) {
            const year = date.slice(0, 4);
            if (!years.has(year)) years.set(year, { total: 0, TransferIn: 0, TransferOut: 0, Interest: 0 });
            const counts = years.get(year);
            counts.total++;
            counts[type]++;
        }
        const lines = [...years.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([year, counts]) => {
            const line = document.createElement('p');
            line.textContent = `${year}: ${counts.total} ${counts.total === 1 ? 'activity' : 'activities'} — ${counts.TransferIn} transfer${counts.TransferIn === 1 ? '' : 's'} in, ${counts.TransferOut} transfer${counts.TransferOut === 1 ? '' : 's'} out, ${counts.Interest} interest ${counts.Interest === 1 ? 'entry' : 'entries'}.`;
            return line;
        });
        byId('yearly-summary').replaceChildren(...lines);
    }

    function clearHoldingError() {
        holdingError.hidden = true;
        holdingError.textContent = '';
        holdingInput.removeAttribute('aria-invalid');
    }

    function discardExport() {
        if (downloadUrl) URL.revokeObjectURL(downloadUrl);
        downloadUrl = null;
        downloadAgain.removeAttribute('href');
        successMessage.hidden = true;
    }

    function reset() {
        discardExport();
        statement = null;
        fileSummary.hidden = true;
        errorMessage.hidden = true;
        holdingInput.value = '';
        clearHoldingError();
        byId('file-name').textContent = '';
        byId('transaction-summary').textContent = '';
        byId('yearly-summary').replaceChildren();
        byId('holding-balance').textContent = '';
        byId('dialog-summary').textContent = '';
        for (const id of ['transfer-in-count', 'transfer-out-count', 'interest-count']) byId(id).textContent = '0';
        continueButton.textContent = 'Add Holding ID & download →';
        status.textContent = '';
    }

    function openHoldingDialog() {
        if (!statement) return;
        holdingInput.value = '';
        clearHoldingError();
        if (!dialog.open) dialog.showModal();
        holdingInput.focus();
    }

    function clearHoldingInput() {
        holdingInput.value = '';
        clearHoldingError();
    }

    async function importFiles(files) {
        if (reading || !files.length) return;
        reset();
        try {
            if (files.length !== 1) throw new Error('Please choose one DKB CSV at a time.');
            const file = files[0];
            if (!/\.csv$/i.test(file.name)) throw new Error('Please choose a .csv transaction export from DKB.');
            if (file.size > 10 * 1024 * 1024) throw new Error('This file is larger than 10 MB. Export a shorter date range from DKB and try again.');
            reading = true;
            dropZone.setAttribute('aria-busy', 'true');
            chooseFile.disabled = true;
            fileInput.disabled = true;
            byId('drop-title').textContent = 'Reading your statement…';
            status.textContent = 'Reading your CSV locally.';
            statement = readStatement(decodeStatement(await file.arrayBuffer()));
            const count = statement.transactions.length;
            byId('file-name').textContent = file.name;
            byId('transaction-summary').textContent = `${count} transaction${count === 1 ? '' : 's'} · ${formatDate(statement.earliestDate)} – ${formatDate(statement.latestDate)}`;
            renderYearlySummary(statement.transactions);
            byId('holding-balance').textContent = formatBalance(statement.balance);
            byId('transfer-in-count').textContent = statement.counts.TransferIn;
            byId('transfer-out-count').textContent = statement.counts.TransferOut;
            byId('interest-count').textContent = statement.counts.Interest;
            byId('dialog-summary').textContent = `${count} transaction${count === 1 ? '' : 's'} ready to export as basic_cash.csv`;
            fileSummary.hidden = false;
            status.textContent = `${count} transactions read. Enter your Parqet Holding ID to download.`;
            openHoldingDialog();
        } catch (error) {
            statement = null;
            errorMessage.textContent = error.message || 'The file could not be read. Please try an original DKB CSV export.';
            errorMessage.hidden = false;
            status.textContent = '';
        } finally {
            reading = false;
            fileInput.value = '';
            chooseFile.disabled = false;
            fileInput.disabled = false;
            dropZone.setAttribute('aria-busy', 'false');
            byId('drop-title').textContent = 'Drop your DKB CSV here';
        }
    }

    chooseFile.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => importFiles([...fileInput.files]));
    continueButton.addEventListener('click', openHoldingDialog);
    byId('clear-file').addEventListener('click', () => {
        reset();
        chooseFile.focus();
    });
    byId('close-dialog').addEventListener('click', () => {
        clearHoldingInput();
        dialog.close();
    });
    dialog.addEventListener('cancel', clearHoldingInput);
    dialog.addEventListener('close', () => {
        if (dialog.open) return;
        clearHoldingInput();
        if (statement) continueButton.focus();
    });
    holdingInput.addEventListener('input', clearHoldingError);

    byId('holding-form').addEventListener('submit', event => {
        event.preventDefault();
        if (!statement) return;
        try {
            const holdingId = validateHoldingId(holdingInput.value);
            const csv = createParqetCsv(statement, holdingId);
            discardExport();
            downloadUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            downloadAgain.href = downloadUrl;
            successMessage.hidden = false;
            continueButton.textContent = 'Use a different Holding ID →';
            holdingInput.value = '';
            dialog.close();
            downloadAgain.click();
            status.textContent = 'Your Parqet CSV download has started.';
        } catch (error) {
            holdingError.textContent = error.message || 'The CSV could not be generated. Please try again.';
            holdingError.hidden = false;
            holdingInput.setAttribute('aria-invalid', 'true');
            holdingInput.focus();
        }
    });

    function hasFiles(event) {
        return [...(event.dataTransfer?.types || [])].includes('Files');
    }

    // Prevent dropped files outside the card from navigating away from the app.
    document.addEventListener('dragover', event => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = dialog.open || reading ? 'none' : 'copy';
    });
    document.addEventListener('dragenter', event => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        dragDepth++;
        if (!dialog.open && !reading) dropZone.classList.add('is-dragging');
    });
    document.addEventListener('dragleave', event => {
        if (!hasFiles(event)) return;
        dragDepth = Math.max(0, dragDepth - 1);
        if (!dragDepth) dropZone.classList.remove('is-dragging');
    });
    document.addEventListener('drop', event => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        dragDepth = 0;
        dropZone.classList.remove('is-dragging');
        if (!dialog.open) importFiles([...event.dataTransfer.files]);
    });
    window.addEventListener('pagehide', () => {
        reset();
        if (dialog.open) dialog.close();
    });

    fileInput.disabled = false;
    chooseFile.disabled = false;
})();
