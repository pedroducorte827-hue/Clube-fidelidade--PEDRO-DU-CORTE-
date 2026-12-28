export const GOAL=10;
export function normalizePhone(raw){let p=String(raw).replace(/\D/g,'');if(p.startsWith('55')&&(p.length===12||p.length===13))p=p.slice(2);if(!/^\d{10,11}$/.test(p))throw Error('Informe o WhatsApp com DDD (10 ou 11 dígitos).');return p;}
export function nextState(state,action){
 const fields=['carimbos','recompensas','total'];for(const k of fields)if(!Number.isSafeInteger(state[k])||state[k]<0)throw Error('Dados inválidos. Procure o administrador.');
 if(state.carimbos>=GOAL)throw Error('Cartão inválido.');
 let {carimbos,recompensas,total}=state;
 if(action==='carimbo'){carimbos++;total++;if(carimbos===GOAL){carimbos=0;recompensas++;}}
 else if(action==='resgate'){if(!recompensas)throw Error('Nenhuma recompensa disponível.');recompensas--;}
 else throw Error('Operação inválida.');
 return {carimbos,recompensas,total};
}
export function cardToken(){return crypto.randomUUID().replaceAll('-','');}
export function validToken(value){return /^[a-f0-9]{32}$/.test(value||'');}
export function whatsAppURL(phone,link){return 'https://wa.me/55'+normalizePhone(phone)+'?text='+encodeURIComponent('Olá! Este é seu cartão digital do Clube Fidelidade – Pedro Du Corte. Acompanhe seus carimbos e recompensas: '+link);}

export function assertDeletionOwner(current,token){
 if(!current||!validToken(token)||current.token!==token||current.excluindo!==true)throw Error('O cadastro mudou. Reabra o cliente antes de continuar.');
}
export async function deleteClientData(ops){
 await ops.mark();
 while(true){
  const refs=await ops.list();
  if(!refs.length)break;
  await ops.remove(refs);
 }
 await ops.finish();
}

export const DEFAULT_CONFIG=Object.freeze({nome:'Pedro Du Corte',meta:10,premio:'Corte grátis',logo:'',mensagem:'Olá, {nome}! Este é seu cartão digital do Clube Fidelidade – {barbearia}. Acompanhe seus carimbos e recompensas: {link}'});
export function validateConfig(value={}){
 const cfg={...DEFAULT_CONFIG,...value};
 cfg.nome=String(cfg.nome).trim();cfg.premio=String(cfg.premio).trim();cfg.mensagem=String(cfg.mensagem).trim();cfg.meta=Number(cfg.meta);
 if(!cfg.nome||cfg.nome.length>80||!cfg.premio||cfg.premio.length>100||!Number.isInteger(cfg.meta)||cfg.meta<1||cfg.meta>30||!cfg.mensagem.includes('{link}')||cfg.mensagem.length>700)throw Error('Informe nome, meta de 1 a 30, prêmio e mensagem com {link}.');
 if(cfg.logo&&(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(cfg.logo)||cfg.logo.length>205000))throw Error('Use uma imagem PNG, JPEG ou WebP de até 150 KB.');
 return {nome:cfg.nome,meta:cfg.meta,premio:cfg.premio,logo:cfg.logo||'',mensagem:cfg.mensagem};
}
export function cycle(state,config=DEFAULT_CONFIG){
 const meta=state.carimbos>0?(state.meta||10):config.meta;
 const premioCiclo=state.carimbos>0?(state.premioCiclo||'Corte grátis'):config.premio;
 return {meta,premioCiclo};
}
export function rewardGroups(state){
 if(Array.isArray(state.premios)&&state.premios.every(p=>typeof p.nome==='string'&&Number.isSafeInteger(p.quantidade)&&p.quantidade>0)&&state.premios.reduce((n,p)=>n+p.quantidade,0)===state.recompensas)return state.premios.map(p=>({...p}));
 return state.recompensas?[{nome:'Corte grátis',quantidade:state.recompensas}]:[];
}
export function configurableState(state,action,config=DEFAULT_CONFIG){
 let {carimbos,recompensas,total}=state;
 if(![carimbos,recompensas,total].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Dados inválidos.');
 const {meta,premioCiclo}=cycle(state,config);
 if(carimbos>=meta)throw Error('Cartão inválido.');
 const premios=rewardGroups(state);
 let premioRecebido='';
 if(action==='carimbo'){carimbos++;total++;if(carimbos===meta){carimbos=0;recompensas++;premioRecebido=premioCiclo;const last=premios[premios.length-1];if(last?.nome===premioCiclo)last.quantidade++;else premios.push({nome:premioCiclo,quantidade:1});}}
 else if(action==='resgate'){if(!recompensas)throw Error('Nenhuma recompensa disponível.');premioRecebido=premios[0].nome;recompensas--;if(--premios[0].quantidade===0)premios.shift();}
 else throw Error('Operação inválida.');
 return {state:{carimbos,recompensas,total,meta:carimbos===0?config.meta:meta,premioCiclo:carimbos===0?config.premio:premioCiclo,premios},premioRecebido};
}
export function customWhatsApp(cliente,link,config){
 const vars={nome:cliente.nome,barbearia:config.nome,link,carimbos:String(cliente.carimbos),meta:String(cycle(cliente,config).meta),recompensa:cycle(cliente,config).premioCiclo};
 const msg=config.mensagem.replace(/\{(nome|barbearia|link|carimbos|meta|recompensa)\}/g,(_,k)=>vars[k]);
 return 'https://wa.me/55'+normalizePhone(cliente.telefone)+'?text='+encodeURIComponent(msg);
}
