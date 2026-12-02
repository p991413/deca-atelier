/**
 * 世界陆地轮廓：world-atlas 的 land-110m（TopoJSON，55KB）
 * 这里解码成经纬度多边形环，再交给 canvas 栅格化成地球贴图。
 * 只保留解码器本身，不引入 topojson-client 依赖。
 */

type Topo = {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: number[][][];
  objects: { land: { geometries: { type: string; arcs: any }[] } };
};

export type Ring = [number, number][];

export function decodeLand(topo: Topo): Ring[] {
  const [sx, sy] = topo.transform.scale;
  const [tx, ty] = topo.transform.translate;

  // delta-encoded quantized arcs -> lon/lat
  const arcs = topo.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [x * sx + tx, y * sy + ty] as [number, number];
    });
  });

  const rings: Ring[] = [];
  for (const geom of topo.objects.land.geometries) {
    const polys = geom.type === 'Polygon' ? [geom.arcs] : geom.arcs;
    for (const poly of polys) {
      for (const ring of poly) {
        const pts: Ring = [];
        for (const idx of ring) {
          const arc = idx >= 0 ? arcs[idx] : arcs[~idx].slice().reverse();
          for (const p of arc) {
            const last = pts[pts.length - 1];
            if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
          }
        }
        if (pts.length > 2) rings.push(pts);
      }
    }
  }
  return rings;
}