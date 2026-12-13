import { createManifoldKernel } from "../src/engine/boolean/manifold";
import { revolve, extrude, csg } from "../src/engine/solids";
import { buildThread } from "../src/engine/thread";
import { signedVolume, edgeReport, triCount } from "../src/engine/mesh";
import { buildLoops } from "../src/engine/path2d";

const kernel = await createManifoldKernel();
const rep = (n: string, m: any, exp?: number) => {
  const v = signedVolume(m); const e = edgeReport(m);
  console.log(n.padEnd(22), "tris", triCount(m), "vol", v.toFixed(3), exp ? `(exp ${exp.toFixed(3)})` : "", "open", e.open, "nonman", e.nonManifold);
};
const cyl = revolve([[0,0],[5,0],[5,10],[0,10]], 96);
rep("cyl r5 h10", cyl, Math.PI*25*10);
const hexLoops = buildLoops({type:"polygon", n:6, af:16}, {}, 96);
const hex = extrude(hexLoops, -1, 8);
rep("hex af16 h9", hex, 0.8660254*256*9);
const env = revolve([[0,0],[7.3,0],[7.3,0.6],[10.17,2.25],[10.17,4.74],[7.3,6.4],[0,6.4]], 96);
rep("env", env);
const t0 = Date.now();
const head = csg("intersect", hex, env, kernel);
rep("head csg", head); console.log("csg ms", Date.now()-t0);
const th = buildThread({major: 9.97, pitch:1.5, z0:-20, z1:0, internal:false, hand:1, steps:60, clip:[[-20,3.4],[-20+(4.985-3.4),4.985]]});
rep("thread ext", th); console.log("thread vol / (pi/4 d2^2 L)", signedVolume(th)/(Math.PI/4*9.026**2*20));
const nut = buildThread({major: 10, pitch:1.5, z0:0, z1:8.4, internal:true, hand:1, steps:60, outer:5, clip:[[0,5.4],[0.6,2.0],[7.8,2.0],[8.4,5.4]]});
rep("thread int", nut);
const g = buildLoops({type:"gear", m:2, z:20, b:10}, {}, 96);
console.log("gear pts", g[0].length);
const gear = extrude(g, 0, 10); rep("gear m2 z20", gear);
