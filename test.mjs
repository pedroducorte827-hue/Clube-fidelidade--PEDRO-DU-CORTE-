import assert from 'node:assert/strict';
import {nextState,normalizePhone,cardToken,validToken,whatsAppURL} from './public/logic.mjs';
let s={carimbos:0,recompensas:0,total:0};
for(let i=1;i<=9;i++){s=nextState(s,'carimbo');assert.equal(s.carimbos,i);assert.equal(s.recompensas,0)}
s=nextState(s,'carimbo');assert.deepEqual(s,{carimbos:0,recompensas:1,total:10});
for(let i=0;i<12;i++)s=nextState(s,'carimbo');
assert.deepEqual(s,{carimbos:2,recompensas:2,total:22});
s=nextState(s,'resgate');s=nextState(s,'resgate');assert.deepEqual(s,{carimbos:2,recompensas:0,total:22});
assert.throws(()=>nextState(s,'resgate'));assert.throws(()=>nextState({...s,carimbos:-1},'carimbo'));
assert.equal(normalizePhone('+55 (11) 99999-9999'),'11999999999');assert.throws(()=>normalizePhone('123'));
const tokens=new Set(Array.from({length:1000},cardToken));assert.equal(tokens.size,1000);for(const t of tokens)assert(validToken(t));assert(!validToken('cliente-teste'));assert.match(whatsAppURL('11999999999','https://exemplo.com/#cartao=abc'),/^https:\/\/wa.me\/5511999999999\?text=/);
console.log('Testes de regra de fidelidade, validação, tokens e WhatsApp: OK.');
const {assertDeletionOwner,deleteClientData}=await import('./public/logic.mjs');
const tok=cardToken();let owner={token:tok,excluindo:true};
assert.doesNotThrow(()=>assertDeletionOwner(owner,tok));
assert.throws(()=>assertDeletionOwner(null,tok));
assert.throws(()=>assertDeletionOwner({...owner,excluindo:false},tok));
assert.throws(()=>assertDeletionOwner({...owner,token:cardToken()},tok));
let leftovers=Array.from({length:450},(_,i)=>i),steps=[];
await deleteClientData({mark:async()=>steps.push('mark'),list:async()=>leftovers.slice(0,200),remove:async refs=>{steps.push(refs.length);leftovers=leftovers.slice(refs.length)},finish:async()=>steps.push('finish')});
assert.deepEqual(steps,['mark',200,200,50,'finish']);assert.equal(leftovers.length,0);
let finished=false;await assert.rejects(deleteClientData({mark:async()=>{},list:async()=>[1],remove:async()=>{throw Error('offline')},finish:async()=>{finished=true}}));assert.equal(finished,false);
console.log('Testes de exclusão em lotes, identificação do cadastro e falha interrompida: OK.');
const {DEFAULT_CONFIG,validateConfig,configurableState,cycle,rewardGroups,customWhatsApp}=await import('./public/logic.mjs');
const custom=validateConfig({meta:5,premio:'Barba grátis',nome:'Pedro Du Corte',mensagem:'Oi {nome}, {link}'});
assert.equal(cycle({carimbos:3},custom).meta,10);
let legacy={carimbos:9,recompensas:1,total:19};
let result=configurableState(legacy,'carimbo',custom);assert.equal(result.state.carimbos,0);assert.equal(result.state.recompensas,2);assert.equal(result.premioRecebido,'Corte grátis');assert.equal(result.state.meta,5);
let current=result.state;
for(let i=0;i<5;i++)current=configurableState(current,'carimbo',custom).state;
assert.deepEqual(rewardGroups(current),[{nome:'Corte grátis',quantidade:2},{nome:'Barba grátis',quantidade:1}]);
for(let i=0;i<2;i++)current=configurableState(current,'resgate',custom).state;
result=configurableState(current,'resgate',custom);assert.equal(result.premioRecebido,'Barba grátis');assert.equal(result.state.recompensas,0);
assert.throws(()=>validateConfig({meta:31}));assert.throws(()=>validateConfig({mensagem:'sem link'}));assert.throws(()=>validateConfig({logo:'https://example.com/x.svg'}));
assert.match(customWhatsApp({nome:'Pedro',telefone:'11999999999',carimbos:1},'https://exemplo.com/#cartao=abc',custom),/Oi%20Pedro/);
const mid=configurableState({carimbos:0,recompensas:0,total:0},'carimbo',custom).state;
assert.equal(cycle(mid,DEFAULT_CONFIG).meta,5);
console.log('Configurações, metas e recompensas preservadas, mensagens personalizadas: OK.');
const {todayBR,nextMonth,validDay,parseMoneyBR,validatePlan,makeCycle,planStatus,consumePlan,publicPlan,lastValidDay}=await import('./public/monthly.mjs');
assert.equal(todayBR(new Date('2027-01-01T01:00:00Z')),'2026-12-31');
assert.equal(nextMonth('2026-12-31'),'2027-01-31');
assert.equal(nextMonth('2027-01-31'),'2027-02-28');
assert.equal(nextMonth('2028-01-31'),'2028-02-29');
assert.equal(lastValidDay('2028-02-29'),'2028-02-28');
assert.equal(validDay('2027-02-30'),false);
assert.equal(parseMoneyBR('120,50'),12050);assert.equal(parseMoneyBR('0'),0);assert.throws(()=>parseMoneyBR('-1'));
const plan=validatePlan({nome:'Plano teste',limite:4,preco:12000,servico:'Corte',carimba:true,ativo:true});
let period=makeCycle(plan,'p1','c1','2027-01-15',false);
assert.equal(planStatus(period,'2027-01-15'),'Pagamento pendente');assert.throws(()=>consumePlan(period,'2027-01-15'));
period={...period,pago:true};assert.equal(planStatus(period,'2027-01-14'),'Aguardando início');
for(let i=0;i<4;i++)period=consumePlan(period,'2027-01-15');
assert.equal(period.usados,4);assert.equal(planStatus(period,'2027-02-01'),'Limite utilizado');assert.throws(()=>consumePlan(period,'2027-01-15'));assert.equal(planStatus(period,'2027-02-15'),'Vencido');
assert.equal(planStatus({...period,cancelado:true},'2027-01-20'),'Cancelado');assert.equal(publicPlan(period).preco,undefined);assert.equal(publicPlan(period).cicloId,undefined);
assert.throws(()=>makeCycle({...plan,ativo:false},'p1','c2','2027-02-15',true));assert.throws(()=>validatePlan({...plan,limite:0}));
assert.equal(makeCycle(plan,'p1','c2','2027-02-15',true).usados,0);
console.log('Planos mensais, pagamentos, datas, limites e privacidade: OK.');

await import('./test-management.mjs');

const {readFileSync}=await import('node:fs');
const operSource=readFileSync(new URL('./public/app.js',import.meta.url),'utf8');
const statsCode=operSource.slice(operSource.indexOf('function operationalStats('),operSource.indexOf('function backupDate('));
const operationalStatsTest=new Function('dueGroup','reminderItems','timeMinutes','reminderPrefs',statsCode+';return operationalStats;')(p=>p?.due?'pendente':'',c=>c.messages||[],t=>{const [h,m]=t.split(':').map(Number);return h*60+m;},{diasPlano:7});
const check=operationalStatsTest([{plano:{due:true},messages:[1,2]},{excluindo:true,plano:{due:true},messages:[1]},{messages:[]}],[{id:'one',status:'reservado',dia:'2027-01-01',hora:'10:30'},{id:'past',status:'reservado',dia:'2027-01-01',hora:'09:59'},{id:'other',status:'reservado',dia:'2027-01-02',hora:'10:00'},{id:'free',status:'livre',dia:'2027-01-01',hora:'10:05'},{id:'late',status:'reservado',dia:'2027-01-01',hora:'10:31'}],'2027-01-01','10:00');
assert.equal(check.due,1);assert.equal(check.reminders,2);assert.deepEqual(check.upcoming.map(x=>x.id),['one','late']);assert.deepEqual(check.soon.map(x=>x.id),['one']);
console.log('Central de pendências e aviso de agenda: OK.');

const renewalCode=operSource.slice(operSource.indexOf('function renewalReminder('),operSource.indexOf('function reminderItems('));
const dueCode=operSource.slice(operSource.indexOf('function dueGroup('),operSource.indexOf('function planReceipt('));
const {formatDay:formatDateTest}=await import('./public/monthly.mjs');
const {messagePrefs,renderTemplate,publicPrefs,MESSAGE_DEFAULTS}=await import('./public/customize.mjs');
const renewalTestBase=new Function('validDay','formatDay','renderTemplate','messageVariables',dueCode+renewalCode+';return renewalReminder;')(validDay,formatDateTest,renderTemplate,(c)=>({nome:c.nome,plano:c.plano?.nome,vencimento:formatDateTest(c.plano?.fim)}));
const renewalTest=(c,d)=>renewalTestBase(c,d,messagePrefs(),{});
const rc={nome:'Teste',consentimentoWhatsApp:true,plano:{nome:'Mensal',cicloId:'c1',fim:'2027-02-15',pago:true}};
assert.equal(renewalTest(rc,'2027-02-01'),null);
assert.equal(renewalTest(rc,'2027-02-09').key,'c1-proximo');
assert.equal(renewalTest(rc,'2027-02-15').key,'c1-vencido');
assert.equal(renewalTest({...rc,consentimentoWhatsApp:false},'2027-02-15'),null);
assert.equal(renewalTest({...rc,excluindo:true},'2027-02-15'),null);
assert.equal(renewalTest({...rc,plano:{...rc.plano,cancelado:true}},'2027-02-15'),null);
assert.equal(renewalTest({...rc,plano:{...rc.plano,pago:false}},'2027-02-01').key,'c1-pendente');
const dailyCode=operSource.slice(operSource.indexOf('function dailyPendingSummary('),operSource.indexOf('async function checkDailyPendingNotification('));
const dailyTest=new Function(dailyCode+';return dailyPendingSummary;')();
assert.equal(dailyTest({due:0,reminders:0},false),'');
assert.match(dailyTest({due:2,reminders:3},true),/2 plano.*3 mensagem.*backup/);
console.log('Renovação assistida: lembretes por consentimento e avisos diários: OK.');

const customPrefs=messagePrefs({primeiro:14,segundo:28,faltam:3,diasPlano:5,templates:{...MESSAGE_DEFAULTS,retorno15:'Olá, {nome}!'},enabled:{retorno30:false}},true);
assert.equal(customPrefs.primeiro,14);assert.equal(customPrefs.enabled.retorno30,false);assert.equal(renderTemplate(customPrefs.templates.retorno15,{nome:'Teste'}),'Olá, Teste!');
assert.throws(()=>messagePrefs({...customPrefs,segundo:10},true));assert.throws(()=>messagePrefs({...customPrefs,templates:{...customPrefs.templates,retorno15:'{invalido}'}},true));
assert.equal(publicPrefs({showPlans:false,accent:'verde'}).showPlans,false);assert.equal(publicPrefs({accent:'inválida'}).accent,'ouro');
assert.equal(renewalTestBase(rc,'2027-02-09',customPrefs,{}),null);
assert.equal(renewalTestBase(rc,'2027-02-15',messagePrefs({enabled:{planoVencido:false}}),{}),null);
console.log('Personalização de textos, visibilidade, prazos e mensagens: OK.');

const {plansVisible,serviceGroups}=await import('./public/customize.mjs');
assert.equal(plansVisible({},[{nome:'Plano'}]),false);assert.equal(plansVisible({showPlans:true},[]),false);assert.equal(plansVisible({showPlans:true},[{nome:'Plano'}],false),false);assert.equal(plansVisible({showPlans:true},[{nome:'Plano'}]),true);
assert.equal(publicPrefs().showPlans,false);assert.equal(publicPrefs({title:'Título personalizado'}).title,'Título personalizado');
const grouped=serviceGroups([{nome:'Corte',preco:4500},{nome:'Luzes',preco:10000},{nome:'Sobrancelha',preco:1500},{nome:'Outro',preco:3000}]);assert.deepEqual(grouped.map(g=>g.items[0].preco),[4500,1500,10000,3000]);
const publicHtml=readFileSync(new URL('./public/index.html',import.meta.url),'utf8');assert.doesNotMatch(publicHtml.slice(publicHtml.indexOf('<section id="home"'),publicHtml.indexOf('<section id="card"')),/class="stamps"|id="sample"/);assert.doesNotMatch(operSource,/renderStamps\('sample'/);assert.match(operSource,/hidden=!plansVisible\(/);
console.log('Vitrine pública, preços agrupados e clube exclusivo: OK.');

// Preços começam fechados, alternam com o botão e respeitam o ADM.
const priceCode=operSource.slice(operSource.indexOf('function setPublicPrices('),operSource.indexOf('function renderStorefront('));
const priceNodes={publicServicesSection:{hidden:true},heroPrices:{hidden:false,setAttribute(k,v){this[k]=v}},heroPricesLabel:{}};
const priceConfig={aparencia:{showServices:true}};const togglePrice=new Function('$','publicPrefs','config',priceCode+';return setPublicPrices;')(id=>priceNodes[id],publicPrefs,priceConfig);
assert.match(operSource,/<section class="panel storefront-panel price-panel" id="publicServicesSection" hidden>/);assert.match(publicHtml,/id="heroPrices"[^>]*aria-expanded="false"/);togglePrice(true);assert.equal(priceNodes.publicServicesSection.hidden,false);assert.equal(priceNodes.heroPrices['aria-expanded'],'true');togglePrice(false);assert.equal(priceNodes.publicServicesSection.hidden,true);priceConfig.aparencia.showServices=false;togglePrice(true);assert.equal(priceNodes.publicServicesSection.hidden,true);
assert.equal((publicHtml.match(/id="heroContact"/g)||[]).length,1);assert.doesNotMatch(operSource,/id="publicContact"|id="memberContact"/);
console.log('Contato único e tabela de preços sob demanda: OK.');

// QR Code local: cada cartão mantém seu link individual, sem consulta externa.
const qrSource=operSource.slice(operSource.indexOf('const localQRMatrix='),operSource.indexOf('function checkedCustomerGroup('));
const qrExpression=qrSource.slice(0,qrSource.indexOf('})();')+5);
const qrMatrixTest=new Function(qrExpression+';return localQRMatrix;')();
const validLink='https://pedro-du-corte.web.app/#cartao='+cardToken();const qrMatrix=qrMatrixTest(validLink);assert(qrMatrix.length>=21);assert(qrMatrix.every(row=>row.length===qrMatrix.length));assert.notDeepEqual(qrMatrix,qrMatrixTest('https://pedro-du-corte.web.app/#cartao='+cardToken()));
const qrFunctions=operSource.slice(operSource.indexOf('function closeClientQR('),operSource.indexOf('function canonicalCardLink('));const qrNodes={qrAdmin:{hidden:true,dataset:{},scrollIntoView(){}},qrAdminImage:{replaceChildren(){this.cleared=true}},qrClientName:{},showQR:{setAttribute(k,v){this[k]=v}}};let qrLink='';const qrControls=new Function('$','validToken','linkFor','renderQR',qrFunctions+';return {openClientQR,closeClientQR};')(id=>qrNodes[id],validToken,t=>'https://pedro-du-corte.web.app/#cartao='+t,(root,link)=>qrLink=link);const testClient={nome:'Teste',token:cardToken()};assert.equal(qrControls.openClientQR(testClient),true);assert.equal(qrLink,'https://pedro-du-corte.web.app/#cartao='+testClient.token);assert.equal(qrNodes.qrAdmin.hidden,false);qrControls.closeClientQR();assert.equal(qrNodes.qrAdmin.hidden,true);assert.equal(qrNodes.qrAdminImage.cleared,true);assert.equal(qrControls.openClientQR({...testClient,excluindo:true}),false);assert.equal(qrControls.openClientQR({...testClient,token:'errado'}),false);assert.equal((publicHtml.match(/id="showQR"/g)||[]).length,1);assert.doesNotMatch(operSource,/id="showQR"/);
console.log('QR Code individual, acesso rápido e isolamento de clientes: OK.');

const memberSource=operSource.slice(operSource.indexOf('const MEMBER_STORAGE_KEY='),operSource.indexOf('function setupPublicHome('));
const {webcrypto:memberCrypto}=await import('node:crypto');const memberFns=new Function('normalizePhone','validToken','crypto',memberSource+';return {readRememberedCard,saveRememberedCard,findRememberedCard,forgetRememberedCard};')(normalizePhone,validToken,memberCrypto);const memory=new Map();const storage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};const memberToken=cardToken();assert.equal(await memberFns.findRememberedCard('11999991234',storage),'');await memberFns.saveRememberedCard('11999991234',memberToken,'1234',storage);assert.equal(await memberFns.findRememberedCard('(11) 99999-1234',storage),memberToken);assert.equal(await memberFns.findRememberedCard('11988881234',storage),'');assert.doesNotMatch(JSON.stringify([...memory.values()]),/11999991234/);await assert.rejects(()=>memberFns.saveRememberedCard('11999991234',memberToken,'2345',storage));assert.equal(memberFns.forgetRememberedCard(storage),true);assert.equal(await memberFns.findRememberedCard('11999991234',storage),'');assert.match(operSource,/id="publicCardPhone"/);assert.doesNotMatch(operSource,/id="publicCardLink"/);
console.log('Acesso pelo telefone no aparelho autorizado, sem consulta pública de números: OK.');

const quickSource=operSource.slice(operSource.indexOf('function quickClientQR('),operSource.indexOf('function closeClientQR('));const quickClients=[{id:'a',nome:'Primeiro',token:cardToken()},{id:'b',nome:'Segundo',token:cardToken()},{id:'c',token:cardToken(),excluindo:true}];let quickOpened='',quickRendered='',quickNotice='';const quickTest=new Function('clients','validToken','notice','openClient','openClientQR',quickSource+';return quickClientQR;')(quickClients,validToken,m=>quickNotice=m,(id,scroll)=>{assert.equal(scroll,false);quickOpened=id},c=>quickRendered=c.token);quickTest('b');assert.equal(quickOpened,'b');assert.equal(quickRendered,quickClients[1].token);quickTest('a');assert.equal(quickRendered,quickClients[0].token);quickTest('c');assert.match(quickNotice,/indisponível/);assert.equal(quickRendered,quickClients[0].token);assert.match(operSource,/qr\.onclick=\(\)=>quickClientQR\(c\.id\)/);assert.match(operSource,/QR Code do meu cartão/);console.log('Atalho de QR Code na lista e no cartão do membro: OK.');

const printSource=operSource.slice(operSource.indexOf('function printTextFit('),operSource.indexOf('function loadPrintLogo('));const drawPrint=new Function(printSource+';return drawMemberPrintCard;')();let fills=[],drawnTexts=[];const printCtx={createLinearGradient(){return {addColorStop(){}}},fillRect(...args){fills.push({color:this.fillStyle,args})},strokeRect(){},measureText(s){return {width:s.length*18}},fillText(s){drawnTexts.push(s)},drawImage(){}};const mockPrintCanvas={getContext:()=>printCtx};const printed=drawPrint(mockPrintCanvas,qrMatrix,'Cliente de Teste','Pedro Du Corte',null);assert.equal(printed.width,1020);assert.equal(printed.height,660);assert.equal(printed.width/printed.height,85/55);assert(printed.qr.moduleSize>=3);assert(fills.some(f=>f.color==='#fff'&&f.args[0]===printed.qr.x&&f.args[2]===printed.qr.side));assert(drawnTexts.includes('Cliente de Teste'));assert(drawnTexts.includes('CLUBE FIDELIDADE'));assert.match(publicHtml,/id="generatePrintCard"/);assert.match(operSource,/renderQR\(\$\('qrAdminImage'\),linkFor\(c\.token\)\)/);console.log('Cartão físico individual, resolução e QR Code com margem branca: OK.');

const enrollSource=operSource.slice(operSource.indexOf('function enrollmentData('),operSource.indexOf('function paintEnrollment('));const validateEnroll=new Function('normalizePhone','validDay','todayBR',enrollSource+';return enrollmentData;')(normalizePhone,validDay,todayBR);const signup=validateEnroll({nome:'Teste',telefone:'(11) 99999-1234',nascimento:'2000-02-29',consentimentoWhatsApp:true},'2026-12-29');assert.equal(signup.telefone,'11999991234');assert.equal(signup.nascimento.slice(5),'02-29');assert.throws(()=>validateEnroll({...signup,nascimento:'2028-01-01'},'2026-12-29'));assert.throws(()=>validateEnroll({...signup,nascimento:'2001-02-29'},'2026-12-29'));assert.match(operSource,/tx\.update\(ref,\{cadastroEnviado:true\}\)/);assert.match(publicHtml,/id="inviteCreateForm"/);assert.match(publicHtml,/id="enrollmentForm"/);const rulesText=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');assert.match(rulesText,/existsAfter/);assert.match(rulesText,/affectedKeys\(\)\.hasOnly\(\['cadastroEnviado'\]\)/);console.log('Convites individuais, cadastro privado e validação de nascimento: OK.');

const unusedCode=operSource.slice(operSource.indexOf('function unusedInvites('),operSource.indexOf('function renderInvitations('));const inviteHelpers=new Function('validToken',unusedCode+';return {unusedInvites,cancellableInvite};')(validToken);const bulkId=cardToken(),usedId=cardToken(),activatedId=cardToken();assert.deepEqual(inviteHelpers.unusedInvites([{id:bulkId,status:'pendente'},{id:usedId,status:'pendente'},{id:activatedId,status:'ativado'}],[{id:usedId}]).map(i=>i.id),[bulkId]);assert.equal(inviteHelpers.cancellableInvite({status:'pendente'},{cadastroPendente:true,cadastroEnviado:false},false),true);assert.equal(inviteHelpers.cancellableInvite({status:'pendente'},{cadastroPendente:true,cadastroEnviado:true},false),false);assert.equal(inviteHelpers.cancellableInvite({status:'pendente'},{cadastroPendente:true,cadastroEnviado:false},true),false);assert.equal(inviteHelpers.cancellableInvite({status:'ativado'},{cadastroPendente:true,cadastroEnviado:false},false),false);const sheetCode=operSource.slice(operSource.indexOf('function invitePrintSheets('),operSource.indexOf('async function printAllInvites('));const splitSheets=new Function(sheetCode+';return invitePrintSheets;')();assert.deepEqual(splitSheets(Array.from({length:20},(_,i)=>i)).map(p=>p.length),[8,8,4]);assert.match(publicHtml,/id="invitePrintAll"/);assert.match(publicHtml,/id="inviteDeleteAll"/);console.log('Impressão em lote e cancelamento seguro de cartões em branco: OK.');

const profileSource=operSource.slice(operSource.indexOf('const profileVipLevels='),operSource.indexOf('function profilePhotos('));
const profileFunctions=new Function('todayBR','validDay','validToken',profileSource+'; return {profileVisitStats,profileReceiptIds,profileMoneyStats,profilePublicValue};')(todayBR,validDay,validToken);
const pv=profileFunctions.profileVisitStats([{tipo:'carimbo',data:Date.parse('2026-12-01T12:00:00Z')},{tipo:'atendimento',data:Date.parse('2026-12-15T12:00:00Z')},{tipo:'plano_uso',data:Date.parse('2026-12-15T14:00:00Z')},{tipo:'ajuste_meta',data:Date.parse('2026-12-28T12:00:00Z')}],'2026-12-29');
assert.equal(pv.visits,3);assert.equal(pv.average,14);assert.equal(pv.next,'2026-12-29');
const pa=cardToken(),pp=cardToken(),pd=cardToken();
assert.deepEqual(profileFunctions.profileReceiptIds([{atendimentoId:pa,valor:4500},{atendimentoId:pa,valor:4500},{tipo:'plano_pagamento',cicloId:pp,preco:15000},{tipo:'plano_novo',cicloId:pp,preco:15000}],[{id:pd,status:'pago'},{id:cardToken(),status:'aberto'}]),['atendimento-'+pa,'pendencia-'+pd,'plano-'+pp].sort());
assert.deepEqual(profileFunctions.profileMoneyStats([{tipo:'receita',valor:4500},{tipo:'receita',valor:15000},{tipo:'receita',valor:3000,estornado:true},{tipo:'despesa',valor:500}]),{total:19500,count:2,average:9750});
assert.equal(profileFunctions.profilePublicValue({nivel:'Ouro',beneficio:'Desconto',publicar:false}),null);
assert.deepEqual(profileFunctions.profilePublicValue({nivel:'Diamante',beneficio:'Desconto',publicar:true,fotos:['privada'],pendencias:['privada'],preferencias:'privada'}),{nivel:'Diamante',beneficio:'Desconto'});
assert.match(operSource,/doc\(db,'fidelidade_clientes',id,'ficha','privada'\)/);
assert.match(operSource,/tx\.delete\(profileRef\(c\.id\)\)/);
assert.match(operSource,/profilePhotoConsent/);assert.match(operSource,/fichaPro/);
assert.match(operSource,/profileRef\(id\),\{fotos:\[\.\.\.photos,photo\]\}/);
assert.match(operSource,/origem:'pendencia_cliente'/);
assert.match(operSource,/codigo,percentual:pct,limite,fim,usos:old\?\.usos\|\|0,ativo:old\?\.ativo\?\?true,cliente:id/);
console.log('Ficha VIP, previsão de retorno, pagamentos sem duplicidade, fotos privadas e cupons individuais: OK.');
