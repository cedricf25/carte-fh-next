"use client";

import L from "leaflet";
import { RulerIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { MapButton } from "./MapButtons.jsx";
import { PANES, ensurePanes } from "./LinksLayer.jsx";
import { useUi } from "./store.jsx";

const fmt = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(2).replace(".", ",")} km`);

/**
 * Outil de mesure (remplace leaflet-measure) : deux clics posent un segment, sa longueur
 * s'affiche et son profil altimétrique libre s'ouvre (hauteurs et fréquence réglables).
 */
export function MeasureTool() {
    const { map, measuring, setMeasuring, profile, setProfile } = useUi();
    const layer = useRef(null);

    useEffect(() => {
        if (!map) return;
        ensurePanes(map);
        layer.current = L.layerGroup().addTo(map);
        return () => layer.current.remove();
    }, [map]);

    useEffect(() => {
        if (!map || !measuring) return;
        const g = layer.current;
        g.clearLayers();
        let start = null;
        let line = null;
        const style = { pane: PANES.overlay[0], interactive: false };
        const container = map.getContainer();
        container.style.cursor = "crosshair";
        const onMove = (e) => {
            if (!start) return;
            line.setLatLngs([start, e.latlng]);
            line.setTooltipContent(fmt(start.distanceTo(e.latlng)));
        };
        const onClick = (e) => {
            if (!start) {
                start = e.latlng;
                L.circleMarker(start, { ...style, radius: 4, color: "#000", fillColor: "#fff", fillOpacity: 1, weight: 2 }).addTo(g);
                line = L.polyline([start, start], { ...style, color: "#000", weight: 2.5, dashArray: "6,4" })
                    .bindTooltip("", { permanent: true, direction: "center", className: "changes-tooltip" })
                    .addTo(g);
                return;
            }
            const end = e.latlng;
            line.setLatLngs([start, end]).setStyle({ color: "#606060", dashArray: null });
            line.setTooltipContent(fmt(start.distanceTo(end)));
            L.circleMarker(end, { ...style, radius: 4, color: "#000", fillColor: "#fff", fillOpacity: 1, weight: 2 }).addTo(g);
            setProfile({ kind: "free", points: [start, end] });
            setMeasuring(false);
        };
        map.on("click", onClick);
        map.on("mousemove", onMove);
        return () => {
            map.off("click", onClick);
            map.off("mousemove", onMove);
            container.style.cursor = "";
        };
    }, [map, measuring, setMeasuring, setProfile]);

    // Le segment disparaît avec son profil.
    useEffect(() => {
        if (!measuring && profile?.kind !== "free") layer.current?.clearLayers();
    }, [measuring, profile]);

    return null;
}

export function MeasureButton() {
    const { measuring, setMeasuring } = useUi();
    return (
        <MapButton label={measuring ? "Cliquer deux points sur la carte" : "Mesurer une distance et tracer un profil"} active={measuring} onClick={() => setMeasuring((v) => !v)}>
            <RulerIcon />
        </MapButton>
    );
}
