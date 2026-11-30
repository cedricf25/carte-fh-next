import "./globals.css";

export const metadata = {
    title: "Carte des Faisceaux Hertziens",
    description:
        "Carte des faisceaux hertziens (FH) des opérateurs en France, reconstituée à partir des données ouvertes de l'ANFR. Fork de carte-fh.lafibre.info.",
    metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || "https://carte-fh.fr"),
    icons: {
        icon: [
            { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
            { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
        ],
        apple: "/apple-touch-icon.png",
    },
    manifest: "/manifest.json",
};

export const viewport = { themeColor: "#ffffff" };

// Feuilles de style de l'interface d'origine, servies telles quelles : leurs
// chemins d'images relatifs (images/, img/) supposent qu'elles restent dans public/legacy.
// modern.css vient après elles : elle ne fait que surcharger les précédentes.
const LEGACY_STYLES = ["leaflet.css", "leaflet-measure.css", "leaflet.rrose.mod.css", "leaflet-geosearch.css", "style.css", "leaflet.elevation-0.0.4.mod.css", "modern.css", "fh_reseau.css"];

export default function RootLayout({ children }) {
    return (
        <html lang="fr">
            <head>
                {LEGACY_STYLES.map((href) => (
                    <link key={href} rel="stylesheet" href={`/legacy/${href}`} />
                ))}
            </head>
            <body>{children}</body>
        </html>
    );
}
