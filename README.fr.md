# Tixplir

Créez en TypeScript des présentations et des jeux narratifs en pixel art qui se jouent tout seuls, avec un quiz en direct sur les téléphones du public.

[Read in English](README.md)

![Un écran de titre dessiné par le code](docs/title.png)

- **Des scènes qui s'enchaînent seules.** Un clic met en pause ; Suivant et Précédent avancent d'une action à la fois.
- **Du pixel art dessiné par le code** : formes éclairées, personnages écrits en texte, lumière tramée, zoom entier.
- **De la musique sans fichier audio**, calculée par Web Audio.
- **Un quiz en direct** : QR code, réponses sur téléphone, la bonne réponse la plus rapide gagne. Les téléphones ne reçoivent jamais la bonne réponse avant la fin.
- **Aucun framework.** Deux petites dépendances : `ws` et `qrcode-generator`.

## Démarrer

Il faut Node.js 22.18 ou plus récent.

```bash
npm install --allow-remote=root https://github.com/KHDEVAM/tixplir/releases/download/v0.1.1/tixplir-0.1.1.tgz
npx tixplir new mon-jeu
cd mon-jeu
npm install
npm run dev
```

`--allow-remote=root` est nécessaire depuis npm 12, car Tixplir vient de GitHub et non du registre npm.

Modifiez ensuite `src/main.ts`. Pour des boutons en français : `createPlayer({ labels: { previous: 'Précédent', next: 'Suivant' }, … })`. Les textes du quiz se changent aussi avec `labels`.

## Commandes

| Action | Souris | Clavier |
|---|---|---|
| Pause ou reprise | clic sur l'image | Espace |
| Une action en avant ou en arrière | Next, Previous | → ←, Page suivante, Page précédente |
| Plein écran | premier clic | F |
| Musique | | M |

Le détail des modules, des scènes et du quiz est dans le [README anglais](README.md).

## Licence

[MIT](LICENSE)
