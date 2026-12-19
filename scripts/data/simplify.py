"""Shrink the hidden-line SVGs: simplify, drop specks and duplicates, join runs. Writes site drawings plus true extents."""
import re,os,sys,numpy as np
R=os.environ['AUV_WORK'].rstrip('/')+'/out/';W=os.environ['AUV_SITE'].rstrip('/')+'/public/drawings/'
def rdp(p,e):
    if len(p)<3:return p
    keep=np.zeros(len(p),bool);keep[[0,-1]]=True;st=[(0,len(p)-1)]
    while st:
        a,b=st.pop()
        if b-a<2:continue
        d=p[b]-p[a];n=np.hypot(*d);q=p[a+1:b]-p[a]
        dist=np.hypot(*q.T) if n<1e-9 else abs(d[0]*q[:,1]-d[1]*q[:,0])/n
        i=dist.argmax()
        if dist[i]>e:keep[a+1+i]=True;st+=[(a,a+1+i),(a+1+i,b)]
    return p[keep]
def go(n):
    s=open(R+n+'.svg').read();s=s[s.index('<!-- solid lines'):]
    P=[np.array([[float(v) for v in q.split(',')] for q in re.findall(r'[-\d.e]+,[-\d.e]+',d)]) for d in re.findall(r' d="([^"]+)"',s)]
    P=[p for p in P if len(p)>1];A=np.vstack(P);lo,hi=A.min(0),A.max(0);e=hi-lo
    rot={'auv-side':1,'auv-front':-1,'rov-side':1,'rov-front':-1}.get(n,0)
    if rot:
        P=[np.c_[p[:,1]*rot,-p[:,0]*rot] for p in P];A=np.vstack(P);lo,hi=A.min(0),A.max(0);e=hi-lo
    tol=e.max()/2600;seen=set();out=[];sta=[];cx=e/2
    P.sort(key=lambda p:-np.hypot(*np.diff(p,axis=0).T).sum())
    C=np.array([0.,0.])
    if n=='auv-front':
        C=(np.array([0.,0.])-lo)*[1,-1]+[0,e[1]]
    for p in P:
        L=np.hypot(*np.diff(p,axis=0).T).sum()
        if L<e.max()/160:continue
        q=rdp(p,tol);q=np.round((q-lo)*[1,-1]+[0,e[1]],1)
        k=tuple(sorted([tuple(np.round(q[0]/1.2)),tuple(np.round(q[-1]/1.2)),tuple(np.round(q[len(q)//2]/1.2))]))
        if k in seen:continue
        if n in('auv-side','auv-top'):
            x=q[:,0]
            if np.ptp(x)<3 and np.ptp(q[:,1])>6:
                if any(abs(x.mean()-a)<30 and abs(q[:,1].mean()-b)<60 for a,b in sta) and not .30*e[0]<x.mean()<.80*e[0]:continue
                sta.append((x.mean(),q[:,1].mean()))
        if n=='auv-front':
            m=np.median(np.vstack([q]),0)
            r=np.hypot(*(q-C).T)
            if np.ptp(r)<4 and r.mean()<86:
                if any(abs(r.mean()-a)>.5 and abs(r.mean()-a)<20 for a in sta):continue
                sta.append(r.mean())
        seen.add(k);out.append(q)
    if n in('auv-side','auv-top'):
        # the fairings are revolved, so their outline is the envelope of the section lines in the plan view
        T=[np.array([[float(v) for v in q.split(',')] for q in re.findall(r'[-\d.e]+,[-\d.e]+',d)]) for d in re.findall(r' d="([^"]+)"',open(R+'auv-top.svg').read())]
        x0=min(t[:,0].min() for t in T if len(t));env={}
        for t in T:
            if len(t)>1 and np.ptp(t[:,0])<3 and np.ptp(t[:,1])>6 and abs(t[:,1]).max()<95:
                k=round((t[:,0].mean()-x0)/6);env[k]=max(env.get(k,0),abs(t[:,1]).max())
        ax=e[1]/2 if n=='auv-top' else (hi[1] if True else 0)
        for lohi in((0,.28*e[0]),(.80*e[0],e[0])):
            K=sorted(k for k in env if lohi[0]<=k*6<=lohi[1]);r=np.array([[k*6,env[k]] for k in K],float)
            mx=np.maximum.accumulate(r[:,1]) if lohi[0]==0 else np.maximum.accumulate(r[::-1,1])[::-1];r[:,1]=mx
            if lohi[0]: r=np.vstack([r,[e[0],0]])
            for sg in(1,-1): out.append(np.round(rdp(np.c_[r[:,0],ax+sg*r[:,1]],.4),1))
            if not lohi[0]: out.append(np.array([[r[0,0],ax-r[0,1]],[r[0,0],ax+r[0,1]]]))
    f=lambda v:('%g'%round(v,1))
    d=''.join('M'+'L'.join(f(x)+' '+f(y) for x,y in q) for q in out)
    open(W+n+'.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 {e[0]+6:.0f} {e[1]+6:.0f}"><path fill="none" stroke="#e6f3ff" stroke-width="{e.max()/620:.2f}" stroke-linejoin="round" d="{d}"/></svg>')
    print(n,np.round(e,1),len(out),os.path.getsize(W+n+'.svg'))
for n in sys.argv[1:]:go(n)
