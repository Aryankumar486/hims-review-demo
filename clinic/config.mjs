import { mkdirSync } from 'node:fs';
import { resolve,dirname } from 'node:path';
export function config(){
 const filename=resolve(process.env.CLINIC_DB??'data/demo-clinic.sqlite');
 mkdirSync(dirname(filename),{recursive:true,mode:0o700});
 return {filename,clinicName:process.env.CLINIC_NAME??'Practice Clinic (Fictional)'};
}
