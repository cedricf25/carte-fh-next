"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { linksParams } from "../../src/lib/mapQuery.js";
import { buildOperators, initialSelection, selectedOperators, zoneOperators } from "../../src/lib/operators.js";

// État de la carte, en trois contextes pour que le survol (fréquent) ne fasse pas
// redessiner le panneau : filtres (ce qui part dans les requêtes), interface (carte,
// vue, bulle, fiche, réseau, profil) et survol.

const FiltersContext = createContext(null);
const UiContext = createContext(null);
const HoverContext = createContext(null);

export const useFilters = () => useContext(FiltersContext);
export const useUi = () => useContext(UiContext);
export const useHover = () => useContext(HoverContext);

const ALL_BANDS = 0xffff;

function filtersReducer(state, action) {
    switch (action.type) {
        case "zone":
            // Changer de zone recoche tous ses exploitants, comme build_interface().
            return { ...state, zone: action.zone, checked: new Set([...action.list.main, ...action.list.other]), othersOn: true };
        case "set":
            return { ...state, [action.key]: action.value };
        case "toggle": {
            const next = new Set(state[action.key]);
            if (next.has(action.id)) next.delete(action.id);
            else next.add(action.id);
            return { ...state, [action.key]: next };
        }
        case "setMany": {
            const next = new Set(state[action.key]);
            for (const id of action.ids) {
                if (action.value) next.add(id);
                else next.delete(id);
            }
            return { ...state, [action.key]: next };
        }
        default:
            throw new Error(`Action inconnue : ${action.type}`);
    }
}

// Résultats de /api/liens déjà reçus : revenir sur une vue récente ne redemande rien.
const CACHE_SIZE = 4;

function useLinksData(query) {
    const cache = useRef(new Map());
    const [result, setResult] = useState({ query: null, data: null, error: false });
    useEffect(() => {
        if (!query) return;
        const hit = cache.current.get(query);
        if (hit) {
            setResult({ query, data: hit, error: false });
            return;
        }
        const ctrl = new AbortController();
        fetch(`/api/liens?${query}`, { signal: ctrl.signal })
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
            .then((data) => {
                cache.current.set(query, data);
                if (cache.current.size > CACHE_SIZE) cache.current.delete(cache.current.keys().next().value);
                setResult({ query, data, error: false });
            })
            .catch((err) => {
                if (err.name !== "AbortError") setResult((r) => ({ ...r, query, error: true }));
            });
        return () => ctrl.abort();
    }, [query]);
    const loading = Boolean(query) && result.query !== query;
    return { data: result.data, error: result.error && !loading, loading };
}

/**
 * page : { months, props, natures, exploitants, zoneOps, date } (données serveur)
 * init : paramètres d'adresse relus par src/lib/shareParams.js
 */
export function MapStore({ page, init, children }) {
    const operators = useMemo(() => buildOperators(page.exploitants), [page.exploitants]);
    const allProps = useMemo(() => page.props.map(([id]) => id), [page.props]);
    const allNats = useMemo(() => page.natures.map(([id]) => id), [page.natures]);
    const latestMonth = page.months.at(-1) ?? "";

    const [state, dispatch] = useReducer(filtersReducer, null, () => ({
        zone: init.zone,
        date: init.date ?? latestMonth,
        checked: initialSelection(operators, zoneOperators(operators, init.zone, page.zoneOps), init.opInit),
        othersOn: true,
        bands: ALL_BANDS,
        active: "any",
        resolved: "any",
        mobileOnly: false,
        props: new Set(allProps),
        nats: new Set(allNats),
        limit: 300,
        showSupports: true,
        changes: init.changes,
    }));

    const list = useMemo(() => zoneOperators(operators, state.zone, page.zoneOps), [operators, state.zone, page.zoneOps]);
    const selection = useMemo(() => selectedOperators(operators, list, state.checked, state.othersOn), [operators, list, state.checked, state.othersOn]);
    const query = useMemo(
        () => ({
            adm: selection.adm,
            bands: state.bands,
            active: state.active,
            resolved: state.resolved,
            props: state.props,
            allProps,
            nats: state.nats,
            allNats,
            mobileOnly: state.mobileOnly,
            limit: state.limit,
            date: state.date,
        }),
        [selection.adm, state.bands, state.active, state.resolved, state.props, allProps, state.nats, allNats, state.mobileOnly, state.limit, state.date],
    );

    // Interface
    const [map, setMap] = useState(null);
    const [view, setView] = useState(null);
    const [baseLayer, setBaseLayer] = useState("osm");
    const [popup, setPopup] = useState(null); // { kind: "support", noSup, latlng } | { kind: "link", link, latlng }
    const [detail, setDetail] = useState(null); // no_sup de la fiche ouverte
    const [network, setNetwork] = useState(null); // { status, data, noSup }
    const [profile, setProfile] = useState(null); // { kind: "link" | "free", status, feature, ... }
    // Support à ouvrir dès qu'il est affiché (recherche, lien partagé) : { noSup, detail }.
    const [pendingSupport, setPendingSupport] = useState(init.noSupInit ? { noSup: init.noSupInit, detail: true, fromUrl: true } : null);
    // Sur téléphone, le panneau (tiroir en bas d'écran) démarre replié sur son en-tête.
    const [panelOpen, setPanelOpen] = useState(() => !window.matchMedia("(max-width: 767px)").matches);
    const [changesInfo, setChangesInfo] = useState(null); // résumé des nouveautés, pour le panneau
    const [measuring, setMeasuring] = useState(false);
    const [dateJump, setDateJump] = useState(null); // support trouvé à un autre mois : { noSup, coords, month }
    const [creditsOpen, setCreditsOpen] = useState(false);

    const linksQuery = view ? linksParams(query, view) : null;
    const links = useLinksData(linksQuery);

    const [hover, setHover] = useState(null); // { ants: [AER…] } | { sup: no_sup }

    const groupOfLink = useCallback((link) => operators.groupOf(link.ope), [operators]);
    const colorOf = useCallback((adm) => operators.get(operators.groupOf(adm))?.color ?? "#6A6A6A", [operators]);

    const filters = useMemo(
        () => ({ state, dispatch, page, operators, list, selection, query, latestMonth, allProps, allNats }),
        [state, page, operators, list, selection, query, latestMonth, allProps, allNats],
    );
    const ui = useMemo(
        () => ({
            map,
            setMap,
            view,
            setView,
            baseLayer,
            setBaseLayer,
            popup,
            setPopup,
            detail,
            setDetail,
            network,
            setNetwork,
            profile,
            setProfile,
            pendingSupport,
            setPendingSupport,
            creditsOpen,
            setCreditsOpen,
            panelOpen,
            setPanelOpen,
            changesInfo,
            setChangesInfo,
            dateJump,
            setDateJump,
            measuring,
            setMeasuring,
            links,
            linksQuery,
            groupOfLink,
            colorOf,
        }),
        [map, view, baseLayer, popup, detail, network, profile, pendingSupport, creditsOpen, panelOpen, changesInfo, dateJump, measuring, links, linksQuery, groupOfLink, colorOf],
    );
    const hoverValue = useMemo(() => ({ hover, setHover }), [hover]);

    return (
        <FiltersContext.Provider value={filters}>
            <UiContext.Provider value={ui}>
                <HoverContext.Provider value={hoverValue}>{children}</HoverContext.Provider>
            </UiContext.Provider>
        </FiltersContext.Provider>
    );
}
