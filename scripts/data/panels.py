"""Tileable hard-surface textures for the lab: wall panels, deck plates and pressure-hull plating. Each tile is 2 m across.
n: normal map. m: R = occlusion, G = roughness, B = tint mask (1 = darker inset trim)."""
import os,numpy as np;from PIL import Image,ImageDraw,ImageFont;from scipy.ndimage import gaussian_filter as G
W=os.environ['AUV_SITE'].rstrip('/')+'/public/textures/';N=1024;PX=N/2000. # px per mm
yy,xx=np.mgrid[0:N,0:N]+.5
def box(cx,cy,w,h,r):
    """signed distance (px) to a rounded box given in mm, wrapped so it tiles"""
    dx=np.abs((xx-cx*PX+N/2)%N-N/2)-w*PX/2+r*PX;dy=np.abs((yy-cy*PX+N/2)%N-N/2)-h*PX/2+r*PX
    return np.hypot(np.maximum(dx,0),np.maximum(dy,0))+np.minimum(np.maximum(dx,dy),0)-r*PX
def step(d,w=1.5):return np.clip(.5-d/w,0,1)
def normal(h,s=1.):
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))*s;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*s;l=np.sqrt(gx**2+gy**2+1);return np.stack([-gx/l,-gy/l,1/l],-1)*.5+.5
def noise(beta,seed,lo=1,hi=512,an=(1,1)):
    r=np.random.default_rng(seed);f=np.fft.fftfreq(N)*N;X,Y=np.meshgrid(f*an[0],f*an[1]);k=np.hypot(X,Y);k[0,0]=1
    a=np.where((k>=lo)&(k<=hi),k**(-beta/2),0);z=np.fft.ifft2(a*np.exp(2j*np.pi*r.random((N,N)))).real;return (z-z.mean())/z.std()
def save(a,n,q=70,size=1024):
    # full size, and half size in s/ for phones and slower computers
    os.makedirs(W+'s/',exist_ok=True);i=Image.fromarray((np.clip(a,0,1)*255).astype('u1'));(i if size==i.width else i.resize((size,size),Image.LANCZOS)).save(W+n,quality=q,method=6)
    if n!='caustics.webp':i.resize((512,512),Image.LANCZOS).save(W+'s/'+n,quality=q,method=6)
    print(n,os.path.getsize(W+n)//1024,'KB')
def finish(name,h,rough,tint):
    occ=np.clip(1-np.clip(G(h,9,mode='wrap')-h,0,9)*.16,0,1)*np.clip(1-np.clip(G(h,3,mode='wrap')-h,0,9)*.2,0,1)
    save(normal(G(h,.6,mode='wrap'),.55),name+'-n.webp',72);save(np.stack([occ,rough,tint],-1),name+'-m.webp',64)
def screws(h,pts,r=9):
    for x,y in pts:
        d=np.hypot((xx-x*PX+N/2)%N-N/2,(yy-y*PX+N/2)%N-N/2)/PX;h+=np.where(d<r,-1.6+1.2*(d<r*.72)-1.6*((np.abs((xx-x*PX+N/2)%N-N/2)<1.1)&(d<r*.5)),0)
    return h
def wall():
    h=np.zeros((N,N));tint=np.zeros((N,N));pl=np.zeros((N,N))
    P=[(500,520,990,1030,14),(1500,320,990,630,14),(1500,822,990,354,14),(500,1300,990,510,14),(1500,1290,990,562,14),(500,1780,990,430,14),(1500,1788,990,414,14)]
    for i,(x,y,w,hh,r) in enumerate(P):
        s=step(box(x,y,w,hh,r),4);pl=np.maximum(pl,s);h+=s*2.6
        h=screws(h,[(x+a*(w/2-34),y+b*(hh/2-34)) for a in(-1,1) for b in(-1,1)])
    # inset trims: a louvre, a service hatch, a connector strip
    for i in range(9):h-=step(box(1500,730+i*22,620,9,4),2)*4.0;tint=np.maximum(tint,step(box(1500,730+i*22,620,9,4)))
    s=step(box(250,1300,300,320,18),3);h-=s*2.2;h+=step(box(250,1300,276,296,14),5)*2.0;h-=step(box(350,1300,18,90,8),2)*3
    s=step(box(1500,1480,820,62,8),3);h-=s*3;tint=np.maximum(tint,s)
    for i in range(10):h+=step(box(1140+i*80,1480,34,34,16),3)*2.6
    h-=step(box(500,200,780,7,3),2)*2.0
    f=noise(.6,3,60,512);h+=f*.018;tint=np.maximum(tint,1-pl)
    finish('wall',h,np.clip(.42+.022*noise(2.4,5,2,80)+.3*tint,0.05,1),tint)
def deck():
    h=np.zeros((N,N));pl=np.zeros((N,N))
    for x in(500,1500):
        for y in(500,1500):
            s=step(box(x,y,984,984,10),5);pl=np.maximum(pl,s);h+=s*3.4;h=screws(h,[(x+a*455,y+b*455) for a in(-1,1) for b in(-1,1)],12)
    g=np.zeros((N,N))
    for i in range(40):
        for j in range(40):
            x=25+i*50;y=25+j*50
            if abs((x%1000)-500)<380 and abs((y%1000)-500)<380:
                a=(i+j)%2;ii,jj=int(x*PX),int(y*PX);R=12;Y,X=np.mgrid[-R:R+1,-R:R+1];u=(X+Y)*.7071 if a else (X-Y)*.7071;v=(X-Y)*.7071 if a else (X+Y)*.7071
                k=np.clip(1-(u/8.5)**2-(v/3.)**2,0,1)**.5;g[(jj+Y)%N,(ii+X)%N]=np.maximum(g[(jj+Y)%N,(ii+X)%N],k)
    h+=g*1.9+noise(.8,8,50,512)*.06
    wear=np.clip(noise(2.2,9,2,60)*.5+.4,0,1);finish('deck',h,np.clip(.36+.10*wear-.10*g+.35*(1-pl),.05,1),1-pl)
def plate():
    h=np.zeros((N,N));r=np.random.default_rng(2)
    for y0 in(0,1000):
        off=0 if y0==0 else 480
        for x in(500,1500):
            s=step(box(x+off,y0+500,992,992,8),4);h+=s*1.2
            for t in np.linspace(-455,455,15):
                for p in[(x+off+t,y0+500-460),(x+off+t,y0+500+460),(x+off-460,y0+500+t),(x+off+460,y0+500+t)]:
                    d=np.hypot((xx-p[0]*PX+N/2)%N-N/2,(yy-p[1]*PX+N/2)%N-N/2)/PX;h+=np.clip(1-(d/8.5)**2,0,1)**.5*1.8
    h+=G(noise(2.6,12,2,14),0)*.75+noise(1.2,13,60,512)*.09
    rust=np.clip(noise(2.1,14,3,300)*.6-.25,0,1);pit=np.clip(noise(1.0,15,60,400)-1.7,0,1);h-=pit*1.5
    finish('plate',h,np.clip(.5+.16*noise(2.4,16,2,120)+.3*rust,.05,1),np.clip(rust+pit,0,1))
for f in(wall,deck,plate):f()
