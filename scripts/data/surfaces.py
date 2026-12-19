"""Tileable surface textures and simulated caustics, generated from noise. Nothing is sampled from photographs."""
import os,numpy as np;from PIL import Image;from scipy.ndimage import gaussian_filter as G
from concurrent.futures import ThreadPoolExecutor
W=os.environ['AUV_SITE'].rstrip('/')+'/public/textures/';os.makedirs(W,exist_ok=True)
N=1024
def noise(beta,seed,lo=1,hi=512,n=N,an=(1,1)):
    r=np.random.default_rng(seed);f=np.fft.fftfreq(n)*n;X,Y=np.meshgrid(f*an[0],f*an[1]);k=np.hypot(X,Y);k[0,0]=1
    a=np.where((k>=lo)&(k<=hi),k**(-beta/2),0);z=np.fft.ifft2(a*np.exp(2j*np.pi*r.random((n,n)))).real;return (z-z.mean())/z.std()
def n01(a):lo,hi=np.percentile(a,[.5,99.5]);return np.clip((a-lo)/(hi-lo),0,1)
def normal(h,s):
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*s;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*s;l=np.sqrt(gx**2+gy**2+1);return np.stack([-gx/l,-gy/l,1/l],-1)*.5+.5
def save(a,n,q=70,size=1024):
    # full size, and half size in s/ for phones and slower computers
    os.makedirs(W+'s/',exist_ok=True);i=Image.fromarray((np.clip(a,0,1)*255).astype('u1'));(i if size==i.width else i.resize((size,size),Image.LANCZOS)).save(W+n,quality=q,method=6)
    if n!='caustics.webp':i.resize((512,512),Image.LANCZOS).save(W+'s/'+n,quality=q,method=6)
    print(n,os.path.getsize(W+n)//1024,'KB')
def wrap(a,s):return G(a,s,mode='wrap')
y,x=np.mgrid[0:N,0:N]/N
def sand():
    w=noise(4.2,1,1,9);w2=noise(3.4,2,2,30);ph=2*np.pi*(9*y+.30*w+.07*w2+ .0*x);s=(np.sin(ph)+.28*np.sin(2*ph+.9))
    amp=.45+.55*n01(noise(4,3,1,5));fork=noise(3,5,3,24);h=s*amp*.5+fork*.10
    fine=noise(1.4,4,40,512);peb=np.zeros((N,N));r=np.random.default_rng(8)
    for _ in range(520):
        px,py=r.integers(0,N,2);R=r.choice([2,2,3,3,4,6]);yy,xx=np.mgrid[-R:R+1,-R:R+1];d=np.hypot(yy,xx)/R;v=np.clip(1-d**2,0,1)**.5;I=(yy+py)%N,(xx+px)%N;peb[I]=np.maximum(peb[I],v*R/6)
    H=h*6.5+fine*.33+peb*4.2;nm=normal(wrap(H,.7),.55)
    tr=n01(-wrap(h,3));sp=n01(noise(.4,9,90,512));col=np.array([.80,.70,.54])*(1-.30*tr[...,None])*(.84+.26*sp[...,None])*(.9+.18*n01(noise(3,10,1,12))[...,None])
    dark=(sp>.93)[...,None]*.35;col=col*(1-dark);sh=(peb>.12)[...,None];tint=r.random((N//8,N//8,1)).repeat(8,0).repeat(8,1);col=np.where(sh,np.array([.78,.74,.68])*(.45+.7*tint),col)
    save(nm,'sand-n.webp',72);save(col,'sand-c.webp',70)
def rock():
    a=noise(3.2,21,2,200);b=noise(2.6,22,6,400);rid=1-np.abs(n01(a)*2-1);H=rid**1.6*9+n01(b)*6+noise(1.2,23,60,512)*.4
    nm=normal(wrap(H,.8),.5);v=n01(noise(2.8,24,2,60));sp=n01(noise(2.2,25,14,120));col=np.array([.34,.33,.30])*(.65+.6*n01(H)[...,None]);col=col*(1-.45*(sp>.72)[...,None])+np.array([.40,.28,.26])*.45*(sp>.72)[...,None];col=col*(.8+.35*v[...,None])
    save(nm,'rock-n.webp',72,768);save(col,'rock-c.webp',70)
def grime():
    st=n01(noise(2.4,31,2,300,an=(1,9)));st=np.clip((st-.48)*2.4,0,1)*n01(noise(3,32,1,10))
    bl=n01(noise(2.6,33,3,200));bl=np.clip((bl-.58)*3,0,1);r=np.random.default_rng(34);sc=np.zeros((N,N))
    for _ in range(340):
        a=r.random()*np.pi;L=r.integers(20,190);px,py=r.random(2)*N;t=np.linspace(0,L,L*2);b=r.normal(0,.0016);I=(np.floor(py+np.sin(a+b*t)*t).astype(int)%N,np.floor(px+np.cos(a+b*t)*t).astype(int)%N);sc[I]=np.maximum(sc[I],r.random()*.9)
    save(np.stack([wrap(st,.8),bl,wrap(sc,.45)*1.5],-1),'grime.webp',66)
def caustics():
    n=256;F=48;r=np.random.default_rng(5);waves=[]
    for _ in range(34):
        k=r.integers(-7,8,2)
        if not k.any():continue
        m=np.hypot(*k);waves.append((k,max(1,round(m**.5*.9))*r.choice([1,1,1,-1]),r.random()*6.283,1/m**1.55))
    M=n*5;gy,gx=(np.mgrid[0:M,0:M]+.5)/M
    def frame(f):
        dx=np.zeros((M,M));dy=np.zeros((M,M));t=f/F*2*np.pi
        for k,w,p,a in waves:
            c=np.cos(2*np.pi*(k[0]*gx+k[1]*gy)+w*t+p)*a;dx+=c*k[0];dy+=c*k[1]
        X=((gx-dx*.0105)%1*n);Y=((gy-dy*.0105)%1*n);h=np.bincount((np.floor(Y).astype(int)%n*n+np.floor(X).astype(int)%n).ravel(),minlength=n*n).reshape(n,n)/25.
        return wrap(h,.75)
    with ThreadPoolExecutor(6) as ex:fr=list(ex.map(frame,range(F)))
    A=np.zeros((n*4,n*4,3))
    for i,f in enumerate(fr):j=i//3;A[j//4*n:j//4*n+n,j%4*n:j%4*n+n,i%3]=np.clip(f/5.,0,1)**.5
    print('caustic mean',np.mean(fr),'max',np.max(fr));save(A,'caustics.webp',78)
import sys
jobs=dict(sand=sand,rock=rock,grime=grime,caustics=caustics)
for j in sys.argv[1:] or jobs:jobs[j]()
