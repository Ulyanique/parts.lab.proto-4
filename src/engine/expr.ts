/**
 * Безопасный вычислитель выражений для JSON-каталога.
 * Тригонометрия — в ГРАДУСАХ (инженерная привычка).
 * Поддержка: числа, строки, массивы, + - * / % ^, сравнения, && || !, тернарный ?:,
 * вызовы функций и индексирование a[i].
 */

export type Scope = Record<string, any>;
export interface ExpressionTable {
  readonly cols: readonly string[];
  readonly rows: Readonly<Record<string, readonly unknown[]>>;
}

/** Data-only context, supplied per evaluation; cached programs never capture a catalog. */
export interface ExpressionContext {
  readonly tables?: Readonly<Record<string, ExpressionTable>>;
}

const EMPTY_CONTEXT: ExpressionContext = Object.freeze({});
type Node = (s: Scope, context?: ExpressionContext) => any;

interface Tok {
  t: "num" | "id" | "str" | "op" | "end";
  v: any;
}

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\t" || c === "\n" || c === "\r") {
      i++;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] || ""))) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i))!;
      out.push({ t: "num", v: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!;
      out.push({ t: "id", v: m[0] });
      i += m[0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = "";
      while (j < src.length && src[j] !== c) s += src[j++];
      if (j >= src.length) throw new Error("Незакрытая строка в выражении");
      out.push({ t: "str", v: s });
      i = j + 1;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["<=", ">=", "==", "!=", "&&", "||"].includes(two)) {
      out.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    if ("+-*/%^()[],?:<>!".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
      continue;
    }
    throw new Error(`Недопустимый символ «${c}» в выражении: ${src}`);
  }
  out.push({ t: "end", v: null });
  return out;
}

const num = (x: any): number => (typeof x === "number" ? x : Number(x));

const FN: Record<string, (a: any[], s: Scope, context: ExpressionContext) => any> = {
  sin: (a) => Math.sin(num(a[0]) * D2R),
  cos: (a) => Math.cos(num(a[0]) * D2R),
  tan: (a) => Math.tan(num(a[0]) * D2R),
  asin: (a) => Math.asin(num(a[0])) * R2D,
  acos: (a) => Math.acos(num(a[0])) * R2D,
  atan: (a) => Math.atan(num(a[0])) * R2D,
  atan2: (a) => Math.atan2(num(a[0]), num(a[1])) * R2D,
  rad: (a) => num(a[0]) * D2R,
  deg: (a) => num(a[0]) * R2D,
  sqrt: (a) => Math.sqrt(num(a[0])),
  abs: (a) => Math.abs(num(a[0])),
  sign: (a) => Math.sign(num(a[0])),
  pow: (a) => Math.pow(num(a[0]), num(a[1])),
  exp: (a) => Math.exp(num(a[0])),
  log: (a) => Math.log(num(a[0])),
  hypot: (a) => Math.hypot(...a.map(num)),
  floor: (a) => Math.floor(num(a[0])),
  ceil: (a) => Math.ceil(num(a[0])),
  round: (a) => {
    const n = a[1] == null ? 0 : num(a[1]);
    const k = Math.pow(10, n);
    return Math.round(num(a[0]) * k) / k;
  },
  min: (a) => Math.min(...(Array.isArray(a[0]) ? a[0] : a).map(num)),
  max: (a) => Math.max(...(Array.isArray(a[0]) ? a[0] : a).map(num)),
  clamp: (a) => Math.min(Math.max(num(a[0]), num(a[1])), num(a[2])),
  mod: (a) => ((num(a[0]) % num(a[1])) + num(a[1])) % num(a[1]),
  lerp: (a) => num(a[0]) + (num(a[1]) - num(a[0])) * num(a[2]),
  /** эвольвентная функция inv(α) = tg α − α(рад); α в градусах, результат в радианах */
  inv: (a) => Math.tan(num(a[0]) * D2R) - num(a[0]) * D2R,
  nearest: (a) => {
    const x = num(a[0]);
    const list: number[] = a[1];
    let best = list[0];
    for (const v of list) if (Math.abs(v - x) < Math.abs(best - x)) best = v;
    return best;
  },
  between: (a) => (a[0] as number[]).filter((v) => v >= num(a[1]) - 1e-9 && v <= num(a[2]) + 1e-9),
  at: (a) => a[0][Math.max(0, Math.min(a[0].length - 1, Math.floor(num(a[1]))))],
  len: (a) => a[0].length,
  has: (a) => (a[0] as any[]).includes(a[1]),
  range: (a) => {
    const start = num(a[0]), end = num(a[1]);
    const step = a[2] == null ? 1 : num(a[2]);
    if (![start, end, step].every(Number.isFinite) || step <= 0) {
      throw new Error("range(): нужны конечные границы и положительный шаг");
    }
    const count = Math.max(0, Math.floor((end - start + 1e-9) / step) + 1);
    if (!Number.isSafeInteger(count) || count > 10000) throw new Error("range(): лимит 10000 элементов");
    return Array.from({ length: count }, (_, i) => Math.round((start + i * step) * 1e6) / 1e6);
  },
  str: (a) => String(a[0]),
  fmt: (a) => {
    const d = a[1] == null ? 2 : num(a[1]);
    return String(parseFloat(num(a[0]).toFixed(d)));
  },
  tbl: (a, _scope, context) => {
    if (!context.tables) throw new Error("tbl(): таблицы не подключены");
    const name = String(a[0]);
    const t = Object.prototype.hasOwnProperty.call(context.tables, name) ? context.tables[name] : undefined;
    if (!t) throw new Error(`tbl(): нет таблицы «${a[0]}»`);
    const key = String(a[1]);
    const row = Object.prototype.hasOwnProperty.call(t.rows, key) ? t.rows[key] : undefined;
    if (!row) throw new Error(`tbl(): нет строки «${a[1]}» в «${a[0]}»`);
    const ci = t.cols.indexOf(String(a[2]));
    if (ci < 0) throw new Error(`tbl(): нет колонки «${a[2]}» в «${a[0]}»`);
    return row[ci];
  },
};

class Parser {
  i = 0;
  constructor(
    private toks: Tok[],
    private src: string,
  ) {}
  peek() {
    return this.toks[this.i];
  }
  isOp(v: string) {
    const t = this.peek();
    return t.t === "op" && t.v === v;
  }
  expect(v: string) {
    if (!this.isOp(v)) throw new Error(`Ожидалось «${v}» в выражении: ${this.src}`);
    this.i++;
  }
  parse(): Node {
    const n = this.ternary();
    if (this.peek().t !== "end") throw new Error(`Лишние символы в выражении: ${this.src}`);
    return n;
  }
  ternary(): Node {
    const c = this.or();
    if (this.isOp("?")) {
      this.i++;
      const a = this.ternary();
      this.expect(":");
      const b = this.ternary();
      return (s, context = EMPTY_CONTEXT) => (c(s, context) ? a(s, context) : b(s, context));
    }
    return c;
  }
  or(): Node {
    let l = this.and();
    while (this.isOp("||")) {
      this.i++;
      const L = l;
      const r = this.and();
      l = (s, context = EMPTY_CONTEXT) => L(s, context) || r(s, context);
    }
    return l;
  }
  and(): Node {
    let l = this.eq();
    while (this.isOp("&&")) {
      this.i++;
      const L = l;
      const r = this.eq();
      l = (s, context = EMPTY_CONTEXT) => L(s, context) && r(s, context);
    }
    return l;
  }
  eq(): Node {
    let l = this.rel();
    while (this.isOp("==") || this.isOp("!=")) {
      const op = this.peek().v;
      this.i++;
      const L = l;
      const r = this.rel();
      l = op === "==" ? (s, context = EMPTY_CONTEXT) => L(s, context) == r(s, context) : (s, context = EMPTY_CONTEXT) => L(s, context) != r(s, context);
    }
    return l;
  }
  rel(): Node {
    let l = this.add();
    while (this.isOp("<") || this.isOp(">") || this.isOp("<=") || this.isOp(">=")) {
      const op = this.peek().v;
      this.i++;
      const L = l;
      const r = this.add();
      if (op === "<") l = (s, context = EMPTY_CONTEXT) => L(s, context) < r(s, context);
      else if (op === ">") l = (s, context = EMPTY_CONTEXT) => L(s, context) > r(s, context);
      else if (op === "<=") l = (s, context = EMPTY_CONTEXT) => L(s, context) <= r(s, context);
      else l = (s, context = EMPTY_CONTEXT) => L(s, context) >= r(s, context);
    }
    return l;
  }
  add(): Node {
    let l = this.mul();
    while (this.isOp("+") || this.isOp("-")) {
      const op = this.peek().v;
      this.i++;
      const L = l;
      const r = this.mul();
      l = op === "+" ? (s, context = EMPTY_CONTEXT) => L(s, context) + r(s, context) : (s, context = EMPTY_CONTEXT) => L(s, context) - r(s, context);
    }
    return l;
  }
  mul(): Node {
    let l = this.unary();
    while (this.isOp("*") || this.isOp("/") || this.isOp("%")) {
      const op = this.peek().v;
      this.i++;
      const L = l;
      const r = this.unary();
      if (op === "*") l = (s, context = EMPTY_CONTEXT) => L(s, context) * r(s, context);
      else if (op === "/") l = (s, context = EMPTY_CONTEXT) => L(s, context) / r(s, context);
      else l = (s, context = EMPTY_CONTEXT) => L(s, context) % r(s, context);
    }
    return l;
  }
  unary(): Node {
    if (this.isOp("-")) {
      this.i++;
      const u = this.unary();
      return (s, context = EMPTY_CONTEXT) => -u(s, context);
    }
    if (this.isOp("+")) {
      this.i++;
      return this.unary();
    }
    if (this.isOp("!")) {
      this.i++;
      const u = this.unary();
      return (s, context = EMPTY_CONTEXT) => !u(s, context);
    }
    return this.pow();
  }
  pow(): Node {
    const base = this.postfix();
    if (this.isOp("^")) {
      this.i++;
      const e = this.unary();
      return (s, context = EMPTY_CONTEXT) => Math.pow(base(s, context), e(s, context));
    }
    return base;
  }
  postfix(): Node {
    let n = this.primary();
    while (this.isOp("[")) {
      this.i++;
      const idx = this.ternary();
      this.expect("]");
      const N = n;
      n = (s, context = EMPTY_CONTEXT) => N(s, context)[idx(s, context)];
    }
    return n;
  }
  primary(): Node {
    const t = this.peek();
    if (t.t === "num") {
      this.i++;
      const v = t.v;
      return () => v;
    }
    if (t.t === "str") {
      this.i++;
      const v = t.v;
      return () => v;
    }
    if (t.t === "id") {
      this.i++;
      const name: string = t.v;
      if (this.isOp("(")) {
        this.i++;
        const args: Node[] = [];
        if (!this.isOp(")")) {
          args.push(this.ternary());
          while (this.isOp(",")) {
            this.i++;
            args.push(this.ternary());
          }
        }
        this.expect(")");
        const f = FN[name];
        if (!f) throw new Error(`Неизвестная функция ${name}() в выражении: ${this.src}`);
        return (s, context = EMPTY_CONTEXT) => f(args.map((a) => a(s, context)), s, context);
      }
      return (s) => {
        if (Object.prototype.hasOwnProperty.call(s, name)) return s[name];
        if (name === "pi" || name === "PI") return Math.PI;
        if (name === "true") return true;
        if (name === "false") return false;
        throw new Error(`Неизвестная переменная «${name}» в выражении: ${this.src}`);
      };
    }
    if (this.isOp("(")) {
      this.i++;
      const n = this.ternary();
      this.expect(")");
      return n;
    }
    if (this.isOp("[")) {
      this.i++;
      const items: Node[] = [];
      if (!this.isOp("]")) {
        items.push(this.ternary());
        while (this.isOp(",")) {
          this.i++;
          items.push(this.ternary());
        }
      }
      this.expect("]");
      return (s, context = EMPTY_CONTEXT) => items.map((a) => a(s, context));
    }
    throw new Error(`Неожиданный токен в выражении: ${this.src}`);
  }
}

const cache = new Map<string, Node>();

export function compile(src: string): Node {
  let n = cache.get(src);
  if (!n) {
    if (src.length > 4096) throw new Error("Выражение слишком длинное (лимит 4096)");
    const tokens = tokenize(src);
    if (tokens.length > 512) throw new Error("Слишком много токенов в выражении (лимит 512)");
    let depth = 0;
    for (const t of tokens) {
      if (t.t === "op" && (t.v === "(" || t.v === "[")) depth++;
      if (depth > 40) throw new Error("Выражение слишком вложенное (лимит 40)");
      if (t.t === "op" && (t.v === ")" || t.v === "]")) depth--;
    }
    n = new Parser(tokens, src).parse();
    if (cache.size >= 1000) cache.delete(cache.keys().next().value!);
    cache.set(src, n);
  }
  return n;
}

export function evaluate(src: string, scope: Scope, context: ExpressionContext = EMPTY_CONTEXT): any {
  return compile(src)(scope, context);
}

/** Число → число; строка → выражение; массив → поэлементно; объект → как есть */
export function ev(v: any, scope: Scope, context: ExpressionContext = EMPTY_CONTEXT): any {
  if (typeof v === "number" || typeof v === "boolean" || v == null) return v;
  if (typeof v === "string") return evaluate(v, scope, context);
  if (Array.isArray(v)) return v.map((x) => ev(x, scope, context));
  return v;
}

export function evNum(v: any, scope: Scope, fallback = 0, context: ExpressionContext = EMPTY_CONTEXT): number {
  if (v == null) return fallback;
  const r = ev(v, scope, context);
  const n = Number(r);
  if (!Number.isFinite(n)) throw new Error(`Выражение «${String(v)}» не является числом (${String(r)})`);
  return n;
}

/** Шаблон «Болт M{size}×{l}» — в фигурных скобках выражения */
export function template(tpl: string, scope: Scope, context: ExpressionContext = EMPTY_CONTEXT): string {
  return tpl.replace(/\{([^}]+)\}/g, (_m, e) => {
    try {
      const v = evaluate(e, scope, context);
      return typeof v === "number" ? String(parseFloat(v.toFixed(3))) : String(v);
    } catch {
      return "?";
    }
  });
}

/** Explicit scoped facade for consumers with many expressions (builds, paths, assemblies). */
export function createEvaluator(context: ExpressionContext = EMPTY_CONTEXT) {
  return {
    evaluate: (src: string, scope: Scope) => evaluate(src, scope, context),
    ev: (value: any, scope: Scope) => ev(value, scope, context),
    evNum: (value: any, scope: Scope, fallback = 0) => evNum(value, scope, fallback, context),
    template: (text: string, scope: Scope) => template(text, scope, context),
  };
}
export type Evaluator = ReturnType<typeof createEvaluator>;
export const defaultEvaluator: Evaluator = createEvaluator();
