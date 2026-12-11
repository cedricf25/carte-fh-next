"use client";

import { CheckIcon, ChevronDownIcon, CopyIcon, CrosshairIcon, LinkIcon, NetworkIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { supportParams } from "../../src/lib/mapQuery.js";
import { monthLabel } from "../../src/lib/months.js";
import { cn } from "../../src/lib/utils";
import { Button } from "../ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";
import { ANT, antennaSystem, groupAntennas, natureName } from "./antennas.js";
import { useJson } from "./api.js";
import { IconButton } from "./IconButton.jsx";
import { SupportMobileSites } from "./MobileSites.jsx";
import { useNetwork } from "./Network.jsx";
import { useSearch } from "./useSearch.js";
import { useFilters, useHover, useUi } from "./store.jsx";

const HeaderLink = (props) => <IconButton external {...props} />;

/** Logo d'un site externe, repris de l'interface d'origine. */
const Logo = ({ name, width }) => <img src={`/logos/${name}.png`} alt="" width={width} height={24} className="h-5 w-auto" />;

/** Coordonnées GPS en degrés décimaux (WGS 84), copiables d'un clic. */
function Coordinates({ lat, lon }) {
    const [copied, setCopied] = useState(false);
    const text = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    const copy = () =>
        navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        });
    return (
        <span className="inline-flex items-center gap-0.5 text-xs tabular-nums">
            <span className="select-all">{text}</span>
            <IconButton label={copied ? "Copié" : "Copier les coordonnées"} className="size-6" onClick={copy}>
                {copied ? <CheckIcon /> : <CopyIcon />}
            </IconButton>
        </span>
    );
}

function AntennaTable({ group, ants }) {
    const { hover, setHover } = useHover();
    const { popup } = useUi();
    const { show } = useNetwork();
    const { detail } = useUi();
    const openLinkAnts = popup?.kind === "link" ? popup.link.nos_ant : [];
    return (
        <div className="space-y-1">
            <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: group.color }} />
                <span className="flex-1 text-sm font-semibold">
                    {group.name} ({ants.length})
                </span>
                <Button variant="outline" size="xs" onClick={() => show(detail, group.adm)} title={`Liaisons de ${group.name} reliées de proche en proche à ce support`}>
                    <NetworkIcon />
                    Réseau connexe
                </Button>
            </div>
            <Table className="text-xs [&_td]:px-1 [&_th]:px-1">
                <TableHeader>
                    <TableRow>
                        <TableHead className="h-7">Système</TableHead>
                        <TableHead className="h-7">Antenne</TableHead>
                        <TableHead className="h-7 text-right">Haut.</TableHead>
                        <TableHead className="h-7 text-right">Azimut</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {ants.map((a) => {
                        const id = a[ANT.id];
                        const lit = hover?.ants?.includes(id) || openLinkAnts.includes(id);
                        return (
                            <TableRow
                                key={id}
                                style={lit ? { backgroundColor: group.color, color: "white" } : { color: group.color }}
                                onMouseEnter={() => setHover({ ants: [id] })}
                                onMouseLeave={() => setHover(null)}
                            >
                                <TableCell className="py-1 whitespace-normal">{antennaSystem(a)}</TableCell>
                                <TableCell className="py-1 whitespace-normal">
                                    {a[ANT.type]} ({a[ANT.dim]} m)
                                </TableCell>
                                <TableCell className="py-1 text-right tabular-nums">{a[ANT.h]} m</TableCell>
                                <TableCell className="py-1 text-right tabular-nums">{a[ANT.az]}°</TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </div>
    );
}

function HistoryAntenna({ a, firstImport }) {
    const { operators } = useFilters();
    const group = operators.groupOfAdm(a.adm);
    const color = group.color;
    let period = a.presente
        ? `vue depuis ${monthLabel(a.premier_mois)}${a.premier_mois === firstImport ? " (premier export importé)" : ""}`
        : `vue de ${monthLabel(a.premier_mois)} à ${monthLabel(a.dernier_mois)}`;
    if (!a.sur_ce_support) period += ", déplacée vers un autre support";
    return (
        <div className={cn("border-l-[3px] py-1 pl-2 text-xs", !a.presente && "opacity-60")} style={{ borderLeftColor: color }}>
            <div>
                <b style={{ color }}>{group.name}</b> {a.systeme}, {a.az}°, {a.h} m
            </div>
            <div className="text-muted-foreground">{period}</div>
            {a.changements.length > 0 && (
                <ul className="mt-0.5 list-disc pl-4">
                    {a.changements.map((c, i) => (
                        <li key={i}>
                            {monthLabel(c.mois)} : {c.texte}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function History({ noSup }) {
    const { data: h } = useJson(`/api/historique?no_sup=${noSup}`);
    const [open, setOpen] = useState(false);
    if (!h?.antennes?.length) return null;
    const present = h.antennes.filter((a) => a.presente);
    const gone = h.antennes.filter((a) => !a.presente);
    const changes = h.antennes.reduce((n, a) => n + a.changements.length, 0);
    const s = (n) => (n > 1 ? "s" : "");
    return (
        <section className="space-y-1.5">
            <h3 className="text-sm font-semibold">Historique</h3>
            <p className="text-xs text-muted-foreground">
                {h.texte_depuis} ; {present.length} antenne{s(present.length)} en {monthLabel(h.dernier_import)}
                {gone.length > 0 && `, ${gone.length} disparue${s(gone.length)}`}, {changes} changement{s(changes)} daté{s(changes)}.
            </p>
            <Collapsible open={open} onOpenChange={setOpen}>
                <CollapsibleTrigger className="flex items-center gap-1 text-xs font-medium hover:underline">
                    <ChevronDownIcon className={cn("size-3.5 transition-transform", !open && "-rotate-90")} />
                    Détail par antenne
                </CollapsibleTrigger>
                <CollapsibleContent className="mt-1.5 space-y-1.5">
                    {present.map((a, i) => (
                        <HistoryAntenna key={`p${i}`} a={a} firstImport={h.premier_import} />
                    ))}
                    {gone.length > 0 && <div className="pt-1 text-xs font-semibold">Antennes disparues</div>}
                    {gone.map((a, i) => (
                        <HistoryAntenna key={`g${i}`} a={a} firstImport={h.premier_import} />
                    ))}
                </CollapsibleContent>
            </Collapsible>
        </section>
    );
}

/** Fiche détaillée d'un support, à droite de la carte (plein écran sur téléphone). */
export function SupportSheet() {
    const { detail, setDetail } = useUi();
    const { query, operators, list, page } = useFilters();
    const { setHover } = useHover();
    const { findSupport } = useSearch();
    const { data: s } = useJson(`/api/supports?${supportParams(query, detail)}`, { keep: true });
    const [lat, lon] = s?.coords ?? [0, 0];
    return (
        <aside className="fixed inset-0 z-[900] flex w-full flex-col border-l bg-background md:static md:z-auto md:w-[22rem] md:shrink-0">
            <div className="flex items-center gap-0.5 border-b px-2 py-1">
                <HeaderLink href={`/?no_sup_init=${detail}`} label="Lien vers ce support">
                    <LinkIcon />
                </HeaderLink>
                <HeaderLink href={`https://www.cartoradio.fr/#/cartographie/stations/lonlat/${lon}/${lat}`} label="Voir sur Cartoradio" className="w-auto px-1">
                    <Logo name="anfr" width={44} />
                </HeaderLink>
                <HeaderLink href={`https://www.openstreetmap.org/#map=18/${lat}/${lon}`} label="Voir sur OpenStreetMap">
                    <Logo name="osm" width={26} />
                </HeaderLink>
                <HeaderLink href={`https://www.google.com/maps/@${lat},${lon},17z`} label="Voir sur Google Maps">
                    <Logo name="gmaps" width={23} />
                </HeaderLink>
                <span className="flex-1" />
                <IconButton label="Centrer sur ce support" onClick={() => findSupport(detail)}>
                    <CrosshairIcon />
                </IconButton>
                <Button variant="ghost" size="icon" className="size-8" aria-label="Fermer" onClick={() => setDetail(null)}>
                    <XIcon />
                </Button>
            </div>
            {!s ? (
                <div className="p-4 text-sm text-muted-foreground">Chargement…</div>
            ) : (
                <div className="flex-1 space-y-4 overflow-y-auto p-4">
                    <div className="text-center" onMouseEnter={() => setHover({ sup: detail })} onMouseLeave={() => setHover(null)}>
                        <h2 className="text-base font-semibold">
                            {natureName(s.type, page.natures)} ({s.hauteur} m)
                        </h2>
                        <p className="text-sm text-muted-foreground">
                            {s.adresse}
                            <br />
                            {s.c_post} {s.commune}
                            <br />
                            <Coordinates lat={lat} lon={lon} />
                        </p>
                        <SupportMobileSites sites={s.sites_mobiles} />
                    </div>
                    {s.antennes.length === 0 && <p className="text-center text-sm text-muted-foreground">Aucune antenne avec les filtres en cours</p>}
                    {groupAntennas(s.antennes, operators, list).map(({ group, ants }) => (
                        <AntennaTable key={group.id} group={group} ants={ants} />
                    ))}
                    <History noSup={detail} />
                    <p className="text-center text-xs text-muted-foreground">
                        {s.nom_prop} ({s.no_sup})
                    </p>
                </div>
            )}
        </aside>
    );
}
