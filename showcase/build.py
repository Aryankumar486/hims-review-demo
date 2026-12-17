import json,re,shutil,sys
from pathlib import Path
root=Path(__file__).resolve().parent.parent
clinic=root/'clinic'
out=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else root/'showcase-dist'
out.mkdir(parents=True,exist_ok=True)
def write(n,s):(out/n).write_text(s)
app=(clinic/'app.js').read_text()
def swap(regex,replacement):
 global app
 app,n=re.subn(regex,lambda m:replacement,app,count=1)
 if n!=1:raise ValueError(regex)
swap(r'const printLink=.*?;\n','''const printLink=(kind,id,label)=>'<a class="action" href="/print.html?kind='+encodeURIComponent(kind)+'&amp;id='+encodeURIComponent(id)+'">'+label+'</a>';
''')
swap(r'async function api\(path,data\)\{[\s\S]*?\n\}',"async function api(path,data){return window.HIMS_SHOWCASE.call(path,data);}")
landing='''<section class="showcase-hero"><span class="eyebrow">INTERACTIVE CLINIC DEMO</span><h1>From front desk to billing.</h1><p>Try HIMS with sample patients. Pick a role and see its own dashboard. No account, installation, or password required.</p><div class="demo-roles"><button data-role="Reception"><b>Reception</b><span>Register, book and assign beds</span></button><button data-role="Doctor"><b>Doctor</b><span>Consult, prescribe and discharge</span></button><button data-role="Billing"><b>Billing</b><span>View invoices, payments and PDFs</span></button><button data-role="Admin"><b>Admin</b><span>Explore staff roles and audit history</span></button></div></section><section class="demo-tips"><h2>Try it in two minutes</h2><ol><li>Choose <strong>Reception</strong> to look up Ravi Demo or register a fictional patient.</li><li>In <strong>Doctor</strong>, open Ravi’s sample prescription or complete Meera’s demo appointment.</li><li>In <strong>Billing</strong>, open Ravi’s itemised invoice and choose <strong>Save as PDF</strong> from the print dialog.</li></ol><p>Use <strong>Switch role</strong> to change screens. Changes stay in this browser and don’t sync to other devices.</p></section>'''
swap(r'function login\(\)\{[^\n]*\}',"function login(){user=null;logout.hidden=true;content.innerHTML="+json.dumps(landing)+";}")
swap(r'\+val\(\x27Temporary password \(14\+ characters\)\x27,\x27password\x27,\x27type="password" autocomplete="new-password" minlength="14"\x27\)',"")
swap(r'load\(\)\.catch\(err=>notice\(err\.message,true\)\);\s*$',"""
content.addEventListener('click',async event=>{
 const b=event.target.closest('[data-role]');if(!b)return;
 try{window.HIMS_SHOWCASE.choose(b.dataset.role);await load();notice(b.dataset.role+' demo opened.');}
 catch(err){notice(err.message,true);}
});
document.querySelector('#demo-reset').addEventListener('click',()=>{
 if(confirm('Reset only the sample data saved in this browser?')){window.HIMS_SHOWCASE.reset();login();notice('Sample data reset.');}
});
load().catch(err=>notice(err.message,true));
""")
write('app.js',app)
shutil.copyfile(root/'showcase'/'adapter.js',out/'showcase.js')
shutil.copyfile(clinic/'print.mjs',out/'print.mjs')
write('style.css',(clinic/'style.css').read_text()+"""
.showcase-hero{padding:clamp(18px,5vw,56px);background:linear-gradient(155deg,#0b3436,#1c6257);color:#fff;border:0;box-shadow:0 16px 36px #113a3622}.showcase-hero .eyebrow{color:#b7e4cf}.showcase-hero h1{font-size:clamp(2rem,6vw,3.8rem);letter-spacing:-.035em;margin:9px 0}.showcase-hero p{max-width:42rem;color:#e1f3ef}.demo-roles{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,167px),1fr));gap:10px;margin-top:19px}.demo-roles button{text-align:left;background:#effcf4;color:#164338;border-radius:12px;padding:13px}.demo-roles button:hover{background:#d5f4df}.demo-roles b,.demo-roles span{display:block}.demo-roles span{font-size:.78rem;font-weight:500;margin-top:4px}.demo-tips{margin-top:15px}.demo-tips li{padding:4px 0}.site-actions{display:flex;gap:8px;flex-wrap:wrap}.site-actions button{padding:6px 8px;font-size:.9rem}.ghost{background:#253f42}.screen-only a{display:inline-block;margin-right:12px;color:#14594d}.paper table{table-layout:fixed}.paper td{word-break:break-word}button[hidden]{display:none}
""")
policy="default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; img-src 'self'"
def shell(title,extras,body):
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><title>'+title+'</title><link rel="stylesheet" href="/style.css">'+extras+'</head>'+body+'</html>'
write('index.html',shell('HIMS Client Demo','<script defer src="/showcase.js"></script><script defer src="/app.js"></script>','<body><header><div><strong>HIMS</strong><span> / CLIENT DEMO</span></div><div class="site-actions"><button type="button" class="ghost" id="demo-reset">Reset demo</button><button type="button" id="logout" hidden>Switch role</button></div></header><main><aside>FICTIONAL DATA ONLY · NOT FOR PATIENT CARE</aside><p id="status" role="status" aria-live="polite"></p><div id="content"><p>Loading demo…</p></div></main></body>'))
write('print.html',shell('HIMS Demo Document','<script defer src="/showcase.js"></script><script type="module" src="/render-print.mjs"></script>','<body class="document"><main class="paper"><p>Opening the sample document…</p></main></body>'))
write('render-print.mjs',"""import {invoiceHTML,prescriptionHTML} from './print.mjs';
try{
 const query=new URLSearchParams(location.search),kind=query.get('kind');
 const data=window.HIMS_SHOWCASE.print(kind,query.get('id'));
 const source=kind==='invoice'?invoiceHTML(data):prescriptionHTML(data);
 const doc=new DOMParser().parseFromString(source,'text/html');
 document.title=doc.title;
 document.body.replaceChildren(document.importNode(doc.body.querySelector('main'),true));
 const back=document.createElement('a');back.href='/';back.textContent='Back to HIMS demo';
 const bar=document.querySelector('.screen-only');bar.prepend(back);
 document.querySelector('#print').addEventListener('click',()=>window.print());
}catch(err){
 const main=document.querySelector('main'),p=document.createElement('p'),a=document.createElement('a');
 p.textContent=err.message;a.href='/';a.textContent='Back to HIMS demo';main.replaceChildren(p,a);
}
""")
