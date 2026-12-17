import http from 'node:http';
import {openClinic} from './clinic.mjs';
import {config} from './config.mjs';
process.umask(0o077);
const port=Number(process.env.PORT??4000);
const clinic=await openClinic(config());
const host='127.0.0.1';
const origin='http://'+host+':'+port;
http.createServer(async (req,res)=>{
 try {
  if(req.headers.host!==host+':'+port&&req.headers.host!=='localhost:'+port){res.writeHead(403);res.end('Local use only.');return;}
  if(!req.url?.startsWith('/')||req.url.startsWith('//')){res.writeHead(400);res.end();return;}
  const chunks=[]; let size=0;for await(const c of req){size+=c.length;if(size>16000){res.writeHead(413);res.end();return;}chunks.push(c);}
  const url=new URL(req.url,'http://'+req.headers.host);
  const result=await clinic.fetch(new Request(url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(chunks)})}));
  res.writeHead(result.status,Object.fromEntries(result.headers));res.end(Buffer.from(await result.arrayBuffer()));
 } catch {res.writeHead(500);res.end('Request failed.');}
}).listen(port,host,()=>console.log('Evaluation only. Open '+origin+' (fictional data only).'));
