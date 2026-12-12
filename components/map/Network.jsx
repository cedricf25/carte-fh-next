"use client";

import L from "leaflet";
import { useCallback, useEffect } from "react";
import { Button } from "../ui/button";
import { getJson } from "./api.js";
import { formatNumber } from "./format.js";
import { PANES, ensurePanes } from "./panes.js";
import { useFilters, useUi } from "./store.jsx";

// Couleur d'un réseau : celle de l'exploitant, violet s'il n'en a pas (blanc illisible).
export function visibleColor(color) {
    return color && color.toUpperCase() !== "#FFFFFF" ? color : "#7c3aed";
}

let networkRequest = 0;

/** Réseau connexe d'un exploitant à partir d'un support (API /api/reseau). */
export function useNetwork() {
    const { setNetwork } = useUi();
    const { state } = useFilters();
    const show = useCallback(
        (noSup, adm = []) => {
            const req = ++networkRequest;
            setNetwork({ status: "loading", noSup });
            getJson(`/api/reseau?no_sup=${noSup}&op=${adm.join("|")}&date=${state.date}`)
                .then((data) => req === networkRequest && setNetwork({ status: "ready", noSup, data }))
                .catch(() => req === networkRequest && setNetwork({ status: "error", noSup }));
        },
        [setNetwork, state.date],
    );
    const clear = useCallback(() => {
        networkRequest++;
        setNetwork(null);
    }, [setNetwork]);
    return { show, clear };
}

export function NetworkLayer() {
    const { map, network } = useUi();
    const { state, operators } = useFilters();
    const { clear } = useNetwork();

    // Le réseau affiché appartient au mois affiché.
    useEffect(() => {
        clear();
    }, [state.date, clear]);

    const data = network?.status === "ready" ? network.data : null;
    useEffect(() => {
        if (!map || !data || data.nb_liens === 0) return;
        ensurePanes(map);
        const group = L.layerGroup().addTo(map);
        const color = visibleColor(operators.colorOf(data.ops[0]));
        const bounds = L.latLngBounds([]);
        let start = null;
        for (const l of data.liens) {
            const opts = { pane: PANES.overlay, interactive: false };
            L.polyline(l.coords, { ...opts, color: "#ffffff", weight: 8, opacity: 0.9 }).addTo(group);
            L.polyline(l.coords, { ...opts, color, weight: 4, opacity: 1 }).addTo(group);
            bounds.extend(l.coords);
            const i = l.nos_sup.indexOf(data.no_sup);
            if (i > -1) start = l.coords[i];
        }
        if (start) {
            L.circleMarker(start, { pane: PANES.overlay, interactive: false, radius: 8, color: "#111827", weight: 2, fillColor: "#facc15", fillOpacity: 1 }).addTo(group);
        }
        if (!map.getBounds().contains(bounds)) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
        return () => group.remove();
    }, [map, data, operators]);
    return null;
}

/** Résumé du réseau affiché, en bas de la carte. */
export function NetworkSummary() {
    const { network } = useUi();
    const { operators } = useFilters();
    const { clear } = useNetwork();
    if (!network) return null;
    const d = network.data;
    const names = d ? [...new Set(d.ops.map((o) => operators.name(o)))] : [];
    return (
        <div className="absolute bottom-26 left-1/2 z-[650] w-max max-w-[calc(100%-24px)] -translate-x-1/2 md:bottom-10">
            <div className="flex items-center gap-3 rounded-xl border bg-background/95 px-4 py-2 text-sm shadow-lg backdrop-blur">
                <div>
                    <div>
                        <b>Réseau connexe</b>
                        {network.status === "loading" && " · calcul…"}
                        {network.status === "error" && " · erreur"}
                        {d && names.length > 0 && ` · ${names.join(", ")}`}
                    </div>
                    {d && d.nb_liens === 0 && <div className="text-muted-foreground">Aucun bond apparié sur ce support</div>}
                    {d && d.nb_liens > 0 && (
                        <div className="text-muted-foreground tabular-nums">
                            {formatNumber(d.nb_supports)} supports · {formatNumber(d.nb_liens)} bonds · {formatNumber(d.km, 1)} km
                        </div>
                    )}
                    {d?.tronque && <div className="text-xs text-warning">Limité aux {formatNumber(d.limite)} bonds les plus proches du support</div>}
                </div>
                <Button variant="outline" size="sm" onClick={clear} title="Effacer le réseau de la carte">
                    Effacer
                </Button>
            </div>
        </div>
    );
}
