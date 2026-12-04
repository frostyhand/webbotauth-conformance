// Minimal Structured Field Values parser and serializer (RFC 9651) covering
// what HTTP Message Signatures uses: Dictionaries, Inner Lists, Items (String,
// Token, Integer, Decimal, Byte Sequence, Boolean) and Parameters.
//
// Items are { value, params } where params is a Map. Byte sequences are
// { bytes: Buffer }. Tokens are { token: 'abc' }.

export class SfError extends Error {}

export function parseDictionary(input) {
  const p = new Parser(input);
  const out = new Map();
  p.ws();
  if (p.done()) return out;
  for (;;) {
    const key = p.key();
    let member;
    if (p.peek() === '=') { p.i++; member = p.itemOrInnerList(); }
    else member = { value: true, params: p.params() };
    out.set(key, member);
    p.ows();
    if (p.done()) return out;
    p.expect(',');
    p.ows();
    if (p.done()) throw new SfError('trailing comma');
  }
}

export function parseItem(input) {
  const p = new Parser(input);
  p.ws();
  const item = p.item();
  p.ws();
  if (!p.done()) throw new SfError('trailing characters after item');
  return item;
}

class Parser {
  constructor(s) { this.s = String(s); this.i = 0; }
  done() { return this.i >= this.s.length; }
  peek() { return this.s[this.i]; }
  ws() { while (this.s[this.i] === ' ') this.i++; }
  ows() { while (this.s[this.i] === ' ' || this.s[this.i] === '\t') this.i++; }
  expect(c) { if (this.s[this.i] !== c) throw new SfError(`expected '${c}' at ${this.i}`); this.i++; }
  key() {
    if (!/[a-z*]/.test(this.peek() ?? '')) throw new SfError(`bad key start at ${this.i}`);
    let k = '';
    while (!this.done() && /[a-z0-9_\-.*]/.test(this.peek())) k += this.s[this.i++];
    return k;
  }
  itemOrInnerList() { return this.peek() === '(' ? this.innerList() : this.item(); }
  innerList() {
    this.expect('(');
    const items = [];
    for (;;) {
      this.ws();
      if (this.peek() === ')') { this.i++; return { inner: items, params: this.params() }; }
      items.push(this.item());
      if (this.peek() !== ' ' && this.peek() !== ')') throw new SfError(`bad inner list at ${this.i}`);
    }
  }
  item() { const value = this.bare(); return { value, params: this.params() }; }
  params() {
    const m = new Map();
    while (this.peek() === ';') {
      this.i++; this.ws();
      const k = this.key();
      let v = true;
      if (this.peek() === '=') { this.i++; v = this.bare(); }
      m.set(k, v);
    }
    return m;
  }
  bare() {
    const c = this.peek();
    if (c === '"') return this.string();
    if (c === ':') return this.bytes();
    if (c === '?') { this.i++; const b = this.s[this.i++]; if (b !== '0' && b !== '1') throw new SfError('bad boolean'); return b === '1'; }
    if (c === '-' || /[0-9]/.test(c ?? '')) return this.number();
    if (/[A-Za-z*]/.test(c ?? '')) return this.token();
    throw new SfError(`unexpected '${c}' at ${this.i}`);
  }
  string() {
    this.expect('"');
    let out = '';
    for (;;) {
      if (this.done()) throw new SfError('unterminated string');
      const c = this.s[this.i++];
      if (c === '\\') { const n = this.s[this.i++]; if (n !== '"' && n !== '\\') throw new SfError('bad escape'); out += n; }
      else if (c === '"') return out;
      else if (c < ' ' || c > '~') throw new SfError('bad string char');
      else out += c;
    }
  }
  bytes() {
    this.expect(':');
    const end = this.s.indexOf(':', this.i);
    if (end < 0) throw new SfError('unterminated byte sequence');
    const b64 = this.s.slice(this.i, end);
    if (!/^[A-Za-z0-9+/=]*$/.test(b64)) throw new SfError('bad base64');
    this.i = end + 1;
    return { bytes: Buffer.from(b64, 'base64') };
  }
  number() {
    const m = /^-?[0-9]{1,15}(\.[0-9]{1,3})?/.exec(this.s.slice(this.i));
    if (!m) throw new SfError('bad number');
    this.i += m[0].length;
    return Number(m[0]);
  }
  token() {
    let t = '';
    while (!this.done() && /[A-Za-z0-9!#$%&'*+\-.^_`|~:/]/.test(this.peek())) t += this.s[this.i++];
    return { token: t };
  }
}

export function serializeBare(v) {
  if (typeof v === 'string') return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  if (typeof v === 'boolean') return v ? '?1' : '?0';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(3)));
  if (v?.bytes) return `:${v.bytes.toString('base64')}:`;
  if (v?.token !== undefined) return v.token;
  throw new SfError('cannot serialize');
}

export function serializeParams(params) {
  let s = '';
  for (const [k, v] of params) s += v === true ? `;${k}` : `;${k}=${serializeBare(v)}`;
  return s;
}

export function serializeItem(item) { return serializeBare(item.value) + serializeParams(item.params); }

export function serializeInnerList(il) {
  return `(${il.inner.map(serializeItem).join(' ')})${serializeParams(il.params)}`;
}
