/*
 * Runs LibreOffice. It is a plain script and not a module, because the loader of LibreOffice needs that.
 * It gets one message to start, then one for each document. When it reports a crash, the page must end it.
 */
const FOLDER = new URL('./', self.location.href).href;
const PROGRAM = '/instdir/program';
let engine = null;
let kit = 0;
let lines = [];

const unpacked = async (name, type) => {
  const response = await fetch(`${FOLDER}${name}.pack`);
  if (!response.ok || !response.body) throw new Error(`${name}: ${response.status}`);
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip')), { headers: { 'content-type': type } });
};

/** Lends a text to the engine for one call. */
function withTexts(texts, work) {
  const places = texts.map((text) => {
    const bytes = new TextEncoder().encode(`${text}\0`);
    const at = engine._malloc(bytes.length);
    engine.HEAPU8.set(bytes, at);
    return at;
  });
  try {
    return work(...places);
  } finally {
    for (const at of places) engine._free(at);
  }
}

async function start({ fonts }) {
  const program = unpacked('soffice.wasm', 'application/wasm');
  program.catch(() => {});
  const data = await (await unpacked('soffice.data', 'application/octet-stream')).arrayBuffer();
  await new Promise((resolve, reject) => {
    self.Module = {
      // The converter calls LibreOffice as a library. Its normal start must not run at the same time: both would wait for each other.
      noInitialRun: true,
      mainScriptUrlOrBlob: `${FOLDER}soffice.js`,
      locateFile: (name) => FOLDER + name,
      getPreloadedPackage: () => data,
      instantiateWasm: (imports, done) => {
        program.then((response) => WebAssembly.instantiateStreaming(response, imports)).then((result) => done(result.instance, result.module)).catch(reject);
        return {};
      },
      print: (line) => lines.push(line),
      printErr: (line) => lines.push(line),
      onAbort: (reason) => reject(new Error(String(reason))),
      onRuntimeInitialized: resolve,
    };
    importScripts(`${FOLDER}soffice.js`);
  });
  engine = self.Module;
  for (const { name, bytes } of fonts) engine.FS.writeFile(`/instdir/share/fonts/truetype/${name}`, new Uint8Array(bytes));
  kit = withTexts([PROGRAM], (path) => engine._libreofficekit_hook(path));
  if (!kit) throw new Error('LibreOffice did not start');
}

const lastError = () => engine.UTF8ToString(engine._lok_getError(kit));

function convert({ bytes, name, open, save }) {
  // The name can show on the page: it is the sheet name of a CSV file.
  const [from, to] = [`/tmp/${name}`, '/tmp/out.pdf'];
  engine.FS.writeFile(from, new Uint8Array(bytes));
  try {
    const document = withTexts([`file:///tmp/${encodeURIComponent(name)}`, open], (path, options) => engine._lok_documentLoadWithOptions(kit, path, options));
    if (!document) throw Object.assign(new Error(lastError()), { refused: true });
    try {
      const saved = withTexts([`file://${to}`, 'pdf', save], (path, format, options) => engine._lok_documentSaveAs(document, path, format, options));
      if (!saved) throw Object.assign(new Error(lastError()), { refused: true });
      const out = engine.FS.readFile(to);
      engine.FS.unlink(to);
      return out;
    } finally {
      engine._lok_documentDestroy(document);
    }
  } finally {
    engine.FS.unlink(from);
  }
}

self.onmessage = async ({ data }) => {
  lines = [];
  try {
    if (data.type === 'start') {
      await start(data);
      self.postMessage({ type: 'started' });
      return;
    }
    const out = convert(data);
    self.postMessage({ type: 'converted', bytes: out.buffer }, [out.buffer]);
  } catch (error) {
    // "refused" means that LibreOffice said no to this document. Anything else is a crash, and the engine cannot be used again.
    self.postMessage({ type: 'failed', refused: error?.refused === true, detail: `${error?.message ?? error} ${lines.slice(-2).join(' ')}`.slice(0, 300) });
  }
};
