![Banner](https://raw.githubusercontent.com/RaphTHLN/LaDateDuJour/refs/heads/main/lddj.png)

# 📅 LaDateDuJour

Un bot Discord qui envoie chaque jour un message récapitulatif avec les événements historiques, anniversaires, décès notables et fêtes du jour.

> Prérequis : Node.js 24.11 ou plus récent.

## 🎯 Fonctionnalités

- **Événements historiques** : Récupération depuis Wikipedia API (gratuit & illimité)
- **Anniversaires** : 
  - Anniversaires personnalisés (enregistrés par les utilisateurs)
  - Anniversaires de serveur (gestion par admin)
  - Anniversai.env` à la racine avec :
## 🔑 Configuration

### Variables d'environnement (.env)
- `DISCORD_TOKEN` : Token du bot (Developer Portal → Bot → Copy Token)
- `CHANNEL_ID` : Canal par défaut où envoyer les messages quotidiens (rétro-compatibilité)
- `ROLE_ID` : Rôle à mentionner dans les messages (optionnel)
- `DEBUG_MODE` : `1` pour envoi immédiat, `0` pour envoi à minuit
- `LOCAL_AI_ENABLED` : `1` pour activer l'IA locale (Ollama), `0` pour désactiver
- `LOCAL_AI_URL` : URL du serveur Ollama (défaut: http://localhost:11434)
- `LOCAL_AI_MODEL` : Modèle à utiliser (défaut: gemma2)
- `GEMINI_API_KEY` : Clé API Google Gemini utilisée pour les résumés d'actualités
- `GEMINI_MODEL` : Modèle Gemini utilisé pour les résumés (défaut : `gemini-2.5-flash`)
- `AI_TIMEOUT_MS` : Délai maximal d'un appel IA avant nouvelle tentative (défaut : `20000`)

## 🛠️ Commandes disponibles

### Commandes utilisateurs
- `/recherche <sujet>` : Chercher sur Wikipedia
- `/citation` : Obtenir une citation inspirante
- `/archiver` : Archiver le dernier message du calendrier
- `/anniversaire definir` : Ajouter ton anniversaire
- `/anniversaire voir` : Voir ton anniversaire
- `/anniversaire supprimer` : Supprimer ton anniversaire
- `/anniversaire chercher` : Chercher un anniversaire par jour/mois
- `/anniversaire prochains` : Voir les anniversaires des 7 prochains jours sur le serveur

### Commandes administrateur
- `/configurer canal` : Définir le canal d'envoi des messages
- `/configurer role` : Définir le rôle à mentionner
- `/configurer role-anniversaire [role]` : Rôle donné aux membres le jour de leur anniversaire (sans rôle : désactivé)
- `/configurer fuseau <timezone>` : Définir le fuseau IANA utilisé pour l'heure d'envoi (défaut : Europe/Paris)
- `/configurer heure <0-23>` : Heure locale d'envoi du message quotidien (défaut : minuit, préparation l'heure d'avant)
- `/configurer ville [nom]` : Ville de la météo du message quotidien, via Open-Meteo (sans nom : image météo France)
- `/configurer voir` : Afficher la configuration du serveur
- `/configurer sections <section> <afficher>` : Afficher ou masquer une section du message quotidien (événements, naissances, décès, fêtes, actualités, météo…)
- `/configurer activer` : Activer les envois pour ce serveur
- `/configurer desactiver` : Désactiver les envois pour ce serveur

## 🐛 Troubleshooting

### Module @google/generative-ai manquant
```bash
npm install @google/generative-ai
```

### Le bot ne se connecte pas
- Vérifier que le token est valide : 
  ```powershell
  node testlogin.js
  ```
- Vérifier les permissions du bot sur le serveur
- Vérifier les logs d'erreur dans la console

### "Cannot find module 'wikipedia_helper'"
- Assurez-vous que tous les nouveaux fichiers helpers sont présents
- Relancez `npm install`

### Local AI timeout / Ollama ne répond pas
- Vérifiez qu'Ollama est en cours d'exécution: `ollama serve`
- Vérifiez l'URL dans `.env` : `LOCAL_AI_URL=http://localhost:11434`
- Réglez `LOCAL_AI_ENABLED=0` pour désactiver

### Aucun serveur configuré
- Pour une migration depuis v2: exécutez `/configurer canal #canal` sur chaque serveur
- Ou définissez `CHANNEL_ID` dans le `.env` (fallback automatique)

## 🔒 Données et sécurité

- **Isolation par serveur** : les anniversaires et les événements (`/anniversaire`, `/events`) sont propres à chaque serveur. Un serveur ne voit, ne modifie et ne reçoit jamais les données d'un autre. Elles sont supprimées quand le bot quitte le serveur.
- **Année de naissance** : jamais affichée par `/anniversaire chercher` ; elle n'apparaît que dans le message quotidien (âge) si l'utilisateur l'a renseignée.
- **Mentions** : le bot ne mentionne jamais `@everyone` / `@here`. Seuls les utilisateurs (anniversaires) et le rôle configuré peuvent être mentionnés dans le message quotidien.
- **Actualités** : les articles sont traités comme des données non fiables (liens, mentions et invitations retirés avant et après le passage dans l'IA).
- **Permissions des fichiers** : au démarrage, `.env`, `config.json` et `data/` sont restreints au seul propriétaire (`600` / `700`).

### Migration depuis une version antérieure

Les anniversaires enregistrés avant l'isolation par serveur n'ont pas de serveur connu : ils sont conservés sous l'identifiant `legacy` et ne s'affichent nulle part. Pour les rattacher à un serveur (remplace `ID_DU_SERVEUR`) :

```sql
-- sqlite3 data/database.db
UPDATE anniversaires SET guild_id = 'ID_DU_SERVEUR' WHERE guild_id = 'legacy';
```

Les anciens événements du serveur (sans `guild_id`) ne sont plus affichés ; ils peuvent être rattachés de la même façon avec `UPDATE server_events SET guild_id = 'ID_DU_SERVEUR' WHERE guild_id IS NULL;`.

## 📝 Contribuer

Les contributions sont bienvenues ! N'hésite pas à ouvrir des issues ou des pull requests.

## 📄 Licence

Ce projet est sous licence MIT.

## 👨‍💻 Auteur

**RaphTHLN, Christianf67, Albadev**

---

**Besoin d'aide ?** Ouvre une [issue](https://github.com/RaphTHLN/LaDateDuJour/issues) sur le repo.
