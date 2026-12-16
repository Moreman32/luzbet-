import {SUPABASE_URL,SUPABASE_KEY} from '../config.js?v=2.9.1';
import {sb} from '../api.js?v=2.9.1';
import {h} from '../ui.js?v=2.9.1';

export async function mount(main,{app}) {
  const host=h('div',{class:'market-panel'});
  main.append(host);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<link rel="stylesheet" href="/exchange/panel.css?v=2.9.13">
    <div class="market-body"><header><div class="wrap head">
    <strong>Биржа</strong><div class="spacer"></div><strong id="balance"></strong>
    <select hidden id="person"></select><button hidden id="lab"></button></div>
    <nav class="wrap" id="nav" aria-label="Разделы биржи"></nav></header>
    <main class="wrap" id="main">Загружаем котировки…</main>
    <dialog id="dialog"></dialog><div role="status" id="notice"></div></div>`;
  const controller=new AbortController();
  const marketModule='/exchange/app.mjs?v=2.9.13';
  const {mountMarket}=await import(marketModule);
  if(!host.isConnected)return;
  const stop=await mountMarket(root,{
    async request(path,options={}){
      const {data:{session}}=await sb.auth.getSession();
      if(!session)throw Error('Войдите на сайт заново');
      return fetch(SUPABASE_URL+'/functions/v1/exchange'+path,{...options,signal:controller.signal,
        headers:{...options.headers,apikey:SUPABASE_KEY,authorization:'Bearer '+session.access_token}});
    },
    balance(n){if(host.isConnected&&Number.isSafeInteger(n))app.setBalance(n);},
    table(url){
      const dialog=h('dialog',{class:'market-table'});
      const close=h('button',{class:'btn ghost',onclick:()=>dialog.close()},'← На биржу');
      dialog.append(close,h('iframe',{src:url,title:'Игра на вклады'}));
      main.append(dialog);
      dialog.addEventListener('close',()=>dialog.remove(),{once:true});
      dialog.showModal();
    }
  });
  return ()=>{controller.abort();stop?.();};
}
