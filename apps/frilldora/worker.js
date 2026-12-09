let library;

async function loadFrilldora() {
    importScripts('./wasm_exec.js');
    const response = await fetch('./frilldora.wasm');
    if (!response.ok) throw new Error(`Frilldora WASM returned ${response.status}`);

    const go = new Go();
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), go.importObject);
    const runtime = go.run(instance);
    const runtimeStopped = () => {
        self.postMessage({ error: 'LOAD_FAILED' });
        self.close();
    };
    runtime.then(runtimeStopped, runtimeStopped);

    const api = globalThis.frilldora;
    if (!api?.hide || !api?.reveal || !api?.clean) throw new Error('Frilldora did not initialize');
    return api;
}

self.addEventListener('message', async ({ data }) => {
    let api;
    try {
        library ??= loadFrilldora();
        api = await library;
    } catch {
        self.postMessage({ error: 'LOAD_FAILED' });
        return;
    }

    if (data.action === 'initialize') {
        self.postMessage({ ready: true });
        return;
    }

    try {
        let text;
        switch (data.action) {
            case 'hide':
                text = await api.hide(data.input, data.secret, data.options);
                break;
            case 'reveal':
                text = await api.reveal(data.input, data.options);
                break;
            case 'clean':
                text = await api.clean(data.input);
                break;
            default:
                self.postMessage({ error: 'BAD_ARGUMENT' });
                return;
        }
        self.postMessage({ text });
    } catch (error) {
        self.postMessage({ error: error.code ?? 'ERROR' });
    }
});
