'use strict';
const storeKey='hims-public-showcase-v1', roleKey='hims-showcase-role';
const names={Admin:'Avery Demo',Reception:'Reception Demo',Doctor:'Doctor Demo',Billing:'Billing Demo'};
const stamp=()=>new Date().toISOString();
const id=()=>crypto.randomUUID();
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
function seed(){
 const time='2026-12-17T10:00',created='2026-12-17T04:30:00Z',doc='doc-demo';
 return {
  nextPatient:3,nextInvoice:2,nextReceipt:3,
  staff:[{id:'owner-demo',name:names.Admin,email:'owner@example.test',role:'Admin',active:true},{id:'reception-demo',name:names.Reception,email:'reception@example.test',role:'Reception',active:true},{id:doc,name:names.Doctor,email:'doctor@example.test',role:'Doctor',active:true},{id:'billing-demo',name:names.Billing,email:'billing@example.test',role:'Billing',active:true}],
  patients:[{id:'patient-sample-a',name:'Ravi Demo',phone:'0000000000',patient_number:'HIMS-0001',created_at:created},{id:'patient-sample-b',name:'Meera Demo',phone:'1111111111',patient_number:'HIMS-0002',created_at:created}],
  appointments:[{id:'visit-a',patient_id:'patient-sample-a',doctor_id:doc,slot:time,status:'Completed',note:'Fictional sample checkup.'},{id:'visit-b',patient_id:'patient-sample-b',doctor_id:doc,slot:'2026-12-17T11:00',status:'Booked',note:''}],
  beds:[{id:'101-a',label:'General · 101-A'},{id:'101-b',label:'General · 101-B'},{id:'201-a',label:'Observation · 201-A'}],
  admissions:[{id:'adm-a',patient_id:'patient-sample-a',doctor_id:doc,bed_id:'101-a',reason:'Training observation',admitted_at:created,discharged_at:created,summary:'Fictional observation completed.'}],
  prescriptions:[{id:'rx-a',appointment_id:'visit-a',author_id:doc,revision:1,status:'Final',medications:[{name:'Demo Medicine A',dose:'Example only',frequency:'Example only',duration:'Example only',instructions:''}],instructions:'Fictional training example. Do not use for treatment.',finalized_at:created}],
  invoices:[{id:'inv-a',patient_id:'patient-sample-a',admission_id:'adm-a',number:'INV-00001',created_at:created,items:[{category:'Room / Bed',description:'Sample room charge',quantity:1,unit_price:80000},{category:'Consultation',description:'Sample consultation',quantity:1,unit_price:20000}],total:100000,paid:100000,receipts:[{number:'RCPT-00001',amount:40000,created_at:created},{number:'RCPT-00002',amount:60000,created_at:created}]}],
  audit:[{at:created,actor:'Billing Demo',event:'PAYMENT_RECORDED',subject:'INV-00001'},{at:created,actor:'Doctor Demo',event:'PATIENT_DISCHARGED',subject:'HIMS-0001'}]
 };
}
const read=()=>{try{return JSON.parse(localStorage.getItem(storeKey))||seed();}catch{return seed();}};
const save=s=>localStorage.setItem(storeKey,JSON.stringify(s));
const requireText=(v,n,l=180)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>l)fail('Enter a valid '+n+'.');return v.trim()};
const amount=v=>{const m=/^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(String(v));if(!m)fail('Enter a valid amount.');const n=Number(m[1])*100+Number((m[2]??'').padEnd(2,'0'));if(!n)fail('Enter a positive amount.');return n;};
const number=(prefix,n,width)=>prefix+'-'+String(n).padStart(width,'0');
const logged=()=>JSON.parse(sessionStorage.getItem(roleKey)||'null');
function lookup(s,key,v){return s[key].find(x=>x.id===v)||fail('Record not found.',404);}
const roleNames={Admin:'Staff & audit',Reception:'Patient registration & appointments',Doctor:'My appointments',Billing:'Invoices & payments'};
const patientList=s=>[...s.patients].reverse();
const visibleInvoice=(s,x)=>({...x,patient:lookup(s,'patients',x.patient_id).name,patient_number:lookup(s,'patients',x.patient_id).patient_number,balance:x.total-x.paid,status:x.paid===x.total?'Paid':x.paid?'Partly paid':'Unpaid'});
const visibleRx=(s,x)=>{const visit=lookup(s,'appointments',x.appointment_id),pat=lookup(s,'patients',visit.patient_id);return {...x,patient:pat.name,patient_number:pat.patient_number,doctor:lookup(s,'staff',x.author_id).name};};
const board=s=>s.beds.map(x=>({...x,status:s.admissions.some(y=>y.bed_id===x.id&&!y.discharged_at)?'Occupied':'Available'}));
const audit=(s,user,event,subject)=>{s.audit.unshift({at:stamp(),actor:user.name,event,subject});s.audit.length=Math.min(s.audit.length,100);};
function billingPrint(kind,id){
 const s=read(),u=logged();if(!u)fail('Open the demo and choose a role first.',401);
 if(kind==='invoice'&&u.role==='Billing'){const invoice=visibleInvoice(s,lookup(s,'invoices',id));return {clinic:'HIMS Client Demo',invoice,items:invoice.items,receipts:invoice.receipts};}
 if(kind==='prescription'&&u.role==='Doctor'){
  const x=lookup(s,'prescriptions',id);if(x.author_id!==u.id||x.status!=='Final')fail('No finalized prescription for this demo account.',404);
  return {clinic:'HIMS Client Demo',prescription:visibleRx(s,x),latest:!s.prescriptions.some(y=>y.appointment_id===x.appointment_id&&y.revision>x.revision&&y.status==='Final')};
 }
 fail('Choose the matching demo role to open this document.',403);
}
window.HIMS_SHOWCASE={
 choose(role){
  const s=read(),u=s.staff.find(x=>x.role===role&&x.active);
  if(!u)fail('The sample role is disabled. Reset the demo to restore it.');
  sessionStorage.setItem(roleKey,JSON.stringify(u));audit(s,u,'SIGNED_IN',null);save(s);
 },
 reset(){localStorage.removeItem(storeKey);sessionStorage.removeItem(roleKey);},
 print:billingPrint,
 async call(key,p){
 const s=read(),u=logged();
 if(!u)fail('Choose a demo role first.',401);
 const allow=(...roles)=>{if(!roles.includes(u.role))fail('This demo role cannot do that.',403);};
 const commit=(event,subject,out={ok:true})=>{audit(s,u,event,subject);save(s);return out;};
 const lookupPatient=id=>lookup(s,'patients',id);
 const myVisit=id=>{const x=lookup(s,'appointments',id);if(x.doctor_id!==u.id)fail('Not assigned to this demo Doctor.',404);return x;};
 const myRx=id=>{const x=lookup(s,'prescriptions',id);myVisit(x.appointment_id);if(x.author_id!==u.id||x.status!=='Draft')fail('A saved version cannot be overwritten.',409);return x;};
 switch(key){
  case 'me':return {id:u.id,clinic:'HIMS Client Demo',name:u.name,role:u.role,view:roleNames[u.role]};
  case 'logout':sessionStorage.removeItem(roleKey);return commit('SIGNED_OUT',null);
  case 'staff':
   allow('Admin');
   if(!p)return s.staff;
   if(!Object.hasOwn(names,p.role))fail('Choose a demo role.');
   if(s.staff.some(x=>x.email===p.email))fail('That demo email is already in use.',409);
   const st={id:id(),name:requireText(p.name,'name'),email:requireText(p.email,'demo email'),role:p.role,active:true};
   s.staff.push(st);return commit('STAFF_CREATED',st.id,st);
  case 'staff/disable': {
   allow('Admin');const a=lookup(s,'staff',p.id);
   if(a.id===u.id)fail('Cannot disable your current account.');
   a.active=false;return commit('STAFF_DISABLED',a.id);
  }
  case 'audit':allow('Admin');return s.audit;
  case 'doctors':allow('Reception');return s.staff.filter(x=>x.active&&x.role==='Doctor');
  case 'beds':allow('Reception','Doctor');return board(s);
  case 'patients':{
   allow('Reception');if(!p)return patientList(s);
   const x={id:id(),name:requireText(p.name,'fictional patient name'),phone:requireText(p.phone,'fictional contact',40),patient_number:number('HIMS',s.nextPatient++,4),created_at:stamp()};
   s.patients.push(x);return commit('PATIENT_CREATED',x.id,x);
  }
  case 'billing-patients':allow('Billing');return patientList(s).map(({id,name,patient_number})=>({id,name,patient_number}));
  case 'appointments':{
   allow('Reception','Doctor');
   if(!p)return s.appointments.filter(x=>u.role!=='Doctor'||x.doctor_id===u.id).map(x=>({id:x.id,slot:x.slot,status:x.status,patient:lookupPatient(x.patient_id).name,...(u.role==='Doctor'?{note:x.note}:{doctor:lookup(s,'staff',x.doctor_id).name})}));
   allow('Reception');lookupPatient(p.patientId);const d=lookup(s,'staff',p.doctorId);
   if(!d.active||d.role!=='Doctor'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(p.slot))fail('Choose a valid doctor and time.');
   if(s.appointments.some(x=>x.doctor_id===d.id&&x.slot===p.slot))fail('This doctor is already booked at that time.',409);
   const x={id:id(),patient_id:p.patientId,doctor_id:d.id,slot:p.slot,status:'Booked',note:''};
   s.appointments.push(x);return commit('APPOINTMENT_BOOKED',x.id,x);
  }
  case 'notes':{
   allow('Doctor');const x=myVisit(p.id);
   if(x.status!=='Booked')fail('Consultation is already completed.',409);
   x.note=requireText(p.note,'fictional note',700);x.status='Completed';return commit('CONSULTATION_RECORDED',x.id);
  }
  case 'admissions':{
   allow('Reception','Doctor','Billing');
   if(!p)return s.admissions.filter(x=>u.role!=='Doctor'||x.doctor_id===u.id).map(x=>({id:x.id,patient_id:x.patient_id,patient:lookupPatient(x.patient_id).name,bed:lookup(s,'beds',x.bed_id).label,discharged_at:x.discharged_at,...(u.role==='Doctor'?{reason:x.reason,summary:x.summary}:{} )}));
   allow('Reception');lookupPatient(p.patientId);const b=board(s).find(x=>x.id===p.bedId);
   if(!b||b.status!=='Available'||s.admissions.some(x=>x.patient_id===p.patientId&&!x.discharged_at))fail('This bed or patient already has an active admission.',409);
   if(!s.appointments.some(x=>x.patient_id===p.patientId&&x.doctor_id===p.doctorId&&x.status==='Completed'))fail('Complete a consultation with this doctor first.',409);
   const x={id:id(),patient_id:p.patientId,doctor_id:p.doctorId,bed_id:b.id,reason:requireText(p.reason,'fictional reason'),admitted_at:stamp(),discharged_at:null,summary:''};
   s.admissions.push(x);return commit('PATIENT_ADMITTED',x.id,x);
  }
  case 'discharge':{
   allow('Doctor');const x=lookup(s,'admissions',p.id);
   if(x.doctor_id!==u.id||x.discharged_at)fail('No open admission assigned to this doctor.',404);
   x.summary=requireText(p.summary,'fictional summary',700);x.discharged_at=stamp();return commit('PATIENT_DISCHARGED',x.id);
  }
  case 'invoices':{
   allow('Billing');if(!p)return [...s.invoices].reverse().map(x=>visibleInvoice(s,x));
   lookupPatient(p.patientId);
   if(p.admissionId&&lookup(s,'admissions',p.admissionId).patient_id!==p.patientId)fail('Choose this patient’s admission.');
   if(!Array.isArray(p.items)||!p.items.length||p.items.length>25)fail('Add at least one line.');
   const items=p.items.map(i=>{const q=Number(i.quantity);if(!Number.isInteger(q)||q<1||q>100)fail('Enter a quantity between 1 and 100.');return {category:requireText(i.category,'category'),description:requireText(i.description,'description'),quantity:q,unit_price:amount(i.price)};});
   const x={id:id(),patient_id:p.patientId,admission_id:p.admissionId||null,number:number('INV',s.nextInvoice++,5),created_at:stamp(),items,total:items.reduce((a,i)=>a+i.quantity*i.unit_price,0),paid:0,receipts:[]};
   s.invoices.push(x);return commit('INVOICE_CREATED',x.id,visibleInvoice(s,x));
  }
  case 'payments':{
   allow('Billing');const x=lookup(s,'invoices',p.id),value=amount(p.amount);
   if(value>x.total-x.paid)fail('Payment exceeds the outstanding balance.',409);
   const r={number:number('RCPT',s.nextReceipt++,5),amount:value,created_at:stamp()};x.receipts.push(r);x.paid+=value;
   return commit('PAYMENT_RECORDED',x.id,{number:r.number});
  }
  case 'prescriptions':allow('Doctor');return [...s.prescriptions].reverse().filter(x=>x.author_id===u.id).map(x=>visibleRx(s,x));
  case 'prescriptions/start':{
   allow('Doctor');const visit=myVisit(p.appointmentId);if(visit.status!=='Completed')fail('Complete the consultation first.',409);
   const versions=s.prescriptions.filter(x=>x.appointment_id===visit.id);if(versions.some(x=>x.status==='Draft'))fail('A draft already exists.',409);
   const prev=versions.at(-1);
   const x={id:id(),appointment_id:visit.id,author_id:u.id,revision:(prev?.revision??0)+1,status:'Draft',medications:structuredClone(prev?.medications??[]),instructions:prev?.instructions??'',finalized_at:null};
   s.prescriptions.push(x);return commit('PRESCRIPTION_DRAFT_CREATED',x.id,x);
  }
  case 'prescriptions/save':{
   allow('Doctor');const x=myRx(p.id);
   if(!Array.isArray(p.medications)||p.medications.length>12)fail('Use up to 12 fictional lines.');
   x.medications=p.medications.map(i=>({name:requireText(i.name,'fictional medication'),dose:requireText(i.dose,'example dose text'),frequency:requireText(i.frequency,'example frequency'),duration:requireText(i.duration,'example duration'),instructions:String(i.instructions??'').slice(0,180)}));
   x.instructions=String(p.instructions??'').slice(0,500);return commit('PRESCRIPTION_DRAFT_SAVED',x.id);
  }
  case 'prescriptions/finalize':{
   allow('Doctor');const x=myRx(p.id);if(!x.medications.length)fail('Save one fictional line first.',409);
   x.status='Final';x.finalized_at=stamp();return commit('PRESCRIPTION_FINALIZED',x.id);
  }
  default:fail('Demo action is not available.',404);
 }
 }};

