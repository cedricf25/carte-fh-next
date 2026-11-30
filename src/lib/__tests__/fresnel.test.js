import assert from "node:assert/strict";
import { test } from "node:test";
import { VERDICT, analyzeProfile, earthBulge, fresnelRadius, linkFrequencyGhz } from "../fresnel.js";

const near = (actual, expected, tol = 0.01) =>
    assert.ok(Math.abs(actual - expected) <= tol, `${actual} ≠ ${expected} ± ${tol}`);

// Valeurs de référence : r = 17,32 √(d1·d2 / (f·d)) (km, GHz) et h = d1·d2 / (12,742·k) (km → m).

test("rayon des zones de Fresnel", () => {
    near(fresnelRadius(1, 10, 5000, 5000), 8.657); // 17,32 × √(25/100) = 8,66
    near(fresnelRadius(2, 10, 5000, 5000), 8.657 * Math.SQRT2);
    near(fresnelRadius(1, 10, 1000, 9000), 5.194); // 17,32 × √(9/100)
    assert.equal(fresnelRadius(1, 10, 0, 10000), 0, "nul à l'antenne");
    assert.equal(fresnelRadius(1, null, 5000, 5000), 0, "sans fréquence");
});

test("renflement terrestre", () => {
    near(earthBulge(25000, 25000), 36.79); // 625 / (12,742 × 4/3)
    near(earthBulge(25000, 25000, 1), 49.05); // 625 / 12,742
    assert.equal(earthBulge(0, 50000), 0);
});

test("fréquence d'une liaison : centre de la bande la plus basse", () => {
    assert.equal(linkFrequencyGhz((1 << 10) | (1 << 11)), 18.7); // 18 GHz ou 23 GHz
    near(linkFrequencyGhz(1 | (1 << 11)), 22.4); // « Autres » ne compte pas
    assert.equal(linkFrequencyGhz(1), null);
    assert.equal(linkFrequencyGhz(0), null);
});

// Bond de 10 km à 10 GHz, un point par km, antennes à 20 m au-dessus d'un sol plat.
// Au milieu : renflement 1,47 m (k = 4/3), rayon de F1 8,66 m.
const flat = (mid = 0) => Array.from({ length: 11 }, (_, i) => [i * 1000, i === 5 ? mid : 0]);
const hop = (mid, extra = {}) => analyzeProfile({ points: flat(mid), alt1: 20, alt2: 20, freqGhz: 10, ...extra });

test("bond dégagé : le point critique est au milieu, où F1 est la plus large", () => {
    const a = hop(0);
    assert.equal(a.verdict, VERDICT.CLEAR);
    assert.equal(a.obstacleM, 5000);
    near(a.clearanceM, 18.5, 0.05); // 20 - 1,47
    assert.equal(a.clearancePct, 214); // 18,53 / 8,66
    assert.equal(a.distanceM, 10000);
    assert.equal(a.series.ground[5], 1.5);
    assert.equal(a.series.f1Lower[5], 11.3);
    assert.equal(a.series.f1Upper[0], 20, "F1 se referme sur l'antenne");
});

test("bond partiellement obstrué : visée libre, moins de 60 % de F1", () => {
    const a = hop(16); // 20 - 16 - 1,47 = 2,53 m, soit 29 % de 8,66 m
    assert.equal(a.verdict, VERDICT.PARTIAL);
    assert.equal(a.clearancePct, 29);
    near(a.clearanceM, 2.5, 0.05);
});

test("bond obstrué : le relief coupe la ligne de visée", () => {
    const a = hop(19); // 20 - 19 - 1,47 = -0,47 m
    assert.equal(a.verdict, VERDICT.OBSTRUCTED);
    assert.equal(a.clearancePct, -5);
    assert.equal(a.obstacleM, 5000);
});

test("le facteur k change le renflement, donc le dégagement", () => {
    // k = 1 : renflement 1,96 m au milieu, la visée frôlée à 4/3 devient coupée.
    assert.equal(hop(18.3).verdict, VERDICT.PARTIAL);
    assert.equal(hop(18.3, { k: 1 }).verdict, VERDICT.OBSTRUCTED);
});

test("sans fréquence, seule la ligne de visée est jugée", () => {
    const a = hop(0, { freqGhz: null });
    assert.equal(a.verdict, VERDICT.VISIBLE);
    assert.equal(a.clearancePct, null);
    assert.equal(a.series.f1Lower, undefined);
    assert.equal(hop(19, { freqGhz: null }).verdict, VERDICT.OBSTRUCTED);
});

test("visée inclinée : le dégagement suit la droite entre les antennes", () => {
    // Antenne 1 à 100 m, antenne 2 à 0 m : la visée passe à 50 m au milieu.
    const a = analyzeProfile({ points: flat(40), alt1: 100, alt2: 0, freqGhz: 10 });
    assert.equal(a.series.los[5], 50);
    near(a.clearanceM, 50 - 40 - 1.47, 0.05);
});

test("profil inexploitable", () => {
    assert.equal(analyzeProfile({ points: [[0, 0]], alt1: 1, alt2: 1 }), null);
    assert.equal(analyzeProfile({ points: [[0, 0], [1000, 0]], alt1: 1, alt2: 1 }), null);
});
