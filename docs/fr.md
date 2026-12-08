# Elmax

Pilotez vos centrales d'alarme **Elmax** depuis Gladys : armez et désarmez les zones d'alarme (aires), suivez l'état des zones (portes, fenêtres, détecteurs), commandez les sorties et les volets, et lancez les scénarios programmés dans la centrale.

L'intégration passe par le **cloud Elmax** (le même compte que l'application Elmax) et, pour les centrales récentes, peut aussi lire la centrale **en local** sur le réseau de la maison, sans dépendre d'Internet.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **Elmax** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration.

### Compte cloud Elmax

- **E-mail** et **mot de passe** : ceux de l'application Elmax.
- **Identifiant de la centrale** (facultatif) : laissez vide pour utiliser la première centrale en ligne du compte. Si votre compte a plusieurs centrales, le bouton **Tester la connexion** les liste avec leur identifiant.
- **Code PIN de la centrale** : il permet de lire la centrale (valeur d'usine `000000`, utilisée si le champ est vide).
- **Code utilisateur** : le code tapé sur le clavier. Il est envoyé pour armer et désarmer ; il est **obligatoire pour désarmer** depuis Gladys.

### Connexion locale (facultatif)

Les centrales Elmax récentes (API locale v2, par exemple Phantom64 PRO) répondent directement sur le réseau local. Renseignez leur **adresse** (IP), le **port** (443 par défaut) et laissez **HTTPS** activé. La connexion locale utilise le même code PIN.

La centrale présente un certificat auto-signé : il est accepté à la première connexion puis **épinglé** (enregistré dans `/data`). Si la centrale est remplacée ou mise à jour et que son certificat change, l'intégration le signale : cliquez alors sur **Oublier le certificat de la centrale**.

Avec le cloud **et** le local configurés, l'option **Préférer la connexion locale** choisit le canal essayé en premier. Si ce canal échoue, l'intégration bascule sur l'autre : le badge de transport des appareils passe en mode dégradé (point orange) avec la raison.

### Intervalle de rafraîchissement

La centrale est lue toutes les 30 secondes par défaut (10 à 600 s). Après chaque commande, elle est relue au bout de 2 puis 7 secondes pour afficher le nouvel état.

Enregistrez, puis cliquez sur **Tester la connexion** : le message indique la centrale trouvée et le nombre d'éléments.

## Appareils

Les appareils apparaissent dans l'écran de découverte de l'intégration. Seuls les éléments visibles dans l'application Elmax sont proposés.

| Élément Elmax             | Appareil Gladys                                                                                                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Zone d'alarme (aire)      | Interrupteur **Armée** (marche = armement total, arrêt = désarmement), liste **Mode d'armement** (désarmée, partiel P1, P2, P1+P2, total, selon ce que l'aire accepte), sirène **Alarme déclenchée** (lecture seule) |
| Zone (contact, détecteur) | Capteur d'ouverture (ouvert / fermé)                                                                                                                                                                                 |
| Sortie                    | Interrupteur marche / arrêt                                                                                                                                                                                          |
| Volet                     | Ouvrir / fermer / stop, et position (lecture seule)                                                                                                                                                                  |

Une aire qui ne peut pas être armée (une zone ouverte) refuse l'armement avec un message explicite.

## Scènes et tableaux de bord

### Déclencheurs

- **Alarme Elmax déclenchée** : l'alarme d'une aire s'est déclenchée. Filtre : l'aire. Variables : nom de l'aire, nom de la centrale.
- **Zone d'alarme Elmax armée ou désarmée** : une aire change de mode. Filtres : l'aire, le nouveau mode. Variables : nouveau mode, mode précédent, nom de l'aire.
- **Centrale Elmax en ligne ou hors ligne** : la centrale ne répond plus, ou répond de nouveau. Filtre : l'état. Variables : état, connexion (local ou cloud).

Les états (armée, alarme, zone ouverte) sont aussi des fonctionnalités d'appareil : les déclencheurs standard « état d'un appareil » fonctionnent également.

### Actions

- **Armer une zone d'alarme Elmax** : une aire, ou toutes si le champ est vide, dans le mode choisi (total par défaut). Sorties : nombre d'aires, mode.
- **Désarmer une zone d'alarme Elmax** : une aire ou toutes, avec le code utilisateur configuré. Sortie : nombre d'aires.
- **Lancer un scénario Elmax** : par son nom ou son numéro. Sortie : nom du scénario.
- **Lire la centrale Elmax** : lit la centrale maintenant. Sorties : centrale joignable, alarme déclenchée, nombre d'aires armées, nombre de zones ouvertes.

### Widget « Alarme Elmax »

Le widget du tableau de bord affiche le nombre d'aires armées et de zones ouvertes, l'état de chaque aire (alarme en rouge, zone ouverte en orange) et la connexion. Ses boutons : **Tout armer** (avec confirmation), **Désarmer** (le code utilisateur est demandé à chaque fois, il n'est jamais stocké dans le tableau de bord) et les deux premiers scénarios de la centrale.

## Sécurité

Le mot de passe, le code PIN et le code utilisateur ne sont jamais écrits dans les logs. Le code utilisateur n'est envoyé qu'à la centrale (ou au cloud Elmax), dans le corps de la requête.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-elmax/issues).
