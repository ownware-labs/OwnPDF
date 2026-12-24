declare module 'tesseract.js-core/tesseract-core-simd-lstm.js' {
  const createCore: (settings: { wasmBinary: ArrayBuffer; print: (line: string) => void; printErr: (line: string) => void }) => Promise<unknown>;
  export default createCore;
}
