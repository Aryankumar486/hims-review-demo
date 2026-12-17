import { randomBytes } from 'node:crypto';
import { openClinic } from './clinic.mjs';
import { config } from './config.mjs';
process.umask(0o077);
const email='owner@example.test',password=randomBytes(21).toString('base64url');
const app=await openClinic(config());
try{await app.bootstrap({name:'Practice Clinic Owner',email,password});console.log('Local evaluation account\nEmail: '+email+'\nTemporary password: '+password+'\nKeep it private. Use fictional records only.');}finally{app.close();}
