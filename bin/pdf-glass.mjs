#!/usr/bin/env node
import { inspectFile } from '../src/node.mjs';
import { findLiteral, publicReport } from '../src/inspect.mjs';
import { writeFile, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
const help=`PDF Glass 0.1.0 — inspect retained PDF text and document values locally.

  node bin/pdf-glass.mjs document.pdf [--find "literal text"]
  node bin/pdf-glass.mjs document.pdf --json report.json [--include-text] [--force]

--find searches extracted page text, metadata, field values, annotations,
link destinations and attachment/layer names. It does not inspect images,
old revisions or attachment contents. A missing match does not prove removal.
--json exports metadata and document values. --include-text also exports page text.
Limits: 25 MiB, 200 pages, 1,000,000 extracted characters. Encrypted PDFs
require the browser's local password prompt. The CLI never executes PDF scripts.
Exit codes: 0 = inspection completed (not a safety verdict); 2 = partial/error.
`;
try {
  const [file,...args]=process.argv.slice(2);
  if(!file || file==='--help') {console.log(help);}
  else {
    const flags={};
    for(let i=0;i<args.length;i++) {
      const flag=args[i];
      if(!['--find','--json','--include-text','--force'].includes(flag)) throw new Error(`Unknown option: ${flag}`);
      if(Object.hasOwn(flags,flag)) throw new Error(`Duplicate option: ${flag}`);
      if(['--find','--json'].includes(flag)) { if(!args[i+1] || args[i+1].startsWith('--')) throw new Error(`${flag} needs a value.`); flags[flag]=args[++i]; }
      else flags[flag]=true;
    }
    if(flags['--include-text'] && !flags['--json']) throw new Error('--include-text requires --json.');
    if(flags['--json']) {
      const input=await realpath(file);let output;
      try{output=await realpath(flags['--json']);}catch(e){if(e.code!=='ENOENT')throw e;output=resolve(flags['--json']);}
      if(input===output)throw new Error('The inspection report must not overwrite the input PDF.');
    }
    const report=await inspectFile(file);
    console.log(`PDF GLASS · ${report.file.name}\nInspection ${report.status.toUpperCase()} · ${report.pages.length}/${report.pageCount} pages · ${report.extractedCharacters} text characters`);
    console.log(`${report.fields.length} form fields · ${report.attachments.length} embedded files · ${report.actions.length} JavaScript action groups`);
    console.log(`SHA-256: ${report.file.sha256}\nExtraction is not a secure-redaction or privacy certification.`);
    if(flags['--find']) {
      const matches=findLiteral(report,flags['--find']);
      console.log(matches.length?`FOUND in ${matches.length} section(s):`:'NO MATCH in inspected sections. This does not prove the text or information was removed.');
      for(const m of matches) console.log(`  ${m.scope}: ${m.text.replace(/\s+/g,' ')}`);
    }
    for(const c of report.checks.filter(c=>c.status!=='complete')) console.error(`${c.label}: ${c.message}`);
    if(flags['--json']) { await writeFile(flags['--json'],JSON.stringify(publicReport(report,{includeText:!!flags['--include-text']}),null,2)+'\n',{flag:flags['--force']?'w':'wx'}); console.log('Wrote report. Review document values before sharing.'); }
    process.exitCode=report.status==='complete'?0:2;
  }
} catch(error) { console.error(`pdf-glass: ${error.message}`); process.exitCode=2; }
