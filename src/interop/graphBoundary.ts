import { parseMaterialPackage, parseBoundedJson, type MaterialPackage } from "./material";

export type RawDialect = "matgen/graph" | "procmat/graph";
export type GraphNode = { id: string; type: string; params: Record<string, unknown>; links: Record<string, { node: string; out?: string }>; inputs: Record<string, unknown> };
const fail = (message: string): never => { throw new Error(`LABS bridge: ${message}`); };
export const record = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** Проверяем только безопасную структуру и связи, не полный DSL/GLSL лабораторий. */
export function graphBoundary(text: string, rawDialect?: RawDialect): { pkg: MaterialPackage; nodes: GraphNode[]; output: GraphNode; matgen: boolean } {
  let pkg: MaterialPackage;
  if (rawDialect) {
    if (!["matgen/graph", "procmat/graph"].includes(rawDialect)) fail("неизвестный raw dialect");
    const doc = parseBoundedJson(text);
    if (!record(doc)) fail("raw graph должен быть объектом");
    pkg = parseMaterialPackage(JSON.stringify({ schema: "lab.material/1", id: (doc as Record<string, unknown>).id, name: (doc as Record<string, unknown>).name,
      source: { project: "external" }, native: { dialect: rawDialect, version: 1, document: doc } }));
  } else pkg = parseMaterialPackage(text);
  if (!pkg.native || !["matgen/graph", "procmat/graph"].includes(pkg.native.dialect)) fail("нужен envelope с явным matgen/graph или procmat/graph");
  const doc = pkg.native!.document, matgen = pkg.native!.dialect === "matgen/graph";
  if (doc.schema !== "procmat/1" || doc.id !== pkg.id || doc.name !== pkg.name) fail("native schema/id/name не совпадают с envelope");
  if (!Array.isArray(doc.nodes) || doc.nodes.length < 1 || doc.nodes.length > 512) fail("nodes: ожидается 1…512 узлов");
  if (matgen && !record(doc.phys)) fail("matgen требует phys");
  const nodes: GraphNode[] = (doc.nodes as unknown[]).map((n) => {
    if (!record(n) || typeof n.id !== "string" || !/^[\w-]{1,80}$/.test(n.id) || typeof n.type !== "string") return fail("невалидный узел");
    if ((matgen ? "in" : "inputs") in n) fail(`неверный dialect у ${n.id}`);
    if (n.params !== undefined && !record(n.params)) fail(`params: ${n.id}`);
    const inputs = n[matgen ? "inputs" : "in"] ?? {};
    if (!record(inputs)) return fail(`inputs: ${n.id}`);
    const links: GraphNode["links"] = {};
    for (const [key, v] of Object.entries(inputs)) {
      if (matgen) {
        if (record(v) && typeof v.node === "string" && (v.out === undefined || typeof v.out === "string") && Object.keys(v).every((k) => k === "node" || k === "out")) links[key] = { node: v.node, out: v.out as string | undefined };
        else if (typeof v !== "number" && typeof v !== "string") fail(`невалидный input: ${n.id}.${key}`);
      } else {
        if (typeof v !== "string" || !/^[\w-]+(?:\.[\w-]+)?$/.test(v)) fail(`невалидная связь: ${n.id}.${key}`);
        const [node, out] = (v as string).split("."); links[key] = { node, out };
      }
    }
    return { id: n.id, type: n.type, params: n.params as Record<string, unknown> ?? {}, links, inputs };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  if (byId.size !== nodes.length) fail("повторяющиеся node IDs");
  const active = new Set<string>(), done = new Set<string>();
  const visit = (n: GraphNode) => {
    if (active.has(n.id)) fail(`цикл: ${n.id}`);
    if (done.has(n.id)) return;
    active.add(n.id);
    for (const ref of Object.values(n.links)) { const child = byId.get(ref.node); if (!child) fail(`нет узла: ${ref.node}`); visit(child!); }
    active.delete(n.id); done.add(n.id);
  };
  for (const n of nodes) visit(n);
  const outputs = nodes.filter((n) => n.type === "output");
  if (outputs.length !== 1) fail("нужен ровно один output");
  return { pkg, nodes, output: outputs[0], matgen };
}
