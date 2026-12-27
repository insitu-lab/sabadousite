(()=>{'use strict';
const cfg=typeof SITE_CONFIG!=='undefined'?SITE_CONFIG:(window.SITE_CONFIG||{});const by=id=>document.getElementById(id);
const form=by('interest-form'),status=by('interest-status'),adminPanel=by('admin-panel'),adminList=by('admin-list');
let sb=null,auth=null,isAdmin=false,busy=false;
const menuBtn=by('menu-toggle'),menuLinks=by('dev-navlinks');
if(menuBtn&&menuLinks){menuBtn.addEventListener('click',()=>{const open=menuLinks.classList.toggle('open');menuBtn.setAttribute('aria-expanded',String(open));menuBtn.setAttribute('aria-label',open?'Fechar menu':'Abrir menu')});menuLinks.addEventListener('click',e=>{if(e.target.closest('a,button')){menuLinks.classList.remove('open');menuBtn.setAttribute('aria-expanded','false');menuBtn.setAttribute('aria-label','Abrir menu')}})}
const say=(el,msg)=>{if(el)el.textContent=msg};
const validHandle=v=>/^[a-z0-9._]{1,30}$/i.test(v);
function entry(row){
 const article=document.createElement('article');article.className='dev-entry';
 const info=document.createElement('div'),name=document.createElement('strong'),message=document.createElement('p'),meta=document.createElement('time');
 name.textContent='@'+row.handle;message.textContent=row.message||'Sem mensagem adicional.';
 meta.textContent=new Date(row.created_at).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
 info.append(name,message,meta);
 const actions=document.createElement('div');actions.className='dev-entry-actions';
 const labels=[['em_analise','Analisar'],['convidado','Convidado'],['arquivado','Arquivar']];
 for(const [value,label] of labels){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',()=>changeStatus(row.id,value,b));actions.append(b)}
 article.append(info,actions);return article;
}
async function loadQueue(){
 if(!isAdmin)return;
 say(by('admin-status'),'Carregando inscrições...');
 const {data,error}=await sb.from('game_interest').select('id,handle,message,status,created_at').order('created_at',{ascending:false}).limit(100);
 if(error){say(by('admin-status'),'Não foi possível carregar. Confira se executou supabase-sabadou-interesses.sql.');return}
 adminList.replaceChildren();
 if(!data.length){say(by('admin-status'),'Ainda não chegaram inscrições.');return}
 data.forEach(row=>adminList.append(entry(row)));
 say(by('admin-status'),data.length+' inscrição(ões) mais recentes.');
}
async function changeStatus(id,value,button){
 button.disabled=true;
 const {error}=await sb.from('game_interest').update({status:value,reviewed_at:new Date().toISOString()}).eq('id',id);
 button.disabled=false;
 if(error){say(by('admin-status'),'Não foi possível atualizar esta inscrição.');return}
 await loadQueue();
}
async function checkAdmin(){
 const {data:{session}}=await sb.auth.getSession();
 if(!session){isAdmin=false;adminPanel.hidden=true;return}
 const {data,error}=await sb.rpc('is_admin');
 isAdmin=!error&&data===true;
 adminPanel.hidden=!isAdmin;
 if(isAdmin)await loadQueue();
 else say(status,'Você entrou, mas esta conta não tem permissão de administração.');
}
async function loadUpdates(){
 const target=by('dev-updates');if(!target)return;
 try{
  const response=await fetch('updates.json?_'+Date.now(),{cache:'no-store'});
  if(!response.ok)throw new Error('updates unavailable');
  const payload=await response.json();
  if(payload.schema!==1||!Array.isArray(payload.updates))throw new Error('invalid updates');
  target.replaceChildren();
  if(!payload.updates.length){const p=document.createElement('p');p.className='dev-empty';p.textContent='Nenhuma atualização publicada ainda. Volte em breve.';target.append(p);return}
  payload.updates.slice(0,20).forEach(item=>{
   const card=document.createElement('article');card.className='dev-update';
   const meta=document.createElement('div');meta.className='dev-update-meta';
   const tag=document.createElement('span');tag.textContent=String(item.category||'SABADOU').toUpperCase();
   const date=document.createElement('time');date.dateTime=item.date||'';
   const parsed=new Date((item.date||'')+'T12:00:00');date.textContent=Number.isNaN(parsed.getTime())?'':parsed.toLocaleDateString('pt-BR');
   meta.append(tag,date);
   const title=document.createElement('h3');title.textContent=item.title||'Atualização';
   const desc=document.createElement('p');desc.textContent=item.description||'';
   card.append(meta,title,desc);target.append(card);
  });
 }catch(error){const p=document.createElement('p');p.className='dev-empty';p.textContent='As atualizações não puderam ser carregadas agora.';target.replaceChildren(p)}
}
async function init(){
 if(!cfg.supabaseUrl||!cfg.supabaseKey){say(status,'O formulário está temporariamente indisponível.');return}
 const [lib]=await Promise.all([
  new Promise((resolve,reject)=>{if(window.supabase)return resolve();const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';s.onload=resolve;s.onerror=reject;document.head.append(s)}),
  new Promise((resolve,reject)=>{if(window.SabadouFanAuth)return resolve();const s=document.createElement('script');s.src='js/sabadou-fan-auth.js?v=20261010-6-publicacao-20261009';s.onload=resolve;s.onerror=reject;document.head.append(s)})
 ]);
 sb=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseKey);
 window.SabadouMaintenance?.attachClient(sb);
 auth=window.SabadouFanAuth.mount({getClient:()=>sb,onSignedIn:async()=>{
  await checkAdmin();
  if(!isAdmin){await sb.auth.signOut({scope:'local'});throw new Error('Esta conta não tem acesso ao painel administrativo.')}
 }});
 by('uswitch').hidden=true;
 by('admin-login-button').addEventListener('click',()=>{auth.mode(false);auth.open()});
 by('admin-logout-button').addEventListener('click',async()=>{await sb.auth.signOut({scope:'local'});isAdmin=false;adminPanel.hidden=true;say(status,'Você saiu do painel.')});
 sb.auth.onAuthStateChange(()=>setTimeout(()=>checkAdmin().catch(()=>{}),0));
 await checkAdmin();
}
form.addEventListener('submit',async event=>{
 event.preventDefault();if(busy)return;
 const handle=by('instagram').value.trim().replace(/^@/,'').toLowerCase();
 const message=by('interest-message').value.trim();
 if(by('website').value)return;
 if(!validHandle(handle)){say(status,'Confira o @: use letras, números, ponto ou underline.');return}
 if(message.length>500){say(status,'A mensagem pode ter até 500 caracteres.');return}
 if(!sb){say(status,'O formulário ainda está carregando. Tente novamente em instantes.');return}
 busy=true;const button=form.querySelector('button[type=submit]');button.disabled=true;say(status,'Enviando...');
 try{
  const {error}=await sb.from('game_interest').insert({handle,message});
  if(error)throw error;
  form.reset();say(status,'Recebido! Seu @ foi enviado para análise. Isso não garante participação no jogo; se houver novidades, o Sabadou poderá entrar em contato.');
 }catch(error){console.warn('Sabadou interest submission:',error);say(status,'Não foi possível enviar agora. Tente novamente mais tarde.')}
 finally{busy=false;button.disabled=false}
});
by('admin-refresh-button').addEventListener('click',loadQueue);
loadUpdates();
init().catch(error=>{console.warn('Sabadou dev site:',error);say(status,'Não foi possível conectar ao sistema agora.')});
})();