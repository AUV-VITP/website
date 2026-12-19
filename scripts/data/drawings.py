"""Hidden-line engineering views of both vehicles from their STEP files, as compact SVG paths."""
import os,re,sys,cadquery as cq
from cadquery import exporters
R=os.environ['AUV_WORK'].rstrip('/')+'/';which,view=sys.argv[1],sys.argv[2]
src={'auv':'org/isonavi/cad/isonavi_vehicle.step','rov':'org/isonavi-rov/simulation/vehicle/isonavi_rov.step'}[which]
s=cq.importers.importStep(R+src);b=s.val().BoundingBox() if s.size()==1 else cq.Compound.makeCompound(s.vals()).BoundingBox()
shape=cq.Compound.makeCompound(s.vals())
D={'side':(0,-1,0),'top':(0,0,1),'front':(1,0,0)}[view]
o=f'{R}out/{which}-{view}.svg'
exporters.export(cq.Workplane(obj=shape),o,opt=dict(width=1600,height=1000,marginLeft=10,marginTop=10,showAxes=False,projectionDir=D,showHidden=False,strokeWidth=1))
print(which,view,[round(v,1) for v in(b.xlen,b.ylen,b.zlen)],os.path.getsize(o))
