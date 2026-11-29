"""Local synthetic UI fixture only. Real authorization and privacy are tested in regression.sql.
Run on 127.0.0.1:4179. No corporate seed or real identity is included.
"""
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from pathlib import Path
import os,json,uuid,datetime
os.chdir(Path(__file__).resolve().parents[2])
def uid():return str(uuid.uuid4())
def node(kind,name,**kw):return dict(id=uid(),kind=kind,name=name,slug=uid(),body='Тестовый редакционный материал. Все персонажи этой проверки вымышлены.',aliases=[],tags=['absurd'],data={},classification='fiction' if kind!='employee' else 'observation',visibility='restricted',approval='approved',status='active',source='Локальная тестовая фикстура',version=1,**kw)
nodes=[]
for i in range(24):nodes.append(node('employee','Тестовый сотрудник '+str(i+1),employee=dict(role='lead' if i<4 else 'pm' if i<6 else 'analyst' if i<8 else 'head' if i==8 else 'developer',profile_id=None,corporate_allowed=False,games_allowed=False,mentions_enabled=False,permission_source='')))
for i in range(4):nodes.append(node('team','Тестовая команда '+str(i+1),team=dict(lead_id=nodes[i]['id'],pm_id=nodes[4+i//2]['id'])))
for kind,name in [('character','Тестовый ведущий'),('organization','Министерство тестовых отчётов'),('meme','Шутка для проверки'),('fact','Тестовое наблюдение'),('lore','Вымышленная история'),('arc','Тестовый сюжет'),('format','Тестовый выпуск'),('rule','Правило тестовой редакции')]:nodes.append(node(kind,name))
S=dict(ok=True,nodes=nodes,members=[dict(team_id=nodes[24+i%4]['id'],employee_id=n['id'],member_role='developer') for i,n in enumerate(nodes[:24]) if n['employee']['role']=='developer'],relationships=[],profiles=[],weights=[dict(category=c,label=l,weight=w) for c,l,w in [('absurd','Абсурд',30),('work','Рабочие ситуации',25),('luzbet','Хроника',20),('personal','Персональные шутки',10),('culture','Культура',10),('lore','Сюжеты',5)]],settings=dict(version=1,joke_cooldown_days=30,mention_window_days=7,mention_limit=2,similarity_threshold=.7,max_context_bytes=16000),memory=[],jokes=[],mentions=[],events=[],editorial_items=[])
API="""export const sb={auth:{getSession:async()=>({data:{session:{access_token:'LOCAL-UI-FIXTURE',expires_at:Date.now()/1000+3600}}}),onAuthStateChange:()=>({})}};export async function rpc(){return {ok:true,role:'owner'}};export async function login(){return {ok:true}};"""
nodes.append(node('prompt','Редактор LuzBet TV · синтетическая версия'))
fmt=next(n for n in nodes if n['kind']=='format');fmt['data']={'program':'news','pose':'desk','studio':'news','duration_seconds':60}
A=dict(models=[dict(id=uid(),name='Бесплатная тестовая модель',provider='mock',model_id='mock-v1',endpoint_key='mock',active=True,version=1,input_limit=64000,output_limit=1200,input_price=0,cached_price=0,output_price=0,priority=10)],settings=dict(version=1,daily_limit=0,monthly_limit=0,request_limit=.1,external_corporate_allowed=False,primary_model=None,fallback_model=None,routing={}),presets=[dict(id=uid(),name='Фирменный стиль LuzBet TV',config={'absurd':7,'duration':60,'jokes':3})],test_cases=[dict(id=uid(),name='Самостоятельный абсурд',topic='Туман перешёл на удалённую работу.',category='absurd',active=True)],consents=[])
JOBS=[]
SCRIPT=dict(schema_version=1,headline='Молчание превысило полномочия',subtitle='Министерство тишины',summary='Синтетический тест',body='Министерство тишины зарегистрировало первый случай громкого молчания. Гражданину предложено впредь молчать письменно.',segments=[dict(text='Министерство тишины зарегистрировало первый случай громкого молчания. Гражданину предложено впредь молчать письменно.',fact_ids=[])],ticker='САТИРА · Соблюдайте письменную тишину',duration_seconds=60,program='news',studio='news',pose='desk',emotion='serious',intro='news',characters=[],employee_mentions=[],fact_ids=[],event_ids=[],fiction=True,priority=3,audience='public')
EDITORIAL=dict(settings=dict(id=True,mode='disabled',automatic_generation=False,event_enabled=False,personal_enabled=False,external_export=False,fallback_enabled=True,model_fallback=False,publication_enabled=False,starts='09:00:00',ends='18:00:00',weekdays=[1,2,3,4,5],min_interval_minutes=30,max_interval_minutes=90,target_daily=12,max_daily=24,reserve_size=6,max_age_hours=24,event_poll_minutes=5,outside_hours=False,manual_outside_hours=True,review_all=True,idea_days=7,format_gap_minutes=15,character_gap_minutes=60,version=1),health=dict(last_tick=None,last_success=None,last_error=None,run_count=0),plans=[],topics=[],arcs=[],weights=S['weights']+[dict(category='mysql',label='MySQL и технический юмор',weight=35)],models=A['models'],ai_settings=A['settings'],notices=[])
for t in json.loads(Path('tv/editorial/mysql-humor-pack.json').read_text())['topics']:
 EDITORIAL['topics'].append(dict(id=uid(),name=t['name'],body=t['body'],data={**t,'editorial_kind':'topic','parent_id':None},status='active',version=1,uses=0,last_used=None,quality=None))
for f in json.loads(Path('tv/editorial/fallback-scripts.json').read_text())['scripts'][:3]:
 EDITORIAL['topics'].append(dict(id=uid(),name=f['name'],body=f['script']['body'],data={**f,'editorial_kind':'fallback','format_id':fmt['id']},status='active',version=1,uses=0,last_used=None,quality=None))
EDITORIAL['arcs']=[dict(id=uid(),name='Дипломатия индексов',body='Вымышленное министерство готовит переговоры с оптимизатором.',data={'state':'open','episode':1,'history':[],'next_beat':'Уточнить стоимость переговоров'},status='active',version=1)]
class Handler(SimpleHTTPRequestHandler):
 def response(self,data,kind='application/json'):
  data=data.encode() if isinstance(data,str) else json.dumps(data,ensure_ascii=False).encode();self.send_response(200);self.send_header('Content-Type',kind+'; charset=utf-8');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(data)
 def do_GET(self):
  if self.path.startswith('/assets/js/api.js'):return self.response(API,'text/javascript')
  if self.path.startswith('/assets/js/config.js'):return self.response("export const SUPABASE_URL='http://127.0.0.1:4179',SUPABASE_KEY='public-fixture';",'text/javascript')
  if self.path.startswith('/tv/admin/') and (self.path.split('?')[0]=='/tv/admin/' or self.path.split('?')[0].endswith('index.html')):
   html=Path('tv/admin/index.html').read_text().replace('</body>','<div style="position:fixed;bottom:0;right:0;z-index:999;background:#8b2340;color:white;padding:8px;font:13px Arial">ЛОКАЛЬНЫЙ ТЕСТ · ВЫМЫШЛЕННЫЕ ДАННЫЕ</div></body>');return self.response(html,'text/html')
  super().do_GET()
 def do_POST(self):
  p=json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))));action=p['action'];p=p['payload'];r={'ok':True}
  if self.path.endswith('/tv-editorial'):
   if action=='list':r=EDITORIAL
   elif action=='dry_run':
    r={'id':uid(),'plan_id':uid(),'max_cost':0,'status':'running'};EDITORIAL['plans'].insert(0,dict(id=r['plan_id'],experiment_id=r['id'],generation_id=uid(),title='Встречный deadlock',instructions='Только вымышленный конфликт транзакций.',category='mysql',source='topic',priority=30,dry_run=True,status='needs_review',created_at='2026-11-29T10:00:00Z',script=SCRIPT,cost=0,model_name='Бесплатная тестовая модель',model_id=A['models'][0]['id'],cost_status='provider_reported',checks={'valid':True}))
   elif action=='review':EDITORIAL['plans'][0].update(status=p['verdict'],comment=p.get('comment'));r={'ok':True}
   elif action=='preview':r={'id':'11111111-1111-4111-a111-111111111111'}
   elif action=='settings':EDITORIAL['settings'].update(p);EDITORIAL['settings']['version']+=1
   elif action=='stop':EDITORIAL['settings']['automatic_generation']=False
   elif action=='stats':r={'groups':[],'events':{},'budget':{}}
   elif action=='monitor':r={'collectors':{},'health':EDITORIAL['health'],'stuck':[],'dead_events':0,'notices':[]}
   return self.response(r)
  if self.path.endswith('/tv-ai-lab'):
   if action=='list':r=A
   elif action=='configuration':r={'providers':[{'id':A['models'][0]['id'],'provider':'mock','configured':True}]}
   elif action=='quote':r={'id':'synthetic-experiment','max_cost':0,'quote':[{'snapshot':{'context':{'audience':'public','employees':[],'meta':{'bytes':500,'estimated_tokens':150}},'topic':p.get('topic'),'format':fmt}}]}
   elif action=='run':
    JOBS[:]=[dict(id=uid(),experiment_id=p['id'],ordinal=1,status='succeeded',script=SCRIPT,checks={'valid':True,'warnings':['Юмор оценивает редактор']},model_id=A['models'][0]['id'],created_at='2026-11-29T10:00:00Z',started_at='2026-11-29T10:00:00Z',completed_at='2026-11-29T10:00:00.050Z',details={'model':A['models'][0],'prompt':nodes[-1],'format':fmt,'topic':'Тест'},accounting={'cost':0,'usage':{'input_tokens':420,'output_tokens':180,'cached_tokens':40,'reasoning_tokens':0},'cost_status':'provider_reported'})];r={'id':p['id'],'status':'complete'}
   elif action=='results':r={'jobs':JOBS}
   elif action=='review':JOBS[0]['review']=p;r={'ok':True}
   elif action=='preview':r={'id':'11111111-1111-4111-a111-111111111111'}
   elif action=='get_preview':r={'script':SCRIPT}
   elif action=='leaderboard':r={'rows':[]}
   elif action=='expenses':r={'daily':0,'weekly':0,'monthly':0,'reserved':0,'models':[]}
   return self.response(r)

  if action=='list':r=S
  elif action=='save':
   old=next((n for n in nodes if n['id']==p.get('id')),None)
   if old:old.update(p);old['version']+=1
   else:
    n=node(p['kind'],p['name']);n.update(p);n['id']=uid();nodes.append(n)
   r={'ok':True}
  elif action=='settings':S['settings'].update(p);S['settings']['version']+=1;S['weights']=[dict(w,weight=next(x['weight'] for x in p['weights'] if x['category']==w['category'])) for w in S['weights']]
  elif action=='context':
   c=dict(version=1,audience=p['audience'],category=p['category'],topic=p['topic'],style=p['style'],format=None,employees=[],facts=[],teams=[],characters=[],organizations=[],rules=[],recent_jokes=[],story_arcs=[],event_facts=[],restrictions=['Только синтетический тест UI. Реальный отбор проверяется в SQL.'],meta=dict(bytes=500,budget_bytes=p['max_bytes'],estimated_tokens=150,truncated=False));r={'ok':True,'context':c}
  elif action=='audit':r={'ok':True,'audit':[]}
  elif action=='check':r={'ok':True,'allowed':True,'joke_conflicts':[],'mentions':[]}
  elif action=='record_story':
   story=dict(id=uid(),title=p['title'],summary=p['summary'],audience=p['audience'],classification=p['classification'],used_at=datetime.datetime.now(datetime.timezone.utc).isoformat(),archived=False);S['memory'].insert(0,story)
   for text in p['jokes']:S['jokes'].append(dict(id=uid(),story_id=story['id'],text=text,used_at=story['used_at'],blocked=False))
  elif action=='memory_status':
   arr=S['memory'] if p['type']=='story' else S['jokes'];n=next(n for n in arr if n['id']==p['id']);n.update({k:v for k,v in p.items() if k in ('archived','blocked')})
  self.response(r)
ThreadingHTTPServer(('127.0.0.1',4179),Handler).serve_forever()
