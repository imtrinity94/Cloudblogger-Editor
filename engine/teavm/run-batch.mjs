// Test helper: runs a batch of engine requests (one JSON per line) on the TeaVM build, printing one
// response per line, like the Java Launcher's "batch" mode.  node run-batch.mjs <engine.mjs> <batch.jsonl>
import fs from "fs";
import { pathToFileURL } from "url";

const engine = await import(pathToFileURL(process.argv[2]).href);
const lines = fs.readFileSync(process.argv[3], "utf8").split("\n").filter(Boolean);
const out = [];
for (const line of lines) {
    const job = JSON.parse(line);
    let res;
    try {
        res = engine.run(JSON.stringify(job.request));
    } catch (e) {
        res = JSON.stringify({ ok: false, logs: [], error: { name: "EngineCrash", message: String(e && e.message || e) } });
    }
    out.push(res.replace(/\n/g, " "));
}
process.stdout.write(out.join("\n") + "\n");
