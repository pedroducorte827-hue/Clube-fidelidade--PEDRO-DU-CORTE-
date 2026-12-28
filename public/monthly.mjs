// Planos mensais: datas locais da barbearia, valores em centavos e limites inteiros.
export function todayBR(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=t=>parts.find(p=>p.type===t).value;return get('year')+'-'+get('month')+'-'+get('day');
}
export function validDay(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;}
export function nextMonth(s){if(!validDay(s))throw Error('Data de início inválida.');const [y,m,d]=s.split('-').map(Number);const target=new Date(Date.UTC(y,m,1));const max=new Date(Date.UTC(target.getUTCFullYear(),target.getUTCMonth()+1,0)).getUTCDate();target.setUTCDate(Math.min(d,max));return target.toISOString().slice(0,10);}
export function parseMoneyBR(raw){const s=String(raw).trim().replace(/^R\$\s*/,'');if(!/^\d{1,6}([,.]\d{1,2})?$/.test(s))throw Error('Informe um valor válido, por exemplo 120,00.');const [a,b='']=s.replace(',','.').split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
export function formatMoney(cents){return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);}
export function validatePlan(input){const nome=String(input.nome||'').trim();const limite=Number(input.limite);const preco=Number(input.preco);const servico=String(input.servico||'Corte');if(!nome||nome.length>80||!Number.isInteger(limite)||limite<1||limite>100||!Number.isSafeInteger(preco)||preco<0||preco>99999999||!['Corte','Barba','Corte ou barba','Corte + barba'].includes(servico))throw Error('Informe nome, quantidade de 1 a 100, serviço e preço válidos.');return {nome,limite,preco,servico,carimba:input.carimba===true,ativo:input.ativo!==false};}
export function makeCycle(plan,id,cycleId,start,paid){const p=validatePlan(plan);if(!p.ativo)throw Error('Este plano está desativado.');if(!validDay(start))throw Error('Data de início inválida.');return {...p,planoId:id,cicloId:cycleId,inicio:start,fim:nextMonth(start),usados:0,pago:paid===true,cancelado:false};}
export function planStatus(p,day=todayBR()){
 if(!p)return 'Sem plano';if(p.cancelado)return 'Cancelado';if(day>=p.fim)return 'Vencido';if(!p.pago)return 'Pagamento pendente';if(day<p.inicio)return 'Aguardando início';if(p.usados>=p.limite)return 'Limite utilizado';return 'Ativo';
}
export function consumePlan(p,day=todayBR()){if(planStatus(p,day)!=='Ativo')throw Error('O plano precisa estar ativo, pago e com atendimentos disponíveis.');return {...p,usados:p.usados+1};}
export function publicPlan(p){if(!p)return null;return {nome:p.nome,servico:p.servico,limite:p.limite,usados:p.usados,inicio:p.inicio,fim:p.fim,pago:p.pago,cancelado:p.cancelado};}
export function formatDay(d){return validDay(d)?d.split('-').reverse().join('/'):'—';}
export function lastValidDay(fim){if(!validDay(fim))return '';const d=new Date(fim+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-1);return d.toISOString().slice(0,10);}
