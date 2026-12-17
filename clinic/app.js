'use strict';
const $=x=>document.querySelector(x),content=$('#content'),statusEl=$('#status'),logout=$('#logout');
let user=null;
const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const val=(label,name,attr='')=>'<label>'+label+'<input name="'+name+'" '+attr+' required></label>';
const hide=(name,v)=>'<input type="hidden" name="'+name+'" value="'+e(v)+'">';
const sel=(label,key,o)=>'<label>'+label+'<select name="'+key+'" required><option value="">Choose…</option>'+o.map(x=>'<option value="'+e(x[0])+'">'+e(x[1])+'</option>').join('')+'</select></label>';
const form=(url,fields,label,extra='')=>'<form data-api="'+url+'"><div class="fields">'+fields+'</div>'+extra+'<button type="submit">'+label+'</button></form>';
const panel=(title,s)=>'<section><h2>'+title+'</h2>'+s+'</section>';
const list=(arr,render,empty='Nothing to show yet.')=>arr.length?arr.map(render).join(''):'<p class="muted">'+empty+'</p>';
const row=(heading,details='',extra='')=>'<article><strong>'+e(heading)+'</strong><p>'+e(details)+'</p>'+extra+'</article>';
const rupees=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n/100);
const categories=['Consultation','Room / Bed','Procedure','Lab','Pharmacy','Other'];
const itemFields=()=>'<fieldset data-bill-item><legend>Charge line</legend><div class="fields">'+
  sel('Category','category',categories.map(c=>[c,c]))+val('Description','description','maxlength="160"')+
  val('Quantity','quantity','type="number" min="1" max="100" step="1" value="1"')+
  val('Unit price (INR)','price','type="number" min="0.01" step="0.01"')+'</div></fieldset>';
const printLink=(kind,id,label)=>'<a class="action" href="/print/'+kind+'/'+encodeURIComponent(id)+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
const rxField=(label,name,v,required=true)=>'<label>'+label+'<input name="'+name+'" value="'+e(v??'')+'" '+(required?'required':'')+'></label>';
const rxLine=(v={})=>'<fieldset data-rx-line><legend>Fictional medication</legend><div class="fields">'+
 rxField('Medication name','name',v.name)+rxField('Dose text','dose',v.dose)+rxField('Frequency','frequency',v.frequency)+
 rxField('Duration','duration',v.duration)+rxField('Line instructions (optional)','instructions',v.instructions,false)+
 '</div><button type="button" data-remove-rx>Remove this line</button></fieldset>';
function rxPanel(appointments,records){
 const complete=appointments.filter(x=>x.status==='Completed');
 return panel('Prescriptions · fictional data only',list(complete,x=>{
  const versions=records.filter(r=>r.appointment_id===x.id);
  const draft=versions.find(r=>r.status==='Draft');
  const finals=versions.filter(r=>r.status==='Final');
  let edit='';
  if(draft){
   edit='<div data-rx-draft><h3>Draft · Version '+draft.revision+'</h3>'+
    form('prescriptions/save',hide('id',draft.id)+rxField('General instructions (optional)','general',draft.instructions,false),
      'Save draft','<div data-rx-lines>'+(draft.medications.length?draft.medications:[{}]).map(rxLine).join('')+'</div><button type="button" data-add-rx>Add medication line</button> ')+
    (draft.medications.length?form('prescriptions/finalize',hide('id',draft.id),'Finalize saved draft'):'<p class="muted">Add a fictional medication and save the draft before finalizing.</p>')+'</div>';
  }else{
   edit=form('prescriptions/start',hide('appointmentId',x.id),finals.length?'Start a correction':'New prescription draft');
  }
  const history=finals.map((r,i)=>row('Version '+r.revision+(i?' · Historical':' · Current'),r.patient_number+' · '+r.doctor,printLink('prescription',r.id,'View / Print / Save PDF'))).join('');
  return row(x.patient,x.slot.replace('T',' ')+' · Completed consultation',edit+history);
 },'Finish a consultation to start a prescription.'));
}
async function api(path,data){
 const r=await fetch('/api/'+path,data===undefined?{}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
 const j=await r.json();if(!r.ok)throw Object.assign(new Error(j.error),{status:r.status});return j;
}
function notice(t,err=false){statusEl.textContent=t;statusEl.className=err?'error':'';}
function login(){user=null;logout.hidden=true;content.innerHTML='<div class="welcome"><span class="eyebrow">SECURE WORKSPACE PROTOTYPE</span><h1>Sign in to your clinic.</h1><p>Use your own test staff account. Your role decides what you can see.</p>'+form('login',val('Staff email','email','type="email" autocomplete="username"')+val('Password','password','type="password" autocomplete="current-password"'),'Sign in')+'</div>';}
async function load(){
 try{user=await api('me');}catch(err){if(err.status===401){login();return;}throw err;}
 logout.hidden=false;
 let cards='';
 if(user.role==='Admin'){
  const [staff,audit]=await Promise.all([api('staff'),api('audit')]);
  cards=panel('Staff accounts',form('staff',val('Name','name')+val('Email','email','type="email"')+sel('Role','role',['Admin','Reception','Doctor','Billing'].map(x=>[x,x]))+val('Temporary password (14+ characters)','password','type="password" autocomplete="new-password" minlength="14"'),'Create staff account')+
    list(staff,x=>row(x.name,x.role+' · '+(x.active?'Active':'Disabled')+' · '+x.email,x.active&&x.id!==user.id?form('staff/disable',hide('id',x.id),'Disable account'):'')))+
    panel('Audit history',list(audit,x=>row(x.event,x.at+' · '+(x.actor??'Setup'),x.subject?'<small>Reference: '+e(x.subject)+'</small>':'')));
 }else if(user.role==='Reception'){
  const [patients,doctors,appointments,beds,admissions]=await Promise.all([api('patients'),api('doctors'),api('appointments'),api('beds'),api('admissions')]);
  cards=panel('Patient registration',form('patients',val('Fictional patient name','name')+val('Fictional contact','phone','maxlength="40"'),'Register')+
    list(patients,x=>row(x.name,x.patient_number+' · '+x.phone)))+
    panel('Appointments',patients.length&&doctors.length?form('appointments',sel('Patient','patientId',patients.map(x=>[x.id,x.name+' · '+x.patient_number]))+sel('Doctor','doctorId',doctors.map(x=>[x.id,x.name]))+val('Date and time (IST)','slot','type="datetime-local"'),'Book appointment')+list(appointments,x=>row(x.patient,x.slot.replace('T',' ')+' · '+x.doctor+' · '+x.status)):'<p>Register a fictional patient and have the admin add a Doctor account to start.</p>')+
    panel('Admission and beds',patients.length&&doctors.length&&beds.some(b=>b.status==='Available')?form('admissions',sel('Patient','patientId',patients.map(x=>[x.id,x.name+' · '+x.patient_number]))+sel('Attending doctor','doctorId',doctors.map(x=>[x.id,x.name]))+sel('Available bed','bedId',beds.filter(b=>b.status==='Available').map(x=>[x.id,x.label]))+val('Fictional reason','reason'),'Admit patient'):'<p>Admission requires a completed consultation and a free bed.</p>')+
    panel('Bed board',list(beds,x=>row(x.label,x.status))+list(admissions,x=>row(x.patient,x.bed+' · '+(x.discharged_at?'Discharged':'Admitted')),'No admissions yet.'));
 }else if(user.role==='Doctor'){
  const [appointments,admissions,prescriptions]=await Promise.all([api('appointments'),api('admissions'),api('prescriptions')]);
  cards=panel('Assigned appointments',list(appointments,x=>row(x.patient,x.slot.replace('T',' ')+' · '+x.status,x.status==='Booked'?form('notes',hide('id',x.id)+val('Fictional consultation note','note','maxlength="700"'),'Save consultation'):'<p>'+e(x.note)+'</p>'),'No patients assigned to your account.'))+
    panel('Assigned admissions',list(admissions,x=>row(x.patient,x.bed+' · '+(x.discharged_at?'Discharged':'Admitted')+' · '+x.reason,
      x.discharged_at?'<p>'+e(x.summary)+'</p>':form('discharge',hide('id',x.id)+val('Fictional discharge summary','summary','maxlength="700"'),'Discharge and release bed')),'No admissions assigned to your account.'))+
    rxPanel(appointments,prescriptions);
 }else {
  const [patients,invoices,admissions]=await Promise.all([api('billing-patients'),api('invoices'),api('admissions')]);
  cards=panel('New invoice',patients.length?form('invoices',sel('Patient','patientId',patients.map(x=>[x.id,x.name+' · '+x.patient_number]))+
    '<label>Link admission (optional)<select name="admissionId"><option value="">No linked admission</option>'+admissions.map(x=>'<option value="'+e(x.id)+'">'+e(x.patient)+' · '+(x.discharged_at?'discharged':'open admission')+' · '+e(x.id.slice(0,8))+'</option>').join('')+'</select></label>',
    'Create invoice','<div data-bill-items>'+itemFields()+'</div><button type="button" data-add-item>Add another charge</button> '):'<p>No registered synthetic patients.</p>')+
    panel('Invoices and receipts',list(invoices,x=>row(x.number+' · '+x.patient,x.status+' · Total '+rupees(x.total)+' · Paid '+rupees(x.paid)+' · Balance '+rupees(x.balance),
      list(x.items,i=>'<p>'+e(i.category)+' · '+e(i.description)+' × '+i.quantity+' · '+rupees(i.quantity*i.unit_price)+'</p>','No item history for this invoice.')+
      list(x.receipts,i=>'<p><strong>'+e(i.number)+'</strong> · '+rupees(i.amount)+' · '+e(i.created_at)+'</p>','No payments yet.')+
      (x.balance?form('payments',hide('id',x.id)+val('Demo payment (INR)','amount','type="number" min="0.01" step="0.01"'),'Record payment'):'<p><small>Settled</small></p>')+
      printLink('invoice',x.id,'View bill / Save PDF'))));

 }
 content.innerHTML='<div class="hero"><span class="eyebrow">'+e(user.role)+' ACCESS</span><h1>'+e(user.view)+'</h1><p>'+e(user.clinic)+' · '+e(user.name)+'</p></div><div class="grid">'+cards+'</div>';
}
content.addEventListener('click',ev=>{const add=ev.target.closest('[data-add-item]');if(!add)return;const box=add.form.querySelector('[data-bill-items]');if(box.children.length<25){box.insertAdjacentHTML('beforeend',itemFields());box.lastElementChild.querySelector('select').focus();}if(box.children.length>=25)add.disabled=true;});
function markRxDirty(target){
 const finalize=target.closest('[data-rx-draft]')?.querySelector('form[data-api="prescriptions/finalize"] button');
 if(finalize){finalize.disabled=true;finalize.textContent='Save draft before finalizing';}
}
content.addEventListener('input',ev=>{if(ev.target.closest('form[data-api="prescriptions/save"]'))markRxDirty(ev.target);});
content.addEventListener('click',ev=>{
 const add=ev.target.closest('[data-add-rx]'),remove=ev.target.closest('[data-remove-rx]');
 if(add){const box=add.form.querySelector('[data-rx-lines]');if(box.children.length<12){box.insertAdjacentHTML('beforeend',rxLine());box.lastElementChild.querySelector('input').focus();markRxDirty(box);}}
 if(remove){const line=remove.closest('[data-rx-line]');markRxDirty(line);line.remove();}
});
content.addEventListener('submit',async ev=>{
 ev.preventDefault();const f=ev.target,k=f.dataset.api;if(!k)return;
 if(k==='staff/disable'&&!window.confirm('Disable this staff account and end its sessions?'))return;
 if(k==='discharge'&&!window.confirm('Discharge this fictional patient and release the bed?'))return;
 if(k==='prescriptions/finalize'&&!window.confirm('Finalize this saved fictional prescription? Future edits require a new revision.'))return;
 const button=f.querySelector('button[type="submit"]');button.disabled=true;
 const data=Object.fromEntries(new FormData(f));
 if(k==='invoices')data.items=Array.from(f.querySelectorAll('[data-bill-item]'),line=>Object.fromEntries(Array.from(line.querySelectorAll('[name]'),el=>[el.name,el.value])));
 if(k==='prescriptions/save'){data.instructions=data.general;data.medications=Array.from(f.querySelectorAll('[data-rx-line]'),line=>Object.fromEntries(Array.from(line.querySelectorAll('[name]'),el=>[el.name,el.value])));}
 try{const result=await api(k,data);await load();notice(k==='login'?'Signed in.':result.number?'Saved: '+result.number:'Saved.');}
 catch(err){if(err.status===401&&k!=='login')login();notice(err.message,true);}
 finally{button.disabled=false;}
});
logout.addEventListener('click',async ()=>{try{await api('logout',{});login();notice('Signed out.');}catch(err){notice(err.message,true);}});
load().catch(err=>notice(err.message,true));
