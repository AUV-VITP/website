import numpy as np, json, gzip, sys
from PIL import Image
R=__import__('os').environ['AUV_WORK'].rstrip('/')+'/'; OUT=R+'out/web/'
import os; os.makedirs(OUT,exist_ok=True)
sys.path.insert(0,R+'org/isonavi/simulation')
from isonavi.scene import DisasterSite
import isonavi.geometry as G
from isonavi.acoustics import MATERIALS
site=DisasterSite(); d=np.load(R+'org/isonavi/simulation/results/logs/mission_isonavi_s1.npz',allow_pickle=True)
P=[np.load(R+f'out/p{i}.npz') for i in range(4)]
pts=np.concatenate([p['pts'] for p in P]); 
k=np.floor(pts[:,:3]/.4).astype(int); o=np.argsort(pts[:,3],kind='stable'); pts=pts[o];k=k[o]
_,f=np.unique(k,axis=0,return_index=True); pts=pts[f]
print('soundings',len(pts),'mats',[(MATERIALS[m].name,int((pts[:,4]==m).sum())) for m in range(len(MATERIALS))], pts[:,:3].min(0),pts[:,:3].max(0))
rng=np.random.default_rng(1)
hard=pts[:,4]!=np.bincount(pts[:,4].astype(int)).argmax()
keep=hard|(rng.random(len(pts))<min(1,110000/(~hard).sum())); pts=pts[keep]; pts=pts[rng.permutation(len(pts))]
lo=np.array([-70,-55,-20.]);sc=np.array([140,110,24.])
q=np.clip((pts[:,:3]-lo)/sc*65535,0,65535).astype('<u2')
b=len(pts).to_bytes(4,'little')+q.T.tobytes()+pts[:,3].astype('<u2').tobytes()+pts[:,4].astype('u1').tobytes()
gzip.open(OUT+'soundings.dat','wb',9).write(b); print('kept',len(pts),os.path.getsize(OUT+'soundings.dat'))
# bed grid (truth), cm below surface
H=d['truth_H']; hb=np.array(H.shape[::-1],'<u2').tobytes()+np.round(-H*1000).astype('<u2').tobytes()
gzip.open(OUT+'bed.dat','wb',9).write(hb); print('bed',H.shape,os.path.getsize(OUT+'bed.dat'))
# track at 2 Hz
t=d['t'];i=np.arange(0,len(t),10);eta=d['eta'][i].copy()
err=np.linalg.norm(d['est_pos']-d['eta'][:,:3],axis=1)[i]
spd=np.linalg.norm(d['nu'][i,:3],axis=1)
ph=['DEPLOY','ACQUIRE','SEARCH','INSPECT','RETURN','REPORT','DONE']
cov=np.zeros(len(i)); 
cols=[eta[:,0],eta[:,1],eta[:,2],eta[:,3],eta[:,4],np.unwrap(eta[:,5]),d['est_pos'][i,0],d['est_pos'][i,1],d['alt'][i],d['current'][i],err,spd,*d['thrust_vec'][i].T,np.array([ph.index(p) for p in d['phase'][i]],float),
 np.array([d['dvl_lock'][j:j+10].any() for j in i],float)]
arr=np.array(cols,'<f4'); gzip.open(OUT+'track.dat','wb',9).write(np.array(arr.shape,'<u4').tobytes()+arr.tobytes()); print('track',arr.shape,os.path.getsize(OUT+'track.dat'))
# scene objects
obj=[]
for p in site.scene.primitives:
    if isinstance(p,G.Box): print(p.name,[a for a in vars(p)][:9]); break
def g(p,*n):
    for a in n:
        if hasattr(p,a): return getattr(p,a)
for p in site.scene.primitives:
    v={a:(np.round(np.asarray(x,float),3).tolist() if np.ndim(x) or isinstance(x,(float,np.floating)) else x) for a,x in vars(p).items() if a not in('H',) and np.size(x)<10}
    if type(p).__name__!='Heightfield': obj.append({'type':type(p).__name__,**v})
js=json.load(open(R+'org/isonavi/simulation/results/logs/mission_isonavi_s1.json'))
json.dump({'objects':obj,'events':js['events'],'pings':np.round(d['ping_t'],2).tolist(),'scour':js['scour']},open(OUT+'scene.json','w'),separators=(',',':'),default=str)
print(json.dumps(obj[:1]),json.dumps(obj[4:6]),len(obj))
# sonar atlas: polar frames, 128 bearings x 160 ranges, recorded every 6th ping
im=np.concatenate([p['imgs'] for p in P]);ii=np.concatenate([p['iid'] for p in P]);o=np.argsort(ii);im=im[o];ii=ii[o]
print('frames',im.shape)
C=16;rows=-(-len(im)//C);A=np.zeros((rows*160,C*128),'u1')
for n,a in enumerate(im): r,c=divmod(n,C);A[r*160:r*160+160,c*128:c*128+128]=a
Image.fromarray(A).save(OUT+'sonar-atlas.webp',quality=52,method=6); print('atlas',A.shape,os.path.getsize(OUT+'sonar-atlas.webp'))
json.dump({'cols':C,'rows':rows,'w':128,'h':160,'fov':130,'rmin':1,'rmax':45,'pings':ii.tolist()},open(OUT+'sonar-atlas.json','w'))
