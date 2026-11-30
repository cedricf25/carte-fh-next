"use client";

import { useCallback } from "react";
import { supportParams } from "../../src/lib/mapQuery.js";
import { getJson } from "./api.js";
import { useFilters, useUi } from "./store.jsx";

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
