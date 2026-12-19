"""Sonar and camera stills for the articles, in the site's colour ramp."""
import sys,numpy as np;from PIL import Image
R=__import__('os').environ['AUV_WORK'].rstrip('/')+'/';W=__import__('os').environ['AUV_SITE'].rstrip('/')+'/public/assets/'
sys.path.insert(0,R+'org/isonavi/simulation')
from isonavi.scene import DisasterSite;from isonavi.acoustics import ForwardLookingSonar,preset
d=np.load(R+'org/isonavi/simulation/results/logs/mission_isonavi_s1.npz',allow_pickle=True);s=DisasterSite()
st=np.array([[0,1,20,31],[.35,4,62,96],[.6,40,128,168],[.78,255,138,31],[1,255,240,205]],float)
def col(v): return np.stack([np.interp(v,st[:,0],st[:,k]) for k in(1,2,3)],-1).astype('u1')
def ping(t,**k):
    i=np.argmin(abs(d['ping_t']-t));f=ForwardLookingSonar(preset('oculus',seed=3,r_max=k.pop('r_max',36.),ssc_g_per_l=s.cfg.ssc_g_per_l,**k),s.scene);return f.ping(d['ping_pose'][i])
fr=ping(265,n_beams=512,n_range_bins=900,n_elev_rays=90);im=fr.normalised()
w,h=1600,1000;half=np.radians(65);X,Y=np.meshgrid((np.arange(w)-w/2)/(w/2)*1.0,(h-30-np.arange(h))/(w/2)*1.0)
r=np.hypot(X,Y);b=np.arctan2(-X,Y);ok=(r<1.06)&(abs(b)<half);ri=np.clip((r/1.06*899).astype(int),0,899);bi=np.clip(((b/half*.5+.5)*511).astype(int),0,511)
A=np.full((h,w,3),(1,20,31),'u1');A[ok]=col(im[ri,bi])[ok]
i=Image.open(R+'org/isonavi-rov/simulation/results/figures/r3_camera_views.png').convert('RGB');print(i.size)
w0=i.size[0]/1400
A=[i.crop(tuple(int(q*w0) for q in(x,24,x+426,341))).resize((800,596),Image.LANCZOS) for x in(25,483,941)]
for k,a in enumerate(A): a=Image.fromarray(np.clip(np.asarray(a).astype(float)*1.5,0,255).astype('u1'));a.save(W+f'lamp-{k}.webp',quality=80)
f=ping(620,r_max=24.,n_beams=512,n_range_bins=700);v=f.normalised()[::-1][130:560,:];i=Image.fromarray((v*255).astype('u1')).resize((1600,1150),Image.BICUBIC);Image.fromarray(col(np.asarray(i)/255.)).save(W+'sonar-wide.webp',quality=55)
