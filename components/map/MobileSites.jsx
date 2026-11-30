"use client";

import { useFilters } from "./store.jsx";

/**
 * Sites mobiles d'un support ([{ adm, nom, techs }]) fusionnés par groupe d'exploitants
 * (Orange réunit ses ADM_ID 21 et 23) : [{ group, name, color, techs }].
 */
export function mobileByOperator(sites, operators) {
    const out = new Map();
    for (const s of sites || []) {
        const id = operators.groupOf(s.adm);
        const g = operators.get(id);
        if (!out.has(id)) out.set(id, { group: id, name: g?.name ?? s.nom, color: g?.color ?? "#6A6A6A", techs: new Set() });
        for (const t of s.techs) out.get(id).techs.add(t);
    }
    return [...out.values()].map((o) => ({ ...o, techs: [...o.techs].sort() }));
}

/** Une pastille par opérateur : nom, filet à sa couleur, puis ses technologies. */
export function MobileChips({ ops }) {
    return (
        <div className="flex flex-wrap justify-center gap-1">
            {ops.map((o) => (
                <span key={o.group} className="inline-flex items-center gap-1 rounded-sm border-l-[3px] bg-muted px-1.5 py-0.5 text-xs" style={{ borderLeftColor: o.color }}>
                    {o.name}
                    <span className="text-[11px] text-muted-foreground">{o.techs.join(" · ")}</span>
                </span>
            ))}
        </div>
    );
}

/** Ligne « Site mobile » d'un support. */
export function SupportMobileSites({ sites }) {
    const { operators } = useFilters();
    const ops = mobileByOperator(sites, operators);
    if (!ops.length) return null;
    return (
        <div className="mt-2 space-y-1">
            <div className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Site mobile</div>
            <MobileChips ops={ops} />
        </div>
    );
}
