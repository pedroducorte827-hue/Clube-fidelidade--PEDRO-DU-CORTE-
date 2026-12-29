// Preferências editáveis: somente texto, limites e opções previamente definidos.
export const MESSAGE_DEFAULTS=Object.freeze({
 obrigado:'Olá, {nome}! Obrigado por escolher nossa barbearia. Seu visual merece sempre o melhor! {registro} Esperamos você novamente!',
 retorno15:'Fala, {nome}! {servico} Estamos esperando você. Venha aproveitar seu cartão fidelidade! 💈',
 retorno30:'Fala, {nome}! {servico} Estamos esperando você. Venha aproveitar seu cartão fidelidade! 💈',
 aniversario:'Parabéns, {nome}! 🎉 Desejamos um feliz aniversário e um ano de muitas conquistas. Conte sempre com o {barbearia}!',
 perto:'Olá, {nome}! 💈 Faltam apenas {faltam} carimbo(s) para ganhar {recompensa}. Venha completar seu cartão!',
 premio:'Parabéns, {nome}! 🎉 Você completou seu cartão fidelidade! {premioTexto} Venha resgatar seu prêmio!',
 planoVencido:'Olá, {nome}! Seu plano {plano} terminou. Quer renovar e continuar aproveitando seus atendimentos? Fale comigo para combinar a renovação.',
 planoPendente:'Olá, {nome}! A mensalidade do plano {plano} está pendente no nosso sistema. Se já pagou, pode me avisar para eu conferir? Obrigado!',
 planoProximo:'Olá, {nome}! Seu plano {plano} vence em {vencimento}. Quer combinar a renovação para continuar aproveitando seus benefícios?'
});
export const MESSAGE_LABELS=Object.freeze({obrigado:'Agradecimento',retorno15:'Primeiro lembrete de retorno',retorno30:'Segundo lembrete de retorno',aniversario:'Aniversário',perto:'Próximo da recompensa',premio:'Recompensa disponível',planoVencido:'Plano vencido',planoPendente:'Pagamento pendente',planoProximo:'Plano perto do vencimento'});
export const MESSAGE_VARS=['nome','barbearia','servico','registro','faltam','recompensa','premioTexto','carimbos','meta','plano','vencimento','dias','link'];
export const MESSAGE_PREF_DEFAULTS={primeiro:15,segundo:30,faltam:2,diasPlano:7,templates:MESSAGE_DEFAULTS,enabled:Object.fromEntries(Object.keys(MESSAGE_DEFAULTS).map(k=>[k,true]))};
export function messagePrefs(raw={},strict=false){
 raw=raw&&typeof raw==='object'?raw:{};
 const out={templates:{},enabled:{}};
 for(const [k,min,max] of [['primeiro',1,180],['segundo',2,365],['faltam',1,29],['diasPlano',1,30]]){
  const n=Number(raw[k]);if(!Number.isInteger(n)||n<min||n>max){if(strict)throw Error('Confira os prazos e quantidades dos lembretes.');out[k]=MESSAGE_PREF_DEFAULTS[k];}else out[k]=n;
 }
 if(out.segundo<=out.primeiro){if(strict)throw Error('O segundo lembrete deve ocorrer depois do primeiro.');out.primeiro=15;out.segundo=30;}
 for(const k of Object.keys(MESSAGE_DEFAULTS)){
  const value=typeof raw.templates?.[k]==='string'?raw.templates[k].trim():'';
  const valid=value.length>0&&value.length<=700&&[...value.matchAll(/\{([^{}]+)\}/g)].every(m=>MESSAGE_VARS.includes(m[1]));
  if(!valid&&strict)throw Error('Mensagem inválida: '+MESSAGE_LABELS[k]+'. Confira os campos entre chaves.');
  out.templates[k]=valid?value:MESSAGE_DEFAULTS[k];out.enabled[k]=raw.enabled?.[k]!==false;
 }
 return out;
}
export function renderTemplate(template,vars){return String(template).replace(/\{([a-zA-Z]+)\}/g,(_,k)=>String(Object.hasOwn(vars,k)?vars[k]??'':''));}
export const PUBLIC_DEFAULTS=Object.freeze({eyebrow:'BARBEARIA • PEDRO DU CORTE',title:'Seu estilo, nosso cuidado.',intro:'Corte, barba e acabamento com atenção aos detalhes. Conheça os serviços, confira os preços e fale diretamente com o Pedro.',cardTitle:'Seu cartão VIP',contactTitle:'Vamos cuidar do seu visual?',contactIntro:'Fale diretamente pelo WhatsApp para combinar seu atendimento ou tirar dúvidas.',servicesTitle:'Serviços e preços',plansTitle:'Planos mensais',showServices:true,showPlans:false,showContact:true,accent:'ouro'});
export function publicPrefs(raw={},strict=false){
 raw=raw&&typeof raw==='object'?raw:{};
 const out={};for(const k of ['eyebrow','title','intro','cardTitle','contactTitle','contactIntro','servicesTitle','plansTitle']){
  const max=k.endsWith('Intro')||k==='intro'?350:100;const v=typeof raw[k]==='string'?raw[k].trim():'';
  if(strict&&(!v||v.length>max))throw Error('Preencha todos os textos da página dentro do limite.');
  const old={eyebrow:'CLUBE EXCLUSIVO',title:'Seu próximo corte vale mais.',intro:'Acumule carimbos a cada atendimento válido e acompanhe seus benefícios no cartão digital.',contactTitle:'Faça parte do clube',contactIntro:'Fale com o Pedro para conhecer os planos, solicitar seu cartão ou tirar dúvidas.'};
  out[k]=v&&v.length<=max&&(strict||v!==old[k])?v:PUBLIC_DEFAULTS[k];
 }
 for(const k of ['showServices','showPlans','showContact'])out[k]=k==='showPlans'?raw[k]===true:raw[k]!==false;
 out.accent=['ouro','vermelho','verde','branco'].includes(raw.accent)?raw.accent:'ouro';
 return out;
}

// A seção existe somente quando o ADM autoriza e há pelo menos um plano publicado.
export function plansVisible(prefs,plans,ready=true){return ready===true&&publicPrefs(prefs).showPlans&&Array.isArray(plans)&&plans.length>0;}
export function serviceGroups(services){
 const groups=[{title:'Corte e barba',items:[]},{title:'Acabamento e cuidados',items:[]},{title:'Química e estilo',items:[]},{title:'Outros serviços',items:[]}];
 for(const s of services){const key=String(s.nome||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const i=/corte|barba|navalh/.test(key)?0:/pezinho|sobrancelha|acabamento|hidratacao|limpeza/.test(key)?1:/alisante|alisamento|luzes|nevou|coloracao|platinado|pigmentacao|progressiva/.test(key)?2:3;groups[i].items.push(s);}
 return groups.filter(g=>g.items.length).map(g=>({...g,items:[...g.items].sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'))}));
}
