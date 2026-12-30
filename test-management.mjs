import fs from 'node:fs';
import assert from 'node:assert/strict';
const nodes=new Map(),buttons=[];
class El {
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.hidden=false;this.value='';this.checked=false;this.disabled=false;this.textContent='';this.className='';this.parentElement=null;this.dataset={};this.classList={add:(k)=>{if(!this.className.split(' ').includes(k))this.className+=' '+k;},toggle:(k,on)=>{this.className=this.className.split(' ').filter(x=>x!==k).concat(on?[k]:[]).join(' ');}};}
 set id(v){this._id=v;nodes.set(v,this)}get id(){return this._id}
 get options(){return this.children.filter(x=>x.tagName==='OPTION')}
 set innerHTML(s){for(const m of s.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\bid="([^"]+)"[^>]*>/gi)){const el=new El(m[1]);el.id=m[2];const v=m[0].match(/\bvalue="([^"]*)"/);if(v)el.value=v[1];this.append(el)}}
 append(...els){for(const e of els){if(typeof e==='string')continue;e.parentElement=this;this.children.push(e);if(e.tagName==='BUTTON')buttons.push(e)}}
 replaceChildren(...x){this.children=[];this.append(...x)}
 after(...x){(this.parentElement||this).append(...x)}
 before(...x){(this.parentElement||this).append(...x)}
 querySelector(){return this._fake??=new El('button')}
 querySelectorAll(selector){return selector==='form'?this.children.filter(e=>e.tagName==='FORM'):this.children.filter(e=>e.tagName==='BUTTON')}
 reset(){} scrollIntoView(){} setAttribute(){} removeAttribute(){} addEventListener(){} remove(){} click(){return this.onclick?.()}
}
const body=new El();body.innerHTML=fs.readFileSync(new URL('./public/index.html',import.meta.url),'utf8');
globalThis.document={getElementById:id=>nodes.get(id)||null,createElement:t=>new El(t),createTextNode:t=>({textContent:t}),activeElement:null,body,head:new El(),addEventListener(){}};
globalThis.location={search:'?admin=1',hash:'',href:'https://pedro-du-corte.web.app/?admin=1'};
globalThis.window={open:(...args)=>{globalThis.lastOpen=args}};
globalThis.confirm=()=>true;globalThis.prompt=()=> 'Pix';
globalThis.auditState=new Map();
globalThis.auditNodes=nodes;
globalThis.auditButtons=buttons;
let source=fs.readFileSync(new URL('./public/app.js',import.meta.url),'utf8');
source=source.slice(0,source.indexOf('init().catch(e=>'));
source+=`
const audit={};
db={};doc=(base,...parts)=>base?.path?base.path+'/'+(parts.join('/')||cardToken()):parts.join('/');collection=(base,...parts)=>({path:parts.join('/')});serverTimestamp=()=>Date.now();query=(r,...filters)=>({...r,filters});where=(field,op,value)=>({field,op,value});orderBy=()=>({});limit=()=>({});
const snap=k=>({id:k.split('/').at(-1),exists:()=>auditState.has(k),data:()=>structuredClone(auditState.get(k)),ref:k});
const sync=()=>{proData=structuredClone(auditState.get('fidelidade_gestao/recursosPro')||{});clients=[...auditState.entries()].filter(([k])=>/^fidelidade_clientes\\/[^/]+$/.test(k)).map(([k,v])=>({id:k.split('/').at(-1),...v}));};
getDocsFromServer=async q=>({docs:[...auditState.keys()].filter(k=>k.startsWith(q.path+'/')&&k.split('/').length===q.path.split('/').length+1&&(q.filters||[]).every(f=>!f.op||(f.op==='=='?auditState.get(k)[f.field]===f.value:f.op==='>='?auditState.get(k)[f.field]>=f.value:auditState.get(k)[f.field]<=f.value))).map(snap)});
runTransaction=async(_,fn)=>{const changes=[];let wrote=false;const res=await fn({get:async k=>{if(wrote)throw Error('Leitura após escrita');return snap(k)},set:(r,v,o)=>{wrote=true;changes.push([r,v,o])},update:(r,v)=>{wrote=true;changes.push([r,v,{merge:true}])},delete:r=>{wrote=true;changes.push([r,null])}});for(const [r,v,o] of changes){if(v===null)auditState.delete(r);else auditState.set(r,structuredClone(o?.merge?{...auditState.get(r),...v}:v))}sync();return res};
setDoc=async(r,v,o)=>{auditState.set(r,o?.merge?{...auditState.get(r),...v}:v);sync()};
for(const id of ['loyaltyPanel','agendaPanel','servicesPanel','duePanel','financePanel','cfgBarbaGoal','cfgBarbaReward','cfgComboGoal','cfgComboReward'])if(!$(id)){const e=document.createElement('div');e.id=id;document.body.append(e)}
proSetup();proReady=true;servicesReady=true;configReady=true;agendaReady=true;planReady=true;services=BASE_SERVICES.map(x=>({...x}));
const day=todayBR();const first={nome:'Teste A',telefone:'11999990001',token:'a'.repeat(32),carimbos:0,recompensas:0,total:0,categoriaCliente:'corte',meta:10,premioCiclo:'Corte grátis',premios:[],consentimentoWhatsApp:true};const second={...first,nome:'Teste B',telefone:'11999990002',token:'b'.repeat(32)};
auditState.set('fidelidade_clientes/a',first);auditState.set('fidelidade_clientes/b',second);auditState.set('fidelidade_cartoes/'+first.token,{historico:[],carimbos:0,recompensas:0,total:0});auditState.set('fidelidade_cartoes/'+second.token,{historico:[],carimbos:0,recompensas:0,total:0});auditState.set('fidelidade_gestao/servicos',{itens:services});auditState.set('fidelidade_gestao/recursosPro',{});sync();
audit.val=(id,v)=>{$(id).value=String(v)};audit.check=(id,v)=>{$(id).checked=v};audit.get=id=>$(id);audit.submit=id=>$(id).onsubmit({preventDefault(){}});audit.msg=()=>$('notice').textContent;audit.open=t=>{proOpen(t)};audit.sync=sync;audit.render=proRender;audit.fill=proProductFill;audit.opts=proAppointments;audit.report=proReport;audit.reverse=proReverseFinance;audit.day=day;audit.proData=()=>proData;audit.goals=()=>proReportMonthLoaded;audit.buttons=()=>auditButtons;audit.profile=proProfileFill;
audit.pay=proPayExpense;audit.noShow=proNoShow;audit.backup=proBackup;audit.csv=proExportCSV;proDownload=(name,content,type)=>{globalThis.auditExport={name,content,type}};audit.setAgenda=a=>{agendaState=a;auditState.set('fidelidade_gestao/agenda',a)};
setupClientProfiles();
audit.selectProfile=id=>{profileReset();selectedId=id;profileId=id;profileLoaded=true;profileData=structuredClone(auditState.get('fidelidade_clientes/'+id+'/ficha/privada')||{});profileFill();profileRender();};
audit.profileData=()=>profileData;audit.profilePhoto=async()=>{profileCompressPhoto=async()=>'data:image/jpeg;base64,AA==';await profileAddPhoto(profileId,{},'Degradê');};
audit.profileRemovePhoto=profileRemovePhoto;audit.profileDebtStatus=profileSetDebt;audit.profileCouponFill=profileCouponFill;
auditState.set('fidelidade_gestao/agenda',{ativo:false,horarios:[]});audit.campaignRecipients=campaignRecipients;audit.vipRules=vipRules;audit.automaticVip=automaticVip;audit.galleryPhotos=galleryPhotos;audit.quickSelect=id=>{selectedId=id;renderQuickServices();};audit.quickServices=()=>services;audit.quickSetServices=list=>{services=list;renderQuickServices();};audit.quickOpen=openQuickServices;audit.menuSetup=()=>{if(!$('managementNav')){const nav=document.createElement('div');nav.id='managementNav';document.body.append(nav);}setupPremiumAdmin();};audit.screen=()=>adminCurrent;audit.scan=diagnosticScan;audit.fee=saveFinanceFee;audit.totals=financeTotals;audit.periods=financialPeriods;audit.projection=goalProjection;audit.receipt=readReceipt;audit.openReceipt=openReceipt;audit.loginForTest=()=>{auth={currentUser:{email:adminEmail,emailVerified:true,providerData:[{providerId:'google.com'}]}};$('admin').hidden=false;};audit.clientIssues=diagnosticClientIssues;audit.cardIssue=diagnosticCardIssue;audit.correctValue=correctRecordedAmount;audit.expenseEdit=proExpenseEdit;audit.couponEdit=proCouponEdit;audit.historyRows=(id,rows)=>renderHistory(id,rows);audit.archive=archiveClient;audit.restore=restoreClient;audit.split=splitAmounts;audit.cash=cashBalance;audit.personalTotals=personalTotals;audit.savePersonal=savePersonal;audit.changePersonal=changePersonal;audit.promoActive=activePromo;audit.parsePromo=parsePromo;audit.birthdays=birthdayRows;audit.readyClients=()=>{clientsReady=true;};audit.enroll=submitEnrollment;audit.activate=activateEnrollment;audit.fingerprint=inviteFingerprint;audit.reject=rejectEnrollmentData;globalThis.audit=audit;
`;
source=source.replace(/from '(\.\/[^']+)'/g,(_,p)=>"from '"+new URL('./public/'+p.slice(2),import.meta.url).href+"'");
await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const a=globalThis.audit,db=globalThis.auditState;
const val=(id,v)=>a.val(id,v), submit=async(id,pattern)=>{await a.submit(id);assert.match(a.msg(),pattern)};
let testCount=0;const test=async(name,fn)=>{await fn();testCount++;console.log('OK '+name)};
await test('Botão Gestão completa e todos os formulários vinculados',async()=>{assert(a.buttons().some(b=>b.textContent==='Gestão completa'&&typeof b.onclick==='function'));for(const id of ['proVisit','proCloseForm','proGoals','proSettings','proCouponForm','proReferral','proWaitForm','proProduct','proProductSale','proProfile','proExpense'])assert.equal(typeof a.get(id).onsubmit,'function',id);a.open('atendimento');assert.equal(a.get('proPanel').hidden,false)});
await test('Cupom e indicação com restrição ao cliente',async()=>{a.open('cupons');val('proCode','AUDIT10');val('proDiscount',10);val('proCouponLimit',1);val('proCouponEnd',a.day);await submit('proCouponForm',/Cupom salvo/);val('proReferrer','a');val('proReferred','b');val('proRefDiscount',10);await submit('proReferral',/Indicação confirmada/);const p=a.proData();assert.equal(p.cupons.length,2);a.open('atendimento');val('proClient','b');a.opts();assert.equal(a.get('proCoupon').options.some(o=>o.value===p.cupons[1].id),false);val('proClient','a');a.opts();assert.equal(a.get('proCoupon').options.some(o=>o.value===p.cupons[1].id),true)});
await test('Atendimento com desconto, carimbo e agendamento em uma transação',async()=>{const p=a.proData();a.setAgenda({ativo:false,horarios:[{id:'slot',dia:a.day,hora:'10:00',fim:'10:30',status:'reservado',telefone:'11999990001',nome:'Teste A',servico:'Corte'}]});val('proClient','a');val('proService','corte');val('proVisitType','avulso');val('proValue','45');val('proMethod','Pix');val('proCoupon',p.cupons[0].id);val('proAppointment','slot');a.check('proStamp',true);await submit('proVisit',/Atendimento finalizado/);assert.equal(db.get('fidelidade_clientes/a').carimbos,1);assert.equal(db.get('fidelidade_cartoes/'+'a'.repeat(32)).carimbos,1);assert.equal(db.get('fidelidade_gestao/agenda').horarios[0].status,'concluido');assert.equal([...db.entries()].find(([k])=>k.startsWith('fidelidade_financeiro/atendimento-'))[1].valor,4050);});
await test('Estoque, venda e bloqueio de edição desatualizada',async()=>{a.open('estoque');val('proProductName','Pomada');val('proProductPrice','20');val('proProductCost','10');val('proProductQty',3);val('proProductMin',1);await submit('proProduct',/Produto salvo/);const p=a.proData().produtos[0];a.fill(p);val('proSaleProduct',p.id);val('proSaleQty',2);val('proSaleMethod','Pix');await submit('proProductSale',/Venda registrada/);assert.equal(a.proData().produtos[0].qtd,1);await submit('proProduct',/Estoque mudou/);await submit('proProductSale',/Estoque insuficiente/);const [k,v]=[...db.entries()].find(([k,v])=>v.origem==='produto');a.reverse({...v,id:k.split('/').at(-1)});await new Promise(r=>setTimeout(r,0));assert.equal(a.proData().produtos[0].qtd,3);assert.equal(db.get(k).estornado,true)});
await test('Fila e ficha privada',async()=>{a.open('fila');val('proWaitClient','a');val('proWaitNote','amanhã');await submit('proWaitForm',/adicionado à fila/);assert.equal(a.proData().fila.length,1);a.open('ficha');val('proProfileClient','a');val('proProfileNote','Degradê');val('proRating','5');val('proReviewNote','Ótimo');await submit('proProfile',/Ficha salva/);assert.equal(db.get('fidelidade_clientes/a').fichaPro.nota,5);assert.equal(db.get('fidelidade_cartoes/'+'a'.repeat(32)).fichaPro,undefined);val('proProfileClient','b');a.profile();assert.equal(a.get('proProfileNote').value,'');});
await test('Despesa recorrente e metas do caixa',async()=>{a.open('despesas');val('proExpenseName','Aluguel');val('proExpenseValue','400');val('proExpenseDay',10);await submit('proExpense',/Despesa cadastrada/);assert.equal(a.proData().despesas[0].valor,40000);a.open('caixa');val('proCloseDay',a.day);await a.report();assert.equal(a.goals(),a.day.slice(0,7));val('proCounted','0');await submit('proCloseForm',/Fechamento registrado/);val('proDaily','100');val('proMonthly','3000');await submit('proGoals',/Metas salvas/);assert.equal(a.proData().metas.mensal,300000)});
await test('Relatórios: período errado não herda valores',async()=>{a.open('relatorios');val('proReportMonth','2020-01');await a.report();assert.equal(a.goals(),'2020-01');assert.match(a.get('proCharts').children[0].children[0].children[1].textContent,/Receitas R\$\s*0,00/);});
await test('Desativar e reativar funções',async()=>{a.open('config');a.check('pro-enable-estoque',false);await submit('proSettings',/Preferências salvas/);a.open('estoque');assert.equal(a.get('pro-estoque').hidden,true);a.open('config');a.check('pro-enable-estoque',true);await submit('proSettings',/Preferências salvas/);a.open('estoque');assert.equal(a.get('pro-estoque').hidden,false)});
await test('Recebimento de despesa recorrente sem duplicação',async()=>{a.open('despesas');const r=a.proData().despesas[0];a.pay(r);await new Promise(r=>setTimeout(r,0));assert.match(a.msg(),/Pagamento registrado/);a.pay(r);await new Promise(r=>setTimeout(r,0));assert.match(a.msg(),/já paga/);assert.equal([...db.values()].filter(v=>v.origem==='fixa').length,1)});
await test('Exportações JSON e CSV com dados fictícios',async()=>{await a.backup();assert.match(auditExport.name,/\.json$/);assert.equal(JSON.parse(auditExport.content).fidelidade_clientes.length,2);assert(Array.isArray(JSON.parse(auditExport.content).fidelidade_convites));assert(Array.isArray(JSON.parse(auditExport.content).fidelidade_inscricoes));await a.csv();assert.match(auditExport.name,/\.csv$/);assert.match(auditExport.content,/descricao;valor/)});
await test('Uso do plano não cobra mensalidade novamente e resgate não carimba',async()=>{const c=db.get('fidelidade_clientes/a');const plano={nome:'Mensal',preco:10000,servico:'Corte',limite:4,usados:0,pago:true,cancelado:false,inicio:a.day,fim:'2099-01-01',carimba:true};db.set('fidelidade_clientes/a',{...c,plano});a.sync();a.setAgenda({ativo:false,horarios:[]});a.open('atendimento');val('proClient','a');val('proService','corte');val('proVisitType','plano');val('proValue','0');val('proMethod','Pix');val('proCoupon','');val('proAppointment','');const count=[...db.keys()].filter(k=>k.startsWith('fidelidade_financeiro/')).length;await submit('proVisit',/Atendimento finalizado/);const after=db.get('fidelidade_clientes/a');assert.equal(after.plano.usados,1);assert.equal(after.carimbos,c.carimbos+1);assert.equal([...db.keys()].filter(k=>k.startsWith('fidelidade_financeiro/')).length,count);db.set('fidelidade_clientes/a',{...after,recompensas:1,premios:[{nome:'Corte grátis',quantidade:1}]});a.sync();val('proClient','a');val('proService','corte');val('proVisitType','premio');val('proValue','0');await submit('proVisit',/Atendimento finalizado/);assert.equal(db.get('fidelidade_clientes/a').recompensas,0);assert.equal(db.get('fidelidade_clientes/a').carimbos,after.carimbos);});

await test('Ficha individual: dados privados e publicação opcional',async()=>{a.selectProfile('a');val('profileVip','Ouro');val('profileBenefit','Desconto de aniversário');val('profilePreference','Degradê baixo');val('profileRating',5);val('profileReview','Cliente prefere acabamento natural');a.check('profilePublic',true);await submit('profileDetailsForm',/Ficha e benefícios salvos/);const priv=db.get('fidelidade_clientes/a/ficha/privada'),card=db.get('fidelidade_cartoes/'+'a'.repeat(32));assert.equal(priv.nivel,'Ouro');assert.deepEqual(card.beneficiosCliente,{nivel:'Ouro',beneficio:'Desconto de aniversário'});assert.equal(card.fichaPro,undefined);assert.equal(db.get('fidelidade_clientes/a').fichaPro.preferencias,'Degradê baixo');a.selectProfile('a');a.check('profilePublic',false);await submit('profileDetailsForm',/Ficha e benefícios salvos/);assert.equal(db.get('fidelidade_cartoes/'+'a'.repeat(32)).beneficiosCliente,null);a.selectProfile('b');assert.equal(a.get('profilePreference').value,'');});
await test('Fotos privadas: adicionar, isolar por cliente e remover',async()=>{a.selectProfile('a');await a.profilePhoto();const pic=db.get('fidelidade_clientes/a/ficha/privada').fotos[0];assert.equal(pic.legenda,'Degradê');assert.equal(pic.autorizada,true);assert.equal(db.get('fidelidade_cartoes/'+'a'.repeat(32)).fotos,undefined);a.selectProfile('b');assert(!a.profileData().fotos);a.selectProfile('a');a.profileRemovePhoto(pic.id);await new Promise(r=>setTimeout(r,0));assert.equal(db.get('fidelidade_clientes/a/ficha/privada').fotos.length,0);});
await test('Pendência: só entra no caixa após recebimento e não duplica',async()=>{a.selectProfile('a');val('profileDebtDescription','Corte pendente');val('profileDebtAmount','45,00');await submit('profileDebtForm',/Pendência registrada/);const debt=db.get('fidelidade_clientes/a/ficha/privada').pendencias[0];assert.equal(debt.valor,4500);assert(!db.has('fidelidade_financeiro/pendencia-'+debt.id));a.selectProfile('a');a.profileDebtStatus(debt.id,'pago');await new Promise(r=>setTimeout(r,0));assert.equal(db.get('fidelidade_financeiro/pendencia-'+debt.id).valor,4500);assert.equal(db.get('fidelidade_clientes/a/ficha/privada').pendencias[0].status,'pago');a.profileDebtStatus(debt.id,'pago');await new Promise(r=>setTimeout(r,0));assert.equal([...db.keys()].filter(k=>k==='fidelidade_financeiro/pendencia-'+debt.id).length,1);});
await test('Cupom criado na ficha só pode ser aplicado ao cliente correspondente',async()=>{a.selectProfile('a');val('profileCouponPct',15);val('profileCouponLimit',1);val('profileCouponEnd',a.day);await submit('profileCouponForm',/Cupom individual salvo/);const coupon=a.proData().cupons.find(x=>x.codigo.startsWith('VIP-'));assert.equal(coupon.cliente,'a');a.open('atendimento');val('proClient','b');a.opts();assert(!a.get('proCoupon').options.some(o=>o.value===coupon.id));val('proClient','a');a.opts();assert(a.get('proCoupon').options.some(o=>o.value===coupon.id));});


await test('Campanhas respeitam consentimento, categoria e cadastro ativo',async()=>{
 const c={id:'a',telefone:'11999990001',categoriaCliente:'corte',consentimentoWhatsApp:true};
 const list=[c,{...c,id:'b',consentimentoWhatsApp:false},{...c,id:'c',excluindo:true},{...c,id:'d',categoriaCliente:'barba'},{...c,id:'e',telefone:'invalid'}];
 assert.deepEqual(a.campaignRecipients(list,'corte','todos').map(x=>x.id),['a']);
 assert.deepEqual(a.campaignRecipients(list,'todos','todos').map(x=>x.id),['a','d']);
});
await test('VIP automático é opcional, exige metas crescentes e respeita limites',async()=>{
 assert.equal(a.vipRules().ativo,false);assert.equal(a.vipRules({ativo:true,prata:10,ouro:5,diamante:50}).ativo,false);
 const v=a.vipRules({ativo:true,prata:10,ouro:25,diamante:50});
 assert.deepEqual([0,10,25,50].map(x=>a.automaticVip(x,v)),['Bronze','Prata','Ouro','Diamante']);
});
await test('Galeria só publica JPEG autorizado, sem dados privados, no máximo três',async()=>{
 const photo={id:'a'.repeat(32),imagem:'data:image/jpeg;base64,AA==',autorizada:true,legenda:'Corte',telefone:'11999990001'};
 const out=a.galleryPhotos([photo,{...photo,id:'b'.repeat(32),autorizada:false},{...photo,id:'c'.repeat(32),imagem:'https://example.com'},{...photo,id:'d'.repeat(32)},{...photo,id:'e'.repeat(32)},{...photo,id:'f'.repeat(32)}]);
 assert.equal(out.length,3);assert.equal(out[0].telefone,undefined);assert.equal(out[0].legenda,'Corte');
});
console.log(testCount+' grupos de testes concluídos');


await test('Ficha de atendimento: vários serviços, soma e registro único',async()=>{
 a.quickSelect('a');const initial=db.get('fidelidade_clientes/a').carimbos,before=db.size;
 const button=(name)=>a.get('quickServiceButtons').children.find(b=>b.textContent.replace(/^✓ /,'').startsWith(name+' ·'));
 const stale=button('Corte');assert(stale&&!stale.disabled);stale.click();button('Barba').click();button('Sobrancelha').click();
 assert.match(a.get('quickServiceTotal').textContent,/105,00/);assert.equal(db.size,before);assert.equal(db.get('fidelidade_clientes/a').carimbos,initial);
 button('Barba').click();assert.match(a.get('quickServiceTotal').textContent,/60,00/);
 button('Barba').click();assert.match(a.get('quickServiceTotal').textContent,/105,00/);
 a.quickSelect('b');stale.click();assert.match(a.msg(),/Cliente ou serviço indisponível/);assert(a.get('quickContinue').disabled);
 button('Corte').click();button('Barba').click();button('Sobrancelha').click();
 val('proVisitType','premio');val('proCoupon','old-coupon');val('proAppointment','old-appointment');a.check('proStamp',false);
 a.get('quickContinue').click();
 assert.equal(a.get('proClient').value,'b');assert.equal(a.get('proValue').value,'105,00');assert.equal(a.get('proVisitType').value,'avulso');assert(a.get('proVisitType').disabled);assert(a.get('proClient').disabled);assert.match(a.get('proMultiSummary').textContent,/Corte.*Barba|Barba.*Corte/);assert.equal(a.get('proCoupon').value,'');assert.equal(a.get('proAppointment').value,'');assert(a.get('proStamp').checked);
 const count=prefix=>[...db.keys()].filter(k=>k.startsWith(prefix)).length,ledger=count('fidelidade_financeiro/'),visits=count('fidelidade_atendimentos/'),history=count('fidelidade_clientes/b/historico/'),stamps=db.get('fidelidade_clientes/b').carimbos;
 val('proVisitType','plano');await submit('proVisit',/Vários serviços/);assert.equal(db.size,before);val('proVisitType','avulso');
 await submit('proVisit',/Atendimento finalizado/);assert.equal(count('fidelidade_financeiro/'),ledger+1);assert.equal(count('fidelidade_atendimentos/'),visits+1);assert.equal(count('fidelidade_clientes/b/historico/'),history+1);assert.equal(db.get('fidelidade_clientes/b').carimbos,stamps+1);
 const h=[...db.entries()].filter(([k])=>k.startsWith('fidelidade_clientes/b/historico/')).at(-1)[1];assert.deepEqual(new Set(h.servicos),new Set(['Corte','Barba','Sobrancelha']));assert.equal(h.valor,10500);assert.equal(db.get('fidelidade_financeiro/atendimento-'+h.atendimentoId).valor,10500);assert(a.get('quickContinue').disabled);assert(!a.get('proVisitType').disabled);
 button('Barba').click();button('Corte').click();a.get('quickContinue').click();const catalog=a.quickServices();a.quickSetServices(catalog.map(x=>x.id==='barba'?{...x,ativo:false}:x));db.set('fidelidade_gestao/servicos',{itens:a.quickServices()});const after=db.size;await submit('proVisit',/Serviço, cartão ou recurso indisponível/);assert.equal(db.size,after);assert(!button('Barba'));
 a.get('proClose').click();a.get('quickClear').click();button('Corte').click();a.get('quickContinue').click();assert.equal(a.get('proValue').value,'45,00');assert(!a.get('proVisitType').disabled);assert.equal(a.get('proService').value,'corte');
});

await test('Corrigir valor do atendimento: histórico, caixa, carimbos e proteção contra duplicação',async()=>{
 const history=[...db.entries()].filter(([k,v])=>k.startsWith('fidelidade_clientes/b/historico/')&&v.valor===10500).at(-1)[1],visitId=history.atendimentoId,entryId='atendimento-'+visitId,financeKey='fidelidade_financeiro/'+entryId,visitKey='fidelidade_atendimentos/'+visitId,historyKey='fidelidade_clientes/b/historico/'+visitId;
 const client=structuredClone(db.get('fidelidade_clientes/b')),card=structuredClone(db.get('fidelidade_cartoes/'+'b'.repeat(32))),count=db.size;
 a.quickSelect('b');a.historyRows('history',[history]);assert(a.get('history').children[0].children.some(x=>x.textContent==='Editar valor'));
 a.historyRows('cardHistory',[history]);assert(!a.get('cardHistory').children[0].children.some(x=>x.textContent==='Editar valor'));
 globalThis.prompt=()=>'90,00';await a.get('history').children[0].children.find(x=>x.textContent==='Editar valor').click();assert.match(a.msg(),/Valor atualizado/);
 assert.equal(db.get(financeKey).valor,9000);assert.equal(db.get(visitKey).valor,9000);assert.equal(db.get(historyKey).valor,9000);assert.equal(db.get(financeKey).valorOriginal,10500);assert.equal(db.size,count+1);assert.deepEqual(db.get('fidelidade_clientes/b'),client);assert.deepEqual(db.get('fidelidade_cartoes/'+'b'.repeat(32)),card);
 await assert.rejects(a.correctValue({id:entryId,origem:'atendimento',valor:10500},12000),/mudou/);assert.equal(db.get(financeKey).valor,9000);
 await a.correctValue({id:entryId,origem:'atendimento',valor:9000},0);assert.equal(db.get(financeKey).valor,0);assert.equal(db.get(historyKey).valor,0);
 await a.correctValue({id:entryId,origem:'atendimento',valor:0},10500);assert.equal(db.get(financeKey).valor,10500);assert.equal(db.size,count+3);
 db.set(financeKey,{...db.get(financeKey),estornado:true});await assert.rejects(a.correctValue({id:entryId,origem:'atendimento',valor:10500},10000),/estornado/);assert.equal(db.get(historyKey).valor,10500);
 const manual='fidelidade_financeiro/manual-audit';db.set(manual,{tipo:'receita',origem:'manual',valor:5000,estornado:false});await a.correctValue({id:'manual-audit',origem:'manual',valor:5000},4500);assert.equal(db.get(manual).valor,4500);await assert.rejects(a.correctValue({id:'manual-audit',origem:'manual',valor:4500},0),/Estornar/);
});

await test('Editar despesa fixa e cupom sem alterar pagamentos ou usos anteriores',async()=>{
 const expense=a.proData().despesas[0],receipt=[...db.entries()].find(([k,v])=>v.origem==='fixa');a.open('despesas');a.expenseEdit(expense);val('proExpenseName','Aluguel atualizado');val('proExpenseValue','450');val('proExpenseDay',12);await submit('proExpense',/Despesa atualizada/);
 assert.equal(a.proData().despesas.length,1);assert.equal(a.proData().despesas[0].id,expense.id);assert.equal(a.proData().despesas[0].valor,45000);assert.deepEqual(db.get(receipt[0]),receipt[1]);
 const coupon=a.proData().cupons.find(c=>c.codigo==='AUDIT10');a.open('cupons');a.couponEdit(coupon);val('proDiscount',15);val('proCouponLimit',2);await submit('proCouponForm',/Cupom salvo/);const updated=a.proData().cupons.find(c=>c.id===coupon.id);assert.equal(updated.percentual,15);assert.equal(updated.usos,coupon.usos);assert.equal(updated.codigo,coupon.codigo);assert.equal(updated.ativo,coupon.ativo);
});

await test('Menu ADM organizado: navegação exclusiva por assunto e retorno ao início',async()=>{
 a.menuSetup();const ids=['managementNav','premiumOverview','adminQuickStats','operationalAlerts','customerRegisterPanel','customerListPanel','invitePanel','details'];const visible=()=>ids.filter(id=>a.get(id).dataset.adminOff==='false');
 assert.equal(a.screen(),'home');assert.deepEqual(visible(),['managementNav']);
 const menu=a.get('managementNav');assert.equal(menu.children.length,4);
 const tiles=menu.children.flatMap(g=>g.children[1].children);assert(tiles.length>=20);assert(tiles.every(b=>typeof b.onclick==='function'));
 const open=label=>tiles.find(b=>b.children[1].textContent===label).click();
 open('Cadastrar cliente');assert.deepEqual(visible(),['customerRegisterPanel']);assert.equal(a.get('adminPageTitle').textContent,'Novo cliente');
 a.get('adminBack').click();assert.deepEqual(visible(),['managementNav']);
 open('Clientes e fichas');assert.deepEqual(visible(),['customerListPanel']);
 a.get('details').hidden=false;assert.equal(a.get('details').dataset.adminOff,'true');
 a.get('navDashboard').click();open('Cartões e QR Code');assert.deepEqual(visible(),['invitePanel']);
 a.get('navDashboard').click();open('Visão geral');assert.deepEqual(visible(),['premiumOverview','adminQuickStats']);
 a.get('navDashboard').click();open('Pendências e avisos');assert.deepEqual(visible(),['operationalAlerts']);
 a.get('navDashboard').click();open('Estoque e vendas');assert.equal(a.get('proPanel').hidden,false);assert.equal(a.get('pro-estoque').hidden,false);assert.deepEqual(visible(),[]);assert.equal(a.get('pro-atendimento').hidden,true);
 a.get('proClose').click();assert.equal(a.get('proPanel').hidden,true);assert.deepEqual(visible(),['managementNav']);
 a.get('navVisit').click();assert.equal(a.get('pro-atendimento').hidden,false);assert.equal(a.get('pro-estoque').hidden,true);a.get('navClients').click();assert.equal(a.get('proPanel').hidden,true);assert.deepEqual(visible(),['customerListPanel']);
});

await test('Diagnóstico dos dois sistemas detecta problemas sem gravar dados',async()=>{
 const count=db.size,original=JSON.stringify([...db.entries()]),html=fs.readFileSync(new URL('./public/index.html',import.meta.url),'utf8'),js=fs.readFileSync(new URL('./public/app.js',import.meta.url),'utf8'),css=fs.readFileSync(new URL('./public/style.css',import.meta.url),'utf8');
 const c={nome:'Teste',telefone:'11999999999',token:'c'.repeat(32),carimbos:1,recompensas:0,total:1};let broken=false;
 const io={read:async(...path)=>({exists:()=>true,data:()=>path[0]==='fidelidade_config'?{}:broken?{carimbos:2,recompensas:0,total:1,telefone:c.telefone}:{carimbos:1,recompensas:0,total:1}}),list:async(name,max,day)=>({docs:(name==='fidelidade_clientes'?(broken?[c,{...c}]:[c]):[{tipo:'receita',valor:broken?-1:4500,dia:a.day}]).map(x=>({data:()=>x}))}),fetch:async(path,kind)=>kind==='html'?html:kind==='js'?js:css,bound:()=>true,ready:()=>({config:true,clientes:true,servicos:true,planos:true,agenda:true,gestao:true})};
 const rows=await a.scan('both',()=>{},io);assert(rows.some(r=>r.area==='ADM'));assert(rows.some(r=>r.area==='Cliente'));assert(rows.every(r=>r.status==='ok'),JSON.stringify(rows));
 broken=true;const bad=await a.scan('both',()=>{},io);assert(bad.some(r=>r.title.includes('duplicados')&&r.status==='error'));assert(bad.some(r=>r.title.includes('cartões (até')&&r.status==='error'));assert(bad.some(r=>r.title.includes('Lançamentos')&&r.status==='error'));assert.equal(db.size,count);assert.equal(JSON.stringify([...db.entries()]),original);
 const pub=await a.scan('public',()=>{},io);assert(!pub.some(r=>r.area==='ADM'));
 const tile=a.get('managementNav').children.flatMap(g=>g.children[1].children).find(b=>b.children[1].textContent==='Buscar erros e falhas');tile.click();assert.equal(a.get('diagnosticsPanel').dataset.adminOff,'false');assert.equal(a.get('managementNav').dataset.adminOff,'true');assert.equal(typeof a.get('diagnosticBoth').onclick,'function');a.get('adminBack').click();assert.equal(a.get('diagnosticsPanel').dataset.adminOff,'true');
});

await test('Taxas, lucro de caixa, períodos, metas e comprovante com histórico seguro',async()=>{
 const row=[...db.entries()].find(([k,v])=>k.startsWith('fidelidade_financeiro/atendimento-')&&!v.estornado&&v.valor>0);
 assert(row);const [key,old]=row,id=key.split('/').at(-1),visitId=old.atendimentoId,client=db.get('fidelidade_atendimentos/'+visitId).cliente,card=structuredClone(db.get('fidelidade_clientes/'+client));
 const entry={...old,id};const count=[...db.keys()].filter(k=>k.startsWith('fidelidade_auditoria/')).length;
 await a.fee(entry,125);assert.equal(db.get(key).taxa,125);assert.equal([...db.keys()].filter(k=>k.startsWith('fidelidade_auditoria/')).length,count+1);await assert.rejects(a.fee(entry,200),/alterado/);
 assert.deepEqual(a.totals([{tipo:'receita',valor:10000,taxa:250},{tipo:'despesa',valor:3000},{tipo:'receita',valor:1000,taxa:100,estornado:true}]),{entrada:10000,saida:3000,taxas:250,saldo:6750});
 assert.deepEqual(a.periods('2026-03-31','mes'),{start:'2026-03-01',end:'2026-03-31',prevStart:'2026-02-01',prevEnd:'2026-02-28'});
 assert.deepEqual(a.periods('2026-01-04','semana'),{start:'2025-12-29',end:'2026-01-04',prevStart:'2025-12-22',prevEnd:'2025-12-28'});
 assert.deepEqual(a.periods('2024-02-29','ano'),{start:'2024-01-01',end:'2024-02-29',prevStart:'2023-01-01',prevEnd:'2023-03-01'});
 assert.deepEqual(a.projection(300000,100000,4500),{remaining:200000,visits:45});assert.deepEqual(a.projection(300000,350000,4500),{remaining:0,visits:0});
 const receipt=await a.receipt(visitId,client);assert.match(receipt.text,/COMPROVANTE DE ATENDIMENTO PAGO/);assert.match(receipt.text,/Valor recebido/);assert.equal(receipt.phone,card.telefone);assert(!receipt.text.includes('Taxa'));assert.deepEqual(db.get('fidelidade_clientes/'+client),card);
 await assert.rejects(a.receipt(visitId,'outro'),/indisponível/);
 await assert.rejects(a.correctValue({id,origem:'atendimento',valor:old.valor},100),/taxa/);
 const audit=[...db.values()].find(v=>v.tipo==='taxa'&&v.entradaId===id);assert.equal(audit.antes,0);assert.equal(audit.depois,125);
});

await test('Telas de resultados, auditoria e comprovante acessíveis pelo ADM',async()=>{
 a.loginForTest();a.get('navDashboard').click();const tiles=a.get('managementNav').children.flatMap(g=>g.children[1].children);const open=label=>tiles.find(b=>b.children[1].textContent===label).click();
 open('Resultados e metas');await new Promise(r=>setTimeout(r,0));assert.equal(a.get('resultsPanel').dataset.adminOff,'false');assert.equal(a.get('resultsSummary').children.length,4);assert.match(a.get('resultsStatus').textContent,/Comparado/);assert.match(a.get('goalProjection').textContent,/Meta:/);
 a.get('navDashboard').click();open('Histórico de alterações');await new Promise(r=>setTimeout(r,0));assert.equal(a.get('auditPanel').dataset.adminOff,'false');assert(a.get('financeAuditList').children.length>0);
 const receipt=[...db.values()].find(v=>v.origem==='atendimento'&&!v.estornado&&v.valor>0);await a.openReceipt(receipt.atendimentoId);assert.equal(a.get('receiptPanel').dataset.adminOff,'false');assert(!a.get('receiptCopy').disabled);assert.match(a.get('receiptText').textContent,/COMPROVANTE/);assert.equal(a.get('auditPanel').dataset.adminOff,'true');
 a.get('navDashboard').click();assert.equal(a.get('receiptPanel').dataset.adminOff,'true');
});

await test('Pagamento dividido: valores exatos, caixa, comprovante e edição sem duplicidade',async()=>{
 a.open('atendimento');val('proClient','a');val('proService','corte');val('proVisitType','avulso');val('proValue','45');val('proMethod','Dividido');val('proCoupon','');val('proAppointment','');a.check('proStamp',false);val('proSplit0','20');val('proSplit1','24');val('proSplit2','');val('proSplit3','');
 const keys=new Set(db.keys());await submit('proVisit',/somem exatamente/);assert.deepEqual(new Set(db.keys()),keys);
 val('proSplit1','25');await submit('proVisit',/Atendimento finalizado/);
 const fresh=[...db.entries()].filter(([k])=>!keys.has(k)&&k.startsWith('fidelidade_financeiro/atendimento-'));assert.equal(fresh.length,1);const [key,row]=fresh[0];assert.equal(row.valor,4500);assert.deepEqual(row.pagamentos,[{meio:'Pix',valor:2000},{meio:'Dinheiro',valor:2500}]);assert.equal(a.cash([row]),2500);assert.match((await a.receipt(row.atendimentoId,'a')).text,/Pix.*Dinheiro/);
 await a.correctValue({...row,id:key.split('/').at(-1)},5000,['20','30','','']);assert.equal(db.get(key).valor,5000);assert.equal(a.cash([db.get(key)]),3000);assert.equal(db.get('fidelidade_clientes/a/historico/'+row.atendimentoId).pagamentos[1].valor,3000);assert.equal(db.get('fidelidade_atendimentos/'+row.atendimentoId).valor,5000);
 await assert.rejects(a.fee({...db.get(key),id:key.split('/').at(-1)},2500),/taxa maior/);
});
await test('Lixeira recupera cartão, eventos e telefone sem perda',async()=>{
 const original=structuredClone(db.get('fidelidade_clientes/b')),key='fidelidade_cartoes/'+original.token,card=structuredClone(db.get(key));const before=[...db.entries()].filter(([k])=>k.startsWith('fidelidade_clientes/b/historico/'));
 await a.archive('b',original.token);assert(db.get('fidelidade_clientes/b').arquivado);assert(!db.has(key));assert(db.has('fidelidade_lixeira/b'));assert.equal(db.get('fidelidade_telefones/'+original.telefone).cliente,'b');assert.deepEqual([...db.entries()].filter(([k])=>k.startsWith('fidelidade_clientes/b/historico/')),before);
 await assert.rejects(a.archive('b',original.token),/indisponível/);
 a.readyClients();a.get('navDashboard').click();const tiles=a.get('managementNav').children.flatMap(g=>g.children[1].children);tiles.find(b=>b.children[1].textContent==='Lixeira de clientes').click();const restore=a.get('trashList').children[0].children.find(x=>x.textContent==='Restaurar');assert.equal(typeof restore.onclick,'function');await restore.click();
 assert.deepEqual(db.get(key),card);assert.equal(db.get('fidelidade_clientes/b').arquivado,false);assert(!db.has('fidelidade_lixeira/b'));await assert.rejects(a.restore('b',original.token),/recuperar/);
});
await test('Finanças pessoais isoladas e promoção limitada às datas',async()=>{
 const before=[...db.entries()].filter(([k])=>k.startsWith('fidelidade_financeiro/'));const id=await a.savePersonal({tipo:'despesa',descricao:'Teste',valor:2000,dia:a.day});await a.changePersonal(id,2000,2500);assert.equal(db.get('fidelidade_pessoal/'+id).valor,2500);await a.changePersonal(id,2500,2500,true);assert.deepEqual(a.personalTotals([{valor:10000,tipo:'receita'},{valor:1000,tipo:'retirada'},{valor:3000,tipo:'despesa'},db.get('fidelidade_pessoal/'+id)]),{receitas:10000,retiradas:1000,despesas:3000,saldo:8000});assert.deepEqual([...db.entries()].filter(([k])=>k.startsWith('fidelidade_financeiro/')),before);
 const p=a.parsePromo({ativa:true,titulo:'Corte',texto:'Oferta',inicio:'2026-12-01',fim:'2026-12-31'});assert(a.promoActive(p,'2026-12-01'));assert(!a.promoActive(p,'2027-01-01'));assert(!a.parsePromo({...p,fim:'2026-11-01'}).ativa);assert.equal(a.birthdays([{aniversario:'12-31'},{aniversario:'12-02',excluindo:true},{aniversario:'11-15'}],'12').length,1);
});

await test('Jornada fictícia de cliente: convite, cadastro, bloqueio duplicado, fidelidade, recompensa e recuperação',async()=>{
 const id='c'.repeat(32),token='d'.repeat(32),dup='e'.repeat(32),reject='f'.repeat(32);
 const details={nome:'Cliente Simulado',telefone:'11988887777',nascimento:'2000-02-29',consentimentoWhatsApp:false};
 const makeInvite=t=>{db.set('fidelidade_cartoes/'+t,{cadastroPendente:true,cadastroEnviado:false});db.set('fidelidade_convites/'+t,{status:'pendente'});};
 makeInvite(token);await a.enroll(token,details);assert.equal(db.get('fidelidade_cartoes/'+token).cadastroEnviado,true);assert(!Object.hasOwn(db.get('fidelidade_cartoes/'+token),'telefone'));assert.equal(db.get('fidelidade_inscricoes/'+token).nascimento,details.nascimento);
 await assert.rejects(a.enroll(token,details),/utilizado/);await assert.rejects(a.activate(token,details,'corte',id,null),/alterado/);
 await a.activate(token,details,'corte',id,a.fingerprint(details));assert.equal(db.get('fidelidade_telefones/'+details.telefone).cliente,id);assert(!db.has('fidelidade_inscricoes/'+token));assert.equal(db.get('fidelidade_cartoes/'+token).carimbos,0);assert.equal(db.get('fidelidade_cartoes/'+token).nomeExibicao,'Cliente');assert(!Object.hasOwn(db.get('fidelidade_cartoes/'+token),'nascimento'));
 makeInvite(dup);await a.enroll(dup,details);await assert.rejects(a.activate(dup,details,'corte','1'.repeat(32),a.fingerprint(details)),/Já existe/);await a.reject(dup);assert(!db.has('fidelidade_cartoes/'+dup));assert.equal(db.get('fidelidade_convites/'+dup).status,'recusado');assert(db.has('fidelidade_inscricoes/'+dup));
 makeInvite(reject);await assert.rejects(a.enroll(reject,{...details,nascimento:'2026-02-30'}),/nascimento/);
 const goal=db.get('fidelidade_clientes/'+id).meta;assert(goal>=1&&goal<=30);const existing=[...db.keys()].filter(k=>k.startsWith('fidelidade_financeiro/atendimento-')).length;
 for(let i=0;i<goal;i++){a.open('atendimento');val('proClient',id);val('proService','corte');val('proVisitType','avulso');val('proValue','45');val('proMethod','Pix');val('proCoupon','');val('proAppointment','');a.check('proStamp',true);await submit('proVisit',/Atendimento finalizado/);}
 assert.equal(db.get('fidelidade_clientes/'+id).recompensas,1);assert.equal(db.get('fidelidade_cartoes/'+token).recompensas,1);assert.equal(db.get('fidelidade_cartoes/'+token).carimbos,0);
 a.open('atendimento');val('proClient',id);val('proService','corte');val('proVisitType','premio');val('proValue','0');val('proMethod','Pix');val('proCoupon','');val('proAppointment','');a.check('proStamp',false);await submit('proVisit',/Atendimento finalizado/);
 assert.equal(db.get('fidelidade_cartoes/'+token).recompensas,0);assert.equal([...db.keys()].filter(k=>k.startsWith('fidelidade_financeiro/atendimento-')).length,existing+goal);
 await a.archive(id,token);assert(!db.has('fidelidade_cartoes/'+token));await a.restore(id,token);assert.equal(db.get('fidelidade_cartoes/'+token).recompensas,0);
});
await test('Cópia criptografada não expõe dados, valida senha e detecta adulteração',async()=>{
 const {encryptBackup,decryptBackup}=await import('./public/backup.mjs');const plain={fidelidade_clientes:[{nome:'Cliente fictício',telefone:'11988887777'}]};const pw='senha-longa-ficticia-123';const payload=await encryptBackup(plain,pw);assert(!JSON.stringify(payload).includes('11988887777'));assert.deepEqual(await decryptBackup(payload,pw),plain);await assert.rejects(decryptBackup(payload,'senha-errada-ficticia'),/Senha incorreta/);await assert.rejects(decryptBackup({...payload,dados:(payload.dados[0]==='A'?'B':'A')+payload.dados.slice(1)},pw),/danificado/);await assert.rejects(encryptBackup(plain,'curta'),/12 caracteres/);
});
