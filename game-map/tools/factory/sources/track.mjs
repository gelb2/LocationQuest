// Read tracking for Node stages: the same line track.py writes to F/<reader>/reads.jsonl (EDITOR-PLAN.md 1.2).
//
//   import { Tracker } from "./track.mjs";
//   const t = new Tracker({ reader: "verify" });
//   const r = t.read("seoul/seoul-open/OA-22424/서울시 건축물대장 표제부.csv", "건물");
//   r.row(); r.inZone(); r.adopt("높이");   // per row read / row inside the zone / value taken
//   r.end();                                // writes the line
//   // or: for await (const row of t.rows(path, "건물", rows, { inZone: (x) => .., adopt: (x) => ["높이"] })) { .. }
//
// A file that is in no registry group throws (a stage cannot open a source the registry does not know).
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const LAYERS = ["건물", "도로", "시설", "나무", "지면", "명소", "간판"];
export const READERS = ["sources", "run", "facts", "layers", "landmarks", "shape", "materials", "verify", "agents", "baseline", "audit", "store"];

export function mainCheckout() {
  if (process.env.LQ_REPO_ROOT) return process.env.LQ_REPO_ROOT;
  try {
    const out = execFileSync("git", ["-C", HERE, "rev-parse", "--git-common-dir"], { encoding: "utf8" }).trim();
    return dirname(resolve(HERE, out));
  } catch {
    return resolve(HERE, "../../../..");
  }
}

export function factoryDir(repo = mainCheckout()) {
  return process.env.FACTORY_DIR || join(repo, "game-map", ".terrain-cache", "seoul", "factory");
}

export function loadRegistry(path = process.env.FACTORY_REGISTRY || join(HERE, "registry.json")) {
  const reg = JSON.parse(readFileSync(path, "utf8"));
  for (const g of reg.groups) g._re = new RegExp(g.match, "u");
  return reg;
}

export function runId(name = "run") {
  if (process.env.FACTORY_RUN) return process.env.FACTORY_RUN;
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}-${name}`;
}

class Read {
  constructor(tracker, group, root, file, layer) {
    Object.assign(this, { tracker, group, root, file, layer });
    this.rows = 0;
    this.inZoneCount = 0;
    this.adopted = {};
    this.path = join(tracker.roots[root], file);
  }
  row(n = 1) { this.rows += n; }
  inZone(n = 1) { this.inZoneCount += n; }
  adopt(field, n = 1) { this.adopted[field] = (this.adopted[field] ?? 0) + n; }
  line() {
    const adopted = {};
    for (const k of Object.keys(this.adopted).sort()) adopted[k] = this.adopted[k];
    const d = { run: this.tracker.run, source: this.group.id, file: this.file, reader: this.tracker.reader, layer: this.layer, rows: this.rows, inZone: this.inZoneCount, adopted };
    if (!(this.group.uses ?? []).some((u) => u.reader === this.tracker.reader && u.layer === this.layer)) d.unlisted = true;
    return JSON.stringify(d);
  }
  end() {
    this.tracker.write(this);
    return this;
  }
}

export class Tracker {
  constructor({ reader, run, registry, repo = mainCheckout(), out } = {}) {
    if (!READERS.includes(reader)) throw new Error(`unknown reader ${reader}; one of ${READERS.join(", ")}`);
    this.reader = reader;
    this.run = run ?? runId();
    this.reg = typeof registry === "object" && registry ? registry : loadRegistry(registry);
    for (const g of this.reg.groups) g._re ??= new RegExp(g.match, "u");
    this.roots = Object.fromEntries(this.reg.roots.map((r) => [r.id, resolve(repo, r.path)]));
    this.out = out ?? join(factoryDir(repo), reader, "reads.jsonl");
  }
  split(ref) {
    ref = String(ref).replaceAll("\\", "/");
    const m = /^([a-z]+):([^/\\].*)$/.exec(ref);
    if (m && this.roots[m[1]]) return [m[1], m[2]];
    if (isAbsolute(ref)) {
      let best = null;
      for (const [id, base] of Object.entries(this.roots)) {
        const rel = relative(base, resolve(ref));
        if (!rel.startsWith("..") && !isAbsolute(rel) && (!best || base.length > this.roots[best[0]].length)) best = [id, rel.split("\\").join("/")];
      }
      if (best) return best;
      throw new Error(`not under a registry root: ${ref}`);
    }
    return ["cache", ref.replace(/^\.\//, "")];
  }
  groupOf(root, file) {
    const found = this.reg.groups.filter((g) => g.root === root && g._re.test(file));
    if (found.length !== 1) throw new Error(`${found.length ? `in more than one group (${found.map((g) => g.id).join(", ")})` : "not in the source registry"}: ${root}:${file}`);
    return found[0];
  }
  read(ref, layer) {
    if (!LAYERS.includes(layer)) throw new Error(`unknown layer ${layer}; one of ${LAYERS.join(", ")}`);
    const [root, file] = this.split(ref);
    return new Read(this, this.groupOf(root, file), root, file, layer);
  }
  async *rows(ref, layer, iterable, { inZone, adopt } = {}) {
    const r = this.read(ref, layer);
    for await (const item of iterable) {
      r.row();
      if (!inZone || inZone(item)) {
        r.inZone();
        for (const f of (adopt?.(item)) ?? []) r.adopt(f);
      }
      yield item;
    }
    r.end();
  }
  write(r) {
    mkdirSync(dirname(this.out), { recursive: true });
    appendFileSync(this.out, r.line() + "\n");
  }
}
