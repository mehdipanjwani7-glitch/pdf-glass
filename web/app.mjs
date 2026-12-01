import * as pdfjs from './vendor/pdf.mjs';
import { LIMITS, validateBytes, sha256, inspectDocument, findLiteral, publicReport, textBox } from './lib/inspect.mjs';
pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href;
const $=id=>document.getElementById(id), h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let generation=0,controller=null,loading=null,doc=null,report=null,renderTask=null,renderGeneration=0,currentPage=1,activeTab='text',viewport=null,selectedItem=null,textOffset=0,passwordUpdate=null,isSample=false;
function message(text,error=false){$('message').textContent=text;$('message').classList.toggle('error',error);}
function ready(value){for(const id of ['find','search','export','text-export','page','prev','next'])$(id).disabled=!value;}
function closeDocument(){
  generation++;renderGeneration++;controller?.abort();controller=null;
  renderTask?.cancel();renderTask=null;
  loading?.destroy().catch(()=>{});loading=null;doc=null;report=null;viewport=null;selectedItem=null;
  passwordUpdate=null;if($('password-dialog').open)$('password-dialog').close();$('password').value='';
  $('workspace').hidden=true;document.body.classList.remove('loaded');$('details').replaceChildren();$('matches').replaceChildren();$('summary').replaceChildren();$('scope').textContent='';$('render-status').textContent='';$('page').replaceChildren();$('region').hidden=true;$('region').replaceChildren();$('filename').textContent='';$('progress').textContent='';$('search').value='';$('include-text').checked=false;origin=null;
  const canvas=$('canvas');canvas.width=canvas.height=0;$('overlay').width=$('overlay').height=0;ready(false);
}
async function openBytes(bytes,name,sample=false){
  closeDocument();const run=generation;isSample=sample;controller=new AbortController();const signal=controller.signal;
  $('workspace').hidden=false;document.body.classList.add('loaded');$('filename').textContent=name;$('progress').textContent='Reading locally…';$('compare-sample').hidden=!sample;
  message('Inspecting in this browser. No document data leaves this device.');
  try {
    validateBytes(bytes);const size=bytes.length,hash=await sha256(bytes);if(run!==generation)return;
    const task=pdfjs.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,stopAtErrors:true,useSystemFonts:false,
      standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href,cMapUrl:new URL('./vendor/cmaps/',import.meta.url).href,cMapPacked:true,
      wasmUrl:new URL('./vendor/wasm/',import.meta.url).href,iccUrl:new URL('./vendor/iccs/',import.meta.url).href,verbosity:0});
    loading=task;
    task.onPassword=(update,reason)=>{
      if(run!==generation)return;
      passwordUpdate={update,run};$('password-note').textContent=reason===pdfjs.PasswordResponses.INCORRECT_PASSWORD?'That password did not open this PDF. Try again, or cancel.':'Enter this document’s password. It stays in memory for this inspection.';
      $('password').value='';if(!$('password-dialog').open)$('password-dialog').showModal();$('password').focus();
    };
    const currentDoc=await task.promise;if(run!==generation){await task.destroy();return;}doc=currentDoc;
    const result=await inspectDocument(currentDoc,{name,bytes:size,hash,signal,onProgress:(n,total)=>{if(run===generation)$('progress').textContent=`Inspecting page ${n} of ${total}…`;}});
    if(run!==generation)return;report=result;currentPage=report.pages[0]?.number || 1;activeTab='text';
    $('progress').textContent=`${report.pages.length} / ${report.pageCount} pages inspected · ${(size/1024).toFixed(1)} KiB · ${report.status==='complete'?'Inventory complete':'Partial inspection — see Checks'}`;
    const annotations=report.pages.reduce((n,p)=>n+p.annotations.length,0);
    $('summary').innerHTML=[[''+report.extractedCharacters,'Extracted text characters'],[''+report.fields.length,'Form fields'],[''+annotations,'Annotations / links'],[''+report.attachments.length,'Embedded files'],[report.status==='complete'?'Complete':'Partial','Inventory, not a safety verdict']].map(([v,label])=>`<div class="metric"><strong class="${v==='Partial'?'partial':''}">${h(v)}</strong><span>${h(label)}</span></div>`).join('');
    $('page').innerHTML=report.pages.map(p=>`<option value="${p.number}">${p.number} / ${report.pageCount}</option>`).join('');
    $('scope').textContent=`SHA-256 ${hash} · No OCR, image-content inspection, old-revision recovery, or attachment-content analysis. Text positions are approximate. No result certifies secure redaction.`;
    ready(true);if(!report.pages.length){$('page').disabled=true;$('prev').disabled=true;$('next').disabled=true;}
    drawTabs();await renderPage();
    if(run===generation)message(report.status==='complete'?'Inspection complete. Review retained content before sharing. This is not a privacy certification.':'Inspection is partial. Open Checks to see limits or errors; missing results do not imply removal.',report.status!=='complete');
  } catch(error){if(run!==generation)return;ready(false);$('progress').textContent='Inspection did not finish.';message(`Could not inspect this file: ${error.message}`,true);loading?.destroy().catch(()=>{});loading=null;doc=null;}
}
async function openFile(file){
  if(!file)return;
  if(file.size>LIMITS.bytes){closeDocument();message('This file exceeds the 25 MiB inspection limit.',true);return;}
  // Reserve a generation before reading: a later file must win even if this read is slow.
  closeDocument();const run=generation;
  try {const bytes=new Uint8Array(await file.arrayBuffer());if(run===generation)await openBytes(bytes,file.name,false);}
  catch(error){if(run===generation)message(error.message,true);}
}
async function sample(removed=false){
  closeDocument();const run=generation;message('Loading a synthetic example — no real personal data.');
  try {const response=await fetch(new URL(`./examples/${removed?'removed-text':'covered-text'}.pdf`,import.meta.url));if(!response.ok)throw new Error('Example could not be loaded.');const bytes=new Uint8Array(await response.arrayBuffer());if(run===generation)await openBytes(bytes,removed?'removed-text.pdf':'covered-text.pdf',!removed);}
  catch(error){if(run===generation)message(error.message,true);}
}
const pageData=()=>report?.pages.find(p=>p.number===currentPage);
function drawTabs(){
  for(const t of document.querySelectorAll('[role=tab]')){const selected=t.dataset.tab===activeTab;t.setAttribute('aria-selected',String(selected));t.tabIndex=selected?0:-1;}
  $('details').setAttribute('aria-labelledby',`tab-${activeTab}`);drawDetails();
}
function datum(label,value){return `<div class="datum"><strong>${h(label)}</strong><pre>${h(typeof value==='string'?value:JSON.stringify(value,null,2))}</pre></div>`;}
function empty(text){return `<p class="empty">${h(text)}</p>`;}
function drawDetails(){
  if(!report){$('details').textContent='Inspection in progress.';return;}
  const p=pageData();let content='';
  if(activeTab==='text'){
    content='<p class="detail-note">Extracted text for the selected page, including text that may be covered or invisible. Click a line to locate its approximate position. Reading order may differ from the page.</p>';
    if(p?.textStatus!=='complete')content+=empty('Text extraction is incomplete or failed on this page. See Checks.');
    content+=p?.items.length?p.items.slice(textOffset,textOffset+500).map((i,n)=>`<button class="text-item${n+textOffset===selectedItem?' active':''}" data-item="${n+textOffset}" title="Locate on page">${h(i.str)}</button>`).join(''):empty('No text was extracted. This may be a scanned image, vector text, blank page, or unsupported content. It is not a removal guarantee.');
    if(p?.items.length>500)content+=`<p class="detail-note">Text chunks ${textOffset+1}–${Math.min(textOffset+500,p.items.length)} of ${p.items.length}. Search and export include all inspected text.</p><button data-chunks="previous" ${textOffset===0?'disabled':''}>Previous chunks</button> <button data-chunks="next" ${textOffset+500>=p.items.length?'disabled':''}>Next chunks</button>`;
  } else if(activeTab==='metadata'){
    content='<p class="detail-note">Document metadata can reveal names, software, dates and internal notes. These values come from the PDF, not the filesystem.</p>';
    const rows=Object.entries(report.metadata.info || {});content+=rows.length?rows.map(([k,v])=>datum(k,v)).join(''):empty('No metadata values returned. Check extraction status.');
    content+='<h3 class="data-label">RAW XMP METADATA</h3>'+ (report.metadata.xmp?datum('XMP',report.metadata.xmp):empty('No XMP metadata returned.'));
    content+=datum('File SHA-256',report.file.sha256);
  } else if(activeTab==='extras'){
    content='<p class="detail-note">Values are displayed as text. Links, scripts and attachments are never activated. An inventory can be empty even when an unsupported object remains in the file.</p><h3 class="data-label">FORM FIELDS</h3>';
    content+=report.fields.length?report.fields.map(f=>datum(f.name,{type:f.type,value:f.value,defaultValue:f.defaultValue})).join(''):empty('No form field values returned.');
    content+='<h3 class="data-label">COMMENTS, WIDGETS & LINKS — ALL INSPECTED PAGES</h3>';
    const notes=report.pages.flatMap(p=>p.annotations.map(a=>({page:p.number,...a})));
    content+=notes.length?notes.map(a=>datum(`Page ${a.page} · ${a.type}`,Object.fromEntries(Object.entries(a).filter(([k,v])=>!['page','type'].includes(k)&&v!=='')))).join(''):empty('No annotations returned.');
    content+='<h3 class="data-label">EMBEDDED FILE NAMES</h3>'+(report.attachments.length?report.attachments.map(a=>datum(a.name,`${a.description || 'Embedded file'} · content not inspected`)).join(''):empty('No document-level attachments returned.'));
    content+='<h3 class="data-label">JAVASCRIPT INVENTORY</h3>'+(report.actions.length?report.actions.map(a=>datum(`${a.scope} / ${a.name}`,`${a.scripts} script(s) · ${a.characters} source characters · never executed`)).join(''):empty('No document or page action scripts returned. Annotation actions may not be included.'));
    content+='<h3 class="data-label">OPTIONAL CONTENT LAYERS</h3>'+(report.layers.length?report.layers.map(l=>datum(l.name,`Initial visibility: ${l.visible?'visible':'hidden'}`)).join(''):empty('No optional content groups returned.'));
  } else {
    content='<p class="detail-note">Complete means these API calls finished, not that the document is safe. Limits and errors prevent a full inventory.</p>';
    content+=report.checks.map(c=>`<div class="check ${h(c.status)}"><span>${h(c.status.toUpperCase())}</span>${h(c.label)}${c.message?`<small>${h(c.message)}</small>`:''}</div>`).join('');
    content+='<h3 class="data-label">OUTSIDE THIS INSPECTION</h3>'+report.limitations.map(l=>datum('Scope',l)).join('');
  }
  $('details').innerHTML=content;
}
function itemRect(item){
  const points=textBox(item).map(p=>viewport.convertToViewportPoint(...p));
  return {x:Math.min(...points.map(p=>p[0])),y:Math.min(...points.map(p=>p[1])),w:Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0])),h:Math.max(...points.map(p=>p[1]))-Math.min(...points.map(p=>p[1]))};
}
function highlight(rect){const c=$('overlay'),ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);if(rect){ctx.fillStyle='rgba(226,118,44,.22)';ctx.strokeStyle='#cf5e23';ctx.lineWidth=2;ctx.fillRect(rect.x,rect.y,rect.w,rect.h);ctx.strokeRect(rect.x,rect.y,rect.w,rect.h);}}
async function renderPage(){
  const localDoc=doc,p=pageData();if(!localDoc||!p){$('render-status').textContent='No page available.';return;}
  const token=++renderGeneration,run=generation;renderTask?.cancel();viewport=null;$('canvas').width=$('canvas').height=0;$('overlay').width=$('overlay').height=0;selectedItem=null;textOffset=0;$('region').hidden=true;$('page').value=String(currentPage);
  $('prev').disabled=currentPage===report.pages[0]?.number;$('next').disabled=currentPage===report.pages.at(-1)?.number;
  $('render-status').textContent='Rendering page locally…';drawDetails();
  try{
    const page=await localDoc.getPage(currentPage);if(token!==renderGeneration||run!==generation)return;
    viewport=page.getViewport({scale:1.35});const canvas=$('canvas'),overlay=$('overlay');const width=Math.ceil(viewport.width),height=Math.ceil(viewport.height);
    // Canvas dimensions are deliberately bounded by a fixed maximum pixel count.
    if(width*height>16_000_000||width>8192||height>8192)throw new Error('Page exceeds the 16 megapixel or 8192 pixel rendering limit.');
    canvas.width=overlay.width=width;canvas.height=overlay.height=height;
    const task=page.render({canvasContext:canvas.getContext('2d'),viewport,annotationMode:pdfjs.AnnotationMode.ENABLE});renderTask=task;
    await task.promise;if(token!==renderGeneration||run!==generation)return;
    highlight(null);$('render-status').textContent='Page appearance. Click retained text or drag a region to compare.';
  }catch(error){if(token!==renderGeneration||run!==generation||error.name==='RenderingCancelledException')return;$('render-status').textContent=`Preview unavailable: ${error.message}. Retained text may still be inspected.`;viewport=null;}
}
function selectItem(n){const p=pageData(),item=p?.items[n];if(!item||!viewport)return;selectedItem=n;highlight(itemRect(item));$('region').hidden=false;$('region').innerHTML='<strong>RETAINED TEXT AT THIS APPROXIMATE POSITION</strong><pre>'+h(item.str)+'</pre>';drawDetails();}
function download(name,contents,type){const url=URL.createObjectURL(new Blob([contents],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function find(){if(!report)return;const query=$('search').value;if(!query.trim()){$('matches').replaceChildren();return;}const matches=findLiteral(report,query);$('matches').innerHTML=matches.length?`<p><strong>Found in ${matches.length} inspected section(s).</strong> This content remains extractable.</p>`+matches.map(m=>`<button class="match"${m.page?` data-page="${m.page}"`:''}><small>${h(m.scope)}</small>${h(m.text)}</button>`).join(''):empty('No match in inspected sections. Images, encoding, spacing, old revisions, and embedded contents can prevent a match. This does not prove removal.');}
$('open').onclick=()=>$('file').click();$('file').onchange=e=>{openFile(e.target.files[0]);e.target.value='';};$('demo').onclick=()=>sample();$('compare-sample').onclick=()=>sample(true);$('cancel').onclick=()=>{closeDocument();message('Document closed. No inspection is retained by this app.');};
for(const event of ['dragenter','dragover'])$('dropzone').addEventListener(event,e=>{e.preventDefault();$('dropzone').classList.add('dragging');});$('dropzone').ondragleave=()=>$('dropzone').classList.remove('dragging');$('dropzone').ondrop=e=>{e.preventDefault();$('dropzone').classList.remove('dragging');openFile(e.dataTransfer.files[0]);};
$('password-form').onsubmit=e=>{e.preventDefault();const pending=passwordUpdate;passwordUpdate=null;const value=$('password').value;$('password').value='';$('password-dialog').close();if(pending?.run===generation)pending.update(value);};
function cancelPassword(){closeDocument();message('Encrypted document closed. No password saved.');}
$('password-cancel').onclick=cancelPassword;$('password-dialog').addEventListener('cancel',e=>{e.preventDefault();cancelPassword();});
$('page').onchange=()=>{currentPage=Number($('page').value);renderPage();};
for(const [id,delta] of [['prev',-1],['next',1]])$(id).onclick=()=>{const index=report.pages.findIndex(p=>p.number===currentPage);currentPage=report.pages[index+delta].number;renderPage();};
for(const tab of document.querySelectorAll('[role=tab]')){tab.onclick=()=>{activeTab=tab.dataset.tab;drawTabs();};tab.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const tabs=[...document.querySelectorAll('[role=tab]')];let n=tabs.indexOf(tab);n=e.key==='Home'?0:e.key==='End'?tabs.length-1:(n+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;activeTab=tabs[n].dataset.tab;drawTabs();tabs[n].focus();};}
$('details').onclick=e=>{const chunks=e.target.closest('[data-chunks]');if(chunks){textOffset+=chunks.dataset.chunks==='next'?500:-500;drawDetails();$('details').scrollTop=0;return;}const b=e.target.closest('[data-item]');if(b)selectItem(Number(b.dataset.item));};$('find').onclick=find;$('search').onkeydown=e=>{if(e.key==='Enter')find();};
$('matches').onclick=e=>{const b=e.target.closest('[data-page]');if(b){currentPage=Number(b.dataset.page);activeTab='text';drawTabs();renderPage();}};
$('export').onclick=()=>{if(report)download('pdf-glass-report.json',JSON.stringify(publicReport(report,{includeText:$('include-text').checked}),null,2),'application/json');};
$('text-export').onclick=()=>{if(report)download('pdf-glass-text.txt',report.pages.map(p=>`--- Page ${p.number} (${p.textStatus}) ---\n${p.text}`).join('\n\n'),'text/plain');};
let origin=null;
function point(e){const c=$('overlay'),r=c.getBoundingClientRect();return {x:Math.max(0,Math.min(c.width,(e.clientX-r.left)*c.width/r.width)),y:Math.max(0,Math.min(c.height,(e.clientY-r.top)*c.height/r.height))};}
function rectangle(a,b){return{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)};}
$('overlay').onpointerdown=e=>{if(!viewport)return;origin=point(e);e.currentTarget.setPointerCapture(e.pointerId);};
$('overlay').onpointermove=e=>{if(origin&&viewport)highlight(rectangle(origin,point(e)));};
$('overlay').onpointercancel=()=>{origin=null;highlight(null);};
$('overlay').onpointerup=e=>{if(!origin||!viewport){origin=null;return;}const rect=rectangle(origin,point(e));origin=null;if(rect.w<3||rect.h<3){highlight(null);return;}highlight(rect);const found=pageData().items.filter(i=>{const r=itemRect(i);return r.x<rect.x+rect.w&&r.x+r.w>rect.x&&r.y<rect.y+rect.h&&r.y+r.h>rect.y;});$('region').hidden=false;$('region').innerHTML='<strong>EXTRACTED TEXT OVERLAPPING THIS REGION</strong><pre>'+h(found.length?found.map(i=>i.str).join('\n'):'No extracted text overlaps this region. Images, vector text and extraction failures remain outside this check. This does not establish that information was removed.')+'</pre>';};
ready(false);
