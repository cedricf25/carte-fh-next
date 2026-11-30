"use client";

import { MapPinIcon, RadioTowerIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { supportParams } from "../../src/lib/mapQuery.js";
import { monthLabel } from "../../src/lib/months.js";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "../ui/alert-dialog";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { getJson } from "./api.js";
import { useFilters, useUi } from "./store.jsx";

const SUPPORT_RE = /^\d{1,9}$/;

/** Recherche d'un support par son numéro (ex recherche_sup / center_sup). */
export function useSearch() {
    const { map, links, setPendingSupport, setDateJump } = useUi();
    const { state, dispatch, list, query } = useFilters();

    // Tous les exploitants sont recochés pour que le support s'affiche, puis la carte
    // s'y centre ; LinksLayer ouvre sa bulle dès qu'il arrive.
    const center = useCallback(
        (noSup, coords, detail) => {
            dispatch({ type: "setMany", key: "checked", ids: [...list.main, ...list.other], value: true });
            dispatch({ type: "set", key: "othersOn", value: true });
            setPendingSupport({ noSup, detail });
            map?.setView(coords, 14);
        },
        [dispatch, list, setPendingSupport, map],
    );

    const findSupport = useCallback(
        async (noSup, { detail = false } = {}) => {
            const link = Object.values(links.data?.liens ?? {}).find((l) => l.nos_sup.includes(noSup));
            if (link) {
                center(noSup, link.coords[link.nos_sup.indexOf(noSup)], detail);
                return true;
            }
            const s = await getJson(`/api/supports?${supportParams(query, noSup, false)}`).catch(() => null);
            if (!(s?.coords?.length > 1)) return false;
            if (s.date_found === state.date) center(s.no_sup, s.coords, detail);
            else setDateJump({ noSup: s.no_sup, coords: s.coords, month: s.date_found, detail });
            return true;
        },
        [links.data, query, state.date, center, setDateJump],
    );

    return { findSupport, center };
}

function DateJumpDialog() {
    const { dateJump, setDateJump } = useUi();
    const { state, dispatch } = useFilters();
    const { center } = useSearch();
    const confirm = () => {
        dispatch({ type: "set", key: "date", value: dateJump.month });
        center(dateJump.noSup, dateJump.coords, dateJump.detail);
        setDateJump(null);
    };
    return (
        <AlertDialog open={Boolean(dateJump)} onOpenChange={(open) => !open && setDateJump(null)}>
            <AlertDialogContent className="z-[1100]">
                <AlertDialogHeader>
                    <AlertDialogTitle>Changer de mois ?</AlertDialogTitle>
                    <AlertDialogDescription>
                        Support introuvable en {monthLabel(state.date)} mais existant en {monthLabel(dateJump?.month)}.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Annuler</AlertDialogCancel>
                    <AlertDialogAction onClick={confirm}>Aller en {monthLabel(dateJump?.month)}</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

// Géocodage IGN (Géoplateforme).
async function geocode(q, signal) {
    const d = await getJson(`https://data.geopf.fr/geocodage/search?limit=5&q=${encodeURIComponent(q)}`, signal);
    return (d.features || []).map((f) => ({
        id: f.properties.id ?? `${f.geometry.coordinates}`,
        label: f.properties.label,
        context: f.properties.context,
        coords: [f.geometry.coordinates[1], f.geometry.coordinates[0]],
        zoom: f.properties.type === "municipality" ? 13 : 16,
    }));
}

/** Barre de recherche : lieu (IGN) ou numéro de support. */
export function SearchBox() {
    const { map } = useUi();
    const { findSupport } = useSearch();
    const [text, setText] = useState("");
    const [open, setOpen] = useState(false);
    const [places, setPlaces] = useState([]);
    const [message, setMessage] = useState(null);
    const box = useRef(null);
    const q = text.trim();
    const isSupport = SUPPORT_RE.test(q);

    useEffect(() => {
        if (q.length < 3 || isSupport) return;
        const ctrl = new AbortController();
        const t = setTimeout(() => {
            geocode(q, ctrl.signal)
                .then(setPlaces)
                .catch(() => {});
        }, 250);
        return () => {
            clearTimeout(t);
            ctrl.abort();
        };
    }, [q, isSupport]);

    const done = () => {
        setOpen(false);
        box.current?.querySelector("input")?.blur();
    };
    const goSupport = async () => {
        done();
        setMessage(null);
        if (!(await findSupport(Number(q)))) setMessage(`Support ${q} introuvable`);
    };
    const goPlace = (p) => {
        done();
        map?.setView(p.coords, p.zoom);
    };

    const shownPlaces = q.length >= 3 && !isSupport ? places : [];
    return (
        <>
            <div
                ref={box}
                className="absolute top-2.5 right-2.5 left-2.5 z-[800] md:left-1/2 md:w-[min(26rem,calc(100%-40rem))] md:min-w-72 md:-translate-x-1/2"
                onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
            >
                <Command shouldFilter={false} className="h-auto rounded-xl border shadow-lg">
                    <CommandInput
                        value={text}
                        onValueChange={(v) => {
                            setText(v);
                            setOpen(true);
                            setMessage(null);
                        }}
                        onFocus={() => setOpen(true)}
                        onKeyDown={(e) => e.key === "Escape" && done()}
                        placeholder="Lieu ou n° de support…"
                    />
                    {message && <div className="border-t px-3 py-2 text-sm text-destructive">{message}</div>}
                    {open && q && (
                        <CommandList className="border-t">
                            {isSupport ? (
                                <CommandGroup>
                                    <CommandItem value={`support-${q}`} onSelect={goSupport}>
                                        <RadioTowerIcon />
                                        Support n° {q}
                                    </CommandItem>
                                </CommandGroup>
                            ) : (
                                <>
                                    <CommandEmpty>{q.length < 3 ? "Saisir au moins 3 caractères" : "Aucun lieu trouvé"}</CommandEmpty>
                                    {shownPlaces.length > 0 && (
                                        <CommandGroup heading="Lieux">
                                            {shownPlaces.map((p) => (
                                                <CommandItem key={p.id} value={p.id} onSelect={() => goPlace(p)}>
                                                    <MapPinIcon />
                                                    <span>
                                                        {p.label}
                                                        {p.context && <span className="ml-1 text-xs text-muted-foreground">{p.context}</span>}
                                                    </span>
                                                </CommandItem>
                                            ))}
                                        </CommandGroup>
                                    )}
                                </>
                            )}
                        </CommandList>
                    )}
                </Command>
            </div>
            <DateJumpDialog />
        </>
    );
}
