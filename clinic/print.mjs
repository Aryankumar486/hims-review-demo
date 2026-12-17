const e=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inr=n=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(n/100);
const date=s=>s?new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'}).format(new Date(s))+' IST':'';
const table=(heads,rows)=>'<table><thead><tr>'+heads.map(s=>'<th scope="col">'+e(s)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(s=>'<td>'+e(s)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
const row=(label,value)=>'<dt>'+e(label)+'</dt><dd>'+e(value)+'</dd>';
const page=(title,clinic,warning,html)=>'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+e(title)+'</title><link rel="stylesheet" href="/style.css"><script defer src="/print.js"></script></head><body class="document"><main class="paper"><div class="screen-only"><button id="print" type="button">Print / Save PDF</button><p>Choose “Save as PDF” in the browser print dialog.</p></div><p class="doc-warning">'+e(warning)+'</p><p class="doc-clinic">'+e(clinic)+'</p><h1>'+e(title)+'</h1>'+html+'</main></body></html>';
export function invoiceHTML({clinic,invoice,items,receipts}){
 const b=invoice.total-invoice.paid;
 const summary='<dl>'+row('Invoice number',invoice.number)+row('Issue date',date(invoice.created_at))+row('Patient',invoice.patient)+row('Patient number',invoice.patient_number)+row('Status',b===0?'Paid':invoice.paid?'Partly paid':'Unpaid')+'</dl>';
 const lines=items.length?table(['Category','Description','Qty','Unit price','Amount'],items.map(x=>[x.category,x.description,x.quantity,inr(x.unit_price),inr(x.quantity*x.unit_price)])):'<p>Historical invoice: no item details were recorded.</p>';
 const totals='<h2>Totals</h2><dl>'+row('Invoice total',inr(invoice.total))+row('Paid',inr(invoice.paid))+row('Balance due',inr(b))+'</dl>';
 const payments=receipts.length?table(['Receipt','Date','Amount'],receipts.map(x=>[x.number,date(x.created_at),inr(x.amount)])):'<p>No payments recorded.</p>';
 return page('Invoice '+invoice.number,clinic,'DEMO INVOICE · NOT A TAX INVOICE · FICTIONAL DATA ONLY',summary+lines+totals+'<h2>Payment history</h2>'+payments);
}
export function prescriptionHTML({clinic,prescription:r,latest}){
 const summary='<dl>'+row('Patient',r.patient)+row('Patient number',r.patient_number)+row('Doctor',r.doctor)+row('Finalized',date(r.finalized_at))+row('Revision',r.revision)+'</dl>';
 const items=table(['Fictional medication','Dose text','Frequency','Duration','Instructions'],r.medications.map(x=>[x.name,x.dose,x.frequency,x.duration,x.instructions]));
 return page('Prescription demo · V'+r.revision,clinic,'FICTIONAL TRAINING DOCUMENT · NOT VALID FOR TREATMENT'+(latest?'':' · HISTORICAL VERSION'),summary+items+(r.instructions?'<h2>Notes</h2><p class="keep-lines">'+e(r.instructions)+'</p>':''));
}
