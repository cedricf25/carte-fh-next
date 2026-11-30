"use client";

import { cn } from "../../src/lib/utils";
import { Button } from "../ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";

/**
 * Bouton à icône seule, son libellé en infobulle et pour les lecteurs d'écran. Avec
 * `href`, c'est un lien (dans un nouvel onglet si `external`).
 */
export function IconButton({ label, href, external = false, side, variant = "ghost", className, children, ...props }) {
    const link = external ? { target: "_blank", rel: "noreferrer" } : {};
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button variant={variant} size="icon" className={cn("size-8", className)} aria-label={label} asChild={Boolean(href)} {...props}>
                    {href ? (
                        <a href={href} {...link}>
                            {children}
                        </a>
                    ) : (
                        children
                    )}
                </Button>
            </TooltipTrigger>
            <TooltipContent side={side}>{label}</TooltipContent>
        </Tooltip>
    );
}
