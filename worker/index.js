import {seed,snapshot,perform} from './core.js';
import {html} from './ui.js';
const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const bytes=s=>Uint8Array.from(s.match(/../g)??[],x=>parseInt(x,16));
async function valid(password,hash){
 if(typeof password!=='string'||password.length>200||!hash)return false;
 const [salt,expected]=hash.split(':');
 if(!/^[a-f0-9]{32}$/.test(salt)||!/^[a-f0-9]{64}$/.test(expected))return false;
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const actual=hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:100000},key,256));
 let diff=0;for(let i=0;i<64;i++)diff|=actual.charCodeAt(i)^expected.charCodeAt(i);return diff===0;
}
const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"};
const js=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,'content-type':'application/json; charset=utf-8',...extra}});
const tokenFrom=r=>(r.headers.get('cookie')??'').match(/(?:^|;\s*)hims_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const cookie=(value,secure,age)=>'hims_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':'');
async function readState(db){
 await db.prepare('INSERT OR IGNORE INTO workspace(id, data) VALUES(1, ?)').bind(JSON.stringify(seed())).run();
 return db.prepare('SELECT revision, data FROM workspace WHERE id=1').first();
}
async function body(r){
 if(!r.headers.get('content-type')?.startsWith('application/json'))throw Object.assign(new Error('Send a JSON request.'),{status:415});
 const raw=await r.text();if(raw.length>10000)throw Object.assign(new Error('Request is too large.'),{status:413});
 try{const val=JSON.parse(raw);if(!val||typeof val!=='object'||Array.isArray(val))throw new Error();return val;}catch{throw Object.assign(new Error('Invalid JSON object.'),{status:400});}
}
export default {async fetch(req,env){
 try{
  const u=new URL(req.url),p=u.pathname,secure=u.protocol==='https:';
  const db=env.DB;
  if(p==='/'&&req.method==='GET')return new Response(html,{headers:{...headers,'content-type':'text/html; charset=utf-8'}});
  if(p==='/api/health'&&req.method==='GET'){await db.prepare('SELECT 1 AS ok').first();return js({ok:true});}
  if(!p.startsWith('/api/'))return js({error:'Not found.'},404);
  if(req.method==='POST'&&req.headers.has('origin')&&req.headers.get('origin')!==u.origin)return js({error:'Origin not allowed.'},403);
  if(p==='/api/login'&&req.method==='POST'){
   const x=await body(req),accounts={
    'admin@hims.demo':['Admin',env.HIMS_ADMIN_HASH],
    'reception@hims.demo':['Reception',env.HIMS_RECEPTION_HASH]
   };
   const a=Object.hasOwn(accounts,x.email)?accounts[x.email]:null;
   if(!a||!(await valid(x.password,a[1])))return js({error:'Email or password is incorrect.'},401);
   const tok=hex(crypto.getRandomValues(new Uint8Array(32)));
   await db.prepare('DELETE FROM sessions WHERE expires <= ?').bind(Date.now()).run();
   await db.prepare('INSERT INTO sessions(token,role,expires) VALUES(?,?,?)').bind(await digest(tok),a[0],Date.now()+28800000).run();
   return js({role:a[0]},200,{'set-cookie':cookie(tok,secure,28800)});
  }
  const tok=tokenFrom(req),key=tok?await digest(tok):null;
  const session=key?await db.prepare('SELECT role FROM sessions WHERE token=? AND expires>?').bind(key,Date.now()).first():null;
  if(!session)return js({error:'Please sign in.'},401);
  if(p==='/api/logout'&&req.method==='POST'){
   await db.prepare('DELETE FROM sessions WHERE token=?').bind(key).run();
   return js({ok:true},200,{'set-cookie':cookie('',secure,0)});
  }
  if(p==='/api/state'&&req.method==='GET'){
   const row=await readState(db);return js({role:session.role,...snapshot(JSON.parse(row.data))});
  }
  if(p.startsWith('/api/actions/')&&req.method==='POST'){
   const data=await body(req), action=p.slice('/api/actions/'.length);
   for(let i=0;i<4;i++){
    const row=await readState(db),state=JSON.parse(row.data),result=perform(state,session.role,action,data);
    const update=await db.prepare('UPDATE workspace SET data=?, revision=revision+1 WHERE id=1 AND revision=?').bind(JSON.stringify(state),row.revision).run();
    if(update.meta.changes===1)return js({result});
   }
   return js({error:'Another change was saved. Try your action again.'},409);
  }
  return js({error:'Not found.'},404);
 }catch(e){if(!e.status)console.error(e);return js({error:e.status?e.message:'Server could not complete the request.'},e.status??500);}
}};
