# Activité Pratique N°5 : Sécurité des systèmes distribués (OAuth2, OIDC et Keycloak)

## 1. Objectif

Cette activité pratique porte sur la mise en oeuvre de la sécurité dans une architecture distribuée basée sur les protocoles OAuth2 et OpenID Connect (OIDC) avec Keycloak. Elle se compose de deux parties :

- **Partie 1** : Installation, configuration et prise en main de Keycloak 19, gestion des realms, clients, utilisateurs et rôles, ainsi que l'expérimentation des différents flux OAuth2/OIDC et l'analyse des jetons JWT avec Postman.
- **Partie 2** : Sécurisation d'une architecture microservices composée de deux microservices Spring Boot (`inventory-service` et `order-service`) et d'une application cliente Angular (`ecom-app-angular`) intégrés à Keycloak.

---

## 2. Architecture globale

```text
                       +-----------------------------+
                       |      Keycloak 19 (IdP)      |
                       |    http://localhost:8080    |
                       |      Realm: bdcc-realm      |
                       +--------------+--------------+
                                      |
                        OIDC / JWT (RS256, JWK Set)
                                      |
          +---------------------------+---------------------------+
          |                                                       |
          v                                                       v
+-------------------+         Bearer JWT             +-------------------------+
|  ecom-app-angular | -----------------------------> |      order-service      |
|  localhost:4200   |                                |     localhost:8088      |
|  keycloak-angular |                                |  OpenFeign + Interceptor|
+---------+---------+                                +------------+------------+
          |                                                       |
          | Bearer JWT                                 Propagation du Bearer JWT
          | (role ADMIN)                                   via FeignInterceptor
          v                                                       v
+-----------------------------------------------------------------------------+
|                              inventory-service                              |
|                               localhost:8087                                |
|                      Spring Security OAuth2 Resource Server                 |
+-----------------------------------------------------------------------------+
```

---

## 3. Partie 1 : Prise en main de Keycloak 19, OAuth2 et OIDC

### 3.1 Téléchargement et démarrage de Keycloak 19

Deux méthodes permettent de démarrer Keycloak 19 localement :

1. **Distribution officielle Keycloak 19** :
   - Télécharger l'archive `keycloak-19.0.3.zip` depuis le site officiel de Keycloak (`https://www.keycloak.org/downloads`).
   - Extraire l'archive et démarrer Keycloak en mode développement depuis le répertoire `bin` :
     ```bash
     kc.bat start-dev
     ```
     (Sous Linux/macOS : `./kc.sh start-dev`.)
   - Pour démarrer Keycloak 19 en important automatiquement le realm préparé dans ce dépôt :
     ```bash
     kc.bat start-dev --import-realm
     ```
     (après avoir copié `keycloak/bdcc-realm.json` dans `data/import/`).

2. **Via Docker Compose (fourni dans le dépôt)** :
   ```bash
   docker compose up -d
   ```
   Ce fichier démarre `quay.io/keycloak/keycloak:19.0.3` sur le port `8080` avec le compte administrateur `admin` / `admin` et importe automatiquement `keycloak/bdcc-realm.json`.

### 3.2 Création du compte Administrateur

Lors du premier accès à `http://localhost:8080`, créer un compte administrateur initial (par exemple `admin` / `admin`), puis accéder à la **Administration Console**.

### 3.3 Création du Realm

Dans la console d'administration, sélectionner le menu des realms en haut à gauche, cliquer sur **Create Realm** et créer le realm :
- **Realm name** : `bdcc-realm`

### 3.4 Création des Clients à sécuriser

Deux clients OpenID Connect sont configurés dans `bdcc-realm` (définis également dans `keycloak/bdcc-realm.json`) :

| Client ID | Type | Flux activés | Usage |
| :--- | :--- | :--- | :--- |
| `ecom-client-ang` | Public (`Client authentication: OFF`) | Standard Flow (PKCE), Direct Access Grants | Application Angular (`http://localhost:4200/*`) et tests `password` / `refresh_token` |
| `app-bdcc` | Confidentiel (`Client authentication: ON`) | Standard Flow, Direct Access Grants, Service Accounts Roles | Tests Postman avec `client_credentials` (Client ID + Client Secret `bdcc-client-secret-2024`) |

### 3.5 Création des Rôles et des Utilisateurs

Dans la section **Realm roles**, deux rôles sont créés :
- `USER`
- `ADMIN`

Dans la section **Users**, deux utilisateurs sont créés avec un mot de passe non temporaire (`Temporary: OFF`) et associés aux rôles suivants via l'onglet **Role mapping** :

| Username | Email | Prénom / Nom | Mot de passe | Rôles affectés |
| :--- | :--- | :--- | :--- | :--- |
| `user1` | `user1@gmail.com` | Mohamed Alami | `1234` | `USER` |
| `user2` | `user2@gmail.com` | Yassine Bennani | `1234` | `USER`, `ADMIN` |

### 3.6 Tests avec Postman et analyse des jetons JWT

La collection Postman prête à l'emploi est disponible dans `postman/Keycloak-OAuth2-OIDC-Collection.json`.

Endpoint de découverte OIDC :
```text
GET http://localhost:8080/realms/bdcc-realm/.well-known/openid-configuration
```

Endpoint d'émission des jetons :
```text
POST http://localhost:8080/realms/bdcc-realm/protocol/openid-connect/token
Content-Type: application/x-www-form-urlencoded
```

#### a) Authentification par mot de passe (`grant_type=password`)

Paramètres envoyés dans le corps `x-www-form-urlencoded` :
- `grant_type` : `password`
- `client_id` : `ecom-client-ang`
- `username` : `user1` (ou `user2`)
- `password` : `1234`

Keycloak renvoie un objet JSON contenant notamment `access_token`, `expires_in` (300 s par défaut), `refresh_token`, `refresh_expires_in` (1800 s par défaut) et `token_type` (`Bearer`).

#### b) Analyse des contenus de l'Access Token et du Refresh Token

En décodant les deux jetons sur `https://jwt.io` :

1. **Access Token (JWT signé en asymétrique RSA - `RS256`)** :
   - **Header** : `alg: "RS256"`, `typ: "JWT"`, `kid` (identifiant de la clé publique exposée sur `/protocol/openid-connect/certs`).
   - **Payload** :
     - `iss` : `http://localhost:8080/realms/bdcc-realm` (émetteur)
     - `sub` : identifiant unique de l'utilisateur
     - `iat` / `exp` : horodatages d'émission et d'expiration (durée courte, 5 minutes par défaut)
     - `typ` : `Bearer`
     - `azp` : client autorisé (`ecom-client-ang`)
     - `preferred_username`, `given_name`, `family_name`, `email` : informations de profil OIDC
     - `realm_access.roles` : liste des rôles du realm (`["USER"]` pour `user1`, `["USER", "ADMIN"]` pour `user2`)
   - **Signature** : signée par la clé privée de Keycloak ; chaque microservice vérifie la signature localement grâce à la clé publique récupérée via `jwk-set-uri`.

2. **Refresh Token (JWT signé en symétrique HMAC - `HS256`)** :
   - **Header** : `alg: "HS256"`, `typ: "JWT"`.
   - **Payload** : contient `typ: "Refresh"`, `iss`, `sub`, `azp`, `sid` (identifiant de session) et une durée d'expiration plus longue (`1800 s` / 30 minutes par défaut). Il ne contient pas les claims de profil ni les rôles applicatifs.
   - **Rôle** : uniquement présenté au serveur Keycloak pour renouveler un `access_token` expiré sans redemander les identifiants de l'utilisateur.

#### c) Authentification avec le Refresh Token (`grant_type=refresh_token`)

Paramètres `x-www-form-urlencoded` :
- `grant_type` : `refresh_token`
- `client_id` : `ecom-client-ang`
- `refresh_token` : `<valeur du refresh_token obtenu précédemment>`

Keycloak valide la session active et génère une nouvelle paire (`access_token`, `refresh_token`).

#### d) Authentification avec Client ID et Client Secret (`grant_type=client_credentials`)

Utilisé pour l'authentification machine-à-machine (sans utilisateur final), avec le client confidentiel `app-bdcc` (option **Service accounts roles** activée) :
- `grant_type` : `client_credentials`
- `client_id` : `app-bdcc`
- `client_secret` : `bdcc-client-secret-2024`

Keycloak retourne un `access_token` associé au compte de service `service-account-app-bdcc` (sans `refresh_token`).

#### e) Modification des paramètres de durée de vie des tokens

Dans la console Keycloak du realm `bdcc-realm` :
- **Access Token** : `Realm Settings -> Tokens -> Access Token Lifespan` (valeur par défaut : `5 Minutes` / 300 s, modifiable par exemple à `1 Minute` pour observer l'expiration rapide lors des tests Postman).
- **Refresh Token / Session** : `Realm Settings -> Sessions -> SSO Session Idle` (durée d'inactivité du Refresh Token, `30 Minutes` / 1800 s par défaut) et `SSO Session Max` (`10 Hours` par défaut).

---

## 4. Partie 2 : Sécurisation de l'architecture Microservices Spring Boot / Angular

### 4.1 Microservice `inventory-service` (port `8087`)

- **Technologies** : Spring Boot 3.2.2, Spring Data JPA, H2 (`products-db`), Spring Security OAuth2 Resource Server, Lombok.
- **Configuration JWT** (`application.properties`) :
  - `spring.security.oauth2.resourceserver.jwt.issuer-uri=http://localhost:8080/realms/bdcc-realm`
  - `spring.security.oauth2.resourceserver.jwt.jwk-set-uri=http://localhost:8080/realms/bdcc-realm/protocol/openid-connect/certs`
- **Sécurité** :
  - `JwtAuthConverter` extrait les rôles depuis `realm_access.roles` du JWT Keycloak et définit `preferred_username` comme identifiant du principal.
  - `SecurityConfig` configure une politique de session `STATELESS`, le support CORS, l'accès libre à `/h2-console/**` et active `@EnableMethodSecurity(prePostEnabled = true)`.
- **Endpoints exposés** (`ProductRestController`) :
  - `GET /api/products` : protégé par `@PreAuthorize("hasAuthority('ADMIN')")`
  - `GET /api/products/{id}` : protégé par `@PreAuthorize("hasAnyAuthority('USER','ADMIN')")`
  - `GET /api/auth` : retourne l'objet `Authentication` courant pour inspection du contexte de sécurité.

### 4.2 Microservice `order-service` (port `8088`)

- **Technologies** : Spring Boot 3.2.2, Spring Data JPA, H2 (`orders-db`), Spring Security OAuth2 Resource Server, Spring Cloud OpenFeign, Springdoc OpenAPI (`swagger-ui`).
- **Modèle de données** : entités `Order` (`PENDING`, `CONFIRMED`, `CANCELED`, `EXECUTED`) et `ProductItem` (avec référence `@Transient Product`).
- **Communication inter-microservices sécurisée** :
  - `InventoryRestClient` appelle `inventory-service` (`http://localhost:8087`) via OpenFeign.
  - `FeignInterceptor` (implémentant `feign.RequestInterceptor`) récupère le `JwtAuthenticationToken` depuis `SecurityContextHolder` et ajoute automatiquement l'en-tête `Authorization: Bearer <access_token>` aux requêtes Feign sortantes.
- **Endpoints exposés** (`OrdersRestController`) :
  - `GET /api/orders` : protégé par `@PreAuthorize("hasAuthority('USER')")`
  - `GET /api/orders/{id}` : protégé par `@PreAuthorize("hasAuthority('USER')")`, enrichit chaque `ProductItem` avec les données produit récupérées depuis `inventory-service`.
  - Documentation Swagger accessible sur `http://localhost:8088/swagger-ui.html`.

### 4.3 Application Frontend `ecom-app-angular` (port `4200`)

- **Technologies** : Angular 17, `keycloak-angular` 15, `keycloak-js` 23, Bootstrap 5.
- **Initialisation OIDC** (`app.module.ts`) : `APP_INITIALIZER` initialise `KeycloakService` avec le realm `bdcc-realm`, le client `ecom-client-ang`, `onLoad: 'check-sso'` et `src/assets/silent-check-sso.html`. `KeycloakAngularModule` injecte automatiquement le Bearer Token dans les requêtes `HttpClient`.
- **Protection des routes** (`AuthGuard` et `app-routing.module.ts`) :
  - `/products` : rôle `ADMIN` requis (lien affiché dans la barre de navigation uniquement si l'utilisateur possède `ADMIN`).
  - `/customers`, `/orders`, `/order-details/:id` : rôle `USER` requis.

---

## 5. Structure du projet

```text
.
├── docker-compose.yml
├── keycloak/
│   └── bdcc-realm.json
├── postman/
│   └── Keycloak-OAuth2-OIDC-Collection.json
├── inventory-service/
│   ├── pom.xml
│   └── src/
├── order-service/
│   ├── pom.xml
│   └── src/
├── ecom-app-angular/
│   ├── package.json
│   ├── angular.json
│   └── src/
└── README.md
```

---

## 6. Guide d'exécution

### 1. Démarrer Keycloak 19

```bash
docker compose up -d
```
Ou via la distribution Keycloak 19 téléchargée localement (`kc.bat start-dev`).

### 2. Démarrer `inventory-service`

```bash
cd inventory-service
mvn spring-boot:run
```

### 3. Démarrer `order-service`

```bash
cd order-service
mvn spring-boot:run
```

### 4. Démarrer `ecom-app-angular`

```bash
cd ecom-app-angular
npm install
npm start
```

Ouvrir `http://localhost:4200` et tester :
- Connexion avec `user1` / `1234` (rôle `USER`) : accès à `Orders`, `Order Details` (avec propagation JWT vers `inventory-service`) et `Customers` ; le menu `Products` n'est pas affiché.
- Connexion avec `user2` / `1234` (rôles `USER`, `ADMIN`) : accès complet à `Products`, `Orders`, `Order Details` et `Customers`.
