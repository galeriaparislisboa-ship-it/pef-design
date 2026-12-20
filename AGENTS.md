# Direction artistique des profils de P.

La grille publique et la grille des profils provisoires utilisent deux colonnes de vignettes verticales, avec le titre et le descriptif dans le cartouche de l’image. Pour Architecture, afficher le studio, le titre, le descriptif et le lieu. Réserver le prix aux autres catégories.

Un post ouvert depuis un profil utilise la même carte qu’Explore, avec le même cartouche, le même carrousel et les pictos à gauche. Dans ce contexte, le contact WhatsApp est celui du profil quand il est renseigné. La prévisualisation privée conserve son accès protégé et ses directives de non-indexation.

Préserver cette présentation sur ordinateur et sur mobile. Pour une modification qui concerne ce rendu, faire valider la direction artistique et lancer `node tests/verify-profile-design.mjs <URL HTTPS du déploiement de prévisualisation>` avant la mise en production Cloudflare. Ce test contrôle le résultat servi par le Worker de P., qui assemble le rendu en production. La version Cloudflare validée servant de référence visuelle est `f8f06312-49f3-4892-940a-bee5559fb8b1`.
