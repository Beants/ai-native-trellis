/**
 * Ambient type for the built-in `undici` module (Node 18+ ships it as the
 * implementation of global `fetch`). We only use `ProxyAgent`; a full type
 * would require @types/undici, which we avoid to stay dependency-free.
 */
declare module 'undici' {
  export class ProxyAgent {
    constructor(uri: string);
    close(): Promise<void>;
  }
}
