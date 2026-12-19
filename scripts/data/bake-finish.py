"""Cleans up bake.cpp's output and packs it for the site: public/textures/lab-light.webp and public/data/lab-light.dat.
usage: bake-finish.py scene.bin out.bin"""
import sys,os,gzip,numpy as np;from PIL import Image;from scipy.ndimage import median_filter
MAX=24.;W=os.environ['AUV_SITE'].rstrip('/')+'/public/'
b=open(sys.argv[1],'rb').read();nt,nc,nv,A=np.frombuffer(b,'i4',4);ch=np.frombuffer(b,'f4',nc*16,16+nt*60).reshape(nc,16)
o=np.fromfile(sys.argv[2],'f4');img=o[:A*A*4].reshape(A,A,4).copy();v=o[A*A*4:].reshape(nv,4)
ID=np.full((A,A),-1,'i4')
for i,c in enumerate(ch):x,y,w,h=c[12:16].astype(int);ID[y:y+h,x:x+w]=i
ok=(img[...,3]>0)&(ID>=0);E=img[...,:3]*ok[...,None]
# fill texels that sit inside furniture from their neighbours, then smooth without crossing from one surface to another
def conv(E,ok,R,sig,rng):
    L=np.log(E@np.array([.3,.6,.1],'f4')+.02);S=np.zeros_like(E);N=np.zeros(E.shape[:2],'f4')
    for dy in range(-R,R+1):
        for dx in range(-R,R+1):
            sh=(dy,dx);w=np.exp(-(dx*dx+dy*dy)/(2*sig*sig)).astype('f4')*np.roll(ok,sh,(0,1))*(np.roll(ID,sh,(0,1))==ID)
            if rng:w=w*np.exp(-((np.roll(L,sh,(0,1))-L)/rng)**2*.5)
            S+=np.roll(E,sh,(0,1))*w[...,None];N+=w
    return S,N
for _ in range(4):
    S,N=conv(E,ok,2,1.5,0);m=(~ok)&(ID>=0)&(N>0);E[m]=S[m]/N[m][:,None];ok=ok|m
l=E@np.array([.3,.6,.1],'f4');md=median_filter(l,5);k=np.where((l>md*1.35+.05)&(md>0),md/np.maximum(l,1e-6),1.);E=E*k[...,None].astype('f4') # stray bright texels
S,N=conv(E,ok,3,1.7,.45);E=np.where(N[...,None]>0,S/np.maximum(N,1e-6)[...,None],E)
for _ in range(2): # bleed into the gutters
    for sh in((0,1),(0,-1),(1,0),(-1,0)):
        r=np.roll(E,sh,(0,1));k=np.roll(ok,sh,(0,1))&~ok;E[k]=r[k];ok=ok|k
q=np.sqrt(np.clip(E/MAX,0,1))*255;q+=np.random.default_rng(1).random(q.shape)-.5
Image.fromarray(np.clip(np.round(q),0,255).astype('u1')[::-1]).save(W+'textures/lab-light.webp',quality=91,method=6)
ve=v[:,:3].copy();ve[v[:,3]==0]=.02
# per corner: green, then red and blue as differences from it, each written as steps from the corner before. inside.ts undoes this
g=np.round(np.sqrt(np.clip(ve/MAX,0,1))*127).astype(int).reshape(-1,3);pk=np.concatenate([np.diff(c,prepend=0).astype('u1') for c in (g[:,1],g[:,0]-g[:,1],g[:,2]-g[:,1])])
open(W+'data/lab-light.dat','wb').write(gzip.compress(pk.tobytes(),9))
print('map %d KB, points %d KB, mean %.2f, clipped %.3f%%'%(os.path.getsize(W+'textures/lab-light.webp')//1024,os.path.getsize(W+'data/lab-light.dat')//1024,E[ok].mean(),100*(E>MAX).any(-1).mean()))
