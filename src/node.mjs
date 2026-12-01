import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { fileURLToPath } from 'node:url';
import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { validateBytes, sha256, inspectDocument } from './inspect.mjs';
const assets=fileURLToPath(new URL('../node_modules/pdfjs-dist/',import.meta.url));
export async function inspectFile(file,options={}) {
  if((await stat(file)).size>25*1024*1024)throw new Error('This file exceeds the 25 MiB inspection limit.');
  const bytes=new Uint8Array(await readFile(file)); validateBytes(bytes);
  const hash=await sha256(bytes), size=bytes.byteLength;
  const task=getDocument({data:bytes,isEvalSupported:false,enableXfa:false,stopAtErrors:true,
    standardFontDataUrl:assets+'standard_fonts/',cMapUrl:assets+'cmaps/',cMapPacked:true,wasmUrl:assets+'wasm/',iccUrl:assets+'iccs/',verbosity:0});
  try { const doc=await task.promise; return await inspectDocument(doc,{...options,name:basename(file),bytes:size,hash}); }
  finally { await task.destroy(); }
}
