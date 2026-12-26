import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const production = 'https://getappp.com/';

const checks = [
  ['Deux colonnes et un espacement de 10 px', /#sellerPublic \.pef-public-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)[^}]*gap:\s*10px/],
  ['Vignettes verticales et coins arrondis', /#sellerPublic \.pef-public-object\s*\{[^}]*aspect-ratio:\s*9\s*\/\s*16[^}]*border-radius:\s*13px/],
  ['Cartouche des vignettes en bas de l’image', /#sellerPublic \.pef-public-image-caption\s*\{[^}]*bottom:\s*0[^}]*background:\s*linear-gradient\(/],
  ['Titre et descriptif dans la grille publique', /<div class="pef-public-image-caption"><span class="pef-public-object-name">[^\n]*?<span class="pef-public-object-description">/],
  ['Grille Architecture sans prix', /x\.category\s*===\s*['"]Architecture['"]\s*\?\s*''\s*:\s*`<span class="pef-public-price-status">/],
  ['Profil ouvert dans le même rendu qu’Explore', [/if\s*\(inSeller\)\s*return pefOpenProfileExploreCard\(/, /feed\.innerHTML\s*=\s*pefExploreCard\(item\)/, /(?:listings|visibleFeedCards)\.map\(pefExploreCard\)/]],
  ['Photo et cartouche partagent les styles du feed', [/:is\(#feed,#pefProfileExploreFeed\)[^{]*\.pef-photo-carousel[^{}]*\{/, /\.caption\s*\{[^}]*background:\s*linear-gradient\([^}]*border-radius:\s*12px/]],
  ['Le post remplit le viewport sur le profil', [/#pefProfileExploreOverlay\s*\{[^}]*position:\s*fixed[^}]*inset:\s*0/, /visualViewport\?\.height\s*\|\|\s*innerHeight/]],
  ['Les pictos blancs restent alignés à gauche', [/\.feed \.item \.side\s*\{[^}]*left:\s*\d+px[^}]*right:\s*auto[^}]*flex-direction:\s*column/, /:is\(#feed,#pefProfileExploreFeed\)[^{}]*\.side>button:not\(\.offer-coin-button\)\s*\{[^}]*color:\s*#fff[^}]*border:\s*2px solid #fff/]],
  ['Son, favori, partage et contact disponibles selon le post', [/side\.querySelector\('\[data-pef-like\]'\)/, /side\.querySelector\('\.sound-toggle'\)/, /side\.querySelector\('\.share-icon'\)/, /side\.querySelector\('\.contact-icon'\)/, /const phone\s*=\s*\(pageRoot\.dataset\.pagePhone/]],
  ['Crédit son gris et discret, points centrés', [/:is\(#feed,#pefProfileExploreFeed\) \.caption \.pef-sounds-post-credit[^{}]*\{[^}]*color:\s*#b8b8bd[^}]*font:\s*400 10px/, /\.caption\s*>\s*\.pef-photo-dots\s*\{[^}]*justify-content:\s*center/]],
  ['Les commandes tiennent compte de la zone sûre sur mobile', [/\.pef-profile-post-close\s*\{[^}]*safe-area-inset-top/, /\.feed \.item \.caption\s*\{[^}]*bottom:\s*calc\([^}]*safe-area-inset-bottom/]],
];

export function checkProfileDesign(home, partner, preview, robots) {
  const missing = (source, list) => list
    .filter(([, patterns]) => ![patterns].flat().every(pattern => pattern.test(source)))
    .map(([label]) => label);

  return [
    ...missing(home, checks),
    ...missing(partner, [
      ['Vignettes et cartouche pour les profils provisoires', [/caption\.className\s*=\s*'pef-public-image-caption'/, /description\.className\s*=\s*'pef-public-object-description'/, /window\.openPEFPublicObject\(listing\.id,/]],
      ['Grille Architecture sans prix sur les profils provisoires', [/String\(listing\.category\)\.toLowerCase\(\)\s*===\s*'architecture'\s*\?\s*''/]],
    ]),
    ...missing(preview, [
      ['Même carte et mêmes styles dans la prévisualisation privée', [/pefExploreCard\(/, /:is\(#feed,#pefProfileExploreFeed\)[^{}]*\.pef-photo-dots/]],
    ]),
    ...missing(robots ?? '', [['Prévisualisation privée exclue de l’indexation', [/\bnoindex\b/i, /\bnoimageindex\b/i]]]),
  ];
}

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'error' });
  assert.ok(response.ok, `${url.pathname} renvoie HTTP ${response.status}`);
  return { body: await response.text(), headers: response.headers };
}

async function main() {
  const base = new URL(process.argv[2] || production);
  assert.ok(base.protocol === 'https:' && !base.username && !base.password,
    'Indiquer l’URL HTTPS publique ou l’URL HTTPS de prévisualisation du déploiement.');

  const [home, preview, profilePreview, onboarding] = await Promise.all([
    get(new URL('/', base)),
    get(new URL('/private-feed-preview', base)),
    get(new URL('/view', base)),
    get(new URL('/seller-onboarding.html', base)),
  ]);
  const partnerScript = home.body.match(/<script\b[^>]*\bsrc="([^"\s]*\/partner-pages\.js(?:\?[^"\s]*)?)"/i)?.[1];
  assert.ok(partnerScript, 'Le script de rendu des profils provisoires doit être chargé.');
  const partnerUrl = new URL(partnerScript, base);
  assert.equal(partnerUrl.origin, base.origin, 'Le test doit lire le script du déploiement contrôlé.');
  const partner = await get(partnerUrl);

  const failures = checkProfileDesign(home.body, partner.body, preview.body, preview.headers.get('x-robots-tag'));
  assert.deepEqual(failures, [], 'Régression de la direction artistique des profils P.');
  assert.match(profilePreview.body, /id="pefPublicSellerContent"/);
  assert.match(profilePreview.body, /renderPEFPublicSeller\(profile\.id,/);
  assert.match(profilePreview.body, /pefOpenProfileExploreCard\(item\.id,/);
  for (const html of [home.body, preview.body]) {
    assert.ok(html.includes('id="pef-architecture-landscape-feed"'), 'Le feed doit proposer le diaporama paysage.');
    assert.ok(html.includes("const canRotate = !feed.classList.contains('hidden')") && !html.includes("supportsLandscape() &&"),
      'Le plein écran en paysage doit fonctionner dans toutes les catégories.');
    assert.equal(JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8')).orientation, 'any');
    assert.match(html, /\[data-pef-feed-immersive\]>#feed\.feed>\.item>\.caption\s*\{[^}]*visibility:hidden!important/,
      'Le plein écran masque la légende de toutes les publications dans toutes les catégories.');
    assert.ok(html.includes('portraitCaptionScroll.get(saved.card)') && html.includes('-webkit-text-size-adjust:100%'),
      'Le retour en portrait doit restaurer la légende sans agrandir le texte.');
    assert.match(html, /if \(next\) button\.innerHTML = '<svg [^\n]*<rect [^\n]*<\/svg>';\s*else button\.textContent = '⚑';/,
      'Le picto de rotation doit être un SVG intégré au bouton et restaurer le drapeau hors du mode portrait.');
    assert.ok(html.includes('const portrait = canRotate && phonePortrait.matches;')
      && html.includes('updateRotateControls(portrait);')
      && html.includes('data-pef-report-slot aria-label="Report this listing"'),
    'Le picto doit remplacer le drapeau seulement si la rotation est disponible.');
    assert.match(html, /#feed\.feed>\.item>\.side>\.sound-toggle\.pef-sounds-original-hidden\s*\{\s*display:none!important/,
      'Le feed ne doit afficher que la commande de la bande-son quand elle remplace le son vidéo.');
    assert.match(html, /#feed\.feed\[data-pef-portrait-crop\][^{}]*\[data-pef-landscape\]>img\s*\{[^}]*object-fit:cover!important/,
      'En portrait, les photos paysage doivent remplir le cadre vertical.');
    assert.match(html, /\[data-pef-feed-immersive\]>#feed\.feed>\.item\s+:is\(\.pef-photo-slide>img,\.inspiration-image,video\)\s*\{[^}]*object-fit:contain!important/,
      'Le plein écran paysage doit afficher la totalité de l’image.');
  }
  assert.ok(home.body.includes('pefPromoteRecentFeed(orderedFeed(),Date.now())'),
    'Le feed général doit privilégier les publications récentes.');
  assert.match(home.body, /const pefFeedBatchSize = 8;[\s\S]*?function pefAppendFeedCards\(\)/,
    'Le feed mobile doit afficher les publications par lots.');
  assert.ok(home.body.includes("const initialVideos=[...feed.querySelectorAll('.item video')];"),
    'L’initialisation des vidéos doit utiliser un tableau, comme les lots suivants.');
  assert.match(home.body, /function pefResumeExploreFeed\(\)\s*\{\s*const feed\s*=\s*document\.getElementById\('feed'\);\s*if\s*\(document\.hidden\s*\|\|\s*!feed\s*\|\|\s*feed\.classList\.contains\('hidden'\)\s*\|\|\s*Date\.now\(\)\s*-\s*pefLastFeedReturn\s*<\s*500\s*\)\s*return;\s*pefLastFeedReturn\s*=\s*Date\.now\(\);\s*pefRestartExploreFeed\(\);/,
    'Le retour dans Explore doit renouveler le feed une seule fois quand il est visible.');
  assert.match(home.body, /document\.addEventListener\('visibilitychange',\s*\(\)\s*=>\s*\{\s*if\s*\(!document\.hidden\)\s*pefResumeExploreFeed\(\);/,
    'La remise au premier plan doit relancer le mélange du feed.');
  assert.match(home.body, /window\.addEventListener\('pageshow',\s*event\s*=>\s*\{\s*if\s*\(event\.persisted\s*&&\s*!document\.hidden\)\s*\{\s*pefResumeExploreFeed\(\);\s*pefLoadCloudflareFeed\(false,\s*true\)\.catch\(console\.warn\)/,
    'Le retour depuis le cache de navigation doit renouveler le feed et actualiser les données.');
  assert.ok(!home.body.includes('function pefScheduleFeedRestart()'),
    'La remise au premier plan ne doit pas reconstruire le feed systématiquement.');
  assert.match(home.body, /const architectureProfile = isArchitecture && !x\.profileViewer && Boolean\(x\.sellerId\)/,
    'Les posts Architecture du feed associés à un studio doivent reprendre sa ligne de profil.');
  assert.match(home.body, /:architectureProfile\|\|!isArchitecture&&x\.sellerId&&[^\n]*pef-public-seller-link[^\n]*pefFeedAvatarMarkup\(x\.sellerId,x\.sellerLogoPage\)[^\n]*pef-seller-inline-name/,
    'Architecture doit partager la ligne du feed avec le logo, le nom et la flèche du profil.');
  assert.ok(!profilePreview.body.includes('const phoneLandscape = matchMedia('),
    'Le mode plein écran du feed ne doit pas se déclencher sur un profil partagé.');
  for (const html of [home.body, profilePreview.body, preview.body]) {
    assert.ok(/\[data-pef-photo-framing="landscape-backdrop"\][^{}]*\[data-pef-landscape\][^{}]*\{[^}]*object-fit:contain/.test(html),
      'Le cadrage paysage doit conserver la photo entière sur les posts configurés.');
    assert.ok(html.includes('pefFitLandscapePhotos(card);'), 'Le fond doit suivre le chargement de chaque photo.');
  }
  assert.match(profilePreview.headers.get('x-robots-tag') ?? '', /\bnoimageindex\b/);
  assert.match(profilePreview.headers.get('cache-control') ?? '', /\bno-store\b/);
  assert.match(onboarding.body, /location\.replace\("\/view#preview="\+value\)/);
  console.log(`DA des profils et prévisualisation vérifiées sur ${base.host}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
