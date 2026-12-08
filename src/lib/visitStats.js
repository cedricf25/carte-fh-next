import { VISITOR_KINDS } from "./visitorKind.js";

// Agrégats de la page /admin/stats. Les visites ne sont lues qu'une fois : chacune
// alimente les totaux de son jour et de sa catégorie, et une période se calcule en
// additionnant ses jours, sans jamais repasser sur les visites elles-mêmes.
//
// L'empreinte d'un visiteur change chaque jour : deux jours n'ont aucun visiteur en
// commun, si bien que les visiteurs uniques d'une période sont la somme des jours.

const DAY = 24 * 3600 * 1000;

export const isoDay = (ts) => new Date(ts).toISOString().slice(0, 10);

const bump = (map, key, n = 1) => map.set(key, (map.get(key) ?? 0) + n);

/** « www.lafibre.info/forum » d'un en-tête Referer, ou null s'il est illisible. */
export function parseReferrer(url) {
    try {
        const u = new URL(url);
        return { label: u.hostname + (u.pathname === "/" ? "" : u.pathname), host: u.hostname.toLowerCase() };
    } catch {
        return null;
    }
}

function emptyBucket() {
    return { visitorSet: new Set(), visitors: 0, views: 0, pages: new Map(), countries: new Map(), referrers: new Map(), aiBots: new Map() };
}

/** Totaux par jour (AAAA-MM-JJ) puis par catégorie de visiteur. */
export const createAggregates = () => new Map();

export function addVisit(aggregates, e) {
    const day = isoDay(e.ts);
    let byKind = aggregates.get(day);
    if (!byKind) aggregates.set(day, (byKind = {}));
    const kind = VISITOR_KINDS.includes(e.kind) ? e.kind : "bot";
    const b = (byKind[kind] ??= emptyBucket());
    b.views++;
    if (b.visitorSet) {
        b.visitorSet.add(e.visitor);
        b.visitors = b.visitorSet.size;
    }
    bump(b.pages, e.path);
    if (e.country) bump(b.countries, e.country);
    const ref = e.referrer && parseReferrer(e.referrer);
    if (ref) bump(b.referrers, ref.label);
    if (kind === "ai" && e.botName) bump(b.aiBots, e.botName);
}

/**
 * Allège les jours révolus : leurs empreintes ne servent plus qu'à compter, on ne
 * garde que le nombre. Les jours antérieurs à `keepDays` sont oubliés.
 */
export function compactAggregates(aggregates, { now = Date.now(), keepDays }) {
    const open = isoDay(now - DAY); // une visite d'hier peut encore arriver à minuit passé
    const oldest = isoDay(now - keepDays * DAY);
    for (const [day, byKind] of aggregates) {
        if (day < oldest) aggregates.delete(day);
        else if (day < open) for (const b of Object.values(byKind)) b.visitorSet = null;
    }
}

function topN(map, n, key) {
    return [...map.entries()]
        .sort(([, a], [, b]) => b - a)
        .slice(0, n)
        .map(([k, views]) => ({ [key]: k, views }));
}

/**
 * - kind : catégorie détaillée (pages, pays, provenances, courbe)
 * - siteHosts : noms d'hôte du site, dont la navigation interne est écartée des provenances
 */
export function summarizeAggregates(aggregates, { days, kind = "human", now = Date.now(), siteHosts = [] }) {
    const own = new Set(siteHosts.flatMap((h) => [h, `www.${h}`]));
    const byKind = Object.fromEntries(VISITOR_KINDS.map((k) => [k, { visitors: 0, views: 0 }]));
    const pages = new Map();
    const countries = new Map();
    const referrers = new Map();
    const aiBots = new Map();
    const byDay = [];
    let internalReferrals = 0;

    for (let i = days - 1; i >= 0; i--) {
        const day = isoDay(now - i * DAY);
        const buckets = aggregates.get(day) ?? {};
        for (const [k, b] of Object.entries(buckets)) {
            byKind[k].visitors += b.visitors;
            byKind[k].views += b.views;
            for (const [name, n] of b.aiBots) bump(aiBots, name, n);
        }
        const b = buckets[kind];
        byDay.push({ day, visitors: b?.visitors ?? 0, views: b?.views ?? 0 });
        if (!b) continue;
        for (const [path, n] of b.pages) bump(pages, path, n);
        for (const [country, n] of b.countries) bump(countries, country, n);
        for (const [label, n] of b.referrers) {
            if (own.has(label.split("/")[0].toLowerCase())) internalReferrals += n;
            else bump(referrers, label, n);
        }
    }

    return {
        kind,
        days,
        uniqueVisitors: byKind[kind].visitors,
        pageViews: byKind[kind].views,
        byKind,
        byDay,
        topPages: topN(pages, 20, "path"),
        topCountries: topN(countries, 15, "country"),
        topReferrers: topN(referrers, 15, "referrer"),
        internalReferrals,
        topAiBots: topN(aiBots, 10, "name"),
    };
}
