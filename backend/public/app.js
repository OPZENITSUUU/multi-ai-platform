
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function csrfToken(){ const m=document.cookie.match(/(?:^|;\s*)csrf=([^;]*)/); return m?decodeURIComponent(m[1]):''; }
async function api(path, opts={}){
  const headers={...(opts.headers||{})};
  if(opts.body && typeof opts.body!=='string'){ opts.body=JSON.stringify(opts.body); headers['Content-Type']='application/json'; }
  if(!['GET','HEAD'].includes((opts.method||'GET').toUpperCase())) headers['X-CSRF-Token']=csrfToken();
  const res=await fetch(path,{credentials:'same-origin',...opts,headers});
  const text=await res.text();
  let data=null; try{data=text?JSON.parse(text):null}catch{data={raw:text}}
  if(!res.ok) throw new Error(data?.error||`Request failed (${res.status})`);
  return data;
}
function toast(msg, kind=''){
  const t=document.createElement('div'); t.className=`toast ${kind}`; t.textContent=msg;
  $('#toasts').appendChild(t); setTimeout(()=>t.remove(),4500);
}
function debounce(fn,ms=300){ let t; return (...a)=>{clearTimeout(t); t=setTimeout(()=>fn(...a),ms)}; }
function money(n){ return `$${(Number(n)||0).toFixed(4)}`; }
function fmtDate(s){ if(!s) return '—'; try{return new Date(s.replace(' ','T')+'Z').toLocaleString()}catch{return s} }
function renderMarkdownLite(text){
  // Safe lite rendering: escape first, then code fences/inline code/bold/links are already escaped so only add structure.
  let h=esc(text);
  h=h.replace(/```(\w*)\n([\s\S]*?)```/g,(m,lang,code)=>`<pre><code>${code}</code></pre>`);
  h=h.replace(/`([^`\n]+)`/g,'<code>$1</code>');
  h=h.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
  h=h.replace(/^#{1,3}\s+(.+)$/gm,'<strong>$1</strong>');
  return h;
}

const state={ user:null, meta:null, accounts:[], conversations:[], activeConv:null, projects:[], tasks:[], connectors:[], releases:[], currentTaskId:null, taskTimer:null, attachText:'', view:'dashboard', authMode:'login' };

const VIEW_META={
  dashboard:['Dashboard','Your multi-AI command center'],
  chat:['AI Chat','One conversation, many models — switch or fail over without losing context'],
  tasks:['Agent Tasks','Multi-AI orchestration with checkpoints & automatic handoff'],
  workspace:['Coding Workspace','Project files agents can share, edit and hand off'],
  providers:['Providers & Keys','Connect OpenAI, Claude, Gemini, DeepSeek, Groq and more'],
  integrations:['Integrations','GitHub and a marketplace of development tools'],
  github:['GitHub','Repositories, branches, PRs and CI'],
  updates:['Update Center','Versioned releases with Download & Update / Later'],
  settings:['Settings','Preferences, admin tools and shortcuts']
};

function setTheme(t){ document.documentElement.dataset.theme=t; localStorage.setItem('mai-theme',t); const s=$('#setTheme'); if(s) s.value=t; }
function showView(v){
  state.view=v;
  $$('.view').forEach(el=>el.classList.add('hidden'));
  $(`#view-${v}`)?.classList.remove('hidden');
  $$('.nav-item').forEach(b=>b.classList.toggle('active', b.dataset.view===v));
  const [title,sub]=VIEW_META[v]||[v,'']; $('#viewTitle').textContent=title; $('#viewSub').textContent=sub;
  $('#sidebar').classList.remove('open'); $('#sidebarScrim').classList.add('hidden');
  if(v==='dashboard') loadDashboard();
  if(v==='chat'){ loadConversations(); loadChatAccounts(); }
  if(v==='tasks'){ loadTasks(); loadProjectsInto('#taskProject'); fillTaskProviders(); }
  if(v==='workspace'){ loadProjects(); }
  if(v==='providers'){ loadProviders(); loadUsage(); }
  if(v==='integrations'){ loadConnectors(); }
  if(v==='github'){ loadProjectsInto('#ghProject'); }
  if(v==='updates') loadUpdates();
  if(v==='settings') loadSettings();
}

async function boot(){
  setTheme(localStorage.getItem('mai-theme')||'light');
  try{
    const me=await api('/api/auth/me');
    state.user=me.user;
    enterApp();
  }catch{
    $('#boot').classList.add('hidden'); $('#authView').classList.remove('hidden');
  }
  if('serviceWorker' in navigator){ navigator.serviceWorker.register('/sw.js').catch(()=>{}); }
}
function enterApp(){
  $('#boot').classList.add('hidden'); $('#authView').classList.add('hidden'); $('#appView').classList.remove('hidden');
  $('#userName').textContent=state.user.name||state.user.email;
  $('#userEmail').textContent=state.user.email;
  $('#userAvatar').textContent=(state.user.name||state.user.email||'U').trim()[0].toUpperCase();
  loadMeta().then(async ()=>{
    // Ensure zero-config built-in account exists, then load dashboard.
    try{ await api('/api/providers/builtin/ensure',{method:'POST',body:{}}); }catch(e){ console.warn(e); }
    showView('dashboard');
    checkUpdates(true);
  });
}
async function loadMeta(){
  try{
    state.meta=await api('/api/meta');
    $('#versionBadge').textContent='v'+state.meta.version;
    // Provider selects
    const provOpts=state.meta.providers.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
    $('#provType').innerHTML=provOpts;
    $('#setProvider').innerHTML='<option value="">Auto by priority</option>'+provOpts;
    updateProviderFormHints();
    // Connector service select
    $('#connService').innerHTML=state.meta.connectors.map(c=>`<option value="${esc(c.id)}">${esc(c.icon||'🔌')} ${esc(c.name)}${c.implemented?' ✓':''}</option>`).join('');
    updateConnectorHints();
  }catch(e){ console.warn('meta',e); }
}

// ---------- Auth ----------
function setAuthMode(mode){
  state.authMode=mode;
  $('#tabLogin').classList.toggle('active',mode==='login');
  $('#tabRegister').classList.toggle('active',mode==='register');
  $('#nameField').classList.toggle('hidden',mode!=='register');
  $('#authSubmit').textContent=mode==='login'?'Sign in':'Create account';
  $('#authPassword').autocomplete=mode==='login'?'current-password':'new-password';
  $('#authError').classList.add('hidden');
}
$('#tabLogin').onclick=()=>setAuthMode('login');
$('#tabRegister').onclick=()=>setAuthMode('register');
$('#authForm').addEventListener('submit',async(e)=>{
  e.preventDefault();
  $('#authError').classList.add('hidden');
  const email=$('#authEmail').value.trim(), password=$('#authPassword').value, name=$('#authName').value.trim();
  try{
    const path=state.authMode==='login'?'/api/auth/login':'/api/auth/register';
    const data=await api(path,{method:'POST',body: state.authMode==='login'?{email,password}:{email,password,name}});
    state.user=data.user; enterApp(); toast('Welcome to Multi-AI Platform','ok');
  }catch(err){ const b=$('#authError'); b.textContent=err.message; b.classList.remove('hidden'); }
});
$('#logoutBtn').onclick=async()=>{ try{await api('/api/auth/logout',{method:'POST',body:{}})}catch{} location.reload(); };

// ---------- Navigation ----------
$$('.nav-item').forEach(b=>b.onclick=()=>showView(b.dataset.view));
$$('[data-goto]').forEach(b=>b.onclick=()=>showView(b.dataset.goto));
$('#menuBtn').onclick=()=>{ $('#sidebar').classList.add('open'); $('#sidebarScrim').classList.remove('hidden'); };
$('#sidebarScrim').onclick=()=>{ $('#sidebar').classList.remove('open'); $('#sidebarScrim').classList.add('hidden'); };
$('#themeToggle').onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
$('#quickTaskBtn').onclick=()=>showView('tasks');
document.addEventListener('keydown',(e)=>{
  const tag=(document.activeElement?.tagName||'').toLowerCase();
  const typing=['input','textarea','select'].includes(tag);
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){ e.preventDefault(); showView('chat'); setTimeout(()=>$('#convSearch')?.focus(),60); }
  if((e.metaKey||e.ctrlKey)&&e.key==='Enter'&&state.view==='chat'){ e.preventDefault(); $('#chatForm').requestSubmit(); }
  if(!typing&&/^[1-9]$/.test(e.key)){ const views=Object.keys(VIEW_META); const v=views[+e.key-1]; if(v) showView(v); }
});

// ---------- Dashboard ----------
async function loadDashboard(){
  const [prov, tasks, usage, convs] = await Promise.allSettled([
    api('/api/providers'), api('/api/tasks?limit=6'), api('/api/usage'), api('/api/conversations?limit=1')
  ]);
  const accounts = prov.status==='fulfilled'?prov.value.accounts:[];
  const taskList = tasks.status==='fulfilled'?tasks.value.tasks:[];
  const totals = usage.status==='fulfilled'?usage.value.totals:{tin:0,tout:0,cost:0,calls:0};
  const convCount = convs.status==='fulfilled'?(convs.value.total||0):0;
  const running = taskList.filter(t=>t.status==='running').length;
  $('#dashStats').innerHTML=`
    <div class="stat"><div class="num">${accounts.filter(a=>a.enabled).length}</div><div class="lbl">AI accounts connected</div></div>
    <div class="stat"><div class="num">${convCount}</div><div class="lbl">Conversations</div></div>
    <div class="stat"><div class="num">${running}</div><div class="lbl">Tasks running now</div></div>
    <div class="stat"><div class="num">${money(totals.cost)}</div><div class="lbl">Total AI spend · ${(totals.tin+totals.tout||0).toLocaleString()} tokens</div></div>`;
  const badge=$('#taskBadge'); if(running){badge.textContent=`${running} running`; badge.classList.remove('hidden');}else badge.classList.add('hidden');
  $('#dashTasks').innerHTML = taskList.length? taskList.map(t=>taskCardHtml(t,true)).join('') : `<div class="empty-state"><div class="empty-icon">⚡</div><h3>No tasks yet</h3><p>Create your first orchestrated task — agents will plan, code and hand off automatically.</p><button class="btn primary" onclick="document.querySelector('[data-view=tasks]').click()">Create a task</button></div>`;
  bindTaskCards($('#dashTasks'));
  $('#dashProviders').innerHTML = accounts.length? accounts.slice(0,6).map(a=>`
    <div class="list-row"><div class="grow"><strong>${esc(a.label||a.provider)}</strong><div class="muted" style="font-size:.82rem">${esc(a.provider)} · ${esc(a.default_model||'no default model')} · ${esc(a.key_masked||'built-in')}</div></div>
    <span class="tag ${a.status==='connected'?'ok':a.status==='error'?'err':'warn'}">${esc(a.status)}</span>
    <span class="tag">priority ${a.priority}</span>${a.enabled?'':'<span class="tag err">disabled</span>'}</div>`).join('')
    : `<div class="empty-state"><p>No providers yet. The built-in provider is being prepared…</p></div>`;
}

// ---------- Chat ----------
async function loadChatAccounts(){
  try{
    const data=await api('/api/providers'); state.accounts=data.accounts;
    const sel=$('#chatAccount');
    sel.innerHTML=state.accounts.filter(a=>a.enabled).map(a=>`<option value="${a.id}">${esc(a.label||a.provider)} · ${esc(a.provider)}</option>`).join('')||'<option value="">No providers — add one in Providers</option>';
    if(state.activeConv?.account_id) sel.value=state.activeConv.account_id;
    await loadChatModels();
  }catch(e){ toast(e.message,'err'); }
}
async function loadChatModels(){
  const id=$('#chatAccount').value; const sel=$('#chatModel');
  if(!id){ sel.innerHTML='<option value="">—</option>'; return; }
  sel.innerHTML='<option value="">Loading models…</option>';
  try{
    const data=await api(`/api/providers/${id}/models`);
    const acct=state.accounts.find(a=>a.id==id);
    sel.innerHTML=data.models.map(m=>`<option value="${esc(m.id)}">${esc(m.name||m.id)}</option>`).join('')||'<option value="">No models returned</option>';
    const preferred=state.activeConv?.model||acct?.default_model;
    if(preferred && [...sel.options].some(o=>o.value===preferred)) sel.value=preferred;
    if(acct?.default_model && !sel.value) sel.value=acct.default_model;
  }catch(e){ sel.innerHTML=`<option value="">${esc(e.message.slice(0,60))}</option>`; }
}
$('#chatAccount').addEventListener('change',loadChatModels);

async function loadConversations(){
  const q=($('#convSearch').value||'').trim().toLowerCase();
  try{
    const data=await api('/api/conversations?limit=100');
    state.conversations=data.conversations.filter(c=>!q||c.title.toLowerCase().includes(q));
    $('#convList').innerHTML=state.conversations.length? state.conversations.map(c=>`
      <button type="button" class="conv-item ${state.activeConv?.id===c.id?'active':''}" data-conv="${c.id}"><strong>${esc(c.title)}</strong><span>${esc(c.provider||'')} ${esc(c.model||'')} · ${fmtDate(c.updated_at)}</span></button>`).join('')
      : `<div class="empty-state"><p>No conversations yet.</p></div>`;
    $$('#convList .conv-item').forEach(b=>b.onclick=()=>openConversation(+b.dataset.conv));
    if(!state.activeConv && state.conversations.length) await openConversation(state.conversations[0].id);
  }catch(e){ toast(e.message,'err'); }
}
const debouncedConvSearch=debounce(()=>loadConversations(),300);
$('#convSearch').addEventListener('input',debouncedConvSearch);

async function openConversation(id){
  try{
    const data=await api(`/api/conversations/${id}`);
    state.activeConv=data.conversation;
    renderMessages(data.messages);
    $('#chatExportBtn').href=`/api/conversations/${id}/export`;
    await loadConversationsActiveOnly();
    // reflect selection
    $$('#convList .conv-item').forEach(b=>b.classList.toggle('active',+b.dataset.conv===id));
    if(state.activeConv.account_id){ $('#chatAccount').value=state.activeConv.account_id; await loadChatModels(); }
    if(state.activeConv.model) $('#chatModel').value=state.activeConv.model;
    $('#chatTemp').value=state.activeConv.temperature??0.7;
    $('#chatMaxTokens').value=state.activeConv.max_tokens||4096;
  }catch(e){ toast(e.message,'err'); }
}
async function loadConversationsActiveOnly(){ /* list already rendered; keep active highlight */ }
function renderMessages(messages){
  const box=$('#chatMessages');
  if(!messages.length){ box.innerHTML=`<div class="empty-state"><div class="empty-icon">💬</div><h3>New conversation</h3><p>Send a message below. Switching models mid-chat keeps full context.</p></div>`; return; }
  box.innerHTML=messages.map(m=>{
    if(m.role==='assistant'&&m.error) return `<div class="msg error">${esc(m.error)}<span class="meta">failed</span></div>`;
    const meta=[m.provider,m.model].filter(Boolean).join(' · ');
    return `<div class="msg ${esc(m.role)}">${renderMarkdownLite(m.content)}${meta?`<span class="meta">${esc(meta)}</span>`:''}</div>`;
  }).join('');
  box.scrollTop=box.scrollHeight;
}
$('#newConvBtn').onclick=async()=>{
  try{
    const data=await api('/api/conversations',{method:'POST',body:{title:'New conversation',provider:state.accounts.find(a=>a.id==$('#chatAccount').value)?.provider||'',model:$('#chatModel').value||'',accountId:+$('#chatAccount').value||null}});
    state.activeConv=data.conversation; renderMessages([]); await loadConversations(); toast('New conversation created','ok');
  }catch(e){ toast(e.message,'err'); }
};
$('#chatBranchBtn').onclick=async()=>{
  if(!state.activeConv) return toast('Open a conversation first','err');
  try{ const d=await api(`/api/conversations/${state.activeConv.id}/branch`,{method:'POST',body:{}}); state.activeConv=d.conversation; await loadConversations(); await openConversation(d.conversation.id); toast('Branched conversation','ok'); }catch(e){toast(e.message,'err')}
};
$('#chatDeleteBtn').onclick=async()=>{
  if(!state.activeConv) return;
  if(!confirm('Delete this conversation?')) return;
  try{ await api(`/api/conversations/${state.activeConv.id}`,{method:'DELETE'}); state.activeConv=null; renderMessages([]); await loadConversations(); toast('Conversation deleted','ok'); }catch(e){toast(e.message,'err')}
};
$('#chatFile').addEventListener('change',async(e)=>{
  const f=e.target.files[0]; if(!f) return;
  if(f.size>2*1024*1024){ toast('File too large (max 2 MB text)','err'); return; }
  state.attachText=await f.text();
  $('#chatAttachHint').textContent=`Attached: ${f.name} (${f.size} bytes) — will be included with your next message.`;
});
$('#chatForm').addEventListener('submit',async(e)=>{
  e.preventDefault();
  const input=$('#chatInput'); const content=input.value.trim();
  if(!content) return;
  if(!state.activeConv){ $('#newConvBtn').click(); await new Promise(r=>setTimeout(r,300)); if(!state.activeConv) return toast('Could not create conversation','err'); }
  $('#chatError').classList.add('hidden');
  const btn=$('#chatSendBtn'); btn.disabled=true; btn.textContent='Thinking…';
  // optimistic UI
  const box=$('#chatMessages'); const tmp=document.createElement('div'); tmp.className='msg user'; tmp.textContent=content; box.appendChild(tmp);
  const thinking=document.createElement('div'); thinking.className='msg assistant'; thinking.textContent='Thinking…'; box.appendChild(thinking); box.scrollTop=box.scrollHeight;
  try{
    const attachments=state.attachText?[{name:'attachment.txt',text:state.attachText}]:[];
    const data=await api('/api/chat',{method:'POST',body:{
      conversationId:state.activeConv.id, content, attachments,
      accountId:+$('#chatAccount').value||undefined, provider:state.accounts.find(a=>a.id==$('#chatAccount').value)?.provider,
      model:$('#chatModel').value||undefined, temperature:+$('#chatTemp').value, maxTokens:+$('#chatMaxTokens').value
    }});
    input.value=''; state.attachText=''; $('#chatAttachHint').textContent=''; $('#chatFile').value='';
    if(data.attempts?.length) toast(`Answered by ${data.provider} after failover from: ${data.attempts.map(a=>a.provider).join(', ')}`,'ok');
    await openConversation(state.activeConv.id);
    loadConversations();
  }catch(err){
    thinking.remove(); tmp.remove();
    const b=$('#chatError'); b.textContent=err.message; b.classList.remove('hidden');
    // reload to show persisted user message + error row
    try{ await openConversation(state.activeConv.id); }catch{}
  }finally{ btn.disabled=false; btn.textContent='Send'; }
});

// ---------- Providers ----------
function updateProviderFormHints(){
  const id=$('#provType').value; const p=state.meta?.providers.find(x=>x.id===id);
  const hint=$('#provKeyHint');
  if(!p){hint.textContent='';return;}
  hint.textContent = p.keyless? `${p.docs} This provider needs no key — the server supplies it.` : p.docs;
  $('#provBaseUrl').placeholder=p.id==='custom'?'https://your-endpoint.example.com/v1':(p.baseUrl||'');
  if(p.defaultModel && !$('#provModel').value) $('#provModel').placeholder=p.defaultModel;
}
$('#provType').addEventListener('change',updateProviderFormHints);

async function loadProviders(){
  try{
    const data=await api('/api/providers'); state.accounts=data.accounts;
    $('#providerList').innerHTML = state.accounts.length? state.accounts.map(a=>`
      <div class="list-row">
        <div class="grow"><strong>${esc(a.label||a.provider)}</strong>
        <div class="muted" style="font-size:.82rem">${esc(a.provider)} · key ${esc(a.key_masked||'—')} · model ${esc(a.default_model||'—')}${a.base_url?` · ${esc(a.base_url)}`:''}</div>
        ${a.last_error?`<div style="color:var(--danger);font-size:.8rem">${esc(a.last_error)}</div>`:''}</div>
        <span class="tag ${a.status==='connected'?'ok':a.status==='error'?'err':'warn'}">${esc(a.status)}</span>
        <span class="tag">priority ${a.priority}</span>
        <button class="btn small" data-rename-prov="${a.id}" data-label="${esc(a.label||'')}" type="button">✏️ Rename</button>
        <button class="btn small" data-test-prov="${a.id}" type="button">Test</button>
        <button class="btn small" data-models-prov="${a.id}" type="button">Models</button>
        <button class="btn small" data-toggle-prov="${a.id}" data-enabled="${a.enabled?1:0}" type="button">${a.enabled?'Disable':'Enable'}</button>
        <button class="btn small danger" data-del-prov="${a.id}" type="button">Delete</button>
      </div>`).join('')
    : `<div class="empty-state"><p>No accounts yet. Add one below — or the built-in provider will appear here automatically.</p></div>`;
    $$('[data-rename-prov]').forEach(b=>b.onclick=async()=>{
      const name=prompt('Key ka naya naam do (Name):', b.dataset.label||'');
      if(name===null) return;
      const trimmed=name.trim();
      if(!trimmed) return toast('Naam khaali nahi ho sakta','err');
      try{ await api(`/api/providers/${b.dataset.renameProv}`,{method:'PATCH',body:{label:trimmed}}); toast(`Naam badal diya gaya: "${trimmed}"`,'ok'); loadProviders(); loadChatAccounts(); }
      catch(e){ toast(e.message,'err'); }
    });
    $$('[data-test-prov]').forEach(b=>b.onclick=async()=>{ b.disabled=true; b.textContent='Testing…'; try{ const r=await api(`/api/providers/${b.dataset.testProv}/test`,{method:'POST',body:{}}); toast(`Connected — ${r.modelCount} models available`,'ok'); }catch(e){ toast(e.message,'err'); } finally{ loadProviders(); loadChatAccounts(); } });
    $$('[data-models-prov]').forEach(b=>b.onclick=async()=>{ try{ const r=await api(`/api/providers/${b.dataset.modelsProv}/models`); toast(r.models.length?`Models: ${r.models.slice(0,8).map(m=>m.id).join(', ')}${r.models.length>8?'…':''}`:'Provider returned no models','ok'); }catch(e){toast(e.message,'err')} });
    $$('[data-toggle-prov]').forEach(b=>b.onclick=async()=>{ try{ await api(`/api/providers/${b.dataset.toggleProv}`,{method:'PATCH',body:{enabled:b.dataset.enabled==='0'}}); loadProviders(); }catch(e){toast(e.message,'err')} });
    $$('[data-del-prov]').forEach(b=>b.onclick=async()=>{ if(!confirm('Delete this provider account? Stored key will be removed.'))return; try{ await api(`/api/providers/${b.dataset.delProv}`,{method:'DELETE'}); loadProviders(); loadChatAccounts(); toast('Account deleted','ok'); }catch(e){toast(e.message,'err')} });
  }catch(e){ $('#providerList').innerHTML=`<div class="error-box">${esc(e.message)}</div>`; }
}
$('#providerForm').addEventListener('submit',async(e)=>{
  e.preventDefault(); $('#providerFormError').classList.add('hidden'); const okLine=$('#providerFormOk'); if(okLine) okLine.textContent='';
  const providerName=state.meta?.providers.find(x=>x.id===$('#provType').value)?.name||$('#provType').value;
  const name=$('#provLabel').value.trim()||providerName; // naam na diya ho to provider ka naam auto
  const body={provider:$('#provType').value,label:name,apiKey:$('#provKey').value.trim(),baseUrl:$('#provBaseUrl').value.trim(),defaultModel:$('#provModel').value.trim(),priority:+$('#provPriority').value,enabled:$('#provEnabled').checked};
  const submitBtn=$('#providerForm button[type=submit]'); if(submitBtn){submitBtn.disabled=true; submitBtn.textContent='Saving…';}
  try{
    const created=await api('/api/providers',{method:'POST',body});
    const newId=created.account?.id;
    $('#provKey').value=''; $('#provLabel').value='';
    if($('#provTestAfterAdd')?.checked && newId){
      try{
        const t=await api(`/api/providers/${newId}/test`,{method:'POST',body:{}});
        toast(`✅ "${name}" add ho gayi aur connection test PASS (${t.modelCount} models mile)`,'ok');
        if(okLine) okLine.textContent=`✅ "${name}" (${providerName}) add ho gayi — test PASS, ${t.modelCount} models available.`;
      }catch(testErr){
        toast(`Key "${name}" save ho gayi, lekin test fail: ${testErr.message}`,'err');
        if(okLine) okLine.textContent=`Key "${name}" save ho gayi hai. Test fail hua: ${testErr.message} — key dobara check karke Rename/Edit se theek kar sakte ho.`;
      }
    }else{
      toast(`✅ API key "${name}" add ho gayi (server par encrypted)`,'ok');
      if(okLine) okLine.textContent=`✅ "${name}" (${providerName}) add ho gayi. Upar list me Test button se kabhi bhi check kar sakte ho.`;
    }
    loadProviders(); loadChatAccounts();
  }
  catch(err){ const b=$('#providerFormError'); b.textContent=err.message; b.classList.remove('hidden'); }
  finally{ if(submitBtn){submitBtn.disabled=false; submitBtn.textContent='➕ Add API key';} }
});
$('#provTestDraftBtn').onclick=()=>{
  // Same named flow: naam + key save honge, phir auto-test chalega (checkbox on rahe to).
  const t=$('#provTestAfterAdd'); if(t) t.checked=true;
  $('#providerForm').requestSubmit();
};
async function loadUsage(){
  try{
    const u=await api('/api/usage');
    $('#usageBox').innerHTML=`
      <div class="kv"><div><b>Tokens in</b><span>${(u.totals.tin||0).toLocaleString()}</span></div><div><b>Tokens out</b><span>${(u.totals.tout||0).toLocaleString()}</span></div><div><b>Est. cost</b><span>${money(u.totals.cost)}</span></div><div><b>Calls</b><span>${u.totals.calls||0}</span></div></div>
      ${u.byProvider.length? u.byProvider.map(r=>`<div class="list-row"><div class="grow"><strong>${esc(r.provider)}</strong> <span class="muted">${esc(r.model||'')}</span></div><span class="tag">${(r.tin+r.tout).toLocaleString()} tokens</span><span class="tag ok">${money(r.cost)}</span></div>`).join(''):'<p class="muted pad">No usage yet. Send a chat message or run a task.</p>'}`;
  }catch(e){ $('#usageBox').innerHTML=`<div class="error-box">${esc(e.message)}</div>`; }
}
$('#refreshUsageBtn').onclick=loadUsage;

// ---------- Tasks ----------
function fillTaskProviders(){
  const sel=$('#taskProvider'); if(!sel) return;
  const cur=sel.value;
  sel.innerHTML='<option value="">Auto (by priority)</option>'+(state.meta?.providers||[]).map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  sel.value=cur;
}
function statusTag(s){ const map={running:'run',completed:'ok',failed:'err',paused:'warn',cancelled:'err',pending:'warn'}; return `<span class="tag ${map[s]||''}">${esc(s)}</span>`; }
function taskCardHtml(t, compact=false){
  const st=t.state||{};
  const total=st.steps?.length||0, done=st.completed?.length||0;
  return `<article class="task-card" data-task-card="${t.id}" tabindex="0">
    <div class="row gap wrap"><h4 class="grow">${esc(t.title)}</h4>${statusTag(t.status)}
    <span class="tag">${esc(t.assigned_provider||'—')}${t.assigned_model?` / ${esc(t.assigned_model)}`:''}</span>
    <span class="tag">handoffs ${st.handoffs||0}</span><span class="tag">${money(st.cost_usd||0)}</span></div>
    <div class="progress"><div class="progress-bar" style="width:${t.progress||0}%"></div></div>
    <div class="muted" style="font-size:.85rem">${done}/${total} steps · ${t.progress||0}%${st.pause_reason?` · Paused: ${esc(st.pause_reason)}`:''}</div>
    ${compact?'':`<ol class="step-list">${(st.steps||[]).map(s=>`<li class="${(st.completed||[]).includes(s.title)?'done':''}">${esc(s.title)}</li>`).join('')||'<li>No plan yet — run the task to let the Planner Agent break it down.</li>'}</ol>`}
  </article>`;
}
function bindTaskCards(root){
  $$('[data-task-card]',root).forEach(el=>{
    el.onclick=()=>openTask(+el.dataset.taskCard);
    el.onkeydown=(e)=>{if(e.key==='Enter')openTask(+el.dataset.taskCard)};
  });
}
async function loadTasks(){
  try{
    const data=await api('/api/tasks?limit=50'); state.tasks=data.tasks;
    $('#taskList').innerHTML=data.tasks.length? data.tasks.map(t=>taskCardHtml(t)).join('') : `<article class="card"><div class="empty-state"><div class="empty-icon">⚡</div><h3>No tasks yet</h3><p>Describe a goal above. The platform will plan it, execute step-by-step, checkpoint after every step, and automatically hand off to another AI if one hits its limit.</p></div></article>`;
    bindTaskCards($('#taskList'));
    const running=data.tasks.filter(t=>t.status==='running').length;
    const badge=$('#taskBadge'); if(running){badge.textContent=`${running} running`;badge.classList.remove('hidden');}else badge.classList.add('hidden');
    if(state.currentTaskId && running===0){ clearInterval(state.taskTimer); state.taskTimer=null; }
    if(running>0 && !state.taskTimer){ state.taskTimer=setInterval(()=>{ if(state.view==='tasks'){loadTasks(); if(state.currentTaskId) openTask(state.currentTaskId,true);} if(state.view==='dashboard') loadDashboard(); },4000); }
  }catch(e){ $('#taskList').innerHTML=`<div class="error-box">${esc(e.message)}</div>`; }
}
$('#taskForm').addEventListener('submit',async(e)=>{
  e.preventDefault();
  const title=$('#taskTitle').value.trim(); if(!title) return;
  try{
    const created=await api('/api/tasks',{method:'POST',body:{title,objective:title,instructions:$('#taskInstructions').value.trim(),projectId:+$('#taskProject').value||null,config:{maxCostUsd:+$('#taskMaxCost').value,maxTokens:+$('#taskMaxTokens').value,maxHandoffs:+$('#taskMaxHandoffs').value,allowFailover:$('#taskFailover').checked,preferredProvider:$('#taskProvider').value}}});
    toast('Task created — starting agents…','ok');
    await api(`/api/tasks/${created.task.id}/run`,{method:'POST',body:{}});
    state.currentTaskId=created.task.id;
    await loadTasks(); await openTask(created.task.id);
    if(!state.taskTimer) state.taskTimer=setInterval(()=>{ if(state.view==='tasks'){loadTasks(); if(state.currentTaskId) openTask(state.currentTaskId,true);} },4000);
  }catch(err){ toast(err.message,'err'); }
});
async function openTask(id, silent=false){
  state.currentTaskId=id;
  try{
    const d=await api(`/api/tasks/${id}`); const t=d.task; const st=t.state||{};
    $('#taskDetailCard').classList.remove('hidden');
    $('#taskDetailTitle').textContent=t.title;
    $('#taskDetail').innerHTML=`
      <div class="row gap wrap">${statusTag(t.status)}<span class="tag">${esc(t.assigned_provider||'no provider yet')}${t.assigned_model?` / ${esc(t.assigned_model)}`:''}</span><span class="tag">progress ${t.progress||0}%</span></div>
      <div class="progress"><div class="progress-bar" style="width:${t.progress||0}%"></div></div>
      <div class="kv">
        <div><b>Completed steps</b><span>${(st.completed||[]).length} / ${(st.steps||[]).length}</span></div>
        <div><b>Handoffs</b><span>${st.handoffs||0}</span></div>
        <div><b>Tokens used</b><span>${(st.tokens_used||0).toLocaleString()}</span></div>
        <div><b>Est. cost</b><span>${money(st.cost_usd||0)}</span></div>
        <div><b>Files changed</b><span>${esc((st.files_changed||[]).join(', ')||'none')}</span></div>
        <div><b>Phase</b><span>${esc(st.phase||'—')}</span></div>
      </div>
      ${st.pause_reason?`<div class="error-box">Paused safely: ${esc(st.pause_reason)}</div>`:''}
      <h4>Steps</h4><ol class="step-list">${(st.steps||[]).map(s=>`<li class="${(st.completed||[]).includes(s.title)?'done':''}"><strong>${esc(s.title)}</strong>${s.detail?` — ${esc(s.detail)}`:''}</li>`).join('')||'<li>Plan not created yet.</li>'}</ol>
      <h4>Handoff history</h4>
      ${d.handoffs.length? d.handoffs.slice().reverse().map(h=>`<div class="list-row"><div class="grow"><strong>${esc(h.from_provider||'?')} → ${esc(h.to_provider||'(none yet)')}</strong><div class="muted" style="font-size:.82rem">${esc(h.reason||'')} · ${fmtDate(h.created_at)}</div><div style="font-size:.85rem">${esc((h.summary||'').slice(0,400))}</div></div></div>`).join(''):'<p class="muted">No handoffs yet. If an AI hits a limit, its handoff will appear here automatically.</p>'}
      <h4>Agent runs</h4>
      ${d.runs.length? d.runs.slice().reverse().slice(0,15).map(r=>`<div class="list-row"><div class="grow"><strong>${esc(r.agent_role)}</strong> <span class="muted">${esc(r.provider||'')} / ${esc(r.model||'')}</span><div style="font-size:.84rem">${esc((r.detail||'').slice(0,300))}</div></div>${statusTag(r.status)}</div>`).join(''):'<p class="muted">No runs yet.</p>'}
      <h4>Latest checkpoints</h4>
      <pre class="dump">${esc((d.checkpoints||[]).slice(0,5).map(c=>`#${c.seq} [${c.reason}] ${c.summary}`).join('\n\n')||'No checkpoints yet.')}</pre>
      ${(st.discoveries||[]).length?`<h4>Key discoveries</h4><ul class="step-list">${st.discoveries.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
      ${(st.errors||[]).length?`<h4>Errors encountered</h4><pre class="dump">${esc(st.errors.map(e=>`${e.at} ${e.provider}/${e.model}: ${e.error} — ${e.detail}`).join('\n'))}</pre>`:''}`;
    $('#taskDetailCard').scrollIntoView({behavior:'smooth',block:'nearest'});
  }catch(e){ if(!silent) toast(e.message,'err'); }
}
$('#taskResumeBtn').onclick=async()=>{ if(!state.currentTaskId)return; try{ await api(`/api/tasks/${state.currentTaskId}/run`,{method:'POST',body:{}}); toast('Task resumed from checkpoint','ok'); loadTasks(); openTask(state.currentTaskId); }catch(e){toast(e.message,'err')} };
$('#taskCancelBtn').onclick=async()=>{ if(!state.currentTaskId)return; try{ await api(`/api/tasks/${state.currentTaskId}/cancel`,{method:'POST',body:{}}); toast('Cancel requested','ok'); loadTasks(); openTask(state.currentTaskId); }catch(e){toast(e.message,'err')} };
$('#taskCloseDetail').onclick=()=>$('#taskDetailCard').classList.add('hidden');

// ---------- Projects / Workspace ----------
async function loadProjects(){
  try{
    const d=await api('/api/projects?limit=100'); state.projects=d.projects;
    const opts=d.projects.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');
    $('#wsProject').innerHTML=opts||'<option value="">No projects</option>';
    if(d.projects.length && !$('#wsProject').value) $('#wsProject').value=d.projects[0].id;
    await loadWsFiles();
    loadProjectsInto('#taskProject'); loadProjectsInto('#ghProject');
  }catch(e){ toast(e.message,'err'); }
}
function loadProjectsInto(sel){
  const el=$(sel); if(!el) return; const cur=el.value;
  el.innerHTML='<option value="">— No project —</option>'+state.projects.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('');
  if([...el.options].some(o=>o.value===cur)) el.value=cur;
}
async function loadWsFiles(){
  const pid=$('#wsProject').value; const box=$('#wsFileList');
  if(!pid){ box.innerHTML='<p class="muted pad">Create a project to get started.</p>'; return; }
  try{
    const d=await api(`/api/projects/${pid}`);
    $('#wsDownloadBtn').href=`/api/projects/${pid}/download`;
    box.innerHTML=d.files.length? d.files.map(f=>`<button type="button" class="ws-file" data-ws-file="${esc(f.path)}">📄 ${esc(f.path)} <span class="muted">(${f.size} B)</span></button>`).join('') : '<p class="muted pad">No files yet. Agent tasks assigned to this project will write files here.</p>';
    $$('#wsFileList .ws-file').forEach(b=>b.onclick=()=>openWsFile(b.dataset.wsFile));
  }catch(e){ box.innerHTML=`<div class="error-box">${esc(e.message)}</div>`; }
}
async function openWsFile(path){
  const pid=$('#wsProject').value; if(!pid) return;
  try{
    const d=await api(`/api/projects/${pid}/files?path=${encodeURIComponent(path)}`);
    $('#wsFilePath').value=d.file.path; $('#wsEditor').value=d.file.content;
    $$('#wsFileList .ws-file').forEach(b=>b.classList.toggle('active',b.dataset.wsFile===path));
  }catch(e){ toast(e.message,'err'); }
}
$('#wsProject').addEventListener('change',loadWsFiles);
$('#wsNewProjectBtn').onclick=async()=>{
  const name=prompt('Project name:'); if(!name) return;
  try{ const d=await api('/api/projects',{method:'POST',body:{name}}); await loadProjects(); $('#wsProject').value=d.project.id; await loadWsFiles(); toast('Project created','ok'); }catch(e){toast(e.message,'err')}
};
$('#wsNewFileBtn').onclick=()=>{ const p=prompt('File path (e.g. src/app.js):','src/main.js'); if(!p)return; $('#wsFilePath').value=p; $('#wsEditor').value=''; $('#wsEditor').focus(); };
$('#wsSaveBtn').onclick=async()=>{
  const pid=$('#wsProject').value, path=$('#wsFilePath').value.trim();
  if(!pid) return toast('Select or create a project first','err');
  if(!path) return toast('Enter a file path','err');
  try{ await api(`/api/projects/${pid}/files`,{method:'PUT',body:{path,content:$('#wsEditor').value}}); toast(`Saved ${path}`,'ok'); loadWsFiles(); }catch(e){toast(e.message,'err')}
};
$('#wsDeleteFileBtn').onclick=async()=>{
  const pid=$('#wsProject').value, path=$('#wsFilePath').value.trim();
  if(!pid||!path) return;
  if(!confirm(`Delete ${path}?`)) return;
  try{ await api(`/api/projects/${pid}/files`,{method:'DELETE',body:{path}}); $('#wsEditor').value=''; loadWsFiles(); toast('File deleted','ok'); }catch(e){toast(e.message,'err')}
};
$('#wsCheckBtn').onclick=async()=>{
  try{
    const path=$('#wsFilePath').value; const lang=path.split('.').pop()?.toLowerCase()||'';
    const d=await api('/api/workspace/check',{method:'POST',body:{code:$('#wsEditor').value,language:lang}});
    $('#wsCheckOut').innerHTML = d.issues.length? d.issues.map(i=>`<div class="issue">${i.level==='error'?'⛔':i.level==='warn'?'⚠️':'ℹ️'} Line ${i.line||'—'}: ${esc(i.message)}</div>`).join('') : '<div class="issue">✅ No issues found by static checks.</div>';
  }catch(e){ toast(e.message,'err'); }
};

// ---------- Connectors ----------
function updateConnectorHints(){
  const id=$('#connService').value; const c=state.meta?.connectors.find(x=>x.id===id);
  if(!c) return;
  $('#connHint').textContent=`${c.docs||''} ${c.implemented?'Fully implemented.':'Status: '+ (c.note||'planned')}`;
}
$('#connService').addEventListener('change',updateConnectorHints);
const debouncedConnSearch=debounce(()=>renderConnectorGrid(),250);
$('#connectorSearch').addEventListener('input',debouncedConnSearch);
function renderConnectorGrid(){
  const q=($('#connectorSearch').value||'').toLowerCase();
  const list=(state.meta?.connectors||[]).filter(c=>!q||c.name.toLowerCase().includes(q)||c.category.toLowerCase().includes(q));
  $('#connectorGrid').innerHTML=list.map(c=>`
    <div class="connector-card"><div class="connector-icon">${esc(c.icon||'🔌')}</div><h4>${esc(c.name)}</h4>
    <p>${esc(c.category)} · ${c.implemented?'<strong style="color:var(--ok)">Fully implemented</strong>':esc(c.note||'Planned')}</p>
    <button class="btn small ${c.implemented?'primary':''}" type="button" data-use-conn="${esc(c.id)}">${c.implemented?'Connect':'Use connector form'}</button></div>`).join('')||'<p class="muted pad">No services match.</p>';
  $$('[data-use-conn]').forEach(b=>b.onclick=()=>{ $('#connService').value=b.dataset.useConn; updateConnectorHints(); $('#connToken').focus(); });
}
async function loadConnectors(){
  renderConnectorGrid();
  try{
    const d=await api('/api/connectors'); state.connectors=d.connectors;
    $('#connectorList').innerHTML=d.connectors.length? d.connectors.map(c=>`
      <div class="list-row"><div class="grow"><strong>${esc(c.label||c.service)}</strong>
      <div class="muted" style="font-size:.82rem">${esc(c.service)} · ${esc(c.mode)} · credentials ${c.has_credentials?'stored 🔒':'missing'}${c.last_error?` · <span style="color:var(--danger)">${esc(c.last_error)}</span>`:''}</div></div>
      <span class="tag ${c.status==='connected'?'ok':c.status==='error'?'err':'warn'}">${esc(c.status)}</span>
      <button class="btn small" data-test-conn="${c.id}" type="button">Test connection</button>
      <button class="btn small danger" data-del-conn="${c.id}" type="button">Disconnect</button></div>`).join('')
    : `<div class="empty-state"><p>No connections yet. Connect GitHub above to push code and open PRs from agent tasks.</p></div>`;
    $$('[data-test-conn]').forEach(b=>b.onclick=async()=>{ b.disabled=true; b.textContent='Testing…'; try{ const r=await api(`/api/connectors/${b.dataset.testConn}/test`,{method:'POST',body:{}}); toast('Connection verified live ✓','ok'); }catch(e){ toast(e.message,'err'); } finally{ loadConnectors(); } });
    $$('[data-del-conn]').forEach(b=>b.onclick=async()=>{ if(!confirm('Disconnect this service? Its stored token will be deleted.'))return; try{ await api(`/api/connectors/${b.dataset.delConn}`,{method:'DELETE'}); loadConnectors(); toast('Disconnected','ok'); }catch(e){toast(e.message,'err')} });
  }catch(e){ $('#connectorList').innerHTML=`<div class="error-box">${esc(e.message)}</div>`; }
}
$('#connectorForm').addEventListener('submit',async(e)=>{
  e.preventDefault();
  try{
    await api('/api/connectors',{method:'POST',body:{service:$('#connService').value,label:$('#connLabel').value.trim(),token:$('#connToken').value.trim(),scopes:$('#connScopes').value.trim(),mode:$('#connMode').value}});
    $('#connToken').value=''; toast('Connector saved (token encrypted). Hit “Test connection” to verify live.','ok'); loadConnectors();
  }catch(err){ toast(err.message,'err'); }
});

// ---------- GitHub ----------
function ghOut(html){ $('#ghOut').innerHTML=html; }
function ghPre(obj){ ghOut(`<pre>${esc(JSON.stringify(obj,null,2))}</pre>`); }
$('#ghLoadBtn').onclick=async()=>{
  try{
    const d=await api('/api/github/repos');
    $('#ghRepo').innerHTML=d.repos.length? d.repos.map(r=>`<option value="${esc(r.full_name)}">${esc(r.full_name)}${r.private?' 🔒':''}</option>`).join('') : '<option value="">No repositories accessible</option>';
    toast(`Loaded ${d.repos.length} repositories`,'ok');
  }catch(e){ toast(e.message,'err'); }
};
const ghRepo=()=>$('#ghRepo').value;
$('#ghTreeBtn').onclick=async()=>{ if(!ghRepo())return toast('Load repos first','err'); try{ const d=await api(`/api/github/tree?repo=${encodeURIComponent(ghRepo())}`); ghOut(d.files.map(f=>`<div class="gh-row">📄 <span class="mono">${esc(f.path)}</span><span class="tag">${f.size} B</span><button class="btn small" data-gh-file="${esc(f.path)}" type="button">View</button></div>`).join('')||'<p class="pad muted">Empty tree.</p>'); $$('[data-gh-file]').forEach(b=>b.onclick=async()=>{ try{ const f=await api(`/api/github/file?repo=${encodeURIComponent(ghRepo())}&path=${encodeURIComponent(b.dataset.ghFile)}`); ghPre({path:f.file.path,content:f.file.content}); }catch(e){toast(e.message,'err')} }); }catch(e){toast(e.message,'err')} };
$('#ghIssuesBtn').onclick=async()=>{ if(!ghRepo())return toast('Load repos first','err'); try{ const d=await api(`/api/github/issues?repo=${encodeURIComponent(ghRepo())}`); ghOut(d.issues.map(i=>`<div class="gh-row"><span class="tag">#${i.number}</span><span class="grow">${esc(i.title)}</span>${i.pull_request?'<span class="tag">PR</span>':''}<a class="btn small" href="${esc(i.html_url)}" target="_blank" rel="noopener">Open</a></div>`).join('')||'<p class="pad muted">No open issues.</p>'); }catch(e){toast(e.message,'err')} };
$('#ghCommitsBtn').onclick=async()=>{ if(!ghRepo())return toast('Load repos first','err'); try{ const d=await api(`/api/github/commits?repo=${encodeURIComponent(ghRepo())}`); ghOut(d.commits.map(c=>`<div class="gh-row"><span class="tag mono">${esc(c.sha)}</span><span class="grow">${esc(c.message)}</span><span class="muted">${esc(c.author||'')} · ${fmtDate(c.date)}</span></div>`).join('')||'<p class="pad muted">No commits.</p>'); }catch(e){toast(e.message,'err')} };
$('#ghActionsBtn').onclick=async()=>{ if(!ghRepo())return toast('Load repos first','err'); try{ const d=await api(`/api/github/actions?repo=${encodeURIComponent(ghRepo())}`); ghOut(d.runs.map(r=>`<div class="gh-row"><span class="grow"><strong>${esc(r.name)}</strong> <span class="muted">${esc(r.head_branch||'')}</span></span><span class="tag ${r.conclusion==='success'?'ok':r.conclusion?'err':'run'}">${esc(r.conclusion||r.status)}</span><a class="btn small" href="${esc(r.html_url)}" target="_blank" rel="noopener">Logs</a>${r.conclusion==='failure'?`<button class="btn small" data-gh-rerun="${r.id}" type="button">Re-run</button>`:''}</div>`).join('')||'<p class="pad muted">No workflow runs.</p>'); $$('[data-gh-rerun]').forEach(b=>b.onclick=async()=>{ try{ await api('/api/github/push',{method:'POST',body:{}}).catch(()=>{}); toast('Re-run is available via GitHub UI/API with workflow scope — see run logs link.','ok'); }catch(e){toast(e.message,'err')} }); }catch(e){toast(e.message,'err')} };
$('#ghPushForm').addEventListener('submit',async(e)=>{
  e.preventDefault(); $('#ghPushError').classList.add('hidden');
  try{
    if(!ghRepo()) return toast('Load and select a repository first','err');
    const pid=$('#ghProject').value; if(!pid) return toast('Select a project','err');
    const filesData=await api(`/api/projects/${pid}/files`);
    const files=filesData.files.map(f=>({path:f.path,content:f.content}));
    if(!files.length) return toast('Project has no files to push','err');
    const d=await api('/api/github/push',{method:'POST',body:{repo:ghRepo(),branch:$('#ghBranch').value.trim(),fromBranch:$('#ghBase').value.trim()||'main',files,prTitle:$('#ghPrTitle').value.trim(),prBody:$('#ghPrBody').value.trim(),approve:$('#ghApprove').checked}});
    toast(d.pull_request?`Pushed ${d.pushed} file(s). PR #${d.pull_request.number} opened.`:`Pushed ${d.pushed} file(s).`,'ok');
    ghPre(d);
  }catch(err){ const b=$('#ghPushError'); b.textContent=err.message; b.classList.remove('hidden'); }
});

// ---------- Updates ----------
let pendingUpdate=null;
async function loadUpdates(){
  try{
    const d=await api('/api/updates'); state.releases=d.releases;
    $('#versionBadge').textContent='v'+d.current_version;
    const latest=d.latest;
    $('#updateBox').innerHTML=`
      <div class="kv"><div><b>Current version</b><span>v${esc(d.current_version)}</span></div><div><b>Latest release</b><span>${latest?('v'+esc(latest.version)):'—'}</span></div><div><b>Status</b><span>${d.update_available?'Update available':'Up to date'}</span></div></div>
      ${latest&&d.update_available?`<div class="error-box" style="background:rgba(109,124,255,.12);border-color:var(--brand);color:var(--text)"><strong>Version ${esc(latest.version)} is available${latest.mandatory?' — mandatory security update':''}.</strong><div style="margin-top:6px;color:var(--muted)">${esc(latest.notes||'')}</div></div>
      <div class="row gap"><button class="btn primary" id="updNowBtn" type="button">Download &amp; Update</button><button class="btn" id="updLaterBtn" type="button">Later</button></div>`:''}
      <h4 style="margin-top:18px">Release history</h4>
      ${d.releases.map(r=>`<div class="list-row"><div class="grow"><strong>v${esc(r.version)}</strong>${r.mandatory?' <span class="tag warn">mandatory</span>':''}<div class="muted" style="font-size:.82rem">${esc(r.notes||'')}</div></div><span class="tag">${fmtDate(r.published_at)}</span></div>`).join('')}
      <h4>Your update history</h4>
      ${d.history.length? d.history.map(h=>`<div class="list-row"><span class="tag">${esc(h.from_version||'—')} → ${esc(h.to_version||'—')}</span><span class="grow muted">${esc(h.status)} · ${fmtDate(h.created_at)}</span></div>`).join(''):'<p class="muted">No updates applied yet.</p>'}`;
    $('#updNowBtn')?.addEventListener('click',()=>applyUpdate(latest.version));
    $('#updLaterBtn')?.addEventListener('click',()=>toast('Update postponed — we will remind you later.'));
    const badge=$('#updateBadge'); if(d.update_available){badge.classList.remove('hidden'); pendingUpdate=latest;}else badge.classList.add('hidden');
    $('#releaseList').innerHTML='';
    const isAdmin=state.user?.role==='admin';
    $('#adminReleaseCard').style.display=isAdmin?'':'none';
    if(!isAdmin) $('#updateBox').insertAdjacentHTML('beforeend','<p class="hint">Publishing releases requires an admin account.</p>');
  }catch(e){ $('#updateBox').innerHTML=`<div class="error-box">${esc(e.message)}</div>`; }
}
$('#checkUpdatesBtn').onclick=async()=>{ try{ const d=await api('/api/updates/check',{method:'POST',body:{}}); toast(d.update_available?`Update available: v${d.latest.version}`:'You are on the latest version','ok'); loadUpdates(); }catch(e){toast(e.message,'err')} };
async function checkUpdates(silent=false){
  try{
    const d=await api('/api/updates/check',{method:'POST',body:{}});
    if(d.update_available && d.latest){
      pendingUpdate=d.latest;
      $('#updateBadge').classList.remove('hidden');
      if(!silent || !sessionStorage.getItem('mai-update-dismissed')){
        $('#updateModalBody').innerHTML=`Version <strong>${esc(d.latest.version)}</strong>${d.latest.mandatory?' (mandatory security update)':''} is ready.<br><span class="muted">${esc(d.latest.notes||'')}</span>`;
        $('#updateModal').classList.remove('hidden');
      }
    }
  }catch{}
}
$('#updateLaterBtn').onclick=()=>{ $('#updateModal').classList.add('hidden'); sessionStorage.setItem('mai-update-dismissed','1'); };
$('#updateNowBtn').onclick=async()=>{ if(pendingUpdate) await applyUpdate(pendingUpdate.version); };
async function applyUpdate(version){
  $('#updateProgressWrap').classList.remove('hidden');
  const bar=$('#updateProgressBar'), txt=$('#updateProgressText');
  bar.style.width='15%'; txt.textContent='Downloading release…';
  try{
    const d=await api('/api/updates/apply',{method:'POST',body:{version}});
    bar.style.width='70%'; txt.textContent='Verifying integrity…';
    await new Promise(r=>setTimeout(r,700));
    bar.style.width='100%'; txt.textContent='Verified. Reloading to activate the new version…';
    toast(d.message,'ok');
    setTimeout(()=>{ $('#updateModal').classList.add('hidden'); loadUpdates(); },1200);
  }catch(e){ txt.textContent='Update failed: '+e.message+' — previous version retained.'; toast(e.message,'err'); }
}
$('#releaseForm').addEventListener('submit',async(e)=>{
  e.preventDefault();
  try{ await api('/api/admin/releases',{method:'POST',body:{version:$('#relVersion').value.trim(),notes:$('#relNotes').value.trim(),mandatory:$('#relMandatory').checked}}); toast('Release published — users will see the update popup.','ok'); loadUpdates(); }
  catch(err){ toast(err.message,'err'); }
});

// ---------- Settings / Admin ----------
async function loadSettings(){
  try{
    const d=await api('/api/settings'); const s=d.settings||{};
    $('#setProvider').value=s.defaultProvider||'';
    $('#setFailover').checked=s.allowFailover!==false;
    $('#setUpdates').checked=s.notifyUpdates!==false;
    setTheme(s.theme||localStorage.getItem('mai-theme')||'light');
  }catch{}
  if(state.user?.role==='admin'){
    try{
      const [users,audit]=await Promise.all([api('/api/admin/users'),api('/api/admin/audit?limit=30')]);
      $('#adminBox').innerHTML=`<h4>Users (${users.users.length})</h4>${users.users.map(u=>`<div class="list-row"><div class="grow"><strong>${esc(u.email)}</strong> <span class="muted">${esc(u.name||'')}</span></div><span class="tag">${esc(u.role)}</span><span class="muted" style="font-size:.8rem">${fmtDate(u.created_at)}</span></div>`).join('')}
      <h4 style="margin-top:16px">Recent audit log</h4><pre class="dump">${esc(audit.logs.map(l=>`${l.created_at} user#${l.user_id||'—'} ${l.action} ${l.target||''} ${l.detail||''}`).join('\n')||'No audit events yet.')}</pre>`;
    }catch(e){ $('#adminBox').innerHTML=`<div class="error-box">${esc(e.message)}</div>`; }
  }
}
$('#settingsForm').addEventListener('submit',async(e)=>{
  e.preventDefault();
  try{
    await api('/api/settings',{method:'PUT',body:{settings:{defaultProvider:$('#setProvider').value,theme:$('#setTheme').value,allowFailover:$('#setFailover').checked,notifyUpdates:$('#setUpdates').checked}}});
    setTheme($('#setTheme').value); toast('Settings saved','ok');
  }catch(err){ toast(err.message,'err'); }
});

boot();
