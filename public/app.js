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
function updateButtons(){const c=clients.find(c=>c.id===selectedId);updatePlanButtons(c);const unavailable=busy||!c||!!c.excluindo||!configReady;$('editClient').querySelector('button').disabled=unavailable;$('configForm').querySelector('button[type=submit]').disabled=busy||!configReady;$('stamp').disabled=unavailable;$('redeem').disabled=unavailable||!c?.recompensas;$('copy').disabled=unavailable;$('whatsapp').disabled=unavailable;$('deleteClient').disabled=busy||!c;$('register').querySelector('button').disabled=busy||!configReady;$('logout').disabled=busy;if($('financeSave'))$('financeSave').disabled=busy||!financeReady;if($('serviceSave'))$('serviceSave').disabled=busy||!servicesReady;}
async function action(fn){if(busy)return;busy=true;clearNotice();updateButtons();try{await fn()}catch(e){notice(errorMessage(e))}finally{busy=false;updateButtons()}}
function linkFor(t){const u=new URL(location.href);u.search='';u.hash='cartao='+t;return u.href;}
function renderClients(){const q=$('search').value.trim().toLowerCase();const root=$('list');root.replaceChildren();$('total').textContent=clients.length;$('totalStamps').textContent=clients.reduce((n,c)=>n+c.carimbos,0);$('totalRewards').textContent=clients.reduce((n,c)=>n+c.recompensas,0);const filtered=clients.filter(c=>c.nome.toLowerCase().includes(q)||c.telefone.includes(q));if(!filtered.length)empty(root,q?'Nenhum cliente encontrado.':'Cadastre seu primeiro cliente.');for(const c of filtered){const item=document.createElement('div');item.className='client';const info=document.createElement('div');const name=document.createElement('strong');name.textContent=c.nome;const meta=document.createElement('small');meta.textContent=c.excluindo?'Exclusão pendente — abra para concluir':c.telefone+' · '+c.carimbos+'/'+cycle(c,config).meta+' · '+c.recompensas+' prêmio(s)'+(c.plano?' · '+planStatus(c.plano):'');info.append(name,meta);const btn=document.createElement('button');btn.className='secondary';btn.textContent='Abrir';btn.onclick=()=>openClient(c.id);item.append(info,btn);root.append(item);} if(selectedId)renderDetail();renderDue();}
function renderDetail(){const c=clients.find(c=>c.id===selectedId);if(!c){$('details').hidden=true;return;}$('details').hidden=false;$('detailName').textContent=c.nome;$('detailPhone').textContent=c.telefone+(c.ultimoAtendimento?.toMillis?' · Último atendimento: '+dateFormat.format(c.ultimoAtendimento.toMillis()):'');$('detailCount').textContent=c.carimbos;$('detailRewards').textContent=c.recompensas;const cy=cycle(c,config);$('detailGoal').textContent=cy.meta;renderStamps('detailStamps',c.carimbos,cy.meta);$('detailRewardNames').textContent=rewardNames(c);$('redeem').textContent=c.recompensas?'Resgatar: '+rewardGroups(c)[0].nome:'Resgatar recompensa';$('deleteClient').textContent=c.excluindo?'Concluir exclusão':'Excluir cliente';$('deletePending').hidden=!c.excluindo;renderClientPlan(c);updateButtons();}
let db,auth,doc,collection,onSnapshot,runTransaction,serverTimestamp,query,where,orderBy,limit,getDocsFromServer,setDoc,signOut,signInWithPopup,signInWithRedirect,GoogleAuthProvider;
function openClient(id){selectedId=id;renderDetail();const c=clients.find(c=>c.id===id);if(c){$('editName').value=c.nome;$('editPhone').value=c.telefone;$('planStart').value=todayBR();$('planPaid').checked=false;$('assignPlanBox').open=false;refreshPlanOptions(c.plano?.planoId);}stopHistory?.();$('history').replaceChildren();empty($('history'),'Carregando histórico…');stopHistory=onSnapshot(query(collection(db,'fidelidade_clientes',id,'historico'),orderBy('data','desc')),s=>renderHistory('history',s.docs.map(d=>d.data())),e=>notice(errorMessage(e)));$('details').scrollIntoView({behavior:'smooth',block:'start'});}
function resetAdmin(){catalogSeeded={servicos:false,planos:false};resetManagement();stopClients?.();stopHistory?.();stopPlans?.();stopPlans=null;plans=[];planReady=false;editingPlan=null;$('plansPanel').hidden=true;stopClients=stopHistory=null;clients=[];selectedId=null;$('settings').hidden=true;$('details').hidden=true;$('list').replaceChildren();$('history').replaceChildren();}
function rewardNames(c){return rewardGroups(c).map(p=>p.quantidade+' × '+p.nome).join(' · ');}
function paintCard(){if(!activeCard)return;const c=activeCard;const cy=cycle(c,config);show('card');$('cardCount').textContent=c.carimbos;$('cardGoal').textContent=cy.meta;$('rewardCount').textContent=c.recompensas;renderStamps('stamps',c.carimbos,cy.meta);$('cardMessage').textContent=c.recompensas?'Você tem recompensa disponível!':'Faltam '+(cy.meta-c.carimbos)+' carimbos para ganhar: '+cy.premioCiclo;$('cardRewardNames').textContent=rewardNames(c);renderHistory('cardHistory',c.historico||[]);renderCustomerPlan(c.plano);}
function paintConfig(){document.title='Clube Fidelidade | '+config.nome;$('brandName').textContent=config.nome.toUpperCase();$('footerName').textContent=config.nome;const mark=$('brandmark');mark.replaceChildren();if(config.logo){const image=document.createElement('img');image.src=config.logo;image.alt='Logomarca';mark.append(image)}else mark.textContent='✂';$('welcomeRule').textContent='A cada '+config.meta+' atendimentos válidos, você ganha: '+config.premio+'.';renderStamps('sample',0,config.meta);if(activeCard)paintCard();if(adminMode&&clients.length)renderClients();}
function loadSettings(){ $('cfgName').value=config.nome;$('cfgGoal').value=config.meta;$('cfgReward').value=config.premio;$('cfgMessage').value=config.mensagem;logoDraft=config.logo;$('cfgLogo').value='';if($('cfgBusinessPhone'))$('cfgBusinessPhone').value=publicCatalog.whatsapp; }
async function init(){
 if(!adminMode&&!token){setupPublicHome();renderStamps('sample',0);show('home');}
 const version='13.5.1';const base='https://www.gstatic.com/firebasejs/'+version+'/firebase-';
 const [appSDK,authSDK,storeSDK]=await Promise.all([import(base+'app.js'),import(base+'auth.js'),import(base+'firestore.js')]);
 const app=appSDK.initializeApp({apiKey:'AIzaSyDQzx852vAcE9_Ij5W_f1ZKrQ3ui5FWzNI',authDomain:'pedro-du-corte.firebaseapp.com',projectId:'pedro-du-corte',storageBucket:'pedro-du-corte.firebasestorage.app',messagingSenderId:'1029820741223',appId:'1:1029820741223:web:5296027d0f26dcc19406c2'});
 ({doc,collection,onSnapshot,runTransaction,serverTimestamp,query,where,orderBy,limit,getDocsFromServer,setDoc}=storeSDK);({signOut,signInWithPopup,signInWithRedirect,GoogleAuthProvider}=authSDK);
 db=storeSDK.getFirestore(app);
 const configRef=doc(db,'fidelidade_config','publico');
 onSnapshot(configRef,s=>{try{config=validateConfig(s.exists()?s.data():DEFAULT_CONFIG);publicCatalog=parseCatalog(s.exists()?s.data():{});configReady=true;paintConfig();renderStorefront();updateButtons()}catch(e){notice(errorMessage(e))}},e=>{if(adminMode)notice('Não foi possível carregar as configurações: '+errorMessage(e));});
 if(!adminMode){
  if(!token)return;
  if(!validToken(token)){setupPublicHome();show('home');notice('Link do cartão inválido. Solicite um novo ao barbeiro.');return;}
  onSnapshot(doc(db,'fidelidade_cartoes',token),s=>{if(!s.exists()){activeCard=null;setupPublicHome();show('home');renderStamps('sample',0);notice('Cartão não encontrado. Confira o link.');return;}activeCard=s.data();paintCard();},e=>{setupPublicHome();show('home');notice(errorMessage(e))});return;
 }
 $('mode').textContent='Administração';auth=authSDK.getAuth(app);
 authSDK.onAuthStateChanged(auth,async user=>{resetAdmin();if(!user){show('login');return;}if(user.email!==adminEmail||!user.emailVerified||!user.providerData.some(p=>p.providerId==='google.com')){await signOut(auth);notice('Esta conta não tem acesso administrativo.');return;}show('admin');loadPlans();loadManagement();stopClients=onSnapshot(collection(db,'fidelidade_clientes'),s=>{clients=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));renderClients();},e=>notice(errorMessage(e)));});
 authSDK.getRedirectResult(auth).catch(e=>notice(errorMessage(e)));
 $('signIn').onclick=async()=>{clearNotice();$('signIn').disabled=true;try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});try{await signInWithPopup(auth,provider)}catch(e){if(e.code==='auth/popup-blocked')await signInWithRedirect(auth,provider);else throw e}}catch(e){notice(errorMessage(e))}finally{$('signIn').disabled=false}};
 $('logout').onclick=()=>action(async()=>{await signOut(auth);notice('Sessão encerrada.')});
 setupManagement();setupBusinessContact();bindMonthly();
 $('toggleSettings').onclick=()=>{const box=$('settings');box.hidden=!box.hidden;if(!box.hidden){closeManagement();$('plansPanel').hidden=true;loadSettings();box.scrollIntoView({behavior:'smooth'});}};
 $('cfgLogo').onchange=async()=>{const file=$('cfgLogo').files[0];if(!file)return;if(file.size>150*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){notice('Escolha uma imagem PNG, JPEG ou WebP de até 150 KB.');$('cfgLogo').value='';return;}try{logoDraft=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});notice('Logomarca selecionada. Salve as configurações.')}catch{notice('Não foi possível ler a imagem.')}};
 $('removeLogo').onclick=()=>{logoDraft='';$('cfgLogo').value='';notice('A logomarca será removida ao salvar.');};
 $('configForm').onsubmit=e=>{e.preventDefault();action(async()=>{if(!configReady)throw Error('Aguarde o carregamento das configurações.');const draft=validateConfig({nome:$('cfgName').value,meta:$('cfgGoal').value,premio:$('cfgReward').value,mensagem:$('cfgMessage').value,logo:logoDraft});const phone=$('cfgBusinessPhone').value.trim();await setDoc(configRef,{...draft,whatsappComercial:phone?normalizePhone(phone):''},{merge:true});notice('Configurações salvas.');})};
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
function loadPlans(){stopPlans?.();stopPlans=onSnapshot(collection(db,'fidelidade_planos'),{includeMetadataChanges:true},snap=>{plans=snap.docs.map(x=>({id:x.id,...x.data()})).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));planReady=true;renderPlans();if(!snap.metadata?.fromCache&&!snap.metadata?.hasPendingWrites)seedPublicCatalog('planos',plans)},e=>notice(errorMessage(e)));}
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
 $('togglePlans').onclick=()=>{$('plansPanel').hidden=!$('plansPanel').hidden;if(!$('plansPanel').hidden){closeManagement();$('settings').hidden=true;editPlan();$('plansPanel').scrollIntoView({behavior:'smooth'});}};
 $('closePlans').onclick=()=>{$('plansPanel').hidden=true};
 $('newPlan').onclick=()=>editPlan();
 $('planForm').onsubmit=e=>{e.preventDefault();const id=editingPlan||cardToken();action(async()=>{const data=validatePlan({nome:$('planName').value,preco:parseMoneyBR($('planPrice').value),limite:$('planLimit').value,servico:$('planService').value,carimba:$('planStamp').checked,ativo:$('planActive').checked});await runTransaction(db,async tx=>{const ref=catalogRef(),snap=await tx.get(ref);const raw=snap.exists()?snap.data():{};const current=Array.isArray(raw.vitrinePlanos)?raw.vitrinePlanos.map(p=>({...p,ativo:true})):plans;const list=publicPlans([...current.filter(p=>p.id!==id),{id,...data}]);tx.set(doc(db,'fidelidade_planos',id),{...data,atualizadoEm:serverTimestamp()});tx.set(ref,{vitrinePlanos:list},{merge:true});});editPlan();notice('Plano mensal salvo. Assinaturas existentes permanecem com as condições contratadas.');})};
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
   // Read receipt before any transaction writes. Same cycle ID prevents duplicated payments.
   let receiptRef=null,receiptSnap=null;
   if((tipo==='plano_novo'||tipo==='plano_pagamento')&&plano.preco>0){
    receiptRef=doc(db,'fidelidade_financeiro','plano-'+plano.cicloId);receiptSnap=await tx.get(receiptRef);
   }
   if(receiptRef){
    if(plano.pago&&(!receiptSnap.exists()||receiptSnap.data().estornado))tx.set(receiptRef,{...planReceipt(plano),criadoEm:serverTimestamp()});
    else if(!plano.pago&&receiptSnap.exists()&&!receiptSnap.data().estornado)tx.update(receiptRef,{estornado:true,estornadoEm:serverTimestamp()});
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
// Gestão administrativa: dados financeiros privados, separados dos cartões dos clientes.
const BASE_SERVICES=[
 ['pezinho','Pezinho',1500],['sobrancelha','Sobrancelha',1500],['alisante','Alisante',3500],
 ['corte','Corte',4500],['barba','Barba',4500],['navalhado','Navalhado',5000],['luzes','Luzes',10000],['nevou','Nevou',12000]
].map(([id,nome,preco])=>({id,nome,preco,ativo:true}));
let services=[],servicesReady=false,financeRows=[],financeReady=false,stopServices=null,stopFinance=null,editingService=null,financeEpoch=0;
const methods=['Pix','Dinheiro','Cartão','Outro'];
function validService(s){
 const nome=String(s.nome||'').trim(),preco=Number(s.preco);
 if(!nome||nome.length>80||!Number.isSafeInteger(preco)||preco<0||preco>99999999)throw Error('Informe um nome e um preço válidos.');
 return {id:s.id,nome,preco,ativo:s.ativo!==false};
}
function validEntry(e){
 const descricao=String(e.descricao||'').trim(),valor=Number(e.valor);
 if(!['receita','despesa'].includes(e.tipo)||!descricao||descricao.length>120||!Number.isSafeInteger(valor)||valor<=0||valor>99999999||!validDay(e.dia)||e.dia>todayBR()||!methods.includes(e.meio))throw Error('Informe uma descrição, valor positivo, pagamento e data válida (até hoje).');
 return {tipo:e.tipo,descricao,valor,dia:e.dia,meio:e.meio,origem:'manual',estornado:false};
}
function financeTotals(rows,day=null){
 let entrada=0,saida=0;
 for(const r of rows){if(r.estornado||(day&&r.dia!==day)||!Number.isSafeInteger(r.valor)||r.valor<0)continue;if(r.tipo==='receita')entrada+=r.valor;else if(r.tipo==='despesa')saida+=r.valor;}
 return {entrada,saida,saldo:entrada-saida};
}
function dueGroup(p,day=todayBR()){
 if(!p||p.cancelado||!validDay(p.fim))return '';
 if(day>=p.fim)return 'vencido';
 if(!p.pago)return 'pendente';
 const days=(Date.parse(p.fim+'T00:00:00Z')-Date.parse(day+'T00:00:00Z'))/86400000;
 return days<=7?'proximo':'';
}
function planReceipt(p,day=todayBR()){
 return {tipo:'receita',descricao:'Mensalidade · '+p.nome,valor:p.preco,dia:day,meio:'Não informado',origem:'plano',estornado:false};
}
function actionButton(text,fn){
 const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=text;b.onclick=fn;return b;
}
function setupManagement(){
 if($('financePanel'))return;
 const admin=$('admin'),heading=admin.querySelector('.heading'),nav=document.createElement('div');
 nav.className='actions';nav.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0 0 16px';
 nav.append(actionButton('Financeiro',()=>openManagement('financePanel')),actionButton('Serviços e preços',()=>openManagement('servicesPanel')),actionButton('Vencimentos dos planos',()=>openManagement('duePanel')));
 nav.lastChild.style.gridColumn='1 / -1';heading.after(nav);
 const wrap=document.createElement('div');
 wrap.innerHTML=`
 <section id="financePanel" class="panel" hidden><div class="heading"><h2>Financeiro</h2><button id="closeFinance" class="secondary" type="button">Fechar</button></div>
 <label>Mês de referência<input type="month" id="financeMonth" required></label>
 <div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr))">
 <div><small>Receitas do mês</small><strong id="financeIn">—</strong></div>
 <div><small>Despesas do mês</small><strong id="financeOut">—</strong></div>
 <div><small>Saldo do mês</small><strong id="financeNet">—</strong></div>
 <div><small>Receitas de hoje</small><strong id="financeToday">—</strong></div></div>
 <p id="financeStatus" class="muted">Carregando...</p>
 <form id="financeForm"><h3>Novo lançamento</h3>
 <label>Tipo<select id="financeType"><option value="servico">Venda de serviço</option><option value="receita">Outra receita</option><option value="despesa">Despesa</option></select></label>
 <label id="financeServiceLabel">Serviço<select id="financeService"></select></label>
 <label>Descrição<input id="financeDescription" maxlength="120" required></label>
 <label>Valor (R$)<input id="financeValue" inputmode="decimal" required placeholder="0,00"></label>
 <label>Forma de pagamento<select id="financeMethod"><option>Pix</option><option>Dinheiro</option><option>Cartão</option><option>Outro</option></select></label>
 <label>Data<input type="date" id="financeDate" required></label>
 <button class="primary" id="financeSave" type="submit">Registrar lançamento</button></form>
 <p class="muted">Novas mensalidades confirmadas entram no caixa automaticamente. Registre vendas avulsas aqui; o carimbo continua separado. Os valores antigos não são importados automaticamente.</p>
 <h3>Movimentações do mês</h3><div id="financeList"></div></section>
 <section id="servicesPanel" class="panel" hidden><div class="heading"><h2>Serviços e preços</h2><button id="closeServices" type="button" class="secondary">Fechar</button></div>
 <form id="serviceForm"><h3 id="serviceFormTitle">Novo serviço</h3>
 <label>Nome<input id="serviceName" maxlength="80" required></label><label>Preço (R$)<input id="servicePrice" inputmode="decimal" required></label>
 <label class="checkline"><input type="checkbox" id="serviceActive" checked> Disponível para venda</label>
 <button type="submit" class="primary" id="serviceSave">Salvar serviço</button><button type="button" id="serviceNew" class="secondary" style="width:100%;margin-top:8px">Novo serviço</button></form>
 <h3>Tabela de preços</h3><div id="serviceCatalog"></div></section>
 <section id="duePanel" class="panel" hidden><div class="heading"><h2>Vencimentos dos planos</h2><button id="closeDue" type="button" class="secondary">Fechar</button></div>
 <div class="stats"><div><small>Vencidos</small><strong id="dueExpired">0</strong></div><div><small>Pagamento pendente</small><strong id="duePending">0</strong></div><div><small>Próximos 7 dias</small><strong id="dueSoon">0</strong></div></div><div id="dueList"></div></section>`;
 nav.after(wrap); // HTML estático; informações de clientes são renderizadas via textContent.
 $('closeFinance').onclick=()=>{$('financePanel').hidden=true;stopFinance?.();stopFinance=null;financeEpoch++};
 $('closeServices').onclick=()=>{$('servicesPanel').hidden=true};
 $('closeDue').onclick=()=>{$('duePanel').hidden=true};
 $('serviceNew').onclick=()=>editService();
 $('serviceForm').onsubmit=e=>{
  e.preventDefault();const id=editingService||cardToken();
  action(async()=>{if(!servicesReady)throw Error('Aguarde a tabela de preços.');const s=validService({id,nome:$('serviceName').value,preco:parseMoneyBR($('servicePrice').value),ativo:$('serviceActive').checked});const ref=doc(db,'fidelidade_gestao','servicos');await runTransaction(db,async tx=>{const d=await tx.get(ref);const list=d.exists()?d.data().itens:BASE_SERVICES;if(!Array.isArray(list))throw Error('Tabela de serviços inválida.');if(!list.some(x=>x.id===id)&&list.length>=100)throw Error('Limite de 100 serviços.');const next=[...list.filter(x=>x.id!==id),s];tx.set(ref,{itens:next});tx.set(catalogRef(),{vitrineServicos:publicServices(next)},{merge:true});});editService();notice('Serviço salvo.');});
 };
 $('financeType').onchange=()=>{ $('financeServiceLabel').hidden=$('financeType').value!=='servico';if($('financeType').value==='servico')fillSale();else{$('financeDescription').value='';$('financeValue').value='';} };
 $('financeService').onchange=fillSale;
 $('financeMonth').onchange=subscribeFinance;
 $('financeForm').onsubmit=e=>{e.preventDefault();action(async()=>{if(!financeReady)throw Error('Aguarde o carregamento do caixa.');if($('financeType').value==='servico'&&!services.some(s=>s.ativo&&s.id===$('financeService').value))throw Error('Selecione um serviço disponível.');const entry=validEntry({tipo:$('financeType').value==='despesa'?'despesa':'receita',descricao:$('financeDescription').value,valor:parseMoneyBR($('financeValue').value),dia:$('financeDate').value,meio:$('financeMethod').value});await setDoc(doc(db,'fidelidade_financeiro',cardToken()),{...entry,criadoEm:serverTimestamp()});$('financeMonth').value=entry.dia.slice(0,7);subscribeFinance();if($('financeType').value==='servico')fillSale();else{$('financeDescription').value='';$('financeValue').value='';}notice('Lançamento registrado.');});};
}
function closeManagement(){
 for(const id of ['financePanel','servicesPanel','duePanel'])if($(id))$(id).hidden=true;
 stopFinance?.();stopFinance=null;financeEpoch++;
}
function openManagement(id){
 closeManagement();$('plansPanel').hidden=true;$('settings').hidden=true;$(id).hidden=false;
 if(id==='financePanel'){$('financeMonth').value=todayBR().slice(0,7);$('financeDate').value=todayBR();$('financeDate').max=todayBR();refreshServices();fillSale();subscribeFinance();}
 if(id==='servicesPanel'){editService();renderServices();}
 if(id==='duePanel')renderDue();
 $(id).scrollIntoView({behavior:'smooth',block:'start'});
}
function resetManagement(){
 closeManagement();stopServices?.();stopServices=null;services=[];servicesReady=false;financeRows=[];financeReady=false;editingService=null;
 if($('financeList')){$('financeList').replaceChildren();$('serviceCatalog').replaceChildren();$('dueList').replaceChildren();}
}
function loadManagement(){
 stopServices?.();servicesReady=false;stopServices=onSnapshot(doc(db,'fidelidade_gestao','servicos'),{includeMetadataChanges:true},s=>{services=s.exists()&&Array.isArray(s.data().itens)?s.data().itens:BASE_SERVICES.map(x=>({...x}));servicesReady=true;renderServices();refreshServices();if(!s.metadata?.fromCache&&!s.metadata?.hasPendingWrites)seedPublicCatalog('servicos',services);},e=>{servicesReady=false;notice('Não foi possível carregar serviços: '+errorMessage(e));});
}
function editService(s=null){
 editingService=s?.id||null;$('serviceFormTitle').textContent=s?'Editar serviço':'Novo serviço';$('serviceName').value=s?.nome||'';$('servicePrice').value=s?(s.preco/100).toFixed(2).replace('.',','):'';$('serviceActive').checked=s?.ativo??true;if(s)$('serviceForm').scrollIntoView({behavior:'smooth'});
}
function renderServices(){
 const root=$('serviceCatalog');if(!root)return;root.replaceChildren();
 if(!servicesReady)return empty(root,'Carregando tabela de preços...');
 if(!services.length)return empty(root,'Nenhum serviço cadastrado.');
 for(const s of [...services].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'))){const row=document.createElement('div');row.className='plan-item';const text=document.createElement('div');const title=document.createElement('strong');title.textContent=s.nome;const desc=document.createElement('small');desc.textContent=formatMoney(s.preco)+(s.ativo?'':' · Desativado');text.append(title,desc);row.append(text,actionButton('Editar',()=>editService(s)));root.append(row);}
}
function refreshServices(){
 const select=$('financeService');if(!select)return;const old=select.value;select.replaceChildren();
 for(const s of services.filter(x=>x.ativo)){const o=document.createElement('option');o.value=s.id;o.textContent=s.nome+' · '+formatMoney(s.preco);select.append(o);}
 if([...select.options].some(o=>o.value===old))select.value=old;
 if(!old&&$('financeType').value==='servico')fillSale();
 $('serviceSave').disabled=busy||!servicesReady;
}
function fillSale(){
 const s=services.find(x=>x.id===$('financeService').value);if($('financeType').value!=='servico')return;
 $('financeDescription').value=s?.nome||'';$('financeValue').value=s?(s.preco/100).toFixed(2).replace('.',','):'';
}
function subscribeFinance(){
 stopFinance?.();stopFinance=null;const epoch=++financeEpoch;financeReady=false;financeRows=[];renderFinance();
 const month=$('financeMonth').value;if(!/^\d{4}-\d{2}$/.test(month))return;
 stopFinance=onSnapshot(query(collection(db,'fidelidade_financeiro'),where('dia','>=',month+'-01'),where('dia','<=',month+'-31'),orderBy('dia','desc')),s=>{if(epoch!==financeEpoch)return;financeRows=s.docs.map(d=>({id:d.id,...d.data()}));financeReady=true;renderFinance();},e=>{if(epoch!==financeEpoch)return;financeReady=false;renderFinance();$('financeStatus').textContent='Não foi possível carregar: '+errorMessage(e);});
}
function renderFinance(){
 const root=$('financeList');if(!root)return;root.replaceChildren();$('financeSave').disabled=busy||!financeReady;
 const m=$('financeMonth').value,today=todayBR(),tot=financeTotals(financeRows);
 for(const [id,amount] of [['financeIn',tot.entrada],['financeOut',tot.saida],['financeNet',tot.saldo],['financeToday',financeTotals(financeRows,today).entrada]]){$(id).textContent=financeReady&&(id!=='financeToday'||m===today.slice(0,7))?formatMoney(amount):'—';$(id).style.fontSize='clamp(15px,4.5vw,22px)';}
 $('financeStatus').textContent=financeReady?'Saldo = entradas menos despesas registradas.':'Carregando movimentações...';
 if(!financeReady)return;
 if(!financeRows.length)return empty(root,'Nenhum lançamento neste mês.');
 for(const r of financeRows){const row=document.createElement('div');row.className='plan-item';const text=document.createElement('div');const title=document.createElement('strong');title.textContent=(r.tipo==='despesa'?'− ':'+ ')+formatMoney(r.valor)+' · '+r.descricao;const desc=document.createElement('small');desc.textContent=formatDay(r.dia)+' · '+r.meio+(r.estornado?' · Estornado':'')+(r.origem==='plano'?' · Plano mensal':'');text.append(title,desc);row.append(text);if(r.origem==='manual'&&!r.estornado)row.append(actionButton('Estornar',()=>{if(!confirm('Estornar este lançamento? Ele permanecerá no histórico, mas não entrará no saldo.'))return;action(async()=>{const ref=doc(db,'fidelidade_financeiro',r.id);await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||snap.data().origem!=='manual'||snap.data().estornado)throw Error('Lançamento indisponível.');tx.update(ref,{estornado:true,estornadoEm:serverTimestamp()});});notice('Lançamento estornado.');});}));root.append(row);}
}
function renderDue(){
 const root=$('dueList');if(!root)return;root.replaceChildren();
 const rows=clients.filter(c=>!c.excluindo).map(c=>({c,g:dueGroup(c.plano)})).filter(x=>x.g);
 for(const [g,id] of [['vencido','dueExpired'],['pendente','duePending'],['proximo','dueSoon']])$(id).textContent=rows.filter(x=>x.g===g).length;
 if(!rows.length)return empty(root,'Nenhum plano vencido, pendente ou próximo do vencimento.');
 for(const {c,g} of rows.sort((a,b)=>a.c.plano.fim.localeCompare(b.c.plano.fim))){const p=c.plano,row=document.createElement('div');row.className='plan-item';const info=document.createElement('div');const title=document.createElement('strong');title.textContent=c.nome;const desc=document.createElement('small');desc.textContent=({vencido:'Vencido',pendente:'Pagamento pendente',proximo:'Vence em breve'})[g]+' · '+p.nome+' · renovação em '+formatDay(p.fim);info.append(title,desc);row.append(info,actionButton('Abrir',()=>{closeManagement();openClient(c.id)}));root.append(row);}
}

// Vitrine pública: apenas catálogo, preços e contato comercial. Nunca lê cadastros privados.
let publicCatalog={servicos:null,planos:null,whatsapp:''};
let catalogSeeded={servicos:false,planos:false};
const catalogRef=()=>doc(db,'fidelidade_config','publico');
function publicServices(list){return (Array.isArray(list)?list:[]).filter(s=>s.ativo!==false&&typeof s.nome==='string'&&s.nome.trim()&&Number.isSafeInteger(s.preco)&&s.preco>=0).slice(0,100).map(s=>({id:String(s.id||''),nome:s.nome.slice(0,80),preco:s.preco}));}
function publicPlans(list){return (Array.isArray(list)?list:[]).filter(p=>p.ativo===true&&typeof p.nome==='string'&&p.nome.trim()&&Number.isSafeInteger(p.preco)&&p.preco>=0&&Number.isInteger(p.limite)&&p.limite>=1&&p.limite<=100&&['Corte','Barba','Corte ou barba','Corte + barba'].includes(p.servico)).slice(0,100).map(p=>({id:String(p.id||''),nome:p.nome.slice(0,80),preco:p.preco,limite:p.limite,servico:p.servico,carimba:p.carimba===true}));}
function parseCatalog(raw={}){
 const servicos=Array.isArray(raw.vitrineServicos)?publicServices(raw.vitrineServicos):null;
 const planos=Array.isArray(raw.vitrinePlanos)?publicPlans(raw.vitrinePlanos.map(p=>({...p,ativo:true}))):null;
 const whatsapp=/^\d{10,11}$/.test(raw.whatsappComercial||'')?raw.whatsappComercial:'';
 return {servicos,planos,whatsapp};
}
function contactHref(text){return publicCatalog.whatsapp?'https://wa.me/55'+publicCatalog.whatsapp+'?text='+encodeURIComponent(text):'';}
function seedPublicCatalog(kind,list){
 if(catalogSeeded[kind])return;
 catalogSeeded[kind]=true;const key=kind==='servicos'?'vitrineServicos':'vitrinePlanos';
 const safe=kind==='servicos'?publicServices(list):publicPlans(list);
 runTransaction(db,async tx=>{const r=catalogRef(),s=await tx.get(r);const data=s.exists()?s.data():{};if(!Array.isArray(data[key]))tx.set(r,{[key]:safe},{merge:true});}).catch(e=>{catalogSeeded[kind]=false;notice('Não foi possível sincronizar a vitrine: '+errorMessage(e));});
}
function cardTokenFromText(text){
 const input=String(text||'').trim();if(validToken(input))return input;
 try{const u=new URL(input);if(u.protocol!=='https:'||!['pedro-du-corte.web.app','pedro-du-corte.firebaseapp.com'].includes(u.hostname))return '';const t=new URLSearchParams(u.hash.slice(1)).get('cartao');return validToken(t)?t:'';}catch{return '';}
}
function setupPublicHome(){
 const home=$('home');if($('storefront'))return;
 home.classList.add('storefront-home');
 const style=document.createElement('style');style.textContent=`
 .storefront-home{max-width:900px;margin:24px auto;background:transparent;border:0;padding:0;box-shadow:none}
 .storefront-hero{padding:clamp(24px,6vw,48px);border:1px solid #66502a;border-radius:22px;background:radial-gradient(ellipse at 95% 0,#45331b,#1d1913 48%,#181818);margin-bottom:18px}
 .storefront-hero h1{font-size:clamp(34px,7vw,54px);max-width:640px}
 .storefront-hero .stamps{max-width:430px;gap:8px}.storefront-hero .stamp{max-width:65px}
 .storefront-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 .storefront-item{padding:16px;border:1px solid #3d3529;border-radius:14px;background:#191917;display:flex;justify-content:space-between;align-items:baseline;gap:10px}
 .storefront-item strong:last-child{color:#e4ba67;white-space:nowrap}
 .storefront-plan{padding:20px;background:linear-gradient(145deg,#29241b,#1b1b19);border:1px solid #66502a;border-radius:16px}
 .storefront-plan h3{margin:0}.storefront-plan .plan-price{color:#edca80;font-size:26px;font-weight:800;margin:5px 0 12px}.storefront-plan .plan-price small{font-size:13px;font-weight:500;color:#b4afa5}
 .storefront-link{display:block;text-align:center;text-decoration:none;padding:13px;border-radius:10px;font-weight:750;margin-top:12px}
 .storefront-panel{margin:0 0 18px}.storefront-panel h2{font-size:clamp(20px,4vw,27px)}
 @media(max-width:540px){.storefront-grid{grid-template-columns:1fr}.storefront-home{padding:0}.storefront-item{padding:13px}}
 `;document.head.append(style);
 const hero=document.createElement('div');hero.className='storefront-hero';while(home.firstChild)hero.append(home.firstChild);home.append(hero);
 const oldHint=hero.querySelector('p:last-child');if(oldHint)oldHint.textContent='Acumule carimbos a cada atendimento válido e acompanhe seus benefícios no cartão digital.';
 const wrap=document.createElement('div');wrap.id='storefront';wrap.innerHTML=`
 <section class="panel storefront-panel"><h2>Serviços e preços</h2><div id="publicServices" class="storefront-grid"></div></section>
 <section class="panel storefront-panel"><h2>Planos mensais</h2><div id="publicPlans" class="storefront-grid"></div><p id="publicPlansInfo" class="muted"></p></section>
 <section class="panel storefront-panel"><h2>Faça parte do clube</h2><p>Fale com o Pedro para conhecer os planos, solicitar seu cartão ou tirar dúvidas.</p><a id="publicContact" class="primary storefront-link" target="_blank" rel="noopener noreferrer" hidden>Falar pelo WhatsApp</a><p id="publicContactInfo" class="muted"></p></section>
 <section class="panel storefront-panel"><h2>Já sou cliente</h2><p>Abra o seu cartão individual com o link que recebeu pelo WhatsApp.</p><form id="publicCardForm"><label>Link do seu cartão<input id="publicCardLink" placeholder="Cole aqui o seu link individual" autocomplete="off" required></label><button class="primary" type="submit">Acessar meu cartão</button></form></section>`;
 home.append(wrap);
 $('publicCardForm').onsubmit=e=>{e.preventDefault();const t=cardTokenFromText($('publicCardLink').value);if(!t){notice('Cole o link individual do Clube Fidelidade que recebeu do Pedro.');return;}const u=new URL(location.href);u.search='';u.hash='cartao='+t;if(location.pathname!=='/')u.pathname='/';if(u.pathname===location.pathname&&u.search===location.search){location.hash=u.hash;location.reload();}else location.assign(u.href);};
 renderStorefront();
}
function renderStorefront(){
 if(!$('storefront'))return;
 const servicesRoot=$('publicServices'),plansRoot=$('publicPlans');servicesRoot.replaceChildren();plansRoot.replaceChildren();
 const safeServices=publicCatalog.servicos??publicServices(BASE_SERVICES);
 for(const s of safeServices){const row=document.createElement('div');row.className='storefront-item';const name=document.createElement('strong');name.textContent=s.nome;const price=document.createElement('strong');price.textContent=formatMoney(s.preco);row.append(name,price);servicesRoot.append(row);}
 if(!safeServices.length)empty(servicesRoot,'Consulte os serviços disponíveis com o Pedro.');
 for(const p of publicCatalog.planos||[]){const card=document.createElement('article');card.className='storefront-plan';const name=document.createElement('h3');name.textContent=p.nome;const price=document.createElement('div');price.className='plan-price';price.textContent=formatMoney(p.preco);const per=document.createElement('small');per.textContent=' / mês';price.append(per);const includes=document.createElement('p');includes.textContent=p.limite+' atendimento(s) por mês · '+p.servico+(p.carimba?' · Também acumula carimbos':'');card.append(name,price,includes);const href=contactHref('Olá, Pedro! Tenho interesse no plano mensal '+p.nome+' ('+formatMoney(p.preco)+' / mês).');if(href){const a=document.createElement('a');a.className='primary storefront-link';a.textContent='Quero este plano';a.href=href;a.target='_blank';a.rel='noopener noreferrer';card.append(a);}plansRoot.append(card);}
 $('publicPlansInfo').textContent=publicCatalog.planos?.length?'Escolha um plano e confirme a contratação diretamente com o Pedro.':'Consulte o Pedro sobre os planos disponíveis.';
 const href=contactHref('Olá, Pedro! Gostaria de saber mais sobre seus serviços e o Clube Fidelidade.');
 $('publicContact').hidden=!href;if(href)$('publicContact').href=href;else $('publicContact').removeAttribute('href');
 $('publicContactInfo').textContent=href?'':'O contato comercial será disponibilizado em breve.';
}
function setupBusinessContact(){
 if($('cfgBusinessPhone'))return;
 const label=document.createElement('label');label.textContent='WhatsApp comercial (público)';
 const input=document.createElement('input');input.id='cfgBusinessPhone';input.type='tel';input.inputMode='tel';input.placeholder='(11) 99999-9999';label.append(input);
 const note=document.createElement('p');note.className='muted';note.textContent='Este número será divulgado na página pública. Deixe vazio para não divulgar.';
 $('configForm').querySelector('button[type=submit]').before(label,note);
}

init().catch(e=>{show(adminMode?'login':'home');$('signIn').disabled=true;notice('Não foi possível conectar ao Firebase. '+errorMessage(e));});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
