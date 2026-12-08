import { VISITOR_KINDS } from "./visitorKind.js";

// Agrégats de la page /admin/stats, calculés sur les visites journalisées par proxy.js.

const DAY = 24 * 3600 * 1000;

const isoDay = (ts) => new Date(ts).toISOString().slice(0, 10);

function topN(map, n, key) {
    return [...map.entries()]
        .sort(([, a], [, b]) => b - a)
        .slice(0, n)
        .map(([k, views]) => ({ [key]: k, views }));
}

const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

/** « www.lafibre.info/forum » d'un en-tête Referer, ou null s'il est illisible. */
export function parseReferrer(url) {
    try {
        const u = new URL(url);
        return { label: u.hostname + (u.pathname === "/" ? "" : u.pathname), host: u.hostname.toLowerCase() };
    } catch {
        return null;
    }
}

/**
 * - events : visites { ts, visitor, kind, botName, path, country, referrer }
 * - kind : catégorie détaillée (pages, pays, provenances, courbe)
 * - siteHosts : noms d'hôte du site, dont la navigation interne est écartée des provenances
 */
export function summarizeVisits(events, { days, kind = "human", now = Date.now(), siteHosts = [] }) {
    const from = now - days * DAY;
    const inWindow = events.filter((e) => e.ts >= from && e.ts <= now);
    const own = new Set(siteHosts.flatMap((h) => [h, `www.${h}`]));

    const byKind = Object.fromEntries(VISITOR_KINDS.map((k) => [k, { visitors: new Set(), views: 0 }]));
    const aiBots = new Map();
    for (const e of inWindow) {
        const bucket = byKind[e.kind] ?? byKind.bot;
        bucket.views++;
        bucket.visitors.add(e.visitor);
        if (e.kind === "ai" && e.botName) bump(aiBots, e.botName);
    }

    const visitors = new Set();
    const pages = new Map();
    const countries = new Map();
    const referrers = new Map();
    const perDay = new Map();
    let internalReferrals = 0;
    let views = 0;
    for (const e of inWindow) {
        if (e.kind !== kind) continue;
        views++;
        visitors.add(e.visitor);
        bump(pages, e.path);
        if (e.country) bump(countries, e.country);
        const ref = e.referrer && parseReferrer(e.referrer);
        if (ref) {
            if (own.has(ref.host)) internalReferrals++;
            else bump(referrers, ref.label);
        }
        const day = isoDay(e.ts);
        const d = perDay.get(day) ?? { visitors: new Set(), views: 0 };
        d.visitors.add(e.visitor);
        d.views++;
        perDay.set(day, d);
    }

    // Tous les jours de la fenêtre, même vides, pour que la courbe ne saute pas de jours.
    const byDay = [];
    for (let i = days - 1; i >= 0; i--) {
        const day = isoDay(now - i * DAY);
        const d = perDay.get(day);
        byDay.push({ day, visitors: d?.visitors.size ?? 0, views: d?.views ?? 0 });
    }

    return {
        kind,
        days,
        uniqueVisitors: visitors.size,
        pageViews: views,
        byKind: Object.fromEntries(VISITOR_KINDS.map((k) => [k, { visitors: byKind[k].visitors.size, views: byKind[k].views }])),
        byDay,
        topPages: topN(pages, 20, "path"),
        topCountries: topN(countries, 15, "country"),
        topReferrers: topN(referrers, 15, "referrer"),
        internalReferrals,
        topAiBots: topN(aiBots, 10, "name"),
    };
}
