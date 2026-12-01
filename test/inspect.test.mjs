import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFile,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {inspectFile} from '../src/node.mjs';
import {inspectDocument,findLiteral,publicReport,textBox,validateBytes,LIMITS} from '../src/inspect.mjs';
const fixture=name=>fileURLToPath(new URL('../fixtures/'+name,import.meta.url));
const cli=fileURLToPath(new URL('../bin/pdf-glass.mjs',import.meta.url));
const run=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8'});

test('a black box retains its underlying text, while the paired file omits it',async()=>{
  const before=await inspectFile(fixture('covered-text.pdf')),after=await inspectFile(fixture('removed-text.pdf'));
  assert.equal(before.status,'complete');assert.equal(after.status,'complete');
  assert.equal(findLiteral(before,'ORCHID-742').length,1);assert.equal(findLiteral(after,'ORCHID-742').length,0);
  assert.match(before.pages[0].text,/ORCHID-742: launch in October/);
  assert.notEqual(before.file.sha256,after.file.sha256);assert.match(before.file.sha256,/^[a-f0-9]{64}$/);
  assert.equal(before.file.bytes,(await readFile(fixture('covered-text.pdf'))).length);
});

test('inventory retains metadata, form values, comments, links and attachment names without executing scripts',async()=>{
  globalThis.app={alert(){throw new Error('PDF script executed');}};
  try {
    const r=await inspectFile(fixture('covered-text.pdf'));
    assert.equal(r.metadata.info.Author,'Example Internal Team');
    assert.equal(r.fields[0].value,'Example review value');
    assert.equal(r.attachments[0].name,'example-notes.txt');assert.equal(r.attachments[0].contentInspected,false);
    assert.equal(r.actions.length,1);assert.equal(r.actions[0].scripts,1);
    for(const q of ['CEDAR-291','example-review@example.com','Example review value','https://example.com/internal-brief','example-notes.txt'])assert.ok(findLiteral(r,q).length,q);
    assert.equal(findLiteral(r,'.*').length,0);assert.equal(findLiteral(r,'').length,0);
  }finally{delete globalThis.app;}
});

test('textless pages and encrypted documents do not become privacy verdicts',async()=>{
  const r=await inspectFile(fixture('no-text.pdf'));
  assert.equal(r.extractedCharacters,0);assert.equal(r.pages[0].textStatus,'complete');
  assert.equal(Object.hasOwn(r,'safe'),false);assert.match(r.limitations[0],/not proof/);
  await assert.rejects(()=>inspectFile(fixture('password-protected.pdf')),e=>e.name==='PasswordException');
});

test('page and text budgets remain explicit partial inspections',async()=>{
  const pages=await inspectFile(fixture('two-pages.pdf'),{maxPages:1});
  assert.equal(pages.pageCount,2);assert.equal(pages.pages.length,1);assert.equal(pages.status,'partial');assert.ok(pages.checks.some(c=>c.status==='limited'));
  const text=await inspectFile(fixture('covered-text.pdf'),{maxCharacters:30});
  assert.equal(text.status,'partial');assert.ok(text.extractedCharacters<=30);assert.equal(text.pages[0].textStatus,'limited');
});

test('one failed inventory call is visible, not silently treated as empty success',async()=>{
  const doc={numPages:0,getMetadata:async()=>({info:{}}),getAttachments:async()=>{throw new Error('attachment parsing failed');},getFieldObjects:async()=>null,getJSActions:async()=>null,getOptionalContentConfig:async()=>new Map()};
  const r=await inspectDocument(doc);
  assert.equal(r.status,'partial');assert.match(r.checks.find(c=>c.status==='error').message,/attachment parsing failed/);
  const abort=new AbortController();abort.abort();await assert.rejects(()=>inspectDocument(doc,{signal:abort.signal}),e=>e.name==='AbortError');
});

test('reports omit page text by default while warning that other document values remain',async()=>{
  const r=await inspectFile(fixture('covered-text.pdf'));
  const brief=publicReport(r),full=publicReport(r,{includeText:true});
  assert.equal(Object.hasOwn(brief.pages[0],'text'),false);assert.equal(Object.hasOwn(brief.pages[0],'items'),false);
  assert.equal(brief.fields[0].value,'Example review value');assert.match(brief.exportNotice,/may still be sensitive/);
  assert.match(full.pages[0].text,/ORCHID-742/);
});

test('file guards reject invalid input and rotated text positions stay finite',async()=>{
  assert.throws(()=>validateBytes(new Uint8Array()),/nonempty/);
  assert.throws(()=>validateBytes(new TextEncoder().encode('not pdf')),/header/);
  assert.throws(()=>validateBytes(new Uint8Array(LIMITS.bytes+1)),/25 MiB/);
  const r=await inspectFile(fixture('two-pages.pdf'));
  assert.match(r.pages[1].text,/PAGE-TWO/);
  const item=r.pages[1].items.find(i=>i.str.includes('PAGE-TWO'));
  assert.equal(textBox(item).length,4);assert.ok(textBox(item).flat().every(Number.isFinite));
});

test('hostile metadata remains inert report data',async()=>{
  const r=await inspectFile(fixture('hostile-metadata.pdf'));
  assert.match(r.metadata.info.Title,/<img/);assert.equal(globalThis.__pdfGlassAttack,undefined);
});

test('CLI exports meaningful evidence, protects files and reports incomplete/error exit codes',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'pdf-glass-')),out=join(dir,'report.json');
  try{
    const done=run(fixture('covered-text.pdf'),'--find','ORCHID-742','--json',out);
    assert.equal(done.status,0,done.stderr);assert.match(done.stdout,/FOUND in 1 section/);
    assert.equal(JSON.parse(await readFile(out)).pages[0].text,undefined);
    assert.equal(run(fixture('covered-text.pdf'),'--json',out).status,2);
    assert.equal(run(fixture('covered-text.pdf'),'--json',out,'--include-text','--force').status,0);
    assert.match(JSON.parse(await readFile(out)).pages[0].text,/ORCHID-742/);
    assert.equal(run(fixture('password-protected.pdf')).status,2);
    const bad=join(dir,'bad.pdf');await writeFile(bad,'%PDF-not valid');assert.equal(run(bad).status,2);
    assert.equal(run(fixture('no-text.pdf'),'--include-text').status,2);
  }finally{await rm(dir,{recursive:true,force:true});}
});

test('even --force cannot overwrite the inspected PDF with a report',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'pdf-glass-input-')),file=join(dir,'input.pdf');
  try{const source=await readFile(fixture('no-text.pdf'));await writeFile(file,source);const result=run(file,'--json',file,'--force');assert.equal(result.status,2);assert.match(result.stderr,/must not overwrite/);assert.deepEqual(await readFile(file),source);}
  finally{await rm(dir,{recursive:true,force:true});}
});

test('zero-length text items are bounded independently of character count',async()=>{
  const doc={numPages:1,getMetadata:async()=>({info:{}}),getAttachments:async()=>null,getFieldObjects:async()=>null,getJSActions:async()=>null,getOptionalContentConfig:async()=>new Map(),getPage:async()=>({view:[0,0,100,100],rotate:0,getTextContent:async()=>({items:Array.from({length:LIMITS.items+1},()=>({str:'',transform:[1,0,0,1,0,0],width:0,height:1}))}),getAnnotations:async()=>[],getJSActions:async()=>null,cleanup(){}})};
  const r=await inspectDocument(doc);assert.equal(r.status,'partial');assert.equal(r.pages[0].items.length,LIMITS.items);assert.equal(r.pages[0].textStatus,'limited');
});
