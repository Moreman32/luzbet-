import {titles} from './policy.mjs'
const params=new URLSearchParams(location.search),code=params.get('code')||'',game=params.get('game')
const root=document.querySelector('#root'),wallet=document.querySelector('#wallet')
const site=document.querySelector('meta[name=club]')?.content==='site'
const exchangeFetch=site?(await import('../service/session.mjs')).exchangeFetch:fetch
const prefix=site?'/exchange':''
if(site&&window.frameElement){
 document.querySelectorAll('.clubbar a').forEach(a=>a.addEventListener('click',e=>{
   e.preventDefault();window.frameElement.closest('dialog')?.close()
 }))
}
const authorization='Bearer '+sessionStorage.clubToken
async function rpc(name,args={}){
 const response=await exchangeFetch('/game',{method:'POST',headers:{authorization,'content-type':'application/json'},body:JSON.stringify({name,args,code})})
 const data=await response.json()
 if(!response.ok){document.querySelector('#money').textContent=data.error;return {ok:false,error:'network_local'}}
 return data
}
try{
 if(!Object.hasOwn(titles,game))throw Error('Выберите игру в меню')
 const {s}=await (await exchangeFetch('/state',{headers:{authorization}})).json()
 if(!s)throw Error(site?'Войдите на сайт':'Откройте ссылку из Players.html')
 if(site&&!code){window.top.location.href='/#/'+game;throw Error('Открываем личный стол')}
 const owner=s.list.find(c=>c.owner===s.viewer&&!c.closed)
 document.querySelector('#who').textContent=s.users[s.viewer].name+' · '+titles[game]
 document.title=titles[game]+' · ЛузБиржа'
 wallet.add(new Option('Личные ЛК',''))
 if(owner&&(owner.limits[game]||code===owner.code))wallet.add(new Option('Вклады · '+owner.code,owner.code))
 if(code&&owner?.code!==code)throw Error('Неверный кошелёк')
 wallet.value=code
 wallet.onchange=()=>{if(site&&!wallet.value){window.top.location.href='/#/'+game;return}location.search=new URLSearchParams({game,code:wallet.value})}
 const app={setBalance(n){app.me.balance=n;document.querySelector('#money').textContent=n.toLocaleString('ru')+' ЛК'},async refreshMe(){app.me=await rpc('me');app.setBalance(app.me.balance);return app.me}}
 await app.refreshMe()
 const open=app.me.activeRounds[0]
 if(open&&open.game!==game){location.replace(prefix+'/table.html?'+new URLSearchParams({game:open.game,code}));throw Error('Возвращаемся к открытому раунду')}
 if(code)document.querySelector('#who').textContent+=' · лимит '+owner.limits[game]+' ЛК'
 // Use the existing transport seam. Every call goes to the local SQL engine.
 window.__lbReplay={rpc,sb:{from(){let slug;return {select(){return this},eq(k,v){if(k==='game_slug')slug=v;return this},order(){return this},limit(){return rpc('recent')},maybeSingle(){return {data:app.me.rules[slug]}}}}}}
 const studio=['coins','keno'].includes(game)
 const mod=await import('/assets/js/views/'+(studio?'studio':game.replace('_','-'))+'.js')
 root.textContent=''
 await (studio?mod.table(game):mod).mount(root,{app,initial:true})
 document.addEventListener('click',e=>{if(e.target.closest('a[href^="#/"]')){e.preventDefault();const next=e.target.closest('a').hash.slice(2)
   if(site&&!Object.hasOwn(titles,next)){window.frameElement?.closest('dialog')?.close();return}
   location.href=Object.hasOwn(titles,next)?prefix+'/table.html?'+new URLSearchParams({game:next,code}):prefix+'/#casino'}})
}catch(e){root.textContent=e.message;console.error(e)}
