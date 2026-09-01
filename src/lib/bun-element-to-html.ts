type BunNode =
  | string
  | number
  | boolean
  | null
  | undefined
  | BunElement
  | BunNode[];

type BunElement = {
  $$typeof?: symbol;
  type: string | symbol | ((props: Record<string, unknown>) => BunNode);
  props: Record<string, unknown> & {
    children?: BunNode;
    className?: string;
    dangerouslySetInnerHTML?: { __html: string };
  };
};

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

function escapeHtml(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function attrsToString(props: Record<string, unknown>) {
  const skip = new Set(["children", "dangerouslySetInnerHTML", "ref", "key"]);
  const parts: string[] = [];
  for (const [key, value] of Object.entries(props)) {
    if (skip.has(key) || value == null || value === false) continue;
    const name = key === "className" ? "class" : key === "htmlFor" ? "for" : key;
    if (value === true) {
      parts.push(name);
      continue;
    }
    if (typeof value === "string" || typeof value === "number") {
      parts.push(`${name}="${escapeHtml(String(value))}"`);
    }
  }
  return parts.length ? " " + parts.join(" ") : "";
}

/** Serialize Bun.markdown.react() / React elements without react-dom/server. */
export function bunElementToHtml(node: BunNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") {
    return escapeHtml(String(node));
  }
  if (Array.isArray(node)) return node.map(bunElementToHtml).join("");

  const el = node as BunElement;
  const { type, props } = el;

  if (typeof type === "function") {
    return bunElementToHtml(type(props));
  }

  // Fragment / special symbols — just children
  if (typeof type === "symbol" || type == null) {
    return bunElementToHtml(props.children);
  }

  if (typeof type !== "string") {
    return bunElementToHtml(props.children);
  }

  if (props.dangerouslySetInnerHTML?.__html != null) {
    return `<${type}${attrsToString(props)}>${props.dangerouslySetInnerHTML.__html}</${type}>`;
  }

  if (VOID.has(type)) {
    return `<${type}${attrsToString(props)} />`;
  }

  return `<${type}${attrsToString(props)}>${bunElementToHtml(props.children)}</${type}>`;
}
