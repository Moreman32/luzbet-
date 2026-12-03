import random, math, json, sys
from math import comb
R=random.Random(12345)
# --- chi-square on DB roulette draws
c=[1988,2081,1951,1950,1910,2038,1946,2024,1952,2065,1969,1987,2006,2022,1964,2018,1984,1963,1990,2005,2087,1977,1963,2022,2006,1947,2049,2059,2012,1987,1966,2041,2058,2019,1958,2011,2025]
e=sum(c)/37; chi=sum((x-e)**2/e for x in c); print("roulette DB 74000 draws chi2=%.1f (df=36, 95%% crit 51.0)"%chi)
# --- roulette RTP
print("roulette RTP any bet = %.3f%%"%(100*36/37))
# --- plinko exact
T={"low":[10,3,1.6,1.4,1.1,0.95,0.5,0.95,1.1,1.4,1.6,3,10],"medium":[33,11,4,2,1.1,0.55,0.3,0.55,1.1,2,4,11,33],"high":[170,24,8,2,0.63,0.2,0.2,0.2,0.63,2,8,24,170]}
for k,t in T.items(): print("plinko",k,"RTP %.3f%%"%(100*sum(comb(12,i)/4096*t[i] for i in range(13))))
# --- horse
W=[300,200,150,120,90,70,45,25]
for i,w in enumerate(W): print("horse",i+1,"p=%.3f odds=%.2f RTP %.2f%%"%(w/1000, math.floor(95000/w)/100, 100*w/1000*math.floor(95000/w)/100))
# --- crash: P(crash>=a)=? exact via formula over u uniform [0,N)
N=2147483647
def crash(u): return max(100,min(1000000,(97*N)//(N-u)))
xs=[crash(R.randrange(N)) for _ in range(2_000_000)]
for a in (150,200,300,1000):
    p=sum(1 for x in xs if x>=a)/len(xs); print("crash auto x%.1f: win p=%.4f RTP %.2f%%"%(a/100,p,100*p*a/100))
print("crash instant 1.00x share %.3f"%(sum(1 for x in xs if x==100)/len(xs)))
