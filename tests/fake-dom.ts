/** Just enough of a DOM for the choice screens to be built and clicked without a browser. */
// The screens read and write these by their DOM names, which fallow cannot see.
// fallow-ignore-file unused-class-member
type Listener = (event: unknown) => void;

export class FakeNode {
  children: FakeNode[] = [];
  parent: FakeNode | null = null;
  className = "";
  disabled = false;
  hidden = false;
  type = "";
  innerHTML = "";
  dataset: Record<string, string> = {};
  style = { setProperty(): void {} };
  private text = "";
  private attributes = new Map<string, string>();
  private listeners = new Map<string, Listener[]>();

  readonly tag: string;

  constructor(tag: string) {
    this.tag = tag;
  }

  get textContent(): string {
    return this.text + this.children.map((c) => c.textContent).join("");
  }

  set textContent(value: string) {
    this.replaceChildren();
    this.text = value;
  }

  get firstElementChild(): FakeNode | null {
    return this.children[0] ?? null;
  }

  private names(): string[] {
    return this.className.split(" ").filter(Boolean);
  }

  readonly classList = {
    contains: (name: string): boolean => this.names().includes(name),
    add: (name: string): void => this.classList.toggle(name, true),
    toggle: (name: string, on: boolean): void => {
      const rest = this.names().filter((n) => n !== name);
      this.className = (on ? [...rest, name] : rest).join(" ");
    },
  };

  setAttribute(name: string, value: string): void {
    if (name === "class") this.className = value;
    this.attributes.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  append(...nodes: (FakeNode | string)[]): void {
    for (const node of nodes) {
      const child = typeof node === "string" ? Object.assign(new FakeNode("#text"), { text: node }) : node;
      child.parent = this;
      this.children.push(child);
    }
  }

  prepend(...nodes: FakeNode[]): void {
    for (const node of nodes) node.parent = this;
    this.children.unshift(...nodes);
  }

  replaceChildren(...nodes: (FakeNode | string)[]): void {
    for (const child of this.children) child.parent = null;
    this.children = [];
    this.text = "";
    this.append(...nodes);
  }

  replaceWith(node: FakeNode): void {
    const siblings = this.parent!.children;
    siblings[siblings.indexOf(this)] = node;
    node.parent = this.parent;
    this.parent = null;
  }

  /** Class selectors and tag names only. */
  querySelectorAll(selector: string): FakeNode[] {
    const matches = (n: FakeNode): boolean =>
      selector.startsWith(".") ? n.names().includes(selector.slice(1)) : n.tag === selector;
    return this.children.flatMap((c) => [...(matches(c) ? [c] : []), ...c.querySelectorAll(selector)]);
  }

  querySelector(selector: string): FakeNode | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }

  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  /** As in a browser, a disabled button takes no clicks. */
  click(): void {
    if (this.disabled) return;
    for (const listener of this.listeners.get("click") ?? []) listener({ target: this });
  }

  static focused: FakeNode | null = null;

  focus(): void {
    FakeNode.focused = this;
  }

  remove(): void {
    const siblings = this.parent!.children;
    siblings.splice(siblings.indexOf(this), 1);
    this.parent = null;
  }

  scrollIntoView(): void {}
}

export const fakeDocument = {
  createElement: (tag: string): FakeNode => new FakeNode(tag),
  createElementNS: (_: string, tag: string): FakeNode => new FakeNode(tag),
};
