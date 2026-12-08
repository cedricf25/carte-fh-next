"use client";

import L from "leaflet";
import { NetworkIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { supportParams } from "../../src/lib/mapQuery.js";
import { monthLabel } from "../../src/lib/months.js";
import { cn } from "../../src/lib/utils";
import { Button } from "../ui/button";
import { ANT, antennaSystem, groupAntennas, linkSystem, natureName } from "./antennas.js";
import { supportSummary, useJson } from "./api.js";
import { formatNumber } from "./format.js";
import { PANES, ensurePanes } from "./panes.js";
import { MapPopover } from "./MapPopover.jsx";
import { MobileChips, SupportMobileSites, mobileByOperator } from "./MobileSites.jsx";
import { useNetwork, visibleColor } from "./Network.jsx";
import { useFilters, useHover, useUi } from "./store.jsx";

/** Bulle ouverte (support ou liaison) : une seule à la fois, comme les popups Leaflet. */
export function Popups() {
    const { popup, setPopup } = useUi();
    if (!popup) return null;
    const close = () => setPopup(null);
    if (popup.kind === "support") return <SupportPopover key={`s${popup.noSup}`} popup={popup} onClose={close} />;
    return <LinkPopover key={`l${popup.code}`} popup={popup} onClose={close} />;
}

// L'antenne survolée pointe-t-elle sous la bulle ? La bulle s'efface alors pour laisser
// voir la liaison (azimuts repris de l'original : nord pour une bulle au-dessus…).
function pointsUnder(side, az) {
    if (side === "top") return az <= 80 || az >= 280;
    if (side === "bottom") return az >= 100 && az <= 260;
    return false;
}

function AntennaRows({ ants, color, onEnter }) {
    const { hover, setHover } = useHover();
    return (
        <table className="w-full text-xs">
            <tbody>
                {ants.map((a) => {
                    const lit = hover?.ants?.includes(a[ANT.id]);
                    return (
                        <tr
                            key={a[ANT.id]}
                            className="cursor-default"
                            style={lit ? { backgroundColor: color, color: "white" } : { color }}
                            onMouseEnter={() => {
                                setHover({ ants: [a[ANT.id]] });
                                onEnter?.(a);
                            }}
                            onMouseLeave={() => {
                                setHover(null);
                                onEnter?.(null);
                            }}
                        >
                            <td className="rounded-l-sm px-1.5 py-0.5">{antennaSystem(a)}</td>
                            <td className="rounded-r-sm px-1.5 py-0.5 text-right tabular-nums">{a[ANT.az]}°</td>
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
}

/** Mois de l'export ANFR affiché, commun à toutes les bulles. */
function DataMonth({ className }) {
    const { state } = useFilters();
    return <div className={cn("text-[11px] text-muted-foreground", className)}>Données ANFR de {monthLabel(state.date)}</div>;
}

function SupportPopover({ popup, onClose }) {
    const { query, operators, list, page } = useFilters();
    const { setDetail } = useUi();
    const { setHover } = useHover();
    const { data: s } = useJson(`/api/supports?${supportParams(query, popup.noSup)}`, { keep: true });
    const content = useRef(null);
    const [seeThrough, setSeeThrough] = useState(false);
    const onEnter = (a) => setSeeThrough(Boolean(a) && pointsUnder(content.current?.dataset.side, Number(a[ANT.az])));
    const openDetail = () => setDetail(popup.noSup);

    return (
        <MapPopover latlng={popup.latlng} onClose={onClose} ref={content} className={cn("w-80", seeThrough && "opacity-50")}>
            {!s ? (
                <div className="p-4 text-sm text-muted-foreground">Chargement…</div>
            ) : (
                <div className="text-sm">
                    <button
                        type="button"
                        className="block w-full rounded-t-md px-4 pt-3 pb-2 text-center hover:bg-accent/60"
                        onClick={openDetail}
                        onMouseEnter={() => setHover({ sup: popup.noSup })}
                        onMouseLeave={() => setHover(null)}
                    >
                        <div className="font-semibold">{natureName(s.type, page.natures)}</div>
                        <div className="text-xs text-muted-foreground">
                            {s.adresse}
                            <br />
                            {s.c_post} {s.commune}
                        </div>
                        <SupportMobileSites sites={s.sites_mobiles} />
                    </button>
                    <div className="max-h-[max(120px,calc(50dvh-240px))] space-y-2 overflow-y-auto border-t px-3 py-2">
                        {s.antennes.length === 0 && <div className="text-center text-xs text-muted-foreground">Aucune antenne avec les filtres en cours</div>}
                        {groupAntennas(s.antennes, operators, list).map(({ group, ants }) => (
                            <div key={group.id}>
                                <div className="mb-0.5 text-xs font-semibold">
                                    {group.name} ({ants.length})
                                </div>
                                <AntennaRows ants={ants} color={group.color} onEnter={onEnter} />
                            </div>
                        ))}
                    </div>
                    <button type="button" className="block w-full rounded-b-md border-t px-4 py-2 text-center text-xs hover:bg-accent/60" onClick={openDetail}>
                        <span className="text-muted-foreground">
                            {s.nom_prop} ({s.no_sup})
                        </span>
                        <span className="mt-0.5 block font-medium text-primary underline-offset-2 hover:underline">+ de détails…</span>
                        <DataMonth className="mt-1" />
                    </button>
                </div>
            )}
        </MapPopover>
    );
}

/** Sites mobiles aux extrémités d'une liaison ; collecte probable si l'opérateur mobile exploite le FH. */
function LinkMobileEnds({ link }) {
    const { operators, state } = useFilters();
    const [ends, setEnds] = useState(null);
    useEffect(() => {
        let live = true;
        Promise.all(link.nos_sup.map((n) => supportSummary(n, state.date))).then((r) => live && setEnds(r));
        return () => {
            live = false;
        };
    }, [link, state.date]);
    if (!ends) return null;
    const fhGroup = operators.groupOf(link.ope);
    const blocks = ends
        .filter(Boolean)
        .map((d) => ({ d, ops: mobileByOperator(d.sites_mobiles, operators) }))
        .filter((b) => b.ops.length);
    if (!blocks.length) return null;
    return (
        <div className="space-y-3 border-t px-4 py-3 text-center">
            {blocks.map(({ d, ops }) => {
                const own = ops.filter((o) => o.group === fhGroup);
                const others = ops.filter((o) => o.group !== fhGroup);
                return (
                    <div key={d.no_sup} className="space-y-1">
                        <div className="font-semibold">{d.commune || `Support ${d.no_sup}`}</div>
                        {own.length > 0 && (
                            <div className="text-xs text-muted-foreground">
                                Collecte probable du site {own[0].name} <span className="text-[11px]">{own[0].techs.join(" · ")}</span>
                            </div>
                        )}
                        {others.length > 0 && (
                            <>
                                <div className="text-[11px] text-muted-foreground">{own.length ? "Aussi sur le support" : "Site mobile sur le support"}</div>
                                <MobileChips ops={others} />
                            </>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

const penalty = (d) => (d.penalite ? ` (−${formatNumber(d.penalite, 1)})` : "");

/** Vis-à-vis probables d'une antenne sans vis-à-vis, avec tracé de l'hypothèse choisie. */
function FacingCandidates({ link }) {
    const { map } = useUi();
    const { state, operators } = useFilters();
    const { data, error, loading } = useJson(`/api/orphelines?id=${link.nos_ant[0]}&date=${state.date}`);
    const [active, setActive] = useState(-1);
    const candidate = data?.candidats?.[active];
    useEffect(() => {
        if (!map || !candidate) return;
        ensurePanes(map);
        const a = data.antenne;
        const color = visibleColor(operators.colorOf(a.ope));
        const opts = { pane: PANES.overlay, interactive: false };
        const group = L.layerGroup([
            L.polyline([a.coords, candidate.coords], { ...opts, color: "#ffffff", weight: 6, opacity: 0.8 }),
            L.polyline([a.coords, candidate.coords], { ...opts, color, weight: 3, opacity: 1, dashArray: "8,8" }),
            L.circleMarker(candidate.coords, { ...opts, radius: 6, color: "#111827", weight: 2, fillColor: color, fillOpacity: 1 }),
        ]).addTo(map);
        map.fitBounds(L.latLngBounds([a.coords, candidate.coords]), { padding: [60, 60], maxZoom: 14 });
        return () => group.remove();
    }, [map, data, candidate, operators]);

    return (
        <div className="border-t px-3 py-2">
            <div className="mb-1 text-center text-xs font-semibold">Vis-à-vis probables</div>
            {loading && <div className="text-center text-xs text-muted-foreground">Recherche…</div>}
            {error && <div className="text-center text-xs text-muted-foreground">Recherche impossible.</div>}
            {data && data.candidats.length === 0 && <div className="text-center text-xs text-muted-foreground">Aucune antenne compatible ne pointe vers celle-ci, même à 12° près.</div>}
            <div className="max-h-56 space-y-1 overflow-y-auto">
                {data?.candidats.map((c, i) => (
                    <button
                        key={`${c.no_sup}-${i}`}
                        type="button"
                        onClick={() => setActive(i)}
                        title={c.details.map((d) => `${d.critere} : ${d.valeur}${penalty(d)}`).join("\n")}
                        className={cn("flex w-full gap-2 rounded-md border px-2 py-1.5 text-left text-xs hover:bg-accent", i === active && "border-primary bg-accent")}
                    >
                        <span className="min-w-7 rounded-sm bg-primary px-1 py-0.5 text-center font-semibold text-primary-foreground tabular-nums">{c.score}</span>
                        <span>
                            <b>{operators.name(c.ope) || c.exploitant}</b> · {formatNumber(c.dist_km, 1)} km
                            <span className="block text-muted-foreground">
                                visées {formatNumber(c.ecart_az[0], 1)}° / {formatNumber(c.ecart_az[1], 1)}° · {c.appariee ? "déjà apparié" : "sans vis-à-vis"} · support {c.no_sup}
                            </span>
                            {i === active && (
                                <span className="mt-1 block space-y-0.5">
                                    {c.details.map((d) => (
                                        <span key={d.critere} className="block">
                                            {d.critere} : {d.valeur}
                                            {d.penalite ? <b>{penalty(d)}</b> : null}
                                        </span>
                                    ))}
                                </span>
                            )}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}

function LinkPopover({ popup, onClose }) {
    const { setProfile } = useUi();
    const { operators, state } = useFilters();
    const { show } = useNetwork();
    const link = popup.link;
    const resolved = !(link.stat & 2);
    const distKm = resolved ? L.latLng(link.coords[0]).distanceTo(link.coords.at(-1)) / 1000 : null;
    const group = operators.groupOfAdm(link.ope);

    // Profil altimétrique d'une liaison résolue, affiché dans le panneau du profil.
    useEffect(() => {
        if (!resolved) return;
        setProfile({ kind: "link", url: `/api/profil?date=${state.date}&nos_sup=${link.nos_sup.join(",")}&nos_ant=${link.nos_ant.join(",")}`, coords: link.coords });
    }, [resolved, link, state.date, setProfile]);

    return (
        <MapPopover latlng={popup.latlng} onClose={onClose} className="w-80 text-sm">
            <div className="px-4 pt-3 pb-2 text-center">
                <div className="font-semibold">{linkSystem(link)}</div>
                <div className="text-muted-foreground">{operators.name(link.ope)}</div>
                {distKm !== null && <div className="text-muted-foreground tabular-nums">{formatNumber(distKm, 1)} km</div>}
                <Button
                    variant="secondary"
                    size="xs"
                    className="mt-2 rounded-full"
                    onClick={() => show(link.nos_sup[0], group.adm)}
                    title="Liaisons de cet exploitant reliées de proche en proche à ce support"
                >
                    <NetworkIcon />
                    Réseau connexe
                </Button>
            </div>
            <LinkMobileEnds link={link} />
            {!resolved && <FacingCandidates link={link} />}
            <DataMonth className="border-t px-4 py-1.5 text-center" />
        </MapPopover>
    );
}
