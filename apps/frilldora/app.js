const form = document.getElementById('frilldora-form');
const mode = form.elements.namedItem('frilldora-mode');
const modes = document.getElementById('frilldora-modes');
const input = document.getElementById('frilldora-input');
const inputLabel = document.getElementById('frilldora-input-label');
const secretField = document.getElementById('frilldora-secret-field');
const secret = document.getElementById('frilldora-secret');
const optionsField = document.getElementById('frilldora-options');
const compress = document.getElementById('frilldora-compress');
const compressLabel = document.getElementById('frilldora-compress-label');
const encrypt = document.getElementById('frilldora-encrypt');
const encryptLabel = document.getElementById('frilldora-encrypt-label');
const passwordField = document.getElementById('frilldora-password-field');
const password = document.getElementById('frilldora-password');
const submit = document.getElementById('frilldora-submit');
const status = document.getElementById('frilldora-status');
const result = document.getElementById('frilldora-result');
const output = document.getElementById('frilldora-output');
const outputLabel = document.getElementById('frilldora-output-label');
const copy = document.getElementById('frilldora-copy');

const modeLabels = {
    hide: { input: 'Visible text', output: 'Text with a hidden message', submit: 'Hide message' },
    reveal: { input: 'Text with a hidden message', output: 'Hidden message', submit: 'Reveal message' },
    clean: { input: 'Text to clean', output: 'Cleaned text', submit: 'Clean text' },
};

const errorMessages = new Map([
    ['NO_PAYLOAD', 'This text has no hidden message.'],
    ['INVALID_PAYLOAD', 'The hidden message is incomplete or damaged.'],
    ['DECRYPT_FAILED', 'Could not decrypt. Check the password and that the text was copied intact.'],
    ['DECOMPRESS_FAILED', 'Could not decompress. Check that the original message was compressed.'],
    ['TOO_LARGE', 'The message is too large.'],
    ['BAD_ARGUMENT', 'Check the text and try again.'],
    ['LOAD_FAILED', 'Frilldora could not start. Try again.'],
]);

let worker;
let workerReady;

function clearResult() {
    result.hidden = true;
    output.value = '';
    status.textContent = '';
}

function setBusy(busy) {
    modes.disabled = busy;
    optionsField.disabled = busy;
    input.readOnly = busy;
    secret.readOnly = busy;
    password.readOnly = busy;
    submit.disabled = busy;
}

function finish({ text, error }) {
    setBusy(false);
    if (error) {
        status.textContent = errorMessages.get(error) ?? 'The operation failed. Try again.';
        return;
    }

    output.value = text;
    result.hidden = false;
    if (mode.value === 'hide') {
        status.textContent = 'Message hidden. Copy the result to share it.';
    } else if (mode.value === 'reveal') {
        status.textContent = text ? 'Message revealed.' : 'The hidden message is empty.';
    } else {
        status.textContent = text ? 'Text cleaned.' : 'No visible text remains.';
    }
}

export async function prepare() {
    if (worker) return workerReady;

    const instance = new Worker(new URL('./worker.js', import.meta.url));
    worker = instance;
    workerReady = new Promise((resolve, reject) => {
        function fail() {
            if (worker !== instance) return;
            instance.terminate();
            worker = undefined;
            reject(new Error(errorMessages.get('LOAD_FAILED')));
            if (submit.disabled) finish({ error: 'LOAD_FAILED' });
        }

        instance.addEventListener('message', ({ data }) => {
            if (worker !== instance) return;
            if (data.ready) {
                resolve();
            } else if (data.error === 'LOAD_FAILED') {
                fail();
            } else {
                finish(data);
            }
        });
        instance.addEventListener('error', fail);
        instance.addEventListener('messageerror', fail);
        try {
            instance.postMessage({ action: 'initialize' });
        } catch {
            fail();
        }
    });
    return workerReady;
}

function updateMode() {
    const action = mode.value;
    const hiding = action === 'hide';
    const labels = modeLabels[action];
    secretField.hidden = !hiding;
    optionsField.hidden = action === 'clean';
    inputLabel.textContent = labels.input;
    outputLabel.textContent = labels.output;
    submit.textContent = labels.submit;
    compressLabel.textContent = hiding ? 'Compress' : 'Decompress';
    encryptLabel.textContent = hiding ? 'Encrypt' : 'Decrypt';
    updateOptions();
}

function updateOptions() {
    const needsPassword = mode.value !== 'clean' && encrypt.checked;
    passwordField.hidden = !needsPassword;
    password.disabled = !needsPassword;
    clearResult();
}

modes.addEventListener('change', updateMode);
optionsField.addEventListener('change', updateOptions);
updateMode();

input.addEventListener('input', clearResult);
secret.addEventListener('input', clearResult);
password.addEventListener('input', clearResult);

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled) return;

    const action = mode.value;
    const request = { action, input: input.value };
    if (action !== 'clean') {
        request.options = { compress: compress.checked };
        if (encrypt.checked) request.options.password = password.value;
    }
    if (action === 'hide') request.secret = secret.value;

    clearResult();
    setBusy(true);
    status.textContent = worker ? 'Working…' : 'Loading Frilldora…';
    try {
        await prepare();
        worker.postMessage(request);
    } catch {
        finish({ error: 'LOAD_FAILED' });
    }
});

copy.addEventListener('click', async () => {
    const text = output.value;
    try {
        await navigator.clipboard.writeText(text);
        if (!result.hidden && output.value === text) status.textContent = 'Copied.';
    } catch {
        if (result.hidden || output.value !== text) return;
        output.focus();
        output.select();
        status.textContent = 'Result selected. Copy it using your device’s copy command.';
    }
});
