import random
R=random.Random(7)
S=[[7,7,5,3,7,2,4,5,7,7,5,1,3,7,6,7,5,7,2,4,5,7,3,7,5],[6,7,6,7,4,7,6,2,3,5,7,6,4,7,0,1,6,7,6,7,4,7,6,2,3,5,7,6,4,7],[6,7,5,6,7,4,7,6,2,5,3,7,6,5,4,7,0,1,6,7,5,6,7,4,5,7,6,2,3,7,5,6,4,7,5],[6,7,6,7,5,4,3,7,6,2,5,7,6,4,7,5,0,1,6,3,7,6,7,5,4,7,6,2,5,7,3,6,4,7,5],[7,7,5,4,6,3,0,7,2,5,7,6,4,7,5,1,3,6,7,5,4,7,0,2,6,7,5,3,7,4,6,5]]
PAY={2:{3:50,4:250,5:1000},3:{3:25,4:100,5:500},4:{3:20,4:75,5:300},5:{3:10,4:40,5:150},6:{3:5,4:20,5:80},7:{3:4,4:15,5:50}}
LINES=[[1,1,1,1,1],[0,0,0,0,0],[2,2,2,2,2],[0,1,2,1,0],[2,1,0,1,2],[0,0,1,2,2],[2,2,1,0,0],[1,0,0,0,1],[1,2,2,2,1],[0,1,1,1,0]]
FS={3:8,4:10,5:12}; SC={3:2,4:10,5:50}
def line(s):
    lead=0
    for x in s:
        if x!=0: break
        lead+=1
    best=PAY[2].get(lead,0) if lead>=3 else 0
    base=next((x for x in s if x!=0),None)
    if base is not None and base!=1:
        n=0
        for x in s:
            if x==base or x==0: n+=1
            else: break
        best=max(best,PAY.get(base,{}).get(n,0))
    return best
def spin():
    w=[[S[r][(st+j)%len(S[r])] for j in range(3)] for r,st in enumerate(R.randrange(len(S[r])) for r in range(5))]
    units=sum(line([w[r][L[r]] for r in range(5)]) for L in LINES)
    sc=sum(row.count(1) for row in w)
    return units/10+(SC[min(sc,5)] if sc>=3 else 0), sc
def round_():
    u,sc=spin(); tot=u
    if sc<3: return tot
    left=awarded=FS[min(sc,5)]
    while left>0:
        left-=1; u,sc=spin(); tot+=2*u
        if sc>=3 and awarded<50: a=min(5,50-awarded); left+=a; awarded+=a
    return tot
n=1_000_000; s=sum(round_() for _ in range(n)); print("slots RTP %.2f%% (published 96.23)"%(100*s/n))
