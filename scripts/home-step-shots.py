# Regenerates the real-screen images of the home page steps (src/assets/home/step-*.webp).
# 1) npx ng build --configuration development
# 2) python3 scripts/spa-serve.py dist/desporto24 &   (serves on 127.0.0.1:4300)
# 3) python3 scripts/home-step-shots.py steps          (mock data only, no real accounts)
# then convert /home/claude/shots/steps/step-*.png to 760px-wide WEBP.
import json, base64, re, sys
from datetime import datetime, timedelta, timezone
from playwright.sync_api import sync_playwright
API='http://localhost:8080'
def b64(o): return base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
JWT=b64({'alg':'HS256','typ':'JWT'})+'.'+b64({'sub':'miguel','exp':4102444800,'authorities':['USER']})+'.c2ln'
now=datetime.now(timezone.utc).replace(minute=0,second=0,microsecond=0)
def at(days,hour): return (now+timedelta(days=days)).replace(hour=hour).isoformat().replace('+00:00','Z')
def summ(i,sport,city,d,h,count,mx,price=0,lat=38.72,lon=-9.14):
    return {'id':i,'sport':sport,'city':city,'gameDate':at(d,h),'distanceKm':None,'participantCount':count,'maxParticipants':mx,
     'priceAmount':price,'privateGame':False,'status':'OPEN','audience':'PUBLIC','joinedByViewer':False,'waitlistedByViewer':False,
     'recurrenceSeriesId':None,'communityId':None,'seasonCommunityId':None,'airsoftGameType':None,'latitude':lat,'longitude':lon,
     'skillLevel':None,'courtBooked':True,'minPlayers':None}
LIST=[summ(101,'Futebol 5','Lisboa',1,19,8,10,4),summ(102,'Padel','Porto',1,20,3,4,6,41.15,-8.61),summ(103,'Basquetebol','Coimbra',2,18,6,10),
      summ(104,'Ténis','Braga',2,10,1,2,5,41.55,-8.42),summ(105,'Voleibol','Lisboa',3,17,7,12)]
DETAIL=dict(summ(101,'Futebol 5','Lisboa',1,19,8,10,4),creatorUsername='rui.costa',address=None,canSeeExactAddress=False,joined=False,waitlisted=False,
     waitlistPosition=None,gamePhoto=None,description='Jogo semanal de futebol 5, nível descontraído. Traz colete escuro.',paymentMethod='MBWAY',minParticipants=8,
     venue={'id':7104,'name':'Campo da Tapadinha','city':'Lisboa'})
WHO={'total':8,'anonymous':2,'people':[{'username':u,'firstName':n,'photoUrl':None} for u,n in [('rui.costa','Rui'),('ana.r','Ana'),('joao.p','João'),('marta.s','Marta'),('tiago','Tiago'),('ines','Inês')]]}
RANK={'communityId':5,'communityName':'Futebol de Quinta','sport':'Futebol','selectedSeasonId':3,
 'seasons':[{'id':3,'name':'Época 2026/27','sport':'Futebol','active':True,'startsAt':'2026-09-01','endedAt':None}],
 'table':[{'position':i+1,'name':n,'games':g,'wins':w,'draws':d,'losses':g-w-d,'points':3*w+d,'winRate':round(100*w/g),'streak':st}
   for i,(n,g,w,d,st) in enumerate([('Rui',14,10,2,'VVV'),('Ana',14,9,3,'VEV'),('João',13,8,2,'DVV'),('Marta',12,7,1,'VDV'),('Tiago',14,6,3,'EDV'),('Inês',11,5,2,'VVD')])]}
missing=set()
def handle(route):
    u=route.request.url; path=u[len(API):].split('?')[0]
    body=None
    if path=='/api/sessions': body=LIST
    elif path=='/api/sessions/101': body=DETAIL
    elif path=='/api/sessions/101/whos-going': body=WHO
    elif path=='/api/public/communities/5/ranking': body=RANK
    if body is None: missing.add(path); body=[]
    return route.fulfill(status=200, content_type='application/json', body=json.dumps(body), headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'})
def region(page,top_sel,bottom_sel,maxh,out):
    a=page.locator(top_sel).first; a.scroll_into_view_if_needed(); page.wait_for_timeout(500)
    ta=a.bounding_box(); tb=page.locator(bottom_sel).first.bounding_box()
    x=min(ta['x'],tb['x'])-12; y=ta['y']-12; w=max(ta['x']+ta['width'],tb['x']+tb['width'])-x+12; h=min(tb['y']+tb['height']-y+12,maxh)
    page.screenshot(path=out,clip={'x':x,'y':y,'width':w,'height':h})
if sys.argv[1]=='steps':
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        ctx=b.new_context(viewport={'width':1280,'height':1100},device_scale_factor=2,locale='pt-PT',color_scheme='dark')
        ctx.add_init_script(f"try{{localStorage.setItem('t','{JWT}');localStorage.setItem('cookie-consent','declined');localStorage.setItem('jynlo-theme','dark');}}catch(e){{}}")
        ctx.route(API+'/**',handle)
        pg=ctx.new_page()
        pg.goto('http://127.0.0.1:4300/menu/events'); pg.wait_for_timeout(3500)
        region(pg,'.session-list','.session-list',600,'/home/claude/shots/steps/step-1.png')
        pg.goto('http://127.0.0.1:4300/menu/events/101'); pg.wait_for_timeout(3500)
        region(pg,'.game-summary__facts','section[aria-labelledby="summary-roster-outside"]',760,'/home/claude/shots/steps/step-2.png')
        pg.goto('http://127.0.0.1:4300/rankings/5'); pg.wait_for_timeout(3500)
        region(pg,'xpath=//*[normalize-space(text())="Quem lidera"]/..','xpath=//*[normalize-space(text())="Quem lidera"]/..',700,'/home/claude/shots/steps/step-3.png')
        b.close()
    sys.exit(0)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    W=int(sys.argv[4]) if len(sys.argv)>4 else 390
    ctx=b.new_context(viewport={'width':W,'height':900},device_scale_factor=2,locale='pt-PT',color_scheme='dark')
    ctx.add_init_script(f"try{{localStorage.setItem('t','{JWT}');localStorage.setItem('cookie-consent','declined');localStorage.setItem('jynlo-theme','dark');}}catch(e){{}}")
    ctx.route(API+'/**',handle)
    page=ctx.new_page()
    for url,name in [(sys.argv[1],sys.argv[2])]:
        page.goto('http://127.0.0.1:4300'+url); page.wait_for_timeout(3500)
        sel=sys.argv[3] if len(sys.argv)>3 and sys.argv[3]!='-' else None
        if sel:
            el=page.locator(sel).first; el.scroll_into_view_if_needed(); page.wait_for_timeout(600)
            el.screenshot(path='/home/claude/shots/steps/'+name+'.png')
        else: page.screenshot(path='/home/claude/shots/steps/'+name+'.png')
    b.close()
print('missing:',sorted(missing))
