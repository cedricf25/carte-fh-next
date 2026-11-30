"use client";

import L from "leaflet";
import { ChevronDownIcon, XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { FH_BANDS, bandCenterGhz } from "../../src/lib/fhBands.js";
import { cn } from "../../src/lib/utils";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { useJson } from "./api.js";
import { formatDistance, formatFrequency, formatNumber } from "./format.js";
import { PANES, ensurePanes } from "./panes.js";
import { ProfileChart, VERDICTS } from "./ProfileChart.jsx";
import { useUi } from "./store.jsx";

// Fréquence que l'API retient pour une liaison réelle de la même bande.
const BANDS = FH_BANDS.filter((b) => b.min !== null).map((b) => [b.label, bandCenterGhz(b)]);

const num = formatNumber;
const km = formatDistance;
const parse = (v) => {
    const n = parseFloat(String(v).replace(",", "."));
    return Number.isFinite(n) ? n : null;
};

/** URL du profil libre ; l'API le lit d'ouest en est : h1 est à l'ouest. */
function freeUrl([a, b], settings) {
    const [w, e] = a.lng <= b.lng ? [a, b] : [b, a];
    const h1 = parse(settings.h1) ?? 0;
    const h2 = parse(settings.h2) ?? 0;
    const f = parse(settings.freq);
    return `/api/profil?lon=${w.lng}|${e.lng}&lat=${w.lat}|${e.lat}&h1=${h1}&h2=${h2}${f > 0 ? `&freq=${f}` : ""}`;
}

// Réglages du profil libre, gardés d'une mesure à l'autre.
let lastSettings = { h1: "10", h2: "10", freq: "18.7" };

function useDebounced(value, ms) {
    const [v, setV] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setV(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return v;
}

function Cell({ label, children }) {
    return (
        <div className="rounded-md bg-muted/60 px-2 py-1">
            <div className="text-[10px] text-muted-foreground">{label}</div>
            <div className="text-sm font-semibold tabular-nums">{children}</div>
        </div>
    );
}

function Summary({ a }) {
    return (
        <div className="space-y-1">
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                <Cell label="Bond">{km(a.distanceM)}</Cell>
                {a.freqGhz && <Cell label="Fréquence">{formatFrequency(a.freqGhz)}</Cell>}
                {a.clearanceM < 0 ? (
                    <Cell label="Relief au-dessus de la visée">{num(-a.clearanceM, 1)} m</Cell>
                ) : a.freqGhz ? (
                    <Cell label="Dégagement mini de F1">
                        {a.clearancePct} % <small className="font-normal">({num(a.clearanceM, 1)} m)</small>
                    </Cell>
                ) : (
                    <Cell label="Visée au-dessus du relief">{num(a.clearanceM, 1)} m</Cell>
                )}
                <Cell label="Point critique">à {km(a.obstacleM)}</Cell>
            </div>
            <p className="text-[11px] text-muted-foreground">
                {a.freqGhz ? "" : "Sans fréquence, F1 non évaluée. "}Relief corrigé de la courbure terrestre (k = {num(a.k, 2)}) ; dégagé si 60 % de F1 sont libres.
            </p>
        </div>
    );
}

function FreeSettings({ settings, setSettings }) {
    const set = (key) => (e) => setSettings((s) => ({ ...s, [key]: e.target.value }));
    const f = parse(settings.freq);
    const band = BANDS.find(([, c]) => f !== null && Math.abs(c - f) < 0.05);
    return (
        <div className="flex flex-wrap items-end gap-2">
            {[
                ["h1", "Antenne ouest (m)"],
                ["h2", "Antenne est (m)"],
                ["freq", "Fréquence (GHz)"],
            ].map(([key, label]) => (
                <div key={key} className="grid gap-1">
                    <Label htmlFor={`profile-${key}`} className="text-[11px] font-normal text-muted-foreground">
                        {label}
                    </Label>
                    <Input id={`profile-${key}`} inputMode="decimal" value={settings[key]} onChange={set(key)} className="h-7 w-20 text-xs" />
                </div>
            ))}
            <Select value={band ? String(band[1]) : ""} onValueChange={(v) => setSettings((s) => ({ ...s, freq: v }))}>
                <SelectTrigger size="sm" className="h-7 w-28 text-xs" aria-label="Bande FH du bond étudié">
                    <SelectValue placeholder="Bande…" />
                </SelectTrigger>
                <SelectContent className="z-[1000]">
                    {BANDS.map(([label, c]) => (
                        <SelectItem key={label} value={String(c)}>
                            {label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );
}

/** Profil altimétrique d'une liaison ou d'un segment mesuré, avec l'analyse radio du bond. */
export function ProfilePanel() {
    const { map, profile, setProfile } = useUi();
    const [settings, setSettings] = useState(lastSettings);
    // Replié pour ce profil-là : un nouveau profil s'ouvre déplié.
    const [collapsedFor, setCollapsedFor] = useState(null);
    const open = collapsedFor !== profile;
    const [hoverPoint, setHoverPoint] = useState(null);
    const debounced = useDebounced(settings, 300);
    useEffect(() => {
        lastSettings = settings;
    }, [settings]);

    const url = !profile ? null : profile.kind === "link" ? profile.url : freeUrl(profile.points, debounced);
    const { data, error, loading } = useJson(url, { keep: true });
    const feature = data?.elevation;
    const a = feature?.analysis;
    const coords = feature?.geometry?.coordinates;

    // Point survolé du profil, montré sur la carte.
    useEffect(() => {
        if (!map || hoverPoint === null || !coords?.[hoverPoint]) return;
        ensurePanes(map);
        const [lon, lat] = coords[hoverPoint];
        const m = L.circleMarker([lat, lon], { pane: PANES.overlay, interactive: false, radius: 6, color: "#fff", weight: 2, fillColor: "#111827", fillOpacity: 1 }).addTo(map);
        return () => m.remove();
    }, [map, hoverPoint, coords]);

    if (!profile) return null;
    const verdict = a ? (VERDICTS[a.verdict] ?? VERDICTS.visible) : null;
    return (
        <div className="absolute inset-x-2 bottom-14 z-[640] rounded-xl border bg-background/95 shadow-lg backdrop-blur md:inset-x-auto md:bottom-8 md:left-2.5 md:w-[min(42rem,calc(100%-80px))]">
            <div className="flex items-center gap-2 border-b py-1 pr-1 pl-3">
                <button type="button" className="flex flex-1 items-center gap-1.5 text-left text-sm font-semibold" onClick={() => setCollapsedFor(open ? profile : null)}>
                    <ChevronDownIcon className={cn("size-4 text-muted-foreground transition-transform", !open && "rotate-180")} />
                    Profil {profile.kind === "free" ? "du segment mesuré" : "de la liaison"}
                </button>
                {loading && <span className="text-xs text-muted-foreground">Analyse en cours…</span>}
                {verdict && !loading && (
                    <Badge className="text-white" style={{ backgroundColor: verdict.color }}>
                        {verdict.text}
                    </Badge>
                )}
                <Button variant="ghost" size="icon" className="size-7" aria-label="Fermer le profil" onClick={() => setProfile(null)}>
                    <XIcon />
                </Button>
            </div>
            {open && (
                <div className="space-y-2 p-3">
                    {profile.kind === "free" && <FreeSettings settings={settings} setSettings={setSettings} />}
                    {error && <p className="text-sm text-destructive">Profil indisponible.</p>}
                    {!error && !a && !loading && <p className="text-sm text-muted-foreground">Profil indisponible (relief IGN sans réponse).</p>}
                    {a && (
                        <>
                            <ProfileChart analysis={a} hSup={[feature.h_sup_1 ?? 0, feature.h_sup_2 ?? 0]} onHover={setHoverPoint} />
                            <Summary a={a} />
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
