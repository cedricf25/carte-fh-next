"use client";

import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, ScaleControl, TileLayer } from "react-leaflet";
import { shareQuery } from "../../src/lib/mapQuery.js";
import { stepMonth } from "../../src/lib/months.js";
import { zoneOperators } from "../../src/lib/operators.js";
import { ZONE_BOUNDS, zoneAt } from "../../src/lib/zones.js";
import { BASE_LAYERS } from "./baseLayers.js";
import { TooltipProvider } from "../ui/tooltip";
import { ChangesLayer } from "./ChangesLayer.jsx";
import { ControlPanel } from "./ControlPanel.jsx";
import { CreditsDialog } from "./CreditsDialog.jsx";
import { LinksLayer } from "./LinksLayer.jsx";
import { MapButtons } from "./MapButtons.jsx";
import { MeasureTool } from "./MeasureTool.jsx";
import { NetworkLayer, NetworkSummary } from "./Network.jsx";
import { Popups } from "./Popups.jsx";
import { ProfilePanel } from "./ProfilePanel.jsx";
import { SearchBox } from "./SearchBox.jsx";
import { StatusBar } from "./StatusBar.jsx";
import { MapStore, useFilters, useUi } from "./store.jsx";
import { SupportSheet } from "./SupportSheet.jsx";


const PHONE = "(max-width: 767px)";

function readView(map) {
    const b = map.getBounds();
    const c = map.getCenter();
    return { west: b.getWest(), east: b.getEast(), north: b.getNorth(), south: b.getSouth(), zoom: map.getZoom(), center: [c.lat, c.lng] };
}

/** Suit la vue de la carte, bascule de zone quand une seule est visible, replie le tiroir sur téléphone. */
function MapController() {
    const { map, setView, setPanelOpen } = useUi();
    const { state, dispatch, operators, page } = useFilters();
    const zone = state.zone;
    useEffect(() => {
        if (!map) return;
        const onMoveEnd = () => {
            const v = readView(map);
            setView(v);
            const z = zoneAt(v);
            if (z && z !== zone) {
                dispatch({ type: "zone", zone: z, list: zoneOperators(operators, z, page.zoneOps) });
            }
        };
        const onMoveStart = () => {
            if (window.matchMedia(PHONE).matches) setPanelOpen(false);
        };
        map.on("moveend", onMoveEnd);
        map.on("movestart", onMoveStart);
        onMoveEnd();
        return () => {
            map.off("moveend", onMoveEnd);
            map.off("movestart", onMoveStart);
        };
    }, [map, zone, dispatch, operators, page.zoneOps, setView, setPanelOpen]);
    return null;
}

/** L'adresse de la page suit l'état de la carte et se partage telle quelle. */
function UrlSync() {
    const { view, detail } = useUi();
    const { state, selection, latestMonth } = useFilters();
    useEffect(() => {
        if (!view) return;
        const q = shareQuery({
            zone: state.zone,
            center: view.center,
            zoom: view.zoom,
            date: state.date,
            latestMonth,
            opInit: selection.all ? null : selection.adm,
            noSup: detail,
            changes: state.changes,
        });
        window.history.replaceState(window.history.state, "", `?${q}`);
    }, [view, detail, state.zone, state.date, state.changes, selection, latestMonth]);
    return null;
}

/** ← et → : mois précédent ou suivant, hors saisie. */
function Keyboard() {
    const { state, dispatch, page } = useFilters();
    useEffect(() => {
        const onKey = (e) => {
            if (e.target.closest?.("input, select, textarea, button, [role=combobox], [contenteditable]")) return;
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            const next = stepMonth(page.months, state.date, e.key === "ArrowLeft" ? -1 : 1);
            if (next !== state.date) dispatch({ type: "set", key: "date", value: next });
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [state.date, dispatch, page.months]);
    return null;
}

function MapView({ init }) {
    const { setMap, baseLayer, detail, map } = useUi();
    const { state } = useFilters();
    const layer = BASE_LAYERS[baseLayer];
    const initial = init.view ? { center: init.view.slice(0, 2), zoom: init.view[2] } : { bounds: ZONE_BOUNDS[init.zone] };

    // La fiche support réduit la carte : Leaflet doit recalculer sa taille.
    useEffect(() => {
        map?.invalidateSize();
    }, [map, detail]);

    return (
        <div className="flex h-dvh w-full overflow-hidden">
            <div className={`relative min-w-0 flex-1 ${state.changes ? "fh-changes-on" : ""}`}>
                <MapContainer
                    ref={setMap}
                    {...initial}
                    minZoom={5}
                    zoomControl={false}
                    keyboard={false}
                    closePopupOnClick={false}
                    worldCopyJump={false}
                    className="isolate h-full w-full"
                >
                    <TileLayer key={baseLayer} url={layer.url} attribution={layer.attribution} opacity={layer.opacity} />
                    <ScaleControl position="bottomright" imperial={false} />
                </MapContainer>
                <MapController />
                <UrlSync />
                <Keyboard />
                <LinksLayer />
                <NetworkLayer />
                <ChangesLayer />
                <MeasureTool />
                <ControlPanel />
                <SearchBox />
                <MapButtons />
                <StatusBar />
                <NetworkSummary />
                <ProfilePanel />
                <Popups />
                <CreditsDialog />
            </div>
            {detail && <SupportSheet />}
        </div>
    );
}

// Icônes du marqueur de géolocalisation : copiées de leaflet/dist/images dans public/leaflet,
// Leaflet ne sachant pas les retrouver une fois empaqueté.
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
    iconUrl: "/leaflet/marker-icon.png",
    iconRetinaUrl: "/leaflet/marker-icon-2x.png",
    shadowUrl: "/leaflet/marker-shadow.png",
});

export default function FhMap({ page, init }) {
    return (
        <TooltipProvider delayDuration={300}>
            <MapStore page={page} init={init}>
                <MapView init={init} />
            </MapStore>
        </TooltipProvider>
    );
}
