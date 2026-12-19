"""Export isonavi-1 from the team's CadQuery assembly: every part a named node, internals included, shell hollow."""
import sys, numpy as np, trimesh, re, json
R=__import__('os').environ['AUV_WORK'].rstrip('/')+'/'
sys.path.insert(0,R+'org/isonavi/cad'); sys.path.insert(0,R+'org/isonavi/simulation')
import isonavi_cad as C
from trimesh.visual.material import PBRMaterial
CREASE=np.cos(np.radians(38))
def tess(s,tol,ang):
    v,f=s.tessellate(tol,ang); return np.array([[p.x,p.y,p.z] for p in v],float),np.array(f,int)
def lin(c):
    c=np.asarray(c,float); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def normals(v,f):
    fn=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); ar=np.linalg.norm(fn,axis=1,keepdims=True); keep=ar[:,0]>1e-9
    f=f[keep];fn=fn[keep];w=fn.copy();fn=fn/ar[keep]
    _,inv=np.unique(np.round(v,3),axis=0,return_inverse=True);inv=inv.reshape(-1)
    # smooth only over faces within the crease angle of each corner
    from collections import defaultdict
    vf=defaultdict(list)
    for i,t in enumerate(inv[f]):
        for a in t: vf[a].append(i)
    out=np.zeros((len(f),3,3))
    for i,t in enumerate(inv[f]):
        for k,a in enumerate(t):
            js=np.array(vf[a]); ok=fn[js]@fn[i]>CREASE
            n=w[js[ok]].sum(0); out[i,k]=n/max(np.linalg.norm(n),1e-12)
    return out.reshape(-1,3),v[f].reshape(-1,3)
def weld(p,n):
    k=np.round(np.hstack([p*1e4,n*200])); _,i,v=np.unique(k,axis=0,return_index=True,return_inverse=True)
    return p[i],n[i],v.reshape(-1).reshape(-1,3)
assy,*_=C.build(); cut,*_=C.build(cutaway=True)
parts=[(c.name,c.obj.val() if hasattr(c.obj,'val') else c.obj,c.color.toTuple()[:3]) for c in assy.children]
for c in cut.children:
    if c.name=='hull': parts.append(('hull cutaway',c.obj.val(),c.color.toTuple()[:3]))
sc=trimesh.Scene(); tot=0; info=[]
for name,s,rgb in parts:
    big=name in('hull','hull cutaway','acoustic window')
    v,f=tess(s,.25 if big else .5,.12 if big else .38)
    n,p=normals(v,f); g=lambda a:np.stack([a[:,0],a[:,2],-a[:,1]],1)
    p,n,f=weld(g(p)/1000,g(n))
    m=PBRMaterial(name='m',baseColorFactor=[*lin(rgb),1.],metallicFactor=.1,roughnessFactor=.5)
    t=trimesh.Trimesh(p.astype('f4'),f.astype('u4'),vertex_normals=n.astype('f4'),process=False); t.visual=trimesh.visual.TextureVisuals(material=m)
    nm=re.sub(r'[^a-z0-9]+','_',name.lower().replace('-','m')).strip('_'); base=nm;k=2
    while nm in sc.geometry: nm=f'{base}_{k}';k+=1
    sc.add_geometry(t,node_name=nm,geom_name=nm); tot+=len(f); info.append((nm,len(f),np.round(p.mean(0),3).tolist()))
open(R+'out/vehicle_raw.glb','wb').write(sc.export(file_type='glb')); print(tot)
for i in info: print(i)
