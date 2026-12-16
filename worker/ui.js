export const html=String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>HIMS · Patient journey</title>
<style>
:root{font-family:system-ui,sans-serif;color:#102634;background:#edf4f3;--ink:#102634;--sub:#475f67;--line:#ccdedb;--green:#12685c}*{box-sizing:border-box}body{margin:0}header{background:#102e36;color:white;padding:16px clamp(16px,5vw,65px);display:flex;justify-content:space-between;align-items:center;gap:12px}header strong{font-size:1.25rem}header span{color:#c1e3de}main{max-width:1220px;margin:auto;padding:25px clamp(14px,3vw,32px) 45px}h1,h2,h3,p{margin:0 0 12px}h2{font-size:1.25rem}.muted{color:var(--sub)}.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:20px 0}.stat,section{background:white;border:1px solid var(--line);border-radius:12px;padding:16px}.stat b{display:block;font-size:1.5rem;margin-top:8px}.layout{display:grid;grid-template-columns:minmax(260px,1fr) minmax(0,2fr);gap:14px}.stack{display:grid;gap:14px;align-content:start}.fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:9px;margin-bottom:10px}label{display:grid;gap:5px;font-weight:600;font-size:.86rem}input,select,button{font:inherit;border-radius:7px;padding:8px;border:1px solid #93aaa8;min-width:0}button{background:var(--green);color:white;cursor:pointer;font-weight:650;border-color:transparent}button.secondary{background:white;color:#0b584e;border-color:#93aaa8}button:disabled{opacity:.55;cursor:wait}:focus-visible{outline:3px solid #0c8a7b;outline-offset:2px}.row{border-top:1px solid var(--line);padding:9px 0;overflow-wrap:anywhere}.row:first-child{border-top:0}.tag{display:inline-block;border-radius:999px;background:#e1f1ee;color:#134f45;padding:3px 9px;font-size:.8em}.login{max-width:405px;margin:8vh auto}.login label{margin-bottom:10px}.notice{min-height:24px;margin:8px 0;color:#176355}.notice.err{color:#9f2c25}.table{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left}td,th{padding:7px;border-bottom:1px solid var(--line);white-space:nowrap}details{margin:12px 0}summary{cursor:pointer;font-weight:650}form{margin:8px 0 13px}.labelrow{display:flex;justify-content:space-between;gap:10px;align-items:flex-start;flex-wrap:wrap}small{color:var(--sub)}@media(max-width:730px){.layout{grid-template-columns:1fr}}
</style></head><body>
<header><div><strong>HIMS</strong> <span>· Patient journey</span></div><div id="account"></div></header>
<main><div id="notice" class="notice" role="status" aria-live="polite"></div><div id="app">Loading…</div></main>
<script>
'use strict';
const q=s=>document.querySelector(s),app=q('#app'),account=q('#account'),notice=q('#notice');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(v/100);
const n=(a,id)=>a.find(x=>x.id===id)?.name??'Unknown';
const tag=s=>'<span class="tag">'+esc(s)+'</span>';
const row=(title,sub)=>'<div class="row"><strong>'+title+'</strong><br><small>'+sub+'</small></div>';
const empty=s=>'<p class="muted">'+s+'</p>';
const label=(title,control)=>'<label>'+title+control+'</label>';
const input=(key,title,extras='')=>label(title,'<input name="'+key+'" '+extras+'>');
const hidden=(key,v)=>'<input type="hidden" name="'+key+'" value="'+esc(v)+'">';
const opts=a=>a.map(x=>Array.isArray(x)?x:[x,x]).map(x=>'<option value="'+esc(x[0])+'">'+esc(x[1])+'</option>').join('');
const sel=(key,title,values)=>label(title,'<select name="'+key+'" required>'+opts(values)+'</select>');
const form=(op,content,cta,extra='')=>'<form data-op="'+op+'"><div class="fields">'+content+'</div>'+extra+'<button>'+cta+'</button></form>';
const section=(title,content)=>'<section><h2>'+title+'</h2>'+content+'</section>';
const details=(title,content)=>'<details><summary>'+title+'</summary>'+content+'</details>';
let S,selected='',query='',filter='All';
function flash(message,error=false){notice.textContent=message;notice.className='notice'+(error?' err':'');}
async function api(path,data){
 const response=await fetch(path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const json=await response.json();if(!response.ok)throw Object.assign(new Error(json.error),{status:response.status});return json;
}
function login(){
 account.innerHTML='';app.innerHTML='<section class="login"><h1>Sign in to HIMS</h1><p class="muted">Evaluation demo. Use fictional information only.</p><form data-op="login">'+input('email','Demo email','type="email" autocomplete="username" required')+input('password','Password','type="password" autocomplete="current-password" required')+'<button>Sign in</button></form></section>';
}
function render(){
 const admin=S.role==='Admin';
 account.innerHTML=tag(S.role)+' <button id="signout" class="secondary">Sign out</button>';
 const pa=S.patients.find(x=>x.id===selected);
 const doctorOptions=S.doctors.map(x=>[x.id,x.name+' · '+x.department]);
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
 const active=S.admissions.filter(x=>x.status==='Admitted');
 const stat=[['Patients',S.patients.length],['Appointments today',S.appointments.filter(x=>x.slot.startsWith(today)&&x.status!=='Cancelled').length],['Available / occupied beds',S.beds.filter(x=>x.status==='Available').length+' / '+S.beds.filter(x=>x.status==='Occupied').length],['Active admissions',active.length],['Outstanding dues',money(active.reduce((s,x)=>s+x.bill.balance,0))]];
 const fields=(p={})=>[['name','Full name'],['age','Age','type="number" min="0" max="130"'],['phone','Demo phone','type="tel"'],['address','Address'],['emergency','Emergency contact']].map(([k,t,e])=>input(k,t,'required '+(e??'')+' value="'+esc(p[k]??'')+'"')).join('')+label('Gender','<select name="gender" required>'+['Not specified','Female','Male','Other'].map(v=>'<option '+(v===p.gender?'selected':'')+'>'+v+'</option>').join('')+'</select>');
 const patients=section('Patient directory','<p class="muted">Search by name or UHID. Select a patient to manage their journey.</p>'+input('search','Search patients','id="search" value="'+esc(query)+'"')+'<div id="patient-list"></div>'+details('Register a patient',form('patient',fields(),'Save patient')));
 const allBeds=section('Beds',S.beds.map(b=>row(esc(b.number)+' '+tag(b.status),esc(b.ward+' · Room '+b.room))+(admin&&b.status!=='Occupied'?details('Change status',form('bed',hidden('bedId',b.id)+sel('status','Status',[b.status,...['Available','Cleaning','Maintenance'].filter(v=>v!==b.status)]),'Update bed')):'')).join(''));
 const df=(d={})=>input('name','Full name','required value="'+esc(d.name??'')+'"')+input('department','Department / speciality','required value="'+esc(d.department??'')+'"')+input('availability','Availability','required value="'+esc(d.availability??'')+'"');
 const doctors=section('Doctors',S.doctors.map(d=>row(esc(d.name),esc(d.department+' · '+d.availability))+(admin?details('Edit doctor',form('doctor',hidden('doctorId',d.id)+df(d),'Save doctor')):'')).join('')+(admin?details('Add doctor',form('doctor',df(),'Add doctor')):''));
 let journey=section('Patient journey',empty('Register a patient or choose one from the directory.'));
 if(pa){
  const visits=S.appointments.filter(a=>a.patientId===pa.id),admissions=S.admissions.filter(a=>a.patientId===pa.id);
  const visitsHTML=visits.filter(a=>filter==='All'||a.status===filter).map(a=>{
   const note=S.consultations.find(c=>c.appointmentId===a.id),state={Booked:['Confirmed','Checked-in','Cancelled'],Confirmed:['Checked-in','Cancelled'],'Checked-in':['Cancelled']}[a.status];
   return row(esc(a.slot.replace('T',' ')+' · '+n(S.doctors,a.doctorId))+' '+tag(a.status),esc(a.reason))+
    (state?details('Change appointment status',form('appointment-status',hidden('appointmentId',a.id)+sel('status','New status',state),'Save status')):'')+
    (admin&&state?details('Record consultation',form('consultation',hidden('appointmentId',a.id)+input('diagnosis','Symptoms / diagnosis','required')+input('notes','Visit notes','required')+input('advice','Advice')+input('prescription','Prescription items'),'Complete consultation')):'')+
    (note?row('Consultation record',esc([note.diagnosis,note.notes,note.advice,note.prescription].filter(Boolean).join(' · '))):'');
  }).join('')||empty('No matching appointments.');
  const booking=details('Book appointment',form('appointment',hidden('patientId',pa.id)+sel('doctorId','Doctor / department',doctorOptions)+input('slot','Date & time (IST)','type="datetime-local" required')+input('reason','Visit reason','required'),'Book appointment'));
  const free=S.beds.filter(b=>b.status==='Available').map(b=>[b.id,b.ward+' · '+b.number]);
  const admit=!active.some(a=>a.patientId===pa.id)&&free.length?details('Admit and allocate a bed',form('admission',hidden('patientId',pa.id)+sel('doctorId','Attending doctor',doctorOptions)+sel('bedId','Available bed',free)+input('reason','Admission reason','required'),'Admit patient')):'';
  const cards=admissions.map(a=>{
   const k=hidden('admissionId',a.id),b=a.bill;
   const entries=a.items.map(i=>'<tr><td>'+esc(i.type)+'</td><td>'+esc(i.label)+'</td><td>'+money(i.amount)+'</td></tr>').join('');
   const paymentRows=a.payments.map(x=>row(esc(x.mode)+' · '+money(x.amount),esc([x.reference,x.at].filter(Boolean).join(' · ')))).join('');
   return '<div class="row"><h3>'+tag(a.status)+' '+esc(S.beds.find(b=>b.id===a.bedId)?.number??'')+'</h3><p>'+esc(a.reason)+'</p><small>'+esc(new Date(a.admittedAt).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST')+'</small>'+
    (entries?'<div class="table"><table><thead><tr><th>Charge</th><th>Description</th><th>Amount</th></tr></thead><tbody>'+entries+'</tbody></table></div>':'')+
    '<p><b>Total '+money(b.total)+'</b> · Paid '+money(b.paid)+' · Due '+money(b.balance)+' '+tag(b.status)+'</p>'+paymentRows+
    (a.status==='Admitted'?
    details('Add bill item',form('charge',k+sel('type','Charge type',['Room / Bed','Consultation','Procedure','Lab','Pharmacy','Other'])+input('label','Description','required')+input('amount','Amount (INR)','type="number" step="0.01" min="0.01" required'),'Add charge'))+
    details('Record payment',form('payment',k+input('amount','Amount (INR)','type="number" step="0.01" min="0.01" required')+sel('mode','Mode',['Cash','UPI','Card','Bank transfer'])+input('reference','Demo reference'),'Save payment'))+
    (admin?details('Finalise discharge',form('discharge',k+input('diagnosis','Final diagnosis','required')+input('summary','Discharge summary','required')+input('advice','Advice')+input('followUp','Follow-up'),'Finalise discharge')):''):
    row('Discharge summary',esc([a.discharge?.diagnosis,a.discharge?.summary,a.discharge?.advice,a.discharge?.followUp].filter(Boolean).join(' · '))))+'</div>';
  }).join('');
  journey='<div class="stack">'+section(esc(pa.name)+' '+tag(pa.uhid),'<p class="muted">'+esc([pa.age+' years',pa.gender,pa.phone,pa.address,'Emergency: '+pa.emergency].join(' · '))+'</p>'+details('Edit patient details',form('patient',hidden('patientId',pa.id)+fields(pa),'Save changes')))+section('Appointments & consultation',booking+label('Filter status','<select id="filter">'+['All','Booked','Confirmed','Checked-in','Completed','Cancelled'].map(v=>'<option '+(filter===v?'selected':'')+'>'+v+'</option>').join('')+'</select>')+visitsHTML)+section('Admission, billing & discharge',admit+(cards||empty('No admission yet.')))+ '</div>';
 }
 app.innerHTML='<h1>Care operations</h1><p class="muted">Training environment · synthetic records only · appointment times in IST</p><div class="stats">'+stat.map(x=>'<div class="stat"><small>'+x[0]+'</small><b>'+x[1]+'</b></div>').join('')+'</div><div class="layout"><div class="stack">'+patients+allBeds+doctors+'</div>'+journey+'</div>';
 renderList();
}
function renderList(){
 const items=S.patients.filter(p=>(p.name+' '+p.uhid).toLowerCase().includes(query.toLowerCase()));
 q('#patient-list').innerHTML=items.map(p=>'<div class="row"><button class="secondary" data-patient="'+esc(p.id)+'">'+esc(p.name)+'</button> <small>'+esc(p.uhid)+'</small></div>').join('')||empty('No matching patients.');
}
async function refresh(){S=await api('/api/state');render();}
app.addEventListener('input',e=>{if(e.target.id==='search'){query=e.target.value;renderList();}});
app.addEventListener('change',e=>{if(e.target.id==='filter'){filter=e.target.value;render();q('#filter').focus();}});
app.addEventListener('click',e=>{const b=e.target.closest('[data-patient]');if(b){selected=b.dataset.patient;filter='All';render();}});
account.addEventListener('click',async e=>{if(e.target.id==='signout'){try{await api('/api/logout',{});selected='';query='';S=null;login();flash('Signed out.');}catch(err){flash(err.message,true);}}});
app.addEventListener('submit',async e=>{
 e.preventDefault();const f=e.target,op=f.dataset.op;if(op==='discharge'&&!confirm('Finalise discharge and release the bed?'))return;
 const data=Object.fromEntries(new FormData(f));const b=f.querySelector('button');b.disabled=true;
 try{
  if(op==='login'){await api('/api/login',data);await refresh();flash('Signed in.');return;}
  const response=await api('/api/actions/'+op,data);
  if(op==='patient'){selected=response.result.id;query='';}
  await refresh();flash(op==='discharge'?'Discharged. Bed released.':'Saved successfully.');
 }catch(err){flash(err.message,true);if(err.status===401&&op!=='login')login();}
 finally{b.disabled=false;}
});
refresh().catch(e=>{if(e.status===401)login();else{app.textContent='Could not load this demo.';flash(e.message,true);}});
</script></body></html>`;
