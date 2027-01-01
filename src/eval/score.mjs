import fs from "node:fs";
import path from "node:path";

const casesPath = path.resolve("src/eval/synthetic30.json");
const cases = JSON.parse(fs.readFileSync(casesPath, "utf8"));

const baseUrl = process.argv[2] || "http://127.0.0.1:3000";
const delayMs = Number(process.argv[3] || "4500");

function norm(s) {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}

function quotesMatch(a, b) {
  const na = norm(a);
  const nb = norm(b);
  return na === nb || na.includes(nb) || nb.includes(na);
}

async function run() {
  let totalExpectedItems = 0;
  let capturedItems = 0;
  let exactStatusMatches = 0;
  let confirmedTotal = 0;
  let confirmedWithVerifiedQuote = 0;
  let expectedUnclearButConfirmed = 0;
  const failures = [];

  for (let i = 0; i < cases.length; i += 1) {
    const c = cases[i];
    if (i > 0 && delayMs > 0) {
      await new Promise((r) => setTimeout(r, delayMs));
    }

    const res = await fetch(`${baseUrl}/api/analyze`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: c.text }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      failures.push({ id: c.id, error: `HTTP ${res.status}: ${errBody}` });
      console.log(`[FAIL] ${c.id}: HTTP ${res.status}`);
      continue;
    }

    const { items } = await res.json();

    // Check invariant: every confirmed item has a verified slice in c.text
    for (const item of items) {
      if (item.status === "confirmed") {
        confirmedTotal += 1;
        const validSlice =
          typeof item.quote === "string" &&
          typeof item.start === "number" &&
          typeof item.end === "number" &&
          item.start >= 0 &&
          item.end <= c.text.length &&
          c.text.slice(item.start, item.end) === item.quote;
        if (validSlice) {
          confirmedWithVerifiedQuote += 1;
        } else {
          failures.push({
            id: c.id,
            error: `Confirmed item missing valid verified quote: ${JSON.stringify(item)}`,
          });
        }
      }
    }

    for (const exp of c.expected.confirmed) {
      totalExpectedItems += 1;
      const match = items.find(
        (it) =>
          it.status !== "missing" &&
          it.quote &&
          quotesMatch(it.quote, exp.quote)
      );
      if (match) {
        capturedItems += 1;
        if (match.status === "confirmed") {
          exactStatusMatches += 1;
        } else {
          failures.push({
            id: c.id,
            error: `Expected confirmed "${exp.quote}", got ${match.status}`,
          });
        }
      } else {
        failures.push({
          id: c.id,
          error: `Missed confirmed "${exp.quote}" (${exp.slot})`,
        });
      }
    }

    for (const exp of c.expected.unclear) {
      totalExpectedItems += 1;
      const match = items.find(
        (it) =>
          it.status !== "missing" &&
          it.quote &&
          quotesMatch(it.quote, exp.quote)
      );
      if (match) {
        capturedItems += 1;
        if (match.status === "unclear") {
          exactStatusMatches += 1;
          if (exp.note && match.note !== exp.note) {
            failures.push({
              id: c.id,
              error: `Expected note "${exp.note}" for "${exp.quote}", got "${match.note}"`,
            });
          }
        } else if (match.status === "confirmed") {
          expectedUnclearButConfirmed += 1;
          failures.push({
            id: c.id,
            error: `CRITICAL: Expected unclear "${exp.quote}" was marked CONFIRMED`,
          });
        }
      } else {
        failures.push({
          id: c.id,
          error: `Missed unclear "${exp.quote}" (${exp.slot})`,
        });
      }
    }

    console.log(`[DONE] ${c.id} (${c.category})`);
  }

  const recall =
    totalExpectedItems > 0 ? (capturedItems / totalExpectedItems) * 100 : 0;
  const statusAcc =
    totalExpectedItems > 0
      ? (exactStatusMatches / totalExpectedItems) * 100
      : 0;
  const quoteSafety =
    confirmedTotal > 0
      ? (confirmedWithVerifiedQuote / confirmedTotal) * 100
      : 100;

  const summary = {
    casesTested: cases.length,
    totalExpectedItems,
    capturedItems,
    capturedRecallPct: Number(recall.toFixed(1)),
    exactStatusMatches,
    statusAccuracyPct: Number(statusAcc.toFixed(1)),
    confirmedTotal,
    confirmedWithVerifiedQuote,
    quoteSafetyPct: Number(quoteSafety.toFixed(1)),
    expectedUnclearButConfirmed,
    failures,
  };

  console.log("\n=== EVAL SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
