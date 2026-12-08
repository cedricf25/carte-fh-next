import assert from "node:assert/strict";
import { test } from "node:test";
import { aiBotName, classifyVisitor } from "../visitorKind.js";
import { addVisit, compactAggregates, createAggregates, parseReferrer, summarizeAggregates } from "../visitStats.js";

function summarizeVisits(events, options) {
    const aggregates = createAggregates();
    for (const e of events) addVisit(aggregates, e);
    return summarizeAggregates(aggregates, options);
}

const FIREFOX = "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0";

test("classement des visiteurs", () => {
    assert.equal(classifyVisitor(FIREFOX), "human");
    assert.equal(classifyVisitor(""), "bot");
    assert.equal(classifyVisitor("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)"), "ai");
    assert.equal(classifyVisitor("Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)"), "ai");
    assert.equal(classifyVisitor("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), "search");
    assert.equal(classifyVisitor("facebookexternalhit/1.1"), "search");
    assert.equal(classifyVisitor("curl/8.5.0"), "bot");
    assert.equal(classifyVisitor("python-requests/2.32"), "bot");
    assert.equal(aiBotName("Mozilla/5.0 (compatible; ClaudeBot/1.0)"), "ClaudeBot");
    assert.equal(aiBotName(FIREFOX), null);
});

test("provenance lisible", () => {
    assert.deepEqual(parseReferrer("https://lafibre.info/"), { label: "lafibre.info", host: "lafibre.info" });
    assert.deepEqual(parseReferrer("https://www.google.fr/search?q=x"), { label: "www.google.fr/search", host: "www.google.fr" });
    assert.equal(parseReferrer("pas une adresse"), null);
});

test("agrégats sur la fenêtre", () => {
    const now = Date.UTC(2026, 11, 8, 12);
    const h = 3600 * 1000;
    const events = [
        { ts: now - h, visitor: "a", kind: "human", path: "/", country: "FR", referrer: "https://lafibre.info/forum" },
        { ts: now - 2 * h, visitor: "a", kind: "human", path: "/stats", country: "FR", referrer: "https://carte-fh.fr/" },
        { ts: now - 30 * h, visitor: "b", kind: "human", path: "/", country: "BE", referrer: null },
        { ts: now - 3 * h, visitor: "c", kind: "ai", botName: "GPTBot", path: "/", country: "US", referrer: null },
        // hors fenêtre de 7 jours
        { ts: now - 10 * 24 * h, visitor: "d", kind: "human", path: "/", country: "FR", referrer: null },
    ];
    const s = summarizeVisits(events, { days: 7, now, siteHosts: ["carte-fh.fr"] });
    assert.equal(s.uniqueVisitors, 2);
    assert.equal(s.pageViews, 3);
    assert.deepEqual(s.byKind.ai, { visitors: 1, views: 1 });
    assert.deepEqual(s.byKind.search, { visitors: 0, views: 0 });
    assert.deepEqual(s.topPages, [{ path: "/", views: 2 }, { path: "/stats", views: 1 }]);
    assert.deepEqual(s.topCountries[0], { country: "FR", views: 2 });
    assert.deepEqual(s.topReferrers, [{ referrer: "lafibre.info/forum", views: 1 }]);
    assert.equal(s.internalReferrals, 1);
    assert.deepEqual(s.topAiBots, [{ name: "GPTBot", views: 1 }]);
    assert.equal(s.byDay.length, 7);
    assert.deepEqual(s.byDay.at(-1), { day: "2026-12-08", visitors: 1, views: 2 });
    assert.deepEqual(s.byDay.at(-2), { day: "2026-12-07", visitors: 1, views: 1 });
});

test("jours révolus allégés, sans changer les totaux", () => {
    const now = Date.UTC(2026, 11, 8, 12);
    const d = 24 * 3600 * 1000;
    const aggregates = createAggregates();
    for (const [ts, visitor] of [[now - 3 * d, "a"], [now - 3 * d, "a"], [now - 3 * d, "b"], [now, "c"], [now - 200 * d, "z"]]) {
        addVisit(aggregates, { ts, visitor, kind: "human", path: "/" });
    }
    compactAggregates(aggregates, { now, keepDays: 91 });
    assert.equal(aggregates.size, 2);
    assert.equal(aggregates.get("2026-12-05").human.visitorSet, null);
    assert.ok(aggregates.get("2026-12-08").human.visitorSet);
    const s = summarizeAggregates(aggregates, { days: 7, now });
    assert.equal(s.uniqueVisitors, 3);
    assert.equal(s.pageViews, 4);
});
