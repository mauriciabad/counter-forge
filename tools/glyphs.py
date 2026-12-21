from models import *
class Outline(BasePen):
 def __init__(self,gs):
  super().__init__(gs);self.paths=[]
 def _moveTo(self,p):self.paths.append([np.array(p)])
 def _lineTo(self,p):self.paths[-1].append(np.array(p))
 def _qCurveToOne(self,p1,p2):
  a=self.paths[-1][-1]
  for t in np.arange(1,7)/6:self._lineTo((1-t)**2*a+2*(1-t)*t*np.array(p1)+t*t*np.array(p2))
 def _curveToOne(self,p1,p2,p3):
  a=self.paths[-1][-1]
  for t in np.arange(1,9)/8:self._lineTo((1-t)**3*a+3*(1-t)**2*t*np.array(p1)+3*(1-t)*t*t*np.array(p2)+t**3*np.array(p3))
font=TTFont(ROOT/'tools/type.ttf')
gs=font.getGlyphSet()
out={}
for c,g in font.getBestCmap().items():
 if c<32 or (c>383 and c not in [8722,215,8734,8211,8217,8226]):continue
 pen=Outline(gs);gs[g].draw(pen)
 shape=Polygon()
 for path in pen.paths:
  if len(path)>2:shape=shape.symmetric_difference(Polygon(path).buffer(0))
 if shape.is_empty:continue
 shape=sh.set_precision(shape,0.2).simplify(1.7)
 pieces=[shape] if shape.geom_type=='Polygon' else list(shape.geoms)
 m=tm.util.concatenate([straight(p,0,.8) for p in pieces if p.area>1])
 if not m.is_volume: print("skipped",chr(c));continue
 try:mesh=tidy(m)
 except AssertionError:print('bad',chr(c));continue
 out[chr(c)]={**mesh,'advance':gs[g].width,'bounds':shape.bounds}
print(len(out),out['+']['bounds'],out['1']['bounds'])
write('font.json',out)
