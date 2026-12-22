# Mettre le serveur en ligne (Render)
1. Crée un compte sur github.com, puis un dépôt PRIVÉ. Ajoute-y les fichiers du jeu et le dossier electron (jamais data.json ni ADMIN.txt).
2. Crée un compte sur render.com : New > Web Service, et choisis ton dépôt.
3. Réglages :
   - Region : Frankfurt
   - Build Command : npm install --omit=dev
   - Start Command : node server.js
   - Environment : ADMIN_USER = admin, ADMIN_PASSWORD = ton mot de passe (12 caractères minimum)
4. Une fois déployé, Render donne une adresse en .onrender.com. Tes amis la saisissent dans le jeu.

## Garder les comptes (offre payante)
En gratuit, data.json est effacé à chaque redémarrage ou mise en veille.
Pour le conserver : offre payante, ajoute un Disk monté sur /var/data et la variable DATA_DIR = /var/data.
