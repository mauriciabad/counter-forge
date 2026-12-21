"""Generate rounded, print-oriented solids. All distances in millimetres."""
from pathlib import Path
import numpy as np, trimesh as tm, shapely as sh, json
from shapely import Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.affinity import scale, translate
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

ROOT=Path(__file__).resolve().parents[1]
def write(name,data):
 (ROOT/'src'/name).write_text(json.dumps(data,separators=(',',':')))
def tidy(m):
 m.vertices=np.round(m.vertices,5)
 m.merge_vertices()
 m.update_faces(m.nondegenerate_faces(height=1e-6))
 m.remove_unreferenced_vertices()
 assert m.is_volume and m.is_watertight and m.is_winding_consistent
 return dict(v=m.vertices.tolist(),f=m.faces.tolist())
def round2(p,r):
 return p.buffer(-r,quad_segs=5).buffer(r,quad_segs=5).simplify(.004)
def straight(p,z,h):
 return tm.creation.extrude_polygon(p,h-z,engine='earcut').apply_translation([0,0,z])
def boundary(p):return np.array(orient(p).exterior.coords[:-1])
def loft(p,levels):
 # Offset each ring along its vertex bisectors, keeping the indices aligned.
 a=boundary(p)
 v=np.roll(a,-1,0)-a
 n=np.stack([-v[:,1],v[:,0]],1)/np.linalg.norm(v,axis=1)[:,None]
 bis=n+np.roll(n,1,0)
 bis/=np.sum(bis*n,axis=1)[:,None]
 rings=[];faces=[];l=len(a)
 for k,(z,d) in enumerate(levels):
  b=a+bis*d
  assert Polygon(b).is_valid
  rings.extend([[x,y,z] for x,y in b])
  if k:
   for i in range(l):
    s=(k-1)*l+i;t=(k-1)*l+(i+1)%l
    faces.extend([[s,t,t+l],[s,t+l,s+l]])
  if k==0 or k==len(levels)-1:
   import mapbox_earcut as ear
   f=ear.triangulate_float64(b,np.array([l],dtype='uint32')).reshape(-1,3)
   faces.extend(f+k*l if k else f[:,::-1])
 m=tm.Trimesh(rings,faces)
 assert m.is_volume
 return m
def eased(p,z,h,r=.26):
 return loft(p,[(z,r),(z+r,0),(h-r,0),(h-r*.36,r*.23),(h,r)])
def disc(x,y,r):return Point(x,y).buffer(r,quad_segs=10)
W,S,H=29.84,5.43,12.7
outline=Polygon([(0,0),(W/2,S),(W,0),(W,H),(W/2,H+S),(0,H)])
shape=round2(outline.buffer(.85,quad_segs=5).buffer(-.85,quad_segs=5),1.1)
body=eased(shape,0,3.4,.28)
# Split at the insertion plane. The roof and the open pockets share one filament.
tray=loft(shape,[(0,.28),(.28,0),(2.8,0)])
roof=loft(shape,[(2.8,0),(3.12,0),(3.2992,.0644),(3.4,.28)])
assets={'plain':tidy(body),'roof':tidy(roof)}
for size in [3,4]:
 for allowance in [.2,.4]:
  rad=(size+allowance)/2
  off=rad+.9
  centers=[];cuts=[]
  for side in [-1,1]:
   for upper in [False,True]:
    x=W/2+side*(W/4+(-1 if upper else 1)*off*np.sin(np.pi/9))
    y=S/2+(H-off*np.cos(np.pi/9) if upper else off*np.cos(np.pi/9))
    centers.append([x,y])
    assert disc(x,y,rad).distance(shape.exterior)>.89
    cuts.append(straight(disc(x,y,rad),.6,3))

  key=str(size)+str(int(allowance*10))
  assets[key]=tidy(tm.boolean.difference([tray,*cuts]))
  assets[key]['centers']=centers

# Frame made independently of the text; split for optional power / toughness colors.
def border(p):
 return loft(p,[(3.4,0),(4.03,0),(4.14,.045),(4.2,.15)])
for k,p in [('full',shape),('left',shape.intersection(box(-1,-1,W/2,20))),('right',shape.intersection(box(W/2,-1,40,20)))]:
 inner=round2(p.buffer(-1.04,join_style=2),.55)
 cutter=loft(inner,[(3.3,0),(4.03,0),(4.14,-.045),(4.2,-.15),(4.4,-.15)])
 assets[k]=tidy(border(p).difference(cutter))
# Key prints flat. Lengthwise roads run the length of the key, without upright hooks.
key=Polygon([(-5,-6),(5,-6),(5,0),(2.30,0),(1.83,53),(-1.83,53),(-2.30,0),(-5,0)])
assets['key']=tidy(eased(round2(key,.8),0,3,.32))
write('solids.json',assets)
def case(n,h):
 W,H=18+31.4*n,44
 top=2.4+4.2*h+1
 xs=[24.7+i*31.4 for i in range(n)]
 def zig(d):
  a=[(9,d)]
  for x in xs:a.extend([(x,d+5.714),(x+15.7,d)])
  return a
 def mirror(a):return [(x,H-y) for x,y in a[::-1]]
 a=zig(0)
 foot=Polygon([(0,0)]+a+[(W,0),(W,H)]+mirror(a)+[(0,H)]).simplify(.001)
 foot=round2(foot.buffer(.9).buffer(-.9),1.45)
 if h==2:
  # Lower magnetic base. Two discs sit under the leading pair of each chevron.
  lower=loft(foot,[(0,.28),(.28,0),(2.8,0)])
  for code in ['32','34','42','44']:
   r=(int(code[0])+int(code[1])/10)/2
   xy=[(cx+side*(a-14.92),.4+b if side==1 else 43.6-b)
       for cx in xs for side in [1,-1] for a,b in assets[code]['centers'][1::2]]
   assert all(disc(x,y,r).distance(foot.boundary)>.85 for x,y in xy)
   pockets=[straight(disc(x,y,r),.6,3) for x,y in xy]
   m=tidy(tm.boolean.difference([lower,*pockets]))
   m['centers']=xy
   bases[str(n)+code]=m
 base=eased(foot,0,2.4,.28)
 b=zig(13.9)
 divider=Polygon([(6,13.9)]+b+[(W-6,13.9),(W-6,H-13.9)]+mirror(b)+[(6,H-13.9)]).simplify(.001)
 divider=round2(divider.buffer(1).buffer(-1),1.1)
 spine=loft(divider,[(2,0),(top-.45,0),(top-.14,.13),(top,.43)])
 main=[base,spine]
 # End stops taper above the pin. The lower hole is horizontal and bridges only 4.5 mm.
 for x in [0,W-9]:
  p=round2(box(x,0,x+9,H),1.45)
  wall=loft(p,[(2,0),(8,0),(top-.42,.48),(top,.82)])
  for sign in [1,-1]:
   slope=Polygon([(-2,8),(0,8),(10,top),(10,top+2),(-2,top+2)])
   if sign<0:slope=translate(scale(slope,1,1,origin=(0,0)),0,0)
   if sign<0:slope=translate(scale(slope,-1,1,origin=(0,0)),H,0)
   cut=straight(slope,x-1,x+10)
   cut.vertices=cut.vertices[:,[2,0,1]]
   wall=wall.difference(cut)
  main.append(wall)
 base=tm.boolean.union(main)
 if h==6:open_trays[str(n)]=tidy(base.copy())
 # Lid is printed on its roof. Stops live on the removable cover only.
 depth=top+2.4
 outer=round2(box(-2.35,-2.35,W+2.35,H+2.35),2.65)
 inner=round2(box(-.42,-.42,W+.42,H+.42),1.5)
 lid=eased(outer,0,depth,.36).difference(straight(inner,2.4,depth+1))
 ribs=[]
 for x in xs:
  p=round2(Polygon([(x-11,-1),(x+11,-1),(x+11,1.22),(x,5.22),(x-11,1.22)]),.54)
  for q in [p,translate(scale(p,1,-1,origin=(0,0)),0,H)]:
   ribs.append(loft(q,[(2,0),(depth-3.5,0),(depth-3,.35)]))
 lid=tm.boolean.union([lid,*ribs])
 for x in [4.5,W-4.5]:
  for obj,z in [('base',5.1),('lid',depth-5.1)]:
   slot=round2(box(x-2.27,z-1.82,x+2.27,z+1.82),.46)
   cut=straight(slot,-50,5)
   cut.apply_transform(tm.transformations.rotation_matrix(np.pi/2,[1,0,0]))
   if obj=='base':base=base.difference(cut)
   else:lid=lid.difference(cut)
 return {'tray':tidy(base),'lid':tidy(lid)}
if __name__=='__main__':
 bases={}
 open_trays={}
 for n in range(1,8):
  print(n,flush=True)
  write('cases%d.json'%n,{h:case(n,h) for h in range(2,11)})
 write('bases.json',bases)
 write('open.json',open_trays)
