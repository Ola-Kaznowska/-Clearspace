let currentFolder = "";
let scannedItems = [];
let scanContext = {};
const $ = (id) => document.getElementById(id);

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2800);
}
function formatBytes(bytes) {
  if (bytes === 0) return "0 B";
  const units = ["B","KB","MB","GB","TB"], i = Math.floor(Math.log(bytes)/Math.log(1024));
  return (bytes/Math.pow(1024,i)).toFixed(i ? 1 : 0) + " " + units[i];
}
function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
async function postJSON(url, data) {
  const res = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "Request failed.");
  return body;
}
function navigate(view) {
  document.querySelectorAll(".view").forEach(v=>v.classList.remove("active"));
  document.querySelectorAll(".nav-item[data-view]").forEach(v=>v.classList.toggle("active",v.dataset.view===view));
  $("view-"+view).classList.add("active");
  const titles={overview:"A little more clarity.",files:"Your files, in focus.",duplicates:"Find the familiar.",assistant:"A clearer way to think.",settings:"Your space, your rules."};
  $("page-title").textContent=titles[view]||"Clearspace";
}
document.querySelectorAll(".nav-item[data-view]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.view)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>navigate(b.dataset.go)));

$("browse-btn").addEventListener("click",async()=>{
  try { const r=await postJSON("/api/choose-folder",{}); if(r.folder){$("folder-input").value=r.folder;toast("Folder selected.");} }
  catch(e){toast(e.message);}
});
$("scan-btn").addEventListener("click",scanFolder);
async function scanFolder(){
  const folder=$("folder-input").value.trim();
  if(!folder){toast("Choose a folder path first.");return;}
  $("scan-btn").disabled=true;$("scan-btn").textContent="Scanning…";
  try{
    const data=await postJSON("/api/scan",{folder});
    currentFolder=data.folder;scannedItems=data.items;
    scanContext={folder:data.folder,total_files:data.total_files,total_bytes:data.total_bytes,categories:data.categories,examples:data.items.slice(0,35).map(x=>({name:x.name,category:x.category,size:formatBytes(x.size)}))};
    $("total-files").textContent=data.total_files.toLocaleString();
    $("total-size").textContent=formatBytes(data.total_bytes);
    $("category-count").textContent=Object.keys(data.categories).length;
    $("duplicate-count").textContent="—";
    $("scan-label").textContent=data.folder+(data.skipped?` · scan limit reached`:"");
    renderCategories(data.categories,data.total_files);
    renderFiles();
    $("file-count-label").textContent=`${data.total_files} files · ${data.folder}`;
    $("ai-context").innerHTML=`<p><b>${safeText(data.total_files)}</b> files found</p><p>${safeText(data.folder)}</p><p>${formatBytes(data.total_bytes)} total size</p><p>${Object.entries(data.categories).map(([k,v])=>`${safeText(k)}: ${v}`).join("<br>")}</p>`;
    toast(`Scanned ${data.total_files} files.`);
  }catch(e){toast(e.message);}
  finally{$("scan-btn").disabled=false;$("scan-btn").innerHTML='Scan folder <span>↗</span>';}
}
function renderCategories(categories,total){
  const el=$("category-list");
  if(!total){el.textContent="No files found in this folder.";return;}
  const colors=["#b9afd0","#c6ad8e","#9eb9a6","#91adbf","#c5a1a1","#a9aaa5"];
  el.innerHTML=Object.entries(categories).sort((a,b)=>b[1]-a[1]).map(([name,count],i)=>`<div class="category-row" style="display:grid;grid-template-columns:90px 1fr 30px;gap:10px;align-items:center;margin:14px 0;font-size:10px;color:#bcbdb9"><span>${safeText(name)}</span><div style="height:5px;background:#2b2e30;border-radius:9px;overflow:hidden"><div style="height:100%;width:${Math.max(2,count/total*100)}%;background:${colors[i%colors.length]};border-radius:9px"></div></div><span style="text-align:right;color:#888">${count}</span></div>`).join("");
}
function renderFiles(){
  const query=$("file-search").value.toLowerCase(), category=$("category-filter").value;
  const filtered=scannedItems.filter(x=>(category==="All"||x.category===category)&&(x.name.toLowerCase().includes(query)||x.relative.toLowerCase().includes(query)));
  $("file-table").innerHTML=filtered.length?filtered.slice(0,500).map(x=>`<tr><td title="${safeText(x.relative)}">▤ &nbsp;${safeText(x.name)}</td><td>${safeText(x.category)}</td><td>${formatBytes(x.size)}</td><td>${new Date(x.modified*1000).toLocaleDateString()}</td></tr>`).join(""):`<tr><td colspan="4" class="empty-cell">No matching files.</td></tr>`;
  $("file-count-label").textContent=`${filtered.length} matching files`;
}
$("file-search").addEventListener("input",renderFiles);
$("category-filter").addEventListener("change",renderFiles);

$("duplicate-scan-btn").addEventListener("click",async()=>{
  if(!currentFolder){toast("Scan a folder first.");return;}
  $("duplicate-scan-btn").disabled=true;$("duplicate-scan-btn").textContent="Checking…";
  try{
    const data=await postJSON("/api/duplicates",{folder:currentFolder});
    $("duplicate-count").textContent=data.duplicate_groups;
    const el=$("duplicate-results");
    if(!data.groups.length){el.innerHTML='<div class="empty-state large"><div class="empty-art">✓</div><h3>All clear.</h3><p>No identical files were found in this folder.</p></div>';return;}
    el.innerHTML=`<div class="eyebrow">SCAN RESULTS</div><h3 style="margin:7px 0 16px">${data.duplicate_files} matching files · ${data.duplicate_groups} groups</h3>`+data.groups.map((g,i)=>`<div class="duplicate-group"><h4>Group ${i+1} <span style="color:#85898b;font-weight:400">· ${formatBytes(g.size)} each · ${g.hash}</span></h4>${g.files.map(f=>`<div class="duplicate-file"><span>▤ ${safeText(f.relative)}</span><span>${formatBytes(f.size)}</span></div>`).join("")}</div>`).join("");
  }catch(e){toast(e.message);}
  finally{$("duplicate-scan-btn").disabled=false;$("duplicate-scan-btn").textContent="Find duplicates ↗";}
});

function addMessage(role,text){
  const wrap=document.createElement("div");wrap.className="message "+role;
  const avatar=role==="ai"?'<div class="message-avatar">✧</div>':"";
  const bubble=document.createElement("div");bubble.className="bubble";bubble.textContent=text;
  wrap.innerHTML=avatar;wrap.appendChild(bubble);$("chat-messages").appendChild(wrap);
  $("chat-messages").scrollTop=$("chat-messages").scrollHeight;
}
async function sendChat(text){
  if(!text.trim())return;
  addMessage("user",text);$("chat-input").value="";
  const loading=document.createElement("div");loading.className="message ai";loading.innerHTML='<div class="message-avatar">✧</div><div class="bubble">Thinking…</div>';$("chat-messages").appendChild(loading);
  try{const data=await postJSON("/api/ask-ai",{question:text,context:scanContext});loading.remove();addMessage("ai",data.reply);}
  catch(e){loading.remove();addMessage("ai",e.message);}
}
$("chat-form").addEventListener("submit",e=>{e.preventDefault();sendChat($("chat-input").value);});
document.querySelectorAll(".suggestion").forEach(b=>b.addEventListener("click",()=>sendChat(b.textContent)));
