import random
R=random.Random(99)
def val(c): return min(c%13+1,10)
def total(cs):
    h=sum(val(c) for c in cs); soft=any(c%13==0 for c in cs) and h+10<=21
    return h+(10 if soft else 0), soft
def isbj(cs): return len(cs)==2 and total(cs)[0]==21
# basic strategy S17, DAS, no surrender. returns 'H','S','D','P'
def basic(cs,up,can_double,can_split):
    u=val(up); u=11 if u==1 else u
    if can_split and len(cs)==2 and val(cs[0])==val(cs[1]):
        p=val(cs[0])
        if p==1: return 'P'
        if p==8: return 'P'
        if p==9 and u not in (7,10,11): return 'P'
        if p in (2,3) and u<=7: return 'P'
        if p==6 and u<=6: return 'P'
        if p==7 and u<=7: return 'P'
        if p==4 and u in (5,6): return 'P'
    t,soft=total(cs)
    if soft:
        if t>=19: return 'D' if (t==19 and u==6 and can_double) else 'S'
        if t==18:
            if u in (3,4,5,6) and can_double: return 'D'
            return 'S' if u in (2,7,8) or u in (3,4,5,6) else 'H'
        if t==17: return 'D' if u in (3,4,5,6) and can_double else 'H'
        if t in (15,16): return 'D' if u in (4,5,6) and can_double else 'H'
        return 'D' if u in (5,6) and can_double else 'H'
    if t>=17: return 'S'
    if t>=13: return 'S' if u<=6 else 'H'
    if t==12: return 'S' if u in (4,5,6) else 'H'
    if t==11: return 'D' if can_double else 'H'
    if t==10: return 'D' if u<=9 and can_double else 'H'
    if t==9: return 'D' if u in (3,4,5,6) and can_double else 'H'
    return 'H'
def hit_to(n): return lambda cs,up,cd,cp: 'H' if total(cs)[0]<n else 'S'
def play(strategy):
    d=list(range(312)); R.shuffle(d); pos=4
    player=[d[0],d[2]]; dealer=[d[1],d[3]]
    if isbj(dealer) or isbj(player):
        if isbj(dealer) and isbj(player): return 1,1
        if isbj(dealer): return 1,0
        return 1,1+3/2
    hands=[{'c':player,'bet':1,'st':'play','sa':False}]; i=0
    while i<len(hands):
        h=hands[i]
        while h['st']=='play':
            cs=h['c']; cd=len(cs)==2 and not h['sa']; cp=len(hands)==1 and len(cs)==2 and val(cs[0])==val(cs[1])
            a=strategy(cs,dealer[0],cd,cp)
            if a=='D' and not cd: a='H'
            if a=='P' and not cp: a='H'
            if a=='H':
                cs.append(d[pos]); pos+=1; t=total(cs)[0]
                if t>21: h['st']='bust'
                elif t==21: h['st']='stood'
            elif a=='S': h['st']='stood'
            elif a=='D':
                cs.append(d[pos]); pos+=1; h['bet']=2; h['st']='bust' if total(cs)[0]>21 else 'stood'
            elif a=='P':
                aces=cs[0]%13==0; c1,c2=d[pos],d[pos+1]; pos+=2
                hands=[{'c':[cs[0],c1],'bet':1,'sa':aces,'st':'stood' if aces or total([cs[0],c1])[0]==21 else 'play'},
                       {'c':[cs[1],c2],'bet':1,'sa':aces,'st':'stood' if aces or total([cs[1],c2])[0]==21 else 'play'}]
                h=hands[i]; continue
        i+=1
    if any(h['st']!='bust' for h in hands):
        while total(dealer)[0]<17: dealer.append(d[pos]); pos+=1
    dt=total(dealer)[0]; bet=pay=0
    for h in hands:
        bet+=h['bet']; pt=total(h['c'])[0]
        if h['st']=='bust': p=0
        elif dt>21 or pt>dt: p=2*h['bet']
        elif pt==dt: p=h['bet']
        else: p=0
        pay+=p
    return bet,pay
for name,s in [('basic strategy',basic),('hit to 17 (ведущий сейчас)',hit_to(17)),('hit to 18',hit_to(18)),('hit to 12 (никогда не перебирать)',hit_to(12))]:
    n=1_500_000; B=P=0
    for _ in range(n): b,p=play(s); B+=b; P+=p
    print("blackjack %s: RTP %.2f%%"%(name,100*P/B))
