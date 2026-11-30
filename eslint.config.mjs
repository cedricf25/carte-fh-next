import coreWebVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = [
    ...coreWebVitals,
    {
        // Scripts de l'interface d'origine, servis tels quels.
        ignores: ["public/legacy/**"],
    },
];

export default eslintConfig;
