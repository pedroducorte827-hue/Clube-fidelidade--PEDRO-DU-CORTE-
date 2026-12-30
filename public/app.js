import {encryptBackup,decryptBackup,listLocalBackups,saveLocalBackup} from './backup.mjs';
import {MESSAGE_DEFAULTS,MESSAGE_LABELS,MESSAGE_VARS,messagePrefs,renderTemplate,publicPrefs,plansVisible,serviceGroups} from './customize.mjs';
import {todayBR,validDay,parseMoneyBR,formatMoney,validatePlan,makeCycle,planStatus,consumePlan,publicPlan,formatDay,lastValidDay} from './monthly.mjs';
import {normalizePhone,nextState,cardToken,validToken,whatsAppURL,assertDeletionOwner,deleteClientData,DEFAULT_CONFIG,validateConfig,cycle,rewardGroups,configurableState,customWhatsApp} from './logic.mjs';
const $=id=>document.getElementById(id);
const notice=(message)=>{ $('notice').textContent=message;$('notice').hidden=false; };
const clearNotice=()=>{$('notice').hidden=true};
const show=id=>{for(const n of ['loading','home','enrollment','card','login','admin'])$(n).hidden=n!==id};
const adminMode=location.pathname==='/admin/'||location.pathname==='/admin'||new URLSearchParams(location.search).get('admin')==='1';
const token=new URLSearchParams(location.hash.slice(1)).get('cartao');
let config={...DEFAULT_CONFIG},activeCard=null,logoDraft='',configReady=false;
let selectedInviteFingerprint=null;let invites=[],enrollmentRequests=[],stopInvites=null,stopEnrollmentRequests=null,invitesReady=false,requestsReady=false,selectedInvite='',invitePrintToken='';
let reminderPrefs=messagePrefs(),messageReady=false,stopMessagePrefs=null,messagePrefsDirty=false;
let plans=[],planReady=false,stopPlans=null,editingPlan=null;
const adminEmail='pedroducorte827@gmail.com';
let clientsReady=false;let busy=false, clients=[], selectedId=null, stopClients=null,stopHistory=null;
const dateFormat=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'});
function renderStamps(id,count,goal=config.meta){const root=$(id);root.replaceChildren();for(let i=0;i<goal;i++){const node=document.createElement('span');node.className='stamp'+(i<count?' filled':'');node.textContent=i<count?'✓':String(i+1);node.setAttribute('aria-label',i<count?'Carimbo conquistado':'Carimbo pendente');root.append(node);}}
function empty(root,msg){const p=document.createElement('p');p.className='empty';p.textContent=msg;root.append(p);}
function renderHistory(id,events){const root=$(id);root.replaceChildren();if(!events.length)return empty(root,'Nenhum atendimento registrado.');for(const e of events){const row=document.createElement('div');row.className='event';const info=document.createElement('div');const title=document.createElement('strong');title.textContent=e.tipo==='ajuste_meta'?(e.servico||'Meta de fidelidade ajustada'):e.tipo==='ajuste_carimbo'?'Carimbo retirado':e.tipo==='resgate'?(e.recompensa||'Corte grátis')+' resgatado':e.tipo==='plano_uso'?'Plano: '+e.servico:e.tipo==='plano_novo'?'Plano vinculado: '+e.servico:e.tipo==='plano_pagamento'?'Pagamento do plano atualizado':e.tipo==='plano_cancelado'?'Plano cancelado':e.servico||'Atendimento';const date=document.createElement('small');const raw=e.data?.toMillis?.()??e.data;date.textContent=Number.isFinite(raw)?dateFormat.format(raw):'Data indisponível';info.append(title,date);const qty=document.createElement('span');qty.textContent=e.tipo==='ajuste_meta'?'+'+(e.quantidade||1)+' prêmio(s)':e.tipo==='ajuste_carimbo'?'−1 carimbo':e.tipo==='plano_uso'?(e.carimbou?(e.premio?'+1 prêmio':'+1 carimbo'):'1 uso'):e.tipo?.startsWith('plano_')?'':e.tipo==='resgate'?'−1 prêmio':e.tipo==='atendimento'?'Atendimento':e.premio?'+1 prêmio':'+1 carimbo';row.append(info,qty);if(id==='history'&&validToken(e.atendimentoId)&&['carimbo','atendimento'].includes(e.tipo)&&Number.isSafeInteger(e.valor)&&e.valor>=0){const value=document.createElement('small');value.textContent='Valor registrado: '+formatMoney(e.valor);info.append(value);const owner=selectedId;const edit=actionButton('Editar valor',()=>{if(owner!==selectedId||!profileClient(owner))return notice('Abra novamente a ficha do cliente.');return editRecordedAmount({id:'atendimento-'+e.atendimentoId,origem:'atendimento',valor:e.valor,meio:e.meio,pagamentos:e.pagamentos,cliente:owner});});edit.className='secondary history-edit-value';row.append(edit);if(e.valor>0)row.append(actionButton('Comprovante',()=>openReceipt(e.atendimentoId,owner)));}root.append(row);}}
function errorMessage(e){const code=e?.code||'';if(code.includes('permission-denied'))return 'Acesso não autorizado. Confira as regras de segurança do Firebase.';if(code.includes('unavailable'))return 'Sem conexão com o banco. Tente novamente.';if(code.includes('popup-closed'))return 'Login cancelado. Tente novamente.';if(code.includes('unauthorized-domain'))return 'Domínio não autorizado no Firebase Authentication.';if(code.includes('operation-not-allowed'))return 'Ative o login pelo Google no Firebase.';return e?.message||'Erro inesperado. Tente novamente.'}
function updateButtons(){const c=clients.find(c=>c.id===selectedId);updatePlanButtons(c);const unavailable=busy||!c||!!c.excluindo||!configReady;$('editClient').querySelector('button').disabled=unavailable;$('configForm').querySelector('button[type=submit]').disabled=busy||!configReady;$('stamp').disabled=unavailable;$('redeem').disabled=unavailable||!c?.recompensas;$('copy').disabled=unavailable;if($('showQR'))$('showQR').disabled=unavailable||!validToken(c?.token);$('whatsapp').disabled=unavailable;$('deleteClient').disabled=busy||!c||!!c.arquivado;$('register').querySelector('button').disabled=busy||!configReady;$('logout').disabled=busy;if($('financeSave'))$('financeSave').disabled=busy||!financeReady;if($('serviceSave'))$('serviceSave').disabled=busy||!servicesReady;if($('proPanel'))for(const b of $('proPanel').querySelectorAll('button[type=submit]'))b.disabled=busy||!proReady;for(const id of ['agendaSettingsSave','agendaGenerateSave','appointmentSave'])if($(id))$(id).disabled=busy||!agendaReady;profileControls();renderQuickServices();}
async function action(fn){if(busy)return;busy=true;clearNotice();updateButtons();try{await fn()}catch(e){notice(errorMessage(e))}finally{busy=false;updateButtons()}}
function linkFor(t){const u=new URL(location.href);u.pathname='/';u.search='';u.hash='cartao='+t;return u.href;}
function renderClients(){const q=$('search').value.trim().toLowerCase();const root=$('list');root.replaceChildren();const active=clients.filter(c=>!c.excluindo);$('total').textContent=active.length;$('totalStamps').textContent=active.reduce((n,c)=>n+c.carimbos,0);$('totalRewards').textContent=active.reduce((n,c)=>n+c.recompensas,0);renderGroupCounts();const filtered=clients.filter(c=>!c.arquivado).filter(c=>(c.nome.toLowerCase().includes(q)||c.telefone.includes(q))&&groupMatches(c,$('customerGroupFilter')?.value));if(!filtered.length)empty(root,q?'Nenhum cliente encontrado.':'Cadastre seu primeiro cliente.');for(const c of filtered){const item=document.createElement('div');item.className='client';const info=document.createElement('div');const name=document.createElement('strong');name.textContent=c.nome;const meta=document.createElement('small');meta.textContent=c.excluindo?'Exclusão pendente — abra para concluir':c.telefone+' · '+customerGroupName(c)+' · '+c.carimbos+'/'+clientCycle(c,config).meta+' · '+c.recompensas+' prêmio(s)'+(c.plano?' · '+planStatus(c.plano):'');info.append(name,meta);const btn=document.createElement('button');btn.className='secondary';btn.textContent='Ficha';btn.onclick=()=>openClient(c.id);const controls=document.createElement('div');controls.className='client-row-actions';const qr=document.createElement('button');qr.type='button';qr.className='primary client-quick-qr';qr.textContent='QR Code';qr.setAttribute('aria-label','Gerar QR Code de '+c.nome);qr.disabled=!!c.excluindo||!validToken(c.token);qr.onclick=()=>quickClientQR(c.id);controls.append(btn,qr);item.append(info,controls);root.append(item);} if(selectedId)renderDetail();renderDue();renderRelationships();if(agendaReady)renderAgendaAdmin();proRender();renderPremiumCounters();renderOperationalAlerts();renderTrash();renderBirthdays();}
function renderDetail(){const c=clients.find(c=>c.id===selectedId);if(!c||c.arquivado){profileReset();closeClientQR();$('details').hidden=true;return;}if($('qrAdmin')&&!$('qrAdmin').hidden){if(c.excluindo||!validToken(c.token)||$('qrAdmin').dataset.token!==c.token)closeClientQR();else $('qrClientName').textContent=c.nome;}$('details').hidden=false;$('detailName').textContent=c.nome;$('detailPhone').textContent=c.telefone+(c.ultimoAtendimento?.toMillis?' · Último atendimento: '+dateFormat.format(c.ultimoAtendimento.toMillis()):'');$('detailCount').textContent=c.carimbos;$('detailRewards').textContent=c.recompensas;const cy=clientCycle(c,config);$('detailGoal').textContent=cy.meta;renderStamps('detailStamps',c.carimbos,cy.meta);$('detailRewardNames').textContent=rewardNames(c);$('redeem').textContent=c.recompensas?'Resgatar: '+rewardGroups(c)[0].nome:'Resgatar recompensa';$('deleteClient').textContent=c.arquivado?'Na lixeira':c.excluindo?'Concluir exclusão antiga':'Mover para lixeira';$('deletePending').hidden=!c.excluindo;renderClientPlan(c);renderClientExtras(c);profileRenderMetrics();updateButtons();}
let db,auth,doc,collection,onSnapshot,runTransaction,serverTimestamp,query,where,orderBy,limit,getDocsFromServer,getDocFromServer,documentId,setDoc,signOut,signInWithPopup,signInWithRedirect,GoogleAuthProvider;
function openClient(id,scroll=true){if(clients.find(c=>c.id===id)?.arquivado)return notice("Cliente arquivado.");if(adminMenuReady){closeManagement();$('plansPanel').hidden=true;$('settings').hidden=true;adminScreen('details','Ficha do cliente','navClients');}closeClientQR();selectedId=id;profileStart(id);renderDetail();const c=clients.find(c=>c.id===id);if(c){$('editName').value=c.nome;$('editPhone').value=c.telefone;$('planStart').value=todayBR();$('planPaid').checked=false;$('assignPlanBox').open=false;refreshPlanOptions(c.plano?.planoId);loadExtraClient(c);}stopHistory?.();$('history').replaceChildren();empty($('history'),'Carregando histórico…');stopHistory=onSnapshot(query(collection(db,'fidelidade_clientes',id,'historico'),orderBy('data','desc')),s=>{const rows=s.docs.map(d=>d.data());if(selectedId!==id)return;renderHistory('history',rows);profileReceiveHistory(id,rows);if($('redeemedTotal'))$('redeemedTotal').textContent='Prêmios resgatados: '+rows.filter(r=>r.tipo==='resgate').length;},e=>notice(errorMessage(e)));if(scroll)$('details').scrollIntoView({behavior:'smooth',block:'start'});}
function resetAdmin(){resetExtraTools();resetFinancialTools();resetDiagnostics();if($('campaignForm')){$('campaignForm').reset();$('campaignList').replaceChildren();}profileReset();stopEnrollmentAdmin();closeClientQR();resetMessagePrefs();clientsReady=false;stopPremiumDashboard();proReset();catalogSeeded={servicos:false,planos:false};resetManagement();stopClients?.();stopHistory?.();stopPlans?.();stopPlans=null;plans=[];planReady=false;editingPlan=null;$('plansPanel').hidden=true;stopClients=stopHistory=null;clients=[];selectedId=null;$('settings').hidden=true;$('details').hidden=true;$('list').replaceChildren();$('history').replaceChildren();if(adminMenuReady)adminScreen('home');}
function rewardNames(c){return rewardGroups(c).map(p=>p.quantidade+' × '+p.nome).join(' · ');}
function paintCard(){if(!activeCard)return;const c=activeCard;const cy=clientCycle(c,config);$('mode').textContent='Clube exclusivo';show('card');$('cardCount').textContent=c.carimbos;$('cardGoal').textContent=cy.meta;$('rewardCount').textContent=c.recompensas;renderStamps('stamps',c.carimbos,cy.meta);$('cardMessage').textContent=c.recompensas?'Você tem recompensa disponível!':'Faltam '+(cy.meta-c.carimbos)+' carimbos para ganhar: '+cy.premioCiclo;$('cardRewardNames').textContent=rewardNames(c);if($('cardNextPrize'))$('cardNextPrize').textContent=cy.premioCiclo;renderHistory('cardHistory',c.historico||[]);renderCustomerPlan(c.plano);paintPublicIdentity(c);paintProfileBenefits(c);setupPremiumCustomer();}
function paintConfig(){applyPublicPrefs();document.title='Clube Fidelidade | '+config.nome;$('brandName').textContent=config.nome.toUpperCase();$('footerName').textContent=config.nome;const mark=$('brandmark');mark.replaceChildren();const image=document.createElement('img');image.src=config.logo||'/brand-icon-192.png';image.alt='';mark.append(image);for(const logo of document.querySelectorAll('.brand-lockup')){logo.src=config.logo||'/brand-logo.webp';logo.alt=config.nome+' — Barber Experience';}if($('welcomeRule'))$('welcomeRule').textContent=publicRuleText(config);if(activeCard)paintCard();if(adminMode&&clients.length)renderClients();}
function loadSettings(){ $('cfgName').value=config.nome;$('cfgGoal').value=config.meta;$('cfgReward').value=config.premio;$('cfgMessage').value=config.mensagem;logoDraft=config.logo;$('cfgLogo').value='';if($('cfgBusinessPhone'))$('cfgBusinessPhone').value=publicCatalog.whatsapp;fillRuleSettings();fillPublicPrefs();if(!messagePrefsDirty)fillMessagePrefs();fillGalleryAdmin(); }
async function init(){
 if(!adminMode&&!token){setupPublicHome();show('home');}
 const version='13.5.1';const base='https://www.gstatic.com/firebasejs/'+version+'/firebase-';
 const [appSDK,authSDK,storeSDK]=await Promise.all([import(base+'app.js'),import(base+'auth.js'),import(base+'firestore.js')]);
 const app=appSDK.initializeApp({apiKey:'AIzaSyDQzx852vAcE9_Ij5W_f1ZKrQ3ui5FWzNI',authDomain:'pedro-du-corte.firebaseapp.com',projectId:'pedro-du-corte',storageBucket:'pedro-du-corte.firebasestorage.app',messagingSenderId:'1029820741223',appId:'1:1029820741223:web:5296027d0f26dcc19406c2'});
 ({doc,collection,onSnapshot,runTransaction,serverTimestamp,query,where,orderBy,limit,getDocsFromServer,getDocFromServer,documentId,setDoc}=storeSDK);({signOut,signInWithPopup,signInWithRedirect,GoogleAuthProvider}=authSDK);
 db=storeSDK.getFirestore(app);
 const configRef=doc(db,'fidelidade_config','publico');
 onSnapshot(configRef,s=>{try{config=validateExtendedConfig(s.exists()?s.data():DEFAULT_CONFIG);publicCatalog=parseCatalog(s.exists()?s.data():{});configReady=true;paintConfig();renderStorefront();if(adminMode)renderGalleryAdmin();refreshRuleOptions();if(adminMode){syncCategoryCustomers();updateButtons()}}catch(e){notice(errorMessage(e))}},e=>{if(adminMode)notice('Não foi possível carregar as configurações: '+errorMessage(e));});
 if(!adminMode){
  if(!token)return;
  if(!validToken(token)){setupPublicHome();show('home');notice('Link do cartão inválido. Solicite um novo ao barbeiro.');return;}
  onSnapshot(doc(db,'fidelidade_cartoes',token),s=>{if(!s.exists()){if(readRememberedCard()?.token===token)forgetRememberedCard();activeCard=null;setupPublicHome();show('home');notice('Cartão não encontrado. Confira o link.');return;}const data=s.data();if(data.cadastroPendente===true){activeCard=null;paintEnrollment(data);return;}activeCard=data;paintCard();},e=>{setupPublicHome();show('home');notice(errorMessage(e))});return;
 }
 $('mode').textContent='Administração';auth=authSDK.getAuth(app);
 authSDK.onAuthStateChanged(auth,async user=>{resetAdmin();if(!user){show('login');return;}if(user.email!==adminEmail||!user.emailVerified||!user.providerData.some(p=>p.providerId==='google.com')){await signOut(auth);notice('Esta conta não tem acesso administrativo.');return;}show('admin');loadEnrollmentAdmin();loadMessagePrefs();startPremiumDashboard();loadPlans();loadManagement();loadAgendaAdmin();proLoad();stopClients=onSnapshot(collection(db,'fidelidade_clientes'),s=>{clients=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));clientsReady=true;renderClients();syncCategoryCustomers();},e=>{clientsReady=false;renderOperationalAlerts();notice(errorMessage(e))});});
 authSDK.getRedirectResult(auth).catch(e=>notice(errorMessage(e)));
 $('signIn').onclick=async()=>{clearNotice();$('signIn').disabled=true;try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});try{await signInWithPopup(auth,provider)}catch(e){if(e.code==='auth/popup-blocked')await signInWithRedirect(auth,provider);else throw e}}catch(e){notice(errorMessage(e))}finally{$('signIn').disabled=false}};
 $('logout').onclick=()=>action(async()=>{await signOut(auth);notice('Sessão encerrada.')});
 setupEnrollmentAdmin();setupManagement();setupAgendaAdmin();setupBusinessContact();setupLoyaltyExtras();setupCustomerGroups();setupRuleSettings();setupEditableSettings();bindMonthly();proSetup();setupClientProfiles();setupPremiumAdmin();setupCampaigns();setupGalleryAdmin();
 $('toggleSettings').onclick=()=>adminOpenStatic('settings','Configurações do clube');
 $('cfgLogo').onchange=async()=>{const file=$('cfgLogo').files[0];if(!file)return;if(file.size>150*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){notice('Escolha uma imagem PNG, JPEG ou WebP de até 150 KB.');$('cfgLogo').value='';return;}try{logoDraft=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});notice('Logomarca selecionada. Salve as configurações.')}catch{notice('Não foi possível ler a imagem.')}};
 $('removeLogo').onclick=()=>{logoDraft='';$('cfgLogo').value='';notice('A logomarca oficial Pedro Du Corte será restaurada ao salvar.');};
 $('configForm').onsubmit=e=>{e.preventDefault();action(async()=>{if(!configReady)throw Error('Aguarde o carregamento das configurações.');const draft=validateConfig({nome:$('cfgName').value,meta:$('cfgGoal').value,premio:$('cfgReward').value,mensagem:$('cfgMessage').value,logo:logoDraft});const phone=$('cfgBusinessPhone').value.trim();await setDoc(configRef,{...draft,...readRuleSettings(draft),aparencia:readPublicPrefs(),whatsappComercial:phone?normalizePhone(phone):'',whatsappComercialV2:true,logoIdentidadeV3:true,vipAutomatico:readVipRules()},{merge:true});notice('Configurações salvas.');})};
 const phoneRef=phone=>doc(db,'fidelidade_telefones',phone);
 const legacyRef=phone=>doc(db,'fidelidade_clientes',phone);
 $('register').onsubmit=e=>{e.preventDefault();action(async()=>{const nome=$('name').value.trim();if(nome.length<2)throw Error('Informe o nome do cliente.');const telefone=normalizePhone($('phone').value);const token=cardToken();const id=cardToken();const ref=doc(db,'fidelidade_clientes',id),cardRef=doc(db,'fidelidade_cartoes',token);const aniversario=parseBirthday($('newBirthday').value),consent=consentFields($('newConsent').checked),categoriaCliente=checkedCustomerGroup($('newCustomerGroup').value);const rule=categoryRule(categoriaCliente,config);const state={carimbos:0,recompensas:0,total:0,meta:rule.meta,metaCategoria:rule.meta,premioCiclo:rule.premio,premioCategoria:rule.premio,premios:[]};await runTransaction(db,async tx=>{const exists=await tx.get(ref);const cardExists=await tx.get(cardRef);const phone=await tx.get(phoneRef(telefone));const legacy=await tx.get(legacyRef(telefone));if(phone.exists()||(legacy.exists()&&legacy.data().telefone===telefone))throw Error('Já existe um cliente com esse telefone.');if(exists.exists()||cardExists.exists())throw Error('Tente cadastrar novamente.');tx.set(phoneRef(telefone),{cliente:id});tx.set(ref,{nome,telefone,token,...state,aniversario,categoriaCliente,...consent,criadoEm:serverTimestamp()});tx.set(cardRef,{...state,...publicIdentity(nome,telefone),historico:[]});});$('register').reset();notice('Cliente cadastrado com sucesso. Abra o cadastro para compartilhar o link.');})};
 $('editClient').onsubmit=e=>{e.preventDefault();const c=clients.find(c=>c.id===selectedId);if(!c||c.excluindo)return;action(async()=>{const nome=$('editName').value.trim(),telefone=normalizePhone($('editPhone').value);if(nome.length<2)throw Error('Informe o nome do cliente.');const ref=doc(db,'fidelidade_clientes',c.id);await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||snap.data().token!==c.token||snap.data().excluindo)throw Error('Reabra o cliente.');const old=snap.data();const current=await tx.get(phoneRef(old.telefone));const target=await tx.get(phoneRef(telefone));const legacy=await tx.get(legacyRef(telefone));const cardRef=doc(db,'fidelidade_cartoes',old.token),cardSnap=await tx.get(cardRef);if(!cardSnap.exists())throw Error('Cartão não encontrado.');const cfgSnap=await tx.get(configRef),cfg=validateExtendedConfig(cfgSnap.exists()?cfgSnap.data():DEFAULT_CONFIG),category=checkedCustomerGroup($('editCustomerGroup').value),goal=categoryGoalState(old,category,cfg);if((target.exists()&&target.data().cliente!==c.id)||(legacy.exists()&&legacy.id!==c.id&&legacy.data().telefone===telefone))throw Error('Já existe um cliente com esse telefone.');if(old.telefone!==telefone&&current.exists()&&current.data().cliente===c.id)tx.delete(phoneRef(old.telefone));tx.set(phoneRef(telefone),{cliente:c.id});tx.update(ref,{nome,telefone,categoriaCliente:category,...goal.state,...(goal.earned?{ultimaRecompensaEm:serverTimestamp()}:{}),aniversario:parseBirthday($('editBirthday').value),...consentFields($('editConsent').checked,old)});tx.update(cardRef,{...publicIdentity(nome,telefone),...goal.state,historico:goalHistory(goal.earned,cardSnap.data().historico)});if(goal.earned)tx.set(doc(collection(db,'fidelidade_clientes',c.id,'historico')),{tipo:'ajuste_meta',servico:'Meta de fidelidade ajustada',quantidade:goal.earned,data:serverTimestamp()});});notice('Dados do cliente atualizados. O link permanece o mesmo.');})};

 $('search').oninput=renderClients;
 $('closeDetail').onclick=()=>{profileReset();closeClientQR();selectedId=null;stopHistory?.();stopHistory=null;$('details').hidden=true;adminOpenStatic('customerListPanel','Clientes','navClients');};
 async function mutate(tipo){const id=selectedId;if(!id)return;const service=$('service').value;await action(async()=>{const ref=doc(db,'fidelidade_clientes',id),eventRef=doc(collection(db,'fidelidade_clientes',id,'historico'));await runTransaction(db,async tx=>{const s=await tx.get(ref);if(!s.exists())throw Error('Cliente não encontrado.');const old=s.data();if(old.excluindo)throw Error('Exclusão em andamento.');if(!validToken(old.token))throw Error('Cartão inválido.');const cr=doc(db,'fidelidade_cartoes',old.token);const cs=await tx.get(cr);if(!cs.exists())throw Error('Cartão não encontrado.');const cfgSnap=await tx.get(configRef);const currentConfig=validateExtendedConfig(cfgSnap.exists()?cfgSnap.data():DEFAULT_CONFIG);const result=updateLoyaltyState(old,tipo,currentConfig);const n=result.state;const event={tipo,servico:tipo==='resgate'?result.premioRecebido:service,recompensa:result.premioRecebido,premio:tipo==='carimbo'&&n.recompensas>old.recompensas+result.converted,data:Date.now()};const historico=[event,...goalHistory(result.converted,cs.data().historico)].slice(0,30);tx.update(ref,{...n,ultimoAtendimento:serverTimestamp(),ultimaVisitaCarimbou:tipo==='carimbo',...(event.premio||result.converted?{ultimaRecompensaEm:serverTimestamp()}:{})});tx.update(cr,{...n,historico});tx.set(eventRef,{...event,data:serverTimestamp()});if(result.converted)tx.set(doc(collection(db,'fidelidade_clientes',id,'historico')),{tipo:'ajuste_meta',servico:'Meta de fidelidade ajustada',quantidade:result.converted,data:serverTimestamp()});});notice(tipo==='carimbo'?'Carimbo registrado com sucesso.':'Recompensa resgatada.');});}
 $('stamp').onclick=()=>{if(!busy&&confirm('Confirmar um atendimento válido para este cliente?'))mutate('carimbo')};
 $('redeem').onclick=()=>{if(!busy&&confirm('Confirmar o resgate da recompensa disponível?'))mutate('resgate')};
 $('copy').onclick=async()=>{const c=clients.find(c=>c.id===selectedId);if(!c||c.excluindo)return;try{await navigator.clipboard.writeText(linkFor(c.token));notice('Link copiado.')}catch{prompt('Copie o link do cliente:',linkFor(c.token))}};
 $('whatsapp').onclick=()=>{const c=clients.find(c=>c.id===selectedId);if(c&&!c.excluindo)window.open(customWhatsApp(c,linkFor(c.token),clientConfig(c,config)),'_blank','noopener,noreferrer')};
 $('deleteClient').onclick=()=>{
  const c=clients.find(c=>c.id===selectedId);
  if(busy||!c)return;
  if(c.arquivado)return notice('Cliente está na lixeira. Use Recuperar.');
  if(!c.excluindo){if(!confirm('Mover '+c.nome+' para a lixeira? O cartão ficará indisponível até restaurar; histórico, carimbos e telefone serão preservados.'))return;return action(async()=>{await archiveClient(c.id,c.token);if(selectedId===c.id){profileReset();selectedId=null;stopHistory?.();stopHistory=null;$('details').hidden=true;adminOpenStatic('customerListPanel','Clientes','navClients');}notice('Cliente movido para a lixeira. Você pode restaurar pelo ADM.');});}
  if(!confirm('Concluir exclusão antiga já iniciada de '+c.nome+'? Esta operação antiga não é recuperável.'))return;
  action(async()=>{
   const ref=doc(db,'fidelidade_clientes',c.id);
   const historyRef=collection(db,'fidelidade_clientes',c.id,'historico');
   const cardRef=doc(db,'fidelidade_cartoes',c.token);
   try{
    await deleteClientData({
     mark:()=>runTransaction(db,async tx=>{
      const snap=await tx.get(ref);if(!snap.exists())throw Error('Cliente não encontrado.');
      const current=snap.data();
      if(current.arquivado||!current.excluindo||!validToken(current.token)||current.token!==c.token)throw Error('O cadastro foi alterado. Reabra o cliente.');
      tx.update(ref,{excluindo:true});tx.delete(cardRef);
     }),
     list:async()=>{const result=await getDocsFromServer(query(historyRef,limit(200)));return result.docs.map(d=>d.ref)},
     remove:refs=>runTransaction(db,async tx=>{
      const snap=await tx.get(ref);if(snap.data()?.arquivado)throw Error('Cliente arquivado.');assertDeletionOwner(snap.exists()?snap.data():null,c.token);
      for(const event of refs)tx.delete(event);
     }),
     finish:()=>runTransaction(db,async tx=>{
      const snap=await tx.get(ref);if(snap.data()?.arquivado)throw Error('Cliente arquivado.');assertDeletionOwner(snap.exists()?snap.data():null,c.token);const phone=phoneRef(snap.data().telefone);const mapping=await tx.get(phone);if(mapping.exists()&&mapping.data().cliente===c.id)tx.delete(phone);
      tx.delete(profileRef(c.id));tx.delete(ref);
     }),
    });
   }catch(e){throw Error('Não foi possível concluir a exclusão. '+errorMessage(e)+' Se o cadastro indicar exclusão pendente, abra-o e tente concluir.')}
   if(selectedId===c.id){profileReset();selectedId=null;stopHistory?.();stopHistory=null;$('details').hidden=true;if(adminMenuReady&&adminCurrent==='details')adminOpenStatic('customerListPanel','Clientes','navClients');}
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
 if($('renewPlan')){$('renewPlan').hidden=!p||p.cancelado||planStatus(p)!=='Vencido';$('renewPlan').disabled=locked||!planReady||!plans.some(x=>x.id===p?.planoId&&x.ativo);}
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
 $('customerPlan').hidden=!p;if($('customerNavPlan'))$('customerNavPlan').hidden=!p;
 if(!p)return;
 const status=planStatus(p);
 $('customerPlanName').textContent=p.nome;$('customerPlanStatus').textContent=status+' · '+p.servico;$('customerPlanStatus').dataset.state=status==='Ativo'?'positive':status==='Vencido'||status==='Pagamento pendente'?'negative':'neutral';
 $('customerPlanRemaining').textContent=status==='Ativo'?Math.max(0,p.limite-p.usados):'0';
 $('customerPlanProgress').style.width=status==='Ativo'?Math.max(0,100-Math.round(100*p.usados/p.limite))+'%':'0%';
 $('customerPlanDates').textContent=p.usados+' de '+p.limite+' utilizados · Válido de '+formatDay(p.inicio)+' até '+formatDay(lastValidDay(p.fim));
}
function bindMonthly(){
 $('togglePlans').onclick=()=>adminOpenStatic('plansPanel','Planos mensais');
 $('closePlans').onclick=()=>adminGoHome();
 $('renewPlan').onclick=()=>{const c=clients.find(x=>x.id===selectedId);if(!c||c.excluindo||planStatus(c.plano)!=='Vencido'||!plans.some(x=>x.id===c.plano.planoId&&x.ativo))return notice('Escolha um plano ativo para renovar.');refreshPlanOptions(c.plano.planoId);$('planStart').value=todayBR();$('planPaid').checked=false;$('assignPlanBox').open=true;$('assignPlanBox').scrollIntoView({behavior:'smooth',block:'start'});notice('Renovação preparada. Confirme os dados e marque o pagamento apenas se recebido.');};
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
   let plano,n={},carimbou=false,premio=false,servico='',converted=0;
   if(tipo==='plano_novo'){
    const cat=await tx.get(doc(db,'fidelidade_planos',params.planId));if(!cat.exists())throw Error('Plano não encontrado.');
    plano=makeCycle(cat.data(),params.planId,cardToken(),params.start,params.paid);servico=plano.nome;
   }else{
    if(!oldPlan)throw Error('Cliente sem plano.');
    if(oldPlan.cancelado)throw Error('Plano cancelado.');
    if(tipo==='plano_uso'){
     plano=consumePlan(oldPlan);servico=plano.servico;
     if(plano.carimba){const publicCfg=await tx.get(doc(db,'fidelidade_config','publico'));const cfg=validateExtendedConfig(publicCfg.exists()?publicCfg.data():DEFAULT_CONFIG);const next=updateLoyaltyState(old,'carimbo',cfg);n=next.state;converted=next.converted;carimbou=true;premio=n.recompensas>old.recompensas+converted;}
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
   const history=[event,...goalHistory(converted,cardSnap.data().historico)].slice(0,30);
   tx.update(ref,{plano,...n,...(tipo==='plano_uso'?{ultimoAtendimento:serverTimestamp(),ultimaVisitaCarimbou:carimbou,...(premio||converted?{ultimaRecompensaEm:serverTimestamp()}:{})}:{})});
   tx.update(cardRef,{plano:publicPlan(plano),...n,historico:history});
   tx.set(eventRef,{...event,planoId:plano.planoId,cicloId:plano.cicloId,preco:plano.preco,pago:plano.pago,data:serverTimestamp()});if(converted)tx.set(doc(collection(db,'fidelidade_clientes',c.id,'historico')),{tipo:'ajuste_meta',servico:'Meta de fidelidade ajustada',quantidade:converted,data:serverTimestamp()});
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
const splitMethod='Dividido';
function splitAmounts(raw,total){
 if(!Number.isSafeInteger(total)||total<0||total>99999999)throw Error('Total inválido.');
 const parts=methods.map((meio,i)=>({meio,valor:typeof raw[i]==='number'?raw[i]:String(raw[i]??'').trim()?parseMoneyBR(raw[i]):0}));
 if(parts.some(p=>!Number.isSafeInteger(p.valor)||p.valor<0)||parts.reduce((n,p)=>n+p.valor,0)!==total||total>0&&parts.filter(p=>p.valor>0).length<2)throw Error('Informe pelo menos duas formas e valores que somem exatamente o total.');
 return parts.filter(p=>p.valor>0);
}
function splitRaw(prefix){return methods.map((_,i)=>$(prefix+'Split'+i)?.value||'');}
function splitFields(prefix){return '<div id="'+prefix+'SplitArea" class="split-payment" hidden><p class="muted">Informe os valores de cada forma. A soma deve ser igual ao valor final, já com descontos.</p>'+methods.map((m,i)=>'<label>'+m+' (R$)<input id="'+prefix+'Split'+i+'" inputmode="decimal" placeholder="0,00"></label>').join('')+'</div>';}
function syncSplit(prefix){const area=$(prefix+'SplitArea');if(!area)return;if(prefix==='pro'&&$('proVisitType').value!=='avulso'&&$(prefix+'Method').value===splitMethod)$(prefix+'Method').value='Pix';area.hidden=$(prefix+'Method').value!==splitMethod;}
function resetSplit(prefix){for(let i=0;i<methods.length;i++)if($(prefix+'Split'+i))$(prefix+'Split'+i).value='';syncSplit(prefix);}
function rowPaymentLabel(r){return r.meio===splitMethod&&Array.isArray(r.pagamentos)?r.pagamentos.map(p=>p.meio+' '+formatMoney(p.valor)).join(' + '):r.meio;}
function paymentPart(r,method){if(r.meio!==splitMethod)return r.meio===method?r.valor:0;if(!Array.isArray(r.pagamentos))return 0;return r.pagamentos.filter(p=>p.meio===method&&Number.isSafeInteger(p.valor)&&p.valor>=0).reduce((n,p)=>n+p.valor,0);}
function cashBalance(rows){let total=0;for(const r of rows){if(r.estornado||!Number.isSafeInteger(r.valor)||r.valor<0)continue;const value=paymentPart(r,'Dinheiro');if(r.tipo==='receita')total+=value;else if(r.tipo==='despesa')total-=value;}return total;}

function validService(s){
 const nome=String(s.nome||'').trim(),preco=Number(s.preco);
 if(!nome||nome.length>80||!Number.isSafeInteger(preco)||preco<0||preco>99999999)throw Error('Informe um nome e um preço válidos.');
 return {id:s.id,nome,preco,ativo:s.ativo!==false};
}
function validEntry(e){
 const descricao=String(e.descricao||'').trim(),valor=Number(e.valor);
 if(!['receita','despesa'].includes(e.tipo)||!descricao||descricao.length>120||!Number.isSafeInteger(valor)||valor<=0||valor>99999999||!validDay(e.dia)||e.dia>todayBR()||![...methods,splitMethod].includes(e.meio))throw Error('Informe uma descrição, valor positivo, pagamento e data válida (até hoje).');
 return {tipo:e.tipo,descricao,valor,dia:e.dia,meio:e.meio,...(e.meio===splitMethod?{pagamentos:splitAmounts(e.split||[],valor)}:{}),origem:'manual',estornado:false};
}
function financeTotals(rows,day=null){
 let entrada=0,saida=0,taxas=0;
 for(const r of rows){if(r.estornado||(day&&r.dia!==day)||!Number.isSafeInteger(r.valor)||r.valor<0)continue;if(r.tipo==='receita'){entrada+=r.valor;taxas+=feeAmount(r);}else if(r.tipo==='despesa')saida+=r.valor;}
 return {entrada,saida,taxas,saldo:entrada-saida-taxas};
}
function feeAmount(r){return Number.isSafeInteger(r.taxa)&&r.taxa>=0&&r.taxa<=r.valor?r.taxa:0;}
function dueGroup(p,day=todayBR(),lead=7){
 if(!p||p.cancelado||!validDay(p.fim))return '';
 if(day>=p.fim)return 'vencido';
 if(!p.pago)return 'pendente';
 const days=(Date.parse(p.fim+'T00:00:00Z')-Date.parse(day+'T00:00:00Z'))/86400000;
 return days<=lead?'proximo':'';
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
 nav.id='managementNav';nav.className='management-grid';
 nav.append(actionButton('Financeiro',()=>openManagement('financePanel')),actionButton('Serviços e preços',()=>openManagement('servicesPanel')),actionButton('Vencimentos dos planos',()=>openManagement('duePanel')));
 nav.append(actionButton('Agendamentos',()=>openManagement('agendaPanel')),actionButton('Clientes e lembretes',()=>openManagement('loyaltyPanel')));heading.after(nav);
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
 <label>Forma de pagamento<select id="financeMethod"><option>Pix</option><option>Dinheiro</option><option>Cartão</option><option>Outro</option><option>Dividido</option></select></label>${splitFields("finance")}
 <label>Data<input type="date" id="financeDate" required></label>
 <button class="primary" id="financeSave" type="submit">Registrar lançamento</button></form>
 <p class="muted">Novas mensalidades confirmadas entram no caixa automaticamente. Use Gestão completa para finalizar serviços, registrar o caixa e carimbar juntos. Aqui, os lançamentos são avulsos. Os valores antigos não são importados automaticamente.</p>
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
 $('closeFinance').onclick=()=>adminGoHome();
 $('closeServices').onclick=()=>adminGoHome();
 $('closeDue').onclick=()=>adminGoHome();
 $('serviceNew').onclick=()=>editService();
 $('serviceForm').onsubmit=e=>{
  e.preventDefault();const id=editingService||cardToken();
  action(async()=>{if(!servicesReady)throw Error('Aguarde a tabela de preços.');const s=validService({id,nome:$('serviceName').value,preco:parseMoneyBR($('servicePrice').value),ativo:$('serviceActive').checked});const ref=doc(db,'fidelidade_gestao','servicos');await runTransaction(db,async tx=>{const d=await tx.get(ref);const list=d.exists()?d.data().itens:BASE_SERVICES;if(!Array.isArray(list))throw Error('Tabela de serviços inválida.');if(!list.some(x=>x.id===id)&&list.length>=100)throw Error('Limite de 100 serviços.');const next=[...list.filter(x=>x.id!==id),s];tx.set(ref,{itens:next});tx.set(catalogRef(),{vitrineServicos:publicServices(next)},{merge:true});});editService();notice('Serviço salvo.');});
 };
 $('financeType').onchange=()=>{ $('financeServiceLabel').hidden=$('financeType').value!=='servico';if($('financeType').value==='servico')fillSale();else{$('financeDescription').value='';$('financeValue').value='';} };
 $('financeService').onchange=fillSale;$('financeMethod').onchange=()=>syncSplit('finance');
 $('financeMonth').onchange=subscribeFinance;
 $('financeForm').onsubmit=e=>{e.preventDefault();action(async()=>{if(!financeReady)throw Error('Aguarde o carregamento do caixa.');if($('financeType').value==='servico'&&!services.some(s=>s.ativo&&s.id===$('financeService').value))throw Error('Selecione um serviço disponível.');const entry=validEntry({tipo:$('financeType').value==='despesa'?'despesa':'receita',descricao:$('financeDescription').value,valor:parseMoneyBR($('financeValue').value),dia:$('financeDate').value,meio:$('financeMethod').value,split:splitRaw('finance')});await setDoc(doc(db,'fidelidade_financeiro',cardToken()),{...entry,criadoEm:serverTimestamp()});$('financeMonth').value=entry.dia.slice(0,7);subscribeFinance();resetSplit('finance');if($('financeType').value==='servico')fillSale();else{$('financeDescription').value='';$('financeValue').value='';}notice('Lançamento registrado.');});};
}
function closeManagement(){
 proReportEpoch++;
 for(const id of ['financePanel','servicesPanel','duePanel','agendaPanel','loyaltyPanel','proPanel'])if($(id))$(id).hidden=true;
 stopFinance?.();stopFinance=null;financeEpoch++;
}
function openManagement(id){
 closeManagement();$('plansPanel').hidden=true;$('settings').hidden=true;$(id).hidden=false;adminScreen(id,adminPanelNames[id]||'Gestão',id==='agendaPanel'?'navAgenda':id==='financePanel'?'navManagement':'');
 if(id==='financePanel'){$('financeMonth').value=todayBR().slice(0,7);$('financeDate').value=todayBR();$('financeDate').max=todayBR();refreshServices();fillSale();subscribeFinance();}
 if(id==='servicesPanel'){editService();renderServices();}
 if(id==='duePanel')renderDue();
 if(id==='agendaPanel')openAgendaAdmin();
 if(id==='loyaltyPanel')renderRelationships();
 $(id).scrollIntoView({behavior:'smooth',block:'start'});
}
function resetManagement(){
 closeManagement();stopAgendaAdmin();stopServices?.();stopServices=null;services=[];servicesReady=false;financeRows=[];financeReady=false;editingService=null;
 if($('financeList')){$('financeList').replaceChildren();$('serviceCatalog').replaceChildren();$('dueList').replaceChildren();}for(const id of ['activityList','reminderList','individualReminders','qrAdminImage'])if($(id))$(id).replaceChildren();
}
function loadManagement(){
 stopServices?.();servicesReady=false;stopServices=onSnapshot(doc(db,'fidelidade_gestao','servicos'),{includeMetadataChanges:true},s=>{services=s.exists()&&Array.isArray(s.data().itens)?s.data().itens:BASE_SERVICES.map(x=>({...x}));servicesReady=true;renderServices();refreshServices();proRender();renderQuickServices();if(!s.metadata?.fromCache&&!s.metadata?.hasPendingWrites)seedPublicCatalog('servicos',services);},e=>{servicesReady=false;renderQuickServices();notice('Não foi possível carregar serviços: '+errorMessage(e));});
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
 $('financeStatus').textContent=financeReady?'Saldo = receitas menos despesas e taxas registradas. Taxas: '+formatMoney(tot.taxas)+'.':'Carregando movimentações...';
 if(!financeReady)return;
 if(!financeRows.length)return empty(root,'Nenhum lançamento neste mês.');
 for(const r of financeRows){const row=document.createElement('div');row.className='plan-item';const text=document.createElement('div');const title=document.createElement('strong');title.textContent=(r.tipo==='despesa'?'− ':'+ ')+formatMoney(r.valor)+' · '+r.descricao;const desc=document.createElement('small');desc.textContent=formatDay(r.dia)+' · '+rowPaymentLabel(r)+(r.estornado?' · Estornado':'')+(r.origem==='plano'?' · Plano mensal':'')+(feeAmount(r)?' · Taxa '+formatMoney(feeAmount(r)):'');text.append(title,desc);row.append(text);if(r.tipo==='receita'&&!r.estornado&&r.valor>0&&r.meio!=='Dinheiro')row.append(actionButton('Editar taxa',()=>editFinanceFee(r)));if(r.origem==='atendimento'&&!r.estornado&&r.valor>0&&validToken(r.atendimentoId))row.append(actionButton('Comprovante',()=>openReceipt(r.atendimentoId)));if(['manual','atendimento'].includes(r.origem)&&!r.estornado)row.append(actionButton('Editar valor',()=>editRecordedAmount(r)));if(['manual','produto','fixa','atendimento'].includes(r.origem)&&!r.estornado)row.append(actionButton(r.origem==='atendimento'?'Estornar valor':'Estornar',()=>proReverseFinance(r)));root.append(row);}
}
// Corrige valores reais, sem recriar atendimentos, alterar carimbos ou reabrir estornos.
function editRecordedAmount(entry){
 if(busy)return;
 const raw=prompt('Novo valor recebido/pago (R$):',proMoney(entry.valor));if(raw===null)return;
 let value;try{value=parseMoneyBR(raw);}catch(e){return notice(errorMessage(e));}
 let parts=null;if(entry.meio===splitMethod){parts=[];for(const method of methods){const raw=prompt('Novo valor em '+method+' (R$)',proMoney(paymentPart(entry,method)));if(raw===null)return;parts.push(raw);}try{splitAmounts(parts,value);}catch(e){return notice(errorMessage(e));}}else if(value===entry.valor)return notice('O valor não foi alterado.');
 if(!confirm('Alterar de '+formatMoney(entry.valor)+' para '+formatMoney(value)+'? O caixa será recalculado.'))return;
 return action(async()=>{await correctRecordedAmount(entry,value,parts);notice('Valor atualizado no caixa e no histórico.');profileRefreshMoney(true);if(!$('proPanel')?.hidden&&['caixa','relatorios'].includes(proTab))proReport();});
}
async function correctRecordedAmount(entry,value,parts=null){
 if(!Number.isSafeInteger(value)||value<0||value>99999999||!Number.isSafeInteger(entry.valor)||entry.valor<0)throw Error('Informe um valor válido.');
 if(!['manual','atendimento'].includes(entry.origem))throw Error('Lançamento vinculado: corrija pela área de origem.');
 await runTransaction(db,async tx=>{
  const ref=doc(db,'fidelidade_financeiro',entry.id),snap=await tx.get(ref),old=snap.exists()?snap.data():null;
  if(old&&(old.estornado||old.origem!==entry.origem||old.valor!==entry.valor))throw Error('O lançamento mudou ou foi estornado. Atualize e confira novamente.');
  if(old&&feeAmount(old)>value)throw Error('Reduza a taxa registrada antes de corrigir para este valor.');
  const actualMethod=old?.meio??entry.meio,split=actualMethod===splitMethod;if(split&&(!parts||JSON.stringify(old?.pagamentos??[])!==JSON.stringify(entry.pagamentos??[])))throw Error('Confira a divisão de pagamento atualizada.');const payment=split?{pagamentos:splitAmounts(parts,value)}:{};if(split&&old&&feeAmount(old)>value-paymentPart({...old,valor:value,...payment},'Dinheiro'))throw Error('A taxa excede a parte paga fora do dinheiro.');
  const audit={valorAnterior:entry.valor,valorOriginal:old?.valorOriginal??entry.valor,valorCorrigidoEm:serverTimestamp()};
  if(entry.origem==='manual'){
   if(!old||!['receita','despesa'].includes(old.tipo)||value<=0)throw Error('Lançamento indisponível. Para zerar um lançamento avulso, use Estornar.');
   tx.update(ref,{valor:value,...payment,...audit});writeFinanceAudit(tx,entry.id,'valor',entry.valor,value,old);return;
  }
  const visitId=String(entry.id).replace(/^atendimento-/,'');
  if(!validToken(visitId)||entry.id!=='atendimento-'+visitId||old&&old.atendimentoId!==visitId)throw Error('Atendimento inválido.');
  const visitRef=doc(db,'fidelidade_atendimentos',visitId),visitSnap=await tx.get(visitRef);
  if(!visitSnap.exists())throw Error('Atendimento não encontrado.');
  const visit=visitSnap.data(),clientId=visit.cliente;
  if(visit.modo!=='avulso'||visit.valor!==entry.valor||!clientId||entry.cliente&&entry.cliente!==clientId||!validDay(visit.dia)||(!old&&entry.valor!==0))throw Error('Atendimento alterado ou não avulso. Atualize a ficha.');
  const clientSnap=await tx.get(doc(db,'fidelidade_clientes',clientId)),historyRef=doc(db,'fidelidade_clientes',clientId,'historico',visitId),historySnap=await tx.get(historyRef);
  if(!clientSnap.exists()||clientSnap.data().excluindo||!historySnap.exists())throw Error('Cliente ou histórico indisponível.');
  const history=historySnap.data();if(history.atendimentoId!==visitId||history.valor!==entry.valor||![...methods,splitMethod].includes(history.meio))throw Error('Histórico alterado. Atualize a ficha.');
  const correction={valor:value,...payment,valorAnterior:entry.valor,valorOriginal:visit.valorOriginal??entry.valor,valorCorrigidoEm:serverTimestamp()};
  tx.update(visitRef,correction);tx.update(historyRef,correction);
  if(old)tx.update(ref,{valor:value,...payment,...audit});
  else if(value>0)tx.set(ref,{tipo:'receita',descricao:visit.servico,valor:value,dia:visit.dia,meio:history.meio,...payment,origem:'atendimento',atendimentoId:visitId,estornado:false,criadoEm:visit.criadoEm??serverTimestamp(),...audit});
  writeFinanceAudit(tx,entry.id,'valor',entry.valor,value,old||{descricao:visit.servico,dia:visit.dia});
 });
}
function proReverseFinance(r){const msg=r.origem==='atendimento'?'Estornar somente o valor financeiro? Carimbos, plano e histórico do atendimento não serão alterados.':r.origem==='produto'?'Estornar a venda e devolver a quantidade ao estoque?':'Estornar este lançamento? Ele ficará no histórico, fora do saldo.';if(!confirm(msg))return;action(async()=>{await runTransaction(db,async tx=>{const ref=doc(db,'fidelidade_financeiro',r.id),snap=await tx.get(ref);if(!snap.exists())throw Error('Lançamento não encontrado.');const old=snap.data();if(old.estornado||old.origem!==r.origem||!['manual','produto','fixa','atendimento'].includes(old.origem))throw Error('Lançamento indisponível.');if(old.origem==='produto'){const ps=await tx.get(proRef()),d=ps.exists()?ps.data():{},p=proList('produtos',d).find(x=>x.id===old.produtoId);if(!p||!Number.isSafeInteger(old.quantidade)||old.quantidade<1||p.qtd+old.quantidade>100000)throw Error('Confira o produto e estoque antes de estornar.');tx.set(proRef(),{produtos:proList('produtos',d).map(x=>x.id===p.id?{...x,qtd:x.qtd+old.quantidade}:x)},{merge:true});}tx.update(ref,{estornado:true,estornadoEm:serverTimestamp()});writeFinanceAudit(tx,r.id,'estorno',old.valor,0,old);});notice('Lançamento estornado.');profileRefreshMoney(true);});}
function renderDue(){
 const root=$('dueList');if(!root)return;root.replaceChildren();
 const rows=clients.filter(c=>!c.excluindo).map(c=>({c,g:dueGroup(c.plano,todayBR(),reminderPrefs.diasPlano)})).filter(x=>x.g);
 for(const [g,id] of [['vencido','dueExpired'],['pendente','duePending'],['proximo','dueSoon']])$(id).textContent=rows.filter(x=>x.g===g).length;
 if(!rows.length)return empty(root,'Nenhum plano vencido, pendente ou próximo do vencimento.');
 for(const {c,g} of rows.sort((a,b)=>a.c.plano.fim.localeCompare(b.c.plano.fim))){const p=c.plano,row=document.createElement('div');row.className='plan-item';const info=document.createElement('div');const title=document.createElement('strong');title.textContent=c.nome;const desc=document.createElement('small');desc.textContent=({vencido:'Vencido',pendente:'Pagamento pendente',proximo:'Vence em breve'})[g]+' · '+p.nome+' · renovação em '+formatDay(p.fim);info.append(title,desc);row.append(info,actionButton('Abrir',()=>{closeManagement();openClient(c.id)}));root.append(row);}
}

// Vitrine pública: apenas catálogo, preços e contato comercial. Nunca lê cadastros privados.
const DEFAULT_BUSINESS_PHONE='11926487239';
let publicCatalog={servicos:null,planos:null,whatsapp:DEFAULT_BUSINESS_PHONE};
let catalogSeeded={servicos:false,planos:false};
const catalogRef=()=>doc(db,'fidelidade_config','publico');
function publicServices(list){return (Array.isArray(list)?list:[]).filter(s=>s.ativo!==false&&typeof s.nome==='string'&&s.nome.trim()&&Number.isSafeInteger(s.preco)&&s.preco>=0).slice(0,100).map(s=>({id:String(s.id||''),nome:s.nome.slice(0,80),preco:s.preco}));}
function publicPlans(list){return (Array.isArray(list)?list:[]).filter(p=>p.ativo===true&&typeof p.nome==='string'&&p.nome.trim()&&Number.isSafeInteger(p.preco)&&p.preco>=0&&Number.isInteger(p.limite)&&p.limite>=1&&p.limite<=100&&['Corte','Barba','Corte ou barba','Corte + barba'].includes(p.servico)).slice(0,100).map(p=>({id:String(p.id||''),nome:p.nome.slice(0,80),preco:p.preco,limite:p.limite,servico:p.servico,carimba:p.carimba===true}));}
function parseCatalog(raw={}){
 const servicos=Array.isArray(raw.vitrineServicos)?publicServices(raw.vitrineServicos):null;
 const planos=Array.isArray(raw.vitrinePlanos)?publicPlans(raw.vitrinePlanos.map(p=>({...p,ativo:true}))):null;
 const whatsapp=raw.whatsappComercialV2===true?(/^\d{10,11}$/.test(raw.whatsappComercial||'')?raw.whatsappComercial:''):DEFAULT_BUSINESS_PHONE;
 return {servicos,planos,whatsapp,agenda:parsePublicAgenda(raw.agendaPublica),galeria:galleryPhotos(raw.galeriaPublica),promocao:parsePromo(raw.promocaoProgramada)};
}
function displayBusinessPhone(p){return '('+p.slice(0,2)+') '+p.slice(2,-4)+'-'+p.slice(-4);}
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
// O telefone serve somente para recuperar um cartão já autorizado pelo link individual.
const MEMBER_STORAGE_KEY='pedro-fidelidade-member-v1';
function readRememberedCard(storage){
 try{const s=storage??localStorage,v=JSON.parse(s.getItem(MEMBER_STORAGE_KEY)||'null');return v&&typeof v.phoneHash==='string'&&/^[a-f0-9]{64}$/.test(v.phoneHash)&&validToken(v.token)?v:null;}catch{return null;}
}
async function memberPhoneHash(phone){const bytes=new TextEncoder().encode(normalizePhone(phone));const hash=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');}
async function findRememberedCard(phone,storage){const saved=readRememberedCard(storage);return saved&&saved.phoneHash===await memberPhoneHash(phone)?saved.token:'';}
async function saveRememberedCard(phone,cardToken,last,storage){
 const normalized=normalizePhone(phone);if(!validToken(cardToken)||!/^\d{4}$/.test(last||'')||normalized.slice(-4)!==last)throw Error('Confira o número de WhatsApp cadastrado neste cartão.');
 const data={phoneHash:await memberPhoneHash(normalized),token:cardToken};try{const s=storage??localStorage;s.setItem(MEMBER_STORAGE_KEY,JSON.stringify(data));}catch{throw Error('O navegador não permite salvar o cartão neste aparelho. Continue usando seu link individual.');}return true;
}
function forgetRememberedCard(storage){try{(storage??localStorage).removeItem(MEMBER_STORAGE_KEY);return true;}catch{return false;}}
function setupPublicHome(){
 const home=$('home');if($('storefront'))return;
 home.classList.add('storefront-home');
 $('mode').textContent='Barbearia';
  const wrap=document.createElement('div');wrap.id='storefront';wrap.innerHTML=`
 <section class="panel storefront-panel price-panel" id="publicServicesSection" hidden><div class="price-panel-heading"><h2 id="publicServicesTitle">Serviços e preços</h2><button id="closePublicPrices" class="secondary price-close" type="button" aria-label="Fechar tabela de preços">Fechar ×</button></div><div id="publicServices" class="service-menu" aria-live="polite"></div></section>
 <section class="panel storefront-panel" id="publicPlansSection" hidden><h2 id="publicPlansTitle">Planos mensais</h2><div id="publicPlans" class="storefront-grid"></div><p id="publicPlansInfo" class="muted"></p></section>
 <section class="panel storefront-panel member-panel" id="memberAccess"><div class="eyebrow">CLUBE EXCLUSIVO</div><h2>Seu cartão de fidelidade</h2><p>Consulte seus carimbos e recompensas pelo seu número de WhatsApp.</p><details id="memberDetails"><summary>Já sou membro — acessar meu cartão</summary><form id="publicCardForm"><label>Seu WhatsApp com DDD<input id="publicCardPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(11) 99999-9999" maxlength="20" required></label><button class="primary" type="submit">Ver meus carimbos</button></form><p id="publicCardHelp" class="muted">No primeiro acesso, abra o link que recebeu do Pedro e salve seu cartão neste aparelho.</p><a id="requestCardLink" class="secondary storefront-link" target="_blank" rel="noopener noreferrer" hidden>Solicitar meu cartão pelo WhatsApp</a><button type="button" id="forgetMemberCard" class="secondary" hidden>Esquecer cartão neste aparelho</button><p id="memberStatus" role="status" aria-live="polite" class="muted"></p></details></section>`;
 home.append(wrap);setupPublicAgenda();
 $('heroMember').onclick=()=>{$('memberDetails').open=true;$('memberAccess').scrollIntoView({behavior:'smooth',block:'start'});};
 $('heroPrices').onclick=()=>setPublicPrices($('publicServicesSection').hidden,true);
 $('closePublicPrices').onclick=()=>setPublicPrices(false,true);
 $('publicCardForm').onsubmit=async e=>{e.preventDefault();const status=$('memberStatus'),request=$('requestCardLink');request.hidden=true;request.removeAttribute('href');try{const phone=normalizePhone($('publicCardPhone').value);const remembered=await findRememberedCard(phone);if(remembered){const dest=new URL(linkFor(remembered));if(dest.pathname===location.pathname&&dest.search===location.search){location.hash=dest.hash;location.reload();}else location.assign(dest.href);return;}status.textContent='Cartão ainda não salvo neste aparelho. Solicite seu link individual ao Pedro ou abra o link que já recebeu.';const href=configReady&&publicPrefs(config.aparencia).showContact?contactHref('Olá, Pedro! Gostaria de acessar meu cartão fidelidade. Meu WhatsApp cadastrado é '+displayBusinessPhone(phone)+'. Pode me enviar o link individual?'):'';if(href){request.href=href;request.hidden=false;}}catch(err){status.textContent=err.message||'Não foi possível consultar o cartão neste aparelho.';}};
 $('publicCardPhone').oninput=()=>{$('requestCardLink').hidden=true;$('requestCardLink').removeAttribute('href');$('memberStatus').textContent='';};
 $('forgetMemberCard').hidden=!readRememberedCard();$('forgetMemberCard').onclick=()=>{if(forgetRememberedCard()){$('forgetMemberCard').hidden=true;$('memberStatus').textContent='Cartão removido deste aparelho.';}else $('memberStatus').textContent='Não foi possível limpar o cartão neste navegador.';};
 renderStorefront();
}
function setPublicPrices(open,move=false){
 const panel=$('publicServicesSection'),button=$('heroPrices');if(!panel||!button)return;
 const expanded=open===true&&publicPrefs(config.aparencia).showServices;
 panel.hidden=!expanded;button.setAttribute('aria-expanded',String(expanded));$('heroPricesLabel').textContent=expanded?'Ocultar serviços e preços':'Ver serviços e preços';
 if(move){if(expanded)panel.scrollIntoView({behavior:'smooth',block:'start'});else if(!button.hidden){button.focus({preventScroll:true});button.scrollIntoView({behavior:'smooth',block:'center'});}}
}
function renderStorefront(){
 renderPublicAgenda();applyPublicPrefs();if(!$('storefront'))return;renderGallery();renderPromoPublic();
 const servicesRoot=$('publicServices'),plansRoot=$('publicPlans');servicesRoot.replaceChildren();plansRoot.replaceChildren();
 const safeServices=publicCatalog.servicos??publicServices(BASE_SERVICES);
 if(!configReady){empty(servicesRoot,'Carregando a tabela de preços…');}else for(const g of serviceGroups(safeServices)){const group=document.createElement('section');group.className='service-group';const heading=document.createElement('h3');heading.textContent=g.title;group.append(heading);for(const s of g.items){const row=document.createElement('div');row.className='storefront-item';const name=document.createElement('span');name.textContent=s.nome;const price=document.createElement('strong');price.textContent=formatMoney(s.preco);row.append(name,price);group.append(row);}servicesRoot.append(group);}
 if(configReady&&!safeServices.length)empty(servicesRoot,'Consulte os serviços disponíveis com o Pedro.');
 for(const p of publicCatalog.planos||[]){const card=document.createElement('article');card.className='storefront-plan';const name=document.createElement('h3');name.textContent=p.nome;const price=document.createElement('div');price.className='plan-price';price.textContent=formatMoney(p.preco);const per=document.createElement('small');per.textContent=' / mês';price.append(per);const includes=document.createElement('p');includes.textContent=p.limite+' atendimento(s) por mês · '+p.servico+(p.carimba?' · Também acumula carimbos':'');card.append(name,price,includes);const href=contactHref('Olá, Pedro! Tenho interesse no plano mensal '+p.nome+' ('+formatMoney(p.preco)+' / mês).');if(href){const a=document.createElement('a');a.className='primary storefront-link';a.textContent='Quero este plano';a.href=href;a.target='_blank';a.rel='noopener noreferrer';card.append(a);}plansRoot.append(card);}
 $('publicPlansInfo').textContent='Escolha um plano e confirme a contratação diretamente com o Pedro.';
 const href=contactHref('Olá, Pedro! Gostaria de combinar um atendimento ou saber mais sobre o Clube Fidelidade.');
 const canContact=configReady&&publicPrefs(config.aparencia).showContact&&!!href;
 const contact=$('heroContact');contact.hidden=!canContact;if(canContact)contact.href=href;else contact.removeAttribute('href');
 $('publicContactInfo').textContent=href?'WhatsApp: '+displayBusinessPhone(publicCatalog.whatsapp):'O contato comercial será disponibilizado em breve.';
}
function setupBusinessContact(){
 if($('cfgBusinessPhone'))return;
 const label=document.createElement('label');label.textContent='WhatsApp comercial (público)';
 const input=document.createElement('input');input.id='cfgBusinessPhone';input.type='tel';input.inputMode='tel';input.placeholder='(11) 99999-9999';label.append(input);
 const note=document.createElement('p');note.className='muted';note.textContent='Este número será divulgado na página pública. Deixe vazio para não divulgar.';
 $('configForm').querySelector('button[type=submit]').before(label,note);
}

// Horários livres são divulgados sem nomes, contatos ou dados de reservas.
// A confirmação é feita pelo administrador, após o pedido pelo WhatsApp.
let agendaState={ativo:false,horarios:[]},agendaReady=false,stopAgenda=null,selectedAppointment='';
const agendaRef=()=>doc(db,'fidelidade_gestao','agenda');
function timeMinutes(s){if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(s||''))return -1;const [h,m]=s.split(':').map(Number);return h*60+m;}
function minutesTime(m){return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');}
function clockBR(now=new Date()){return new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now);}
function slotFuture(slot,day=todayBR(),clock=clockBR()){return slot.dia>day||slot.dia===day&&slot.hora>clock;}
function cleanAgenda(raw){return {ativo:raw?.ativo===true,horarios:Array.isArray(raw?.horarios)?raw.horarios:[]};}
function visibleAgenda(raw,day=todayBR(),clock=clockBR()){
 const a=cleanAgenda(raw);return {ativo:a.ativo,horarios:a.ativo?a.horarios.filter(s=>s.status==='livre'&&validDay(s.dia)&&timeMinutes(s.hora)>=0&&timeMinutes(s.fim)>timeMinutes(s.hora)&&slotFuture(s,day,clock)).map(s=>({id:s.id,dia:s.dia,hora:s.hora,fim:s.fim})).sort((a,b)=>(a.dia+a.hora).localeCompare(b.dia+b.hora)):[]};
}
function parsePublicAgenda(raw){
 return {ativo:raw?.ativo===true,horarios:Array.isArray(raw?.horarios)?raw.horarios.filter(s=>typeof s.id==='string'&&s.id===s.dia+'T'+s.hora&&validDay(s.dia)&&timeMinutes(s.hora)>=0&&timeMinutes(s.fim)>timeMinutes(s.hora)).map(s=>({id:s.id,dia:s.dia,hora:s.hora,fim:s.fim})):[]};
}
function generateSlots(list,dia,inicio,fim,duration,day=todayBR(),clock=clockBR()){
 const start=timeMinutes(inicio),end=timeMinutes(fim),step=Number(duration);
 if(!validDay(dia)||dia<day||start<0||end<=start||![15,20,30,40,45,60,90,120].includes(step)||end-start<step)throw Error('Informe data, início, fim e duração válidos.');
 const distance=(Date.parse(dia+'T00:00:00Z')-Date.parse(day+'T00:00:00Z'))/86400000;
 if(distance>180)throw Error('Abra horários para até 180 dias de antecedência.');
 const result=[...list];let added=0;
 for(let t=start;t+step<=end;t+=step){const hora=minutesTime(t),endTime=minutesTime(t+step);if(!slotFuture({dia,hora},day,clock))continue;
  if(list.some(s=>s.dia===dia&&timeMinutes(s.hora)<t+step&&timeMinutes(s.fim)>t))continue;
  result.push({id:dia+'T'+hora,dia,hora,fim:endTime,status:'livre'});added++;
 }
 if(!added)throw Error('Nenhum horário novo disponível. Confira a data e os horários já cadastrados.');
 if(result.length>500)throw Error('Limite de 500 horários. Remova horários antigos sem agendamentos antes de criar outros.');
 return {horarios:result,added};
}
function pickSlot(list,id){const s=list.find(x=>x.id===id);if(!s)throw Error('Horário não encontrado. Atualize a agenda.');return s;}
function changeSlot(list,id,operation,details={}){
 const s=pickSlot(list,id);let next;
 if(operation==='book'){
  if(s.status!=='livre'||!slotFuture(s))throw Error('Este horário não está mais disponível.');
  const nome=String(details.nome||'').trim(),servico=String(details.servico||'').trim();
  if(nome.length<2||nome.length>100||!servico||servico.length>100)throw Error('Informe nome e serviço.');
  const telefone=String(details.telefone||'').trim()?normalizePhone(details.telefone):'';
  next={...s,status:'reservado',nome,telefone,servico};
 }else if(operation==='release'){
  if(s.status==='livre')throw Error('Horário já está livre.');next={id:s.id,dia:s.dia,hora:s.hora,fim:s.fim,status:'livre'};
 }else if(operation==='block'){
  if(s.status!=='livre')throw Error('Somente horários livres podem ser bloqueados.');next={...s,status:'bloqueado'};
 }else if(operation==='delete'){
  if(s.status==='reservado')throw Error('Cancele a reserva antes de remover o horário.');
  return list.filter(x=>x.id!==id);
 }else throw Error('Operação inválida.');
 return list.map(x=>x.id===id?next:x);
}
async function writeAgenda(mutator,contactUpdate=null){
 if(!agendaReady)throw Error('Aguarde o carregamento da agenda.');
 await runTransaction(db,async tx=>{
  const ref=agendaRef(),pub=catalogRef(),s=await tx.get(ref),p=await tx.get(pub);
  const old=cleanAgenda(s.exists()?s.data():{}),next=mutator(old),raw=p.exists()?p.data():{};
  const phone=contactUpdate===null?parseCatalog(raw).whatsapp:contactUpdate;
  if(next.ativo&&!/^\d{10,11}$/.test(phone))throw Error('Cadastre o WhatsApp comercial antes de ativar os agendamentos.');
  tx.set(ref,next);tx.set(pub,{agendaPublica:visibleAgenda(next),...(contactUpdate===null?{}:{whatsappComercial:phone,whatsappComercialV2:true})},{merge:true});
 });
}
function setupAgendaAdmin(){
 if($('agendaPanel'))return;
 const section=document.createElement('section');section.id='agendaPanel';section.className='panel';section.hidden=true;
 section.innerHTML=`
 <div class="heading"><h2>Agendamentos</h2><button type="button" class="secondary" id="agendaClose">Fechar</button></div>
 <div class="reward"><span>Visibilidade para clientes</span><strong id="agendaStatus" style="font-size:16px">Desativada</strong></div>
 <form id="agendaSettings"><label class="checkline"><input type="checkbox" id="agendaPublicToggle"> Mostrar agendamento no site dos clientes</label>
 <label>WhatsApp comercial<input id="agendaPhone" type="tel" inputmode="tel" placeholder="(11) 99999-9999"></label>
 <p class="muted">Ao ativar, os clientes veem apenas horários livres e solicitam pelo WhatsApp. Você confirma aqui. Ao desativar, a agenda continua disponível somente para você.</p>
 <button class="primary" type="submit" id="agendaSettingsSave">Salvar visibilidade</button></form>
 <h3>Disponibilizar horários</h3><form id="agendaGenerate">
 <label>Dia<input type="date" id="agendaDay" required></label>
 <div class="actions" style="grid-template-columns:1fr 1fr;margin:0"><label>Das<input type="time" id="agendaStart" value="09:00" required></label><label>Até<input type="time" id="agendaEnd" value="18:00" required></label></div>
 <label>Duração de cada atendimento<select id="agendaDuration"><option value="15">15 min</option><option value="20">20 min</option><option value="30" selected>30 min</option><option value="40">40 min</option><option value="45">45 min</option><option value="60">1 hora</option><option value="90">1h30</option><option value="120">2 horas</option></select></label>
 <button type="submit" class="primary" id="agendaGenerateSave">Criar horários</button></form>
 <h3>Minha agenda</h3><label>Visualizar dia<input type="date" id="agendaFilter"></label><p id="agendaSummary" class="muted"></p><div id="agendaList"></div>
 <section id="appointmentEditor" class="monthly-area" hidden><h3>Confirmar agendamento</h3><p id="appointmentTime"></p><form id="appointmentForm"><label>Nome do cliente<input id="appointmentName" maxlength="100" required></label><label>WhatsApp (opcional)<input id="appointmentPhone" type="tel"></label><label>Serviço<input id="appointmentService" maxlength="100" required placeholder="Corte, barba..."></label><div class="actions"><button type="submit" class="primary" id="appointmentSave">Confirmar reserva</button><button type="button" class="secondary" id="appointmentClose">Voltar</button></div></form></section>`;
 $('duePanel').after(section);$('agendaClose').onclick=()=>{$('appointmentEditor').hidden=true;adminGoHome();};
 $('agendaSettings').onsubmit=e=>{e.preventDefault();action(async()=>{const enabled=$('agendaPublicToggle').checked,text=$('agendaPhone').value.trim(),phone=text?normalizePhone(text):'';if(enabled&&!phone)throw Error('Informe seu WhatsApp comercial para permitir pedidos.');await writeAgenda(a=>({...a,ativo:enabled}),phone);notice(enabled?'Agendamento liberado para os clientes.':'Agendamento escondido dos clientes.');});};
 $('agendaGenerate').onsubmit=e=>{e.preventDefault();action(async()=>{const day=$('agendaDay').value;let added=0;await writeAgenda(a=>{const next=generateSlots(a.horarios,day,$('agendaStart').value,$('agendaEnd').value,$('agendaDuration').value);added=next.added;return {...a,horarios:next.horarios};});$('agendaFilter').value=day;renderAgendaAdmin();notice(added+' horário(s) criado(s).');});};
 $('agendaFilter').onchange=()=>{$('appointmentEditor').hidden=true;renderAgendaAdmin();};
 $('appointmentClose').onclick=()=>{$('appointmentEditor').hidden=true;selectedAppointment=''};
 $('appointmentForm').onsubmit=e=>{e.preventDefault();action(async()=>{const id=selectedAppointment,details={nome:$('appointmentName').value,telefone:$('appointmentPhone').value,servico:$('appointmentService').value};await writeAgenda(a=>({...a,horarios:changeSlot(a.horarios,id,'book',details)}));$('appointmentEditor').hidden=true;selectedAppointment='';notice('Agendamento confirmado. O horário não aparece mais como livre.');});};
}
function stopAgendaAdmin(){stopAgenda?.();stopAgenda=null;agendaState={ativo:false,horarios:[]};agendaReady=false;selectedAppointment='';if($('appointmentEditor'))$('appointmentEditor').hidden=true;if($('agendaList'))$('agendaList').replaceChildren();}
function loadAgendaAdmin(){
 stopAgenda?.();agendaReady=false;
 stopAgenda=onSnapshot(agendaRef(),s=>{agendaState=cleanAgenda(s.exists()?s.data():{});agendaReady=true;renderAgendaAdmin();proRender();renderOperationalAlerts();checkAppointmentNotification();},e=>{agendaReady=false;renderOperationalAlerts();notice('Não foi possível carregar a agenda: '+errorMessage(e));});
}
function openAgendaAdmin(){if(!$('agendaDay').value)$('agendaDay').value=todayBR();$('agendaDay').min=todayBR();if(!$('agendaFilter').value)$('agendaFilter').value=todayBR();$('agendaPhone').value=publicCatalog.whatsapp;$('agendaPublicToggle').checked=agendaState.ativo;renderAgendaAdmin();}
function editAppointment(s){selectedAppointment=s.id;$('appointmentTime').textContent=formatDay(s.dia)+' · '+s.hora+' às '+s.fim;$('appointmentForm').reset();$('appointmentEditor').hidden=false;$('appointmentEditor').scrollIntoView({behavior:'smooth'});}
function slotCommand(s,op){
 const text=op==='release'?(s.status==='reservado'?'Cancelar a reserva e liberar este horário?':'Desbloquear este horário?'):op==='delete'?'Remover este horário da agenda?':'Bloquear este horário para os clientes?';
 if(!confirm(text))return;action(async()=>{await writeAgenda(a=>({...a,horarios:changeSlot(a.horarios,s.id,op)}));notice('Agenda atualizada.');});
}
function renderAgendaAdmin(){
 const root=$('agendaList');if(!root)return;
 $('agendaStatus').textContent=agendaState.ativo?'Ativada':'Desativada';
 if(!busy)$('agendaPublicToggle').checked=agendaState.ativo;
 for(const id of ['agendaSettingsSave','agendaGenerateSave','appointmentSave'])$(id).disabled=busy||!agendaReady;
 root.replaceChildren();if(!agendaReady){$('agendaSummary').textContent='Carregando agenda...';return;}
 const date=$('agendaFilter').value||todayBR(),items=agendaState.horarios.filter(s=>s.dia===date).sort((a,b)=>a.hora.localeCompare(b.hora));
 $('agendaSummary').textContent=items.filter(s=>s.status==='livre').length+' livres · '+items.filter(s=>s.status==='reservado').length+' confirmados · '+items.filter(s=>s.status==='bloqueado').length+' bloqueados';
 if(!items.length)return empty(root,'Nenhum horário cadastrado para este dia.');
 for(const s of items){const box=document.createElement('div');box.className='plan-item';box.style.cssText='flex-wrap:wrap;align-items:flex-start';const info=document.createElement('div');const title=document.createElement('strong');title.textContent=s.hora+' – '+s.fim;const desc=document.createElement('small');desc.textContent=s.status==='reservado'?'Confirmado · '+s.nome+' · '+s.servico+(s.telefone?' · '+s.telefone:''):s.status==='bloqueado'?'Bloqueado':s.status==='concluido'?'Concluído · '+s.nome:s.status==='faltou'?'Faltou · '+s.nome:slotFuture(s)?'Livre':'Horário passado';info.append(title,desc);box.append(info);
 const buttons=document.createElement('div');buttons.style.cssText='display:flex;flex-wrap:wrap;gap:6px';
 if(s.status==='reservado'&&s.dia===todayBR()&&s.telefone){const c=clients.find(c=>c.telefone===s.telefone&&!c.excluindo);if(c)buttons.append(actionButton('Finalizar',()=>{proOpen('atendimento');$('proClient').value=c.id;proAppointments();$('proAppointment').value=s.id;}));}if(s.status==='livre'&&slotFuture(s)){buttons.append(actionButton('Reservar',()=>editAppointment(s)),actionButton('Bloquear',()=>slotCommand(s,'block')));}
 if(s.status==='reservado'&&/^\d{10,11}$/.test(s.telefone||'')&&slotFuture(s)){buttons.append(actionButton('Enviar confirmação',()=>{const current=agendaState.horarios.find(x=>x.id===s.id);if(!current||current.status!=='reservado'||current.telefone!==s.telefone||!slotFuture(current))return notice('Esta reserva mudou. Abra a agenda novamente.');const msg='Olá, '+current.nome+'! Seu horário no '+config.nome+' está confirmado para '+formatDay(current.dia)+', às '+current.hora+', para '+current.servico+'. Esperamos você!';window.open('https://wa.me/55'+current.telefone+'?text='+encodeURIComponent(msg),'_blank','noopener,noreferrer');}));}if(['reservado','bloqueado'].includes(s.status))buttons.append(actionButton(s.status==='reservado'?'Cancelar reserva':'Desbloquear',()=>slotCommand(s,'release')));
 if(['livre','bloqueado'].includes(s.status))buttons.append(actionButton('Remover',()=>slotCommand(s,'delete')));if(['concluido','faltou'].includes(s.status)&&s.dia<todayBR())buttons.append(actionButton('Arquivar',()=>proArchiveSlot(s)));
 box.append(buttons);root.append(box);}
}
function proArchiveSlot(s){if(!confirm('Arquivar este horário? O registro ficará preservado no backup.'))return;action(async()=>{await runTransaction(db,async tx=>{const ref=agendaRef(),snap=await tx.get(ref),a=cleanAgenda(snap.exists()?snap.data():{}),current=pickSlot(a.horarios,s.id);if(!['concluido','faltou'].includes(current.status)||current.dia>=todayBR())throw Error('Horário indisponível.');a.horarios=a.horarios.filter(x=>x.id!==s.id);tx.set(doc(db,'fidelidade_agenda_arquivo',s.id),{...current,arquivadoEm:serverTimestamp()});tx.set(ref,a);tx.set(catalogRef(),{agendaPublica:visibleAgenda(a)},{merge:true});});notice('Horário arquivado.');});}
function setupPublicAgenda(){
 if($('publicAgenda'))return;
 const section=document.createElement('section');section.className='panel storefront-panel';section.id='publicAgenda';section.hidden=true;
 section.innerHTML=`<h2>Agendar atendimento</h2><p>Escolha um horário disponível e envie seu pedido. O horário só é confirmado quando o Pedro responder.</p><form id="publicAgendaForm"><label>Data<select id="publicAgendaDay" required></select></label><label>Horário<select id="publicAgendaSlot" required></select></label><label>Serviço<select id="publicAgendaService" required></select></label><label>Seu nome<input id="publicAgendaName" required maxlength="100" autocomplete="given-name"></label><button class="primary" type="submit" id="publicAgendaSend">Solicitar pelo WhatsApp</button></form><p id="publicAgendaInfo" class="muted"></p>`;
 $('publicServicesSection').after(section);$('publicAgendaDay').onchange=renderPublicSlots;
 $('publicAgendaForm').onsubmit=e=>{e.preventDefault();const agenda=publicCatalog.agenda||{},slot=(agenda.horarios||[]).find(s=>s.id===$('publicAgendaSlot').value),nome=$('publicAgendaName').value.trim(),servico=$('publicAgendaService').value;
 if(!agenda.ativo||!slot||!slotFuture(slot)||nome.length<2||!servico){notice('Selecione um horário válido e informe seu nome.');return;}
 const href=contactHref('Olá, Pedro! Quero solicitar um agendamento.\nNome: '+nome+'\nServiço: '+servico+'\nData: '+formatDay(slot.dia)+'\nHorário: '+slot.hora+' até '+slot.fim+'\nAguardo sua confirmação.');
 if(href)window.open(href,'_blank','noopener,noreferrer');else notice('Agendamento indisponível no momento.');
 };
}
function replaceOptions(select,options){
 const previous=select.value;select.replaceChildren();for(const {value,label} of options){const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);}if([...select.options].some(o=>o.value===previous))select.value=previous;
}
function renderPublicSlots(){
 if(!$('publicAgenda'))return;const a=publicCatalog.agenda||{},date=$('publicAgendaDay').value;
 const slots=(a.horarios||[]).filter(s=>s.dia===date&&slotFuture(s));replaceOptions($('publicAgendaSlot'),slots.map(s=>({value:s.id,label:s.hora+' – '+s.fim})));
 $('publicAgendaSend').disabled=!a.ativo||!slots.length||!publicCatalog.whatsapp||!$('publicAgendaService').options.length;
}
function renderPublicAgenda(){
 const a=publicCatalog.agenda||{};if($('publicAgenda')){const pending=(a.horarios||[]).filter(s=>slotFuture(s));const enabled=a.ativo===true&&!!publicCatalog.whatsapp;
 $('publicAgenda').hidden=!enabled;if(enabled){
 replaceOptions($('publicAgendaDay'),[...new Set(pending.map(s=>s.dia))].sort().map(d=>({value:d,label:formatDay(d)})));
 replaceOptions($('publicAgendaService'),(publicCatalog.servicos??publicServices(BASE_SERVICES)).map(s=>({value:s.nome,label:s.nome+' · '+formatMoney(s.preco)})));
 $('publicAgendaForm').hidden=!pending.length;$('publicAgendaInfo').textContent=pending.length?'Confirme a disponibilidade pelo WhatsApp.':'Nenhum horário disponível no momento.';renderPublicSlots();
 }}
 const card=$('card');if(!card)return;
 let link=$('cardAgendaLink');if(!link){link=document.createElement('a');link.id='cardAgendaLink';link.className='primary storefront-link';link.style.cssText='display:block;text-align:center;text-decoration:none;padding:13px;border-radius:10px;font-weight:750;margin:12px 0';link.textContent='Agendar atendimento';link.href='./?agenda=1#agendamento';const history=$('customerHistoryPanel');if(history)history.before(link);else card.prepend(link);}
 link.hidden=!(a.ativo===true&&publicCatalog.whatsapp);
}

// Relacionamento: sugestões automáticas, envio manual e consentimento privado.
const REMINDER_LABELS={obrigado:'Agradecimento',retorno15:'15 dias sem retorno',retorno30:'30 dias sem retorno',aniversario:'Aniversário',perto:'Próximo do prêmio',premio:'Prêmio disponível',plano:'Mensalidade e renovação'};
function stampCorrection(old,cfg=DEFAULT_CONFIG){
 cfg=clientConfig(old,cfg);const {meta,premioCiclo}=cycle(old,cfg);
 if(!Number.isSafeInteger(old.carimbos)||old.carimbos<=0||old.carimbos>=meta||!Number.isSafeInteger(old.total)||old.total<=0)throw Error('Não há carimbos neste ciclo para retirar.');
 return {carimbos:old.carimbos-1,total:old.total-1,recompensas:old.recompensas,meta:old.carimbos===1?cfg.meta:meta,premioCiclo:old.carimbos===1?cfg.premio:premioCiclo,premios:rewardGroups(old)};
}
function parseBirthday(text){
 let raw=String(text||'').trim();if(!raw)return '';if(/^\d{4}$/.test(raw))raw=raw.slice(0,2)+'/'+raw.slice(2);
 const m=/^(\d{1,2})\/(\d{1,2})$/.exec(raw);if(!m)throw Error('Informe o aniversário como DD/MM.');
 const d=String(Number(m[1])).padStart(2,'0'),month=String(Number(m[2])).padStart(2,'0');
 if(!validDay('2000-'+month+'-'+d))throw Error('Data de aniversário inválida.');return month+'-'+d;
}
function displayBirthday(value){return /^\d{2}-\d{2}$/.test(value||'')?value.split('-').reverse().join('/'):'';
}
function consentFields(checked,old={}){
 return {consentimentoWhatsApp:checked===true,consentimentoEm:checked?(old.consentimentoWhatsApp&&old.consentimentoEm?old.consentimentoEm:serverTimestamp()):null};
}
function publicIdentity(nome,telefone){return {nomeExibicao:String(nome).trim().split(/\s+/)[0].slice(0,60),telefoneFinal:String(telefone).slice(-4)};}
function stampDate(v){const ms=v?.toMillis?.()??(typeof v==='number'?v:null);return Number.isFinite(ms)&&ms>0?ms:null;}
function daysWithoutVisit(c,day=todayBR()){
 const ms=stampDate(c.ultimoAtendimento);if(!ms)return null;
 return Math.max(0,Math.floor((Date.parse(day+'T00:00:00Z')-Date.parse(todayBR(new Date(ms))+'T00:00:00Z'))/86400000));
}
function customerActivity(c,day=todayBR()){
 const n=daysWithoutVisit(c,day);return n===null?'novo':n>=reminderPrefs.segundo?'inativo30':n>=reminderPrefs.primeiro?'inativo15':'ativo';
}
function messageVariables(c,cfg=config,day=todayBR()){
 const g=customerGroup(c),cy=clientCycle(c,cfg),prize=rewardGroups(c)[0]?.nome||cy.premioCiclo;
 const phrase=g==='corte'?'Já está na hora de renovar o corte!':g==='barba'?'Já está na hora de dar aquele trato na barba!':g==='ambos'?'Já está na hora de renovar o corte e dar aquele trato na barba!':'Já está na hora de renovar seu visual!';
 return {nome:c.nome||'cliente',barbearia:cfg.nome,servico:phrase,registro:c.ultimaVisitaCarimbou===false?'Registramos seu atendimento.':'Já registramos seu carimbo no cartão fidelidade.',faltam:Math.max(0,cy.meta-c.carimbos),recompensa:c.recompensas>0?prize:cy.premioCiclo,premioTexto:prize==='Corte grátis'?'Seu próximo corte é por nossa conta.':'Sua recompensa: '+prize+'.',carimbos:c.carimbos,meta:cy.meta,plano:c.plano?.nome||'mensal',vencimento:formatDay(c.plano?.fim),dias:daysWithoutVisit(c,day)??'',link:validToken(c.token)?canonicalCardLink(c.token):''};
}
function renewalReminder(c,day=todayBR(),prefs=reminderPrefs,cfg=config){
 const p=c?.plano;if(!p||c.excluindo||c.consentimentoWhatsApp!==true||p.cancelado||!validDay(p.fim))return null;
 const group=dueGroup(p,day,prefs.diasPlano);if(!group)return null;
 const key=String(p.cicloId||p.fim)+'-'+group,type=({vencido:'planoVencido',pendente:'planoPendente',proximo:'planoProximo'})[group];
 if(!prefs.enabled[type])return null;
 return {type:'plano',key,message:renderTemplate(prefs.templates[type],messageVariables(c,cfg,day))};
}
function reminderItems(c,day=todayBR(),cfg=config){
 if(c.excluindo||c.consentimentoWhatsApp!==true)return [];
 const items=[],visit=stampDate(c.ultimoAtendimento),days=daysWithoutVisit(c,day),vars=messageVariables(c,cfg,day),prefs=reminderPrefs;
 const add=(type,key,message)=>{if(c.lembretes?.[type]!==key)items.push({type,key,message});};
 const msg=(type,key)=>{if(prefs.enabled[type])add(type,key,renderTemplate(prefs.templates[type],type==='perto'?{...vars,recompensa:clientCycle(c,cfg).premioCiclo}:vars));};
 if(visit&&days!==null){
  if(days<=1)msg('obrigado',String(visit));
  if(days>=prefs.segundo)msg('retorno30',String(visit));
  else if(days>=prefs.primeiro)msg('retorno15',String(visit));
 }
 const renewal=renewalReminder(c,day,prefs,cfg);if(renewal)add(renewal.type,renewal.key,renewal.message);
 if(c.aniversario===day.slice(5))msg('aniversario',day);
 const remaining=clientCycle(c,cfg).meta-c.carimbos;
 if(c.carimbos>0&&remaining>0&&remaining<=prefs.faltam)msg('perto',String(c.total)+'-'+c.carimbos);
 if(c.recompensas>0)msg('premio',String(stampDate(c.ultimaRecompensaEm)||'saldo-'+c.recompensas));
 return items;
}
function makeExtraLabel(id,text,type='text',placeholder=''){
 const label=document.createElement('label');label.textContent=text;
 const input=document.createElement('input');input.id=id;input.type=type;input.placeholder=placeholder;label.append(input);return label;
}
function addConsent(form,prefix){
 const birthday=makeExtraLabel(prefix+'Birthday','Aniversário (opcional)','text','DD/MM');const birthdayInput=birthday.querySelector('input');birthdayInput.maxLength=5;birthdayInput.inputMode='numeric';birthdayInput.autocomplete='off';birthdayInput.addEventListener('input',()=>{const digits=birthdayInput.value.replace(/\D/g,'').slice(0,4);birthdayInput.value=digits.length>2?digits.slice(0,2)+'/'+digits.slice(2):digits;});
 const label=document.createElement('label');label.className='checkline';const check=document.createElement('input');check.type='checkbox';check.id=prefix+'Consent';label.append(check,document.createTextNode('Cliente autorizou receber mensagens e promoções pelo WhatsApp'));
 const hint=document.createElement('p');hint.className='muted';hint.textContent='Marque somente após autorização do cliente. Ele poderá cancelar a autorização a qualquer momento.';
 form.querySelector('button[type=submit],button.primary').before(birthday,label,hint);
}
function setupLoyaltyExtras(){
 addConsent($('register'),'new');addConsent($('editClient'),'edit');
 const details=$('details');
 const area=document.createElement('section');area.className='monthly-area';area.innerHTML='<h3>Cartão e comunicação</h3><p class="muted" id="clientConsentStatus"></p><button type="button" class="secondary" id="askConsent" style="width:100%;margin:5px 0">Solicitar autorização pelo WhatsApp</button><p class="muted" id="redeemedTotal">Prêmios resgatados: —</p><div class="actions"><button type="button" class="secondary" id="removeStamp">Retirar 1 carimbo</button></div><div id="individualReminders"></div>';
 details.querySelector('.monthly-area').before(area);
 $('askConsent').onclick=()=>{const c=clients.find(x=>x.id===selectedId);if(!c||c.excluindo)return;if(!confirm('Solicitar autorização para mensagens ao cliente, sem enviar promoções?'))return;window.open('https://wa.me/55'+normalizePhone(c.telefone)+'?text='+encodeURIComponent('Olá, '+c.nome+'! Você autoriza o '+config.nome+' a enviar mensagens sobre seu cartão fidelidade, lembretes, aniversário e benefícios pelo WhatsApp? Responda SIM ou NÃO. Você pode cancelar quando quiser.'),'_blank','noopener,noreferrer');};
 $('removeStamp').onclick=()=>{const c=clients.find(x=>x.id===selectedId);if(c&&confirm('Retirar um carimbo do ciclo atual? Isso não altera prêmios já conquistados nem pagamentos.'))removeStamp(c);};
 $('showQR').onclick=()=>{const c=clients.find(x=>x.id===selectedId);if(!c||c.excluindo||!validToken(c.token))return notice('Cartão indisponível.');if(!$('qrAdmin').hidden)return closeClientQR();openClientQR(c);};
 $('closeQR').onclick=()=>closeClientQR(true);
 $('generatePrintCard').onclick=()=>generateClientPrintCard();
 const wrap=document.createElement('section');wrap.id='loyaltyPanel';wrap.className='panel';wrap.hidden=true;
 wrap.innerHTML=`<div class="heading"><h2>Clientes e lembretes</h2><button type="button" class="secondary" id="loyaltyClose">Fechar</button></div>
 <div class="stats" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div><small id="activeLabel">Ativos (até 14 dias)</small><strong id="activeCount">0</strong></div><div><small id="inactive15Label">15 a 29 dias sem retorno</small><strong id="inactive15Count">0</strong></div><div><small id="inactive30Label">30+ dias sem retorno</small><strong id="inactive30Count">0</strong></div><div><small>Sem atendimento</small><strong id="neverCount">0</strong></div></div>
 <label>Filtrar clientes<select id="activityFilter"><option value="todos">Todos</option><option value="ativo">Ativos</option><option value="inativo15">15 a 29 dias</option><option value="inativo30">30 dias ou mais</option><option value="novo">Sem atendimento</option></select></label><div id="activityList"></div>
 <h3>Mensagens pendentes</h3><p class="muted">O sistema prepara mensagens conforme as datas e os carimbos, somente para clientes que autorizaram. Abra o WhatsApp, envie e depois marque como enviada. Não há disparo automático sem a API oficial.</p>
 <label>Tipo de lembrete<select id="reminderFilter"><option value="todos">Todos</option><option value="obrigado">Agradecimento</option><option value="retorno15">15 dias</option><option value="retorno30">30 dias</option><option value="aniversario">Aniversário</option><option value="perto">Perto do prêmio</option><option value="premio">Prêmio</option><option value="plano">Mensalidade e renovação</option></select></label><div id="reminderList"></div>`;
 $('agendaPanel').after(wrap);$('loyaltyClose').onclick=()=>adminGoHome();$('activityFilter').onchange=renderRelationships;$('reminderFilter').onchange=renderRelationships;
}
function quickClientQR(id){
 const c=clients.find(row=>row.id===id);if(!c||c.excluindo||!validToken(c.token))return notice('Cartão indisponível.');
 openClient(id,false);openClientQR(c);
}
function closeClientQR(move=false){
 const panel=$('qrAdmin');if(!panel)return;panel.hidden=true;panel.dataset.token='';$('qrAdminImage')?.replaceChildren();const print=$('memberPrintResult');if(print){print.hidden=true;print.dataset.request='';print.replaceChildren();}if($('qrClientName'))$('qrClientName').textContent='';const button=$('showQR');if(button){button.textContent='Gerar QR Code do cartão';button.setAttribute('aria-expanded','false');if(move)button.focus();}
}
function openClientQR(c){
 if(!c||c.excluindo||!validToken(c.token))return false;
 const panel=$('qrAdmin');$('qrClientName').textContent=c.nome;panel.dataset.token=c.token;renderQR($('qrAdminImage'),linkFor(c.token));panel.hidden=false;$('showQR').setAttribute('aria-expanded','true');$('showQR').textContent='Ocultar QR Code';panel.scrollIntoView({behavior:'smooth',block:'start'});return true;
}
function canonicalCardLink(t){return 'https://pedro-du-corte.web.app/#cartao='+t;}
function renderQR(root,link){
 root.replaceChildren();
 try{const matrix=localQRMatrix(link),n=matrix.length,scale=8,canvas=document.createElement('canvas');canvas.width=canvas.height=(n+8)*scale;canvas.style.cssText='width:100%;max-width:270px;height:auto;display:block;border-radius:8px;margin:12px auto';canvas.setAttribute('aria-label','QR Code do cartão individual');
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(matrix[y][x])ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
 const download=document.createElement('a');download.className='secondary storefront-link';download.style.cssText='display:block;text-align:center;padding:10px;text-decoration:none;border-radius:9px;margin:8px 0';download.href=canvas.toDataURL('image/png');download.download='cartao-pedro-du-corte.png';download.textContent='Baixar QR Code';root.append(canvas,download);
 }catch(e){empty(root,'Não foi possível gerar o QR Code. Use o link individual.');}
}
// Cartão físico: 1020 x 660 px, proporção exata de 85 x 55 mm; QR com margem branca.
function printTextFit(ctx,value,x,y,maxWidth,size,weight='600',min=24){
 let text=String(value||'').trim();let font=size;
 const setFont=()=>{ctx.font=weight+' '+font+'px Arial, sans-serif';};setFont();
 while(font>min&&ctx.measureText(text).width>maxWidth){font--;setFont();}
 if(ctx.measureText(text).width>maxWidth){const units=Array.from(text);while(units.length&&ctx.measureText(units.join('')+'…').width>maxWidth)units.pop();text=units.join('')+'…';}
 ctx.fillText(text,x,y);return text;
}
function drawMemberPrintCard(canvas,matrix,memberName,brand,logo,invite=false,phone=''){
 if(!Array.isArray(matrix)||!matrix.length||!matrix.every(row=>row.length===matrix.length))throw Error('QR Code inválido.');
 canvas.width=1020;canvas.height=660;const ctx=canvas.getContext('2d');if(!ctx)throw Error('Não foi possível desenhar o cartão.');
 ctx.fillStyle='#0d0e10';ctx.fillRect(0,0,1020,660);
 const gradient=ctx.createLinearGradient(0,0,1020,660);gradient.addColorStop(0,'#211b14');gradient.addColorStop(.55,'#111214');gradient.addColorStop(1,'#1a1814');ctx.fillStyle=gradient;ctx.fillRect(18,18,984,624);
 ctx.strokeStyle='#ba9452';ctx.lineWidth=3;ctx.strokeRect(18,18,984,624);
 ctx.strokeStyle='#4e412b';ctx.lineWidth=1;ctx.strokeRect(29,29,962,602);
 ctx.fillStyle='#c9a66a';ctx.fillRect(56,56,60,4);ctx.fillRect(904,56,60,4);
 const brandName=String(brand||'Pedro Du Corte').toUpperCase();
 ctx.textAlign='center';
 if(logo&&logo.naturalWidth>0&&logo.naturalHeight>0){const scale=Math.min(310/logo.naturalWidth,194/logo.naturalHeight),w=logo.naturalWidth*scale,hh=logo.naturalHeight*scale;ctx.drawImage(logo,321-w/2,65,w,hh);}
 else{ctx.fillStyle='#e7c98e';printTextFit(ctx,brandName,321,179,530,52,'700',30);}
 ctx.fillStyle='#fff5e5';printTextFit(ctx,'CLUBE FIDELIDADE',321,315,530,48,'700',33);
 ctx.fillStyle='#c9a66a';ctx.fillRect(281,338,80,3);
 if(invite){ctx.fillStyle='#e8dfcf';printTextFit(ctx,'Acumule carimbos.',321,389,530,34,'700',26);ctx.fillStyle='#bdb9b0';printTextFit(ctx,'Ganhe recompensas.',321,431,530,32,'500',23);}
 else{ctx.fillStyle='#f0e6d5';printTextFit(ctx,memberName,321,389,530,40,'700',26);ctx.fillStyle='#bdb9b0';printTextFit(ctx,'Acompanhe seus carimbos.',321,431,530,28,'500',23);}
 if(phone){const gold=ctx.createLinearGradient(60,465,582,590);gold.addColorStop(0,'#b98c49');gold.addColorStop(.48,'#f1d39a');gold.addColorStop(1,'#c49a55');ctx.fillStyle=gold;ctx.fillRect(56,467,530,119);ctx.strokeStyle='#f0d398';ctx.lineWidth=1;ctx.strokeRect(56,467,530,119);ctx.fillStyle='#19140e';printTextFit(ctx,'WHATSAPP',321,502,492,22,'700',18);printTextFit(ctx,phone,321,558,492,49,'700',33);}
 ctx.fillStyle='#0f1012';ctx.fillRect(619,76,347,510);ctx.strokeStyle='#8b7044';ctx.lineWidth=2;ctx.strokeRect(619,76,347,510);
 ctx.fillStyle='#e7c98e';printTextFit(ctx,'SEU CARTÃO DIGITAL',792,129,312,25,'700',19);
 const n=matrix.length,scale=Math.floor(316/(n+8)),side=(n+8)*scale,x=Math.floor(792-side/2),y=155+Math.floor((316-side)/2);
 if(scale<3)throw Error('QR Code muito grande para impressão.');
 ctx.fillStyle='#fff';ctx.fillRect(x,y,side,side);ctx.fillStyle='#000';for(let row=0;row<n;row++)for(let col=0;col<n;col++)if(matrix[row][col])ctx.fillRect(x+(col+4)*scale,y+(row+4)*scale,scale,scale);
 ctx.fillStyle='#f4e8d4';printTextFit(ctx,invite?'Escaneie para se cadastrar':'Escaneie para consultar',792,523,312,26,'700',20);
 ctx.fillStyle='#c7bda9';printTextFit(ctx,'Use a câmera do celular',792,557,312,21,'500',18);ctx.textAlign='left';
 return {width:canvas.width,height:canvas.height,qr:{x,y,side,moduleSize:scale}};
}
function loadPrintLogo(src){
 return new Promise(resolve=>{const image=new Image();let settled=false;const finish=img=>{if(settled)return;settled=true;clearTimeout(timer);resolve(img);};const timer=setTimeout(()=>finish(null),5000);image.onload=()=>finish(image);image.onerror=()=>finish(null);image.src=src;});
}
function printMemberCardImage(uri){
 const w=window.open('','_blank');if(!w){notice('O navegador bloqueou a impressão. Baixe o cartão em PNG e imprima no tamanho 85 × 55 mm.');return;}
 try{w.opener=null;const d=w.document;d.title='Cartão fidelidade — impressão';const style=d.createElement('style');style.textContent='@page{size:85mm 55mm;margin:0}html,body{margin:0;padding:0}body{font-family:Arial,sans-serif;background:#fff}img{display:block;width:85mm;height:55mm;object-fit:contain}button,p{margin:12px}@media print{button,p{display:none!important}body{width:85mm;height:55mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}}';d.head.append(style);const img=d.createElement('img');img.alt='Cartão fidelidade para impressão';const btn=d.createElement('button');btn.textContent='Imprimir cartão';btn.onclick=()=>w.print();const hint=d.createElement('p');hint.textContent='Tamanho: 85 × 55 mm, escala 100%, sem margens. Se necessário, escolha o papel na impressora.';d.body.append(img,btn,hint);img.src=uri;}catch(e){w.close();notice('Não foi possível abrir a impressão. Baixe o PNG.');}
}
async function generateClientPrintCard(){
 const c=clients.find(x=>x.id===selectedId),panel=$('qrAdmin'),root=$('memberPrintResult');if(!c||c.excluindo||!validToken(c.token)||panel.hidden||panel.dataset.token!==c.token)return notice('Abra o QR Code do cliente primeiro.');
 const request=Date.now()+'-'+Math.random();root.dataset.request=request;root.hidden=false;root.replaceChildren();empty(root,'Preparando o cartão…');
 const logo=await loadPrintLogo(config.logo||'/brand-logo.webp');
 if(root.dataset.request!==request||panel.hidden||panel.dataset.token!==c.token)return;
 root.replaceChildren();try{const canvas=document.createElement('canvas');canvas.setAttribute('aria-label','Prévia do cartão físico de '+c.nome);const link=linkFor(c.token);drawMemberPrintCard(canvas,localQRMatrix(link),c.nome,config.nome,logo,false,displayBusinessPhone(publicCatalog.whatsapp||DEFAULT_BUSINESS_PHONE));
 const uri=canvas.toDataURL('image/png');const download=document.createElement('a');download.href=uri;download.download='cartao-clube-fidelidade.png';download.className='primary storefront-link';download.textContent='Baixar cartão em PNG';
 const print=document.createElement('button');print.type='button';print.className='secondary';print.textContent='Imprimir cartão (85 × 55 mm)';print.onclick=()=>printMemberCardImage(uri);
 const note=document.createElement('p');note.className='muted';note.textContent='Imagem em alta resolução. Imprima em escala de 100% no tamanho indicado.';root.append(canvas,download,print,note);root.scrollIntoView({behavior:'smooth',block:'nearest'});
 }catch(e){empty(root,'Não foi possível gerar o cartão. Tente novamente ou baixe somente o QR Code.');}
}

function enrollmentData(raw,day=todayBR()){
 const nome=String(raw.nome||'').trim(),telefone=normalizePhone(raw.telefone),nascimento=String(raw.nascimento||'');
 if(nome.length<2||nome.length>100)throw Error('Informe seu nome completo.');
 if(!validDay(nascimento)||nascimento<'1900-01-01'||nascimento>day)throw Error('Informe uma data de nascimento válida.');
 return {nome,telefone,nascimento,consentimentoWhatsApp:raw.consentimentoWhatsApp===true};
}
async function submitEnrollment(k,raw){
 if(!validToken(k))throw Error('Cartão inválido.');const details=enrollmentData(raw);
 return runTransaction(db,async tx=>{const ref=doc(db,'fidelidade_cartoes',k),s=await tx.get(ref);if(!s.exists()||s.data().cadastroPendente!==true||s.data().cadastroEnviado===true)throw Error('Este cartão já foi utilizado.');tx.set(doc(db,'fidelidade_inscricoes',k),{...details,data:serverTimestamp()});tx.update(ref,{cadastroEnviado:true});});
}
function paintEnrollment(data){
 show('enrollment');$('mode').textContent='Ativação do cartão';const form=$('enrollmentForm'),state=$('enrollmentStatus');
 if(data.cadastroEnviado===true){form.hidden=true;state.textContent='Cadastro recebido! Aguarde o Pedro ativar seu cartão. Depois, abra este mesmo QR Code para acompanhar seus carimbos.';$('enrollmentFallback').hidden=true;return;}
 form.hidden=false;$('enrollBirth').max=todayBR();state.textContent='';$('enrollmentFallback').hidden=true;form.oninput=()=>{$('enrollmentFallback').hidden=true;$('enrollmentFallback').removeAttribute('href');state.textContent='';};
 form.onsubmit=async e=>{e.preventDefault();const btn=$('enrollSend'),fallback=$('enrollmentFallback');btn.disabled=true;fallback.hidden=true;fallback.removeAttribute('href');try{
 const details=enrollmentData({nome:$('enrollName').value,telefone:$('enrollPhone').value,nascimento:$('enrollBirth').value,consentimentoWhatsApp:$('enrollConsent').checked});
 try{await submitEnrollment(token,details);form.hidden=true;state.textContent='Cadastro enviado! Aguarde a ativação pelo Pedro.';}
 catch(err){if(!String(err?.code||'').includes('permission-denied')&&!String(err?.code||'').includes('unavailable'))throw err;const href=contactHref('Olá, Pedro! Quero ativar meu cartão fidelidade.\nCódigo do cartão: '+token+'\nNome: '+details.nome+'\nWhatsApp: '+details.telefone+'\nNascimento: '+details.nascimento+'\nAutorizo mensagens: '+(details.consentimentoWhatsApp?'Sim':'Não'));state.textContent='O envio direto não está disponível. Envie seu cadastro ao Pedro pelo WhatsApp para ele ativar este cartão.';if(href){fallback.href=href;fallback.hidden=false;}else state.textContent+=' Solicite ajuda ao Pedro no atendimento.';}
 }catch(err){state.textContent=errorMessage(err);}finally{btn.disabled=false;}};
}
function inviteFingerprint(r){return r?JSON.stringify([r.nome,r.telefone,r.nascimento,r.consentimentoWhatsApp]):null;}
async function rejectEnrollmentData(k){
 if(!validToken(k))throw Error('Cartão inválido.');
 return runTransaction(db,async tx=>{const i=doc(db,'fidelidade_convites',k),c=doc(db,'fidelidade_cartoes',k),r=doc(db,'fidelidade_inscricoes',k);const is=await tx.get(i),cs=await tx.get(c),rs=await tx.get(r);if(!is.exists()||is.data().status!=='pendente'||!cs.exists()||cs.data().cadastroPendente!==true||!rs.exists())throw Error('Cadastro indisponível.');tx.update(i,{status:'recusado',recusadoEm:serverTimestamp()});tx.update(r,{recusadoEm:serverTimestamp()});tx.delete(c);});
}
function rejectEnrollment(k){if(!confirm('Recusar este cadastro e invalidar o QR Code? O pedido ficará guardado no histórico privado.'))return;return action(async()=>{await rejectEnrollmentData(k);if(selectedInvite===k){selectedInvite='';$('inviteApproval').hidden=true;}$('inviteApproval').reset();notice('Cadastro recusado. Gere outro cartão se necessário.');});}
async function activateEnrollment(k,d,category,id,expectedFingerprint){
 if(!validToken(k)||!validToken(id))throw Error('Cartão inválido.');d=enrollmentData(d);category=checkedCustomerGroup(category);
 await runTransaction(db,async tx=>{
 const inv=doc(db,'fidelidade_convites',k),cr=doc(db,'fidelidade_cartoes',k),req=doc(db,'fidelidade_inscricoes',k),client=doc(db,'fidelidade_clientes',id),phone=doc(db,'fidelidade_telefones',d.telefone),legacy=doc(db,'fidelidade_clientes',d.telefone);
 const i=await tx.get(inv),cs=await tx.get(cr),r=await tx.get(req),cl=await tx.get(client),ph=await tx.get(phone),lg=await tx.get(legacy),cfgSnap=await tx.get(catalogRef());
 if(!i.exists()||i.data().status!=='pendente'||!cs.exists()||cs.data().cadastroPendente!==true||cl.exists())throw Error('Este cartão já foi utilizado.');if(inviteFingerprint(r.exists()?r.data():null)!==expectedFingerprint)throw Error('O cadastro foi alterado. Feche e confira novamente.');
 if(ph.exists()||(lg.exists()&&lg.data().telefone===d.telefone))throw Error('Já existe cliente com este WhatsApp. Use o cartão original.');
 const cfg=validateExtendedConfig(cfgSnap.exists()?cfgSnap.data():DEFAULT_CONFIG),rule=categoryRule(category,cfg),state={carimbos:0,recompensas:0,total:0,meta:rule.meta,metaCategoria:rule.meta,premioCiclo:rule.premio,premioCategoria:rule.premio,premios:[]};
 tx.set(phone,{cliente:id});tx.set(client,{...d,token:k,...state,aniversario:d.nascimento.slice(5),categoriaCliente:category,...consentFields(d.consentimentoWhatsApp),criadoEm:serverTimestamp()});tx.set(cr,{...state,...publicIdentity(d.nome,d.telefone),historico:[]});tx.update(inv,{status:'ativado',ativadoEm:serverTimestamp()});if(r.exists())tx.delete(req);
 });
}
function setupEnrollmentAdmin(){
 $('inviteBirth').max=todayBR();for(const id of ['inviteName','invitePhone','inviteBirth','inviteConsent','inviteCategory'])$(id).oninput=()=>{$('inviteVerified').checked=false;};$('inviteCreateForm').onsubmit=e=>{e.preventDefault();action(async()=>{const qty=Number($('inviteQuantity').value);if(!invitesReady||!requestsReady)throw Error('Aguarde carregar os cartões.');if(!Number.isInteger(qty)||qty<1||qty>20)throw Error('Escolha de 1 a 20 cartões.');const tokens=Array.from({length:qty},()=>cardToken());await runTransaction(db,async tx=>{const refs=tokens.map(k=>({card:doc(db,'fidelidade_cartoes',k),invite:doc(db,'fidelidade_convites',k)}));for(const r of refs){const a=await tx.get(r.card),b=await tx.get(r.invite);if(a.exists()||b.exists())throw Error('Gere os cartões novamente.');}for(const r of refs){tx.set(r.card,{cadastroPendente:true,cadastroEnviado:false});tx.set(r.invite,{status:'pendente',criadoEm:serverTimestamp()});}});notice(qty+' cartão(ões) gerado(s). Abra o modelo na lista.');});};
 $('invitePrintAll').onclick=()=>printAllInvites();
 $('inviteDeleteAll').onclick=()=>confirmCancelInvites(unusedInvites().map(i=>i.id));
 $('invitePrintClose').onclick=()=>{invitePrintToken='';$('invitePrintArea').hidden=true;$('invitePrintResult').replaceChildren();};
 $('inviteApprovalClose').onclick=()=>{selectedInvite='';$('inviteApproval').hidden=true;$('inviteApproval').reset();};
 $('inviteApproval').onsubmit=e=>{e.preventDefault();action(async()=>{const k=selectedInvite;if(!validToken(k))throw Error('Escolha um cartão.');if(!configReady||!invitesReady||!requestsReady)throw Error('Aguarde as configurações e os cadastros.');if(!$('inviteVerified').checked)throw Error('Confirme a identidade do cliente e o WhatsApp antes de ativar.');const d=enrollmentData({nome:$('inviteName').value,telefone:$('invitePhone').value,nascimento:$('inviteBirth').value,consentimentoWhatsApp:$('inviteConsent').checked});const category=checkedCustomerGroup($('inviteCategory').value),id=cardToken();await activateEnrollment(k,d,category,id,selectedInviteFingerprint);selectedInvite='';$('inviteApproval').hidden=true;$('inviteApproval').reset();notice('Cadastro ativado! O QR Code já abre o cartão de fidelidade.');});};
}
function stopEnrollmentAdmin(){selectedInviteFingerprint=null;stopInvites?.();stopEnrollmentRequests?.();stopInvites=stopEnrollmentRequests=null;invites=[];enrollmentRequests=[];invitesReady=requestsReady=false;selectedInvite=invitePrintToken='';if($('inviteList'))$('inviteList').replaceChildren();if($('invitePrintArea')){$('invitePrintArea').hidden=true;$('invitePrintResult').replaceChildren();}if($('inviteApproval')){$('inviteApproval').hidden=true;$('inviteApproval').reset();}}
function loadEnrollmentAdmin(){
 stopEnrollmentAdmin();stopInvites=onSnapshot(collection(db,'fidelidade_convites'),s=>{invites=s.docs.map(x=>({id:x.id,...x.data()}));invitesReady=true;renderInvitations();},e=>notice(errorMessage(e)));stopEnrollmentRequests=onSnapshot(collection(db,'fidelidade_inscricoes'),s=>{enrollmentRequests=s.docs.map(x=>({id:x.id,...x.data()}));requestsReady=true;renderInvitations();},e=>notice(errorMessage(e)));
}
function unusedInvites(list=invites,requests=enrollmentRequests){const submitted=new Set(requests.map(r=>r.id));return list.filter(i=>i.status==='pendente'&&validToken(i.id)&&!submitted.has(i.id));}
function cancellableInvite(invite,card,request){return invite?.status==='pendente'&&card?.cadastroPendente===true&&card?.cadastroEnviado===false&&!request;}
function renderInvitations(){
 const root=$('inviteList');if(!root)return;root.replaceChildren();const ready=invitesReady&&requestsReady,available=ready?unusedInvites():[];$('inviteBulkCount').textContent=ready?available.length+' cartão(ões) sem cadastro recebido.':'Carregando cartões…';$('invitePrintAll').disabled=!available.length;$('inviteDeleteAll').disabled=!available.length;if(!ready){empty(root,'Carregando cartões…');return;}const pending=invites.filter(x=>x.status==='pendente'&&validToken(x.id));if(!pending.length){empty(root,'Nenhum cartão aguardando ativação.');return;}
 for(const i of pending){const request=enrollmentRequests.find(x=>x.id===i.id);const row=document.createElement('div');row.className='invite-row';const label=document.createElement('strong');label.textContent='Cartão '+i.id.slice(0,8).toUpperCase();const sub=document.createElement('small');sub.textContent=request?'Cadastro recebido: '+request.nome+(clients.some(c=>c.telefone===request.telefone)?' — ATENÇÃO: WhatsApp já cadastrado':''):'Aguardando cadastro do cliente';const buttons=document.createElement('div');buttons.className='actions';buttons.append(actionButton('Imprimir cartão',()=>showInvitePrint(i.id)),actionButton(request?'Conferir cadastro':'Ativar manualmente',()=>openInviteApproval(i.id)));if(request){const reject=actionButton('Recusar cadastro',()=>rejectEnrollment(i.id));reject.className='danger';buttons.append(reject);}if(!request){const remove=actionButton('Excluir cartão',()=>confirmCancelInvites([i.id]));remove.className='danger';buttons.append(remove);}row.append(label,sub,buttons);root.append(row);}
}

function confirmCancelInvites(ids){
 const allowed=new Set(unusedInvites().map(i=>i.id));const tokens=[...new Set(ids)].filter(k=>allowed.has(k));if(!tokens.length)return;
 if(!confirm('Excluir '+tokens.length+' cartão(ões) em branco? Os QR Codes serão invalidados. Cartões ativados e cadastros já enviados pelo site serão preservados. Não exclua cartões já entregues ou com dados recebidos pelo WhatsApp.'))return;
 action(async()=>{let removed=0;for(let start=0;start<tokens.length;start+=70){const batch=tokens.slice(start,start+70);removed+=await runTransaction(db,async tx=>{const rows=[];for(const k of batch){const inv=doc(db,'fidelidade_convites',k),card=doc(db,'fidelidade_cartoes',k),request=doc(db,'fidelidade_inscricoes',k);const i=await tx.get(inv),c=await tx.get(card),r=await tx.get(request);rows.push({inv,card,i,c,r});}let count=0;for(const row of rows){if(!cancellableInvite(row.i.exists()?row.i.data():null,row.c.exists()?row.c.data():null,row.r.exists()))continue;tx.update(row.inv,{status:'cancelado',canceladoEm:serverTimestamp()});tx.delete(row.card);count++;}return count;});}
 if(tokens.includes(invitePrintToken)){$('invitePrintArea').hidden=true;$('invitePrintResult').replaceChildren();invitePrintToken='';}if(tokens.includes(selectedInvite)){$('inviteApproval').hidden=true;$('inviteApproval').reset();selectedInvite='';}
 notice(removed+' cartão(ões) excluído(s). '+(tokens.length-removed?String(tokens.length-removed)+' preservado(s) porque o status mudou.':'Nenhum cadastro de cliente foi excluído.'));
 });
}
function invitePrintSheets(cards,perPage=8){const pages=[];for(let i=0;i<cards.length;i+=perPage)pages.push(cards.slice(i,i+perPage));return pages;}
async function printAllInvites(){
 if(!invitesReady||!requestsReady)return notice('Aguarde carregar os cartões.');
 const available=unusedInvites();if(!available.length)return notice('Nenhum cartão em branco disponível.');
 const w=window.open('','_blank');if(!w)return notice('O navegador bloqueou a janela. Permita pop-ups para imprimir o lote.');
 try{w.opener=null;const d=w.document;d.title='Cartões em branco — impressão A4';const style=d.createElement('style');style.textContent='@page{size:A4 portrait;margin:10mm}html,body{margin:0;padding:0}body{font:15px Arial,sans-serif;background:#eee}header{padding:12px;text-align:center}button{padding:12px 18px;font-weight:bold}main{margin:auto;width:174mm}.invite-sheet{display:grid;grid-template-columns:repeat(2,85mm);gap:4mm;align-content:start;break-after:page;page-break-after:always;padding:6mm 0}.invite-sheet:last-child{break-after:auto;page-break-after:auto}.invite-sheet img{display:block;width:85mm;height:55mm;object-fit:contain;outline:.2mm solid #aaa;break-inside:avoid}@media print{body{background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}header{display:none!important}main{margin:0}.invite-sheet{padding:0}}';d.head.append(style);const top=d.createElement('header'),heading=d.createElement('h2'),status=d.createElement('p'),btn=d.createElement('button'),main=d.createElement('main');heading.textContent='Cartões em branco — '+available.length+' unidade(s)';status.textContent='Preparando os cartões…';btn.textContent='Imprimir todos';btn.disabled=true;btn.onclick=()=>w.print();top.append(heading,status,btn);d.body.append(top,main);
 const logo=await loadPrintLogo(config.logo||'/brand-logo.webp');if(w.closed)return;
 const current=new Set(unusedInvites().map(i=>i.id)),list=available.filter(i=>current.has(i.id));if(!list.length){status.textContent='Nenhum cartão disponível para impressão.';return;}
 for(const page of invitePrintSheets(list)){const sheet=d.createElement('section');sheet.className='invite-sheet';for(const item of page){const canvas=document.createElement('canvas');drawMemberPrintCard(canvas,localQRMatrix(linkFor(item.id)),'ATIVAÇÃO DO CARTÃO',config.nome,logo,true,displayBusinessPhone(publicCatalog.whatsapp||DEFAULT_BUSINESS_PHONE));const img=d.createElement('img');img.src=canvas.toDataURL('image/png');img.alt='Cartão '+item.id.slice(0,8).toUpperCase();sheet.append(img);}main.append(sheet);}
 status.textContent=list.length+' cartões • '+invitePrintSheets(list).length+' folha(s) A4 • Escala 100%, tamanho 85 × 55 mm.';btn.disabled=false;
 }catch(e){try{w.close();}catch{}notice('Não foi possível preparar a impressão em lote. Tente novamente.');}
}

function openInviteApproval(k){
 const i=invites.find(x=>x.id===k&&x.status==='pendente');if(!i)return notice('Cartão indisponível.');selectedInvite=k;const request=enrollmentRequests.find(x=>x.id===k);const d=request||{};selectedInviteFingerprint=inviteFingerprint(request);$('inviteVerified').checked=false;$('inviteApprovalCode').textContent='Cartão '+k.slice(0,8).toUpperCase()+(d.nome?' — cadastro recebido':' — preencha os dados recebidos pelo WhatsApp');$('inviteName').value=d.nome||'';$('invitePhone').value=d.telefone||'';$('inviteBirth').value=d.nascimento||'';$('inviteConsent').checked=d.consentimentoWhatsApp===true;$('inviteCategory').value='corte';$('inviteApproval').hidden=false;$('inviteApproval').scrollIntoView({behavior:'smooth',block:'start'});
}
async function showInvitePrint(k){
 if(!invites.some(i=>i.id===k&&i.status==='pendente'))return notice('Cartão indisponível.');invitePrintToken=k;const area=$('invitePrintArea'),root=$('invitePrintResult');area.hidden=false;root.replaceChildren();$('invitePrintTitle').textContent='Cartão '+k.slice(0,8).toUpperCase();empty(root,'Preparando cartão…');const logo=await loadPrintLogo(config.logo||'/brand-logo.webp');if(invitePrintToken!==k||area.hidden)return;root.replaceChildren();
 try{const canvas=document.createElement('canvas');drawMemberPrintCard(canvas,localQRMatrix(linkFor(k)),'ATIVAÇÃO DO CARTÃO',config.nome,logo,true,displayBusinessPhone(publicCatalog.whatsapp||DEFAULT_BUSINESS_PHONE));const uri=canvas.toDataURL('image/png'),download=document.createElement('a');download.href=uri;download.download='cartao-'+k.slice(0,8)+'.png';download.className='primary storefront-link';download.textContent='Baixar cartão em branco';const print=actionButton('Imprimir cartão (85 × 55 mm)',()=>printMemberCardImage(uri));root.append(canvas,download,print);area.scrollIntoView({behavior:'smooth',block:'start'});}catch(e){empty(root,'Não foi possível gerar a imagem.');}
}

function loadExtraClient(c){
 $('editBirthday').value=displayBirthday(c.aniversario);$('editCustomerGroup').value=customerGroup(c)==='sem'?'':customerGroup(c);$('service').value=customerGroup(c)==='ambos'?'Corte + barba':customerGroup(c)==='barba'?'Barba':'Corte';$('editConsent').checked=c.consentimentoWhatsApp===true;closeClientQR();$('redeemedTotal').textContent='Prêmios resgatados: carregando...';
}
function setupRememberMember(card,last){
 if(!last||!validToken(token))return;
 let box=$('rememberMember');if(box)return;
 box=document.createElement('details');box.id='rememberMember';box.className='remember-member';
 box.innerHTML='<summary>Salvar meu cartão neste celular</summary><p class="muted">Depois, acesse pelo seu número de WhatsApp na página inicial. Não salve em aparelhos compartilhados.</p><form id="rememberMemberForm"><label>Confirme seu WhatsApp com DDD<input id="rememberMemberPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(11) 99999-9999" maxlength="20" required></label><button type="submit" class="primary">Salvar cartão neste aparelho</button></form><p id="rememberMemberStatus" class="muted" role="status" aria-live="polite"></p><button type="button" id="forgetSavedMember" class="secondary" hidden>Esquecer cartão neste aparelho</button>';
 card.querySelector('.card').append(box);
 const status=$('rememberMemberStatus'),forget=$('forgetSavedMember');const saved=readRememberedCard();if(saved?.token===token){status.textContent='Seu cartão já está salvo neste aparelho.';forget.hidden=false;}
 $('rememberMemberForm').onsubmit=async e=>{e.preventDefault();try{await saveRememberedCard($('rememberMemberPhone').value,token,activeCard?.telefoneFinal||'');status.textContent='Cartão salvo! Na página inicial, digite seu WhatsApp para ver os carimbos.';$('rememberMemberPhone').value='';forget.hidden=false;}catch(err){status.textContent=err.message||'Não foi possível salvar o cartão.';}};
 forget.onclick=()=>{if(forgetRememberedCard()){status.textContent='Cartão esquecido neste aparelho.';forget.hidden=true;}else status.textContent='Não foi possível limpar o cartão.';};
}
function paintPublicIdentity(c){
 const card=$('card');let div=$('publicIdentity');
 if(!div){div=document.createElement('div');div.id='publicIdentity';div.className='muted';card.querySelector('.card h1').after(div);}
 const name=typeof c.nomeExibicao==='string'?c.nomeExibicao:'',last=/^\d{4}$/.test(c.telefoneFinal||'')?c.telefoneFinal:'';
 div.textContent=(name?'Olá, '+name+'!':'')+(last?' · WhatsApp final '+last:'');div.hidden=!div.textContent;
 setupRememberMember(card,last);
 let controls=$('publicConsentActions');
 if(!controls){controls=document.createElement('div');controls.id='publicConsentActions';controls.className='actions';card.querySelector('.card').append(controls);}
 controls.hidden=!publicCatalog.whatsapp;controls.replaceChildren();if(publicCatalog.whatsapp){const contact=document.createElement('a');contact.className='primary storefront-link whatsapp-green';contact.style.gridColumn='1 / -1';contact.textContent='WhatsApp do Pedro: '+displayBusinessPhone(publicCatalog.whatsapp);contact.href=contactHref('Olá, Pedro! Gostaria de falar com você.');contact.target='_blank';contact.rel='noopener noreferrer';controls.append(contact);}
 if(publicCatalog.whatsapp){for(const [label,msg] of [['Autorizar mensagens','Olá! Autorizo receber mensagens sobre meu cartão fidelidade, lembretes, aniversário e benefícios do Pedro Du Corte pelo WhatsApp.'],['Cancelar autorização','Olá! Gostaria de cancelar minha autorização para receber mensagens e promoções do Pedro Du Corte pelo WhatsApp.']]){const a=document.createElement('a');a.className='secondary storefront-link';a.textContent=label;a.href=contactHref(msg);a.target='_blank';a.rel='noopener noreferrer';controls.append(a);}}
 if(validToken(token)&&!$('publicQRButton')){const btn=actionButton('QR Code do meu cartão',()=>{const box=$('publicQR');box.hidden=!box.hidden;btn.setAttribute('aria-expanded',String(!box.hidden));btn.textContent=box.hidden?'QR Code do meu cartão':'Ocultar QR Code';if(!box.hidden)renderQR(box,canonicalCardLink(token));else box.replaceChildren();});btn.id='publicQRButton';btn.className='secondary';btn.setAttribute('aria-controls','publicQR');btn.setAttribute('aria-expanded','false');const box=document.createElement('div');box.id='publicQR';box.hidden=true;div.after(btn,box);}
}
function removeStamp(c){
 action(async()=>{const ref=doc(db,'fidelidade_clientes',c.id),eventRef=doc(collection(db,'fidelidade_clientes',c.id,'historico'));await runTransaction(db,async tx=>{const snap=await tx.get(ref);if(!snap.exists()||snap.data().token!==c.token||snap.data().excluindo)throw Error('Reabra o cadastro.');const old=snap.data();if(old.carimbos!==c.carimbos||old.total!==c.total)throw Error('O cartão mudou. Confira antes de retirar.');const cr=doc(db,'fidelidade_cartoes',c.token),cs=await tx.get(cr),cfgSnap=await tx.get(catalogRef());if(!cs.exists())throw Error('Cartão não encontrado.');const cfg=validateExtendedConfig(cfgSnap.exists()?cfgSnap.data():DEFAULT_CONFIG),state=stampCorrection(old,cfg);const event={tipo:'ajuste_carimbo',servico:'Carimbo retirado',data:Date.now()};tx.update(ref,state);tx.update(cr,{...state,historico:[event,...(cs.data().historico||[])].slice(0,30)});tx.set(eventRef,{...event,data:serverTimestamp()});});notice('Carimbo retirado. Recompensas e pagamentos preservados.');});
}
function openReminder(c,item){
 if(!messageReady)return notice('Aguarde carregar as preferências das mensagens.');
 const fresh=clients.find(x=>x.id===c.id),current=fresh&&reminderItems(fresh).find(r=>r.type===item.type&&r.key===item.key);
 if(!current){notice('Este lembrete não está mais disponível ou o cliente não autorizou.');return;}
 window.open('https://wa.me/55'+normalizePhone(fresh.telefone)+'?text='+encodeURIComponent(current.message),'_blank','noopener,noreferrer');
}
function markReminder(c,item){
 if(!messageReady)return notice('Aguarde carregar as preferências das mensagens.');
 if(!confirm('Você enviou a mensagem pelo WhatsApp?'))return;
 action(async()=>{const ref=doc(db,'fidelidade_clientes',c.id);await runTransaction(db,async tx=>{const s=await tx.get(ref);if(!s.exists())throw Error('Cliente não encontrado.');const old=s.data();if(!reminderItems(old).some(r=>r.type===item.type&&r.key===item.key))throw Error('O lembrete mudou ou não foi autorizado.');tx.update(ref,{lembretes:{...(old.lembretes||{}),[item.type]:item.key}});});notice('Lembrete marcado como enviado.');});
}
function reminderRow(c,item){
 const row=document.createElement('div');row.className='plan-item';row.style.cssText='display:block';const title=document.createElement('strong');title.textContent=c.nome+' · '+REMINDER_LABELS[item.type];const body=document.createElement('p');body.className='muted';body.textContent=item.message;const actions=document.createElement('div');actions.className='actions';actions.style.margin='6px 0';actions.append(actionButton('Abrir WhatsApp',()=>openReminder(c,item)),actionButton('Marcar enviada',()=>markReminder(c,item)));row.append(title,body,actions);return row;
}
function renderClientExtras(c){
 if(!$('clientConsentStatus'))return;
 $('clientConsentStatus').textContent=customerGroupName(c)+' · '+(c.consentimentoWhatsApp?'Mensagens autorizadas pelo cliente.':'Mensagens promocionais não autorizadas.');
 $('removeStamp').disabled=busy||c.excluindo||!c.carimbos;$('askConsent').hidden=c.consentimentoWhatsApp===true;
 const root=$('individualReminders');root.replaceChildren();for(const item of reminderItems(c))root.append(reminderRow(c,item));
}
function renderRelationships(){
 const root=$('activityList');if(!root)return;updateReminderLabels();renderCampaigns();
 const list=clients.filter(c=>!c.excluindo&&groupMatches(c,$('relationshipGroupFilter')?.value));for(const [type,id] of [['ativo','activeCount'],['inativo15','inactive15Count'],['inativo30','inactive30Count'],['novo','neverCount']])$(id).textContent=list.filter(c=>customerActivity(c)===type).length;
 root.replaceChildren();const selected=$('activityFilter').value||'todos';const shown=list.filter(c=>selected==='todos'||customerActivity(c)===selected);if(!shown.length)empty(root,'Nenhum cliente neste grupo.');
 for(const c of shown){const row=document.createElement('div');row.className='plan-item';const info=document.createElement('div');const title=document.createElement('strong');title.textContent=c.nome;const desc=document.createElement('small');const days=daysWithoutVisit(c);desc.textContent=customerGroupName(c)+' · '+(days===null?'Sem atendimento registrado':days+' dia(s) desde o último atendimento')+' · '+(c.consentimentoWhatsApp?'Mensagens autorizadas':'Sem autorização');info.append(title,desc);row.append(info,actionButton('Abrir',()=>{closeManagement();openClient(c.id)}));root.append(row);}
 const notices=$('reminderList');notices.replaceChildren();const filter=$('reminderFilter').value||'todos';let count=0;
 for(const c of list)for(const item of reminderItems(c)){if(filter==='todos'||item.type===filter){notices.append(reminderRow(c,item));count++;}}
 if(!count)empty(notices,'Nenhuma mensagem pendente para clientes autorizados.');
}

// Local QR code library bundled from qrcode-terminal/vendor/QRCode.
/*

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.

==============================================================
This product also include the following software:
==============================================================

 QRCode for JavaScript

 Copyright (c) 2009 Kazuhiko Arase

 URL: http://www.d-project.com/

 Licensed under the MIT license:
   http://www.opensource.org/licenses/mit-license.php

 The word "QR Code" is registered trademark of 
 DENSO WAVE INCORPORATED
   http://www.denso-wave.com/qrcode/faqpatent-e.html

Located in ./vendor/QRCode
- project has been modified to work in Node and some refactoring was done for code cleanup

*/
const localQRMatrix=(()=>{const defs={
'./QR8bitByte':function(module,exports,require){
var QRMode = require('./QRMode');

function QR8bitByte(data) {
	this.mode = QRMode.MODE_8BIT_BYTE;
	this.data = data;
}

QR8bitByte.prototype = {

	getLength : function() {
		return this.data.length;
	},
	
	write : function(buffer) {
		for (var i = 0; i < this.data.length; i++) {
			// not JIS ...
			buffer.put(this.data.charCodeAt(i), 8);
		}
	}
};

module.exports = QR8bitByte;

},
'./QRBitBuffer':function(module,exports,require){
function QRBitBuffer() {
	this.buffer = [];
	this.length = 0;
}

QRBitBuffer.prototype = {

	get : function(index) {
		var bufIndex = Math.floor(index / 8);
		return ( (this.buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
	},
	
	put : function(num, length) {
		for (var i = 0; i < length; i++) {
			this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
		}
	},
	
	getLengthInBits : function() {
		return this.length;
	},
	
	putBit : function(bit) {
	
		var bufIndex = Math.floor(this.length / 8);
		if (this.buffer.length <= bufIndex) {
			this.buffer.push(0);
		}
	
		if (bit) {
			this.buffer[bufIndex] |= (0x80 >>> (this.length % 8) );
		}
	
		this.length++;
	}
};

module.exports = QRBitBuffer;

},
'./QRErrorCorrectLevel':function(module,exports,require){
module.exports = {
	L : 1,
	M : 0,
	Q : 3,
	H : 2
};


},
'./QRMaskPattern':function(module,exports,require){
module.exports = {
	PATTERN000 : 0,
	PATTERN001 : 1,
	PATTERN010 : 2,
	PATTERN011 : 3,
	PATTERN100 : 4,
	PATTERN101 : 5,
	PATTERN110 : 6,
	PATTERN111 : 7
};

},
'./QRMath':function(module,exports,require){
var QRMath = {

	glog : function(n) {
	
		if (n < 1) {
			throw new Error("glog(" + n + ")");
		}
		
		return QRMath.LOG_TABLE[n];
	},
	
	gexp : function(n) {
	
		while (n < 0) {
			n += 255;
		}
	
		while (n >= 256) {
			n -= 255;
		}
	
		return QRMath.EXP_TABLE[n];
	},
	
	EXP_TABLE : new Array(256),
	
	LOG_TABLE : new Array(256)

};
	
for (var i = 0; i < 8; i++) {
	QRMath.EXP_TABLE[i] = 1 << i;
}
for (var i = 8; i < 256; i++) {
	QRMath.EXP_TABLE[i] = QRMath.EXP_TABLE[i - 4]
		^ QRMath.EXP_TABLE[i - 5]
		^ QRMath.EXP_TABLE[i - 6]
		^ QRMath.EXP_TABLE[i - 8];
}
for (var i = 0; i < 255; i++) {
	QRMath.LOG_TABLE[QRMath.EXP_TABLE[i] ] = i;
}

module.exports = QRMath;

},
'./QRMode':function(module,exports,require){
module.exports = {
    MODE_NUMBER :       1 << 0,
    MODE_ALPHA_NUM :    1 << 1,
    MODE_8BIT_BYTE :    1 << 2,
    MODE_KANJI :        1 << 3
};

},
'./QRPolynomial':function(module,exports,require){
var QRMath = require('./QRMath');

function QRPolynomial(num, shift) {
	if (num.length === undefined) {
		throw new Error(num.length + "/" + shift);
	}

	var offset = 0;

	while (offset < num.length && num[offset] === 0) {
		offset++;
	}

	this.num = new Array(num.length - offset + shift);
	for (var i = 0; i < num.length - offset; i++) {
		this.num[i] = num[i + offset];
	}
}

QRPolynomial.prototype = {

	get : function(index) {
		return this.num[index];
	},
	
	getLength : function() {
		return this.num.length;
	},
	
	multiply : function(e) {
	
		var num = new Array(this.getLength() + e.getLength() - 1);
	
		for (var i = 0; i < this.getLength(); i++) {
			for (var j = 0; j < e.getLength(); j++) {
				num[i + j] ^= QRMath.gexp(QRMath.glog(this.get(i) ) + QRMath.glog(e.get(j) ) );
			}
		}
	
		return new QRPolynomial(num, 0);
	},
	
	mod : function(e) {
	
		if (this.getLength() - e.getLength() < 0) {
			return this;
		}
	
		var ratio = QRMath.glog(this.get(0) ) - QRMath.glog(e.get(0) );
	
		var num = new Array(this.getLength() );
		
		for (var i = 0; i < this.getLength(); i++) {
			num[i] = this.get(i);
		}
		
		for (var x = 0; x < e.getLength(); x++) {
			num[x] ^= QRMath.gexp(QRMath.glog(e.get(x) ) + ratio);
		}
	
		// recursive call
		return new QRPolynomial(num, 0).mod(e);
	}
};

module.exports = QRPolynomial;

},
'./QRRSBlock':function(module,exports,require){
var QRErrorCorrectLevel = require('./QRErrorCorrectLevel');

function QRRSBlock(totalCount, dataCount) {
	this.totalCount = totalCount;
	this.dataCount  = dataCount;
}

QRRSBlock.RS_BLOCK_TABLE = [

	// L
	// M
	// Q
	// H

	// 1
	[1, 26, 19],
	[1, 26, 16],
	[1, 26, 13],
	[1, 26, 9],
	
	// 2
	[1, 44, 34],
	[1, 44, 28],
	[1, 44, 22],
	[1, 44, 16],

	// 3
	[1, 70, 55],
	[1, 70, 44],
	[2, 35, 17],
	[2, 35, 13],

	// 4		
	[1, 100, 80],
	[2, 50, 32],
	[2, 50, 24],
	[4, 25, 9],
	
	// 5
	[1, 134, 108],
	[2, 67, 43],
	[2, 33, 15, 2, 34, 16],
	[2, 33, 11, 2, 34, 12],
	
	// 6
	[2, 86, 68],
	[4, 43, 27],
	[4, 43, 19],
	[4, 43, 15],
	
	// 7		
	[2, 98, 78],
	[4, 49, 31],
	[2, 32, 14, 4, 33, 15],
	[4, 39, 13, 1, 40, 14],
	
	// 8
	[2, 121, 97],
	[2, 60, 38, 2, 61, 39],
	[4, 40, 18, 2, 41, 19],
	[4, 40, 14, 2, 41, 15],
	
	// 9
	[2, 146, 116],
	[3, 58, 36, 2, 59, 37],
	[4, 36, 16, 4, 37, 17],
	[4, 36, 12, 4, 37, 13],
	
	// 10		
	[2, 86, 68, 2, 87, 69],
	[4, 69, 43, 1, 70, 44],
	[6, 43, 19, 2, 44, 20],
	[6, 43, 15, 2, 44, 16],

	// 11
	[4, 101, 81],
	[1, 80, 50, 4, 81, 51],
	[4, 50, 22, 4, 51, 23],
	[3, 36, 12, 8, 37, 13],

	// 12
	[2, 116, 92, 2, 117, 93],
	[6, 58, 36, 2, 59, 37],
	[4, 46, 20, 6, 47, 21],
	[7, 42, 14, 4, 43, 15],

	// 13
	[4, 133, 107],
	[8, 59, 37, 1, 60, 38],
	[8, 44, 20, 4, 45, 21],
	[12, 33, 11, 4, 34, 12],

	// 14
	[3, 145, 115, 1, 146, 116],
	[4, 64, 40, 5, 65, 41],
	[11, 36, 16, 5, 37, 17],
	[11, 36, 12, 5, 37, 13],

	// 15
	[5, 109, 87, 1, 110, 88],
	[5, 65, 41, 5, 66, 42],
	[5, 54, 24, 7, 55, 25],
	[11, 36, 12],

	// 16
	[5, 122, 98, 1, 123, 99],
	[7, 73, 45, 3, 74, 46],
	[15, 43, 19, 2, 44, 20],
	[3, 45, 15, 13, 46, 16],

	// 17
	[1, 135, 107, 5, 136, 108],
	[10, 74, 46, 1, 75, 47],
	[1, 50, 22, 15, 51, 23],
	[2, 42, 14, 17, 43, 15],

	// 18
	[5, 150, 120, 1, 151, 121],
	[9, 69, 43, 4, 70, 44],
	[17, 50, 22, 1, 51, 23],
	[2, 42, 14, 19, 43, 15],

	// 19
	[3, 141, 113, 4, 142, 114],
	[3, 70, 44, 11, 71, 45],
	[17, 47, 21, 4, 48, 22],
	[9, 39, 13, 16, 40, 14],

	// 20
	[3, 135, 107, 5, 136, 108],
	[3, 67, 41, 13, 68, 42],
	[15, 54, 24, 5, 55, 25],
	[15, 43, 15, 10, 44, 16],

	// 21
	[4, 144, 116, 4, 145, 117],
	[17, 68, 42],
	[17, 50, 22, 6, 51, 23],
	[19, 46, 16, 6, 47, 17],

	// 22
	[2, 139, 111, 7, 140, 112],
	[17, 74, 46],
	[7, 54, 24, 16, 55, 25],
	[34, 37, 13],

	// 23
	[4, 151, 121, 5, 152, 122],
	[4, 75, 47, 14, 76, 48],
	[11, 54, 24, 14, 55, 25],
	[16, 45, 15, 14, 46, 16],

	// 24
	[6, 147, 117, 4, 148, 118],
	[6, 73, 45, 14, 74, 46],
	[11, 54, 24, 16, 55, 25],
	[30, 46, 16, 2, 47, 17],

	// 25
	[8, 132, 106, 4, 133, 107],
	[8, 75, 47, 13, 76, 48],
	[7, 54, 24, 22, 55, 25],
	[22, 45, 15, 13, 46, 16],

	// 26
	[10, 142, 114, 2, 143, 115],
	[19, 74, 46, 4, 75, 47],
	[28, 50, 22, 6, 51, 23],
	[33, 46, 16, 4, 47, 17],

	// 27
	[8, 152, 122, 4, 153, 123],
	[22, 73, 45, 3, 74, 46],
	[8, 53, 23, 26, 54, 24],
	[12, 45, 15, 28, 46, 16],

	// 28
	[3, 147, 117, 10, 148, 118],
	[3, 73, 45, 23, 74, 46],
	[4, 54, 24, 31, 55, 25],
	[11, 45, 15, 31, 46, 16],

	// 29
	[7, 146, 116, 7, 147, 117],
	[21, 73, 45, 7, 74, 46],
	[1, 53, 23, 37, 54, 24],
	[19, 45, 15, 26, 46, 16],

	// 30
	[5, 145, 115, 10, 146, 116],
	[19, 75, 47, 10, 76, 48],
	[15, 54, 24, 25, 55, 25],
	[23, 45, 15, 25, 46, 16],

	// 31
	[13, 145, 115, 3, 146, 116],
	[2, 74, 46, 29, 75, 47],
	[42, 54, 24, 1, 55, 25],
	[23, 45, 15, 28, 46, 16],

	// 32
	[17, 145, 115],
	[10, 74, 46, 23, 75, 47],
	[10, 54, 24, 35, 55, 25],
	[19, 45, 15, 35, 46, 16],

	// 33
	[17, 145, 115, 1, 146, 116],
	[14, 74, 46, 21, 75, 47],
	[29, 54, 24, 19, 55, 25],
	[11, 45, 15, 46, 46, 16],

	// 34
	[13, 145, 115, 6, 146, 116],
	[14, 74, 46, 23, 75, 47],
	[44, 54, 24, 7, 55, 25],
	[59, 46, 16, 1, 47, 17],

	// 35
	[12, 151, 121, 7, 152, 122],
	[12, 75, 47, 26, 76, 48],
	[39, 54, 24, 14, 55, 25],
	[22, 45, 15, 41, 46, 16],

	// 36
	[6, 151, 121, 14, 152, 122],
	[6, 75, 47, 34, 76, 48],
	[46, 54, 24, 10, 55, 25],
	[2, 45, 15, 64, 46, 16],

	// 37
	[17, 152, 122, 4, 153, 123],
	[29, 74, 46, 14, 75, 47],
	[49, 54, 24, 10, 55, 25],
	[24, 45, 15, 46, 46, 16],

	// 38
	[4, 152, 122, 18, 153, 123],
	[13, 74, 46, 32, 75, 47],
	[48, 54, 24, 14, 55, 25],
	[42, 45, 15, 32, 46, 16],

	// 39
	[20, 147, 117, 4, 148, 118],
	[40, 75, 47, 7, 76, 48],
	[43, 54, 24, 22, 55, 25],
	[10, 45, 15, 67, 46, 16],

	// 40
	[19, 148, 118, 6, 149, 119],
	[18, 75, 47, 31, 76, 48],
	[34, 54, 24, 34, 55, 25],
	[20, 45, 15, 61, 46, 16]
];

QRRSBlock.getRSBlocks = function(typeNumber, errorCorrectLevel) {
	
	var rsBlock = QRRSBlock.getRsBlockTable(typeNumber, errorCorrectLevel);
	
	if (rsBlock === undefined) {
		throw new Error("bad rs block @ typeNumber:" + typeNumber + "/errorCorrectLevel:" + errorCorrectLevel);
	}

	var length = rsBlock.length / 3;
	
	var list = [];
	
	for (var i = 0; i < length; i++) {

		var count = rsBlock[i * 3 + 0];
		var totalCount = rsBlock[i * 3 + 1];
		var dataCount  = rsBlock[i * 3 + 2];

		for (var j = 0; j < count; j++) {
			list.push(new QRRSBlock(totalCount, dataCount) );	
		}
	}
	
	return list;
};

QRRSBlock.getRsBlockTable = function(typeNumber, errorCorrectLevel) {

	switch(errorCorrectLevel) {
	case QRErrorCorrectLevel.L :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
	case QRErrorCorrectLevel.M :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
	case QRErrorCorrectLevel.Q :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
	case QRErrorCorrectLevel.H :
		return QRRSBlock.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
	default :
		return undefined;
	}
};

module.exports = QRRSBlock;

},
'./QRUtil':function(module,exports,require){
var QRMode = require('./QRMode');
var QRPolynomial = require('./QRPolynomial');
var QRMath = require('./QRMath');
var QRMaskPattern = require('./QRMaskPattern');

var QRUtil = {

    PATTERN_POSITION_TABLE : [
        [],
        [6, 18],
        [6, 22],
        [6, 26],
        [6, 30],
        [6, 34],
        [6, 22, 38],
        [6, 24, 42],
        [6, 26, 46],
        [6, 28, 50],
        [6, 30, 54],        
        [6, 32, 58],
        [6, 34, 62],
        [6, 26, 46, 66],
        [6, 26, 48, 70],
        [6, 26, 50, 74],
        [6, 30, 54, 78],
        [6, 30, 56, 82],
        [6, 30, 58, 86],
        [6, 34, 62, 90],
        [6, 28, 50, 72, 94],
        [6, 26, 50, 74, 98],
        [6, 30, 54, 78, 102],
        [6, 28, 54, 80, 106],
        [6, 32, 58, 84, 110],
        [6, 30, 58, 86, 114],
        [6, 34, 62, 90, 118],
        [6, 26, 50, 74, 98, 122],
        [6, 30, 54, 78, 102, 126],
        [6, 26, 52, 78, 104, 130],
        [6, 30, 56, 82, 108, 134],
        [6, 34, 60, 86, 112, 138],
        [6, 30, 58, 86, 114, 142],
        [6, 34, 62, 90, 118, 146],
        [6, 30, 54, 78, 102, 126, 150],
        [6, 24, 50, 76, 102, 128, 154],
        [6, 28, 54, 80, 106, 132, 158],
        [6, 32, 58, 84, 110, 136, 162],
        [6, 26, 54, 82, 110, 138, 166],
        [6, 30, 58, 86, 114, 142, 170]
    ],

    G15 : (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0),
    G18 : (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0),
    G15_MASK : (1 << 14) | (1 << 12) | (1 << 10)    | (1 << 4) | (1 << 1),

    getBCHTypeInfo : function(data) {
        var d = data << 10;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) >= 0) {
            d ^= (QRUtil.G15 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G15) ) );    
        }
        return ( (data << 10) | d) ^ QRUtil.G15_MASK;
    },

    getBCHTypeNumber : function(data) {
        var d = data << 12;
        while (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) >= 0) {
            d ^= (QRUtil.G18 << (QRUtil.getBCHDigit(d) - QRUtil.getBCHDigit(QRUtil.G18) ) );    
        }
        return (data << 12) | d;
    },

    getBCHDigit : function(data) {

        var digit = 0;

        while (data !== 0) {
            digit++;
            data >>>= 1;
        }

        return digit;
    },

    getPatternPosition : function(typeNumber) {
        return QRUtil.PATTERN_POSITION_TABLE[typeNumber - 1];
    },

    getMask : function(maskPattern, i, j) {
        
        switch (maskPattern) {
            
        case QRMaskPattern.PATTERN000 : return (i + j) % 2 === 0;
        case QRMaskPattern.PATTERN001 : return i % 2 === 0;
        case QRMaskPattern.PATTERN010 : return j % 3 === 0;
        case QRMaskPattern.PATTERN011 : return (i + j) % 3 === 0;
        case QRMaskPattern.PATTERN100 : return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 === 0;
        case QRMaskPattern.PATTERN101 : return (i * j) % 2 + (i * j) % 3 === 0;
        case QRMaskPattern.PATTERN110 : return ( (i * j) % 2 + (i * j) % 3) % 2 === 0;
        case QRMaskPattern.PATTERN111 : return ( (i * j) % 3 + (i + j) % 2) % 2 === 0;

        default :
            throw new Error("bad maskPattern:" + maskPattern);
        }
    },

    getErrorCorrectPolynomial : function(errorCorrectLength) {

        var a = new QRPolynomial([1], 0);

        for (var i = 0; i < errorCorrectLength; i++) {
            a = a.multiply(new QRPolynomial([1, QRMath.gexp(i)], 0) );
        }

        return a;
    },

    getLengthInBits : function(mode, type) {

        if (1 <= type && type < 10) {

            // 1 - 9

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 10;
            case QRMode.MODE_ALPHA_NUM  : return 9;
            case QRMode.MODE_8BIT_BYTE  : return 8;
            case QRMode.MODE_KANJI      : return 8;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 27) {

            // 10 - 26

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 12;
            case QRMode.MODE_ALPHA_NUM  : return 11;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 10;
            default :
                throw new Error("mode:" + mode);
            }

        } else if (type < 41) {

            // 27 - 40

            switch(mode) {
            case QRMode.MODE_NUMBER     : return 14;
            case QRMode.MODE_ALPHA_NUM  : return 13;
            case QRMode.MODE_8BIT_BYTE  : return 16;
            case QRMode.MODE_KANJI      : return 12;
            default :
                throw new Error("mode:" + mode);
            }

        } else {
            throw new Error("type:" + type);
        }
    },

    getLostPoint : function(qrCode) {
        
        var moduleCount = qrCode.getModuleCount();
        var lostPoint = 0;
        var row = 0; 
        var col = 0;

        
        // LEVEL1
        
        for (row = 0; row < moduleCount; row++) {

            for (col = 0; col < moduleCount; col++) {

                var sameCount = 0;
                var dark = qrCode.isDark(row, col);

                for (var r = -1; r <= 1; r++) {

                    if (row + r < 0 || moduleCount <= row + r) {
                        continue;
                    }

                    for (var c = -1; c <= 1; c++) {

                        if (col + c < 0 || moduleCount <= col + c) {
                            continue;
                        }

                        if (r === 0 && c === 0) {
                            continue;
                        }

                        if (dark === qrCode.isDark(row + r, col + c) ) {
                            sameCount++;
                        }
                    }
                }

                if (sameCount > 5) {
                    lostPoint += (3 + sameCount - 5);
                }
            }
        }

        // LEVEL2

        for (row = 0; row < moduleCount - 1; row++) {
            for (col = 0; col < moduleCount - 1; col++) {
                var count = 0;
                if (qrCode.isDark(row,     col    ) ) count++;
                if (qrCode.isDark(row + 1, col    ) ) count++;
                if (qrCode.isDark(row,     col + 1) ) count++;
                if (qrCode.isDark(row + 1, col + 1) ) count++;
                if (count === 0 || count === 4) {
                    lostPoint += 3;
                }
            }
        }

        // LEVEL3

        for (row = 0; row < moduleCount; row++) {
            for (col = 0; col < moduleCount - 6; col++) {
                if (qrCode.isDark(row, col) && 
                        !qrCode.isDark(row, col + 1) && 
                         qrCode.isDark(row, col + 2) && 
                         qrCode.isDark(row, col + 3) && 
                         qrCode.isDark(row, col + 4) && 
                        !qrCode.isDark(row, col + 5) && 
                         qrCode.isDark(row, col + 6) ) {
                    lostPoint += 40;
                }
            }
        }

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount - 6; row++) {
                if (qrCode.isDark(row, col) &&
                        !qrCode.isDark(row + 1, col) &&
                         qrCode.isDark(row + 2, col) &&
                         qrCode.isDark(row + 3, col) &&
                         qrCode.isDark(row + 4, col) &&
                        !qrCode.isDark(row + 5, col) &&
                         qrCode.isDark(row + 6, col) ) {
                    lostPoint += 40;
                }
            }
        }

        // LEVEL4
        
        var darkCount = 0;

        for (col = 0; col < moduleCount; col++) {
            for (row = 0; row < moduleCount; row++) {
                if (qrCode.isDark(row, col) ) {
                    darkCount++;
                }
            }
        }
        
        var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
        lostPoint += ratio * 10;

        return lostPoint;       
    }

};

module.exports = QRUtil;

},
'./index':function(module,exports,require){
//---------------------------------------------------------------------
// QRCode for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//   http://www.opensource.org/licenses/mit-license.php
//
// The word "QR Code" is registered trademark of 
// DENSO WAVE INCORPORATED
//   http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------
// Modified to work in node for this project (and some refactoring)
//---------------------------------------------------------------------

var QR8bitByte = require('./QR8bitByte');
var QRUtil = require('./QRUtil');
var QRPolynomial = require('./QRPolynomial');
var QRRSBlock = require('./QRRSBlock');
var QRBitBuffer = require('./QRBitBuffer');

function QRCode(typeNumber, errorCorrectLevel) {
	this.typeNumber = typeNumber;
	this.errorCorrectLevel = errorCorrectLevel;
	this.modules = null;
	this.moduleCount = 0;
	this.dataCache = null;
	this.dataList = [];
}

QRCode.prototype = {
	
	addData : function(data) {
		var newData = new QR8bitByte(data);
		this.dataList.push(newData);
		this.dataCache = null;
	},
	
	isDark : function(row, col) {
		if (row < 0 || this.moduleCount <= row || col < 0 || this.moduleCount <= col) {
			throw new Error(row + "," + col);
		}
		return this.modules[row][col];
	},

	getModuleCount : function() {
		return this.moduleCount;
	},
	
	make : function() {
		// Calculate automatically typeNumber if provided is < 1
		if (this.typeNumber < 1 ){
			var typeNumber = 1;
			for (typeNumber = 1; typeNumber < 40; typeNumber++) {
				var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, this.errorCorrectLevel);

				var buffer = new QRBitBuffer();
				var totalDataCount = 0;
				for (var i = 0; i < rsBlocks.length; i++) {
					totalDataCount += rsBlocks[i].dataCount;
				}

				for (var x = 0; x < this.dataList.length; x++) {
					var data = this.dataList[x];
					buffer.put(data.mode, 4);
					buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
					data.write(buffer);
				}
				if (buffer.getLengthInBits() <= totalDataCount * 8)
					break;
			}
			this.typeNumber = typeNumber;
		}
		this.makeImpl(false, this.getBestMaskPattern() );
	},
	
	makeImpl : function(test, maskPattern) {
		
		this.moduleCount = this.typeNumber * 4 + 17;
		this.modules = new Array(this.moduleCount);
		
		for (var row = 0; row < this.moduleCount; row++) {
			
			this.modules[row] = new Array(this.moduleCount);
			
			for (var col = 0; col < this.moduleCount; col++) {
				this.modules[row][col] = null;//(col + row) % 3;
			}
		}
	
		this.setupPositionProbePattern(0, 0);
		this.setupPositionProbePattern(this.moduleCount - 7, 0);
		this.setupPositionProbePattern(0, this.moduleCount - 7);
		this.setupPositionAdjustPattern();
		this.setupTimingPattern();
		this.setupTypeInfo(test, maskPattern);
		
		if (this.typeNumber >= 7) {
			this.setupTypeNumber(test);
		}
	
		if (this.dataCache === null) {
			this.dataCache = QRCode.createData(this.typeNumber, this.errorCorrectLevel, this.dataList);
		}
	
		this.mapData(this.dataCache, maskPattern);
	},

	setupPositionProbePattern : function(row, col)  {
		
		for (var r = -1; r <= 7; r++) {
			
			if (row + r <= -1 || this.moduleCount <= row + r) continue;
			
			for (var c = -1; c <= 7; c++) {
				
				if (col + c <= -1 || this.moduleCount <= col + c) continue;
				
				if ( (0 <= r && r <= 6 && (c === 0 || c === 6) ) || 
                     (0 <= c && c <= 6 && (r === 0 || r === 6) ) || 
                     (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
					this.modules[row + r][col + c] = true;
				} else {
					this.modules[row + r][col + c] = false;
				}
			}		
		}		
	},
	
	getBestMaskPattern : function() {
	
		var minLostPoint = 0;
		var pattern = 0;
	
		for (var i = 0; i < 8; i++) {
			
			this.makeImpl(true, i);
	
			var lostPoint = QRUtil.getLostPoint(this);
	
			if (i === 0 || minLostPoint >  lostPoint) {
				minLostPoint = lostPoint;
				pattern = i;
			}
		}
	
		return pattern;
	},
	
	createMovieClip : function(target_mc, instance_name, depth) {
	
		var qr_mc = target_mc.createEmptyMovieClip(instance_name, depth);
		var cs = 1;
	
		this.make();

		for (var row = 0; row < this.modules.length; row++) {
			
			var y = row * cs;
			
			for (var col = 0; col < this.modules[row].length; col++) {
	
				var x = col * cs;
				var dark = this.modules[row][col];
			
				if (dark) {
					qr_mc.beginFill(0, 100);
					qr_mc.moveTo(x, y);
					qr_mc.lineTo(x + cs, y);
					qr_mc.lineTo(x + cs, y + cs);
					qr_mc.lineTo(x, y + cs);
					qr_mc.endFill();
				}
			}
		}
		
		return qr_mc;
	},

	setupTimingPattern : function() {
		
		for (var r = 8; r < this.moduleCount - 8; r++) {
			if (this.modules[r][6] !== null) {
				continue;
			}
			this.modules[r][6] = (r % 2 === 0);
		}
	
		for (var c = 8; c < this.moduleCount - 8; c++) {
			if (this.modules[6][c] !== null) {
				continue;
			}
			this.modules[6][c] = (c % 2 === 0);
		}
	},
	
	setupPositionAdjustPattern : function() {
	
		var pos = QRUtil.getPatternPosition(this.typeNumber);
		
		for (var i = 0; i < pos.length; i++) {
		
			for (var j = 0; j < pos.length; j++) {
			
				var row = pos[i];
				var col = pos[j];
				
				if (this.modules[row][col] !== null) {
					continue;
				}
				
				for (var r = -2; r <= 2; r++) {
				
					for (var c = -2; c <= 2; c++) {
					
						if (Math.abs(r) === 2 || 
                            Math.abs(c) === 2 ||
                            (r === 0 && c === 0) ) {
							this.modules[row + r][col + c] = true;
						} else {
							this.modules[row + r][col + c] = false;
						}
					}
				}
			}
		}
	},
	
	setupTypeNumber : function(test) {
	
		var bits = QRUtil.getBCHTypeNumber(this.typeNumber);
        var mod;
	
		for (var i = 0; i < 18; i++) {
			mod = (!test && ( (bits >> i) & 1) === 1);
			this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = mod;
		}
	
		for (var x = 0; x < 18; x++) {
			mod = (!test && ( (bits >> x) & 1) === 1);
			this.modules[x % 3 + this.moduleCount - 8 - 3][Math.floor(x / 3)] = mod;
		}
	},
	
	setupTypeInfo : function(test, maskPattern) {
	
		var data = (this.errorCorrectLevel << 3) | maskPattern;
		var bits = QRUtil.getBCHTypeInfo(data);
        var mod;
	
		// vertical		
		for (var v = 0; v < 15; v++) {
	
			mod = (!test && ( (bits >> v) & 1) === 1);
	
			if (v < 6) {
				this.modules[v][8] = mod;
			} else if (v < 8) {
				this.modules[v + 1][8] = mod;
			} else {
				this.modules[this.moduleCount - 15 + v][8] = mod;
			}
		}
	
		// horizontal
		for (var h = 0; h < 15; h++) {
	
			mod = (!test && ( (bits >> h) & 1) === 1);
			
			if (h < 8) {
				this.modules[8][this.moduleCount - h - 1] = mod;
			} else if (h < 9) {
				this.modules[8][15 - h - 1 + 1] = mod;
			} else {
				this.modules[8][15 - h - 1] = mod;
			}
		}
	
		// fixed module
		this.modules[this.moduleCount - 8][8] = (!test);
	
	},
	
	mapData : function(data, maskPattern) {
		
		var inc = -1;
		var row = this.moduleCount - 1;
		var bitIndex = 7;
		var byteIndex = 0;
		
		for (var col = this.moduleCount - 1; col > 0; col -= 2) {
	
			if (col === 6) col--;
	
			while (true) {
	
				for (var c = 0; c < 2; c++) {
					
					if (this.modules[row][col - c] === null) {
						
						var dark = false;
	
						if (byteIndex < data.length) {
							dark = ( ( (data[byteIndex] >>> bitIndex) & 1) === 1);
						}
	
						var mask = QRUtil.getMask(maskPattern, row, col - c);
	
						if (mask) {
							dark = !dark;
						}
						
						this.modules[row][col - c] = dark;
						bitIndex--;
	
						if (bitIndex === -1) {
							byteIndex++;
							bitIndex = 7;
						}
					}
				}
								
				row += inc;
	
				if (row < 0 || this.moduleCount <= row) {
					row -= inc;
					inc = -inc;
					break;
				}
			}
		}
		
	}

};

QRCode.PAD0 = 0xEC;
QRCode.PAD1 = 0x11;

QRCode.createData = function(typeNumber, errorCorrectLevel, dataList) {
	
	var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectLevel);
	
	var buffer = new QRBitBuffer();
	
	for (var i = 0; i < dataList.length; i++) {
		var data = dataList[i];
		buffer.put(data.mode, 4);
		buffer.put(data.getLength(), QRUtil.getLengthInBits(data.mode, typeNumber) );
		data.write(buffer);
	}

	// calc num max data.
	var totalDataCount = 0;
	for (var x = 0; x < rsBlocks.length; x++) {
		totalDataCount += rsBlocks[x].dataCount;
	}

	if (buffer.getLengthInBits() > totalDataCount * 8) {
		throw new Error("code length overflow. (" + 
            buffer.getLengthInBits() + 
            ">" +  
            totalDataCount * 8 + 
            ")");
	}

	// end code
	if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
		buffer.put(0, 4);
	}

	// padding
	while (buffer.getLengthInBits() % 8 !== 0) {
		buffer.putBit(false);
	}

	// padding
	while (true) {
		
		if (buffer.getLengthInBits() >= totalDataCount * 8) {
			break;
		}
		buffer.put(QRCode.PAD0, 8);
		
		if (buffer.getLengthInBits() >= totalDataCount * 8) {
			break;
		}
		buffer.put(QRCode.PAD1, 8);
	}

	return QRCode.createBytes(buffer, rsBlocks);
};

QRCode.createBytes = function(buffer, rsBlocks) {

	var offset = 0;
	
	var maxDcCount = 0;
	var maxEcCount = 0;
	
	var dcdata = new Array(rsBlocks.length);
	var ecdata = new Array(rsBlocks.length);
	
	for (var r = 0; r < rsBlocks.length; r++) {

		var dcCount = rsBlocks[r].dataCount;
		var ecCount = rsBlocks[r].totalCount - dcCount;

		maxDcCount = Math.max(maxDcCount, dcCount);
		maxEcCount = Math.max(maxEcCount, ecCount);
		
		dcdata[r] = new Array(dcCount);
		
		for (var i = 0; i < dcdata[r].length; i++) {
			dcdata[r][i] = 0xff & buffer.buffer[i + offset];
		}
		offset += dcCount;
		
		var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
		var rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);

		var modPoly = rawPoly.mod(rsPoly);
		ecdata[r] = new Array(rsPoly.getLength() - 1);
		for (var x = 0; x < ecdata[r].length; x++) {
            var modIndex = x + modPoly.getLength() - ecdata[r].length;
			ecdata[r][x] = (modIndex >= 0)? modPoly.get(modIndex) : 0;
		}

	}
	
	var totalCodeCount = 0;
	for (var y = 0; y < rsBlocks.length; y++) {
		totalCodeCount += rsBlocks[y].totalCount;
	}

	var data = new Array(totalCodeCount);
	var index = 0;

	for (var z = 0; z < maxDcCount; z++) {
		for (var s = 0; s < rsBlocks.length; s++) {
			if (z < dcdata[s].length) {
				data[index++] = dcdata[s][z];
			}
		}
	}

	for (var xx = 0; xx < maxEcCount; xx++) {
		for (var t = 0; t < rsBlocks.length; t++) {
			if (xx < ecdata[t].length) {
				data[index++] = ecdata[t][xx];
			}
		}
	}

	return data;

};

module.exports = QRCode;

},
};const cache={};const require=name=>{if(!cache[name]){const m={exports:{}};cache[name]=m;defs[name](m,m.exports,require)}return cache[name].exports};return text=>{const QR=require("./index"),q=new QR(0,require("./QRErrorCorrectLevel").M);q.addData(text);q.make();return q.modules};})();

// Categoria definida pelo administrador, nunca inferida ou compartilhada externamente.
const CUSTOMER_GROUPS={corte:'Corte',barba:'Barba',ambos:'Corte e barba'};
function checkedCustomerGroup(value){if(!Object.hasOwn(CUSTOMER_GROUPS,value))throw Error('Escolha se o cliente faz corte, barba ou os dois.');return value;}
function customerGroup(c){return Object.hasOwn(CUSTOMER_GROUPS,c?.categoriaCliente)?c.categoriaCliente:'sem';}
function customerGroupName(c){return CUSTOMER_GROUPS[customerGroup(c)]||'Não classificado';}
function groupMatches(c,filter){return !filter||filter==='todos'||customerGroup(c)===filter;}

// Configuração pública e preferências privadas de mensagens.
const publicTextFields={eyebrow:'Título pequeno',title:'Título principal',intro:'Apresentação do clube',cardTitle:'Título do cartão',servicesTitle:'Título dos serviços',plansTitle:'Título dos planos',contactTitle:'Título do contato',contactIntro:'Texto de contato'};
function applyPublicPrefs(){
 const v=publicPrefs(config.aparencia);
 document.body.dataset.accent=v.accent;
 for(const [id,key] of [['publicEyebrow','eyebrow'],['publicHeroTitle','title'],['publicHeroIntro','intro'],['publicCardTitle','cardTitle'],['publicServicesTitle','servicesTitle'],['publicPlansTitle','plansTitle'],['publicContactTitle','contactTitle'],['publicContactIntro','contactIntro']])if($(id))$(id).textContent=v[key];
 if($('heroPrices'))$('heroPrices').hidden=!v.showServices;
 if(!v.showServices)setPublicPrices(false);
 if($('publicContactSection'))$('publicContactSection').hidden=!v.showContact||!configReady;
 if($('publicPlansSection'))$('publicPlansSection').hidden=!plansVisible(config.aparencia,publicCatalog.planos,configReady);
}
function fillPublicPrefs(){
 if(!$('cfgPublicTitle'))return;const v=publicPrefs(config.aparencia);
 for(const k of Object.keys(publicTextFields))$('cfgPublic'+k[0].toUpperCase()+k.slice(1)).value=v[k];
 for(const k of ['showServices','showPlans','showContact'])$('cfgPublic'+k[0].toUpperCase()+k.slice(1)).checked=v[k];
 $('cfgPublicAccent').value=v.accent;
}
function readPublicPrefs(){
 const v={};for(const k of Object.keys(publicTextFields))v[k]=$('cfgPublic'+k[0].toUpperCase()+k.slice(1)).value;
 for(const k of ['showServices','showPlans','showContact'])v[k]=$('cfgPublic'+k[0].toUpperCase()+k.slice(1)).checked;
 v.accent=$('cfgPublicAccent').value;return publicPrefs(v,true);
}
function updateReminderLabels(){
 const p=reminderPrefs;
 for(const [id,label] of [['activeLabel','Ativos (até '+(p.primeiro-1)+' dias)'],['inactive15Label',p.primeiro+' a '+(p.segundo-1)+' dias sem retorno'],['inactive30Label',p.segundo+'+ dias sem retorno']])if($(id))$(id).textContent=label;
 for(const id of ['activityFilter','reminderFilter'])if($(id))for(const o of $(id).options){if(['inativo15','retorno15'].includes(o.value))o.textContent=id==='activityFilter'?p.primeiro+' a '+(p.segundo-1)+' dias':p.primeiro+' dias';if(['inativo30','retorno30'].includes(o.value))o.textContent=p.segundo+' dias ou mais';}
 REMINDER_LABELS.retorno15=p.primeiro+' dias sem retorno';REMINDER_LABELS.retorno30=p.segundo+' dias sem retorno';
}
function fillMessagePrefs(p=reminderPrefs){
 if(!$('messagePrefsForm'))return;
 for(const k of ['primeiro','segundo','faltam','diasPlano'])$('message-'+k).value=p[k];
 for(const k of Object.keys(MESSAGE_DEFAULTS)){$('template-'+k).value=p.templates[k];$('enable-'+k).checked=p.enabled[k];}
}
function readMessagePrefs(){
 const v={templates:{},enabled:{}};for(const k of ['primeiro','segundo','faltam','diasPlano'])v[k]=Number($('message-'+k).value);
 for(const k of Object.keys(MESSAGE_DEFAULTS)){v.templates[k]=$('template-'+k).value;v.enabled[k]=$('enable-'+k).checked;}return messagePrefs(v,true);
}
function resetMessagePrefs(){stopMessagePrefs?.();stopMessagePrefs=null;messageReady=false;messagePrefsDirty=false;reminderPrefs=messagePrefs();if($('messagePrefsSave'))$('messagePrefsSave').disabled=true;}
function loadMessagePrefs(){
 stopMessagePrefs?.();stopMessagePrefs=onSnapshot(doc(db,'fidelidade_gestao','mensagens'),s=>{reminderPrefs=messagePrefs(s.exists()?s.data():{});messageReady=true;if($('messagePrefsSave'))$('messagePrefsSave').disabled=false;if(!messagePrefsDirty)fillMessagePrefs();updateReminderLabels();if(clientsReady)renderClients();},e=>{messageReady=false;if($('messagePrefsSave'))$('messagePrefsSave').disabled=true;notice('Não foi possível carregar as preferências das mensagens: '+errorMessage(e));});
}
function setupEditableSettings(){
 if($('messagePrefsForm'))return;
 const details=document.createElement('details');details.className='edit-area';details.innerHTML='<summary>Personalizar página dos clientes</summary><p class="muted">Os textos e a cor de destaque são públicos. Desative as seções que não deseja divulgar. Isso não altera contratos ou cartões existentes.</p>';
 for(const [k,label] of Object.entries(publicTextFields)){const el=document.createElement('label'),input=document.createElement(k.toLowerCase().includes('intro')?'textarea':'input');el.textContent=label;input.id='cfgPublic'+k[0].toUpperCase()+k.slice(1);input.maxLength=k.toLowerCase().includes('intro')?350:100;input.required=true;el.append(input);details.append(el);}
 const opts=document.createElement('div');opts.innerHTML='<label>Cor de destaque<select id="cfgPublicAccent"><option value="ouro">Dourado original</option><option value="vermelho">Vermelho</option><option value="verde">Verde</option><option value="branco">Branco</option></select></label><label class="checkline"><input type="checkbox" id="cfgPublicShowServices"> Mostrar preços e serviços na vitrine</label><label class="checkline"><input type="checkbox" id="cfgPublicShowPlans"> Mostrar planos na vitrine (somente planos ativos)</label><label class="checkline"><input type="checkbox" id="cfgPublicShowContact"> Mostrar seção de contato na vitrine</label>';details.append(opts);$('configForm').querySelector('button[type=submit]').before(details);
 const form=document.createElement('form');form.id='messagePrefsForm';form.className='monthly-area';
 form.innerHTML='<h3>Mensagens e lembretes</h3><p class="muted">Configurações privadas. O envio continua pelo WhatsApp e exige autorização do cliente. Clique em salvar abaixo para aplicar.</p><label>Primeiro retorno (dias)<input type="number" id="message-primeiro" min="1" max="180" required></label><label>Segundo retorno (dias)<input type="number" id="message-segundo" min="2" max="365" required></label><label>Avisar quando faltarem até quantos carimbos<input type="number" id="message-faltam" min="1" max="29" required></label><label>Avisar vencimento do plano com quantos dias de antecedência<input type="number" id="message-diasPlano" min="1" max="30" required></label><p class="muted">Campos para personalizar: '+MESSAGE_VARS.map(k=>'{'+k+'}').join(', ')+'. Use apenas os campos relevantes para cada mensagem.</p>';
 for(const [k,label] of Object.entries(MESSAGE_LABELS)){const d=document.createElement('details');d.className='edit-area';const summary=document.createElement('summary');summary.textContent=label;const check=document.createElement('label');check.className='checkline';const cb=document.createElement('input');cb.type='checkbox';cb.id='enable-'+k;check.append(cb,document.createTextNode('Ativar esta mensagem'));const ta=document.createElement('textarea');ta.id='template-'+k;ta.maxLength=700;ta.rows=4;ta.required=true;const tl=document.createElement('label');tl.textContent='Texto da mensagem';tl.append(ta);d.append(summary,check,tl);form.append(d);}
 const buttons=document.createElement('div');buttons.className='actions';buttons.innerHTML='<button type="submit" class="primary" id="messagePrefsSave" disabled>Salvar mensagens</button><button type="button" class="secondary" id="messagePrefsReset">Restaurar textos padrão</button>';form.append(buttons);$('configForm').after(form);fillMessagePrefs();fillPublicPrefs();
 form.addEventListener('input',()=>{messagePrefsDirty=true;});form.addEventListener('change',()=>{messagePrefsDirty=true;});
 $('messagePrefsReset').onclick=()=>{fillMessagePrefs(messagePrefs());messagePrefsDirty=true;notice('Padrões preenchidos. Salve para aplicar.');};
 form.onsubmit=e=>{e.preventDefault();action(async()=>{if(!messageReady||!operationalAdmin())throw Error('Aguarde a conexão administrativa.');const prefs=readMessagePrefs();await setDoc(doc(db,'fidelidade_gestao','mensagens'),prefs,{merge:true});reminderPrefs=prefs;messagePrefsDirty=false;fillMessagePrefs();renderClients();notice('Mensagens e prazos salvos.');});};
}

function returnMessage(c){
 const g=customerGroup(c),n=c.nome||'cliente';
 const phrase=g==='corte'?'Já está na hora de renovar o corte!':g==='barba'?'Já está na hora de dar aquele trato na barba!':g==='ambos'?'Já está na hora de renovar o corte e dar aquele trato na barba!':'Já está na hora de renovar seu visual!';
 return 'Fala, '+n+'! '+phrase+' Estamos esperando você. Venha aproveitar seu cartão fidelidade! 💈';
}
function groupSelect(id,labelText,filter=false){
 const label=document.createElement('label');label.textContent=labelText;
 const select=document.createElement('select');select.id=id;select.required=!filter;
 const options=filter?[['todos','Todos os clientes'],...Object.entries(CUSTOMER_GROUPS),['sem','Não classificados']]:[['','Selecione o tipo de cliente'],...Object.entries(CUSTOMER_GROUPS)];
 for(const [v,n] of options){const o=document.createElement('option');o.value=v;o.textContent=!filter&&Object.hasOwn(CUSTOMER_GROUPS,v)?n+' ('+categoryRule(v).meta+' carimbos)':n;select.append(o);}
 label.append(select);return label;
}
function setupCustomerGroups(){const combo=document.createElement('option');combo.value='Corte + barba';combo.textContent='Corte + barba';$('service').append(combo);
 const add=$('register'),edit=$('editClient');add.querySelector('button[type=submit],button.primary').before(groupSelect('newCustomerGroup','Tipo de cliente'));edit.querySelector('button[type=submit],button.primary').before(groupSelect('editCustomerGroup','Tipo de cliente'));
 $('search').before(groupSelect('customerGroupFilter','Filtrar por tipo de cliente'));
 const count=document.createElement('p');count.id='groupCounts';count.className='muted';$('customerGroupFilter').parentElement.after(count);
 $('customerGroupFilter').onchange=renderClients;
 $('activityFilter').parentElement.after(groupSelect('relationshipGroupFilter','Filtrar por tipo de cliente'));
 $('relationshipGroupFilter').onchange=renderRelationships;
}
function renderGroupCounts(){
 if(!$('groupCounts'))return;
 const list=clients.filter(c=>!c.excluindo);$('groupCounts').textContent=Object.keys(CUSTOMER_GROUPS).map(g=>CUSTOMER_GROUPS[g]+': '+list.filter(c=>customerGroup(c)===g).length).concat('Não classificados: '+list.filter(c=>customerGroup(c)==='sem').length).join(' · ');
}

// Regras independentes para cada categoria, publicadas junto da configuração.
const goalSyncing=new Set();
function ruleValue(meta,premio,fallback){
 const n=Number(meta),name=typeof premio==='string'?premio.trim():'';
 return {meta:Number.isInteger(n)&&n>=1&&n<=30?n:fallback.meta,premio:name&&name.length<=100?name:fallback.premio};
}
function categoryRule(category,cfg=config){
 const base={meta:cfg.meta,premio:cfg.premio};
 return ruleValue(cfg.metasCategorias?.[category],cfg.premiosCategorias?.[category],category==='ambos'?{meta:5,premio:base.premio}:base);
}
function validateExtendedConfig(raw=DEFAULT_CONFIG){
 const base=validateConfig(raw),cfg={...base,aparencia:publicPrefs(raw.aparencia),logo:raw.logoIdentidadeV3===true?base.logo:'',metasCategorias:{},premiosCategorias:{}};
 for(const g of Object.keys(CUSTOMER_GROUPS)){const fallback={meta:g==='ambos'?5:base.meta,premio:base.premio},r=ruleValue(raw.metasCategorias?.[g],raw.premiosCategorias?.[g],fallback);cfg.metasCategorias[g]=r.meta;cfg.premiosCategorias[g]=r.premio;}
 // Global legacy defaults follow the Corte rule; unclassified cards remain usable.
 cfg.meta=cfg.metasCategorias.corte;cfg.premio=cfg.premiosCategorias.corte;cfg.vipAutomatico=vipRules(raw.vipAutomatico);return cfg;
}
function clientConfig(c,cfg=config){
 if(Object.hasOwn(CUSTOMER_GROUPS,c?.categoriaCliente))return {...cfg,...categoryRule(c.categoriaCliente,cfg)};
 if(!c?.categoriaCliente&&Number.isInteger(c?.metaCategoria)&&c.metaCategoria>=1&&c.metaCategoria<=30)return {...cfg,...ruleValue(c.metaCategoria,c.premioCategoria,{meta:cfg.meta,premio:cfg.premio})};
 return cfg;
}
function clientCycle(c,cfg=config){return cycle(c,clientConfig(c,cfg));}
function categoryGoalState(old,category,cfg=DEFAULT_CONFIG){
 const known=Object.hasOwn(CUSTOMER_GROUPS,category),rule=categoryRule(category,cfg);
 let {carimbos,recompensas,total}=old;
 if(![carimbos,recompensas,total].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('Dados do cartão inválidos.');
 const priorMeta=Number.isInteger(old.meta)&&old.meta>=1&&old.meta<=30?old.meta:rule.meta;
 let meta=carimbos>0?Math.min(priorMeta,rule.meta):rule.meta;
 let premioCiclo=carimbos>0?(old.premioCiclo||rule.premio):rule.premio;
 const premios=rewardGroups(old);let earned=0;
 // Reduções aplicam imediatamente. Aumentos mantêm a meta já prometida no ciclo em andamento.
 while(carimbos>=meta){carimbos-=meta;recompensas++;earned++;const last=premios[premios.length-1];if(last?.nome===premioCiclo)last.quantidade++;else premios.push({nome:premioCiclo,quantidade:1});meta=rule.meta;premioCiclo=rule.premio;}
 if(!carimbos){meta=rule.meta;premioCiclo=rule.premio;}
 return {state:{carimbos,recompensas,total,meta,premioCiclo,premios,metaCategoria:known?rule.meta:0,premioCategoria:known?rule.premio:''},earned};
}
function updateLoyaltyState(old,tipo,cfg){
 const category=customerGroup(old),a=categoryGoalState(old,category,cfg),scope=clientConfig(old,cfg),result=configurableState(a.state,tipo,scope);
 return {...result,state:{...result.state,metaCategoria:a.state.metaCategoria,premioCategoria:a.state.premioCategoria},converted:a.earned};
}
function goalHistory(earned,history){return earned?[{tipo:'ajuste_meta',servico:'Meta de fidelidade ajustada',quantidade:earned,data:Date.now()},...(history||[])].slice(0,30):history||[];}
function shouldSyncCategory(c,cfg){
 if(c.excluindo||!Object.hasOwn(CUSTOMER_GROUPS,c.categoriaCliente))return false;
 const r=categoryRule(c.categoriaCliente,cfg);
 return c.metaCategoria!==r.meta||c.premioCategoria!==r.premio||c.meta>r.meta||c.carimbos>=Math.min(c.meta||r.meta,r.meta)||(!c.carimbos&&(c.meta!==r.meta||c.premioCiclo!==r.premio));
}
function syncCategoryCustomers(){
 if(!configReady)return;
 for(const c of clients.filter(c=>shouldSyncCategory(c,config))){
  if(goalSyncing.has(c.id))continue;goalSyncing.add(c.id);
  runTransaction(db,async tx=>{const ref=doc(db,'fidelidade_clientes',c.id),snap=await tx.get(ref);if(!snap.exists())return;const old=snap.data();if(!validToken(old.token)||old.excluindo)return;const cr=doc(db,'fidelidade_cartoes',old.token),cs=await tx.get(cr),cfgSnap=await tx.get(catalogRef());if(!cs.exists())throw Error('Cartão não encontrado.');const cfg=validateExtendedConfig(cfgSnap.exists()?cfgSnap.data():DEFAULT_CONFIG);if(!shouldSyncCategory(old,cfg))return;const result=categoryGoalState(old,old.categoriaCliente,cfg),state=result.state;tx.update(ref,{...state,...(result.earned?{ultimaRecompensaEm:serverTimestamp()}:{})});tx.update(cr,{...state,historico:goalHistory(result.earned,cs.data().historico)});if(result.earned)tx.set(doc(collection(db,'fidelidade_clientes',c.id,'historico')),{tipo:'ajuste_meta',servico:'Meta de fidelidade ajustada',quantidade:result.earned,data:serverTimestamp()});}).catch(e=>notice('Não foi possível atualizar a meta de '+c.nome+': '+errorMessage(e))).finally(()=>goalSyncing.delete(c.id));
 }
}
function refreshRuleOptions(){
 for(const id of ['newCustomerGroup','editCustomerGroup'])if($(id))for(const o of $(id).options)if(Object.hasOwn(CUSTOMER_GROUPS,o.value))o.textContent=CUSTOMER_GROUPS[o.value]+' ('+categoryRule(o.value).meta+' carimbos)';
}
function publicRuleText(cfg=config){return Object.keys(CUSTOMER_GROUPS).map(g=>{const r=categoryRule(g,cfg);return CUSTOMER_GROUPS[g]+': '+r.meta+' carimbos = '+r.premio;}).join(' · ')+'.';}
function setupRuleSettings(){
 $('cfgGoal').parentElement.firstChild.textContent='Corte — carimbos para ganhar recompensa';
 $('cfgReward').parentElement.firstChild.textContent='Corte — recompensa';
 const anchor=$('cfgReward').parentElement,oldHelp=anchor.nextElementSibling;
 if(oldHelp?.tagName==='P')oldHelp.textContent='As metas menores valem imediatamente. Se aumentar a meta ou alterar o prêmio, os ciclos já iniciados preservam a condição conquistada; os próximos usam a nova regra.';
 const panel=document.createElement('div');panel.className='monthly-area';
 panel.innerHTML=`<h3>Barba</h3><label>Carimbos para ganhar recompensa<input id="cfgBarbaGoal" type="number" min="1" max="30" required></label><label>Recompensa<input id="cfgBarbaReward" maxlength="100" required></label><h3>Corte e barba</h3><label>Carimbos para ganhar recompensa<input id="cfgComboGoal" type="number" min="1" max="30" required></label><label>Recompensa<input id="cfgComboReward" maxlength="100" required></label>`;
 anchor.after(panel);
}
function fillRuleSettings(){
 if(!$('cfgBarbaGoal'))return;
 const corte=categoryRule('corte'),barba=categoryRule('barba'),ambos=categoryRule('ambos');
 $('cfgGoal').value=corte.meta;$('cfgReward').value=corte.premio;$('cfgBarbaGoal').value=barba.meta;$('cfgBarbaReward').value=barba.premio;$('cfgComboGoal').value=ambos.meta;$('cfgComboReward').value=ambos.premio;
}
function readRuleSettings(draft){
 const rules={corte:{meta:draft.meta,premio:draft.premio},barba:{meta:Number($('cfgBarbaGoal').value),premio:$('cfgBarbaReward').value.trim()},ambos:{meta:Number($('cfgComboGoal').value),premio:$('cfgComboReward').value.trim()}};
 for(const r of Object.values(rules))if(!Number.isInteger(r.meta)||r.meta<1||r.meta>30||!r.premio||r.premio.length>100)throw Error('Informe de 1 a 30 carimbos e o prêmio de cada categoria.');
 return {metasCategorias:Object.fromEntries(Object.entries(rules).map(([k,v])=>[k,v.meta])),premiosCategorias:Object.fromEntries(Object.entries(rules).map(([k,v])=>[k,v.premio]))};
}


/* Gestão integrada. Informações de operação são privadas e nunca copiadas ao cartão. */
const proLabels={atendimento:'Atendimento integrado',caixa:'Fechamento e metas',relatorios:'Relatórios e ranking',cupons:'Cupons e indicações',fila:'Lista de espera e faltas',estoque:'Estoque e vendas',ficha:'Ficha e avaliações',despesas:'Despesas recorrentes',backup:'Exportação e backup'};
let proData={},proReady=false,proStop=null,proTab='atendimento',proRows=[],proReportEpoch=0,proReportMonthLoaded='',proReportLoading=false,proReportError='',proConfigDirty=false,proGoalDirty=false;
const proRef=()=>doc(db,'fidelidade_gestao','recursosPro');
const proEnabled=(k,d=proData)=>d.ativados?.[k]!==false;
const proList=(k,d=proData)=>Array.isArray(d[k])?d[k]:[];
const proMoney=n=>(Number(n||0)/100).toFixed(2).replace('.',',');
function proText(v,max=100){const s=String(v||'').trim();if(!s||s.length>max)throw Error('Preencha os campos corretamente.');return s;}
function proInt(v,min,max){const n=Number(v);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Quantidade inválida.');return n;}
function proAppend(list,item,max=150){if(list.length>=max)throw Error('Limite atingido. Arquive ou remova registros antigos.');return [...list,item];}
function proRow(root,title,desc,buttons=[]){const row=document.createElement('div');row.className='plan-item';row.style.flexWrap='wrap';const info=document.createElement('div'),a=document.createElement('strong'),b=document.createElement('small');a.textContent=title;b.textContent=desc;info.append(a,b);row.append(info,...buttons.map(b=>Array.isArray(b)?actionButton(b[0],b[1]):b));root.append(row);}
function proOptions(id,items,placeholder='Selecione'){const el=$(id);if(!el)return;const old=el.value;el.replaceChildren();for(const [v,n] of [['',placeholder],...items]){const o=document.createElement('option');o.value=v;o.textContent=n;el.append(o);}if([...el.options].some(o=>o.value===old))el.value=old;}
function proClients(){return clients.filter(c=>!c.excluindo).map(c=>[c.id,c.nome+' · '+c.telefone]);}
function proEdit(fn,key){return runTransaction(db,async tx=>{const ref=proRef(),snap=await tx.get(ref),d=snap.exists()?snap.data():{};if(key&&!proEnabled(key,d))throw Error('Recurso desativado.');tx.set(ref,fn(d),{merge:true});});}
function proForm(id,fn){$(id).onsubmit=e=>{e.preventDefault();if(!proReady){notice('Aguarde o carregamento da gestão.');return;}return action(fn);};}
function proOpen(tab='atendimento'){adminProReturn=adminCurrent==='details'&&selectedId?'details':'home';clearProMulti();closeManagement();$('settings').hidden=true;$('plansPanel').hidden=true;$('proPanel').hidden=false;proSwitch(tab);$('proPanel').scrollIntoView({behavior:'smooth'});}
function proSwitch(tab){if(!Object.hasOwn(proLabels,tab)&&tab!=='config')return;proReportEpoch++;proReportMonthLoaded='';proReportLoading=false;proReportError='';proRows=[];proConfigDirty=false;proGoalDirty=false;proTab=tab;$('proTab').value=tab;adminScreen('proPanel',proLabels[tab]||'Configurações de gestão',tab==='atendimento'?'navVisit':'');for(const k of [...Object.keys(proLabels),'config'])$('pro-'+k).hidden=k!==tab;proRender();if(['caixa','relatorios'].includes(tab))proReport();}
function proReset(){stopLocalBackup();quickSelectionOwner='';quickSelection.clear();clearProMulti();proStop?.();proStop=null;proData={};proReady=false;proRows=[];proReportEpoch++;proReportMonthLoaded='';proReportLoading=false;proReportError='';proConfigDirty=false;proGoalDirty=false;proProductId='';proProductBaseline=null;proExpenseDraft=null;proCouponDraft=null;if($('proPanel')){$('proPanel').hidden=true;for(const el of $('proPanel').querySelectorAll('form'))el.reset();proCouponEdit();proExpenseEdit();}}
function proLoad(){proStop?.();proStop=onSnapshot(proRef(),s=>{const first=!proReady;proData=s.exists()?s.data():{};proReady=true;updateButtons();proRender();profileRenderCoupons();profileControls();if(first&&!$('proPanel').hidden&&['caixa','relatorios'].includes(proTab))proReport();},e=>{proReady=false;updateButtons();proRender();profileRenderCoupons();profileControls();notice('Gestão: '+errorMessage(e));});}
function proSetup(){
 const p=document.createElement('section');p.id='proPanel';p.className='panel';p.hidden=true;
 p.innerHTML=`
 <div class="heading"><h2>Gestão da barbearia</h2><button type="button" class="secondary" id="proClose">Fechar</button></div><label>Área de gestão<select id="proTab"></select></label><p id="proStatus" class="muted"></p>
 <div id="pro-atendimento"><form id="proVisit"><label>Cliente<select id="proClient" required></select></label><label id="proServiceLabel">Serviço<select id="proService" required></select></label><p id="proMultiSummary" class="quick-service-summary" hidden></p><label>Forma de atendimento<select id="proVisitType"><option value="avulso">Avulso (pago)</option><option value="plano">Utilizar plano mensal</option><option value="premio">Resgatar recompensa</option></select></label><label>Valor antes do desconto (R$)<input id="proValue" inputmode="decimal" required value="0,00"></label><label>Pagamento<select id="proMethod"><option>Pix</option><option>Dinheiro</option><option>Cartão</option><option>Outro</option><option>Dividido</option></select></label>${splitFields("pro")}<label class="checkline"><input type="checkbox" id="proStamp" checked> Dar carimbo (somente serviço elegível)</label><label>Cupom (opcional)<select id="proCoupon"></select></label><p class="muted" id="proValuePreview" aria-live="polite"></p><label>Agendamento (opcional)<select id="proAppointment"></select></label><p class="muted">O plano segue sua regra de carimbos. Recompensas e usos de plano não são cobrados novamente. O preço é o valor antes do desconto.</p><button class="primary" type="submit">Finalizar atendimento</button></form><div id="proThanks"></div></div>
 <div id="pro-caixa" hidden><form id="proCloseForm"><label>Dia<input id="proCloseDay" type="date" required></label><div id="proCashSummary"></div><label>Saldo em dinheiro conferido (R$)<input id="proCounted" inputmode="decimal" required></label><button type="submit" class="primary">Registrar fechamento</button></form><h3>Metas de faturamento</h3><form id="proGoals"><label>Meta diária (R$)<input id="proDaily" inputmode="decimal" required></label><label>Meta mensal (R$)<input id="proMonthly" inputmode="decimal" required></label><button type="submit" class="primary">Salvar metas</button></form><div id="proGoalsProgress"></div><h3>Fechamentos registrados</h3><div id="proClosings"></div></div>
 <div id="pro-relatorios" hidden><label>Mês<input type="month" id="proReportMonth"></label><button class="secondary" type="button" id="proRefresh">Atualizar relatório</button><div id="proCharts"></div><h3>Ranking por carimbos acumulados</h3><div id="proRanking"></div></div>
 <div id="pro-cupons" hidden><h3>Cupons</h3><form id="proCouponForm"><label>Código<input id="proCode" maxlength="24" required></label><label>Desconto (%)<input id="proDiscount" type="number" min="1" max="100" required></label><label>Limite de usos<input id="proCouponLimit" type="number" min="1" max="999" value="1" required></label><label>Validade<input type="date" id="proCouponEnd" required></label><button type="submit" class="primary">Salvar cupom</button><button type="button" class="secondary" id="proCouponNew">Novo cupom</button></form><div id="proCoupons"></div><h3>Indicações</h3><form id="proReferral"><label>Quem indicou<select id="proReferrer" required></select></label><label>Cliente indicado<select id="proReferred" required></select></label><label>Desconto para quem indicou (%)<input id="proRefDiscount" type="number" min="1" max="100" value="10" required></label><button class="primary" type="submit">Confirmar indicação e gerar cupom</button></form><div id="proReferralList"></div></div>
 <div id="pro-fila" hidden><form id="proWaitForm"><label>Cliente<select id="proWaitClient" required></select></label><label>Preferência de horário / serviço<input id="proWaitNote" maxlength="120" required></label><button class="primary" type="submit">Adicionar à fila</button></form><div id="proWaitList"></div><h3>Faltas e atendimentos concluídos</h3><div id="proAbsences"></div></div>
 <div id="pro-estoque" hidden><form id="proProduct"><label>Produto<input id="proProductName" maxlength="80" required></label><label>Preço de venda (R$)<input id="proProductPrice" inputmode="decimal" required></label><label>Custo unitário (R$)<input id="proProductCost" inputmode="decimal" required></label><label>Estoque atual<input id="proProductQty" type="number" min="0" max="100000" required></label><label>Estoque mínimo<input id="proProductMin" type="number" min="0" max="100000" required></label><button class="primary" type="submit">Salvar produto</button><button type="button" class="secondary" id="proProductNew">Novo produto</button></form><div id="proProducts"></div><h3>Venda de produto</h3><form id="proProductSale"><label>Produto<select id="proSaleProduct" required></select></label><label>Quantidade<input id="proSaleQty" type="number" min="1" max="100000" value="1" required></label><label>Pagamento<select id="proSaleMethod"><option>Pix</option><option>Dinheiro</option><option>Cartão</option><option>Outro</option></select></label><button class="primary" type="submit">Registrar venda e baixar estoque</button></form></div>
 <div id="pro-ficha" hidden><form id="proProfile"><label>Cliente<select id="proProfileClient" required></select></label><label>Preferências de corte, barba e observações<textarea id="proProfileNote" maxlength="700" rows="4"></textarea></label><label>Nota do último atendimento<select id="proRating"><option value="0">Sem avaliação</option><option value="1">1 estrela</option><option value="2">2 estrelas</option><option value="3">3 estrelas</option><option value="4">4 estrelas</option><option value="5">5 estrelas</option></select></label><label>Comentário do cliente<textarea id="proReviewNote" maxlength="500" rows="2"></textarea></label><button class="primary" type="submit">Salvar ficha e avaliação</button><button class="secondary" type="button" id="proAskReview">Pedir avaliação pelo WhatsApp</button></form><div id="proReviews"></div></div>
 <div id="pro-despesas" hidden><form id="proExpense"><h3 id="proExpenseTitle">Nova despesa fixa</h3><label>Despesa<input id="proExpenseName" maxlength="80" required></label><label>Valor (R$)<input id="proExpenseValue" inputmode="decimal" required></label><label>Dia de vencimento mensal<input id="proExpenseDay" type="number" min="1" max="31" required></label><button class="primary" type="submit">Salvar despesa fixa</button><button type="button" class="secondary" id="proExpenseNew">Nova despesa</button></form><p class="muted">Confirme o pagamento quando acontecer; o caixa não registra valores que ainda não foram pagos.</p><div id="proExpenses"></div></div>
 <div id="pro-backup" hidden><p class="muted">O arquivo contém dados pessoais e financeiros. Guarde em local privado. Exportação para consulta e backup, sem restauração automática.</p><button class="primary" type="button" id="proExport">Baixar backup completo (JSON)</button><button class="secondary" type="button" id="proCSV">Exportar financeiro (CSV)</button><hr><h3>Cópia automática protegida neste aparelho</h3><p class="muted">Ative com uma senha de 12 caracteres por sessão. Faz uma cópia por dia quando o ADM está aberto, guarda as últimas 3 datas neste navegador e permite baixar a cópia criptografada. Não é backup externo; se perder o aparelho ou limpar o navegador, uma cópia não baixada será perdida. Guarde a senha e o arquivo em local seguro. As leituras usam a cota normal do Firebase.</p><label>Senha do backup<input type="password" id="localBackupPassword" minlength="12" autocomplete="new-password"></label><button type="button" class="primary" id="localBackupEnable">Ativar nesta sessão e fazer cópia</button><button type="button" class="secondary" id="localBackupStop">Pausar cópia automática</button><button type="button" class="secondary" id="localBackupDownload">Baixar cópia criptografada mais recente</button><label>Conferir e abrir arquivo criptografado<input type="file" id="localBackupFile" accept=".json,application/json"></label><button type="button" class="secondary" id="localBackupDecrypt">Descriptografar arquivo para JSON</button><p id="localBackupStatus" role="status" class="muted">Desativado nesta sessão.</p></div>
 <div id="pro-config" hidden><h3>Ativar ou desativar funções</h3><form id="proSettings"><div id="proToggles"></div><button class="primary" type="submit">Salvar preferências</button></form></div>`;
 $('loyaltyPanel').after(p);const managementButton=actionButton('Gestão completa',()=>proOpen());managementButton.id='proOpen';managementButton.style.cssText='width:100%;margin:12px 0';$('admin').querySelector('.heading').after(managementButton);$('proClose').onclick=()=>{clearProMulti();if(adminMenuReady&&adminProReturn==='details'&&selectedId&&profileClient(selectedId)){closeManagement();adminScreen('details','Ficha do cliente','navClients');renderDetail();}else adminGoHome();};const quick=document.createElement('section');quick.id='quickServiceSheet';quick.className='monthly-area quick-service-sheet';quick.innerHTML='<h3>Ficha de atendimento</h3><p id="quickServiceStatus" class="muted" role="status"></p><div id="quickServiceButtons" class="quick-service-grid"></div><p id="quickServiceTotal" class="quick-service-summary" aria-live="polite"></p><button type="button" id="quickContinue" class="primary">Continuar atendimento</button><button type="button" id="quickClear" class="secondary">Limpar seleção</button>'; $('stamp').parentElement.before(quick);$('quickContinue').onclick=()=>openQuickServices(selectedId,[...quickSelection]);$('quickClear').onclick=()=>{quickSelection.clear();renderQuickServices();};
 for(const [k,n] of [...Object.entries(proLabels),['config','Configurações de gestão']]){const o=document.createElement('option');o.value=k;o.textContent=n;$('proTab').append(o);if(k!=='config'){const l=document.createElement('label');l.className='checkline';const c=document.createElement('input');c.type='checkbox';c.id='pro-enable-'+k;c.onchange=()=>{proConfigDirty=true;};l.append(c,document.createTextNode(' '+n));$('proToggles').append(l);}}
 $('proTab').onchange=()=>proSwitch($('proTab').value);
 $('proMethod').onchange=()=>syncSplit('pro');$('proService').onchange=proFillValue;$('proVisitType').onchange=proFillValue;$('proValue').oninput=$('proCoupon').onchange=proPreviewValue;$('proClient').onchange=()=>{proAppointments();proCouponsForClient();};$('proProfileClient').onchange=proProfileFill;
 $('proDaily').oninput=$('proMonthly').oninput=()=>{proGoalDirty=true;};$('proCloseDay').onchange=proReport;$('proReportMonth').onchange=proReport;$('proRefresh').onclick=proReport;
 $('proCloseDay').value=todayBR();$('proReportMonth').value=todayBR().slice(0,7);$('proCouponEnd').value=todayBR();
 proForm('proVisit',proFinishVisit);proForm('proCloseForm',proCloseCash);
 proForm('proGoals',async()=>{const diaria=parseMoneyBR($('proDaily').value),mensal=parseMoneyBR($('proMonthly').value);await proEdit(()=>({metas:{diaria,mensal}}),'caixa');proGoalDirty=false;notice('Metas salvas.');});
 proForm('proSettings',async()=>{await proEdit(()=>({ativados:Object.fromEntries(Object.keys(proLabels).map(k=>[k,$('pro-enable-'+k).checked]))}));proConfigDirty=false;notice('Preferências salvas.');});
 proForm('proCouponForm',proSaveCoupon);$('proCouponNew').onclick=()=>proCouponEdit();proForm('proReferral',proSaveReferral);
 proForm('proWaitForm',async()=>{const c=clients.find(c=>c.id===$('proWaitClient').value&&!c.excluindo);if(!c)throw Error('Selecione um cliente.');const item={id:cardToken(),cliente:c.id,nota:proText($('proWaitNote').value,120),criado:Date.now()};await proEdit(d=>({fila:proAppend(proList('fila',d),item)}),'fila');$('proWaitNote').value='';notice('Cliente adicionado à fila.');});
 proForm('proProduct',proSaveProduct);$('proProductNew').onclick=()=>proProductFill();proForm('proProductSale',proSellProduct);
 proForm('proProfile',proSaveProfile);$('proAskReview').onclick=()=>{const c=clients.find(c=>c.id===$('proProfileClient').value);if(!c||!c.consentimentoWhatsApp)return notice('Selecione um cliente que autorizou mensagens.');window.open('https://wa.me/55'+c.telefone+'?text='+encodeURIComponent('Olá, '+c.nome+'! Como foi seu atendimento? De 1 a 5, qual nota você dá? Obrigado!'),'_blank','noopener,noreferrer');};
 proForm('proExpense',proSaveExpense);$('proExpenseNew').onclick=()=>proExpenseEdit();$('proExport').onclick=()=>action(proBackup);$('proCSV').onclick=()=>action(proExportCSV);setupLocalBackup();
}
// Atalhos da ficha: escolha vários serviços antes da confirmação.
let quickSelectionOwner="",quickSelection=new Set(),proMultiDraft=null;
function clearProMulti(){proMultiDraft=null;paintProMulti();}
function paintProMulti(){if(!$('proMultiSummary'))return;const multi=!!proMultiDraft;$('proServiceLabel').hidden=multi;$('proService').disabled=multi;$('proClient').disabled=multi;$('proVisitType').disabled=multi;$('proMultiSummary').hidden=!multi;$('proMultiSummary').textContent=multi?proMultiDraft.items.map(s=>s.nome+' · '+formatMoney(s.preco)).join(' | ')+' — Atendimento avulso único.':'';}
function quickServiceReady(id){return !!(id&&id===selectedId&&clients.some(c=>c.id===id&&!c.excluindo&&validToken(c.token))&&!busy&&configReady&&servicesReady&&proReady&&proEnabled('atendimento'));}
function quickServiceCatalog(){return services.filter(s=>s.ativo===true&&typeof s.id==='string'&&typeof s.nome==='string'&&Number.isSafeInteger(s.preco)&&s.preco>=0);}
function renderQuickServices(){
 const box=$('quickServiceSheet'),root=$('quickServiceButtons'),status=$('quickServiceStatus');if(!box||!root||!status)return;
 const id=selectedId,c=clients.find(c=>c.id===id&&!c.excluindo);box.hidden=!c;root.replaceChildren();
 if(quickSelectionOwner!==id){quickSelectionOwner=id;quickSelection.clear();}
 const ready=quickServiceReady(id),list=quickServiceCatalog();for(const sid of quickSelection)if(!list.some(s=>s.id===sid))quickSelection.delete(sid);
 const chosen=list.filter(s=>quickSelection.has(s.id)),total=chosen.reduce((v,s)=>v+s.preco,0);
 $('quickServiceTotal').textContent=chosen.length?chosen.length+' serviço(s) selecionado(s) · Total: '+formatMoney(total):'Nenhum serviço selecionado';
 $('quickContinue').disabled=!ready||!chosen.length||total>99999999;$('quickClear').disabled=!ready||!chosen.length;
 if(!c)return;
 status.textContent=!servicesReady||!proReady||!configReady?'Carregando serviços…':!proEnabled('atendimento')?'Ative Atendimento nas configurações da gestão.':!list.length?'Cadastre serviços ativos na tabela de preços.':'Toque em todos os serviços realizados. Toque novamente para desmarcar.';
 for(const s of list){const pressed=quickSelection.has(s.id),b=actionButton((pressed?'✓ ':'')+s.nome+' · '+formatMoney(s.preco),()=>toggleQuickService(id,s.id));b.className='secondary quick-service-button'+(pressed?' quick-service-selected':'');b.disabled=!ready;b.setAttribute('aria-pressed',String(pressed));b.setAttribute('aria-label',s.nome+' para '+c.nome+' — '+formatMoney(s.preco));root.append(b);}
}
function toggleQuickService(id,sid){
 if(!quickServiceReady(id)||!quickServiceCatalog().some(s=>s.id===sid))return notice('Cliente ou serviço indisponível. Atualize a ficha.');
 if(quickSelectionOwner!==id){quickSelectionOwner=id;quickSelection.clear();}
 if(quickSelection.has(sid))quickSelection.delete(sid);else if(quickSelection.size<20)quickSelection.add(sid);else return notice('Selecione até 20 serviços por atendimento.');
 renderQuickServices();
}
function openQuickServices(id,serviceIds){
 const list=quickServiceCatalog(),items=serviceIds.map(sid=>list.find(s=>s.id===sid));
 if(!quickServiceReady(id)||!items.length||items.length>20||new Set(serviceIds).size!==items.length||items.some(s=>!s))return notice('Cliente ou serviço indisponível. Atualize a ficha.');
 proOpen('atendimento');
 proMultiDraft=items.length>1?{id,items:items.map(s=>({...s}))}:null;paintProMulti();
 $('proClient').value=id;$('proService').value=serviceIds[0];$('proVisitType').value='avulso';$('proMethod').value='Pix';resetSplit('pro');$('proStamp').checked=true;$('proCoupon').value='';$('proAppointment').value='';$('proThanks').replaceChildren();proAppointments();$('proCoupon').value='';$('proAppointment').value='';proFillValue();
 $('proVisit').scrollIntoView({behavior:'smooth',block:'start'});
}
function proPreviewValue(){const target=$('proValuePreview');if(!target)return;const mode=$('proVisitType').value;if(mode!=='avulso'){target.textContent='Sem cobrança neste atendimento.';return;}try{const valor=parseMoneyBR($('proValue').value),c=proList('cupons').find(x=>x.id===$('proCoupon').value),desconto=c?Math.round(valor*c.percentual/100):0;target.textContent='Valor final: '+formatMoney(valor-desconto)+(desconto?' · Desconto '+formatMoney(desconto):'');}catch{target.textContent='Informe um valor válido.';}}
function proFillValue(){if(!$('proService'))return;const s=services.find(s=>s.id===$('proService').value),mode=$('proVisitType').value;$('proValue').value=mode==='avulso'?proMoney(proMultiDraft?proMultiDraft.items.reduce((v,item)=>v+item.preco,0):s?.preco):'0,00';$('proValue').readOnly=mode!=='avulso';if(mode!=='avulso'){$('proCoupon').value='';if($('proMethod').value===splitMethod)$('proMethod').value='Pix';}syncSplit('pro');$('proStamp').disabled=mode!=='avulso';$('proCoupon').disabled=mode!=='avulso';proPreviewValue();}
function proCouponsForClient(){const id=$('proClient').value;proOptions('proCoupon',proEnabled('cupons')&&id?proList('cupons').filter(c=>c.ativo&&c.usos<c.limite&&c.fim>=todayBR()&&(!c.cliente||c.cliente===id)).map(c=>[c.id,c.codigo+' · '+c.percentual+'%']):[],'Sem cupom');if($('proVisitType').value!=='avulso')$('proCoupon').value='';proPreviewValue();}
function proAppointments(){proCouponsForClient();const c=clients.find(c=>c.id===$('proClient').value);proOptions('proAppointment',agendaState.horarios.filter(s=>s.status==='reservado'&&s.dia===todayBR()&&c&&s.telefone===c.telefone).map(s=>[s.id,s.hora+' · '+s.servico]),'Sem agendamento');}
function proRender(){
 if(!$('proPanel')||$('proPanel').hidden)return;
 $('proStatus').textContent=!proReady?'Carregando gestão…':proTab!=='config'&&!proEnabled(proTab)?'Função desativada. Ative em Configurações de gestão.':'';
 for(const k of Object.keys(proLabels)){$('pro-'+k).hidden=proTab!==k||!proEnabled(k);if(!proConfigDirty)$('pro-enable-'+k).checked=proEnabled(k);}
 if(!proReady)return;
 const sel=$('proService').value;
 const priorProfile=$('proProfileClient').value;for(const id of ['proClient','proReferrer','proReferred','proWaitClient','proProfileClient'])proOptions(id,proClients());if(priorProfile!==$('proProfileClient').value)proProfileFill();
 proOptions('proService',services.filter(s=>s.ativo).map(s=>[s.id,s.nome+' · '+formatMoney(s.preco)]));if(sel!==$('proService').value)proFillValue();
 proAppointments();
 if(proTab==='caixa'){if(!proGoalDirty&&document.activeElement!==$('proDaily'))$('proDaily').value=proMoney(proData.metas?.diaria);if(!proGoalDirty&&document.activeElement!==$('proMonthly'))$('proMonthly').value=proMoney(proData.metas?.mensal);const root=$('proClosings');root.replaceChildren();for(const c of proList('fechamentos').slice().reverse())proRow(root,formatDay(c.dia), 'Receitas '+formatMoney(c.entrada)+' · Despesas '+formatMoney(c.saida)+' · Dinheiro conferido '+formatMoney(c.conferido)+' · Diferença '+formatMoney(c.diferenca||0));proPaintReport();}
 if(proTab==='relatorios'){const root=$('proRanking');root.replaceChildren();for(const c of clients.filter(c=>!c.excluindo).sort((a,b)=>(b.total||0)-(a.total||0)).slice(0,30))proRow(root,c.nome,(c.total||0)+' carimbos acumulados');proPaintReport();}
 if(proTab==='cupons'){const root=$('proCoupons');root.replaceChildren();for(const c of proList('cupons'))proRow(root,c.codigo,c.percentual+'% · '+c.usos+'/'+c.limite+' usos · '+formatDay(c.fim)+(c.ativo?'':' · Desativado'),[...(!c.cliente?[actionButton('Editar',()=>proCouponEdit(c))]:[]),actionButton(c.ativo?'Desativar':'Ativar',()=>action(async()=>{await proEdit(d=>({cupons:proList('cupons',d).map(x=>x.id===c.id?{...x,ativo:!x.ativo}:x)}),'cupons');notice('Cupom atualizado.');}))]);const list=$('proReferralList');list.replaceChildren();for(const r of proList('indicacoes'))proRow(list,(clients.find(c=>c.id===r.de)?.nome||'Cliente removido')+' → '+(clients.find(c=>c.id===r.para)?.nome||'Cliente removido'),'Cupom: '+r.codigo);}
 if(proTab==='fila'){const root=$('proWaitList');root.replaceChildren();for(const r of proList('fila')){const c=clients.find(x=>x.id===r.cliente&&!x.excluindo);proRow(root,c?.nome||'Cliente removido',r.nota,[...(c?.consentimentoWhatsApp?[actionButton('WhatsApp',()=>window.open('https://wa.me/55'+c.telefone+'?text='+encodeURIComponent('Olá, '+c.nome+'! Temos horário disponível. Quer agendar?'),'_blank','noopener,noreferrer'))]:[]),actionButton('Retirar',()=>action(()=>proEdit(d=>({fila:proList('fila',d).filter(x=>x.id!==r.id)}),'fila')))]);}const a=$('proAbsences');a.replaceChildren();for(const s of agendaState.horarios.filter(s=>s.status==='faltou'||s.status==='concluido'||s.status==='reservado'&&!slotFuture({...s,hora:s.fim})).sort((a,b)=>b.id.localeCompare(a.id)).slice(0,100))proRow(a,s.nome||'Cliente',formatDay(s.dia)+' · '+s.hora+' · '+s.status,s.status==='reservado'?[actionButton('Marcar falta',()=>proNoShow(s))]:[]);}
 if(proTab==='estoque'){const root=$('proProducts');root.replaceChildren();for(const p of proList('produtos'))proRow(root,p.nome,formatMoney(p.preco)+' · '+p.qtd+' em estoque'+(p.qtd<=p.min?' · ESTOQUE BAIXO':''),[actionButton('Editar',()=>proProductFill(p))]);proOptions('proSaleProduct',proList('produtos').filter(p=>p.qtd>0).map(p=>[p.id,p.nome+' · '+formatMoney(p.preco)]));}
 if(proTab==='ficha'){const root=$('proReviews');root.replaceChildren();for(const c of clients.filter(c=>!c.excluindo&&c.fichaPro?.nota))proRow(root,c.nome,c.fichaPro.nota+'/5 · '+(c.fichaPro.comentario||''));}
 if(proTab==='despesas'){const root=$('proExpenses');root.replaceChildren();for(const r of proList('despesas'))proRow(root,r.nome,formatMoney(r.valor)+' · dia '+r.dia,[actionButton('Editar',()=>proExpenseEdit(r)),actionButton('Registrar pagamento deste mês',()=>proPayExpense(r)),actionButton('Remover',()=>{if(confirm('Remover a despesa recorrente? Pagamentos anteriores serão preservados.'))action(()=>proEdit(d=>({despesas:proList('despesas',d).filter(x=>x.id!==r.id)}),'despesas'));})]);}
}
async function proFinishVisit(){
 if(!proReady||!servicesReady||!configReady)throw Error('Aguarde o carregamento.');
 const draft=proMultiDraft,id=$('proClient').value,serviceIds=draft?draft.items.map(s=>s.id):[$('proService').value],mode=$('proVisitType').value,amount=parseMoneyBR($('proValue').value),meio=$('proMethod').value,rawSplit=splitRaw('pro'),coupon=$('proCoupon').value,appointment=$('proAppointment').value,stamp=$('proStamp').checked,visitId=cardToken(),day=todayBR();
 if(draft&&(draft.id!==id||mode!=='avulso'))throw Error('Vários serviços devem ser registrados em um atendimento avulso do mesmo cliente.');
 if(!id||!serviceIds.length||serviceIds.length>20||serviceIds.some(s=>!s)||new Set(serviceIds).size!==serviceIds.length||!['avulso','plano','premio'].includes(mode)||![...methods,splitMethod].includes(meio)||meio===splitMethod&&mode!=='avulso')throw Error('Selecione cliente e serviço.');
 const selected=clients.find(c=>c.id===id&&!c.excluindo);if(!selected)throw Error('Cliente indisponível.');const expectedReward=mode==='premio'?rewardGroups(selected)[0]?.nome:'';if(mode==='premio'&&!expectedReward)throw Error('Cliente sem recompensa disponível.');if(!confirm(mode==='premio'?'Confirmar resgate de '+expectedReward+' para '+selected.nome+'?':mode==='plano'?'Confirmar utilização do plano de '+selected.nome+'?':'Confirmar atendimento de '+selected.nome+'? Caixa, cartão e agenda serão atualizados juntos.'))return;
 const result=await runTransaction(db,async tx=>{
  const ref=doc(db,'fidelidade_clientes',id),cs=await tx.get(ref),ps=await tx.get(proRef()),sc=await tx.get(doc(db,'fidelidade_gestao','servicos')),cfgSnap=await tx.get(catalogRef());
  if(!cs.exists()||cs.data().excluindo||!validToken(cs.data().token))throw Error('Cliente indisponível.');
  const old=cs.data(),p=ps.exists()?ps.data():{},cfg=validateExtendedConfig(cfgSnap.exists()?cfgSnap.data():DEFAULT_CONFIG),cr=doc(db,'fidelidade_cartoes',old.token),card=await tx.get(cr);
  const catalog=sc.exists()?sc.data().itens:BASE_SERVICES,chosen=serviceIds.map(id=>catalog.find(s=>s.id===id&&s.ativo));if(chosen.some(s=>!s)||!card.exists()||!proEnabled('atendimento',p))throw Error('Serviço, cartão ou recurso indisponível.');
  if(draft&&chosen.some((s,i)=>s.preco!==draft.items[i].preco||s.nome!==draft.items[i].nome))throw Error('A tabela de preços mudou. Feche o atendimento e confira a seleção novamente.');
  const serviceName=chosen.map(s=>s.nome).join(' + '),ss=chosen[0];
  let agenda=null;if(appointment){const snap=await tx.get(agendaRef());agenda=cleanAgenda(snap.exists()?snap.data():{});const s=pickSlot(agenda.horarios,appointment);if(s.status!=='reservado'||s.dia!==day||s.telefone!==old.telefone)throw Error('Agendamento mudou ou não pertence ao cliente.');agenda.horarios=agenda.horarios.map(x=>x.id===appointment?{...x,status:'concluido',atendimento:visitId}:x);}
  if(mode==='premio'&&rewardGroups(old)[0]?.nome!==expectedReward)throw Error('A recompensa mudou. Confira e tente novamente.');let total=mode==='avulso'?amount:0,discount=0,coupons=null,plano=old.plano,n={},converted=0,carimbou=false,premio=false,recompensa='';
  const serviceKey=s=>s.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim(),serviceGroup=serviceKey(ss),eligible=chosen.some(s=>/^(corte|barba|navalhado|corte\s*(\+|e|com)\s*barba)$/.test(serviceKey(s)));
  if(mode==='avulso'&&coupon){if(amount<=0)throw Error('Informe um valor antes de aplicar o cupom.');if(!proEnabled('cupons',p))throw Error('Cupons desativados.');const c=proList('cupons',p).find(c=>c.id===coupon);if(!c||!c.ativo||c.usos>=c.limite||c.fim<day||c.cliente&&c.cliente!==id)throw Error('Cupom inválido para este cliente.');discount=Math.round(total*c.percentual/100);total-=discount;coupons=proList('cupons',p).map(x=>x.id===coupon?{...x,usos:x.usos+1}:x);}
  if(mode==='plano'){if(!plano)throw Error('Cliente sem plano.');const name=serviceGroup.replace(/\s*(\+|e|com)\s*barba$/,' + barba'),allowed=plano.servico==='Corte ou barba'?['corte','barba'].includes(name):plano.servico.toLowerCase()===name;if(!allowed)throw Error('Serviço não incluso no plano.');plano=consumePlan(plano);carimbou=plano.carimba;}
  if(mode==='avulso'){if(amount<0||amount>99999999)throw Error('Valor inválido.');carimbou=stamp&&eligible;}
  if(mode==='premio'&&coupon)throw Error('Cupons são exclusivos para atendimentos avulsos.');if(mode==='premio'||carimbou){const r=updateLoyaltyState(old,mode==='premio'?'resgate':'carimbo',cfg);n=r.state;converted=r.converted;recompensa=r.premioRecebido||'';premio=carimbou&&n.recompensas>old.recompensas+converted;}
  const pagamento=meio===splitMethod?{pagamentos:splitAmounts(rawSplit,total)}:{},tipo=mode==='premio'?'resgate':mode==='plano'?'plano_uso':carimbou?'carimbo':'atendimento',event={tipo,servico:serviceName,carimbou,premio,recompensa,data:Date.now()};
  const privateEvent={...event,servicos:chosen.map(s=>s.nome),valor:total,desconto:discount,meio,...pagamento,atendimentoId:visitId,data:serverTimestamp()};
  tx.update(ref,{...n,...(mode==='plano'?{plano}:{}),ultimoAtendimento:serverTimestamp(),ultimaVisitaCarimbou:carimbou,...(premio||converted?{ultimaRecompensaEm:serverTimestamp()}:{})});
  tx.update(cr,{...n,...(mode==='plano'?{plano:publicPlan(plano)}:{}),historico:[event,...goalHistory(converted,card.data().historico)].slice(0,30)});
  tx.set(doc(db,'fidelidade_clientes',id,'historico',visitId),privateEvent);
  if(converted)tx.set(doc(collection(db,'fidelidade_clientes',id,'historico')),{tipo:'ajuste_meta',servico:'Meta ajustada',quantidade:converted,data:serverTimestamp()});
  tx.set(doc(db,'fidelidade_atendimentos',visitId),{cliente:id,servico:serviceName,servicos:chosen.map(s=>s.nome),dia:day,modo:mode,valor:total,desconto:discount,meio,...pagamento,carimbou,criadoEm:serverTimestamp()});
  if(total>0)tx.set(doc(db,'fidelidade_financeiro','atendimento-'+visitId),{tipo:'receita',descricao:serviceName,valor:total,dia:day,meio,...pagamento,origem:'atendimento',atendimentoId:visitId,estornado:false,criadoEm:serverTimestamp()});
  if(coupons)tx.set(proRef(),{cupons:coupons},{merge:true});
  if(agenda){tx.set(agendaRef(),agenda);tx.set(catalogRef(),{agendaPublica:visibleAgenda(agenda)},{merge:true});}
  return {nome:old.nome,telefone:old.telefone,consentimento:old.consentimentoWhatsApp,carimbou,total};
 });
 $('proThanks').replaceChildren();if(result.total>0)$('proThanks').append(actionButton('Comprovante do atendimento',()=>openReceipt(visitId,id)));if(result.consentimento){const msg='Olá, '+result.nome+'! Obrigado pela preferência! '+(result.carimbou?'Seu carimbo já foi registrado. ':'')+'Esperamos você novamente!';$('proThanks').append(actionButton('Enviar agradecimento pelo WhatsApp',()=>{const fresh=clients.find(c=>c.id===id&&!c.excluindo&&c.consentimentoWhatsApp===true&&c.telefone===result.telefone);if(!fresh)return notice('Autorização ou contato alterado.');window.open('https://wa.me/55'+result.telefone+'?text='+encodeURIComponent(msg),'_blank','noopener,noreferrer');}));}
 if(quickSelectionOwner===id)quickSelection.clear();clearProMulti();$('proVisit').reset();resetSplit('pro');proRender();proFillValue();renderQuickServices();notice('Atendimento finalizado. Recebido: '+formatMoney(result.total)+'.');
}
async function proReport(){
 const epoch=++proReportEpoch,month=proTab==='caixa'?$('proCloseDay').value.slice(0,7):$('proReportMonth').value;
 proRows=[];proReportMonthLoaded='';proReportError='';proReportLoading=true;proPaintReport();
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!proReady){proReportLoading=false;proReportError='Selecione um mês válido e aguarde o carregamento.';proPaintReport();return;}
 try{const snap=await getDocsFromServer(query(collection(db,'fidelidade_financeiro'),where('dia','>=',month+'-01'),where('dia','<=',month+'-31')));if(epoch!==proReportEpoch)return;proRows=snap.docs.map(x=>({id:x.id,...x.data()}));proReportMonthLoaded=month;}
 catch(e){if(epoch!==proReportEpoch)return;proReportError='Não foi possível carregar o período: '+errorMessage(e);}
 finally{if(epoch===proReportEpoch){proReportLoading=false;proPaintReport();}}
}
function proPaintReport(){
 const month=proTab==='caixa'?$('proCloseDay').value.slice(0,7):$('proReportMonth').value;if(proReportMonthLoaded!==month||proReportLoading||proReportError){$('proCashSummary').textContent=proReportError||'Carregando movimentações…';$('proGoalsProgress').replaceChildren();$('proCharts').replaceChildren();empty($('proCharts'),proReportError||'Carregando movimentações…');return;}const day=$('proCloseDay').value,tot=financeTotals(proRows),daily=financeTotals(proRows,day),cash=$('proCashSummary');cash.textContent='Receitas '+formatMoney(daily.entrada)+' · Despesas '+formatMoney(daily.saida)+' · Taxas '+formatMoney(daily.taxas)+' · Saldo '+formatMoney(daily.saldo);const goals=$('proGoalsProgress');goals.replaceChildren();
 for(const [name,value,goal] of [['Dia selecionado',daily.entrada,proData.metas?.diaria],['Mês selecionado',tot.entrada,proData.metas?.mensal]]){const p=document.createElement('p');p.textContent=name+': '+formatMoney(value)+(goal?' de '+formatMoney(goal)+' ('+Math.round(value/goal*100)+'%)':' · sem meta');goals.append(p);}
 const root=$('proCharts');root.replaceChildren();proRow(root,'Resultado do mês',formatMoney(tot.saldo)+' · Receitas '+formatMoney(tot.entrada)+' · Despesas '+formatMoney(tot.saida)+' · Taxas '+formatMoney(tot.taxas));const byDay={};for(const r of proRows)if(!r.estornado&&r.tipo==='receita')byDay[r.dia]=(byDay[r.dia]||0)+r.valor;const max=Math.max(1,...Object.values(byDay));for(const [d,v] of Object.entries(byDay).sort()){const p=document.createElement('p');p.textContent=formatDay(d)+' · '+formatMoney(v);const bar=document.createElement('div');bar.style.cssText='height:9px;background:#d9b667;border-radius:5px;width:'+Math.max(1,100*v/max)+'%';root.append(p,bar);}
}
async function proCloseCash(){const dia=$('proCloseDay').value,conferido=parseMoneyBR($('proCounted').value);if(!validDay(dia)||dia>todayBR())throw Error('Data inválida.');const s=await getDocsFromServer(query(collection(db,'fidelidade_financeiro'),where('dia','==',dia))),rows=s.docs.map(x=>x.data()),t=financeTotals(rows),cash={saldo:cashBalance(rows)};await proEdit(d=>({fechamentos:proAppend(proList('fechamentos',d).filter(x=>x.dia!==dia),{dia,conferido,entrada:t.entrada,saida:t.saida,taxas:t.taxas,dinheiroEsperado:cash.saldo,diferenca:conferido-cash.saldo,criado:Date.now()},370)}),'caixa');notice('Fechamento registrado. Diferença no dinheiro: '+formatMoney(conferido-cash.saldo));}
let proCouponDraft=null,proExpenseDraft=null;
function proCouponEdit(c=null){proCouponDraft=c?{...c}:null;$('proCode').value=c?.codigo||'';$('proCode').readOnly=!!c;$('proDiscount').value=c?.percentual||'';$('proCouponLimit').value=c?.limite||1;$('proCouponEnd').value=c?.fim||todayBR();if(c)$('proCouponForm').scrollIntoView({behavior:'smooth'});}
async function proSaveCoupon(){const codigo=proText($('proCode').value,24).toUpperCase(),percentual=proInt($('proDiscount').value,1,100),limite=proInt($('proCouponLimit').value,1,999),fim=$('proCouponEnd').value;if(!/^[A-Z0-9_-]+$/.test(codigo)||!validDay(fim)||fim<todayBR())throw Error('Código sem espaços e validade futura ou hoje.');await proEdit(d=>{const l=proList('cupons',d),old=l.find(x=>x.codigo===codigo);if(old?.cliente)throw Error('Código reservado para indicação.');if(proCouponDraft&&(!old||old.id!==proCouponDraft.id||['percentual','limite','fim','ativo'].some(k=>old[k]!==proCouponDraft[k])))throw Error('Cupom mudou. Abra a edição novamente.');if(old&&old.usos>limite)throw Error('Limite inferior aos usos registrados.');return {cupons:proAppend(l.filter(x=>x.codigo!==codigo),{id:old?.id||cardToken(),codigo,percentual,limite,fim,usos:old?.usos||0,ativo:old?.ativo??true})};},'cupons');proCouponEdit();notice('Cupom salvo.');}
async function proSaveReferral(){const de=$('proReferrer').value,para=$('proReferred').value,percentual=proInt($('proRefDiscount').value,1,100);if(!de||!para||de===para)throw Error('Selecione dois clientes diferentes.');const id=cardToken(),codigo='IND-'+id.slice(0,8).toUpperCase(),fim=todayBR(new Date(Date.now()+90*86400000));await runTransaction(db,async tx=>{const p=await tx.get(proRef()),a=await tx.get(doc(db,'fidelidade_clientes',de)),b=await tx.get(doc(db,'fidelidade_clientes',para)),d=p.exists()?p.data():{};if(!a.exists()||!b.exists()||a.data().excluindo||b.data().excluindo||!proEnabled('cupons',d)||proList('indicacoes',d).some(r=>r.para===para))throw Error('Indicação indisponível ou já registrada.');tx.set(proRef(),{indicacoes:proAppend(proList('indicacoes',d),{id,de,para,codigo,criado:Date.now()}),cupons:proAppend(proList('cupons',d),{id,codigo,percentual,limite:1,usos:0,fim,ativo:true,cliente:de})},{merge:true});});notice('Indicação confirmada. Cupom '+codigo+' criado para quem indicou.');}
function proNoShow(s){if(!confirm('Registrar falta do cliente?'))return;action(async()=>{await writeAgenda(a=>{const current=pickSlot(a.horarios,s.id);if(current.status!=='reservado'||slotFuture({...current,hora:current.fim}))throw Error('Agendamento indisponível.');return {...a,horarios:a.horarios.map(x=>x.id===s.id?{...x,status:'faltou'}:x)};});notice('Falta registrada.');});}
let proProductId='',proProductBaseline=null;
function proProductFill(p=null){proProductId=p?.id||'';proProductBaseline=p?{...p}:null;$('proProductName').value=p?.nome||'';$('proProductPrice').value=p?proMoney(p.preco):'';$('proProductCost').value=p?proMoney(p.custo):'';$('proProductQty').value=p?.qtd??0;$('proProductMin').value=p?.min??0;}
async function proSaveProduct(){const id=proProductId||cardToken(),nome=proText($('proProductName').value,80),preco=parseMoneyBR($('proProductPrice').value),custo=parseMoneyBR($('proProductCost').value),qtd=proInt($('proProductQty').value,0,100000),min=proInt($('proProductMin').value,0,100000);const previous=proProductBaseline;await proEdit(d=>{const current=proList('produtos',d).find(p=>p.id===id);if(previous&&(!current||['qtd','nome','preco','custo','min'].some(k=>current[k]!==previous[k])))throw Error('Estoque mudou. Abra novamente o produto.');return {produtos:proAppend(proList('produtos',d).filter(p=>p.id!==id),{id,nome,preco,custo,qtd,min})};},'estoque');proProductFill();notice('Produto salvo.');}
async function proSellProduct(){const id=$('proSaleProduct').value,qtd=proInt($('proSaleQty').value,1,100000),meio=$('proSaleMethod').value,ref=doc(db,'fidelidade_financeiro',cardToken());if(!methods.includes(meio))throw Error('Forma de pagamento inválida.');await runTransaction(db,async tx=>{const s=await tx.get(proRef()),d=s.exists()?s.data():{},p=proList('produtos',d).find(p=>p.id===id);if(!p||p.qtd<qtd||!proEnabled('estoque',d))throw Error('Estoque insuficiente ou recurso indisponível.');const valor=p.preco*qtd;if(!Number.isSafeInteger(valor)||valor<=0||valor>99999999)throw Error('Valor de venda inválido.');tx.set(proRef(),{produtos:proList('produtos',d).map(x=>x.id===id?{...x,qtd:x.qtd-qtd}:x)},{merge:true});tx.set(ref,{tipo:'receita',descricao:'Produto: '+p.nome+' × '+qtd,valor,dia:todayBR(),meio,origem:'produto',produtoId:id,quantidade:qtd,custo:p.custo*qtd,estornado:false,criadoEm:serverTimestamp()});});notice('Venda registrada e estoque atualizado.');}
function proProfileFill(){const c=clients.find(c=>c.id===$('proProfileClient').value),f=c?.fichaPro||{};$('proProfileNote').value=f.preferencias||'';$('proRating').value=f.nota||0;$('proReviewNote').value=f.comentario||'';}
async function proSaveProfile(){const id=$('proProfileClient').value;if(!id)throw Error('Selecione um cliente.');const fichaPro={preferencias:$('proProfileNote').value.trim().slice(0,700),nota:proInt($('proRating').value,0,5),comentario:$('proReviewNote').value.trim().slice(0,500),atualizadoEm:Date.now()};await runTransaction(db,async tx=>{const ref=doc(db,'fidelidade_clientes',id),s=await tx.get(ref),p=await tx.get(proRef());if(!s.exists()||s.data().excluindo||!proEnabled('ficha',p.exists()?p.data():{}))throw Error('Cliente indisponível.');tx.update(ref,{fichaPro});});notice('Ficha salva.');}
function proExpenseEdit(r=null){proExpenseDraft=r?{...r}:null;$('proExpenseTitle').textContent=r?'Editar despesa fixa':'Nova despesa fixa';$('proExpenseName').value=r?.nome||'';$('proExpenseValue').value=r?proMoney(r.valor):'';$('proExpenseDay').value=r?.dia||'';if(r)$('proExpense').scrollIntoView({behavior:'smooth'});}
async function proSaveExpense(){const nome=proText($('proExpenseName').value,80),valor=parseMoneyBR($('proExpenseValue').value),dia=proInt($('proExpenseDay').value,1,31),draft=proExpenseDraft,id=draft?.id||cardToken();if(!valor)throw Error('Informe um valor positivo.');await proEdit(d=>{const rows=proList('despesas',d),old=rows.find(x=>x.id===id);if(draft&&(!old||['nome','valor','dia'].some(k=>old[k]!==draft[k])))throw Error('Despesa mudou. Abra a edição novamente.');return {despesas:proAppend(rows.filter(x=>x.id!==id),{id,nome,valor,dia})};},'despesas');proExpenseEdit();notice(draft?'Despesa atualizada. Pagamentos anteriores preservados.':'Despesa cadastrada.');}
function proPayExpense(r){if(!confirm('Confirmar pagamento de '+formatMoney(r.valor)+' neste mês?'))return;const meio=prompt('Forma de pagamento: Pix, Dinheiro, Cartão ou Outro','Pix');if(!methods.includes(meio))return notice('Pagamento cancelado ou inválido.');action(async()=>{await runTransaction(db,async tx=>{const dia=todayBR(),ref=doc(db,'fidelidade_financeiro','fixa-'+r.id+'-'+dia.slice(0,7)),ps=await tx.get(proRef()),s=await tx.get(ref),d=ps.exists()?ps.data():{},expense=proList('despesas',d).find(x=>x.id===r.id);if(!expense||expense.valor!==r.valor||!proEnabled('despesas',d)||(s.exists()&&!s.data().estornado))throw Error('Despesa indisponível ou já paga neste mês.');tx.set(ref,{tipo:'despesa',descricao:expense.nome,valor:expense.valor,dia,meio,origem:'fixa',estornado:false,criadoEm:serverTimestamp()});});notice('Pagamento registrado.');});}
let localBackupPassword='',localBackupBusy=false,localBackupEpoch=0,localBackupDay='',localBackupLastTry=0;
function localBackupStatus(msg){if($('localBackupStatus'))$('localBackupStatus').textContent=msg;}
function stopLocalBackup(){localBackupEpoch++;localBackupPassword='';localBackupDay='';localBackupLastTry=0;if($('localBackupPassword'))$('localBackupPassword').value='';if($('localBackupFile'))$('localBackupFile').value='';localBackupStatus('Desativado nesta sessão.');}
async function maybeLocalBackup(force=false){
 if(!localBackupPassword||localBackupBusy||!operationalAdmin()||!proReady||!proEnabled('backup'))return;
 const day=todayBR();if(!force&&(localBackupDay===day||Date.now()-localBackupLastTry<3600000))return;
 const epoch=localBackupEpoch,password=localBackupPassword;localBackupBusy=true;localBackupLastTry=Date.now();
 try{
  localBackupStatus('Conferindo cópia local…');const copies=await listLocalBackups();if(epoch!==localBackupEpoch||!operationalAdmin())return;
  if(copies.length){await decryptBackup(copies[0].payload,password);if(epoch!==localBackupEpoch||!operationalAdmin())return;}
  if(copies[0]?.day===day&&!force){localBackupDay=day;localBackupStatus('Cópia de hoje protegida. Ativo nesta sessão.');return;}
  localBackupStatus('Lendo dados e criptografando…');const data=await collectBackup();if(epoch!==localBackupEpoch||!operationalAdmin())return;
  const payload=await encryptBackup(data,password);if(epoch!==localBackupEpoch||!operationalAdmin())return;
  await saveLocalBackup(day,payload);if(epoch!==localBackupEpoch||!operationalAdmin())return;
  localBackupDay=day;localBackupStatus('Cópia local de '+formatDay(day)+' salva e protegida. Baixe para guardar fora do aparelho.');
 }catch(e){if(epoch===localBackupEpoch){localBackupStatus('Cópia não concluída: '+errorMessage(e)+'. Tente novamente usando a senha anterior, se houver.');if(force)localBackupPassword='';}}finally{localBackupBusy=false;}
}
function setupLocalBackup(){
 $('localBackupEnable').onclick=async()=>{if(!operationalAdmin()||localBackupBusy||!proReady)return;const pw=$('localBackupPassword').value;if(pw.length<12)return localBackupStatus('Use uma senha de pelo menos 12 caracteres.');localBackupPassword=pw;$('localBackupPassword').value='';localBackupEpoch++;await maybeLocalBackup(true);};
 $('localBackupStop').onclick=stopLocalBackup;
 $('localBackupDownload').onclick=async()=>{if(!operationalAdmin())return;try{const copies=await listLocalBackups();if(!operationalAdmin())return;if(!copies.length)throw Error('Nenhuma cópia protegida neste aparelho.');proDownload('clube-backup-protegido-'+copies[0].day+'.json',JSON.stringify(copies[0].payload),'application/json');localBackupStatus('Arquivo criptografado preparado para baixar.');}catch(e){localBackupStatus(errorMessage(e));}};
 $('localBackupDecrypt').onclick=async()=>{if(!operationalAdmin())return;const file=$('localBackupFile').files?.[0],password=$('localBackupPassword').value||localBackupPassword;if(!file||file.size>100*1024*1024)return localBackupStatus('Escolha um arquivo JSON de até 100 MB.');if(password.length<12)return localBackupStatus('Informe a senha do arquivo.');try{const data=await decryptBackup(JSON.parse(await file.text()),password);if(!operationalAdmin())return;if(!data||!Array.isArray(data.fidelidade_clientes))throw Error('Conteúdo de backup inválido.');if(!confirm('Baixar a cópia descriptografada? Ela contém dados pessoais e financeiros. Guarde em local privado. Nenhum dado será alterado no sistema.'))return;proDownload('clube-backup-recuperado.json',JSON.stringify(data,null,2),'application/json');localBackupStatus('Cópia conferida e descriptografada; nenhuma gravação no banco.');}catch(e){localBackupStatus(errorMessage(e));}finally{$('localBackupPassword').value='';}};
}
function proDownload(name,content,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([content],{type}));a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function proReadCollection(path){const s=await getDocsFromServer(collection(db,...path));return s.docs.map(x=>({id:x.id,...x.data()}));}
async function collectBackup(){const data={geradoEm:new Date().toISOString(),versao:1};for(const k of ['fidelidade_clientes','fidelidade_cartoes','fidelidade_config','fidelidade_telefones','fidelidade_planos','fidelidade_gestao','fidelidade_financeiro','fidelidade_atendimentos','fidelidade_auditoria','fidelidade_lixeira','fidelidade_pessoal','fidelidade_agenda_arquivo','fidelidade_convites','fidelidade_inscricoes'])data[k]=await proReadCollection([k]);data.historicos={};data.fichas={};for(const c of data.fidelidade_clientes){data.historicos[c.id]=await proReadCollection(['fidelidade_clientes',c.id,'historico']);data.fichas[c.id]=await proReadCollection(['fidelidade_clientes',c.id,'ficha']);}return data;}
async function proBackup(){if(!proEnabled('backup'))throw Error('Backup desativado.');if(!confirm('Baixar dados privados neste dispositivo?'))return;const data=await collectBackup();proDownload('clube-backup-'+todayBR()+'.json',JSON.stringify(data,null,2),'application/json');try{localStorage.setItem('pedro-last-backup',todayBR());}catch{}renderOperationalAlerts();notice('Backup exportado.');}
async function proExportCSV(){if(!proEnabled('backup'))throw Error('Exportação desativada.');const rows=await proReadCollection(['fidelidade_financeiro']),keys=['dia','tipo','descricao','valor','taxa','meio','origem','estornado'],csv=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"';const content=keys.join(';')+'\n'+rows.map(r=>keys.map(k=>csv(k==='valor'||k==='taxa'?proMoney(k==='taxa'?feeAmount(r):r[k]):r[k])).join(';')).join('\n');proDownload('financeiro-'+todayBR()+'.csv','\uFEFF'+content,'text/csv;charset=utf-8');notice('Financeiro exportado.');}


/* Visual premium — indicadores somente de dados reais e navegação por atalhos. */
let stopPremiumFinance=null,premiumDay='',premiumLoaded=false,premiumEpoch=0;
function premiumDate(day,offset){const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);}
function premiumDays(day=todayBR()){return Array.from({length:7},(_,i)=>premiumDate(day,i-6));}
function premiumDailyTotals(rows,days){return days.map(d=>({dia:d,valor:rows.reduce((sum,r)=>sum+(r.dia===d&&r.tipo==='receita'&&!r.estornado&&Number.isSafeInteger(r.valor)&&r.valor>0?r.valor:0),0)}));}
function renderPremiumCounters(){if(!$('premiumActive'))return;const list=clients.filter(c=>!c.excluindo);$('premiumActive').textContent=list.filter(c=>customerActivity(c)==='ativo').length;$('premiumPlans').textContent=list.filter(c=>planStatus(c.plano)==='Ativo').length;$('premiumExpired').textContent=list.filter(c=>planStatus(c.plano)==='Vencido').length;}
function stopPremiumDashboard(){stopOperationalAlerts();premiumEpoch++;stopPremiumFinance?.();stopPremiumFinance=null;premiumDay='';premiumLoaded=false;for(const id of ['premiumRevenue','premiumActive','premiumPlans','premiumExpired'])if($(id))$(id).textContent='—';for(const id of ['monthlyRevenue','monthlyExpenses','monthlyNet'])if($(id))$(id).textContent='—';if($('premiumChart'))$('premiumChart').replaceChildren();if($('premiumChartStatus'))$('premiumChartStatus').textContent='Carregando movimentações…';}
function startPremiumDashboard(){if(!$('premiumChart')||!auth?.currentUser||auth.currentUser.email!==adminEmail||!auth.currentUser.emailVerified||!auth.currentUser.providerData.some(p=>p.providerId==='google.com'))return;stopPremiumFinance?.();const epoch=++premiumEpoch,day=todayBR(),days=premiumDays(day);premiumDay=day;premiumLoaded=false;startOperationalAlerts();$('premiumRevenue').textContent='—';for(const id of ['monthlyRevenue','monthlyExpenses','monthlyNet'])if($(id))$(id).textContent='—';$('premiumChart').replaceChildren();$('premiumChartStatus').textContent='Carregando movimentações…';stopPremiumFinance=onSnapshot(query(collection(db,'fidelidade_financeiro'),where('dia','>=',days[0]<day.slice(0,7)+'-01'?days[0]:day.slice(0,7)+'-01'),where('dia','<=',day),orderBy('dia','asc')),s=>{if(epoch!==premiumEpoch)return;premiumLoaded=true;const rows=s.docs.map(x=>x.data());const result=premiumDailyTotals(rows,days);paintMonthlyCash(rows,day);$('premiumRevenue').textContent=formatMoney(result.at(-1).valor);renderPremiumChart(result);},e=>{if(epoch!==premiumEpoch)return;$('premiumRevenue').textContent='—';$('premiumChartStatus').textContent='Não foi possível carregar. Toque em Atualizar.';});}
function renderPremiumChart(result){const root=$('premiumChart');root.replaceChildren();const max=Math.max(1,...result.map(x=>x.valor));const today=result.at(-1)?.dia;for(const r of result){const item=document.createElement('div');item.className='revenue-column';const value=document.createElement('small');value.className='revenue-value';value.textContent=formatMoney(r.valor);const track=document.createElement('div');track.className='revenue-track';const bar=document.createElement('div');bar.className='revenue-bar'+(r.dia===today?' today':'');bar.style.height=Math.max(2,100*r.valor/max)+'%';track.append(bar);const label=document.createElement('span');label.textContent=new Intl.DateTimeFormat('pt-BR',{weekday:'short',timeZone:'UTC'}).format(new Date(r.dia+'T12:00:00Z')).replace('.','');item.setAttribute('aria-label',formatDay(r.dia)+': '+formatMoney(r.valor));if(r.dia===today)item.className+=' today';item.append(value,track,label);root.append(item);}$('premiumChartStatus').textContent='Total no período: '+formatMoney(result.reduce((n,r)=>n+r.valor,0));}
// Navegação por páginas: somente a área selecionada fica visível, mesmo durante snapshots.
let adminMenuReady=false,adminCurrent='home',adminProReturn='home';
const adminPanelNames={financePanel:'Financeiro',servicesPanel:'Serviços e preços',duePanel:'Vencimentos dos planos',agendaPanel:'Agendamentos',loyaltyPanel:'Clientes e mensagens'};
const adminStaticViews={managementNav:'home',premiumOverview:'overview',adminQuickStats:'overview',operationalAlerts:'alerts',customerRegisterPanel:'customerRegisterPanel',customerListPanel:'customerListPanel',invitePanel:'invitePanel',details:'details',diagnosticsPanel:'diagnosticsPanel',resultsPanel:'resultsPanel',auditPanel:'auditPanel',receiptPanel:'receiptPanel',trashPanel:'trashPanel',personalPanel:'personalPanel',birthdayPanel:'birthdayPanel',promoPanel:'promoPanel'};
function adminScreen(view,title='Menu principal',active='navDashboard'){
 if(!adminMenuReady)return;
 adminCurrent=view;
 for(const [id,page] of Object.entries(adminStaticViews)){const el=$(id);if(el)el.dataset.adminOff=String(page!==view);}
 $('adminPageTitle').textContent=title;$('adminBack').hidden=view==='home';
 for(const id of ['navDashboard','navVisit','navClients','navAgenda','navManagement']){
  const el=$(id);if(!el)continue;const on=id===active;el.classList.toggle('active',on);if(on)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
 }
 $('admin').scrollIntoView({behavior:'smooth',block:'start'});
}
function adminGoHome(){
 closeManagement();$('plansPanel').hidden=true;$('settings').hidden=true;clearProMulti();adminProReturn='home';adminScreen('home');
}
function adminOpenStatic(id,title,active=''){
 closeManagement();$('plansPanel').hidden=id!=='plansPanel';$('settings').hidden=id!=='settings';
 if(id==='plansPanel')editPlan();if(id==='settings')loadSettings();
 adminScreen(id,title,active);
}
function setupPremiumAdmin(){
 const nav=$('managementNav'),overview=$('premiumOverview');if(!nav||!overview)return;
 if($('operationalAlerts'))overview.after($('operationalAlerts'));setupDiagnostics();setupFinancialTools();setupExtraTools();
 nav.replaceChildren();nav.className='admin-menu';
 const groups=[
  ['Atendimento e clientes',[
   ['Novo atendimento','✂',()=>proOpen('atendimento')],['Clientes e fichas','♙',()=>adminOpenStatic('customerListPanel','Clientes','navClients')],
   ['Cadastrar cliente','＋',()=>adminOpenStatic('customerRegisterPanel','Novo cliente')],['Cartões e QR Code','▦',()=>adminOpenStatic('invitePanel','Cartões e autocadastro')],
   ['Agenda','◷',()=>openManagement('agendaPanel')],['Fila de espera','≡',()=>proOpen('fila')],['Lixeira de clientes','↶',()=>{adminOpenStatic('trashPanel','Lixeira de clientes');renderTrash();}]]],
  ['Financeiro e serviços',[
   ['Financeiro','R$',()=>openManagement('financePanel')],['Serviços e preços','✂',()=>openManagement('servicesPanel')],
   ['Planos mensais','▤',()=>adminOpenStatic('plansPanel','Planos mensais')],['Vencimentos','◷',()=>openManagement('duePanel')],
   ['Fechamento e metas','▥',()=>proOpen('caixa')],['Resultados e metas','↗',()=>{adminOpenStatic('resultsPanel','Resultados e metas');loadResults();}],['Despesas fixas','−',()=>proOpen('despesas')],['Finanças pessoais','R$',()=>{adminOpenStatic('personalPanel','Finanças pessoais');loadPersonal();}],['Estoque e vendas','▣',()=>proOpen('estoque')]]],
  ['Relacionamento e fidelidade',[
   ['Mensagens e lembretes','✉',()=>openManagement('loyaltyPanel')],['Cupons e indicações','%',()=>proOpen('cupons')],['Avaliações','★',()=>proOpen('ficha')],['Aniversariantes','★',()=>{adminOpenStatic('birthdayPanel','Aniversariantes');renderBirthdays();}],['Promoções programadas','%',()=>{adminOpenStatic('promoPanel','Promoções programadas');loadPromo();}]]],
  ['Controle do sistema',[
   ['Visão geral','▥',()=>adminOpenStatic('overview','Visão geral')],['Pendências e avisos','!',()=>adminOpenStatic('alerts','Pendências e avisos')],
   ['Relatórios e ranking','▤',()=>proOpen('relatorios')],['Configurações do clube','⚙',()=>adminOpenStatic('settings','Configurações do clube')],
   ['Ativar funções','☷',()=>proOpen('config')],['Buscar erros e falhas','✓',()=>adminOpenStatic('diagnosticsPanel','Diagnóstico dos sistemas')],['Histórico de alterações','≡',()=>{adminOpenStatic('auditPanel','Histórico de alterações');loadFinanceAudit();}],['Backup e exportação','↓',()=>proOpen('backup')]]]
 ];
 for(const [title,entries] of groups){
  const section=document.createElement('section');section.className='admin-menu-group';const heading=document.createElement('h2');heading.textContent=title;const grid=document.createElement('div');grid.className='admin-menu-grid';
  for(const [label,symbol,fn] of entries){const b=actionButton('',fn);b.className='admin-menu-button';const icon=document.createElement('span');icon.className='admin-menu-icon';icon.textContent=symbol;icon.setAttribute('aria-hidden','true');const name=document.createElement('span');name.textContent=label;b.append(icon,name);b.setAttribute('aria-label',label);grid.append(b);}
  section.append(heading,grid);nav.append(section);
 }
 if($('proOpen'))$('proOpen').hidden=true;
 for(const id of ['togglePlans','toggleSettings'])$(id).hidden=true;
 $('adminBack').onclick=()=>{if(adminCurrent==='details')$('closeDetail').click();else if(adminCurrent==='proPanel'&&adminProReturn==='details')$('proClose').click();else adminGoHome();};
 $('premiumVisit').onclick=()=>proOpen('atendimento');$('premiumRefresh').onclick=startPremiumDashboard;setupOperationalAlerts();
 $('navDashboard').onclick=adminGoHome;$('navVisit').onclick=()=>proOpen('atendimento');$('navClients').onclick=()=>adminOpenStatic('customerListPanel','Clientes','navClients');$('navAgenda').onclick=()=>openManagement('agendaPanel');$('navManagement').onclick=()=>openManagement('financePanel');
 adminMenuReady=true;document.body.classList.add('premium-admin');adminScreen('home');
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&auth?.currentUser&&!$('admin').hidden&&premiumDay!==todayBR())startPremiumDashboard();});
}
// Gestão financeira: taxas efetivamente informadas, comparação de períodos, trilha e comprovante.
function writeFinanceAudit(tx,entryId,tipo,antes,depois,row){
 tx.set(doc(db,'fidelidade_auditoria',cardToken()),{tipo,entradaId:entryId,antes,depois,descricao:String(row.descricao||'Lançamento').slice(0,300),dia:row.dia||todayBR(),data:serverTimestamp()});
}
async function saveFinanceFee(entry,value){
 if(!Number.isSafeInteger(value)||value<0||value>entry.valor)throw Error('A taxa deve estar entre zero e o valor recebido.');
 await runTransaction(db,async tx=>{const ref=doc(db,'fidelidade_financeiro',entry.id),snap=await tx.get(ref);if(!snap.exists())throw Error('Lançamento não encontrado.');const old=snap.data();if(old.estornado||old.tipo!=='receita'||old.meio==='Dinheiro'||old.valor!==entry.valor||feeAmount(old)!==feeAmount(entry)||value>old.valor-paymentPart(old,'Dinheiro'))throw Error('Lançamento alterado ou taxa maior que a parte paga fora do dinheiro. Atualize e confira.');if(value===feeAmount(old))return;tx.update(ref,{taxa:value,taxaAtualizadaEm:serverTimestamp()});writeFinanceAudit(tx,entry.id,'taxa',feeAmount(old),value,old);});
}
function editFinanceFee(entry){
 if(busy)return;const raw=prompt('Taxa efetivamente cobrada neste pagamento (R$). Não lance a mesma taxa como despesa separada.',proMoney(feeAmount(entry)));if(raw===null)return;
 let value;try{value=parseMoneyBR(raw);}catch(e){return notice(errorMessage(e));}if(!confirm('Registrar taxa de '+formatMoney(value)+'?'))return;
 return action(async()=>{await saveFinanceFee(entry,value);notice('Taxa atualizada. O saldo já desconta este valor.');});
}
function financialPeriods(day,kind){
 if(!validDay(day)||!['dia','semana','mes','ano'].includes(kind))throw Error('Escolha uma data e um período válidos.');
 const shift=(d,n)=>premiumDate(d,n),d=new Date(day+'T12:00:00Z'),month=day.slice(0,7),year=day.slice(0,4);
 if(kind==='dia')return {start:day,end:day,prevStart:shift(day,-1),prevEnd:shift(day,-1)};
 if(kind==='semana')return {start:shift(day,-6),end:day,prevStart:shift(day,-13),prevEnd:shift(day,-7)};
 const start=kind==='mes'?month+'-01':year+'-01-01',prev=kind==='mes'?new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-1,1)):new Date(Date.UTC(d.getUTCFullYear()-1,0,1)),prevStart=prev.toISOString().slice(0,10),prevLimit=shift(start,-1),days=Math.round((Date.parse(day)-Date.parse(start))/86400000),prevEnd=shift(prevStart,days);
 return {start,end:day,prevStart,prevEnd:prevEnd>prevLimit?prevLimit:prevEnd};
}
function goalProjection(goal,revenue,ticket){
 const remaining=Math.max(0,goal-revenue);return {remaining,visits:ticket>0?Math.ceil(remaining/ticket):null};
}
let resultsEpoch=0,auditEpoch=0,receiptEpoch=0,receiptCurrent=null,resultsMonthRevenue=null;
function resetFinancialTools(){resultsEpoch++;auditEpoch++;receiptEpoch++;receiptCurrent=null;resultsMonthRevenue=null;for(const id of ['resultsSummary','financeAuditList'])$(id)?.replaceChildren();if($('receiptText'))$('receiptText').textContent='';if($('receiptCopy'))$('receiptCopy').disabled=true;if($('receiptWhatsApp'))$('receiptWhatsApp').disabled=true;if($('goalProjection'))$('goalProjection').textContent='';}
// Registros arquivados continuam privados; o telefone permanece reservado.
async function archiveClient(id,token){
 if(!validToken(token))throw Error('Cartão inválido.');
 return runTransaction(db,async tx=>{
  const r=doc(db,'fidelidade_clientes',id),card=doc(db,'fidelidade_cartoes',token),trash=doc(db,'fidelidade_lixeira',id);
  const cs=await tx.get(r),ps=await tx.get(card),ts=await tx.get(trash);
  if(!cs.exists()||cs.data().token!==token||cs.data().excluindo||cs.data().arquivado||!ps.exists()||ps.data().cadastroPendente||ts.exists())throw Error('Cliente indisponível ou já arquivado.');
  const c=cs.data(),phone=normalizePhone(c.telefone),pr=doc(db,'fidelidade_telefones',phone),p=await tx.get(pr);
  const legacy=id===phone?null:await tx.get(doc(db,'fidelidade_clientes',phone));
  if(p.exists()&&p.data().cliente!==id||legacy?.exists())throw Error('Telefone associado a outro cadastro.');
  tx.set(trash,{cliente:id,token,telefone:phone,cartao:ps.data(),arquivadoEm:serverTimestamp()});
  tx.update(r,{arquivado:true,excluindo:true,arquivadoEm:serverTimestamp()});tx.delete(card);
  if(!p.exists())tx.set(pr,{cliente:id});
 });
}
async function restoreClient(id,token){
 if(!validToken(token))throw Error('Cartão inválido.');
 return runTransaction(db,async tx=>{
  const r=doc(db,'fidelidade_clientes',id),card=doc(db,'fidelidade_cartoes',token),trash=doc(db,'fidelidade_lixeira',id);
  const cs=await tx.get(r),ps=await tx.get(card),ts=await tx.get(trash);
  if(!cs.exists()||!cs.data().arquivado||!cs.data().excluindo||cs.data().token!==token||ps.exists()||!ts.exists())throw Error('Não foi possível recuperar este cartão.');
  const c=cs.data(),t=ts.data(),phone=normalizePhone(c.telefone),pr=doc(db,'fidelidade_telefones',phone),p=await tx.get(pr);
  const legacy=id===phone?null:await tx.get(doc(db,'fidelidade_clientes',phone));
  if(t.cliente!==id||t.token!==token||t.telefone!==phone||!t.cartao||p.exists()&&p.data().cliente!==id||legacy?.exists())throw Error('Conflito de cadastro. Nenhum dado alterado.');
  tx.set(card,t.cartao);tx.update(r,{arquivado:false,excluindo:false,restauradoEm:serverTimestamp()});tx.delete(trash);
  if(!p.exists())tx.set(pr,{cliente:id});
 });
}
function renderTrash(){
 const root=$('trashList');if(!root)return;root.replaceChildren();
 if(!clientsReady)return empty(root,'Aguardando clientes…');
 const rows=clients.filter(c=>c.arquivado===true);
 if(!rows.length)return empty(root,'Nenhum cliente na lixeira.');
 for(const c of rows)proRow(root,c.nome,c.telefone,[['Restaurar',()=>{if(!operationalAdmin()||!confirm('Restaurar '+c.nome+' e reativar seu cartão?'))return;return action(async()=>{await restoreClient(c.id,c.token);notice('Cliente restaurado.');});}]]);
}
function personalTotals(rows){
 const t={receitas:0,retiradas:0,despesas:0,saldo:0};
 for(const r of rows){if(r.cancelado||!Number.isSafeInteger(r.valor)||r.valor<=0)continue;if(r.tipo==='receita')t.receitas+=r.valor;else if(r.tipo==='retirada')t.retiradas+=r.valor;else if(r.tipo==='despesa')t.despesas+=r.valor;}
 t.saldo=t.receitas+t.retiradas-t.despesas;return t;
}
function validatePersonal(r){
 const descricao=String(r.descricao||'').trim();
 if(!['receita','despesa','retirada'].includes(r.tipo)||!descricao||descricao.length>120||!Number.isSafeInteger(r.valor)||r.valor<=0||r.valor>99999999||!validDay(r.dia)||r.dia>todayBR())throw Error('Informe descrição, valor positivo e data até hoje.');
 return {tipo:r.tipo,descricao,valor:r.valor,dia:r.dia};
}
async function savePersonal(r){
 const entry=validatePersonal(r),id=cardToken();
 await setDoc(doc(db,'fidelidade_pessoal',id),{...entry,cancelado:false,criadoEm:serverTimestamp()});return id;
}
async function changePersonal(id,old,valor,cancelado=false){
 return runTransaction(db,async tx=>{const r=doc(db,'fidelidade_pessoal',id),s=await tx.get(r);if(!s.exists()||s.data().cancelado||s.data().valor!==old)throw Error('Registro alterado. Atualize a lista.');const v=validatePersonal({...s.data(),valor});tx.update(r,{valor:v.valor,cancelado,alteradoEm:serverTimestamp()});});
}
let personalEpoch=0;
async function loadPersonal(){
 if(!operationalAdmin()||!$('personalMonth'))return;
 const epoch=++personalEpoch,month=$('personalMonth').value,root=$('personalList');root.replaceChildren();$('personalSummary').textContent='';$('personalStatus').textContent='Carregando…';
 try{
  if(!/^\d{4}-\d{2}$/.test(month)||!validDay(month+'-01'))throw Error('Selecione um mês válido.');
  const s=await getDocsFromServer(query(collection(db,'fidelidade_pessoal'),where('dia','>=',month+'-01'),where('dia','<=',month+'-31'),limit(1001)));
  if(epoch!==personalEpoch||!operationalAdmin())return;
  if(s.docs.length>1000)throw Error('Mais de 1.000 registros neste mês.');
  const rows=s.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>b.dia.localeCompare(a.dia)),t=personalTotals(rows);
  $('personalSummary').textContent='Entradas: '+formatMoney(t.receitas)+' · Retiradas: '+formatMoney(t.retiradas)+' · Despesas: '+formatMoney(t.despesas)+' · Saldo: '+formatMoney(t.saldo);
  $('personalStatus').textContent='';if(!rows.length)empty(root,'Nenhum lançamento.');
  for(const r of rows)proRow(root,r.descricao,(r.cancelado?'Cancelado · ':'')+formatDay(r.dia)+' · '+r.tipo+' · '+formatMoney(r.valor),r.cancelado?[]:[['Editar valor',()=>{const value=prompt('Novo valor (R$)',(r.valor/100).toFixed(2).replace('.',','));if(value===null)return;return action(async()=>{await changePersonal(r.id,r.valor,parseMoneyBR(value));await loadPersonal();notice('Valor atualizado.');});}],['Cancelar',()=>{if(!confirm('Cancelar este lançamento pessoal?'))return;return action(async()=>{await changePersonal(r.id,r.valor,r.valor,true);await loadPersonal();notice('Lançamento cancelado.');});}]]);
 }catch(e){if(epoch===personalEpoch)$('personalStatus').textContent=errorMessage(e);}
}
function birthdayRows(list,month){return list.filter(c=>!c.excluindo&&/^\d{2}-\d{2}$/.test(c.aniversario||'')&&c.aniversario.slice(0,2)===month).sort((a,b)=>a.aniversario.localeCompare(b.aniversario));}
function renderBirthdays(){
 const root=$('birthdayList');if(!root)return;root.replaceChildren();
 if(!clientsReady)return empty(root,'Aguardando clientes…');
 const rows=birthdayRows(clients,$('birthdayMonth').value||todayBR().slice(5,7));
 if(!rows.length)return empty(root,'Nenhum aniversariante neste mês.');
 for(const c of rows)proRow(root,c.nome,displayBirthday(c.aniversario)+(c.consentimentoWhatsApp?' · WhatsApp autorizado':' · Sem autorização'),c.consentimentoWhatsApp?[['Preparar mensagem',()=>{const current=clients.find(x=>x.id===c.id);if(!operationalAdmin()||!current||current.excluindo||!current.consentimentoWhatsApp||!messageReady)return notice('Mensagem indisponível ou sem autorização.');window.open('https://wa.me/55'+normalizePhone(current.telefone)+'?text='+encodeURIComponent(renderTemplate(reminderPrefs.templates.aniversario,messageVariables(current))),'_blank','noopener,noreferrer');}]]:[]);
}
function parsePromo(raw={}){
 raw=raw||{};const titulo=typeof raw.titulo==='string'?raw.titulo.trim().slice(0,80):'',texto=typeof raw.texto==='string'?raw.texto.trim().slice(0,250):'';
 const inicio=validDay(raw.inicio)?raw.inicio:'',fim=validDay(raw.fim)?raw.fim:'';
 return {ativa:raw.ativa===true&&!!titulo&&!!texto&&!!inicio&&!!fim&&inicio<=fim,titulo,texto,inicio,fim};
}
function activePromo(p,day=todayBR()){return !!(p?.ativa&&p.inicio<=day&&day<=p.fim);}
function loadPromo(){
 if(!$('promoTitle'))return;const p=parsePromo(publicCatalog.promocao);$('promoEnabled').checked=p.ativa;$('promoTitle').value=p.titulo;$('promoText').value=p.texto;$('promoStart').value=p.inicio||todayBR();$('promoEnd').value=p.fim||todayBR();
}
function renderPromoPublic(){
 if(!$('storefront'))return;
 let panel=$('publicPromo');if(!panel){panel=document.createElement('section');panel.id='publicPromo';panel.className='panel promo-public';$('storefront').before(panel);}
 panel.replaceChildren();const p=publicCatalog.promocao;panel.hidden=!activePromo(p);
 if(!panel.hidden){const title=document.createElement('h2'),desc=document.createElement('p');title.textContent=p.titulo;desc.textContent=p.texto;panel.append(title,desc);}
}
function resetExtraTools(){
 personalEpoch++;for(const id of ['personalList','trashList','birthdayList'])$(id)?.replaceChildren();
 for(const id of ['personalSummary','personalStatus'])if($(id))$(id).textContent='';
 for(const id of ['personalForm','promoForm'])$(id)?.reset();if($('personalMonth')){$('personalMonth').value=todayBR().slice(0,7);$('personalDay').value=todayBR();$('personalDay').max=todayBR();$('birthdayMonth').value=todayBR().slice(5,7);}
}
function setupExtraTools(){
 if($('trashPanel'))return;
 const wrap=document.createElement('div');wrap.innerHTML='<section class="panel" id="trashPanel"><h2>Lixeira de clientes</h2><p class="muted">Recupere clientes arquivados, incluindo histórico e cartão. O link fica indisponível enquanto estiver na lixeira.</p><div id="trashList"></div></section><section class="panel" id="personalPanel"><h2>Finanças pessoais</h2><p class="muted">Controle pessoal separado do caixa profissional. Retiradas aqui são apenas registros pessoais; lance a saída no caixa da empresa se necessário.</p><label>Mês<input id="personalMonth" type="month"></label><button id="personalRefresh" type="button" class="secondary">Atualizar</button><p id="personalSummary"></p><form id="personalForm"><label>Tipo<select id="personalKind"><option value="despesa">Despesa</option><option value="receita">Entrada pessoal</option><option value="retirada">Retirada da barbearia</option></select></label><label>Descrição<input id="personalDescription" maxlength="120" required></label><label>Valor (R$)<input id="personalAmount" inputmode="decimal" required></label><label>Data<input id="personalDay" type="date" required></label><button class="primary" type="submit">Registrar</button></form><p id="personalStatus" role="status"></p><div id="personalList"></div></section><section class="panel" id="birthdayPanel"><h2>Aniversariantes</h2><label>Mês<select id="birthdayMonth">'+Array.from({length:12},(_,i)=>'<option value="'+String(i+1).padStart(2,'0')+'">'+new Intl.DateTimeFormat('pt-BR',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2000,i,1)))+'</option>').join('')+'</select></label><div id="birthdayList"></div></section><section class="panel" id="promoPanel"><h2>Promoção programada</h2><p class="muted">Exibe um anúncio na página do cliente durante as datas escolhidas. Não altera os preços nem envia mensagens.</p><form id="promoForm"><label><input id="promoEnabled" type="checkbox"> Publicar nas datas programadas</label><label>Título<input id="promoTitle" maxlength="80"></label><label>Texto<textarea id="promoText" maxlength="250"></textarea></label><label>Início<input type="date" id="promoStart"></label><label>Fim<input type="date" id="promoEnd"></label><button class="primary" type="submit">Salvar promoção</button></form></section>';
 $('managementNav').after(wrap);
 $('personalMonth').value=todayBR().slice(0,7);$('personalDay').value=todayBR();$('personalDay').max=todayBR();$('birthdayMonth').value=todayBR().slice(5,7);
 $('personalRefresh').onclick=$('personalMonth').onchange=loadPersonal;$('birthdayMonth').onchange=renderBirthdays;
 $('personalForm').onsubmit=e=>{e.preventDefault();return action(async()=>{if(!operationalAdmin())throw Error('Acesso indisponível.');const dia=$('personalDay').value;await savePersonal({tipo:$('personalKind').value,descricao:$('personalDescription').value,valor:parseMoneyBR($('personalAmount').value),dia});$('personalDescription').value=$('personalAmount').value='';$('personalMonth').value=dia.slice(0,7);await loadPersonal();notice('Lançamento pessoal salvo.');});};
 $('promoForm').onsubmit=e=>{e.preventDefault();return action(async()=>{if(!operationalAdmin()||!configReady)throw Error('Aguarde a conexão.');const raw={ativa:$('promoEnabled').checked,titulo:$('promoTitle').value,texto:$('promoText').value,inicio:$('promoStart').value,fim:$('promoEnd').value},p=parsePromo(raw);if(raw.ativa&&!p.ativa)throw Error('Preencha título, texto e datas válidas.');await setDoc(catalogRef(),{promocaoProgramada:p},{merge:true});notice('Promoção salva.');});};
}
function setupFinancialTools(){
 if($('resultsPanel'))return;
 const wrap=document.createElement('div');
 wrap.innerHTML='<section id="resultsPanel" class="panel"><h2>Resultado financeiro</h2><label>Período<select id="resultsPeriod"><option value="dia">Dia</option><option value="semana">Últimos 7 dias</option><option value="mes">Mês até a data</option><option value="ano">Ano até a data</option></select></label><label>Data de referência<input id="resultsDay" type="date"></label><button type="button" class="primary" id="resultsRefresh">Comparar períodos</button><p id="resultsStatus" role="status" class="muted"></p><div id="resultsSummary"></div><p class="muted">Resultado de caixa: receitas menos despesas pagas e taxas informadas. Não é lucro contábil; registre todos os custos, inclusive aluguel da cadeira, materiais e impostos, sem duplicar taxas.</p><h3>Simulador de meta mensal</h3><label>Valor médio por atendimento (R$)<input id="goalTicket" inputmode="decimal" placeholder="45,00"></label><p id="goalProjection" aria-live="polite"></p><button type="button" id="resultsEditGoals" class="secondary">Editar metas diárias e mensais</button></section><section id="auditPanel" class="panel"><h2>Alterações financeiras</h2><p class="muted">Últimas 100 correções de valor, taxas e estornos registrados após esta atualização. Histórico apenas para consulta.</p><button type="button" class="secondary" id="financeAuditRefresh">Atualizar histórico</button><div id="financeAuditList"></div></section><section id="receiptPanel" class="panel"><h2>Comprovante digital</h2><p class="muted">Comprovante simples de atendimento pago, não é nota fiscal. Confira antes de compartilhar.</p><pre id="receiptText" class="receipt-preview"></pre><div class="actions"><button id="receiptCopy" type="button" class="secondary" disabled>Copiar comprovante</button><button id="receiptWhatsApp" type="button" class="primary" disabled>Enviar pelo WhatsApp</button></div><p id="receiptStatus" role="status" class="muted"></p></section>';
 // Mover cada seção para a raiz ADM mantém a navegação e o estado separados.
 $('managementNav').after(wrap);$('resultsDay').value=todayBR();$('resultsDay').max=todayBR();$('resultsPeriod').value='mes';$('goalTicket').value='';
 $('resultsRefresh').onclick=loadResults;$('resultsPeriod').onchange=$('resultsDay').onchange=loadResults;$('goalTicket').oninput=paintGoalProjection;$('resultsEditGoals').onclick=()=>proOpen('caixa');$('financeAuditRefresh').onclick=loadFinanceAudit;
 $('receiptCopy').onclick=async()=>{if(!receiptCurrent||!operationalAdmin())return;try{await navigator.clipboard.writeText(receiptCurrent.text);notice('Comprovante copiado.');}catch{prompt('Copie o comprovante:',receiptCurrent.text);}};
 $('receiptWhatsApp').onclick=()=>{if(!receiptCurrent||!operationalAdmin())return;window.open('https://wa.me/55'+receiptCurrent.phone+'?text='+encodeURIComponent(receiptCurrent.text),'_blank','noopener,noreferrer');};
}
async function readFinancePeriod(start,end){
 const snap=await getDocsFromServer(query(collection(db,'fidelidade_financeiro'),where('dia','>=',start),where('dia','<=',end),limit(5001)));if(snap.docs.length>5000)throw Error('Mais de 5.000 lançamentos neste intervalo. Selecione um período menor para conferir sem truncar os valores.');
 return snap.docs.map(d=>d.data());
}
function paintGoalProjection(){
 if(!$('goalProjection')||resultsMonthRevenue===null)return;
 const goal=proData.metas?.mensal;if(!Number.isSafeInteger(goal)||goal<=0){$('goalProjection').textContent='Defina sua meta mensal em Editar metas.';return;}
 let ticket=0;try{ticket=parseMoneyBR($('goalTicket').value);}catch{}
 const p=goalProjection(goal,resultsMonthRevenue,ticket);$('goalProjection').textContent='Meta: '+formatMoney(goal)+' · Faturamento do mês atual: '+formatMoney(resultsMonthRevenue)+' · Faltam '+formatMoney(p.remaining)+(p.visits===null?' · Informe o valor médio do atendimento.':' · '+p.visits+' atendimento(s) estimados.');
}
async function loadResults(){
 const epoch=++resultsEpoch,root=$('resultsSummary'),status=$('resultsStatus');root.replaceChildren();resultsMonthRevenue=null;$('goalProjection').textContent='';status.textContent='Consultando o caixa…';
 try{
  const day=$('resultsDay').value,kind=$('resultsPeriod').value,today=todayBR();if(day>today)throw Error('Selecione uma data até hoje.');
  const p=financialPeriods(day,kind),monthStart=today.slice(0,7)+'-01';
  const [current,past,month]=await Promise.all([readFinancePeriod(p.start,p.end),readFinancePeriod(p.prevStart,p.prevEnd),p.start===monthStart&&p.end===today?Promise.resolve(null):readFinancePeriod(monthStart,today)]);
  if(epoch!==resultsEpoch||!operationalAdmin())return;
  const a=financeTotals(current),b=financeTotals(past);resultsMonthRevenue=financeTotals(month??current).entrada;
  for(const [name,value,previous] of [['Receitas',a.entrada,b.entrada],['Despesas registradas',a.saida,b.saida],['Taxas',a.taxas,b.taxas],['Saldo após custos registrados',a.saldo,b.saldo]]){
   const card=document.createElement('div');card.className='result-line';const label=document.createElement('strong');label.textContent=name;const now=document.createElement('div');now.textContent=formatMoney(value);now.className=value<0?'negative':'positive';const comparison=document.createElement('small');const delta=value-previous;comparison.textContent='Anterior: '+formatMoney(previous)+' · Variação '+(delta>0?'+':'')+formatMoney(delta);card.append(label,now,comparison);root.append(card);
  }
  status.textContent=formatDay(p.start)+' a '+formatDay(p.end)+' · Comparado a '+formatDay(p.prevStart)+' a '+formatDay(p.prevEnd);
  if(!$('goalTicket').value){const s=services.find(s=>s.ativo&&s.id==='corte');if(s&&s.preco>0)$('goalTicket').value=proMoney(s.preco);}
  paintGoalProjection();
 }catch(e){if(epoch===resultsEpoch){status.textContent=errorMessage(e);root.replaceChildren();}}
}
async function loadFinanceAudit(){
 const epoch=++auditEpoch,root=$('financeAuditList');root.replaceChildren();empty(root,'Carregando histórico…');
 try{const snap=await getDocsFromServer(query(collection(db,'fidelidade_auditoria'),orderBy('data','desc'),limit(100)));if(epoch!==auditEpoch||!operationalAdmin())return;root.replaceChildren();if(!snap.docs.length)return empty(root,'Nenhuma alteração registrada ainda.');
 for(const doc of snap.docs){const a=doc.data(),raw=a.data?.toMillis?.()??a.data;const date=Number.isFinite(raw)?dateFormat.format(raw):'Data indisponível';proRow(root,({valor:'Correção de valor',taxa:'Correção de taxa',estorno:'Estorno'})[a.tipo]||'Alteração',a.descricao+' · '+formatMoney(a.antes)+' → '+formatMoney(a.depois)+' · '+date);}
 }catch(e){if(epoch===auditEpoch){root.replaceChildren();empty(root,errorMessage(e));}}
}
async function readReceipt(visitId,owner){
 if(!validToken(visitId))throw Error('Atendimento inválido.');
 return runTransaction(db,async tx=>{const visit=await tx.get(doc(db,'fidelidade_atendimentos',visitId)),ledger=await tx.get(doc(db,'fidelidade_financeiro','atendimento-'+visitId));if(!visit.exists()||!ledger.exists())throw Error('Pagamento não registrado no caixa.');
 const v=visit.data(),f=ledger.data();if(v.modo!=='avulso'||f.estornado||f.tipo!=='receita'||f.atendimentoId!==visitId||v.valor!==f.valor||!Number.isSafeInteger(f.valor)||f.valor<=0||owner&&v.cliente!==owner||!validDay(v.dia))throw Error('Comprovante indisponível para este atendimento.');
 const client=await tx.get(doc(db,'fidelidade_clientes',v.cliente));if(!client.exists()||client.data().excluindo)throw Error('Cliente indisponível.');
 const c=client.data(),phone=/^\d{10,11}$/.test(c.telefone||'')?c.telefone:'';
 const text=[config.nome,'COMPROVANTE DE ATENDIMENTO PAGO','Cliente: '+c.nome,'Data: '+formatDay(v.dia),'Serviços: '+v.servico,'Valor recebido: '+formatMoney(f.valor),'Pagamento: '+rowPaymentLabel(f),'Referência: '+visitId,'Comprovante simples — não é nota fiscal.'].join('\n');
 return {text,phone,visitId};
 });
}
async function openReceipt(visitId,owner){
 if(!operationalAdmin())return;const epoch=++receiptEpoch;receiptCurrent=null;adminOpenStatic('receiptPanel','Comprovante digital');$('receiptText').textContent='';$('receiptCopy').disabled=true;$('receiptWhatsApp').disabled=true;$('receiptStatus').textContent='Conferindo pagamento…';
 try{const r=await readReceipt(visitId,owner);if(epoch!==receiptEpoch||!operationalAdmin()||adminCurrent!=='receiptPanel')return;receiptCurrent=r;$('receiptText').textContent=r.text;$('receiptCopy').disabled=false;$('receiptWhatsApp').disabled=!r.phone;$('receiptStatus').textContent='Pronto para copiar ou abrir no WhatsApp. Nenhuma mensagem é enviada automaticamente.';}catch(e){if(epoch===receiptEpoch)$('receiptStatus').textContent=errorMessage(e);}
}
// Diagnóstico somente leitura: não dispara mensagens, não cria testes no banco e não altera registros.
let diagnosticEpoch=0,diagnosticBusy=false;
function resetDiagnostics(){diagnosticEpoch++;diagnosticBusy=false;if($('diagnosticList')){$('diagnosticList').replaceChildren();$('diagnosticStatus').textContent='Escolha o sistema que deseja verificar.';for(const id of ['diagnosticBoth','diagnosticAdmin','diagnosticPublic'])$(id).disabled=false;}}
function setupDiagnostics(){
 if($('diagnosticsPanel'))return;
 const panel=document.createElement('section');panel.id='diagnosticsPanel';panel.className='panel';
 panel.innerHTML='<h2>Buscar erros e falhas</h2><p class="muted">Verificação de conexão, páginas, controles e consistência dos dados. Não altera registros nem envia mensagens. A análise do banco usa amostras para limitar leituras.</p><div class="diagnostic-actions"><button class="primary" type="button" id="diagnosticBoth">Verificar os dois sistemas</button><button class="secondary" type="button" id="diagnosticAdmin">Somente administrador</button><button class="secondary" type="button" id="diagnosticPublic">Somente site dos clientes</button></div><p id="diagnosticStatus" role="status" aria-live="polite">Escolha o sistema que deseja verificar.</p><div id="diagnosticList" class="diagnostic-list"></div><p class="muted">Não simula pagamentos, login, envio de WhatsApp ou ações reais dos clientes. Um resultado aprovado não garante ausência de todas as falhas.</p>';
 $('managementNav').after(panel);
 for(const [id,scope] of [['diagnosticBoth','both'],['diagnosticAdmin','admin'],['diagnosticPublic','public']])$(id).onclick=()=>runDiagnostics(scope);
}
function diagnosticDeadline(fn,ms=12000){
 return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Tempo de resposta excedido.')),ms);Promise.resolve().then(fn).then(v=>{clearTimeout(timer);resolve(v);},e=>{clearTimeout(timer);reject(e);});});
}
async function diagnosticFetch(path,kind){
 const url=new URL(path,location.origin);url.searchParams.set('_diagnostico',String(Date.now())+'-'+Math.random().toString(36).slice(2));
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
 try{const res=await fetch(url.href,{cache:'no-store',credentials:'same-origin',signal:controller.signal});if(!res.ok)throw Error('HTTP '+res.status);const type=res.headers.get('content-type')||'';if(kind==='html'&&!type.includes('text/html')||kind==='js'&&!/javascript|ecmascript/.test(type)||kind==='css'&&!type.includes('text/css'))throw Error('Tipo de arquivo incorreto.');return await res.text();}
 finally{clearTimeout(timer);}
}
function diagnosticClientIssues(list){
 const phones=new Set(),tokens=new Set();let invalid=0,duplicates=0;
 for(const c of list.filter(x=>!x.excluindo)){
  if(!validToken(c.token)||!/^\d{10,11}$/.test(c.telefone||'')||typeof c.nome!=='string'||!c.nome.trim()||['carimbos','recompensas','total'].some(k=>!Number.isSafeInteger(c[k])||c[k]<0))invalid++;
  if(phones.has(c.telefone)||tokens.has(c.token))duplicates++;
  phones.add(c.telefone);tokens.add(c.token);
 }
 return {invalid,duplicates};
}
function diagnosticCardIssue(client,card){
 if(!card||card.cadastroPendente===true||card.cadastroEnviado===true&&card.cadastroPendente!==false&&card.carimbos==null)return 'inconsistente';
 if(['telefone','nascimento','aniversario','fichaPro','fotos','pendencias','consentimentoWhatsApp'].some(k=>Object.hasOwn(card,k)))return 'privacidade';
 if(['carimbos','recompensas','total'].some(k=>card[k]!==client[k]))return 'inconsistente';
 return '';
}
const diagnosticResult=(status,detail)=>({status,detail});
async function diagnosticScan(scope,emit,io={}){
 const read=io.read||((...p)=>getDocFromServer(doc(db,...p))),readList=io.list||((name,max,day)=>getDocsFromServer(query(collection(db,name),...(day?[where('dia','==',day)]:[]),limit(max)))),load=io.fetch||diagnosticFetch,bindings=io.bound||((id,prop)=>typeof $(id)?.[prop]==='function'),ready=io.ready||(()=>({config:configReady,clientes:clientsReady,servicos:servicesReady,planos:planReady,agenda:agendaReady,gestao:proReady})),alive=io.alive||(()=>true);
 const all=scope==='both',adm=all||scope==='admin',pub=all||scope==='public',results=[];
 async function check(area,title,fn){
  if(!alive())return;let result;try{result=await diagnosticDeadline(fn);}catch(e){result=diagnosticResult('error',e?.code==='permission-denied'?'Sem permissão de leitura.':e?.message?.startsWith('HTTP ')?e.message:'Não foi possível concluir a verificação. Confira sua conexão.');}if(!alive())return;
  const row={area,title,...result};results.push(row);emit(row);
 }
 let sample=[],cfg=null;
 await check('Geral','Conexão com o banco',async()=>{const snap=await read('fidelidade_config','publico');if(!snap.exists())return diagnosticResult('warn','Configuração pública ainda não gravada; padrões podem estar em uso.');cfg=snap.data();validateExtendedConfig(cfg);return diagnosticResult('ok','Leitura do servidor e configuração pública disponíveis.');});
 if(adm){
  await check('ADM','Página administrativa',async()=>{const html=await load('/admin/','html');return /id="admin"/.test(html)&&/id="login"/.test(html)&&/id="adminPageTitle"/.test(html)?diagnosticResult('ok','Página, login e estrutura do menu encontrados.'):diagnosticResult('error','A página administrativa está incompleta ou desatualizada.');});
  await check('ADM','Controles principais',async()=>{const checks=[['navDashboard','onclick'],['navClients','onclick'],['navVisit','onclick'],['navAgenda','onclick'],['navManagement','onclick'],['register','onsubmit'],['editClient','onsubmit'],['proVisit','onsubmit'],['financeForm','onsubmit'],['showQR','onclick'],['invitePrintAll','onclick'],['inviteDeleteAll','onclick'],['inviteCreateForm','onsubmit'],['configForm','onsubmit']];const missing=checks.filter(([id,prop])=>!bindings(id,prop)).length;return missing?diagnosticResult('error',missing+' controle(s) principal(is) sem ação vinculada.'):diagnosticResult('ok',checks.length+' controles principais com ações vinculadas.');});
  await check('ADM','Carregamento dos módulos',async()=>{const r=ready(),missing=Object.values(r).filter(v=>!v).length;return missing?diagnosticResult('warn',missing+' área(s) ainda não carregaram; aguarde e verifique de novo.'):diagnosticResult('ok','Clientes, preços, planos, agenda e gestão carregados.');});
  await check('ADM','Lançamentos de hoje (até 30)',async()=>{const snap=await readList('fidelidade_financeiro',30,todayBR()),rows=snap.docs.map(d=>d.data());const bad=rows.filter(r=>!['receita','despesa'].includes(r.tipo)||!Number.isSafeInteger(r.valor)||r.valor<0||!validDay(r.dia)).length;return bad?diagnosticResult('error',bad+' lançamento(s) com campos inválidos na amostra.'):diagnosticResult('ok',rows.length+' lançamento(s) conferido(s); nenhum campo inválido na amostra.');});
 }
 if(adm||pub){
  await check('Geral','Cadastro e cartões duplicados (até 100)',async()=>{const snap=await readList('fidelidade_clientes',100);sample=snap.docs.map(d=>d.data()).filter(c=>!c.excluindo);const r=diagnosticClientIssues(sample);return r.invalid||r.duplicates?diagnosticResult('error',r.invalid+' cadastro(s) inválido(s) e '+r.duplicates+' possível(is) duplicidade(s) na amostra.'):diagnosticResult('ok',sample.length+' cadastro(s) verificado(s), sem duplicidade na amostra.');});
 }
 if(pub){
  await check('Cliente','Página pública e cartão digital',async()=>{const html=await load('/','html');return ['home','card','enrollment','heroMember','heroPrices'].every(id=>html.includes('id="'+id+'"'))?diagnosticResult('ok','Vitrine, entrada do clube, cartão e cadastro encontrados.'):diagnosticResult('error','Estrutura da página pública incompleta ou desatualizada.');});
  await check('Cliente','Serviços, planos, contato e agenda',async()=>{if(!cfg)return diagnosticResult('warn','Não foi possível conferir a configuração publicada.');const catalog=parseCatalog(cfg),prefs=publicPrefs(cfg.aparencia);const issues=[];if(prefs.showContact&&!catalog.whatsapp)issues.push('WhatsApp sem número válido');if(catalog.servicos&&Array.isArray(cfg.vitrineServicos)&&catalog.servicos.length!==cfg.vitrineServicos.length)issues.push('serviços inválidos');if(catalog.planos&&Array.isArray(cfg.vitrinePlanos)&&catalog.planos.length!==cfg.vitrinePlanos.length)issues.push('planos inválidos');if(catalog.agenda.ativo&&!catalog.whatsapp)issues.push('agenda sem contato');return issues.length?diagnosticResult('warn',issues.join(' · ')):diagnosticResult('ok','Configuração da vitrine válida; seções desativadas são respeitadas.');});
  await check('Cliente','Sincronização dos cartões (até 10)',async()=>{const list=sample.filter(c=>validToken(c.token)).slice(0,10);if(!list.length)return diagnosticResult('warn','Nenhum cartão disponível na amostra para conferir.');const checks=await Promise.allSettled(list.map(async c=>{const snap=await read('fidelidade_cartoes',c.token);return diagnosticCardIssue(c,snap.exists()?snap.data():null);}));const failed=checks.filter(x=>x.status==='rejected').length,bad=checks.filter(x=>x.status==='fulfilled'&&x.value==='inconsistente').length,priv=checks.filter(x=>x.status==='fulfilled'&&x.value==='privacidade').length;return failed||bad||priv?diagnosticResult('error',bad+' inconsistência(s), '+priv+' alerta(s) de privacidade e '+failed+' leitura(s) não concluída(s).'):diagnosticResult('ok',list.length+' cartão(ões) conferido(s) com cadastro, sem divergências na amostra.');});
 }
 await check('Geral','Arquivos do site e versão',async()=>{const [js,css]=await Promise.all([load('/app.js','js'),load('/style.css','css')]);const signatures=pub?['publicCardForm','heroPrices','publicAgendaForm','enrollmentForm','localQRMatrix']:['proFinishVisit','correctRecordedAmount','setupPremiumAdmin'];return js.includes('function diagnosticScan(')&&signatures.every(k=>js.includes(k))&&css.includes('.diagnostic-list')?diagnosticResult('ok','Código e estilos da versão de diagnóstico disponíveis.'):diagnosticResult('error','Arquivos incompletos ou versão antiga. Atualize a página.');});
 return results;
}
async function runDiagnostics(scope){
 if(diagnosticBusy||!operationalAdmin())return;
 const epoch=++diagnosticEpoch,alive=()=>epoch===diagnosticEpoch&&operationalAdmin();diagnosticBusy=true;$('diagnosticList').replaceChildren();$('diagnosticStatus').textContent='Verificando… aguarde.';
 for(const id of ['diagnosticBoth','diagnosticAdmin','diagnosticPublic'])$(id).disabled=true;
 try{
  const rows=await diagnosticScan(scope,row=>{if(!alive())return;const item=document.createElement('div');item.className='diagnostic-row '+row.status;const title=document.createElement('strong');title.textContent=(row.status==='ok'?'✓ ':row.status==='warn'?'! ':'× ')+row.area+' · '+row.title;const desc=document.createElement('p');desc.textContent=row.detail;item.append(title,desc);$('diagnosticList').append(item);},{alive});
  if(alive()){$('diagnosticStatus').textContent=rows.filter(r=>r.status==='ok').length+' aprovado(s) · '+rows.filter(r=>r.status==='warn').length+' atenção · '+rows.filter(r=>r.status==='error').length+' falha(s). Verificado às '+new Intl.DateTimeFormat('pt-BR',{timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(new Date())+'.';}
 }finally{if(alive()){diagnosticBusy=false;for(const id of ['diagnosticBoth','diagnosticAdmin','diagnosticPublic'])$(id).disabled=false;}}
}
let operationalTimer=null,notifiedAppointments=new Set(),notificationInFlight=false,dailyNotificationInFlight=false,operationalEpoch=0;
function operationalAdmin(){return !!(auth?.currentUser&&auth.currentUser.email===adminEmail&&auth.currentUser.emailVerified&&auth.currentUser.providerData.some(p=>p.providerId==='google.com')&&!$('admin').hidden);}
function operationalStats(list,slots,day=todayBR(),clock=clockBR()){
 const clean=list.filter(c=>!c.excluindo),due=clean.filter(c=>!!dueGroup(c.plano,day,reminderPrefs.diasPlano)).length,reminders=clean.reduce((n,c)=>n+reminderItems(c,day).length,0);
 const upcoming=slots.filter(x=>x.status==='reservado'&&x.dia===day&&timeMinutes(x.hora)>=timeMinutes(clock)).sort((a,b)=>a.hora.localeCompare(b.hora));
 const soon=upcoming.filter(x=>timeMinutes(x.hora)-timeMinutes(clock)<=30);
 return {due,reminders,upcoming,soon};
}
function backupDate(){try{return localStorage.getItem('pedro-last-backup')||'';}catch{return '';}}
function dailyPendingSummary(stats,backupDue){
 const parts=[];if(stats.due>0)parts.push(stats.due+' plano(s) a regularizar');if(stats.reminders>0)parts.push(stats.reminders+' mensagem(ns) pendente(s)');if(backupDue)parts.push('backup recomendado');
 return parts.length?parts.join(' · '):'';
}
async function checkDailyPendingNotification(stats,day,backupDue){
 if(dailyNotificationInFlight||!clientsReady||!configReady||!messageReady||!operationalAdmin()||!notificationPreference()||typeof Notification==='undefined'||Notification.permission!=='granted'||!('serviceWorker' in navigator))return;
 const summary=dailyPendingSummary(stats,backupDue);if(!summary)return;
 try{if(localStorage.getItem('pedro-daily-pending')===day)return;}catch{return;}
 const epoch=operationalEpoch;dailyNotificationInFlight=true;
 try{const reg=await navigator.serviceWorker.getRegistration('/');if(!reg||epoch!==operationalEpoch||!operationalAdmin()||!notificationPreference())return;await reg.showNotification('Pedro Du Corte — pendências',{body:summary+'. Abra o painel para conferir.',icon:'/brand-icon-192.png',tag:'pedro-pendencias-'+day});if(epoch===operationalEpoch)localStorage.setItem('pedro-daily-pending',day);}catch{}finally{dailyNotificationInFlight=false;}
}
function notificationPreference(){try{return localStorage.getItem('pedro-agenda-notify')==='1';}catch{return false;}}
function setOperationalText(id,value){if($(id))$(id).textContent=String(value);}
function paintMonthlyCash(rows,day){const month=day.slice(0,7),t=financeTotals(rows.filter(r=>typeof r.dia==='string'&&r.dia.startsWith(month+'-')&&r.dia<=day));setOperationalText('monthlyRevenue',formatMoney(t.entrada));setOperationalText('monthlyExpenses',formatMoney(t.saida+t.taxas));setOperationalText('monthlyNet',formatMoney(t.saldo));if($('monthlyNet')){$('monthlyNet').classList.toggle('negative',t.saldo<0);$('monthlyNet').classList.toggle('positive',t.saldo>=0);}}
function renderOperationalAlerts(){
 if(!$('operationalAlerts')||!operationalAdmin())return;
 const day=todayBR(),stats=operationalStats(clients,agendaReady?agendaState.horarios:[],day,clockBR());
 setOperationalText('alertsPlans',clientsReady?stats.due:'—');setOperationalText('alertsMessages',clientsReady?stats.reminders:'—');setOperationalText('alertsAgenda',agendaReady?stats.upcoming.length:'—');
 const b=backupDate();setOperationalText('alertsBackup',validDay(b)&&b<=day?'Última exportação neste aparelho: '+formatDay(b)+(b<premiumDate(day,-7)?' · Recomendada nova cópia':''):'Nenhuma exportação registrada neste aparelho.');
 setOperationalText('alertsNotificationState',notificationPreference()&&typeof Notification!=='undefined'&&Notification.permission==='granted'?'Avisos de agenda e pendências ativados neste aparelho enquanto o painel estiver aberto.':'Avisos desativados. Não há notificações com o aplicativo fechado.');
 checkDailyPendingNotification(stats,day,!validDay(b)||b>day||b<premiumDate(day,-7));
}
async function checkAppointmentNotification(){
 if(notificationInFlight||!agendaReady||!operationalAdmin()||!notificationPreference()||typeof Notification==='undefined'||Notification.permission!=='granted'||!('serviceWorker' in navigator))return;
 const epoch=operationalEpoch;const items=operationalStats([],agendaState.horarios).soon.filter(x=>!notifiedAppointments.has(x.id));if(!items.length)return;
 notificationInFlight=true;try{const reg=await navigator.serviceWorker.getRegistration('/');if(!reg||epoch!==operationalEpoch||!operationalAdmin())return;await reg.showNotification('Pedro Du Corte',{body:'Você tem atendimento(s) agendado(s) nos próximos 30 minutos. Confira a agenda.',icon:'/brand-icon-192.png',tag:'pedro-agenda-'+todayBR()});if(epoch===operationalEpoch)for(const x of items)notifiedAppointments.add(x.id);}catch{}finally{notificationInFlight=false;}
}
function startOperationalAlerts(){if(!operationalAdmin())return;if(operationalTimer===null)operationalTimer=setInterval(()=>{if(!operationalAdmin())return;if(premiumDay!==todayBR()){startPremiumDashboard();if(clientsReady)renderClients();}renderOperationalAlerts();checkAppointmentNotification();maybeLocalBackup();},60000);renderOperationalAlerts();}
function stopOperationalAlerts(){operationalEpoch++;if(operationalTimer!==null)clearInterval(operationalTimer);operationalTimer=null;notifiedAppointments.clear();for(const id of ['alertsPlans','alertsMessages','alertsAgenda'])setOperationalText(id,'—');}
function setupOperationalAlerts(){
 if(!$('operationalAlerts'))return;
 $('alertsOpenPlans').onclick=()=>openManagement('duePanel');
 $('alertsOpenMessages').onclick=()=>openManagement('loyaltyPanel');
 $('alertsOpenAgenda').onclick=()=>{$('agendaFilter').value=todayBR();openManagement('agendaPanel');};
 $('alertsOpenBackup').onclick=()=>proOpen('backup');
 $('alertsNotifications').onclick=async()=>{if(!operationalAdmin())return;if(typeof Notification==='undefined'||!('serviceWorker' in navigator)){notice('Este navegador não permite avisos. Abra o ADM no Chrome.');return;}try{if(notificationPreference()){localStorage.removeItem('pedro-agenda-notify');notice('Avisos desativados.');}else{const permission=await Notification.requestPermission();if(!operationalAdmin())return;if(permission==='granted'){localStorage.setItem('pedro-agenda-notify','1');notice('Avisos habilitados enquanto o painel estiver aberto.');checkAppointmentNotification();}else notice('O navegador não autorizou os avisos.');}renderOperationalAlerts();}catch{notice('Não foi possível ativar os avisos neste aparelho.');}};
}
function setupPremiumCustomer(){
 if(!$('customerNavCard'))return;document.body.classList.add('premium-customer');
 $('customerNavCard').onclick=()=>$('card').scrollIntoView({behavior:'smooth',block:'start'});
 $('customerNavPlan').onclick=()=>$('customerPlan').scrollIntoView({behavior:'smooth',block:'start'});
 $('customerNavHistory').onclick=()=>$('customerHistoryPanel').scrollIntoView({behavior:'smooth',block:'start'});
 for(const id of ['customerNavCard','customerNavPlan','customerNavHistory']){const b=$(id),fn=b.onclick;b.onclick=()=>{for(const x of ['customerNavCard','customerNavPlan','customerNavHistory'])$(x).classList.toggle('active',x===id);fn();};}$('customerNavCard').classList.add('active');
}


// Ficha individual privada. Fotos e valores nunca são escritos no cartão público.
const profileVipLevels=['Bronze','Prata','Ouro','Diamante'];
const profileVisitTypes=new Set(['carimbo','resgate','plano_uso','atendimento']);
const profilePhotoLimit=4,profilePhotoMax=135000;
let profileId='',profileStop=null,profileLoaded=false,profileHistoryReady=false,profileData={},profileHistory=[],profileFetchEpoch=0,profileFinanceKey='',profileFinanceState=null,profileCupEdit='',profileDirty=false;
const profileRef=id=>doc(db,'fidelidade_clientes',id,'ficha','privada');
const profileClient=id=>clients.find(c=>c.id===id&&!c.excluindo);
function profileVisitStats(rows,day=todayBR()){
 const events=rows.filter(r=>profileVisitTypes.has(r.tipo));
 const days=[...new Set(events.map(r=>{const ms=r.data?.toMillis?.()??r.data;return Number.isFinite(ms)?todayBR(new Date(ms)):'';}).filter(validDay))].sort();
 const intervals=[];for(let i=1;i<days.length;i++)intervals.push(Math.round((Date.parse(days[i]+'T00:00:00Z')-Date.parse(days[i-1]+'T00:00:00Z'))/86400000));
 const average=intervals.length?Math.max(1,Math.round(intervals.reduce((a,b)=>a+b,0)/intervals.length)):null;
 const last=days[days.length-1]||'',next=last&&average?new Date(Date.parse(last+'T00:00:00Z')+average*86400000).toISOString().slice(0,10):'';
 return {visits:events.length,last,average,next,overdue:!!next&&next<day};
}
function profileReceiptIds(rows,debts){
 const ids=new Set();for(const r of rows){if(validToken(r.atendimentoId)&&Number.isSafeInteger(r.valor)&&r.valor>0)ids.add('atendimento-'+r.atendimentoId);if(['plano_novo','plano_pagamento'].includes(r.tipo)&&validToken(r.cicloId)&&r.preco>0)ids.add('plano-'+r.cicloId);}
 for(const d of debts)if(d.status==='pago'&&validToken(d.id))ids.add('pendencia-'+d.id);
 return [...ids].sort();
}
function profileMoneyStats(rows){const paid=rows.filter(r=>r.tipo==='receita'&&!r.estornado&&Number.isSafeInteger(r.valor)&&r.valor>0);const total=paid.reduce((n,r)=>n+r.valor,0);return {total,count:paid.length,average:paid.length?Math.round(total/paid.length):0};}
function profilePublicValue(raw){if(raw?.publicar!==true)return null;const nivel=profileVipLevels.includes(raw.nivel)?raw.nivel:'Bronze',beneficio=String(raw.beneficio||'').trim().slice(0,250);return {nivel,beneficio};}
function profilePhotos(data=profileData){return Array.isArray(data.fotos)?data.fotos.filter(p=>validToken(p.id)&&typeof p.imagem==='string'&&p.imagem.length<=profilePhotoMax&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.imagem)).slice(0,profilePhotoLimit):[];}
function profileDebts(data=profileData){return Array.isArray(data.pendencias)?data.pendencias.filter(p=>validToken(p.id)&&Number.isSafeInteger(p.valor)&&p.valor>0&&['aberto','pago','cancelado'].includes(p.status)).slice(0,100):[];}
function profileReset(){
 profileStop?.();profileStop=null;profileFetchEpoch++;profileId='';profileLoaded=false;profileHistoryReady=false;profileData={};profileHistory=[];profileFinanceKey='';profileFinanceState=null;profileCupEdit='';profileDirty=false;
 if(!$('clientProfile'))return;$('clientProfile').open=false;for(const f of $('clientProfile').querySelectorAll('form'))f.reset();for(const id of ['profilePhotoList','profileDebtList','profileCouponList'])$(id).replaceChildren();$('profileStatus').textContent='';for(const id of ['profileVisits','profileSpend','profileTicket','profileFreq','profileReturn','profilePending'])$(id).textContent='—';
}
function profileAuthorized(id){return id&&id===profileId&&id===selectedId&&!!profileClient(id);}
function profileControls(){
 if(!$('clientProfile'))return;const on=profileAuthorized(profileId)&&profileLoaded&&!busy;
 for(const b of $('clientProfile').querySelectorAll('button,input,textarea,select'))b.disabled=!on;
 for(const b of $('profileCouponArea').querySelectorAll('button,input,select'))b.disabled=!on||!proReady||!proEnabled('cupons');
}
function profileFill(){
 const c=profileClient(profileId);if(!c)return;const f=c.fichaPro||{};
 $('profileVip').value=profileVipLevels.includes(profileData.nivel)?profileData.nivel:'Bronze';if($('profileVipAuto'))$('profileVipAuto').textContent=config.vipAutomatico?.ativo?'Categoria automática: '+automaticVip(c.total,config.vipAutomatico)+' (categoria manual preservada).':'';$('profileBenefit').value=profileData.beneficio||'';$('profilePublic').checked=profileData.publicar===true;
 $('profilePreference').value=f.preferencias||'';$('profileRating').value=String(f.nota||0);$('profileReview').value=f.comentario||'';profileDirty=false;
}
function profileStart(id){
 profileReset();profileId=id;$('profileStatus').textContent='Carregando ficha…';profileControls();profileStop=onSnapshot(profileRef(id),snap=>{if(!profileAuthorized(id))return;const first=!profileLoaded;profileData=snap.exists()?snap.data():{};profileLoaded=true;$('profileStatus').textContent='Ficha privada · somente administração';if(first&&!profileDirty)profileFill();profileRender();profileRefreshMoney();},e=>{if(!profileAuthorized(id))return;profileLoaded=false;$('profileStatus').textContent='Não foi possível carregar a ficha: '+errorMessage(e);profileControls();});
}
function profileReceiveHistory(id,rows){if(!profileAuthorized(id))return;profileHistory=rows;profileHistoryReady=true;profileRenderMetrics();profileRefreshMoney();}
function profileRenderMetrics(){
 if(!$('profileVisits')||!profileAuthorized(profileId))return;
 const s=profileVisitStats(profileHistory),p=profileDebts(),debt=p.filter(d=>d.status==='aberto').reduce((n,d)=>n+d.valor,0),plan=profileClient(profileId)?.plano;
 $('profileVisits').textContent=profileHistoryReady?String(s.visits):'—';
 $('profileFreq').textContent=profileHistoryReady?(s.average?s.average+' dias':'Sem estimativa'):'—';
 $('profileReturn').textContent=profileHistoryReady?(s.next?formatDay(s.next)+(s.overdue?' · retorno atrasado':''):'Após 2 visitas em dias distintos'):'—';
 $('profilePending').textContent=profileLoaded?formatMoney(debt):'—';
 $('profilePlanPending').textContent=plan&&!plan.pago&&!plan.cancelado?'Plano mensal pendente: '+formatMoney(plan.preco)+' (separado das pendências abaixo).':'';
 const money=profileFinanceState;$('profileSpend').textContent=money&&!money.error?formatMoney(money.total):'—';$('profileTicket').textContent=money&&!money.error?formatMoney(money.average):'—';
 $('profileMoneyNote').textContent=money?.error?'Não foi possível conferir os pagamentos. Toque em atualizar.':money?'Somente pagamentos registrados no caixa, sem estornos. Atendimentos antigos sem valor não são estimados.':'Conferindo pagamentos registrados…';
}
async function profileRefreshMoney(force=false){
 if(!profileLoaded||!profileHistoryReady||!profileAuthorized(profileId))return;
 const id=profileId,ids=profileReceiptIds(profileHistory,profileDebts()),key=ids.join('|')+'#'+profileHistory.filter(r=>validToken(r.atendimentoId)).map(r=>r.atendimentoId+':'+r.valor).sort().join('|');
 if(!force&&key===profileFinanceKey&&profileFinanceState&&!profileFinanceState.error)return;
 profileFinanceKey=key;const epoch=++profileFetchEpoch;profileFinanceState=null;profileRenderMetrics();
 try{const rows=[];for(let i=0;i<ids.length;i+=30){const snap=await getDocsFromServer(query(collection(db,'fidelidade_financeiro'),where(documentId(),'in',ids.slice(i,i+30))));if(epoch!==profileFetchEpoch||!profileAuthorized(id))return;rows.push(...snap.docs.map(d=>d.data()));}if(epoch===profileFetchEpoch&&profileAuthorized(id)){profileFinanceState=profileMoneyStats(rows);profileRenderMetrics();}}
 catch(e){if(epoch===profileFetchEpoch&&profileAuthorized(id)){profileFinanceState={error:true};profileRenderMetrics();}}
}
function profileRender(){
 if(!profileAuthorized(profileId)||!profileLoaded)return;profileRenderMetrics();
 const root=$('profilePhotoList');root.replaceChildren();
 for(const pic of profilePhotos()){const item=document.createElement('div');item.className='profile-photo';const img=document.createElement('img');img.src=pic.imagem;img.alt=pic.legenda||'Foto do corte';img.loading='lazy';const title=document.createElement('small');title.textContent=(pic.legenda||'Foto do corte')+(validDay(pic.dia)?' · '+formatDay(pic.dia):'');const del=actionButton('Remover foto',()=>profileRemovePhoto(pic.id));del.className='danger';item.append(img,title,del);root.append(item);}
 if(!root.children.length)empty(root,'Ainda não há fotos de cortes.');
 $('profilePhotoCount').textContent=profilePhotos().length+' de '+profilePhotoLimit+' fotos';
 const debts=$('profileDebtList');debts.replaceChildren();for(const d of profileDebts().slice().reverse()){const buttons=[];if(d.status==='aberto'){buttons.push(actionButton('Registrar recebimento',()=>profileSetDebt(d.id,'pago')),actionButton('Cancelar pendência',()=>profileSetDebt(d.id,'cancelado')));}proRow(debts,String(d.descricao||'Pendência'),formatMoney(d.valor)+' · '+({aberto:'Pendente',pago:'Recebido',cancelado:'Cancelada'}[d.status])+(validDay(d.dia)?' · '+formatDay(d.dia):''),buttons);}if(!debts.children.length)empty(debts,'Nenhuma pendência registrada.');
 profileRenderCoupons();profileControls();
}
function profileRenderCoupons(){
 if(!$('profileCouponList')||!profileAuthorized(profileId))return;
 const root=$('profileCouponList');root.replaceChildren();if(!proReady||!proEnabled('cupons')){empty(root,'Cupons estão desativados ou carregando. Ative em Gestão.');return;}
 for(const c of proList('cupons').filter(c=>c.cliente===profileId)){proRow(root,c.codigo,c.percentual+'% · '+c.usos+'/'+c.limite+' usos · até '+formatDay(c.fim)+(c.ativo?'':' · Desativado'),[actionButton('Copiar código',async()=>{try{await navigator.clipboard.writeText(c.codigo);notice('Código copiado.');}catch{prompt('Copie o código:',c.codigo);}}),actionButton('Editar',()=>profileCouponFill(c)),actionButton(c.ativo?'Desativar':'Ativar',()=>profileToggleCoupon(c.id))]);}
 if(!root.children.length)empty(root,'Nenhum cupom exclusivo para este cliente.');
}
function profileCouponFill(c=null){profileCupEdit=c?.id||'';$('profileCouponPct').value=c?.percentual||'';$('profileCouponLimit').value=c?.limite||1;$('profileCouponEnd').value=c?.fim||todayBR(new Date(Date.now()+30*86400000));$('profileCouponSave').textContent=c?'Salvar alteração':'Criar cupom individual';$('profileCouponNew').hidden=!c;}
async function profileSaveDetails(id){
 const nivel=$('profileVip').value,beneficio=$('profileBenefit').value.trim().slice(0,250),publicar=$('profilePublic').checked;
 const fichaPro={preferencias:$('profilePreference').value.trim().slice(0,700),nota:proInt($('profileRating').value,0,5),comentario:$('profileReview').value.trim().slice(0,500),atualizadoEm:Date.now()};
 if(!profileVipLevels.includes(nivel))throw Error('Selecione a categoria VIP.');
 await runTransaction(db,async tx=>{const ref=doc(db,'fidelidade_clientes',id),s=await tx.get(ref);if(!s.exists()||s.data().excluindo||!validToken(s.data().token))throw Error('Cliente indisponível.');const cr=doc(db,'fidelidade_cartoes',s.data().token),card=await tx.get(cr);if(!card.exists())throw Error('Cartão não encontrado.');tx.set(profileRef(id),{nivel,beneficio,publicar},{merge:true});tx.update(ref,{fichaPro});tx.update(cr,{beneficiosCliente:profilePublicValue({nivel,beneficio,publicar})});});
 if(profileAuthorized(id))profileDirty=false;notice('Ficha e benefícios salvos.');
}
async function profileCompressPhoto(file){
 if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Escolha uma foto JPG, PNG ou WebP de até 12 MB.');
 const url=URL.createObjectURL(file);try{const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Não foi possível ler a foto.'));image.src=url;});if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>45000000)throw Error('Foto muito grande. Escolha uma imagem menor.');
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error('Este navegador não permite preparar a foto.');
 for(const size of [960,720,540,400]){const scale=Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight));canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const quality of [.82,.66,.48]){const encoded=canvas.toDataURL('image/jpeg',quality);if(/^data:image\/jpeg;base64,/.test(encoded)&&encoded.length<=profilePhotoMax)return encoded;}}
 throw Error('Não foi possível reduzir a foto. Tente outra imagem.');
 }finally{URL.revokeObjectURL(url);}
}
async function profileAddPhoto(id,file,label){
 const imagem=await profileCompressPhoto(file);if(!profileAuthorized(id))throw Error('Selecione novamente o cliente.');
 const photo={id:cardToken(),imagem,legenda:label.trim().slice(0,80),dia:todayBR(),autorizada:true};
 await runTransaction(db,async tx=>{const ref=doc(db,'fidelidade_clientes',id),s=await tx.get(ref),p=await tx.get(profileRef(id));if(!s.exists()||s.data().excluindo)throw Error('Cliente indisponível.');const photos=profilePhotos(p.exists()?p.data():{});if(photos.length>=profilePhotoLimit)throw Error('Limite de 4 fotos. Remova uma antes de adicionar outra.');tx.set(profileRef(id),{fotos:[...photos,photo]},{merge:true});});
 if(profileAuthorized(id))$('profilePhotoForm').reset();notice('Foto salva na ficha privada.');
}
function profileRemovePhoto(photoId){const id=profileId;if(!profileAuthorized(id)||!confirm('Remover esta foto da ficha?'))return;action(async()=>{await runTransaction(db,async tx=>{const c=await tx.get(doc(db,'fidelidade_clientes',id)),p=await tx.get(profileRef(id));if(!c.exists()||c.data().excluindo||!p.exists())throw Error('Ficha indisponível.');tx.set(profileRef(id),{fotos:profilePhotos(p.data()).filter(x=>x.id!==photoId)},{merge:true});});notice('Foto removida.');});}
async function profileAddDebt(id){
 const descricao=$('profileDebtDescription').value.trim(),valor=parseMoneyBR($('profileDebtAmount').value),item={id:cardToken(),descricao,valor,dia:todayBR(),status:'aberto'};
 if(!descricao||descricao.length>100||!Number.isSafeInteger(valor)||valor<=0||valor>99999999)throw Error('Informe uma descrição e um valor positivo.');
 await runTransaction(db,async tx=>{const c=await tx.get(doc(db,'fidelidade_clientes',id)),p=await tx.get(profileRef(id));if(!c.exists()||c.data().excluindo)throw Error('Cliente indisponível.');const list=profileDebts(p.exists()?p.data():{});if(list.length>=100)throw Error('Limite de 100 pendências atingido.');tx.set(profileRef(id),{pendencias:[...list,item]},{merge:true});});
 if(profileAuthorized(id))$('profileDebtForm').reset();notice('Pendência registrada. Não entrou no caixa ainda.');
}
function profileSetDebt(debtId,status){
 const id=profileId;if(!profileAuthorized(id)||!['pago','cancelado'].includes(status))return;const d=profileDebts().find(x=>x.id===debtId&&x.status==='aberto');if(!d)return;
 if(!confirm(status==='pago'?'Confirmar recebimento integral de '+formatMoney(d.valor)+'? O caixa será atualizado uma única vez.':'Cancelar a pendência de '+formatMoney(d.valor)+' sem registrar receita?'))return;
 action(async()=>{await runTransaction(db,async tx=>{const c=await tx.get(doc(db,'fidelidade_clientes',id)),p=await tx.get(profileRef(id)),receipt=doc(db,'fidelidade_financeiro','pendencia-'+debtId),rs=await tx.get(receipt);if(!c.exists()||c.data().excluindo||!p.exists())throw Error('Ficha indisponível.');const list=profileDebts(p.data()),fresh=list.find(x=>x.id===debtId);if(!fresh||fresh.status!=='aberto'||fresh.valor!==d.valor||rs.exists())throw Error('Pendência alterada ou já recebida.');tx.set(profileRef(id),{pendencias:list.map(x=>x.id===debtId?{...x,status,atualizado:todayBR()}:x)},{merge:true});if(status==='pago')tx.set(receipt,{tipo:'receita',descricao:'Pendência · '+fresh.descricao,valor:fresh.valor,dia:todayBR(),meio:'Não informado',origem:'pendencia_cliente',cliente:id,estornado:false,criadoEm:serverTimestamp()});});notice(status==='pago'?'Recebimento registrado no caixa.':'Pendência cancelada.');});
}
async function profileSaveCoupon(id){
 const pct=proInt($('profileCouponPct').value,1,100),limite=proInt($('profileCouponLimit').value,1,999),fim=$('profileCouponEnd').value,edit=profileCupEdit,uid=cardToken();if(!validDay(fim)||fim<todayBR())throw Error('Escolha uma validade de hoje em diante.');
 await runTransaction(db,async tx=>{const c=await tx.get(doc(db,'fidelidade_clientes',id)),p=await tx.get(proRef());if(!c.exists()||c.data().excluindo||!proEnabled('cupons',p.exists()?p.data():{}))throw Error('Cliente ou cupons indisponíveis.');const data=p.exists()?p.data():{},list=proList('cupons',data),old=edit?list.find(x=>x.id===edit&&x.cliente===id):null;if(edit&&!old)throw Error('Cupom não encontrado.');if(old&&limite<old.usos)throw Error('Limite não pode ser inferior aos usos registrados.');const codigo=old?.codigo||'VIP-'+uid.slice(0,10).toUpperCase();if(!old&&list.some(x=>x.codigo===codigo))throw Error('Tente criar novamente.');const item={id:old?.id||uid,codigo,percentual:pct,limite,fim,usos:old?.usos||0,ativo:old?.ativo??true,cliente:id};tx.set(proRef(),{cupons:proAppend(list.filter(x=>x.id!==item.id),item)},{merge:true});});
 if(profileAuthorized(id))profileCouponFill();notice('Cupom individual salvo. Ele aparece no atendimento deste cliente.');
}
function profileToggleCoupon(couponId){const id=profileId;if(!profileAuthorized(id))return;action(async()=>{await proEdit(d=>{const list=proList('cupons',d),old=list.find(x=>x.id===couponId&&x.cliente===id);if(!old)throw Error('Cupom indisponível.');return {cupons:list.map(x=>x.id===couponId?{...x,ativo:!x.ativo}:x)};},'cupons');notice('Cupom atualizado.');});}
function paintProfileBenefits(c){
 let box=$('memberProfileBenefits');const b=c?.beneficiosCliente;
 if(!b||!profileVipLevels.includes(b.nivel)){if(box){box.hidden=true;box.replaceChildren();}return;}
 if(!box){box=document.createElement('section');box.id='memberProfileBenefits';box.className='panel';$('card').querySelector('.card').after(box);}box.hidden=false;box.replaceChildren();const h=document.createElement('h2');h.textContent='Clube VIP · '+(config.vipAutomatico?.ativo?automaticVip(c.total,config.vipAutomatico):b.nivel);box.append(h);if(b.beneficio){const p=document.createElement('p');p.textContent=String(b.beneficio).slice(0,250);box.append(p);}
}
function setupClientProfiles(){
 const box=document.createElement('details');box.id='clientProfile';box.className='edit-area client-profile';
 box.innerHTML='<summary>Ficha completa do cliente</summary><p id="profileStatus" class="muted" role="status"></p><div class="profile-metrics"><div><small>Atendimentos</small><strong id="profileVisits">—</strong></div><div><small>Total recebido</small><strong id="profileSpend">—</strong></div><div><small>Média por pagamento</small><strong id="profileTicket">—</strong></div><div><small>Frequência média</small><strong id="profileFreq">—</strong></div><div><small>Previsão de retorno</small><strong id="profileReturn">—</strong></div><div><small>Pendências avulsas</small><strong id="profilePending">—</strong></div></div><p id="profileMoneyNote" class="muted"></p><button type="button" id="profileRefresh" class="secondary">Atualizar estatísticas</button><form id="profileDetailsForm"><h3>Preferências e benefícios</h3><p id="profileVipAuto" class="muted"></p><label>Categoria VIP manual<select id="profileVip"><option>Bronze</option><option>Prata</option><option>Ouro</option><option>Diamante</option></select></label><label>Preferências de corte e barba<textarea id="profilePreference" maxlength="700" rows="3" placeholder="Máquina, degradê, acabamento…"></textarea></label><label>Última avaliação<select id="profileRating"><option value="0">Sem avaliação</option><option value="1">1 estrela</option><option value="2">2 estrelas</option><option value="3">3 estrelas</option><option value="4">4 estrelas</option><option value="5">5 estrelas</option></select></label><label>Comentário / observações privadas<textarea id="profileReview" maxlength="500" rows="2"></textarea></label><label>Benefício exclusivo<textarea id="profileBenefit" maxlength="250" rows="2" placeholder="Ex.: desconto na próxima visita"></textarea></label><label class="checkline"><input id="profilePublic" type="checkbox"> Mostrar categoria VIP e benefício no cartão digital do cliente</label><button class="primary" type="submit">Salvar ficha</button></form><section class="profile-section"><h3>Fotos dos cortes</h3><p class="muted">Somente você pode ver as fotos. Adicione até 4, com autorização do cliente.</p><p id="profilePhotoCount" class="muted"></p><div id="profilePhotoList" class="profile-photos"></div><form id="profilePhotoForm"><label>Escolher foto<input id="profilePhotoInput" type="file" accept="image/jpeg,image/png,image/webp" required></label><label>Descrição da foto (opcional)<input id="profilePhotoLabel" maxlength="80" placeholder="Ex.: degradê baixo"></label><label class="checkline"><input id="profilePhotoConsent" type="checkbox" required> Cliente autorizou armazenar esta foto</label><button type="submit" class="primary">Adicionar foto</button></form></section><section class="profile-section"><h3>Pagamentos pendentes</h3><p id="profilePlanPending" class="muted"></p><p class="muted">Registre somente valores ainda não recebidos e que não foram lançados no caixa. Ao receber, confirme aqui.</p><form id="profileDebtForm"><label>Descrição<input id="profileDebtDescription" maxlength="100" required placeholder="Ex.: corte a receber"></label><label>Valor (R$)<input id="profileDebtAmount" inputmode="decimal" required placeholder="0,00"></label><button type="submit" class="primary">Adicionar pendência</button></form><div id="profileDebtList"></div></section><section id="profileCouponArea" class="profile-section"><h3>Cupons individuais</h3><p class="muted">O cupom fica restrito a este cliente e pode ser usado no atendimento integrado.</p><form id="profileCouponForm"><label>Desconto (%)<input id="profileCouponPct" type="number" min="1" max="100" required></label><label>Limite de usos<input id="profileCouponLimit" type="number" min="1" max="999" value="1" required></label><label>Validade<input id="profileCouponEnd" type="date" required></label><button class="primary" id="profileCouponSave" type="submit">Criar cupom individual</button><button class="secondary" id="profileCouponNew" type="button" hidden>Novo cupom</button></form><div id="profileCouponList"></div></section>';
 $('details').querySelector('.monthly-area').before(box);$('profileDetailsForm').oninput=()=>{profileDirty=true;};
 function bind(id,fn){$(id).onsubmit=e=>{e.preventDefault();const id=profileId;if(!profileAuthorized(id)||!profileLoaded||busy)return;return action(()=>fn(id));};}
 bind('profileDetailsForm',profileSaveDetails);bind('profilePhotoForm',id=>{if(!$('profilePhotoConsent').checked)throw Error('Confirme a autorização do cliente.');return profileAddPhoto(id,$('profilePhotoInput').files[0],$('profilePhotoLabel').value);});bind('profileDebtForm',profileAddDebt);bind('profileCouponForm',profileSaveCoupon);$('profileCouponNew').onclick=()=>profileCouponFill();$('profileRefresh').onclick=()=>profileRefreshMoney(true);box.addEventListener('toggle',()=>{if(box.open&&profileAuthorized(profileId)&&profileLoaded){if(!profileDirty)profileFill();if(!$('profileCouponEnd').value)profileCouponFill();profileRender();}});profileControls();
}


// Campanhas assistidas: consentimento revisto antes de cada abertura, nunca disparo em massa.
function campaignRecipients(list,group,activity){return list.filter(c=>!c.excluindo&&c.consentimentoWhatsApp===true&&groupMatches(c,group)&&(activity==='todos'||customerActivity(c)===activity)&&/^\d{10,11}$/.test(c.telefone||''));}
function setupCampaigns(){
 const panel=$('loyaltyPanel');if(!panel||$('campaignForm'))return;
 const sec=document.createElement('details');sec.className='edit-area';
 sec.innerHTML='<summary>Campanha promocional</summary><p class="muted">Escolha o público. O WhatsApp abre uma mensagem individual; você confirma o envio. Somente clientes que autorizaram mensagens.</p><form id="campaignForm"><label>Tipo de cliente<select id="campaignGroup"><option value="todos">Todos</option><option value="corte">Corte</option><option value="barba">Barba</option><option value="ambos">Corte + barba</option></select></label><label>Atividade<select id="campaignActivity"><option value="todos">Todos</option><option value="ativo">Ativos</option><option value="inativo15">Sem retorno (primeiro prazo)</option><option value="inativo30">Sem retorno (segundo prazo)</option><option value="novo">Sem atendimento</option></select></label><label>Mensagem da campanha<textarea id="campaignText" rows="3" maxlength="700" required placeholder="Olá, {nome}! Temos uma novidade para você."></textarea></label><button class="primary" type="submit">Preparar campanha</button></form><div id="campaignList"></div>';
 panel.append(sec);$('campaignForm').onsubmit=e=>{e.preventDefault();renderCampaigns();};$('campaignForm').oninput=()=>{$('campaignList').replaceChildren();};
}
function renderCampaigns(){
 const root=$('campaignList');if(!root)return;root.replaceChildren();
 const template=$('campaignText').value.trim();if(!template||!clientsReady||!operationalAdmin())return;
 const group=$('campaignGroup').value,activity=$('campaignActivity').value;
 const list=campaignRecipients(clients,group,activity);empty(root,list.length+' cliente(s) com autorização.');
 for(const c of list){const row=document.createElement('div');row.className='plan-item';const name=document.createElement('strong');name.textContent=c.nome;const a=actionButton('Abrir WhatsApp',()=>{const fresh=campaignRecipients(clients,group,activity).find(x=>x.id===c.id);if(!operationalAdmin()||!fresh)return notice('Cliente indisponível ou sem autorização.');const message=renderTemplate(template,messageVariables(fresh));window.open('https://wa.me/55'+normalizePhone(fresh.telefone)+'?text='+encodeURIComponent(message),'_blank','noopener,noreferrer');});row.append(name,a);root.append(row);}
}
function vipRules(raw={}){
 const prata=Number(raw?.prata),ouro=Number(raw?.ouro),diamante=Number(raw?.diamante);
 const valid=[prata,ouro,diamante].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=10000)&&prata<ouro&&ouro<diamante;
 return valid?{ativo:raw?.ativo===true,prata,ouro,diamante}:{ativo:false,prata:10,ouro:25,diamante:50};
}
function automaticVip(total,rules){const n=Number.isSafeInteger(total)?total:0;return n>=rules.diamante?'Diamante':n>=rules.ouro?'Ouro':n>=rules.prata?'Prata':'Bronze';}
function readVipRules(){
 if(!$('vipAutoEnabled'))return vipRules(config.vipAutomatico);
 const raw={ativo:$('vipAutoEnabled').checked,prata:Number($('vipAutoSilver').value),ouro:Number($('vipAutoGold').value),diamante:Number($('vipAutoDiamond').value)},v=vipRules(raw);
 if(raw.prata!==v.prata||raw.ouro!==v.ouro||raw.diamante!==v.diamante)throw Error('Metas VIP precisam ser crescentes, de 1 a 10.000.');
 return v;
}
// Galeria pública separada das fotos privadas do cadastro. Publicação somente por autorização explícita.
function galleryPhotos(raw){return(Array.isArray(raw)?raw:[]).filter(p=>p?.autorizada===true&&validToken(p.id)&&typeof p.imagem==='string'&&p.imagem.length<=135000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.imagem)).slice(0,3).map(p=>({id:p.id,imagem:p.imagem,legenda:String(p.legenda||'').slice(0,80),autorizada:true}));}
function renderGallery(){
 if(!$('storefront'))return;
 let box=$('publicGallery');if(!box){box=document.createElement('section');box.id='publicGallery';box.className='panel storefront-panel';$('memberAccess').before(box);}
 const images=galleryPhotos(publicCatalog.galeria);box.hidden=!configReady||!images.length;box.replaceChildren();if(box.hidden)return;
 const h=document.createElement('h2');h.textContent='Galeria de cortes';const grid=document.createElement('div');grid.className='public-gallery-grid';box.append(h,grid);
 for(const p of images){const f=document.createElement('figure'),img=document.createElement('img');img.src=p.imagem;img.alt=p.legenda||'Corte realizado pelo Pedro';img.loading='lazy';f.append(img);if(p.legenda){const cap=document.createElement('figcaption');cap.textContent=p.legenda;f.append(cap);}grid.append(f);}
}
function fillGalleryAdmin(){
 if(!$('vipAutoEnabled'))return;const r=vipRules(config.vipAutomatico);$('vipAutoEnabled').checked=r.ativo;$('vipAutoSilver').value=r.prata;$('vipAutoGold').value=r.ouro;$('vipAutoDiamond').value=r.diamante;renderGalleryAdmin();
}
function renderGalleryAdmin(){
 const root=$('galleryAdminList');if(!root)return;root.replaceChildren();for(const photo of galleryPhotos(publicCatalog.galeria)){const row=document.createElement('div');row.className='plan-item';const img=document.createElement('img');img.src=photo.imagem;img.alt=photo.legenda||'Foto publicada';img.style.cssText='width:70px;height:70px;object-fit:cover;border-radius:6px';row.append(img,actionButton('Remover publicação',()=>{if(!operationalAdmin()||!confirm('Remover esta foto da vitrine pública?'))return;action(async()=>{await runTransaction(db,async tx=>{const ref=catalogRef(),snap=await tx.get(ref);tx.set(ref,{galeriaPublica:galleryPhotos(snap.data()?.galeriaPublica).filter(p=>p.id!==photo.id)},{merge:true});});notice('Foto removida da vitrine.');});}));root.append(row);}if(!root.children.length)empty(root,'Nenhuma foto pública.');
}
function setupGalleryAdmin(){
 const vip=document.createElement('details');vip.className='edit-area';vip.innerHTML='<summary>Categoria VIP automática</summary><p class="muted">Calculada pelo total de carimbos acumulados. A categoria manual fica preservada; a categoria só aparece no cartão se você autorizar a publicação na ficha individual.</p><label class="checkline"><input id="vipAutoEnabled" type="checkbox"> Ativar categoria automática</label><label>Prata<input id="vipAutoSilver" type="number" min="1" max="10000" required value="10"></label><label>Ouro<input id="vipAutoGold" type="number" min="1" max="10000" required value="25"></label><label>Diamante<input id="vipAutoDiamond" type="number" min="1" max="10000" required value="50"></label>';
 $('configForm').querySelector('button[type=submit]').before(vip);
 const box=document.createElement('details');box.className='edit-area';box.innerHTML='<summary>Galeria pública de cortes</summary><p class="muted">Até 3 fotos. Não use a ficha privada como galeria. Publique somente com autorização específica do cliente e sem nome ou telefone.</p><form id="galleryForm"><label>Foto<input id="galleryPhoto" type="file" accept="image/jpeg,image/png,image/webp" required></label><label>Legenda (opcional)<input id="galleryCaption" maxlength="80"></label><label class="checkline"><input id="galleryConsent" type="checkbox" required> Tenho autorização para publicar esta foto na internet</label><button type="submit" class="primary">Publicar foto</button></form><div id="galleryAdminList"></div>';
 $('messagePrefsForm').after(box);fillGalleryAdmin();$('galleryForm').onsubmit=e=>{e.preventDefault();if(!operationalAdmin()||!configReady)return;action(async()=>{if(!$('galleryConsent').checked)throw Error('Confirme a autorização de publicação.');const imagem=await profileCompressPhoto($('galleryPhoto').files[0]);if(!operationalAdmin())throw Error('Sessão encerrada.');const photo={id:cardToken(),imagem,legenda:$('galleryCaption').value.trim().slice(0,80),autorizada:true};await runTransaction(db,async tx=>{const ref=catalogRef(),snap=await tx.get(ref),list=galleryPhotos(snap.data()?.galeriaPublica);if(list.length>=3)throw Error('Remova uma foto antes de publicar outra.');tx.set(ref,{galeriaPublica:[...list,photo]},{merge:true});});$('galleryForm').reset();notice('Foto publicada na vitrine.');});};
}

init().catch(e=>{show(adminMode?'login':'home');$('signIn').disabled=true;notice('Não foi possível conectar ao Firebase. '+errorMessage(e));});
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
