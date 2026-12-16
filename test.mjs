import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {makeApp} from './local.mjs';
test('Reviewer journey, permissions, conflicts and persistence',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'hims-'));
 const dbPath=join(dir,'db.sqlite'), passwords={admin:'test-password-A',reception:'test-password-R'};
 let app=makeApp({dbPath,...passwords});
 const req=async(path,data,cookie)=>{
  const r=await app.fetch(new Request('http://localhost'+path,{method:data===undefined?'GET':'POST',headers:{'content-type':'application/json',...(cookie?{cookie}:{})},...(data===undefined?{}:{body:JSON.stringify(data)})}));
  return {r,j:await r.json()};
 };
 const auth=async(email,password)=>{
  const {r}=await req('/api/login',{email,password});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0];
 };
 const act=async(role,op,data,status=200)=>{const {r,j}=await req('/api/actions/'+op,data,role);assert.equal(r.status,status,JSON.stringify(j));return j.result??j;};
 try{
  assert.equal((await app.fetch(new Request('http://localhost/'))).status,200);
  assert.equal((await req('/api/state')).r.status,401);
  assert.equal((await req('/api/login',{email:'admin@hims.demo',password:'bad'})).r.status,401);
  const rec=await auth('reception@hims.demo',passwords.reception),admin=await auth('admin@hims.demo',passwords.admin);
  const demo={age:32,gender:'Not specified',phone:'000-0000',address:'Demo Street',emergency:'Demo contact'};
  const p=await act(rec,'patient',{name:'Ravi Demo',...demo}),p2=await act(rec,'patient',{name:'Meera Demo',...demo});
  assert.notEqual(p.uhid,p2.uhid);
  const visit={patientId:p.id,doctorId:'doc1',slot:'2026-12-17T10:30',reason:'Training example'};
  const a=await act(rec,'appointment',visit);
  await act(rec,'appointment',{...visit,patientId:p2.id},409);
  await act(rec,'appointment-status',{appointmentId:a.id,status:'Checked-in'});
  const consult={appointmentId:a.id,diagnosis:'Simulated finding',notes:'Training consultation'};
  await act(rec,'consultation',consult,403);await act(admin,'consultation',consult);
  const admit={patientId:p.id,doctorId:'doc1',bedId:'bed1',reason:'Demo observation'};
  const ipd=await act(rec,'admission',admit);
  await act(rec,'admission',{...admit,patientId:p2.id},409);
  await act(rec,'charge',{admissionId:ipd.id,type:'Room / Bed',label:'One day',amount:'800.50'});
  await act(rec,'charge',{admissionId:ipd.id,type:'Consultation',label:'Visit',amount:'200.25'});
  const discharge={admissionId:ipd.id,diagnosis:'Simulated finding',summary:'Fictional discharge'};
  await act(rec,'discharge',discharge,403);await act(admin,'discharge',discharge,409);
  await act(rec,'payment',{admissionId:ipd.id,amount:'200.00',mode:'UPI'});
  let {j}=await req('/api/state',undefined,admin);
  assert.equal(j.admissions[0].bill.balance,80075);
  assert.equal(j.admissions[0].bill.status,'Partially Paid');
  await act(rec,'payment',{admissionId:ipd.id,amount:'800.76',mode:'Cash'},409);
  await act(rec,'payment',{admissionId:ipd.id,amount:'800.75',mode:'Cash'});
  await act(admin,'discharge',discharge);
  app.close();app=makeApp({dbPath,...passwords});
  ({j}=await req('/api/state',undefined,admin));
  assert.equal(j.beds.find(b=>b.id==='bed1').status,'Available');
  assert.equal(j.admissions[0].status,'Discharged');
  assert.equal(j.appointments[0].status,'Completed');
  assert.equal(j.admissions[0].bill.balance,0);
  await req('/api/logout',{},admin);
  assert.equal((await req('/api/state',undefined,admin)).r.status,401);
 }finally{app.close();rmSync(dir,{recursive:true,force:true});}
});
