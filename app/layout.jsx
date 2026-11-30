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

export default function RootLayout({ children }) {
    return (
        <html lang="fr">
            <body>{children}</body>
        </html>
    );
}
