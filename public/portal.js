const root=document.querySelector('#app');
const stages=['discovery','design','development','review','launched'];
const stageNames={discovery:'Planning',design:'Design',development:'Build',review:'Review',launched:'Launch'};
const stageCopy={discovery:'We are confirming the project scope and next steps.',design:'The design is being prepared or reviewed.',development:'Your website is being built.',review:'Your project is ready for review and feedback.',launched:'Your project has launched.'};
const leadStatuses=['new','contacted','converted','closed'];
const pretty=s=>s?.charAt(0).toUpperCase()+s?.slice(1);
const date=s=>new Date(s).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});
function el(tag,attrs={},children=[]){
  const e=document.createElement(tag);
  for(const [key,value] of Object.entries(attrs)){
    if(key==='class')e.className=value;
    else if(key.startsWith('on'))e.addEventListener(key.slice(2),event=>{try { Promise.resolve(value(event)).catch(error=>window.alert(error.message)); } catch(error){window.alert(error.message);}});
    else if(key==='text')e.textContent=value;
    else if(key==='value')e.value=value;
    else if(value===true)e.setAttribute(key,'');
    else if(value!==false&&value!=null)e.setAttribute(key,value);
  }
  for(const child of [].concat(children))if(child!=null)e.append(child instanceof Node?child:document.createTextNode(String(child)));
  return e;
}
const h=(tag,text,attrs={})=>el(tag,attrs,text);
const btn=(text,action,cls='primary')=>el('button',{type:'button',class:cls,onclick:action},text);
const brand=()=>el('a',{class:'brand',href:'/', 'aria-label':'Arvista Web Studio home'},[h('strong','ARVISTA'),h('small','WEB STUDIO')]);
const field=(label,name,type='text',attributes={})=>el('label',{},[label,el('input',{name,type,required:true,...attributes})]);
const area=(label,name,value='',required=true)=>el('label',{},[label,el('textarea',{name,required,maxlength:2000,rows:4},value)]);
function options(label,name,items,selected=''){
  const select=el('select',{name,required:true},items.map(x=>el('option',{value:x.value,selected:x.value===selected},x.label)));
  return el('label',{},[label,select]);
}
function form(fields,action,buttonLabel='Save',onSuccess=()=>{}){
  const feedback=el('p',{class:'message',role:'status'});
  const submit=el('button',{type:'submit',class:'primary submit'},buttonLabel);
  const f=el('form',{},[...fields,submit,feedback]);
  f.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;feedback.textContent='';try{
    const values=Object.fromEntries(new FormData(f));const result=await action(values);await onSuccess(result);
  }catch(e){feedback.textContent=e.message;}finally{submit.disabled=false;}});
  return f;
}
async function api(path,method='GET',data){
  const response=await fetch(path,{method,credentials:'same-origin',...(data===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
  const value=await response.json().catch(()=>({error:'Unexpected server response.'}));
  if(!response.ok){if(response.status===401&&!path.startsWith('/api/auth/'))location.replace('/login');throw Error(value.error||'Request failed.');}return value;
}
const show=(node)=>root.replaceChildren(node);
function authPage(activate=false){
  const token=activate?location.hash.slice(1):'';
  if(activate&&location.hash)history.replaceState(null,'','/activate');
  const f=form(activate?[field('Create a password','password','password',{autocomplete:'new-password',minlength:12,maxlength:128,placeholder:'At least 12 characters'})]:[
    field('Work email','email','email',{autocomplete:'username',placeholder:'you@yourbusiness.com',maxlength:254}),
    field('Password','password','password',{autocomplete:'current-password',maxlength:128})
  ],v=>api(activate?'/api/auth/activate':'/api/auth/login','POST',activate?{...v,token}:v),activate?'Activate account':'Sign in',()=>location.replace('/portal'));
  f.querySelector('button').classList.add('full');
  show(el('section',{class:'auth-shell'},[el('div',{class:'auth-box'},[brand(),h('h1',activate?'Set your password.':'Welcome back.'),h('p',activate?'Activate your invitation and create a password for your secure client portal.':'Sign in to your client portal to view your projects, updates and next steps.'),f,h('p',activate?'Your invitation can be used once and expires after 24 hours.':'Accounts are invite-only. If you don’t have an account, please contact your Arvista project lead.',{class:'invite-note'}),el('div',{class:'auth-footer'},[el('a',{href:activate?'/login':'/'},activate?'Back to sign in':'← Back to Arvista Web Studio')])])]));
}
let user,tab='Projects',selected=null;
const main=el('section',{class:'content'});
const tabs=el('nav',{class:'tabs','aria-label':'Portal navigation'});
function shell(){
  const logout=btn('Sign out',async()=>{try{await api('/api/auth/logout','POST',{});location.replace('/login')}catch(e){window.alert(e.message)}},'linkbtn');
  show(el('div',{},[el('header',{class:'mast'},[brand(),el('div',{class:'account'},[h('span',user.role==='admin'?'Admin workspace':'Client portal'),h('span',user.name,{class:'who'}),logout])]),tabs,main]));
  updateTabs();
}
function updateTabs(){
  const labels=user.role==='admin'?['Enquiries','Projects','Clients']:['Projects'];
  tabs.replaceChildren(...labels.map(label=>el('button',{class:'tab',type:'button','aria-current':String(tab===label),onclick:()=>{tab=label;selected=null;updateTabs();render()}},label)));
}
function heading(title,description,action){return el('div',{class:'section-head'},[el('div',{},[h('h1',title),h('p',description,{class:'muted'})]),action])}
function table(headers,rows){
  return el('div',{class:'table-wrap'},el('table',{},[el('thead',{},el('tr',{},headers.map(x=>h('th',x,{scope:'col'})))),el('tbody',{},rows.map(row=>el('tr',{},row.map(x=>el('td',{},x)))))]));
}
const empty=(title,copy)=>el('div',{class:'empty'},[h('h2',title),h('p',copy)]);
function projectDetail(p){
  const stage=stages.indexOf(p.stage);
  return el('div',{},[h('h1',p.title),h('p',p.brief,{class:'detail-brief muted'}),h('div','Project stage',{class:'stage-title'}),
    el('ol',{class:'stages','aria-label':'Project progress'},stages.map((s,i)=>el('li',{class:i<stage?'done':i===stage?'current':'','aria-current':i===stage?'step':null},[h('span',i<stage?'✓':i===stage?'●':'',{class:'dot'}),stageNames[s]]))),
    el('div',{class:'stage-note'},[h('strong','Current stage: '+stageNames[p.stage]),h('div',stageCopy[p.stage],{class:'small'})]),
    h('h2','Project updates'),el('div',{class:'updates'},p.updates.length?p.updates.map(u=>el('div',{class:'update'},[h('time',date(u.created_at),{datetime:u.created_at,class:'small muted'}),h('p',u.body)])):h('p','No updates yet. Your project lead will post news here.',{class:'muted'}))]);
}
async function projects(){
  const {projects}=await api('/api/projects');
  if(tab!=='Projects')return;
  if(!projects.some(p=>p.id===selected))selected=projects[0]?.id;
  const current=projects.find(p=>p.id===selected);
  const admin=user.role==='admin';
  const title=heading(admin?'Projects':'Your projects',admin?'Create projects and keep clients informed.':'Follow your project progress and latest updates.',admin?btn('Create project',()=>createProject()):null);
  if(!current){main.replaceChildren(title,empty('No projects yet',admin?'Create a project after inviting a client.':'Your projects will appear here after your project lead creates them.'));return;}
  const list=el('aside',{class:'project-list'},[h('h2','Project list'),...projects.map(p=>el('button',{class:'project-choice','aria-pressed':String(p.id===selected),onclick:()=>{selected=p.id;projectsView()}},[el('span',{},[h('strong',p.title),h('small',stageNames[p.stage]+(admin?' · '+p.client_name:''))]),h('span','›',{'aria-hidden':'true'})]))]);
  const detail=el('div',{class:'detail-stack'},[projectDetail(current)]);
  if(admin)detail.append(el('div',{class:'form-panel'},[h('h2','Post a project update'),form([options('Stage','stage',stages.map(s=>({value:s,label:stageNames[s]})),current.stage),area('Update for client','update','',false)],v=>api('/api/admin/projects/'+current.id,'PATCH',v),'Save update',()=>render())]));
  main.replaceChildren(title,el('div',{class:'project-layout'},[list,detail]));
  function projectsView(){projectsRenderOnly();}
  function projectsRenderOnly(){render()}
}
async function createProject(prefill={}){
  const {clients}=await api('/api/admin/clients');
  if(!clients.length){tab='Clients';updateTabs();return inviteClient(prefill);}
  main.replaceChildren(heading('Create project','Assign a project to a client.',btn('Cancel',()=>{tab='Projects';updateTabs();render()},'secondary')),el('div',{class:'form-panel'},form([
    options('Client','clientId',[{value:'',label:'Choose a client'},...clients.map(c=>({value:c.id,label:c.name+' · '+c.email}))],prefill.clientId||''),
    field('Project title','title','text',{maxlength:120,value:prefill.title||''}),area('Project details','brief',prefill.brief||'')
  ],v=>api('/api/admin/projects','POST',v),'Create project',data=>{tab='Projects';selected=data.id;updateTabs();render()})));
}
async function inviteClient(prefill={}){
  main.replaceChildren(heading('Invite a client','Create a client account and share the one-time invitation.',btn('Cancel',()=>{tab='Clients';updateTabs();render()},'secondary')),
    el('div',{class:'form-panel'},form([field('Client name','name','text',{maxlength:100,value:prefill.name||''}),field('Work email','email','email',{maxlength:254,value:prefill.email||''})],v=>api('/api/admin/clients','POST',v),'Generate invitation',data=>{
      const link=el('input',{readonly:true,value:data.invite,'aria-label':'One-time invitation link',class:'invite-link'});
      const box=el('div',{class:'notice'},[h('strong','Invitation created'),h('p','Copy this link and send it privately to the client. It expires in 24 hours. The link will not be shown again.'),link,btn('Copy invitation',async()=>{try{await navigator.clipboard.writeText(link.value);copyStatus.textContent='Copied.'}catch{link.select();copyStatus.textContent='Select and copy the link manually.'}},'secondary'),h('p','',{role:'status',class:'small'})]);
      const copyStatus=box.lastChild;
      main.replaceChildren(heading('Invite a client','Your client can use this link to set their password.'),box,btn('Create a project',()=>createProject({clientId:data.client.id,title:prefill.title,brief:prefill.brief})),el('p',{},btn('View clients',()=>{tab='Clients';updateTabs();render()},'secondary')));
    })));
}
async function clients(){
  const {clients}=await api('/api/admin/clients');if(tab!=='Clients')return;
  main.replaceChildren(heading('Clients','Manage invite-only client accounts.',btn('Invite client',()=>inviteClient())),
    clients.length?table(['Client','Work email','Account','Action'],clients.map(c=>[c.name,c.email,c.active?'Active':'Invited',el('div',{class:'table-actions'},[btn('Create project',()=>createProject({clientId:c.id})),!c.active?btn('Reissue invite',()=>inviteClient(c),'secondary'):null])])):empty('No clients yet','Invite your first client to get started.'));
}
async function enquiries(){
  const {leads}=await api('/api/admin/leads');
  if(tab!=='Enquiries')return;
  const error=el('p',{class:'status-inline',role:'status'});
  main.replaceChildren(heading('Enquiries','Incoming project enquiries and next steps.'),error,leads.length?table(['Business name','Email','Enquiry status','Action'],leads.map(lead=>{
    const status=el('select',{'aria-label':'Status for '+lead.company,onchange:async e=>{
      const control=e.target;control.disabled=true;error.textContent='';try{await api('/api/admin/leads/'+lead.id,'PATCH',{status:control.value});lead.status=control.value;}catch(e){control.value=lead.status;error.textContent=e.message;}finally{control.disabled=false;}
    }},leadStatuses.map(s=>el('option',{value:s,selected:s===lead.status},pretty(s))));
    return [el('div',{},[h('strong',lead.company),h('div',lead.name,{class:'small muted'}),el('details',{class:'table-detail'},[h('summary','Project details'),h('p',lead.brief)])]),el('a',{href:'mailto:'+lead.email},lead.email),status,el('div',{class:'table-actions'},[btn('Create project',async()=>{
      try{const {clients}=await api('/api/admin/clients');const client=clients.find(c=>c.email===lead.email);if(client)createProject({clientId:client.id,title:lead.company+' Website',brief:lead.brief});else inviteClient({name:lead.name,email:lead.email,title:lead.company+' Website',brief:lead.brief});}catch(e){error.textContent=e.message}
    })])];
  })):empty('No enquiries yet','New submissions from the agency website will appear here.'));
}
async function render(){
  main.replaceChildren(h('p','Loading…',{class:'muted'}));
  try{if(tab==='Projects')await projects();else if(tab==='Clients')await clients();else await enquiries();}
  catch(e){main.replaceChildren(h('p',e.message,{class:'message'}),btn('Try again',render,'secondary'))}
}
async function init(){
  const path=location.pathname;
  if(path==='/activate'){authPage(true);return;}
  try{({user}=await api('/api/auth/me'));if(path==='/login')location.replace('/portal');else{tab=user.role==='admin'?'Enquiries':'Projects';shell();render()}}catch(e){if(path==='/portal')location.replace('/login');else authPage()}
}
init();
