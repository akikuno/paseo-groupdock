GroupDock est une vue de barre latérale où vous créez des groupes pour vos projets, ou regroupez les espaces de travail par statut ou par libellé. Les lignes des espaces de travail affichent le statut de l’agent et peuvent inclure la branche, la pull request, les vérifications et les services.

## Configuration

- Nécessite Paseo 0.22.4 ou une version ultérieure sur le daemon et l’application.
- Après l’installation, choisissez **GroupDock** dans **Paramètres > Barre latérale**. Choisissez-y la barre latérale par défaut pour revenir en arrière.
- Sélectionnez le bouton à curseurs en haut de la vue pour ouvrir les **Préférences d’affichage**. Vous pouvez y modifier les champs des lignes, la taille du texte, la hauteur de ligne ou le retrait.
- **Zoom sur cet appareil**, aussi dans les **Préférences d’affichage**, redimensionne toute la liste de 50 % à 200 %. Chaque appareil conserve son propre niveau.
- Disponible en anglais, chinois (simplifié), japonais, coréen, espagnol, français, portugais (Brésil), russe et arabe.

## Organiser

- **Étoiles :** placent un groupe, un projet ou un espace de travail en tête de son niveau.
- **Masquer :** retire un élément de la liste en un clic. Le bouton en forme d’œil affiche les éléments masqués pour les rétablir ; la recherche les trouve aussi.
- **Épingler :** appuyez sur l’épingle d’un espace de travail pour le placer dans la section des éléments épinglés, puis de nouveau pour le désépingler.
- **Cadres :** une ligne et une teinte de la couleur du groupe montrent son étendue.
- **Créer dans un groupe :** le + du groupe crée un espace de travail dans un de ses projets ou dans un dossier ; un projet sans groupe le rejoint.
- **Groupes et sous-groupes :** placez les projets dans des groupes, avec un niveau de sous-groupes, chacun avec une couleur et une icône ou un emoji.
- **Glisser pour organiser :** réorganisez les groupes, les sous-groupes, les projets et les espaces de travail épinglés, ou faites glisser un projet vers un autre groupe. Sur écran tactile, appuyez longuement d’abord.
- **Replier :** les groupes et projets repliés affichent un nombre, et un point de statut quand un travail demande votre attention ou est en cours. Le bouton Tout replier de l’en-tête replie ou déplie toutes les sections d’un coup. Les sections peuvent aussi être repliées par défaut.
- **Ouvrir le premier espace :** facultatif. Un clic sur le nom d’un projet ouvre son premier espace de travail, et le chevron replie le projet.
- **Icônes de projet :** facultatif. Les noms des projets affichent l’icône de projet de Paseo, importée dans les paramètres du projet de Paseo ou trouvée dans le dépôt, à la place de l’icône GroupDock. Les projets sans icône gardent leur icône GroupDock.
- **Planifications :** sous le nom du projet, chaque planification affiche sa prochaine exécution et le résultat de la dernière, ou indique qu’elle est en cours, en échec, en pause ou non démarrée à l’heure. Les heartbeats affichent la prochaine heure, ou s’ils sont en pause ou en retard. Appuyez sur une planification en cours ou un heartbeat pour ouvrir son agent. Visible avec le groupement par projet, pour l’hôte sur lequel la vue s’exécute, lorsque le projet est déplié et hors recherche. Les planifications terminées ou dont le projet n’est pas dans la barre latérale n’apparaissent pas.
- **Grouper par :** projet, statut ou libellé.
- **Ordre :** par nom, dernière activité ou date de création, ou Manuel pour faire glisser les espaces de travail dans un ordre enregistré. En Manuel, Nouveaux espaces choisit où se placent ceux qui n’ont pas été déplacés.
- **Limites :** affichez les quelques espaces de travail les plus récents par section de projet ou de libellé, et masquez ceux inactifs depuis un nombre de jours défini. Les autres restent derrière une ligne Afficher plus, le nombre dans l’en-tête reste le total, l’espace de travail ouvert s’affiche toujours, et la recherche ou les filtres ignorent les limites.

## Lignes des espaces de travail

- **Statut :** en cours, saisie requise, attention, terminé ou échec.
- **Ligne 1 :** le titre, le nombre d’agents en cours (sous-agents compris) et la dernière activité, chacun quand son option est activée.
- **Agents en cours :** appuyez sur le nombre pour afficher les agents en cours de l’espace de travail, avec les sous-agents sous leur agent parent, et en ouvrir un.
- **Titre de ligne :** le titre, le nom ou la branche de l’espace de travail.
- **Champs :** branche, projet, pull request, vérifications, stats de diff, services en cours et libellés. Placez chacun sur la ligne 2 ou la ligne 3, ou masquez-le. Les lignes épinglées gardent leur projet visible.
- **Pull requests :** numéro et état, quand l’hôte les fournit. Appuyez sur une pull request avec un lien pour l’ouvrir dans votre navigateur.
- **Vérifications :** avec du texte, en icône seule ou masquées.
- **Services :** services en cours, avec les ports quand ils sont disponibles.
- **Lignes courtes :** les lignes vides se replient, pour que les espaces de travail simples n’occupent qu’une ligne.
- **Espaces en arrière-plan :** masqués tant que vous n’activez pas Afficher les espaces en arrière-plan.

## Trouver

- **Recherche :** porte sur le titre, la branche, le projet, le libellé et l’hôte. Le champ de recherche peut être désactivé dans les Préférences d’affichage.
- **Filtres :** par hôte, projet ou libellé.
- **Aller à l’actuel :** ramène l’espace de travail ouvert dans la vue et déplie son groupe si nécessaire.
- **Aller au plus récent :** ramène dans la vue l’espace de travail à l’activité la plus récente.
- **En-têtes fixes :** gardent le groupe et le projet actuels visibles sur le web et sur ordinateur.

## Agir

- **Menu de l’espace de travail :** copier le chemin ou la branche, renommer, épingler, libellés, et archiver avec une étape de confirmation.
- **Renommer :** sur ordinateur, double-cliquez sur le nom d’un espace de travail, saisissez un nouveau titre et appuyez sur Entrée.
- **Menu du projet :** nouvel espace de travail, copier le chemin, couleur et icône, déplacer vers un groupe, et archiver des espaces de travail.
- **Menu du groupe :** modifier, nouveau sous-groupe, déplacer un sous-groupe vers un autre groupe ou en faire un groupe principal, replier ou déplier tous les projets, et supprimer.
- **Archivage groupé :** archivez d’un coup plusieurs espaces de travail d’un projet, avec des sélections rapides pour les espaces terminés, fusionnés et inactifs. Les espaces en cours, en attente de saisie, épinglés ou actuellement ouverts, ainsi que ceux qui ont une pull request ouverte ou en brouillon, ne sont pas sélectionnés par défaut.

## Cartes

Sélectionnez **GroupDock** au-dessus de la liste de la barre latérale pour voir tous les espaces de travail sous forme de cartes avec leur conversation en direct.

- **Conversations :** lisez et répondez aux agents dans les cartes, avec la zone de message de Paseo et un onglet par conversation ouverte.
- **Même ordre que la barre latérale :** groupes, étoiles, épingles et éléments masqués correspondent, et les changements vont dans les deux sens. Faites glisser une carte par son titre, ou par sa poignée sur écran tactile, pour réordonner espaces de travail et projets ou déplacer un projet vers un autre groupe.
- **Trouver :** filtrez par état et par groupe, recherchez, choisissez le nombre de colonnes ou triez par dernière fin. Cet ordre ne change que lorsque vous l’actualisez.
- **Fichiers :** sur le web et l’application de bureau, un lien vers un fichier s’ouvre à côté des cartes : HTML, PDF, Word (.docx, .docm), images, Markdown et texte jusqu’à 30 Mo. Une flèche l’ouvre dans son espace de travail. Un lien vers un dossier affiche la liste de ses fichiers. Le fichier n’est lu sur l’hôte que lorsque vous cliquez sur son lien. Les PDF s’ouvrent dans PDF Glide si ce plugin (0.21.0 ou ultérieur) est actif sur l’hôte, sinon dans la visionneuse du navigateur. Faites glisser le bord de ce volet pour modifier sa largeur, conservée sur l’appareil ; appuyez deux fois sur le bord pour revenir à la moitié de l’écran. Les fichiers Markdown se lisent en clair, sépia, vert ou sombre, avec la police, la taille du texte, l’interligne et les marges de votre choix, conservés sur l’appareil. Un fichier HTML peut aussi s’ouvrir dans le navigateur de l’ordinateur qui le contient : l’hôte sert alors la page ainsi que les scripts, styles, images, polices et médias de son dossier à une adresse locale temporaire, ce qui demande un navigateur compatible avec les adresses .localhost, comme Chrome, Edge ou Firefox. Si une page n’affiche rien dans le volet, GroupDock indique les causes qu’il a pu trouver. Dans le navigateur, la page fonctionne comme toute autre page web, avec accès au réseau : n’ouvrez que des pages de confiance. Un lien vers un fichier sans aperçu, comme un ZIP ou un fichier Excel, lance aussitôt le téléchargement si Paseo Large Download 0.5.1 ou ultérieur est actif sur l’hôte.
- **Nouvelles conversations :** démarrez-en une dans une carte avec le fournisseur de votre choix : dans une carte vide, ou avec + à côté des onglets. La zone de saisie de Paseo s'affiche ; le modèle et le mode peuvent y être changés avant le premier message. Appuyer sur le chemin sous une conversation affiche celles de l'espace de travail pour passer de l'une à l'autre.
- **Recherche :** avec Chat Finder 0.2.0 ou ultérieur sur le même hôte, la loupe de chaque carte cherche dans sa conversation, ou dans toutes, à côté des cartes.
- **Sur un téléphone :** une carte occupe tout l'écran. Balayez latéralement pour passer à la suivante, verticalement pour faire défiler la conversation, ou appuyez sur la position (3/12) pour afficher la liste des cartes. L'ordre des cartes s'y modifie dans la barre latérale.
- **En un coup d’œil :** état, prochaine exécution planifiée, utilisation du contexte et limites d’utilisation hebdomadaires.
- Les cartes sont en anglais et en japonais. Les autres langues les affichent en anglais.

## Accès aux données

- Lit les espaces de travail, les projets, les agents et les hôtes de vos hôtes Paseo connectés, y compris les détails des pull requests, des vérifications et des services.
- Lorsque les icônes de projet de Paseo sont activées, lit l’image de l’icône du projet sur l’hôte : celle importée dans les paramètres du projet de Paseo, ou un fichier d’icône dans le dossier du projet.
- Lorsque Afficher les planifications est activé, lit les planifications avec la commande `paseo schedule` de l’hôte toutes les 30 secondes. Ne les modifie jamais.
- Tant que les cartes sont ouvertes, lit l’utilisation hebdomadaire avec la commande `paseo usage` de l’hôte, les prochaines exécutions dans les fichiers de planification de Paseo et l’heure de la dernière réponse dans la base de données de Paseo, en lecture seule. Les noms des comptes d’utilisation ne sont pas envoyés à l’application.
- Ne modifie un espace de travail (renommer, épingler, libellés, archiver) que lorsque vous choisissez cette action.
- Les groupes, l’ordre des projets, les couleurs et icônes des en-têtes, les préférences d’affichage et l’ordre manuel des espaces de travail et des épinglés sont enregistrés dans les paramètres du plugin sur l’hôte Paseo et partagés par ses appareils.
- Les filtres et l’état replié sont enregistrés sur chaque appareil.
- Ne contacte aucun service en dehors de Paseo. Les liens des pull requests s’ouvrent dans votre navigateur.
- Lors du choix d’un dossier, affiche les noms des dossiers de l’hôte. Un nouveau dossier n’y est créé que si vous saisissez un nom et appuyez sur Créer le dossier. L’espace de travail n’est créé qu’après confirmation.
