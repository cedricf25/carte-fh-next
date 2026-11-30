"use client";

import dynamic from "next/dynamic";

// Leaflet a besoin de window : la carte ne se rend que dans le navigateur.
const FhMap = dynamic(() => import("./FhMap.jsx"), {
    ssr: false,
    loading: () => <div className="grid h-dvh place-items-center text-sm text-muted-foreground">Chargement de la carte…</div>,
});

export function MapPage(props) {
    return <FhMap {...props} />;
}
