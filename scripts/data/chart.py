"""Nautical-chart artwork from the simulated riverbed: contours, depth tints and soundings as SVG."""
import numpy as np,contourpy,os
from scipy.ndimage import gaussian_filter,zoom
R=__import__('os').environ['AUV_WORK'].rstrip('/')+'/'
d=np.load(R+'org/isonavi/simulation/results/logs/mission_isonavi_s1.npz',allow_pickle=True)
D=gaussian_filter(-d['truth_H'],1.6); xs=d['truth_xs'];ys=d['truth_ys']
K=10
def path(ls,close=False):
    o=''
    for l in ls:
        if len(l)<14: continue
        l=l[::2] if len(l)>30 else l
        p=np.round(np.c_[(l[:,0]+70)*K,(55-l[:,1])*K]).astype(int)
        q=p[np.r_[True,(np.diff(p,axis=0)!=0).any(1)]]
        if len(q)<4: continue
        dd=np.diff(q,axis=0); o+=f'M{q[0,0]} {q[0,1]}l'+' '.join(f'{a} {b}' for a,b in dd)
    return o.replace(' -','-')
g=contourpy.contour_generator(xs,ys,D)
gf=contourpy.contour_generator(xs,ys,D,fill_type='OuterOffset')
def fill(a,b):
    o='';pts,off=gf.filled(a,b)
    for p,f in zip(pts,off):
        for i in range(len(f)-1):
            s=p[f[i]:f[i+1]]
            if len(s)>12: o+=path([s])+'z'
    return o
s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 1100" preserveAspectRatio="xMidYMid slice">'
for a,b,c in((2,6,'#bfe0ec'),(6,9.5,'#d3eaf2'),(9.5,12,'#e6f3f7')): s+=f'<path fill="{c}" fill-rule="evenodd" d="{fill(a,b)}"/>'
for v in np.arange(3,17.6,.5):
    p=path(g.lines(v)); m=abs(v%2)<1e-6
    if p: s+=f'<path fill="none" stroke="#4d8ba6" stroke-opacity="{.75 if m else .34}" stroke-width="{1.5 if m else .9}" d="{p}"/>'
s+='<g fill="#2d6a86" fill-opacity=".8" font-family="Georgia,serif" font-style="italic" font-size="15" text-anchor="middle">'
rng=np.random.default_rng(4)
for x in np.arange(-64,68,11.):
    for y in np.arange(-50,52,10.):
        if x<2 or y<4: continue
        a,b=x+rng.uniform(-3,3),y+rng.uniform(-3,3); v=D[int((b+55)*2),int((a+70)*2)]
        s+=f'<text x="{(a+70)*K:.0f}" y="{(55-b)*K:.0f}">{int(v)}<tspan dy="4" font-size="10">{int(v%1*10)}</tspan></text>'
s+='</g></svg>'; open(R+'out/web/chart.svg','w').write(s);print(os.path.getsize(R+'out/web/chart.svg'))
