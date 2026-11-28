/** Safe arithmetic evaluator (no eval): numbers, + - * / ^ %, parentheses, unary minus. */
export function evaluate(expr: string): number {
  const src = expr.replace(/[,₹\s]/g, "");
  if (!src) throw new Error("Empty expression");
  if (src.length > 300) throw new Error("Expression too long");
  let i = 0;
  const peek = () => src[i];
  const number = (): number => {
    const m = /^\d*\.?\d+(e[+-]?\d+)?/i.exec(src.slice(i));
    if (!m) throw new Error(`Unexpected “${peek() ?? "end"}” at ${i}`);
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const factor = (): number => {
    if (peek() === "-") { i++; return -factor(); }
    if (peek() === "+") { i++; return factor(); }
    let v: number;
    if (peek() === "(") {
      i++;
      v = expression();
      if (peek() !== ")") throw new Error("Missing )");
      i++;
    } else v = number();
    if (peek() === "%") { i++; v = v / 100; }
    if (peek() === "^") { i++; v = Math.pow(v, factor()); }
    return v;
  };
  const term = (): number => {
    let v = factor();
    while (peek() === "*" || peek() === "/") {
      const op = src[i++];
      const r = factor();
      if (op === "/" && r === 0) throw new Error("Division by zero");
      v = op === "*" ? v * r : v / r;
    }
    return v;
  };
  const expression = (): number => {
    let v = term();
    while (peek() === "+" || peek() === "-") {
      const op = src[i++];
      v = op === "+" ? v + term() : v - term();
    }
    return v;
  };
  const out = expression();
  if (i < src.length) throw new Error(`Unexpected “${src[i]}” at ${i}`);
  return Math.round(out * 1e6) / 1e6;
}
