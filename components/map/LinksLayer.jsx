"use client";

import L from "leaflet";
import { useEffect, useRef } from "react";
import { extendLine } from "../../src/lib/geo.js";
import { HIGHLIGHT_WEIGHT, linkDash, linkOpacity, linkWeight, supportRadius } from "../../src/lib/linkStyle.js";
import { OWNER_COLORS, PALETTE } from "../../src/lib/operatorData.js";
import { PANES, ensurePanes } from "./panes.js";
import { useSearch } from "./useSearch.js";
import { useFilters, useHover, useUi } from "./store.jsx";

// Liaisons non résolues : la visée est prolongée de 20 km quand la bulle est ouverte.
const EXTENSION_KM = 20;

/** Liaisons et supports de /api/liens, mis à jour par différence comme redraw() d'origine. */
export function LinksLayer() {
    const { map, links, popup, setPopup, baseLayer, view, pendingSupport, setPendingSupport, setDetail, measuring } = useUi();
    const { state, operators } = useFilters();
    const { hover, setHover } = useHover();
    const { findSupport } = useSearch();
    const layers = useRef({ polys: new Map(), marks: new Map(), renderer: null });
    const actions = useRef(null);
    useEffect(() => {
        actions.current = {
            openLink: (code, link, latlng) => setPopup({ kind: "link", code, link, latlng: [latlng.lat, latlng.lng] }),
            openSupport: (noSup, latlng) => setPopup({ kind: "support", noSup, latlng: [latlng.lat, latlng.lng] }),
            setHover,
            measuring,
        };
    });

    useEffect(() => {
        if (!map) return;
        ensurePanes(map);
        // Rendu canvas : il accepte une marge de clic autour des traits fins (tolerance),
        // plus large au doigt.
        layers.current.renderer = L.canvas({ pane: PANES.links, tolerance: L.Browser.mobile ? 10 : 5 });
        const { polys, marks } = layers.current;
        return () => {
            for (const p of polys.values()) p.layer.remove();
            for (const m of marks.values()) m.remove();
            polys.clear();
            marks.clear();
        };
    }, [map]);

    const data = links.data;

    // Supports
    useEffect(() => {
        if (!map || !data) return;
        const { marks } = layers.current;
        const wanted = state.showSupports ? data.supports : {};
        for (const [no, m] of marks) {
            if (!(`s${no}` in wanted)) {
                m.remove();
                marks.delete(no);
            }
        }
        for (const [key, s] of Object.entries(wanted)) {
            const no = Number(key.slice(1));
            let m = marks.get(no);
            if (!m) {
                m = L.circleMarker(s.coords, { pane: PANES.supports, color: "#000", weight: 1, opacity: 1, fillOpacity: 1 });
                m.on("click", (e) => {
                    L.DomEvent.stop(e);
                    // En mesure, le point se pose exactement sur le support.
                    if (actions.current.measuring) map.fire("click", { latlng: m.getLatLng() });
                    else actions.current.openSupport(no, m.getLatLng());
                });
                m.addTo(map);
                marks.set(no, m);
            }
            m.setRadius(supportRadius(s.nb_ant, data.nb_ant_min, data.nb_ant_max));
            m.setStyle({ fillColor: OWNER_COLORS[s.prop] ?? PALETTE[0] });
        }
    }, [map, data, state.showSupports]);

    // Liaisons
    useEffect(() => {
        if (!map || !data) return;
        const { polys, renderer } = layers.current;
        for (const [code, p] of polys) {
            if (!(code in data.liens)) {
                p.layer.remove();
                polys.delete(code);
            }
        }
        for (const [code, link] of Object.entries(data.liens)) {
            const known = polys.get(code);
            if (known) {
                known.link = link;
                continue;
            }
            const entry = { link };
            const layer = L.polyline(link.coords, { pane: PANES.links, renderer, color: operators.colorOf(link.ope) });
            layer.on("click", (e) => {
                // En mesure, le clic passe à la carte.
                if (actions.current.measuring) return;
                L.DomEvent.stop(e);
                actions.current.openLink(code, entry.link, e.latlng);
            });
            layer.on("mouseover", () => actions.current.setHover({ ants: entry.link.nos_ant }));
            layer.on("mouseout", () => actions.current.setHover(null));
            entry.layer = layer.addTo(map);
            polys.set(code, entry);
        }
    }, [map, data, operators]);

    // Style : épaisseur (zoom, fond, survol, bulle) et opacité (bulle ouverte).
    const zoom = view?.zoom ?? 6;
    useEffect(() => {
        if (!map || !data) return;
        const base = linkWeight(zoom, baseLayer === "imagery");
        let focus = null;
        if (popup?.kind === "support") focus = { supports: [popup.noSup], group: null };
        if (popup?.kind === "link") focus = { supports: popup.link.nos_sup, group: operators.groupOf(popup.link.ope) };
        for (const [code, { layer, link }] of layers.current.polys) {
            const bold =
                (popup?.kind === "link" && popup.code === code) ||
                (hover?.ants && link.nos_ant.some((a) => hover.ants.includes(a))) ||
                (hover?.sup != null && link.nos_sup.includes(hover.sup));
            layer.setStyle({
                weight: bold ? HIGHLIGHT_WEIGHT : base,
                opacity: linkOpacity(link, operators.groupOf(link.ope), focus),
                dashArray: linkDash(link.stat),
            });
        }
    }, [map, data, zoom, baseLayer, popup, hover, operators]);

    // Prolongation de la visée d'une liaison non résolue dont la bulle est ouverte.
    useEffect(() => {
        if (!map || popup?.kind !== "link" || !(popup.link.stat & 2)) return;
        const [a, b] = popup.link.coords;
        const line = L.polyline([a, extendLine(a, b, EXTENSION_KM)], {
            pane: PANES.links,
            renderer: layers.current.renderer,
            interactive: false,
            color: operators.colorOf(popup.link.ope),
            weight: linkWeight(zoom, baseLayer === "imagery"),
            dashArray: linkDash(popup.link.stat),
        }).addTo(map);
        return () => line.remove();
    }, [map, popup, operators, zoom, baseLayer]);

    // Support demandé (recherche, lien partagé) : ouvert dès qu'il est affiché. Celui d'un
    // lien partagé hors de la vue est cherché, puis la carte s'y centre.
    useEffect(() => {
        if (!pendingSupport || !data || links.loading) return;
        const { noSup, detail, fromUrl } = pendingSupport;
        const s = data.supports[`s${noSup}`];
        setPendingSupport(null);
        if (s) {
            setPopup({ kind: "support", noSup, latlng: s.coords });
            if (detail) setDetail(noSup);
        } else if (fromUrl) {
            findSupport(noSup, { detail });
        }
    }, [pendingSupport, data, links.loading, setPopup, setDetail, setPendingSupport, findSupport]);

    return null;
}
