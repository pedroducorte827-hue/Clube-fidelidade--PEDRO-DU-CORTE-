import {todayBR,validDay,parseMoneyBR,formatMoney,validatePlan,makeCycle,planStatus,consumePlan,publicPlan,formatDay,lastValidDay} from './monthly.mjs';
import {normalizePhone,nextState,cardToken,validToken,whatsAppURL,assertDeletionOwner,deleteClientData,DEFAULT_CONFIG,validateConfig,cycle,rewardGroups,configurableState,customWhatsApp} from './logic.mjs';
const $=id=>document.getElementById(id);
const notice=(message)=>{ $('notice').textContent=message;$('notice').hidden=false; };
const clearNotice=()=>{$('notice').hidden=true};
const show=id=>{for(const n of ['loading','home','card','login','admin'])$(n).hidden=n!==id};
const adminMode=new URLSearchParams(location.search).get('admin')==='1';
const token=new URLSearchParams(location.hash.slice(1)).get('cartao');
let config={...DEFAULT_CONFIG},activeCard=null,logoDraft='',configReady=false;
let plans=[],planReady=false,stopPlans=null,editingPlan=null;
const adminEmail='pedroducorte827@gmail.com';
let busy=false, clients=[], selectedId=null, stopClients=null,stopHistory=null;
const dateFormat=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
function renderStamps(id,count,goal=config.meta){const root=$(id);root.replaceChildren();for(let i=0;i<goal;i++){const node=document.createElement('span');node.className='stamp'+(i<count?' filled':'');node.textContent=i<count?'✓':String(i+1);node.setAttribute('aria-label',i<count?'Carimbo conquistado':'Carimbo pendente');root.append(node);}}
function empty(root,msg){const p=document.createElement('p');p.className='empty';p.textContent=msg;root.append(p);}
function renderHistory(id,events){const root=$(id);root.replaceChildren();if(!events.length)return empty(root,'Nenhum atendimento registrado.');for(const e of events){const row=document.createElement('div');row.className='event';const info=document.createElement('div');const title=document.createElement('strong');title.textContent=e.tipo==='resgate'?(e.recompensa||'Corte grátis')+' resgatado':e.tipo==='plano_uso'?'Plano: '+e.servico:e.tipo==='plano_novo'?'Plano vinculado: '+e.servico:e.tipo==='plano_pagamento'?'Pagamento do plano atualizado':e.tipo==='plano_cancelado'?'Plano cancelado':e.servico||'Atendimento';const date=document.createElement('small');const raw=e.data?.toMillis?.()??e.data;date.textContent=Number.isFinite(raw)?dateFormat.format(raw):'Data indisponível';info.append(title,date);const qty=document.createElement('span');qty.textContent=e.tipo==='plano_uso'?(e.carimbou?(e.premio?'+1 prêmio':'+1 carimbo'):'1 uso'):e.tipo?.startsWith('plano_')?'':e.tipo==='resgate'?'−1 prêmio':e.premio?'+1 prêmio':'+1 carimbo';row.append(info,qty);root.append(row);}}
function errorMessage(e){const code=e?.code||'';if(code.includes('permission-denied'))return 'Acesso não autorizado. Confira as regras de segurança do Firebase.';if(code.includes('unavailable'))return 'Sem conexão com o banco. Tente novamente.';if(code.includes('popup-closed'))return 'Login cancelado. Tente novamente.';if(code.includes('unauthorized-domain'))return 'Domínio não autorizado no Firebase Authentication.';if(code.includes('operation-not-allowed'))return 'Ative o login pelo Google no Firebase.';return e?.message||'Erro inesperado. Tente novamente.'}
function updateButtons(){const c=clients.find(c=>c.id===selectedId);updatePlanButtons(c);const unavailable=busy||!c||!!c.excluindo||!configReady;$('editClient').querySelector('button').disabled=unavailable;$('configForm').querySelector('button[type=submit]').disabled=busy||!configReady;$('stamp').disabled=unavailable;$('redeem').disabled=unavailable||!c?.recompensas;$('copy').disabled=unavailable;$('whatsapp').disabled=unavailable;$('deleteClient').disabled=busy||!c;$('register').querySelector('button').disabled=busy||!configReady;$('logout').disabled=busy;}
async function action(fn){if(busy)return;busy=true;clearNotice();updateButtons();try{await fn()}catch(e){notice(errorMessage(e))}finally{busy=false;updateButtons()}}
function linkFor(t){const u=new URL(location.href);u.search='';u.hash='cartao='+t;return u.href;}
function renderClients(){const q=$('search').value.trim().toLowerCase();const root=$('list');root.replaceChildren();$('total').textContent=clients.length;$('totalStamps').textContent=clients.reduce((n,c)=>n+c.carimbos,0);$('totalRewards').textContent=clients.reduce((n,c)=>n+c.recompensas,0);const filtered=clients.filter(c=>c.nome.toLowerCase().includes(q)||c.telefone.includes(q));if(!filtered.length)empty(root,q?'Nenhum cliente encontrado.':'Cadastre seu primeiro cliente.');for(const c of filtered){const item=document.createElement('div');item.className='client';const info=document.createElement('div');const name=document.createElement('strong');name.textContent=c.nome;const meta=document.createElement('small');meta.textContent=c.excluindo?'Exclusão pendente — abra para concluir':c.telefone+' · '+c.carimbos+'/'+cycle(c,config).meta+' · '+c.recompensas+' prêmio(s)'+(c.plano?' · '+planStatus(c.plano):'');info.append(name,meta);const btn=document.createElement('button');btn.className='secondary';btn.textContent='Abrir';btn.onclick=()=>openClient(c.id);item.append(info,btn);root.append(item);} if(selectedId)renderDetail();}
function renderDetail(){const c=clients.find(c=>c.id===selectedId);if(!c){$('details').hidden=true;return;}$('details').hidden=false;$('detailName').textContent=c.nome;$('detailPhone').textContent=c.telefone+(c.ultimoAtendimento?.toMillis?' · Último atendimento: '+dateFormat.format(c.ultimoAtendimento.toMillis()):'');$('detailCount').textContent=c.carimbos;$('detailRewards').textContent=c.recompensas;const cy=cycle(c,config);$('detailGoal').textContent=cy.meta;renderStamps('detailStamps',c.carimbos,cy.meta);$('detailRewardNames').textContent=rewardNames(c);$('redeem').textContent=c.recompensas?'Resgatar: '+rewardGroups(c)[0].nome:'Resgatar recompensa';$('deleteClient').textContent=c.excluindo?'Concluir exclusão':'Excluir cliente';$('deletePending').hidden=!c.excluindo;renderClientPlan(c);updateButtons();}
let db,auth,doc,collection,onSnapshot,runTransaction,serverTimestamp,query,orderBy,limit,getDocsFromServer,setDoc,signOut,signInWithPopup,signInWithRedirect,GoogleAuthProvider;
function openClient(id){selectedId=id;renderDetail();const c=clients.find(c=>c.id===id);if(c){$('editName').value=c.nome;$('editPhone').value=c.telefone;$('planStart').value=todayBR();$('planPaid').checked=false;$('assignPlanBox').open=false;refreshPlanOptions(c.plano?.planoId);}stopHistory?.();$('history').replaceChildren();empty($('history'),'Carregando histórico…');stopHistory=onSnapshot(query(collection(db,'fidelidade_clientes',id,'historico'),orderBy('data','desc')),s=>renderHistory('history',s.docs.map(d=>d.data())),e=>notice(errorMessage(e)));$('details').scrollIntoView({behavior:'smooth',block:'start'});}
function resetAdmin(){stopClients?.();stopHistory?.();stopPlans?.();stopPlans=null;plans=[];planReady=false;editingPlan=null;$('plansPanel').hidden=true;stopClients=stopHistory=null;clients=[];selectedId=null;$('settings').hidden=true;$('details').hidden=true;$('list').replaceChildren();$('history').replaceChildren();}
function rewardNames(c){return rewardGroups(c).map(p=>p.quantidade+' × '+p.nome).join(' · ');}
function paintCard(){if(!activeCard)return;const c=activeCard;const cy=cycle(c,config);show('card');$('cardCount').textContent=c.carimbos;$('cardGoal').textContent=cy.meta;$('rewardCount').textContent=c.recompensas;renderStamps('stamps',c.carimbos,cy.meta);$('cardMessage').textContent=c.recompensas?'Você tem recompensa disponível!':'Faltam '+(cy.meta-c.carimbos)+' carimbos para ganhar: '+cy.premioCiclo;$('cardRewardNames').textContent=rewardNames(c);renderHistory('cardHistory',c.historico||[]);renderCustomerPlan(c.plano);}
function paintConfig(){document.title='Clube Fidelidade | '+config.nome;$('brandName').textContent=config.nome.toUpperCase();$('footerName').textContent=config.nome;const mark=$('brandmark');mark.replaceChildren();if(config.logo){const image=document.createElement('img');image.src=config.logo;image.alt='Logomarca';mark.append(image)}else mark.textContent='✂';$('welcomeRule').textContent='A cada '+config.meta+' atendimentos válidos, você ganha: '+config.premio+'.';renderStamps('sample',0,config.meta);if(activeCard)paintCard();if(adminMode&&clients.length)renderClients();}
function loadSettings(){ $('cfgName').value=config.nome;$('cfgGoal').value=config.meta;$('cfgReward').value=config.premio;$('cfgMessage').value=config.mensagem;logoDraft=config.logo;$('cfgLogo').value=''; }
async function init(){
 if(!adminMode&&!token){renderStamps('sample',0);show('home');}
 const version='13.5.1';const base='https://www.gstatic.com/firebasejs/'+version+'/firebase-';
 const [appSDK,authSDK,storeSDK]=await Promise.all([import(base+'app.js'),import(base+'auth.js'),import(base+'firestore.js')]);
 const app=appSDK.initializeApp({apiKey:'AIzaSyDQzx852vAcE9_Ij5W_f1ZKrQ3ui5FWzNI',authDomain:'pedro-du-corte.firebaseapp.com',projectId:'pedro-du-corte',storageBucket:'pedro-du-corte.firebasestorage.app',messagingSenderId:'1029820741223',appId:'1:1029820741223:web:5296027d0f26dcc19406c2'});
 ({doc,collection,onSnapshot,runTransaction,serverTimestamp,query,orderBy,limit,getDocsFromServer,setDoc}=storeSDK);({signOut,signInWithPopup,signInWithRedirect,GoogleAuthProvider}=authSDK);
 db=storeSDK.getFirestore(app);
 const configRef=doc(db,'fidelidade_config','publico');
 onSnapshot(configRef,s=>{try{config=validateConfig(s.exists()?s.data():DEFAULT_CONFIG);configReady=true;paintConfig();updateButtons()}catch(e){notice(errorMessage(e))}},e=>{if(adminMode)notice('Não foi possível carregar as configurações: '+errorMessage(e));});
 if(!adminMode){
  if(!token)return;
  if(!validToken(token)){show('home');notice('Link do cartão inválido. Solicite um novo ao barbeiro.');return;}
  onSnapshot(doc(db,'fidelidade_cartoes',token),s=>{if(!s.exists()){activeCard=null;show('home');renderStamps('sample',0);notice('Cartão não encontrado. Confira o link.');return;}activeCard=s.data();paintCard();},e=>{show('home');notice(errorMessage(e))});return;
 }
 $('mode').textContent='Administração';auth=authSDK.getAuth(app);
 authSDK.onAuthStateChanged(auth,async user=>{resetAdmin();if(!user){show('login');return;}if(user.email!==adminEmail||!user.emailVerified||!user.providerData.some(p=>p.providerId==='google.com')){await signOut(auth);notice('Esta conta não tem acesso administrativo.');return;}show('admin');loadPlans();stopClients=onSnapshot(collection(db,'fidelidade_clientes'),s=>{clients=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));renderClients();},e=>notice(errorMessage(e)));});
 authSDK.getRedirectResult(auth).catch(e=>notice(errorMessage(e)));
 $('signIn').onclick=async()=>{clearNotice();$('signIn').disabled=true;try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});try{await signInWithPopup(auth,provider)}catch(e){if(e.code==='auth/popup-blocked')await signInWithRedirect(auth,provider);else throw e}}catch(e){notice(errorMessage(e))}finally{$('signIn').disabled=false}};
 $('logout').onclick=()=>action(async()=>{await signOut(auth);notice('Sessão encerrada.')});
 bindMonthly();
 $('toggleSettings').onclick=()=>{const box=$('settings');box.hidden=!box.hidden;if(!box.hidden){$('plansPanel').hidden=true;loadSettings();box.scrollIntoView({behavior:'smooth'});}};
 $('cfgLogo').onchange=async()=>{const file=$('cfgLogo').files[0];if(!file)return;if(file.size>150*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){notice('Escolha uma imagem PNG, JPEG ou WebP de até 150 KB.');$('cfgLogo').value='';return;}try{logoDraft=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});notice('Logomarca selecionada. Salve as configurações.')}catch{notice('Não foi possível ler a imagem.')}};
 $('removeLogo').onclick=()=>{logoDraft='';$('cfgLogo').value='';notice('A logomarca será removida ao salvar.');};
 $('configForm').onsubmit=e=>{e.preventDefault();action(async()=>{if(!configReady)throw Error('Aguarde o carregamento das configurações.');const draft=validateConfig({nome:$('cfgName').value,meta:$('cfgGoal').value,premio:$('cfgReward').value,mensagem:$('cfgMessage').value,logo:logoDraft});await setDoc(configRef,draft);notice('Configurações salvas.');})};
 const phoneRef=phone=>doc(db,'fidelidade_telefones',phone);
 const legacyRef=phone=>doc(db,'fidelidade_clientes',phone);
 $('register').onsubmit=e=>{e.preventDefault();action(async()=>{const nome=$('name').value.trim();if(nome.length<2)throw Error('Informe o nome do cliente.');const telefone=normalizePhone($('phone').value);const token=cardToken();const id=cardToken();const ref=doc(db,'fidelidade_clientes',id),cardRef=doc(db,'fidelidade_cartoes',token);const state={carimbos:0,recompensas:0,total:0,meta:config.meta,premioCiclo:config.premio,premios:[]};await runTransaction(db,async tx=>{const exists=await tx.get(ref);const cardExists=await tx.get(cardRef);const phone=await tx.get(phoneRef(telefone));const legacy=await tx.get(legacyRef(telefone));if(phone.exists()||(legacy.exists()&&legacy.data().telefone===telefone))throw Error('Já existe um cliente com esse telefone.');if(exists.exists()||cardExists.exists())throw Error('Tente cadastrar novamente.');tx.set(phoneRef(telefone),{cliente:id});tx.set(ref,{nome,telefone,token,...state,criadoEm:serverTimestamp()});tx.set(cardRef,{...state,historico:[]});});$('register').reset();notice('Cliente cadastrado com sucesso. Abra o cadastro para compartilhar o link.');})};
 $('editClient').onsubmit=e=>{e.preventDefault();const c=clients.find(c=>c.id===selectedId);if(!c||c.excluindo)return;action(async()=>{const nome=$('editName').value.trim(),telefone=normalizePhone($('editPhone').value);if(nome.length<2)throw Error('Informe o nome do cliente.');const ref=doc(db,'fidelidade_clientes',c.id);await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||snap.data().token!==c.token||snap.data().excluindo)throw Error('Reabra o cliente.');const old=snap.data();const current=await tx.get(phoneRef(old.telefone));const target=await tx.get(phoneRef(telefone));const legacy=await tx.get(legacyRef(telefone));if((target.exists()&&target.data().cliente!==c.id)||(legacy.exists()&&legacy.id!==c.id&&legacy.data().telefone===telefone))throw Error('Já existe um cliente com esse telefone.');if(old.telefone!==telefone&&current.exists()&&current.data().cliente===c.id)tx.delete(phoneRef(old.telefone));tx.set(phoneRef(telefone),{cliente:c.id});tx.update(ref,{nome,telefone});});notice('Dados do cliente atualizados. O link permanece o mesmo.');})};

 $('search').oninput=renderClients;
 $('closeDetail').onclick=()=>{selectedId=null;stopHistory?.();stopHistory=null;$('details').hidden=true};
 async function mutate(tipo){const id=selectedId;if(!id)return;const service=$('service').value;await action(async()=>{const ref=doc(db,'fidelidade_clientes',id),eventRef=doc(collection(db,'fidelidade_clientes',id,'historico'));await runTransaction(db,async tx=>{const s=await tx.get(ref);if(!s.exists())throw Error('Cliente não encontrado.');const old=s.data();if(old.excluindo)throw Error('Exclusão em andamento.');if(!validToken(old.token))throw Error('Cartão inválido.');const cr=doc(db,'fidelidade_cartoes',old.token);const cs=await tx.get(cr);if(!cs.exists())throw Error('Cartão não encontrado.');const cfgSnap=await tx.get(configRef);const currentConfig=validateConfig(cfgSnap.exists()?cfgSnap.data():DEFAULT_CONFIG);const result=configurableState(old,tipo,currentConfig);const n=result.state;const event={tipo,servico:tipo==='resgate'?result.premioRecebido:service,recompensa:result.premioRecebido,premio:tipo==='carimbo'&&n.recompensas>old.recompensas,data:Date.now()};const historico=[event,...(cs.data().historico||[])].slice(0,30);tx.update(ref,{...n,ultimoAtendimento:serverTimestamp()});tx.update(cr,{...n,historico});tx.set(eventRef,{...event,data:serverTimestamp()});});notice(tipo==='carimbo'?'Carimbo registrado com sucesso.':'Recompensa resgatada.');});}
 $('stamp').onclick=()=>{if(!busy&&confirm('Confirmar um atendimento válido para este cliente?'))mutate('carimbo')};
 $('redeem').onclick=()=>{if(!busy&&confirm('Confirmar o resgate da recompensa disponível?'))mutate('resgate')};
 $('copy').onclick=async()=>{const c=clients.find(c=>c.id===selectedId);if(!c||c.excluindo)return;try{await navigator.clipboard.writeText(linkFor(c.token));notice('Link copiado.')}catch{prompt('Copie o link do cliente:',linkFor(c.token))}};
 $('whatsapp').onclick=()=>{const c=clients.find(c=>c.id===selectedId);if(c&&!c.excluindo)window.open(customWhatsApp(c,linkFor(c.token),config),'_blank','noopener,noreferrer')};
 $('deleteClient').onclick=()=>{
  const c=clients.find(c=>c.id===selectedId);
  if(busy||!c)return;
  if(!confirm('Excluir permanentemente '+c.nome+' ('+c.telefone+')? O cartão, histórico, carimbos e recompensas serão apagados. Esta ação não pode ser desfeita.'))return;
  action(async()=>{
   const ref=doc(db,'fidelidade_clientes',c.id);
   const historyRef=collection(db,'fidelidade_clientes',c.id,'historico');
   const cardRef=doc(db,'fidelidade_cartoes',c.token);
   try{
    await deleteClientData({
     mark:()=>runTransaction(db,async tx=>{
      const snap=await tx.get(ref);if(!snap.exists())throw Error('Cliente não encontrado.');
      const current=snap.data();
      if(!validToken(current.token)||current.token!==c.token)throw Error('O cadastro foi alterado. Reabra o cliente.');
      tx.update(ref,{excluindo:true});tx.delete(cardRef);
     }),
     list:async()=>{const result=await getDocsFromServer(query(historyRef,limit(200)));return result.docs.map(d=>d.ref)},
     remove:refs=>runTransaction(db,async tx=>{
      const snap=await tx.get(ref);assertDeletionOwner(snap.exists()?snap.data():null,c.token);
      for(const event of refs)tx.delete(event);
     }),
     finish:()=>runTransaction(db,async tx=>{
      const snap=await tx.get(ref);assertDeletionOwner(snap.exists()?snap.data():null,c.token);const phone=phoneRef(snap.data().telefone);const mapping=await tx.get(phone);if(mapping.exists()&&mapping.data().cliente===c.id)tx.delete(phone);
      tx.delete(ref);
     }),
    });
   }catch(e){throw Error('Não foi possível concluir a exclusão. '+errorMessage(e)+' Se o cadastro indicar exclusão pendente, abra-o e tente concluir.')}
   if(selectedId===c.id){selectedId=null;stopHistory?.();stopHistory=null;$('details').hidden=true}
   notice('Cliente, cartão e histórico excluídos.');
  });
 };

}
function updatePlanButtons(c){
 const locked=busy||!c||!!c.excluindo;
 const p=c?.plano;
 $('planForm').querySelector('button[type=submit]').disabled=busy||!planReady;
 $('assignPlan').querySelector('button[type=submit]').disabled=locked||!planReady||!plans.some(x=>x.ativo);
 $('usePlan').disabled=locked||planStatus(p)!=='Ativo';
 $('payPlan').disabled=locked||!p||p.cancelado||planStatus(p)==='Vencido'||(p.pago&&p.usados>0);
 $('cancelPlan').disabled=locked||!p||p.cancelado;
}
function refreshPlanOptions(preferred){
 const select=$('choosePlan'),old=preferred||select.value;select.replaceChildren();
 for(const plan of plans.filter(p=>p.ativo)){const o=document.createElement('option');o.value=plan.id;o.textContent=plan.nome+' · '+formatMoney(plan.preco)+' · '+plan.limite+' usos';select.append(o)}
 if([...select.options].some(o=>o.value===old))select.value=old;
 if(!select.options.length){const o=document.createElement('option');o.value='';o.textContent='Cadastre um plano mensal primeiro';select.append(o);}
}
function renderPlans(){
 const root=$('planList');root.replaceChildren();
 if(!plans.length)empty(root,'Nenhum plano cadastrado.');
 for(const p of plans){const row=document.createElement('div');row.className='plan-item';const text=document.createElement('div');const title=document.createElement('strong');title.textContent=p.nome;const detail=document.createElement('small');detail.textContent=formatMoney(p.preco)+' / mês · '+p.limite+' usos · '+p.servico+(p.ativo?'':' · Desativado');text.append(title,detail);const btn=document.createElement('button');btn.type='button';btn.className='secondary';btn.textContent='Editar';btn.onclick=()=>editPlan(p);row.append(text,btn);root.append(row);}
 refreshPlanOptions(clients.find(c=>c.id===selectedId)?.plano?.planoId);updateButtons();
}
function editPlan(p=null){
 editingPlan=p?.id||null;$('planFormTitle').textContent=p?'Editar plano':'Criar plano';$('planName').value=p?.nome||'';$('planPrice').value=p?(p.preco/100).toFixed(2).replace('.',','):'';$('planLimit').value=p?.limite||'';$('planService').value=p?.servico||'Corte';$('planStamp').checked=p?.carimba??true;$('planActive').checked=p?.ativo??true;
 if(p)$('planForm').scrollIntoView({behavior:'smooth',block:'start'});
}
function loadPlans(){stopPlans?.();stopPlans=onSnapshot(collection(db,'fidelidade_planos'),snap=>{plans=snap.docs.map(x=>({id:x.id,...x.data()})).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));planReady=true;renderPlans()},e=>notice(errorMessage(e)));}
function percentUsed(p){return Math.max(0,Math.min(100,Math.round(100*p.usados/p.limite)))+'%';}
function renderClientPlan(c){
 const p=c?.plano;$('clientPlanUsage').hidden=!p;
 $('clientPlanTitle').textContent=p?p.nome+' · '+planStatus(p):'Sem plano mensal';
 $('clientPlanSummary').textContent=p?formatMoney(p.preco)+' · '+p.servico+' · '+p.usados+' de '+p.limite+' usados · '+formatDay(p.inicio)+' a '+formatDay(lastValidDay(p.fim))+(p.pago?' · Pago':' · Pagamento pendente'):'Vincule um plano cadastrado ao cliente para controlar os atendimentos do mês.';
 if(p){$('clientPlanProgress').style.width=percentUsed(p);$('payPlan').textContent=p.pago?'Marcar pagamento pendente':'Confirmar pagamento';$('cancelPlan').textContent=p.cancelado?'Plano cancelado':'Cancelar plano';}
}
function renderCustomerPlan(p){
 $('customerPlan').hidden=!p;
 if(!p)return;
 const status=planStatus(p);
 $('customerPlanName').textContent=p.nome;$('customerPlanStatus').textContent=status+' · '+p.servico;
 $('customerPlanRemaining').textContent=status==='Ativo'?Math.max(0,p.limite-p.usados):'0';
 $('customerPlanProgress').style.width=percentUsed(p);
 $('customerPlanDates').textContent=p.usados+' de '+p.limite+' utilizados · Válido de '+formatDay(p.inicio)+' até '+formatDay(lastValidDay(p.fim));
}
function bindMonthly(){
 $('togglePlans').onclick=()=>{$('plansPanel').hidden=!$('plansPanel').hidden;if(!$('plansPanel').hidden){$('settings').hidden=true;editPlan();$('plansPanel').scrollIntoView({behavior:'smooth'});}};
 $('closePlans').onclick=()=>{$('plansPanel').hidden=true};
 $('newPlan').onclick=()=>editPlan();
 $('planForm').onsubmit=e=>{e.preventDefault();const id=editingPlan||cardToken();action(async()=>{const data=validatePlan({nome:$('planName').value,preco:parseMoneyBR($('planPrice').value),limite:$('planLimit').value,servico:$('planService').value,carimba:$('planStamp').checked,ativo:$('planActive').checked});await setDoc(doc(db,'fidelidade_planos',id),{...data,atualizadoEm:serverTimestamp()});editPlan();notice('Plano mensal salvo. Assinaturas existentes permanecem com as condições contratadas.');})};
 $('assignPlan').onsubmit=e=>{
  e.preventDefault();const c=clients.find(x=>x.id===selectedId);if(!c||c.excluindo)return;
  const planId=$('choosePlan').value,start=$('planStart').value,paid=$('planPaid').checked;
  if(!validDay(start)||!planId){notice('Escolha um plano e uma data de início válida.');return;}
  if(c.plano&&!c.plano.cancelado&&todayBR()<c.plano.fim&&c.plano.usados<c.plano.limite){if(!confirm('Existe um período ainda válido. Substituí-lo vai encerrar os atendimentos restantes do plano anterior. Confirmar?'))return;}
  monthlyAction('plano_novo',{planId,start,paid},c);
 };
 $('usePlan').onclick=()=>{const c=clients.find(c=>c.id===selectedId);if(c?.plano&&confirm('Registrar um atendimento do plano mensal?'+(c.plano.carimba?' Este atendimento também gera um carimbo de fidelidade.':'')))monthlyAction('plano_uso',{},c)};
 $('payPlan').onclick=()=>{const c=clients.find(c=>c.id===selectedId);if(c?.plano&&confirm(c.plano.pago?'Marcar o pagamento como pendente?':'Confirmar o recebimento da mensalidade?'))monthlyAction('plano_pagamento',{},c)};
 $('cancelPlan').onclick=()=>{const c=clients.find(c=>c.id===selectedId);if(c?.plano&&confirm('Cancelar apenas o plano mensal deste cliente? O cartão fidelidade e o histórico serão preservados.'))monthlyAction('plano_cancelado',{},c)};
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(activeCard)renderCustomerPlan(activeCard.plano);if(selectedId)renderDetail()}});
}
function monthlyAction(tipo,params,c){
 action(async()=>{
  const ref=doc(db,'fidelidade_clientes',c.id),eventRef=doc(collection(db,'fidelidade_clientes',c.id,'historico'));
  await runTransaction(db,async tx=>{
   const snap=await tx.get(ref);if(!snap.exists()||snap.data().token!==c.token||snap.data().excluindo)throw Error('Reabra o cadastro do cliente.');
   const old=snap.data(),oldPlan=old.plano;
   if((oldPlan?.cicloId||null)!==(c.plano?.cicloId||null))throw Error('O plano foi alterado em outra sessão. Reabra o cliente.');
   const cardRef=doc(db,'fidelidade_cartoes',old.token);const cardSnap=await tx.get(cardRef);if(!cardSnap.exists())throw Error('Cartão não encontrado.');
   let plano,n={},carimbou=false,premio=false,servico='';
   if(tipo==='plano_novo'){
    const cat=await tx.get(doc(db,'fidelidade_planos',params.planId));if(!cat.exists())throw Error('Plano não encontrado.');
    plano=makeCycle(cat.data(),params.planId,cardToken(),params.start,params.paid);servico=plano.nome;
   }else{
    if(!oldPlan)throw Error('Cliente sem plano.');
    if(oldPlan.cancelado)throw Error('Plano cancelado.');
    if(tipo==='plano_uso'){
     plano=consumePlan(oldPlan);servico=plano.servico;
     if(plano.carimba){const publicCfg=await tx.get(doc(db,'fidelidade_config','publico'));const cfg=validateConfig(publicCfg.exists()?publicCfg.data():DEFAULT_CONFIG);const next=configurableState(old,'carimbo',cfg);n=next.state;carimbou=true;premio=n.recompensas>old.recompensas;}
    }else if(tipo==='plano_pagamento'){if(oldPlan.pago!==c.plano.pago)throw Error('O pagamento mudou. Reabra o cliente.');if(planStatus(oldPlan)==='Vencido'||(oldPlan.pago&&oldPlan.usados>0))throw Error('Não é possível alterar o pagamento deste período.');plano={...oldPlan,pago:!oldPlan.pago};servico=plano.nome;}
    else if(tipo==='plano_cancelado'){plano={...oldPlan,cancelado:true};servico=plano.nome;}
    else throw Error('Operação inválida.');
   }
   const event={tipo,servico,carimbou,premio,data:Date.now()};
   const history=[event,...(cardSnap.data().historico||[])].slice(0,30);
   tx.update(ref,{plano,...n,...(tipo==='plano_uso'?{ultimoAtendimento:serverTimestamp()}:{})});
   tx.update(cardRef,{plano:publicPlan(plano),...n,historico:history});
   tx.set(eventRef,{...event,planoId:plano.planoId,cicloId:plano.cicloId,preco:plano.preco,pago:plano.pago,data:serverTimestamp()});
  });
  $('assignPlanBox').open=false;notice(tipo==='plano_uso'?'Atendimento do plano registrado.':tipo==='plano_novo'?'Plano mensal vinculado.':tipo==='plano_cancelado'?'Plano cancelado.':'Pagamento do plano atualizado.');
 });
}
init().catch(e=>{show(adminMode?'login':'home');$('signIn').disabled=true;notice('Não foi possível conectar ao Firebase. '+errorMessage(e));});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
