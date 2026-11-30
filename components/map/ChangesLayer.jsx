"use client";

import L from "leaflet";
import { useEffect } from "react";
import { useJson } from "./api.js";
import { PANES, ensurePanes } from "./LinksLayer.jsx";
import { useFilters, useUi } from "./store.jsx";

const STYLES = {
    added: { color: "#1a9641", dashArray: null },
    removed: { color: "#d7191c", dashArray: "6,6" },
    modified: { color: "#f07c00", dashArray: null },
};

const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * Nouveautés du mois : liaisons ajoutées, démontées et modifiées depuis le mois importé
 * précédent (API /api/nouveautes, mêmes paramètres que /api/liens). Vert, rouge et
 * orange étant aussi des couleurs d'exploitants, les liaisons ordinaires s'estompent
 * (classe fh-changes-on, globals.css).
 */
export function ChangesLayer() {
    const { map, linksQuery, setChangesInfo } = useUi();
    const { state } = useFilters();
    const result = useJson(state.changes && linksQuery ? `/api/nouveautes?${linksQuery}` : null, { keep: true });

    useEffect(() => {
        setChangesInfo(state.changes ? result : null);
    }, [state.changes, result.data, result.error, result.loading]); // eslint-disable-line react-hooks/exhaustive-deps

    const data = state.changes ? result.data : null;
    useEffect(() => {
        if (!map || !data?.liens?.length) return;
        ensurePanes(map);
        const group = L.layerGroup().addTo(map);
        for (const l of data.liens) {
            const st = STYLES[l.kind];
            L.polyline(l.coords, { pane: PANES.overlay[0], color: st.color, dashArray: st.dashArray, weight: 4, opacity: 0.9 })
                .bindTooltip(l.texte.map(escapeHtml).join("<br>"), { sticky: true, className: "changes-tooltip" })
                .addTo(group);
        }
        return () => group.remove();
    }, [map, data]);
    return null;
}
