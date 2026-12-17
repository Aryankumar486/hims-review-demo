import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import { page } from './ui.mjs';
import { invoiceHTML, prescriptionHTML } from './print.mjs';
const derive=promisify(scrypt);
const hash=t=>createHash('sha256').update(t).digest('hex');
const dud='0'.repeat(32);
const roles=['Admin','Reception','Doctor','Billing'];
const itemCategories=['Consultation','Room / Bed','Procedure','Lab','Pharmacy','Other'];
const code=(prefix,n)=>prefix+'-'+String(n).padStart(5,'0');
const ttl=8*60*60*1000;
const fail=(code,message)=>{throw Object.assign(new Error(message),{code})};
const field=(v,name,max=160)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max)fail(400,'Invalid '+name);return v.trim()};
const mail=v=>{const s=field(v,'email',160).toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s))fail(400,'Invalid email');return s;};
const strength=v=>{if(typeof v!=='string'||v.length<14||v.length>160)fail(400,'Use 14–160 characters for the password.');return v};
const stamp=()=>new Date().toISOString();
const cents=(v,allowZero=false)=>{const m=/^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(String(v));const n=m?Number(m[1])*100+Number((m[2]??'').padEnd(2,'0')):-1;if(n<0||(!allowZero&&!n))fail(400,'Invalid amount');return n;};
const security={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
const answer=(data,status=200,other={})=>new Response(JSON.stringify(data),{status,headers:{...security,'content-type':'application/json; charset=utf-8',...other}});
const cookie=(token,lifetime)=>'clinic_session='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+lifetime;
function body(req){return req.text().then(s=>{if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')??''))fail(415,'JSON required.');if(s.length>16000)fail(413,'Request too large.');try{const x=JSON.parse(s);if(!x||Array.isArray(x)||typeof x!=='object')throw 0;return x}catch{fail(400,'Invalid JSON.');}});}
export async function openClinic({filename,clinicName}){
 if(!filename||!clinicName)throw new Error('Clinic name and database file are mandatory.');
 const db=new DatabaseSync(filename);
 db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
 db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 const one=(s,...a)=>db.prepare(s).get(...a);
 const all=(s,...a)=>db.prepare(s).all(...a);
 const run=(s,...a)=>db.prepare(s).run(...a);
 run('INSERT OR IGNORE INTO clinic VALUES(1,?)',clinicName);
 if(one('SELECT name FROM clinic WHERE id=1').name!==clinicName){db.close();throw new Error('Database clinic name does not match. Use a different database file.');}
 const tx=f=>{db.exec('BEGIN IMMEDIATE');try{const b=f();db.exec('COMMIT');return b;}catch(e){db.exec('ROLLBACK');throw e}};
 const patientNoColumn="printf('HIMS-%04d', n.serial) AS patient_number";
 tx(()=>run('INSERT INTO patient_numbers(patient_id) SELECT p.id FROM patients p WHERE NOT EXISTS (SELECT 1 FROM patient_numbers n WHERE n.patient_id=p.id) ORDER BY p.created_at,p.id'));
 const log=(uid,event,subject=null)=>run('INSERT INTO audit(at,actor,event,subject) VALUES(?,?,?,?)',stamp(),uid,event,subject);
 const allow=(user,...rr)=>{if(!rr.includes(user.role))fail(403,'Your role cannot do that.');};
 const patient=id=>one('SELECT id, name, phone, created_at FROM patients WHERE id=?',id)||fail(404,'Patient not found.');
 async function newAccount(p,actor=null){
  const email=mail(p.email),name=field(p.name,'staff name'),password=strength(p.password);
  if(!roles.includes(p.role))fail(400,'Choose a staff role.');
  const id=randomUUID(),salt=randomBytes(16).toString('hex'),secret=(await derive(password,salt,64)).toString('hex');
  return tx(()=>{if(one('SELECT id FROM staff WHERE email=?',email))fail(409,'Staff email already exists.');
    run('INSERT INTO staff(id,email,name,role,salt,secret) VALUES(?,?,?,?,?,?)',id,email,name,p.role,salt,secret);log(actor,'STAFF_CREATED',id);return{id,email,name,role:p.role};});
 }
 const recent=new Map();
 function checkRate(key,clock=Date.now()){
  if(recent.size>1024)for(const [k,x] of recent)if(x.until<=clock)recent.delete(k);
  if(recent.size>4096&&!recent.has(key))fail(429,'Too many attempts. Try again later.');
  let x=recent.get(key);if(!x||x.until<=clock){x={n:0,until:clock+15*60*1000};recent.set(key,x);}
  if(++x.n>8)fail(429,'Too many attempts. Try again later.');
 }
 const visible=()=>({Admin:'Staff & audit',Reception:'Patient registration & appointments',Doctor:'My appointments',Billing:'Invoices & payments'});
 return {close:()=>db.close(), bootstrap:async p=>{if(one('SELECT id FROM staff LIMIT 1'))throw new Error('Staff already configured.');return newAccount({...p,role:'Admin'});},async fetch(req){
  try {
   const u=new URL(req.url),path=u.pathname,m=req.method;
   if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname))return answer({error:'This build is restricted to local evaluation.'},403);
   if(path==='/'&&m==='GET')return new Response(page,{headers:{...security,'content-type':'text/html; charset=utf-8'}});
   if(['/app.js','/style.css','/print.js'].includes(path)&&m==='GET'){const f=path.slice(1);return new Response(readFileSync(new URL(f,import.meta.url)),{headers:{...security,'content-type':f.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8'}});}
   if(m==='POST'&&req.headers.get('origin')!==u.origin)fail(403,'Request origin rejected.');
   if(path==='/api/login'&&m==='POST'){
    const p=await body(req), email=mail(p.email);
    checkRate('login:system');checkRate('login:'+email);
    if(typeof p.password!=='string'||p.password.length>160)fail(401,'Email or password is incorrect.');
    const a=one('SELECT * FROM staff WHERE email=?',email), secret=await derive(p.password,a?.salt??dud,64);
    if(!a?.active||!timingSafeEqual(secret,Buffer.from(a.secret,'hex')))fail(401,'Email or password is incorrect.');
    const t=randomBytes(32).toString('hex');
    tx(()=>{run('DELETE FROM sessions WHERE expires<=?',Date.now());run('INSERT INTO sessions VALUES(?,?,?)',hash(t),a.id,Date.now()+ttl);log(a.id,'SIGNED_IN');});
    recent.delete('login:'+email);recent.delete('login:system');
    return answer({role:a.role},200,{'set-cookie':cookie(t,ttl/1000)});
   }
   const token=(req.headers.get('cookie')??'').match(/(?:^|;\s*)clinic_session=([0-9a-f]{64})(?:;|$)/)?.[1];
   const key=token?hash(token):'';
   const user=one('SELECT s.id,s.name,s.role FROM staff s JOIN sessions n ON n.staff_id=s.id WHERE n.token=? AND n.expires>? AND s.active=1',key,Date.now());
   if(!user)fail(401,'Sign in first.');
   const invoicePrint=path.match(new RegExp('^/print/invoice/([a-f0-9-]{36})$'));
   if(invoicePrint&&m==='GET'){
    allow(user,'Billing');const id=invoicePrint[1];
    const html=tx(()=>{
      const invoice=one("SELECT i.rowid AS serial,i.id,i.created_at,i.total,i.paid,p.name AS patient,printf('HIMS-%04d',n.serial) AS patient_number FROM invoices i JOIN patients p ON p.id=i.patient_id JOIN patient_numbers n ON n.patient_id=p.id WHERE i.id=?",id);
      if(!invoice)fail(404,'Invoice not found.');
      invoice.number=code('INV',invoice.serial);
      const items=all('SELECT category,description,quantity,unit_price FROM invoice_items WHERE invoice_id=? ORDER BY rowid',id);
      const receipts=all('SELECT rowid AS serial,amount,created_at FROM payments WHERE invoice_id=? ORDER BY rowid',id).map(x=>({...x,number:code('RCPT',x.serial)}));
      log(user.id,'INVOICE_PRINT_VIEW',id);return invoiceHTML({clinic:clinicName,invoice,items,receipts});
    });return new Response(html,{headers:{...security,'content-type':'text/html; charset=utf-8'}});
   }
   const prescriptionPrint=path.match(new RegExp('^/print/prescription/([a-f0-9-]{36})$'));
   if(prescriptionPrint&&m==='GET'){
    allow(user,'Doctor');const id=prescriptionPrint[1];
    const html=tx(()=>{
      const rx=one("SELECT r.*,p.name AS patient,printf('HIMS-%04d',n.serial) AS patient_number,s.name AS doctor FROM prescriptions r JOIN appointments a ON a.id=r.appointment_id JOIN patients p ON p.id=a.patient_id JOIN patient_numbers n ON n.patient_id=p.id JOIN staff s ON s.id=r.author_id WHERE r.id=? AND r.status='Final' AND r.author_id=? AND a.doctor_id=?",id,user.id,user.id);
      if(!rx)fail(404,'A finalized prescription was not found for this doctor.');
      const latest=!one("SELECT id FROM prescriptions WHERE appointment_id=? AND status='Final' AND revision>?",rx.appointment_id,rx.revision);
      log(user.id,'PRESCRIPTION_PRINT_VIEW',id);return prescriptionHTML({clinic:clinicName,prescription:{...rx,medications:JSON.parse(rx.medications)},latest});
    });return new Response(html,{headers:{...security,'content-type':'text/html; charset=utf-8'}});
   }
   if(path==='/api/logout'&&m==='POST'){tx(()=>{run('DELETE FROM sessions WHERE token=?',key);log(user.id,'SIGNED_OUT');});return answer({ok:true},200,{'set-cookie':cookie('',0)});}
   if(path==='/api/me'&&m==='GET')return answer({clinic:clinicName,id:user.id,name:user.name,role:user.role,view:visible()[user.role]});
   if(path==='/api/staff'&&m==='GET'){allow(user,'Admin');return answer(all('SELECT id,email,name,role,active FROM staff ORDER BY name'));}
   if(path==='/api/staff'&&m==='POST'){allow(user,'Admin');return answer(await newAccount(await body(req),user.id),201);}
   if(path==='/api/staff/disable'&&m==='POST'){allow(user,'Admin');const p=await body(req),id=field(p.id,'staff id');if(id===user.id)fail(409,'Cannot disable your current account.');tx(()=>{if(!run('UPDATE staff SET active=0 WHERE id=? AND active=1',id).changes)fail(404,'Active account not found.');run('DELETE FROM sessions WHERE staff_id=?',id);log(user.id,'STAFF_DISABLED',id);});return answer({ok:true});}
   if(path==='/api/audit'&&m==='GET'){allow(user,'Admin');return answer(all('SELECT a.at,s.name AS actor,a.event,a.subject FROM audit a LEFT JOIN staff s ON s.id=a.actor ORDER BY a.id DESC LIMIT 100'));}
   if(path==='/api/doctors'&&m==='GET'){allow(user,'Reception');return answer(all("SELECT id,name FROM staff WHERE role='Doctor' AND active=1 ORDER BY name"));}
   if(path==='/api/patients'&&m==='GET'){allow(user,'Reception');const result=tx(()=>{const result=all('SELECT p.id,p.name,p.phone,p.created_at,'+patientNoColumn+' FROM patients p JOIN patient_numbers n ON n.patient_id=p.id ORDER BY p.created_at DESC,n.serial DESC LIMIT 100');for(const p of result)log(user.id,'PATIENT_READ',p.id);return result;});return answer(result);}
   if(path==='/api/patients'&&m==='POST'){allow(user,'Reception');const p=await body(req),name=field(p.name,'patient name'),phone=field(p.phone,'fictional contact',40),id=randomUUID();
    const serial=tx(()=>{run('INSERT INTO patients VALUES(?,?,?,?)',id,name,phone,stamp());const answer=run('INSERT INTO patient_numbers(patient_id) VALUES(?)',id);log(user.id,'PATIENT_CREATED',id);return answer.lastInsertRowid;});return answer({id,name,phone,patient_number:'HIMS-'+String(serial).padStart(4,'0')},201);}
   if(path==='/api/appointments'&&m==='GET'){
    allow(user,'Reception','Doctor');
    return answer(tx(()=>{let list=user.role==='Doctor'?all('SELECT a.id,a.slot,a.status,p.id AS patient_id,p.name AS patient,a.note FROM appointments a JOIN patients p ON p.id=a.patient_id WHERE a.doctor_id=? ORDER BY a.slot LIMIT 100',user.id):all('SELECT a.id,a.slot,a.status,p.name AS patient,s.name AS doctor FROM appointments a JOIN patients p ON p.id=a.patient_id JOIN staff s ON s.id=a.doctor_id ORDER BY a.slot LIMIT 100');if(user.role==='Doctor')for(const a of list){log(user.id,'PATIENT_READ',a.patient_id);}return list;}));
   }
   if(path==='/api/appointments'&&m==='POST'){allow(user,'Reception');const p=await body(req),pid=field(p.patientId,'patient id'),did=field(p.doctorId,'doctor id'),slot=field(p.slot,'slot',16),id=randomUUID();
    if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(slot)||!Number.isFinite(new Date(slot).valueOf()))fail(400,'Choose an appointment date and time.');
    tx(()=>{patient(pid);if(!one("SELECT id FROM staff WHERE id=? AND role='Doctor' AND active=1",did))fail(404,'Doctor not found.');
    if(one('SELECT id FROM appointments WHERE doctor_id=? AND slot=?',did,slot))fail(409,'Doctor already booked for that time.');
    run('INSERT INTO appointments(id,patient_id,doctor_id,slot) VALUES(?,?,?,?)',id,pid,did,slot);log(user.id,'APPOINTMENT_BOOKED',id);});return answer({id},201);}
   if(path==='/api/notes'&&m==='POST'){allow(user,'Doctor');const p=await body(req),id=field(p.id,'appointment id'),note=field(p.note,'fictional note',700);
    tx(()=>{if(!run("UPDATE appointments SET note=?,status='Completed' WHERE id=? AND doctor_id=? AND status='Booked'",note,id,user.id).changes)fail(404,'An open appointment was not found for this doctor.');log(user.id,'CONSULTATION_RECORDED',id);});return answer({ok:true});}
   if(path==='/api/prescriptions'&&m==='GET'){
    allow(user,'Doctor');return answer(tx(()=>{
      const rows=all("SELECT r.id,r.appointment_id,r.revision,r.supersedes_id,r.status,r.medications,r.instructions,r.created_at,r.finalized_at,p.name AS patient,printf('HIMS-%04d',n.serial) AS patient_number,s.name AS doctor FROM prescriptions r JOIN appointments a ON a.id=r.appointment_id JOIN patients p ON p.id=a.patient_id JOIN patient_numbers n ON n.patient_id=p.id JOIN staff s ON s.id=r.author_id WHERE a.doctor_id=? AND r.author_id=? ORDER BY a.slot DESC,r.revision DESC LIMIT 250",user.id,user.id);
      for(const row of rows)log(user.id,'PRESCRIPTION_READ',row.id);
      return rows.map(row=>({...row,medications:JSON.parse(row.medications)}));
    }));
   }
   if(path==='/api/prescriptions/start'&&m==='POST'){
    allow(user,'Doctor');const p=await body(req),appointmentId=field(p.appointmentId,'appointment id'),id=randomUUID();
    return answer(tx(()=>{
      if(!one("SELECT id FROM appointments WHERE id=? AND doctor_id=? AND status='Completed'",appointmentId,user.id))fail(404,'Complete an assigned consultation before starting a prescription.');
      if(one("SELECT id FROM prescriptions WHERE appointment_id=? AND status='Draft'",appointmentId))fail(409,'This appointment already has a draft.');
      const previous=one("SELECT id,revision,medications,instructions FROM prescriptions WHERE appointment_id=? AND author_id=? AND status='Final' ORDER BY revision DESC LIMIT 1",appointmentId,user.id);
      const revision=previous?previous.revision+1:1;
      run('INSERT INTO prescriptions(id,appointment_id,author_id,revision,supersedes_id,medications,instructions,created_at) VALUES(?,?,?,?,?,?,?,?)',id,appointmentId,user.id,revision,previous?.id??null,previous?.medications??'[]',previous?.instructions??'',stamp());
      log(user.id,previous?'PRESCRIPTION_REVISION_STARTED':'PRESCRIPTION_DRAFT_CREATED',id);return {id,revision};
    }),201);
   }
   if(path==='/api/prescriptions/save'&&m==='POST'){
    allow(user,'Doctor');const p=await body(req),id=field(p.id,'draft id');
    const optional=(v,n,len)=>v==null||v===''?'':field(v,n,len);
    if(!Array.isArray(p.medications)||p.medications.length>12)fail(400,'Enter up to 12 fictional medication lines.');
    const medications=p.medications.map(x=>{
      if(!x||typeof x!=='object'||Array.isArray(x))fail(400,'Invalid medication row.');
      return {name:field(x.name,'fictional medication name',100),dose:field(x.dose,'dose text',80),frequency:field(x.frequency,'frequency text',80),duration:field(x.duration,'duration text',80),instructions:optional(x.instructions,'line instructions',180)};
    });
    const instructions=optional(p.instructions,'instructions',500);
    tx(()=>{
      if(!run("UPDATE prescriptions SET medications=?,instructions=? WHERE id=? AND author_id=? AND status='Draft' AND EXISTS(SELECT 1 FROM appointments WHERE appointments.id=prescriptions.appointment_id AND doctor_id=?)",JSON.stringify(medications),instructions,id,user.id,user.id).changes)
        fail(404,'An editable draft was not found for this doctor.');
      log(user.id,'PRESCRIPTION_DRAFT_SAVED',id);
    });return answer({ok:true});
   }
   if(path==='/api/prescriptions/finalize'&&m==='POST'){
    allow(user,'Doctor');const p=await body(req),id=field(p.id,'draft id');
    tx(()=>{
      const r=one("SELECT r.medications FROM prescriptions r JOIN appointments a ON a.id=r.appointment_id WHERE r.id=? AND r.author_id=? AND a.doctor_id=? AND r.status='Draft'",id,user.id,user.id);
      if(!r)fail(404,'An editable draft was not found for this doctor.');
      if(!JSON.parse(r.medications).length)fail(409,'Save at least one fictional medication line before finalizing.');
      run("UPDATE prescriptions SET status='Final',finalized_at=? WHERE id=?",stamp(),id);
      log(user.id,'PRESCRIPTION_FINALIZED',id);
    });return answer({ok:true});
   }
   if(path==='/api/beds'&&m==='GET'){allow(user,'Reception','Doctor');return answer(all(
    "SELECT b.id,b.label,CASE WHEN EXISTS(SELECT 1 FROM admissions a WHERE a.bed_id=b.id AND a.discharged_at IS NULL) THEN 'Occupied' ELSE 'Available' END AS status FROM beds b ORDER BY b.id"));}
   if(path==='/api/admissions'&&m==='GET'){
    allow(user,'Reception','Doctor','Billing');return answer(tx(()=>{
      const cols=user.role==='Doctor'?'a.id, a.reason, a.summary, a.admitted_at, a.discharged_at, p.name AS patient, b.label AS bed':user.role==='Reception'?'a.id, a.admitted_at, a.discharged_at, p.name AS patient, b.label AS bed':'a.id, a.patient_id, a.discharged_at, p.name AS patient';
      const q='SELECT '+cols+' FROM admissions a JOIN patients p ON p.id=a.patient_id JOIN beds b ON b.id=a.bed_id';
      const rows=user.role==='Doctor'?all(q+' WHERE a.doctor_id=? ORDER BY a.admitted_at DESC LIMIT 100',user.id):all(q+' ORDER BY a.admitted_at DESC LIMIT 100');
      for(const row of rows)log(user.id,'ADMISSION_READ',row.id);return rows;
    }));
   }
   if(path==='/api/admissions'&&m==='POST'){
    allow(user,'Reception');const p=await body(req),pid=field(p.patientId,'patient id'),did=field(p.doctorId,'doctor id'),bed=field(p.bedId,'bed'),reason=field(p.reason,'fictional admission reason'),id=randomUUID();
    tx(()=>{patient(pid);if(!one("SELECT id FROM staff WHERE id=? AND role='Doctor' AND active=1",did))fail(404,'Doctor not found.');
      if(!one('SELECT id FROM beds WHERE id=?',bed))fail(404,'Bed not found.');
      if(!one("SELECT id FROM appointments WHERE patient_id=? AND doctor_id=? AND status='Completed'",pid,did))fail(409,'Record a consultation with this doctor first.');
      if(one('SELECT id FROM admissions WHERE (patient_id=? OR bed_id=?) AND discharged_at IS NULL',pid,bed))fail(409,'The bed or patient already has an active admission.');
      run('INSERT INTO admissions(id,patient_id,doctor_id,bed_id,reason,admitted_at) VALUES(?,?,?,?,?,?)',id,pid,did,bed,reason,stamp());log(user.id,'PATIENT_ADMITTED',id);
    });return answer({id},201);
   }
   if(path==='/api/discharge'&&m==='POST'){
    allow(user,'Doctor');const p=await body(req),id=field(p.id,'admission id'),summary=field(p.summary,'fictional discharge summary',700);
    tx(()=>{if(!one('SELECT id FROM admissions WHERE id=? AND doctor_id=? AND discharged_at IS NULL',id,user.id))fail(404,'No open admission is assigned to this doctor.');
      run('UPDATE admissions SET discharged_at=?,summary=? WHERE id=?',stamp(),summary,id);log(user.id,'PATIENT_DISCHARGED',id);
    });return answer({ok:true});
   }
   if(path==='/api/invoices'&&m==='GET'){allow(user,'Billing');return answer(tx(()=>{
    const rows=all('SELECT i.rowid AS serial,i.id,p.name AS patient,i.patient_id,i.total,i.paid FROM invoices i JOIN patients p ON p.id=i.patient_id ORDER BY i.created_at DESC LIMIT 100');
    return rows.map(row=>{log(user.id,'INVOICE_READ',row.id);return{...row,number:code('INV',row.serial),balance:row.total-row.paid,status:row.paid===row.total?'Paid':row.paid?'Partly paid':'Unpaid',
      items:all('SELECT category,description,quantity,unit_price FROM invoice_items WHERE invoice_id=? ORDER BY rowid',row.id),
      receipts:all('SELECT rowid AS serial,amount,created_at FROM payments WHERE invoice_id=? ORDER BY rowid',row.id).map(x=>({...x,number:code('RCPT',x.serial)}))};});
   }));}
   if(path==='/api/billing-patients'&&m==='GET'){allow(user,'Billing');return answer(tx(()=>{const rows=all('SELECT p.id,p.name,'+patientNoColumn+' FROM patients p JOIN patient_numbers n ON n.patient_id=p.id ORDER BY p.created_at DESC,n.serial DESC LIMIT 100');for(const row of rows)log(user.id,'BILLING_PATIENT_LOOKUP',row.id);return rows;}));}
   if(path==='/api/invoices'&&m==='POST'){
    allow(user,'Billing');const p=await body(req),pid=field(p.patientId,'patient id'),id=randomUUID();
    if(!Array.isArray(p.items)||!p.items.length||p.items.length>25)fail(400,'Add between 1 and 25 bill lines.');
    const items=p.items.map(x=>{
      if(!x||typeof x!=='object'||!itemCategories.includes(x.category))fail(400,'Choose a valid charge category.');
      const description=field(x.description,'charge description',160),quantity=Number(x.quantity),price=cents(x.price);
      if(!Number.isInteger(quantity)||quantity<1||quantity>100)fail(400,'Quantity must be 1 to 100.');
      return {category:x.category,description,quantity,price};
    });
    const amount=items.reduce((total,x)=>total+x.quantity*x.price,0);
    const number=tx(()=>{
      patient(pid);if(p.admissionId&&!one('SELECT id FROM admissions WHERE id=? AND patient_id=?',p.admissionId,pid))fail(409,'Select an admission for this patient.');
      const serial=run('INSERT INTO invoices(id,patient_id,total,created_at) VALUES(?,?,?,?)',id,pid,amount,stamp()).lastInsertRowid;
      for(const x of items)run('INSERT INTO invoice_items VALUES(?,?,?,?,?,?)',randomUUID(),id,x.category,x.description,x.quantity,x.price);
      if(p.admissionId)run('INSERT INTO admission_invoices VALUES(?,?)',p.admissionId,id);
      log(user.id,'INVOICE_CREATED',id);return code('INV',serial);
    });return answer({id,number,total:amount},201);
   }
   if(path==='/api/payments'&&m==='POST'){allow(user,'Billing');const p=await body(req),id=field(p.id,'invoice id'),amount=cents(p.amount);
    const number=tx(()=>{if(!run('UPDATE invoices SET paid=paid+? WHERE id=? AND total-paid>=?',amount,id,amount).changes)fail(409,'Invoice not found or payment larger than outstanding amount.');const receipt=run('INSERT INTO payments VALUES(?,?,?,?)',randomUUID(),id,amount,stamp()).lastInsertRowid;log(user.id,'PAYMENT_RECORDED',id);return code('RCPT',receipt);});
    return answer({ok:true,number});
   }
   fail(404,'Page not found.');
  }catch(e){if(typeof e.code==='number')return answer({error:e.message},e.code);return answer({error:'Unable to complete this request.'},500);}
 }};
}

