import wasmUrl from "manifold-3d/manifold.wasm?url&inline";
import { createManifoldKernel } from "./manifold";
import type { BooleanKernel } from "./types";

/** One explicit loader per execution context; WASM is embedded, no CDN/runtime fetch. */
export function loadBrowserKernel(): Promise<BooleanKernel> {
  return fetch(wasmUrl)
    .then((response) => response.arrayBuffer())
    .then((buffer) => createManifoldKernel({ wasmBinary: new Uint8Array(buffer) }));
}
