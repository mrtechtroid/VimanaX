// Loads the bundled glTF models into engine.assets in Node, so headless tests see the same door / hinge nodes a browser would.
// The FR24 aircraft are Draco-compressed and Node has no Worker: three's own DRACOWorker function is run in-process against the JS decoder that ships with three.
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
globalThis.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} }); globalThis.self ??= globalThis;
const three = new URL('../node_modules/three/examples/jsm/', import.meta.url), waiting = new Map(); let ready = false, nextId = 1;
function startWorker() {
  if (ready) return; ready = true;
  const src = fs.readFileSync(new URL('loaders/DRACOLoader.js', three), 'utf8');
  globalThis.require ??= createRequire(import.meta.url); globalThis.__dirname ??= new URL('libs/draco/', three).pathname; globalThis.__filename ??= globalThis.__dirname + 'draco_decoder.js'; // the emscripten glue takes its Node branch and wants require('fs')
  vm.runInThisContext(fs.readFileSync(new URL('libs/draco/draco_decoder.js', three), 'utf8')); // defines the global DracoDecoderModule
  vm.runInThisContext(src.slice(src.indexOf('function DRACOWorker()'), src.lastIndexOf('export { DRACOLoader }')) + '\nDRACOWorker();'); // installs global onmessage
  globalThis.postMessage = m => { const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id); m.type === 'error' ? w.rej(new Error(m.error)) : w.res(m.geometry); };
  globalThis.onmessage({ data: { type: 'init', decoderConfig: {} } });
}
class NodeDraco extends DRACOLoader {
  preload() { return this; }
  decodeGeometry(buffer, taskConfig) { startWorker(); return new Promise((res, rej) => { const id = nextId++; waiting.set(id, { res, rej }); globalThis.onmessage({ data: { type: 'decode', id, taskConfig, buffer: buffer.slice(0) } }); }).then(g => this._createGeometry(g)); }
}
export async function loadModels(e, ids = ['pa28', 'citation', 'atr42', 'b738']) {
  for (const id of ids) {
    const f = new URL('../' + e.assets.models[id], import.meta.url), b = fs.readFileSync(f), loader = new GLTFLoader().setDRACOLoader(new NodeDraco());
    e.assets.cache[id] = await new Promise((res, rej) => loader.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '', res, rej));
  }
}
