const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const bad=m=>fail(400,m), conflict=m=>fail(409,m);
const must=(item,msg)=>item||fail(404,msg);
const txt=(v,n,max=180)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)bad(n+' is required (max '+max+' characters).');return v.trim()};
const opt=(v,n,max=180)=>v==null||v===''?'':txt(v,n,max);
const one=(v,values,label)=>{if(!values.includes(v))bad('Choose a valid '+label+'.');return v};
const list=['Booked','Confirmed','Checked-in','Completed','Cancelled'];
const id=()=>crypto.randomUUID();
const now=()=>new Date().toISOString();
const find=(arr,key,label)=>must(arr.find(x=>x.id===key),label+' not found.');
const money=v=>{const m=/^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(String(v));if(!m)bad('Enter a valid amount with at most two decimal places.');return +m[1]*100+Number((m[2]??'').padEnd(2,'0'))};
const bill=a=>{const subtotal=a.items.reduce((s,x)=>s+x.amount,0),paid=a.payments.reduce((s,x)=>s+x.amount,0);return {subtotal,total:subtotal,paid,balance:subtotal-paid,status:paid>=subtotal&&subtotal>0?'Paid':paid>0?'Partially Paid':'Unpaid'}};
export const seed=()=>({next:1,patients:[],doctors:[{id:'doc1',name:'Dr. Mira Sen (demo)',department:'General Medicine',availability:'Mon–Sat 09:00–17:00'},{id:'doc2',name:'Dr. Dev Roy (demo)',department:'Orthopaedics',availability:'Mon–Fri 10:00–16:00'}],appointments:[],consultations:[],beds:[{id:'bed1',ward:'General',room:'101',number:'101-A',status:'Available'},{id:'bed2',ward:'General',room:'101',number:'101-B',status:'Available'},{id:'bed3',ward:'Observation',room:'201',number:'201-A',status:'Maintenance'}],admissions:[]});
export function snapshot(d){return {...d,admissions:d.admissions.map(a=>({...a,bill:bill(a)}))};}
export function perform(d,role,action,p){
 const admin=()=>{if(role!=='Admin')fail(403,'This action requires an Admin account.')};
 const patient=()=>find(d.patients,p.patientId,'Patient');
 const appt=()=>find(d.appointments,p.appointmentId,'Appointment');
 const admission=()=>{const a=find(d.admissions,p.admissionId,'Admission');if(a.status!=='Admitted')conflict('This admission is already closed.');return a};
 switch(action){
 case 'patient': {
  const age=Number(p.age);if(p.age==null||p.age===''||!Number.isInteger(age)||age<0||age>130)bad('Enter a valid age.');
  const fields={name:txt(p.name,'Name'),age,gender:one(p.gender,['Female','Male','Other','Not specified'],'gender'),phone:txt(p.phone,'Phone',35),address:txt(p.address,'Address',300),emergency:txt(p.emergency,'Emergency contact',100)};
  if(p.patientId){const x=patient();Object.assign(x,fields);return x;}
  const x={id:id(),uhid:'HIMS-'+String(d.next++).padStart(4,'0'),createdAt:now(),...fields};d.patients.push(x);return x;}
 case 'doctor': {
  admin();const fields={name:txt(p.name,'Name'),department:txt(p.department,'Department / speciality'),availability:txt(p.availability,'Availability')};
  if(p.doctorId){const x=find(d.doctors,p.doctorId,'Doctor');Object.assign(x,fields);return x;}
  const x={id:id(),...fields};d.doctors.push(x);return x;}
 case 'appointment': {
  const pat=patient(),doc=find(d.doctors,p.doctorId,'Doctor'),slot=txt(p.slot,'Date and time',16);
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(slot)||!Number.isFinite(Date.parse(slot)))bad('Enter a valid appointment slot.');
  if(d.appointments.some(x=>x.doctorId===doc.id&&x.slot===slot&&x.status!=='Cancelled'))conflict('This doctor already has an appointment at that time.');
  const x={id:id(),patientId:pat.id,doctorId:doc.id,department:doc.department,slot,reason:txt(p.reason,'Reason'),status:'Booked'};d.appointments.push(x);return x;}
 case 'appointment-status': {
  const a=appt(),target=one(p.status,list,'appointment status');
  const next={Booked:['Confirmed','Checked-in','Cancelled'],Confirmed:['Checked-in','Cancelled'],'Checked-in':['Cancelled']};
  if(!next[a.status]?.includes(target))conflict('That status change is not available. Record a consultation to finish the visit.');a.status=target;return a;}
 case 'consultation': {
  admin();const a=appt();if(['Cancelled','Completed'].includes(a.status))conflict('That appointment cannot be consulted.');
  const x={id:id(),appointmentId:a.id,patientId:a.patientId,doctorId:a.doctorId,diagnosis:txt(p.diagnosis,'Symptoms or diagnosis',400),notes:txt(p.notes,'Visit notes',600),advice:opt(p.advice,'Advice',400),prescription:opt(p.prescription,'Prescription items',400),at:now()};d.consultations.push(x);a.status='Completed';return x;}
 case 'bed': {
  admin();const b=find(d.beds,p.bedId,'Bed');if(b.status==='Occupied')conflict('Release the bed through discharge.');b.status=one(p.status,['Available','Cleaning','Maintenance'],'bed status');return b;}
 case 'admission': {
  const pat=patient(),doc=find(d.doctors,p.doctorId,'Doctor'),b=find(d.beds,p.bedId,'Bed');
  if(b.status!=='Available')conflict('This bed is not available.');
  if(d.admissions.some(a=>a.patientId===pat.id&&a.status==='Admitted'))conflict('Patient already has an active admission.');
  const x={id:id(),patientId:pat.id,doctorId:doc.id,department:doc.department,bedId:b.id,admittedAt:now(),reason:txt(p.reason,'Admission reason'),status:'Admitted',items:[],payments:[]};b.status='Occupied';d.admissions.push(x);return x;}
 case 'charge': {
  const a=admission(),amount=money(p.amount);if(amount===0)bad('Charge must be more than zero.');
  const x={id:id(),type:one(p.type,['Consultation','Room / Bed','Procedure','Lab','Pharmacy','Other'],'charge type'),label:txt(p.label,'Description'),amount};a.items.push(x);return x;}
 case 'payment': {
  const a=admission(),amount=money(p.amount);if(amount===0||amount>bill(a).balance)conflict('Payment must be positive and no more than the outstanding balance.');
  const x={id:id(),amount,mode:one(p.mode,['Cash','Card','UPI','Bank transfer'],'payment mode'),reference:opt(p.reference,'Reference',80),at:now()};a.payments.push(x);return x;}
 case 'discharge': {
  admin();const a=admission();if(!a.items.length)conflict('Add bill items before discharge.');if(bill(a).balance>0)conflict('Settle pending dues before discharge.');
  a.discharge={at:now(),diagnosis:txt(p.diagnosis,'Diagnosis',400),summary:txt(p.summary,'Discharge summary',600),advice:opt(p.advice,'Advice',400),followUp:opt(p.followUp,'Follow-up',220)};a.status='Discharged';find(d.beds,a.bedId,'Bed').status='Available';return a;}
 default: fail(404,'Action not found.');
 }
}
