"use client";

import L from "leaflet";
import { LayersIcon, LocateFixedIcon, MinusIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "../ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { cn } from "../../src/lib/utils";
import { BASE_LAYERS } from "./baseLayers.js";
import { MeasureButton } from "./MeasureTool.jsx";
import { useUi } from "./store.jsx";

export function MapButton({ label, active, className, children, ...props }) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    variant="outline"
                    size="icon"
                    aria-label={label}
                    aria-pressed={active}
                    className={cn("size-9 bg-background shadow-sm", active && "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground", className)}
                    {...props}
                >
                    {children}
                </Button>
            </TooltipTrigger>
            <TooltipContent side="left">{label}</TooltipContent>
        </Tooltip>
    );
}

function useGeolocation(map) {
    const [on, setOn] = useState(false);
    useEffect(() => {
        if (!map || !on) return;
        const marker = L.marker([0, 0]);
        const onFound = (e) => marker.setLatLng(e.latlng).addTo(map);
        map.on("locationfound", onFound);
        map.locate({ watch: true, setView: true, maxZoom: 17 });
        return () => {
            map.stopLocate();
            map.off("locationfound", onFound);
            marker.remove();
        };
    }, [map, on]);
    return [on, setOn];
}

/** Boutons de carte, en bas à droite : fonds, mesure, géolocalisation, zoom. */
export function MapButtons() {
    const { map, baseLayer, setBaseLayer } = useUi();
    const [geoloc, setGeoloc] = useGeolocation(map);
    return (
        <div className="absolute right-2.5 bottom-8 z-[600] flex flex-col gap-1.5">
            <DropdownMenu>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="icon" aria-label="Fond de carte" className="size-9 bg-background shadow-sm">
                                <LayersIcon />
                            </Button>
                        </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent side="left">Fond de carte</TooltipContent>
                </Tooltip>
                <DropdownMenuContent side="left" align="end" className="z-[1000]">
                    <DropdownMenuLabel>Fond de carte</DropdownMenuLabel>
                    <DropdownMenuRadioGroup value={baseLayer} onValueChange={setBaseLayer}>
                        {Object.entries(BASE_LAYERS).map(([id, l]) => (
                            <DropdownMenuRadioItem key={id} value={id}>
                                {l.label}
                            </DropdownMenuRadioItem>
                        ))}
                    </DropdownMenuRadioGroup>
                </DropdownMenuContent>
            </DropdownMenu>
            <MeasureButton />
            <MapButton label="Me géolocaliser" active={geoloc} onClick={() => setGeoloc((v) => !v)}>
                <LocateFixedIcon />
            </MapButton>
            <div className="flex flex-col overflow-hidden rounded-md border bg-background shadow-sm">
                <Button variant="ghost" size="icon" className="size-9 rounded-none" aria-label="Zoom avant" onClick={() => map?.zoomIn()}>
                    <PlusIcon />
                </Button>
                <Button variant="ghost" size="icon" className="size-9 rounded-none border-t" aria-label="Zoom arrière" onClick={() => map?.zoomOut()}>
                    <MinusIcon />
                </Button>
            </div>
        </div>
    );
}
