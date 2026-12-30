// Backups locais: a senha fica somente na memória da sessão.
const encode=new TextEncoder(),decode=new TextDecoder();
const bytesTo64=bytes=>{let text='';for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(text);};
const from64=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
async function keyFor(password,salt){
 if(typeof password!=='string'||password.length<12)throw Error('Use uma senha de backup com pelo menos 12 caracteres.');
 const material=await crypto.subtle.importKey('raw',encode.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function encryptBackup(data,password){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),key=await keyFor(password,salt);
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encode.encode(JSON.stringify(data)));
 return {formato:'pedro-du-corte-backup-1',salt:bytesTo64(salt),iv:bytesTo64(iv),dados:bytesTo64(new Uint8Array(cipher))};
}
export async function decryptBackup(payload,password){
 if(payload?.formato!=='pedro-du-corte-backup-1'||typeof payload.dados!=='string'||typeof payload.salt!=='string'||typeof payload.iv!=='string')throw Error('Arquivo de backup inválido.');
 try{const salt=from64(payload.salt),iv=from64(payload.iv);if(salt.length!==16||iv.length!==12)throw Error('Formato inválido.');const key=await keyFor(password,salt);const result=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,from64(payload.dados));return JSON.parse(decode.decode(result));}catch{throw Error('Senha incorreta ou arquivo danificado.');}
}
function openVault(){
 return new Promise((resolve,reject)=>{const req=indexedDB.open('pedro-du-corte-backups',1);req.onupgradeneeded=()=>req.result.createObjectStore('copies',{keyPath:'day'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(Error('Armazenamento local indisponível.'));req.onblocked=()=>reject(Error('Feche outras abas antigas do painel.'));});
}
export async function listLocalBackups(){
 const db=await openVault();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('copies','readonly'),r=tx.objectStore('copies').getAll();r.onsuccess=()=>resolve(r.result.sort((a,b)=>b.day.localeCompare(a.day)));r.onerror=()=>reject(r.error);});}finally{db.close();}
}
export async function saveLocalBackup(day,payload){
 const db=await openVault();try{await new Promise((resolve,reject)=>{const tx=db.transaction('copies','readwrite'),s=tx.objectStore('copies');s.put({day,payload});const r=s.getAllKeys();r.onsuccess=()=>{const old=r.result.sort().reverse().slice(3);for(const k of old)s.delete(k);};tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Não foi possível guardar o backup.'));});}finally{db.close();}
}
