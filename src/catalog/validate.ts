import { SURFACE_PROCESSES } from "../engine/surface/process";
import Ajv from "ajv";
import { migrateLegacyPassport, passportErrors } from "./passport";
import type { Catalog, PartDef } from "../engine/build";

const hasOwn = (value: object, key: PropertyKey) => Object.prototype.hasOwnProperty.call(value, key);

const text = { type: "string", minLength: 1 };
const expression = { type: ["number", "string", "boolean", "array", "null"] };
const object = { type: "object" };
const stringList = { type: "array", items: text, minItems: 1 };
const schema = {
  type: "object",
  required: ["id", "kind", "category", "name", "designations"],
  properties: {
    id: { ...text, pattern: "^[a-zA-Z0-9_-]+$" },
    kind: { enum: ["part", "assembly"] },
    category: text,
    name: { type: "object", required: ["ru", "en"], properties: { ru: text, en: text } },
    designations: stringList,
    description: { type: "string" },
    designation: { type: "string" },
    table: { type: "object", required: ["ref", "key"], properties: { ref: text, key: text } },
    params: {
      type: "object",
      additionalProperties: {
        type: "object",
        properties: {
          type: { enum: ["select", "number", "toggle"] },
          label: text, unit: text, hint: text,
          values: expression, default: expression, min: expression, max: expression,
          step: { type: "number", exclusiveMinimum: 0 },
          options: {
            type: "array",
            items: {
              anyOf: [
                { type: ["number", "string", "boolean"] },
                { type: "object", required: ["v", "l"], properties: { v: expression, l: text } },
              ],
            },
          },
        },
      },
    },
    slots: {
      type: "object",
      additionalProperties: {
        type: "object", required: ["label", "options", "default"],
        properties: { label: text, options: stringList, default: text },
      },
    },
    derive: { type: "object", additionalProperties: expression },
    show: {
      type: "array", items: {
        type: "object", required: ["label"],
        properties: {
          label: text, k: text, expr: text, unit: { type: "string" },
          prec: { type: "integer", minimum: 0, maximum: 20 },
        },
      },
    },
    bodies: {
      type: "array", minItems: 1, items: {
        type: "object", required: ["name", "material", "solid"],
        properties: { name: text, material: text, solid: { $ref: "#/$defs/solid" } },
      },
    },
    components: {
      type: "array", minItems: 1, items: {
        type: "object", required: ["name", "ref"],
        properties: { name: text, ref: text, params: object, material: text, pattern: object },
      },
    },
  },
  allOf: [
    { if: { properties: { kind: { const: "part" } } }, then: { required: ["bodies"] } },
    { if: { properties: { kind: { const: "assembly" } } }, then: { required: ["components"] } },
  ],
  $defs: {
    solid: {
      type: "object", required: ["type"],
      properties: {
        type: { enum: ["revolve", "extrude", "loft", "thread", "union", "subtract", "intersect", "merge", "pattern"] },
        surface: { type: "object", additionalProperties: false, properties: Object.fromEntries(["all", "end", "side", "chamfer", "clip"].map((key) => [key, { enum: [...SURFACE_PROCESSES] }])) },
        surfaceClip: { type: ["number", "string"] },
        children: { type: "array", minItems: 1, items: { $ref: "#/$defs/solid" } },
        child: { $ref: "#/$defs/solid" },
        profile: { type: ["string", "array"] }, shape: { type: ["object", "array", "string"] },
        sections: { type: "array", minItems: 2, items: { type: "object", required: ["z", "shape"] } },
        polar: { type: "object", required: ["count"], properties: { count: expression } },
        linear: { type: "object", required: ["count", "step"], properties: { count: expression, step: expression } },
      },
      allOf: [
        { if: { properties: { type: { const: "revolve" } } }, then: { required: ["profile"] } },
        { if: { properties: { type: { const: "extrude" } } }, then: { required: ["shape", "z1"] } },
        { if: { properties: { type: { const: "loft" } } }, then: { required: ["sections"] } },
        { if: { properties: { type: { const: "thread" } } }, then: { required: ["major", "pitch", "z0", "z1"] } },
        { if: { properties: { type: { enum: ["union", "subtract", "intersect", "merge"] } } }, then: { required: ["children"] } },
        { if: { properties: { type: { const: "pattern" } } }, then: { required: ["child"], anyOf: [{ required: ["polar"] }, { required: ["linear"] }] } },
      ],
    },
  },
};

const validate = new Ajv({ allErrors: true, strict: false, allowUnionTypes: true }).compile(schema);

/** Bound traversal before recursive schema validation; reject prototype-sensitive keys. */
function checkBudget(value: unknown, path = "$", depth = 0, budget = { nodes: 0 }) {
  if (++budget.nodes > 20000 || depth > 40) throw new Error(`${path}: JSON слишком сложный`);
  if (typeof value === "number" && !Number.isFinite(value)) throw new Error(`${path}: требуется конечное число`);
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (["__proto__", "prototype", "constructor"].includes(key)) throw new Error(`${path}.${key}: запрещённый ключ`);
    checkBudget(child, `${path}.${key}`, depth + 1, budget);
  }
}

/** Validate the resolved definition edited in the sandbox, not raw `extends` fragments. */
export function parsePartJson(text: string, cat: Catalog, expectedId: string): PartDef {
  if (text.length > 500000) throw new Error("JSON: превышен лимит 500 КБ");
  const value: unknown = JSON.parse(text);
  checkBudget(value);
  if (!validate(value)) {
    const error = validate.errors![0];
    throw new Error(`${error.instancePath || "$"}: ${error.message}`);
  }
  const def = migrateLegacyPassport(value as PartDef);
  const errors = passportErrors(def);
  if (errors.length) throw new Error(errors[0]);
  if (def.id !== expectedId) throw new Error("/id: изменение идентификатора в песочнице не поддерживается");
  if (def.table && !hasOwn(cat.tables, def.table.ref)) throw new Error("/table/ref: неизвестная таблица");
  for (const [key, slot] of Object.entries(def.slots ?? {})) {
    if (!slot.options.includes(slot.default)) throw new Error(`/slots/${key}/default: нет в options`);
    for (const id of slot.options) {
      if (!hasOwn(cat.materials, id)) throw new Error(`/slots/${key}: неизвестный материал ${id}`);
    }
  }
  for (const [i, body] of (def.bodies ?? []).entries()) {
    if (!hasOwn(def.slots ?? {}, body.material) && !hasOwn(cat.materials, body.material)) {
      throw new Error(`/bodies/${i}/material: неизвестный материал или слот`);
    }
  }
  for (const [i, comp] of (def.components ?? []).entries()) {
    if (!hasOwn(cat.parts, comp.ref) || cat.parts[comp.ref].kind !== "part") {
      throw new Error(`/components/${i}/ref: требуется существующая деталь`);
    }
    if (comp.material && !hasOwn(def.slots ?? {}, comp.material)) throw new Error(`/components/${i}/material: неизвестный слот`);
  }
  return def;
}
