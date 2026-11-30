"use client";

import { Badge } from "../ui/badge";
import { cn } from "../../src/lib/utils";
import { formatNumber } from "./format.js";
import { useUi } from "./store.jsx";

/** État de l'affichage et compteurs, en bas de la carte. */
export function StatusBar() {
    const { links } = useUi();
    const d = links.data;
    let status = { text: "Chargement…", className: "text-warning" };
    if (!links.loading) {
        if (links.error || d?.full === -1) status = { text: "Erreur", className: "text-destructive" };
        else if (d?.limitation_act) status = { text: "Affichage incomplet", className: "text-warning" };
        else if (d) status = { text: "Affichage complet", className: "text-success" };
    }
    const nbLinks = d ? Object.keys(d.liens).length : 0;
    const nbSupports = d ? Object.keys(d.supports).length : 0;
    return (
        <div className="pointer-events-none absolute bottom-2 left-1/2 z-[500] hidden -translate-x-1/2 md:block">
            <div className="flex items-center gap-2 rounded-full border bg-background/90 px-3 py-1 text-xs shadow-sm backdrop-blur">
                <Badge variant="outline" className={cn("border-current", status.className)}>
                    {status.text}
                </Badge>
                <span>{formatNumber(nbLinks)} liens</span>
                <span className="text-muted-foreground">·</span>
                <span>{formatNumber(nbSupports)} supports</span>
            </div>
        </div>
    );
}
