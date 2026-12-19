"""Replay logged ping poses through the isonavi sonar simulator. argv: worker, nworkers"""
import sys, numpy as np, time
R=__import__('os').environ['AUV_WORK'].rstrip('/')+'/'
sys.path.insert(0,R+'org/isonavi/simulation')
from isonavi.scene import DisasterSite
from isonavi.acoustics import ForwardLookingSonar, preset
w,n=int(sys.argv[1]),int(sys.argv[2])
d=np.load(R+'org/isonavi/simulation/results/logs/mission_isonavi_s1.npz',allow_pickle=True)
site=DisasterSite()
fls=ForwardLookingSonar(preset('oculus',seed=5+w,r_max=45.0,ssc_g_per_l=site.cfg.ssc_g_per_l),site.scene)
idx=np.array_split(np.arange(len(d['ping_t'])),n)[w]
if len(sys.argv)>3: idx=idx[:int(sys.argv[3])]
VOX=0.4; seen={}; imgs=[]; iid=[]
t0=time.time()
for i in idx:
    fr=fls.ping(d['ping_pose'][i])
    p=fr.all_point; m=fr.all_material; inc=fr.all_incidence
    if p is not None and len(p):
        k=np.floor(p/VOX).astype(np.int64); key=(k[:,0]+512)*1024*1024+(k[:,1]+512)*1024+(k[:,2]+512)
        u,f=np.unique(key,return_index=True)
        for kk,ff in zip(u.tolist(),f.tolist()):
            if kk not in seen: seen[kk]=(*p[ff],i,m[ff],inc[ff])
    if i%6==0:
        pol=fr.normalised()                       # (640 range,256 bearing)
        a=pol.reshape(160,4,128,2).mean((1,3)); imgs.append((a*255).astype(np.uint8)); iid.append(i)
np.savez(R+f'out/p{w}.npz',pts=np.array(list(seen.values()),np.float32),imgs=np.array(imgs),iid=np.array(iid))
print(w,len(idx),len(seen),round(time.time()-t0,1))
