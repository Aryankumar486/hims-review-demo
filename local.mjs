import http from 'node:http';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,pbkdf2Sync} from 'node:crypto';
import worker from './worker/index.js';
export const passwordHash=(pass,salt=randomBytes(16))=>salt.toString('hex')+':'+pbkdf2Sync(pass,salt,100000,32,'sha256').toString('hex');
export function makeApp({dbPath='hims.sqlite',admin,reception}={}){
 if(!admin||!reception)throw new Error('Set HIMS_ADMIN_PASSWORD and HIMS_RECEPTION_PASSWORD.');
 const sql=new DatabaseSync(dbPath);sql.exec(readFileSync(new URL('./drizzle/0001.sql',import.meta.url),'utf8'));
 const DB={prepare(query){
  const st=sql.prepare(query);
  const bind=(...values)=>({first:async()=>st.get(...values),run:async()=>({meta:{changes:st.run(...values).changes}})});
  return {...bind(),bind};
 }};
 const env={DB,HIMS_ADMIN_HASH:passwordHash(admin),HIMS_RECEPTION_HASH:passwordHash(reception)};
 return {fetch:req=>worker.fetch(req,env),close:()=>sql.close()};
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){
 const app=makeApp({dbPath:process.env.HIMS_DB_PATH??'hims.sqlite',admin:process.env.HIMS_ADMIN_PASSWORD,reception:process.env.HIMS_RECEPTION_PASSWORD});
 const port=Number(process.env.PORT??3000);
 http.createServer(async(req,res)=>{
  try{
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>12000){res.writeHead(413);res.end();return;}chunks.push(chunk);}
   const host=process.env.PUBLIC_ORIGIN??('http://'+req.headers.host);
   const input=new Request(new URL(req.url,host),{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})});
   const response=await app.fetch(input);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(500);res.end('Request failed');}
 }).listen(port,'0.0.0.0',()=>console.log('HIMS listening on port '+port));
}
