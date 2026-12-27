/** Each open tool owns one model. It is only loaded on an explicit request. */
export class StoryClient {
  private worker?: Worker;
  private nextId = 0;
  private cancel?: () => void;

  dispose() {
    this.cancel?.();
    this.worker?.terminate();
    this.worker = undefined;
  }

  async encode(texts: string[], signal: AbortSignal) {
    const out: Float32Array[] = [];
    for (const text of texts) {
      signal.throwIfAborted();
      out.push(await this.encodeOne(text, signal));
    }
    return out;
  }

  private encodeOne(text: string, signal: AbortSignal) {
    const worker = (this.worker ??= new Worker(
      new URL('./story-encoder.worker.ts', import.meta.url),
      { type: 'module' }
    ));
    const id = ++this.nextId;
    return new Promise<Float32Array>((resolve, reject) => {
      const finish = () => {
        signal.removeEventListener('abort', abort);
        clearTimeout(timer);
        worker.onmessage = null;
        worker.onerror = null;
        this.cancel = undefined;
      };
      const abort = (this.cancel = () => {
        finish();
        reject(new DOMException('Canceled', 'AbortError'));
      });
      const failed = () => {
        finish();
        this.dispose();
        reject(
          new Error(
            'Could not load the on-device model. Check your connection and retry.'
          )
        );
      };
      const timer = setTimeout(failed, 100000);
      signal.addEventListener('abort', abort, { once: true });
      worker.onerror = failed;
      worker.onmessage = ({ data }) => {
        if (data.id !== id) return;
        const vector = data.vector as Float32Array;
        if (data.error || vector?.length !== 384) return failed();
        const norm = Math.hypot(...vector);
        if (!Number.isFinite(norm) || !norm) return failed();
        finish();
        resolve(vector.map((value) => value / norm));
      };
      worker.postMessage({ id, text });
    });
  }
}
