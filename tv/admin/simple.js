import {h,clear} from '../../assets/js/ui.js?v=2.3.8';
export async function mountSimple(root,{api,alive}){
 const lab=(a,p={})=>api(a,p,'tv-ai-lab'),editorial=(a,p={})=>api(a,p,'tv-editorial');
 const [ai,ed,catalog]=await Promise.all([lab('list'),editorial('list'),lab('catalog').catch(()=>null)]);if(!alive())return;
 const current=ai.models.find(m=>m.id===ai.settings.primary_model);
 const model=h('select',{class:'input',id:'simple-model'},h('option',{value:''},'Выберите модель'),(catalog?.models||[]).map(m=>h('option',{value:m.model_id,selected:m.model_id===current?.model_id},`${m.name} · $${m.input_price.toFixed(3)} / $${m.output_price.toFixed(3)} за 1 млн токенов`)));
 const budget=h('input',{class:'input',id:'simple-budget',type:'number',min:0,max:10000,step:.01,value:ai.settings.monthly_limit});
 const enabled=h('input',{id:'simple-enabled',type:'checkbox',checked:ed.settings.automatic_generation});
 const note=h('p',{class:'u-feedback',role:'status'});
 const save=h('button',{class:'btn primary',type:'submit'},'Сохранить');
 const form=h('form',{class:'u-card u-form',onsubmit:async e=>{e.preventDefault();save.disabled=true;note.textContent='Сохраняем…';try{
 const monthly=Number(budget.value);if(!Number.isFinite(monthly)||monthly<0||monthly>10000)throw Error('Укажите бюджет от 0 до 10 000 USD.');
 // Switch automation off first; a failed save must never leave paid generation running.
 let settings=ed.settings;if(settings.automatic_generation){await editorial('settings',{...settings,mode:'disabled',automatic_generation:false});settings=(await editorial('list')).settings;}
 let selected=current;
 if(model.value){if(!catalog?.configured&&enabled.checked)throw Error('На сервере не настроен ключ OpenRouter.');await lab('select_openrouter',{model_id:model.value});const latest=await lab('list');selected=latest.models.find(m=>m.provider==='openrouter'&&m.model_id===model.value);}
 if(enabled.checked&&(!model.value||selected?.provider!=='openrouter'||!monthly||!catalog))throw Error('Выберите модель OpenRouter и положительный бюджет.');
 const latest=await lab('list'),daily=Math.min(1000,monthly/30),cap=selected?(selected.input_limit*selected.input_price+selected.output_limit*selected.output_price)/1e6:0;
 if(enabled.checked&&cap>daily)throw Error('Для выбранной модели нужен больший месячный бюджет.');
 await lab('settings',{...latest.settings,monthly_limit:monthly,daily_limit:daily,request_limit:Math.min(100,daily,Math.max(cap,.001)),primary_model:selected?.id||null,fallback_model:null,routing:{}});
 await editorial('settings',{...settings,mode:enabled.checked?'auto':'disabled',automatic_generation:enabled.checked,approve_paid_automation:enabled.checked,model_fallback:false});
 note.textContent='Сохранено. '+(enabled.checked?'Генерация включена в пределах бюджета.':'Генерация выключена.');ed.settings=(await editorial('list')).settings;
 }catch(err){const code=err.details?.error;note.textContent=code==='forbidden'?'Включить автоматическую генерацию может только владелец.':code==='version_conflict'?'Настройки изменились. Обновите страницу.':err.message;}finally{save.disabled=false}}},
 h('h2',{},'Генерация для LuzBet TV'),h('label',{for:model.id},'Нейросеть OpenRouter'),model,h('label',{for:budget.id},'Месячный бюджет, USD'),budget,h('label',{class:'u-check',for:enabled.id},enabled,'Включить генерацию'),h('p',{class:'u-note'},'Короткие сценарии, экономные параметры и дневной лимит рассчитываются автоматически. Включение разрешает расходы в пределах бюджета. Расписание эфира сохраняется.'),save,note);
 clear(root,form,h('p',{class:'u-note'},catalog?catalog.configured?'Модели и тарифы загружены автоматически.':'Для генерации нужен серверный ключ TV_AI_OPENROUTER_KEY.':'Каталог OpenRouter временно недоступен. Сохранённый эфир продолжает работать.'),h('a',{href:'/tv/',target:'_blank',rel:'noopener'},'Открыть эфир без входа'));
}
