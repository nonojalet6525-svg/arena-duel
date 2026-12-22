# ARENA DUEL v0.4

## Héberger (toi)
1. Installe Node.js LTS.
2. Double-clique sur `DEMARRER.bat` et laisse la fenêtre du serveur ouverte.
   Au premier lancement, le compte admin est écrit dans `ADMIN.txt` (ne le partage pas).

## Faire l'application pour tes amis
`npm install` puis `npm run build:win` : l'installateur `.exe` est dans `dist/`. Envoie-leur seulement ce fichier.

## Connexion des amis
- Même Wi-Fi : ils entrent ton IPv4 locale (commande `ipconfig`). Autorise Node.js dans le pare-feu Windows.
- Par Internet : installez tous Tailscale (ou Radmin VPN), ils entrent ton IP VPN. Évite d'ouvrir le port 3000 sur ta box : le serveur n'a pas de HTTPS.

## Jouer
Lobby > Créer un salon, donne le code à ton ami, il le saisit et clique sur Rejoindre.
Chaque joueur a 3 vies ; plus le % monte, plus on est éjecté loin.
