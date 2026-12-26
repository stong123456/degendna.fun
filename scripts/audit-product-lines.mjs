import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import {
  assessments,
  assessmentMap,
} from "../public/mental-lab/src/assessments.js";
import {
  tradingTopics,
  topicJourneys,
} from "../public/mental-lab/src/trading-topics.js";
import { resetTools } from "../public/mental-lab/src/reset.js";
import { recallGuide } from "../public/mental-lab/src/question-guide.js";
const findings = [];
const check = (name, fn) => {
  try {
    fn();
    findings.push({ name, status: "PASS" });
  } catch (e) {
    findings.push({ name, status: "FAIL", reason: e.message });
  }
};
const live = assessments.filter((a) => !a.safetyOnly);
check("22 original self-checks and 401 observation items", () => {
  assert.equal(live.length, 22);
  assert.equal(
    live.reduce((n, a) => n + a.items.length, 0),
    401,
  );
});
check("every module has recall guidance and every item has a distinct explanation", () => {
  assert.deepEqual(Object.keys(recallGuide).sort(), live.map(a => a.id).sort());
  const notes = live.flatMap(a => a.items.map(i => i.observes));
  assert.ok(notes.every(note => note && note.trim().length >= 12));
  assert.equal(new Set(notes).size, notes.length);
});
check(
  "new topics have an explicit version, purpose, direction and next step for every item",
  () => {
    for (const a of tradingTopics) {
      assert.ok(a.version);
      assert.equal(a.items.length, 12);
      for (const d of a.domains) {
        assert.ok(["resource", "burden"].includes(d.kind));
        assert.ok(d.meaning && d.limit && d.action);
        assert.ok(d.items.every((i) => i.observes && i.dimension === d.key));
      }
    }
  },
);
check("all eight user journeys resolve to existing tools", () => {
  assert.equal(topicJourneys.length, 8);
  for (const j of topicJourneys) {
    assert.ok(assessmentMap[j.id]);
    assert.ok(resetTools.some((t) => t.id === j.tool));
  }
});
// Check new frontend modules by default. Only these two use the network,
// and their separate checks below cover the account and file-verification APIs.
const moduleNames = await readdir(new URL("../public/mental-lab/src/",import.meta.url));
for (const name of moduleNames.sort()) {
  if (!name.endsWith(".js") || ["version.js","account.js"].includes(name)) continue;
  const source = await readFile(
    new URL(`../public/mental-lab/src/${name}`, import.meta.url),
    "utf8",
  );
  check(`${name}: no outbound answer transport`, () =>
    assert.ok(
      !/\b(fetch\s*\(|sendBeacon\s*\(|XMLHttpRequest\s*\(|WebSocket\s*\()/u.test(
        source,
      ),
    ),
  );
}
const accountSource = await readFile(new URL("../public/mental-lab/src/account.js", import.meta.url),"utf8");
check("account transport is isolated from private local records",()=>assert.ok(!/localStorage|localStore|readDraft|getRecords|scoreAssessment|JSON\.parse\(.*storage/.test(accountSource)));
const versionSource = await readFile(new URL("../public/mental-lab/src/version.js", import.meta.url),"utf8");
check("public version verifier never reads private local records",()=>assert.ok(!/localStorage|localStore|readDraft|getRecords/.test(versionSource)));
const html = await readFile(
  new URL("../public/index.html", import.meta.url),
  "utf8",
);
check("entrypoint has no third-party scripts or analytics", () =>
  assert.ok(!/<script[^>]+src=["']https?:/u.test(html)),
);
const result = {
  date: new Date().toISOString(),
  scope:
    "Source-level product checks only; not clinical validation or a production penetration test.",
  findings,
};
console.log(JSON.stringify(result, null, 2));
if (findings.some((f) => f.status === "FAIL")) process.exitCode = 1;
