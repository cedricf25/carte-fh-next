"use client";

import { XIcon } from "lucide-react";
import { useMemo } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "../ui/popover";
import { cn } from "../../src/lib/utils";
import { useUi } from "./store.jsx";

/**
 * Bulle ancrée à un point de la carte. Radix la place au-dessus ou au-dessous du point
 * selon la place disponible (rôle de leaflet-rrose dans l'original) et suit la carte
 * quand elle bouge. Elle ne se ferme pas en cliquant ailleurs (closePopupOnClick: false
 * à l'origine) : seulement par sa croix ou Échap.
 */
export function MapPopover({ latlng, onClose, className, children, ...props }) {
    const { map } = useUi();
    const anchor = useMemo(
        () => ({
            current: {
                getBoundingClientRect() {
                    const rect = map.getContainer().getBoundingClientRect();
                    const p = map.latLngToContainerPoint(latlng);
                    return DOMRect.fromRect({ x: rect.left + p.x, y: rect.top + p.y, width: 0, height: 0 });
                },
            },
        }),
        [map, latlng],
    );
    if (!map) return null;
    return (
        <Popover open onOpenChange={(open) => !open && onClose()}>
            <PopoverAnchor virtualRef={anchor} />
            <PopoverContent
                side="top"
                sideOffset={10}
                collisionPadding={12}
                updatePositionStrategy="always"
                hideWhenDetached
                onOpenAutoFocus={(e) => e.preventDefault()}
                onInteractOutside={(e) => e.preventDefault()}
                className={cn("relative z-[1000] w-auto max-w-[min(26rem,calc(100vw-24px))] p-0 transition-opacity", className)}
                {...props}
            >
                <button
                    type="button"
                    onClick={onClose}
                    className="absolute top-2 right-2 z-10 rounded-sm p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    aria-label="Fermer"
                >
                    <XIcon className="size-3.5" />
                </button>
                {children}
            </PopoverContent>
        </Popover>
    );
}
