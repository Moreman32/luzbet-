"""Local synthetic UI fixture only. Real authorization and privacy are tested in regression.sql.
Run on 127.0.0.1:4175. No corporate seed or real identity is included.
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
class Handler(SimpleHTTPRequestHandler):
 def response(self,data,kind='application/json'):
  data=data.encode() if isinstance(data,str) else json.dumps(data,ensure_ascii=False).encode();self.send_response(200);self.send_header('Content-Type',kind+'; charset=utf-8');self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(data)
 def do_GET(self):
  if self.path.startswith('/assets/js/api.js'):return self.response(API,'text/javascript')
  if self.path.startswith('/assets/js/config.js'):return self.response("export const SUPABASE_URL='http://127.0.0.1:4175',SUPABASE_KEY='public-fixture';",'text/javascript')
  if self.path.startswith('/tv/admin/') and (self.path.split('?')[0]=='/tv/admin/' or self.path.split('?')[0].endswith('index.html')):
   html=Path('tv/admin/index.html').read_text().replace('</body>','<div style="position:fixed;bottom:0;right:0;z-index:999;background:#8b2340;color:white;padding:8px;font:13px Arial">ЛОКАЛЬНЫЙ ТЕСТ · ВЫМЫШЛЕННЫЕ ДАННЫЕ</div></body>');return self.response(html,'text/html')
  super().do_GET()
 def do_POST(self):
  p=json.loads(self.rfile.read(int(self.headers.get('Content-Length',0))));action=p['action'];p=p['payload'];r={'ok':True}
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
ThreadingHTTPServer(('127.0.0.1',4175),Handler).serve_forever()
