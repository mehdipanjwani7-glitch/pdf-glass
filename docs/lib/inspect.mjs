/** Read-only PDF inspection. Extraction findings are evidence, not a safety verdict. */
export const LIMITS = Object.freeze({ bytes: 25 * 1024 * 1024, pages: 200, characters: 1_000_000, items: 50_000 });
export function entries(value) { return value instanceof Map ? [...value.entries()] : Object.entries(value || {}); }
const text = value => value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value);
function aborted(signal) { if (signal?.aborted) throw new DOMException('Inspection cancelled', 'AbortError'); }
function integer(value, max, name) { if (!Number.isSafeInteger(value) || value < 1 || value > max) throw new Error(`${name} must be between 1 and ${max}.`); return value; }
export function validateBytes(data) {
  if (!(data instanceof Uint8Array) || !data.length) throw new Error('Choose a nonempty PDF file.');
  if (data.length > LIMITS.bytes) throw new Error('This file exceeds the 25 MiB inspection limit.');
  // A PDF header may be preceded by a short transport prefix.
  if (!new TextDecoder('latin1').decode(data.subarray(0, 1024)).includes('%PDF-')) throw new Error('The file does not have a PDF header.');
}
export async function sha256(data) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(n => n.toString(16).padStart(2,'0')).join('');
}
function actionSummary(actions, scope) {
  return entries(actions).map(([name, scripts]) => ({scope, name, scripts: Array.isArray(scripts) ? scripts.length : 1, characters: text(scripts).length}));
}
export function textBox(item) {
  const [a,b,c,d,e,f] = item.transform, length = Math.hypot(a,b) || 1, height = Math.hypot(c,d) || item.height || 1;
  const ux = a/length, uy = b/length, vx = c/height, vy = d/height, w = item.width || 0, h = item.height || height;
  return [[e,f],[e+ux*w,f+uy*w],[e+ux*w+vx*h,f+uy*w+vy*h],[e+vx*h,f+vy*h]];
}
export function pageText(items) { return items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('').trim(); }
export async function inspectDocument(doc, { name='document.pdf', bytes=0, hash='', maxPages=LIMITS.pages, maxCharacters=LIMITS.characters, signal, onProgress=()=>{} } = {}) {
  integer(maxPages,LIMITS.pages,'maxPages'); integer(maxCharacters,LIMITS.characters,'maxCharacters');
  const report = {schemaVersion:1, tool:'PDF Glass', version:'0.1.0', file:{name,bytes,sha256:hash}, status:'complete', pageCount:doc.numPages,
    pages:[], metadata:{}, attachments:[], fields:[], actions:[], layers:[], checks:[], limitations:[
      'Extraction is not proof of secure redaction or absence of sensitive information.',
      'No OCR, image analysis, old incremental revisions, embedded file content, or exhaustive PDF object analysis.',
      'PDF.js may normalize text order, spacing, ligatures and font encoding. Text positions are approximate.',
      'JavaScript is inventoried, never executed. Links and attachments are listed, never opened.',
    ]};
  const attempt = async (label, work) => {
    aborted(signal);
    try { const result = await work(); aborted(signal); report.checks.push({label,status:'complete'}); return result; }
    catch(error) { aborted(signal); report.status='partial'; report.checks.push({label,status:'error',message:String(error.message)}); return null; }
  };
  await attempt('Document metadata', async()=> { const m = await doc.getMetadata(); report.metadata={info:m.info || {}, xmp:m.metadata?.getRaw() || ''}; });
  await attempt('Embedded file inventory', async()=> { report.attachments=entries(await doc.getAttachments()).map(([key,a])=>({name:a.filename || key, description:a.description || '', contentInspected:false})); });
  await attempt('Form field values', async()=> { report.fields=entries(await doc.getFieldObjects()).flatMap(([name,values]) => values.map(v=>({name,type:v.type || '',value:text(v.value),defaultValue:text(v.defaultValue)}))); });
  await attempt('Document JavaScript inventory', async()=> { report.actions.push(...actionSummary(await doc.getJSActions(),'document')); });
  await attempt('Optional content layers', async()=> { const cfg=await doc.getOptionalContentConfig(); report.layers=[...cfg].map(([id,g])=>({id,name:g.name,visible:g.visible})); });
  const count=Math.min(doc.numPages,maxPages); let characters=0, items=0;
  if(count<doc.numPages) { report.status='partial'; report.checks.push({label:'Page limit',status:'limited',message:`Only ${count} of ${doc.numPages} pages inspected.`}); }
  for(let n=1;n<=count;n++) {
    aborted(signal); onProgress(n,count);
    const page = await attempt(`Page ${n} access`,()=>doc.getPage(n));
    if(!page) continue;
    const data={number:n,view:page.view,rotate:page.rotate,text:'',items:[],annotations:[],textStatus:'error'};
    const content = await attempt(`Page ${n} text`,()=>page.getTextContent({includeMarkedContent:false}));
    if(content) {
      data.textStatus='complete';
      for(const i of content.items) {
        if(typeof i.str !== 'string') continue;
        const room=maxCharacters-characters;
        if(i.str.length>room||items>=LIMITS.items) { data.textStatus='limited'; report.status='partial'; report.checks.push({label:`Page ${n} text budget`,status:'limited',message:'Extracted text character or item limit reached.'}); break; }
        characters+=i.str.length;items++;
        data.items.push({str:i.str,transform:i.transform,width:i.width,height:i.height,hasEOL:!!i.hasEOL,dir:i.dir});
      }
      data.text=pageText(data.items);
    }
    await attempt(`Page ${n} annotations`,async()=> { data.annotations=(await page.getAnnotations()).map(a=>({
      type:a.subtype || String(a.annotationType), text:a.contentsObj?.str || text(a.contents), author:a.titleObj?.str || text(a.title),
      field:a.fieldName || '', value:text(a.fieldValue), url:a.unsafeUrl || a.url || '', attachment:a.file?.filename || '',
    })); });
    await attempt(`Page ${n} JavaScript inventory`,async()=> { report.actions.push(...actionSummary(await page.getJSActions(),`page ${n}`)); });
    report.pages.push(data); page.cleanup();
    if((characters>=maxCharacters||items>=LIMITS.items) && n<count) { report.status='partial'; report.checks.push({label:'Remaining page text',status:'limited',message:`Stopped after page ${n}: text limit reached.`}); break; }
  }
  report.extractedCharacters=characters;
  aborted(signal); return report;
}
export function searchableSections(report) {
  return [
    ...report.pages.map(p=>({scope:`Page ${p.number}`,page:p.number,text:p.text})),
    {scope:'Metadata',text:JSON.stringify(report.metadata)},
    ...report.fields.map(f=>({scope:`Form: ${f.name}`,text:`${f.value} ${f.defaultValue}`})),
    ...report.pages.flatMap(p=>p.annotations.map(a=>({scope:`Page ${p.number} ${a.type}`,page:p.number,text:[a.text,a.author,a.field,a.value,a.url,a.attachment].join(' ')}))),
    ...report.attachments.map(a=>({scope:'Attachment name',text:`${a.name} ${a.description}`})),
    ...report.layers.map(a=>({scope:'Layer name',text:a.name || ''})),
  ];
}
export function findLiteral(report, query) {
  if(typeof query!=='string' || !query.trim()) return [];
  const needle=query.toLocaleLowerCase(), results=[];
  for(const section of searchableSections(report)) {
    const at=section.text.toLocaleLowerCase().indexOf(needle);
    if(at>=0) results.push({...section,text:section.text.slice(Math.max(0,at-70),Math.min(section.text.length,at+needle.length+100))});
  }
  return results;
}
export function publicReport(report,{includeText=false}={}) {
  return {...report, pages:report.pages.map(({items,text,...p})=>includeText?{...p,text}:p),
    exportNotice:includeText?'Includes extracted document text and other document values. Review before sharing.':'Omits page text and positions. Metadata, field values, comments, names and links may still be sensitive.'};
}
