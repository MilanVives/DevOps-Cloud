---
marp: true
theme: gaia
paginate: true
header: 'Les 9 – CI/CD'
footer: 'DevOps & Cloud Infrastructure'
---

<!-- _class: lead -->

# Les 9 — CI/CD

Van `git push` naar een nieuwe versie in je cluster

Notities: [github-actions.md](github-actions.md) · [ga-with-ghcr.md](ga-with-ghcr.md) · Projectpipeline: [project-pipeline/](project-pipeline/)

---

## Agenda

<style scoped>section { font-size: 28px; }</style>

1. Waarom CI/CD?
2. GitHub Actions: de basis
3. Secrets en variables
4. Images bouwen en pushen
5. GitHub Container Registry (GHCR)
6. Tags en caching
7. Deployen naar Kubernetes
8. **De pipeline voor je project** (advanced)
9. **Zuinig met minuten**: de flow sturen
10. Fouten zoeken en verder

---

<!-- _class: lead -->

## 1. Waarom CI/CD?

---

## Een release, met de hand

<style scoped>section { font-size: 28px; }</style>

```bash
docker build -t dimilan/backend:latest ./backend
docker push dimilan/backend:latest
kubectl config use-context mijn-cluster
helm upgrade app ./helm/app -n prod -f helm/app/values-prod.yaml
kubectl rollout restart deployment/backend -n prod   # anders niets nieuws...
```

- Werkt op **jouw** laptop, met **jouw** credentials
- Vergeet één stap, of build op een Mac M → `exec format error` in de cluster
- Niemand weet welke code er nu in productie draait

---

## CI en CD

<style scoped>table { font-size: 25px; }</style>

| | Wat | Bij elke push |
|---|---|---|
| **Continuous Integration** | code samenvoegen, bouwen en testen | build + tests: faalt het, dan zie je dat meteen |
| **Continuous Delivery** | elke versie *kan* live | image staat klaar, deploy met één klik |
| **Continuous Deployment** | elke versie *gaat* live | geen mens tussen push en productie |

Voor de eindopdracht: **push naar `main` → build + push + deploy**, zonder manuele stap

---

## Het plaatje van vandaag

![w:1150](images/9-pipeline.png)

Alles wat je nu met de hand doet, gebeurt op een **runner**: een verse VM van GitHub, per job

---

<!-- _class: lead -->

## 2. GitHub Actions: de basis

---

## Waar staat het?

<style scoped>section { font-size: 28px; }</style>

```
mijn-repo/
└── .github/
    └── workflows/
        ├── deploy.yml      ← elk .yml-bestand is een workflow
        └── tests.yml
```

- In git, naast je code: wijzigingen aan de pipeline zijn gewone commits
- Resultaat in het tabblad **Actions** van je repository
- Groen vinkje of rood kruis bij elke commit

---

## De begrippen

<style scoped>table { font-size: 25px; }</style>

| Begrip | Wat | Voorbeeld |
|---|---|---|
| **workflow** | één YAML-bestand | `deploy.yml` |
| **event** | wat de workflow start | `push`, `pull_request` |
| **job** | groep stappen op **één runner** | `build`, `deploy` |
| **step** | één commando of één action | `run: npm test` |
| **action** | herbruikbare stap uit de Marketplace | `actions/checkout@v7` |
| **runner** | de machine die een job uitvoert | `ubuntu-latest` |

---

## Een eerste workflow

<style scoped>pre { font-size: 0.72em; }</style>

```yaml
name: Hallo

on:
  push:
    branches: [main]

jobs:
  hallo:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v7          # je code op de runner zetten
      - run: echo "Commit ${{ github.sha }} door ${{ github.actor }}"
      - run: ls -la
```

Zonder `checkout` is de runner **leeg**: geen Dockerfile, geen chart

---

## Triggers: `on:`

<style scoped>pre { font-size: 0.72em; }</style>

```yaml
on:
  push:
    branches: [main]
    paths:                    # enkel als hier iets wijzigt
      - "backend/**"
      - "helm/**"
  pull_request:               # build + test bij elke PR, niet deployen
    branches: [main]
  workflow_dispatch:          # knop "Run workflow" in de UI
  schedule:
    - cron: "0 3 * * 1"       # elke maandag om 3:00 (UTC)
```

Een paths-filter (`paths:` of `paths-ignore:`) is **verplicht** in de eindopdracht: een README aanpassen mag geen deploy starten

---

## Jobs: parallel of na elkaar

<style scoped>pre { font-size: 0.75em; }</style>

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    steps: [...]
  build:
    needs: test              # wacht op test, en stopt als test faalt
    runs-on: ubuntu-latest
    steps: [...]
  deploy:
    needs: build
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps: [...]
```

Zonder `needs` lopen jobs **parallel**. Elke job = een **nieuwe** VM: bestanden gaan niet mee

---

## Actions-minuten zijn gedeeld

<style scoped>section { font-size: 27px; }</style>

Private repos in de organisatie: één pot minuten voor **alle** studenten

| Maatregel | Hoe |
|---|---|
| enkel starten als het nodig is | `branches: [main]` + `paths:` |
| hangende jobs stoppen | `timeout-minutes:` op **elke** job |
| niet alles opnieuw bouwen | `cache-from` / `cache-to: type=gha` |
| geen dubbele deploys | `concurrency:` |

Een job die blijft hangen: standaard **6 uur** minuten weg. Meer in sectie 9

---

<!-- _class: lead -->

## 3. Secrets en variables

---

## Drie soorten waarden

<style scoped>table { font-size: 24px; }</style>

| | Zichtbaar? | Gebruik | Voorbeeld |
|---|---|---|---|
| **secret** | nee, `***` in de logs | `${{ secrets.NAAM }}` | `KUBECONFIG`, `DOCKERHUB_TOKEN` |
| **variable** | ja | `${{ vars.NAAM }}` | `APP_URL`, `DOCKERHUB_USER` |
| **`GITHUB_TOKEN`** | nee | `${{ secrets.GITHUB_TOKEN }}` | automatisch, per run, verloopt na de job |

Instellen: **Settings → Secrets and variables → Actions**
Of per **environment** (test, production): zie verder

---

## Secrets veilig gebruiken

<style scoped>pre { font-size: 0.75em; }</style>

```yaml
      # Goed: via env, het script leest een gewone variabele
      - name: Kubeconfig
        env:
          KUBECONFIG_DATA: ${{ secrets.KUBECONFIG }}
        run: |
          mkdir -p ~/.kube
          echo "$KUBECONFIG_DATA" > ~/.kube/config
          chmod 600 ~/.kube/config
```

- **Nooit** in YAML, values-bestanden of code: `gitleaks` vindt ze, ook in oude commits
- Niet `echo`'en, niet `cat`'en: maskering is geen garantie
- Workflows van **forks** krijgen geen secrets

---

## Handige contexten

<style scoped>table { font-size: 24px; }</style>

| Expressie | Waarde |
|---|---|
| `${{ github.sha }}` | `3f9c2a1e...` volledige commit-hash |
| `${{ github.repository }}` | `VivesMDima/final-jan` |
| `${{ github.repository_owner }}` | `VivesMDima` |
| `${{ github.actor }}` | wie de run startte |
| `${{ github.ref_name }}` | `main` |
| `$GITHUB_SHA`, `$GITHUB_REPOSITORY` | dezelfde waarden als shellvariabele in `run:` |

---

<!-- _class: lead -->

## 4. Images bouwen en pushen

---

## Vier actions van Docker

<style scoped>table { font-size: 25px; }</style>

| Action | Doet |
|---|---|
| `docker/setup-buildx-action@v4` | BuildKit klaarzetten (cache, multi-platform) |
| `docker/login-action@v4` | inloggen op een registry |
| `docker/metadata-action@v6` | tags en labels berekenen |
| `docker/build-push-action@v7` | `docker build` + `docker push` in één stap |

Dezelfde vier, of je nu pusht naar Docker Hub of GHCR: enkel de login verschilt

---

## Docker Hub (wat je al kent)

<style scoped>pre { font-size: 0.72em; }</style>

```yaml
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          username: ${{ vars.DOCKERHUB_USER }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}   # access token, geen wachtwoord
      - uses: docker/build-push-action@v7
        with:
          context: ./backend
          push: true
          tags: ${{ vars.DOCKERHUB_USER }}/backend:${{ github.sha }}
```

Nadeel: **nog een account**, nog een token om te beheren, en pull-limieten

---

<!-- _class: lead -->

## 5. GitHub Container Registry (GHCR)

---

## Wat is GHCR?

<style scoped>table { font-size: 24px; }</style>

De registry van GitHub, op **`ghcr.io`**, naast je code

| | Docker Hub | GHCR |
|---|---|---|
| account | apart | je GitHub-account |
| login vanuit Actions | token als secret | **`GITHUB_TOKEN`**, niets in te stellen |
| zichtbaarheid | standaard public | standaard **private** (volgt de repo) |
| rechten | per Docker Hub-repo | erft van de **GitHub-repository** |
| te vinden | hub.docker.com | tab **Packages** van je profiel/organisatie |

---

## Naamgeving

<style scoped>section { font-size: 28px; }</style>

```
ghcr.io / <owner> / <naam> : <tag>

ghcr.io/milanvives/containerizedapp:latest
ghcr.io/vivesmdima/final-jan/backend:3f9c2a1e...
```

- `<owner>` = je username of de organisatie
- `<naam>` mag een pad zijn: `repo/backend`, `repo/frontend`
- **Alles in kleine letters**. `VivesMDima` → `vivesmdima`
  Anders: `repository name must be lowercase`

---

## Lokaal: inloggen met een PAT

<style scoped>section { font-size: 27px; }</style>

GitHub → Settings → Developer settings → **Personal access tokens (classic)**
Scopes: `write:packages` (pushen) of enkel `read:packages` (pullen)

```bash
echo "$GHCR_PAT" | docker login ghcr.io -u <username> --password-stdin

docker build -t ghcr.io/<username>/containerizedapp:v1 .
docker push ghcr.io/<username>/containerizedapp:v1
```

GHCR werkt (nog) niet met **fine-grained** tokens: kies *classic*

---

## In Actions: geen PAT nodig

<style scoped>section { font-size: 27px; } pre { font-size: 0.66em; }</style>

```yaml
permissions:            # wat GITHUB_TOKEN mag in deze workflow
  contents: read
  packages: write

jobs:
  build-and-push:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}
```

`secrets.GITHUB_TOKEN` maak je **niet** zelf aan: GitHub zet hem automatisch klaar bij elke job
Vergeet je `packages: write`: `denied: permission_denied: write_package`

---

## Tags en push

<style scoped>pre { font-size: 0.72em; }</style>

```yaml
      - id: meta
        uses: docker/metadata-action@v6
        with:
          images: ghcr.io/${{ github.repository }}   # zet zelf om naar kleine letters
          tags: |
            type=sha
            type=raw,value=latest,enable={{is_default_branch}}

      - uses: docker/build-push-action@v7
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
```

Volledig: [containerizedapp/publish-image.yml](containerizedapp/publish-image.yml)

---

## Demo: containerizedapp

<style scoped>section { font-size: 28px; }</style>

1. Nieuwe repo met `Dockerfile` + `script.sh` uit [containerizedapp/](containerizedapp/)
2. `publish-image.yml` → `.github/workflows/`
3. `git push` → tab **Actions**
4. Tab **Packages**: `containerizedapp` met tags `latest` en `sha-…`
5. Testen:

```bash
docker run --rm ghcr.io/<username>/containerizedapp:latest
```

Private? Dan eerst `docker login ghcr.io` (of: Package settings → Change visibility)

---

<!-- _class: lead -->

## 6. Tags en caching

---

## Waarom niet gewoon `:latest`?

<style scoped>section { font-size: 27px; }</style>

```bash
helm upgrade app ./helm/app --set images.backend=ghcr.io/.../backend:latest
# Release "app" has been upgraded.   ... maar er draait nog de oude code
```

- Zelfde tag = zelfde Pod-spec → Kubernetes ziet **geen wijziging**, geen rollout
- Welke code draait er? `latest` zegt niets
- Terug naar de vorige versie? Die heeft geen naam meer

**Deploy altijd met de commit-hash**: `backend:3f9c2a1e…`
`latest` mag extra, als gemak voor mensen

---

## Waarom een build-cache?

<style scoped>section { font-size: 26px; } pre { font-size: 0.75em; }</style>

Lokaal onthoudt Docker de **lagen**: wijzig je enkel code, dan is `npm ci` meteen klaar
Een GitHub-runner is elke job een **lege VM**: geen lagen van de vorige run → alles opnieuw

```dockerfile
FROM node:24-alpine
COPY package*.json ./
RUN npm ci          # traag, maar wijzigt enkel als package.json wijzigt
COPY . .            # wijzigt bij bijna elke push
```

Met een cache: enkel `COPY . .` en wat erna komt wordt opnieuw gebouwd
**2 min → 30 à 50 s** per build. Werkt alleen als `package.json` **vóór** de rest gekopieerd wordt (les 2!)

---

## `cache-from` en `cache-to`

<style scoped>section { font-size: 25px; } pre { font-size: 0.72em; } table { font-size: 22px; }</style>

```yaml
      - uses: docker/build-push-action@v7
        with:
          context: ./backend
          cache-from: type=gha,scope=backend            # vóór de build: lagen ophalen
          cache-to: type=gha,scope=backend,mode=max     # na de build: lagen bewaren
```

| Optie | Betekenis |
|---|---|
| `type=gha` | lagen bewaren in de **cache van GitHub Actions**: blijft bestaan tussen runs |
| `mode=max` | ook lagen van tussenstages (multi-stage); standaard `min` enkel de eindimage |
| `scope=backend` | naam van de cache: **verplicht** bij meerdere images, anders overschrijven ze elkaar |

Grenzen: **10 GB** per repo, 7 dagen niet gebruikt = weg. Eigen runner? Die houdt zijn lokale Docker-cache al

---

## Architectuur: amd64 vs arm64

<style scoped>section { font-size: 28px; }</style>

- Je Mac M bouwt standaard **arm64**-images
- Cloud nodes zijn meestal **amd64**
- Resultaat in de cluster: `exec format error`, pod in `CrashLoopBackOff`

Oplossingen:

- Bouw in CI: `ubuntu-latest` is amd64
- Of expliciet: `platforms: linux/amd64,linux/arm64` (trager: emulatie)

---

<!-- _class: lead -->

## 7. Deployen naar Kubernetes

---

## Drie keer inloggen

![w:1050](images/9-auth.png)

<style scoped>table { font-size: 24px; }</style>

| Wie → waar | Met |
|---|---|
| runner → GHCR (push) | `GITHUB_TOKEN` + `permissions: packages: write` |
| runner → cluster | secret **`KUBECONFIG`** |
| cluster → GHCR (pull) | **imagePullSecret** met een PAT `read:packages` |

---

## Runner → cluster: de kubeconfig

<style scoped>section { font-size: 27px; }</style>

- Je cloudprovider geeft een kubeconfig (LKE, DOKS, AKS, …)
- Plak de **volledige inhoud** als secret `KUBECONFIG`
- In de job: wegschrijven naar `~/.kube/config` (zie slide secrets)
- `kubectl` staat al op `ubuntu-latest`, Helm installeer je:

```yaml
      - uses: azure/setup-helm@v5
        with:
          version: v4.3.2       # vastzetten: geen verrassingen bij een nieuwe release
```

Die kubeconfig is meestal **cluster-admin**: wie hem heeft, heeft alles

---

## Cluster → GHCR: imagePullSecret

<style scoped>section { font-size: 26px; } pre { font-size: 0.75em; }</style>

Private image → zonder login: `ImagePullBackOff`

```bash
kubectl create secret docker-registry ghcr-pull -n prod \
  --docker-server=ghcr.io \
  --docker-username=<username> \
  --docker-password=<PAT-read:packages>
```

```yaml
# in je Deployment-template, onder spec.template.spec
      imagePullSecrets:
        - name: ghcr-pull
```

Eenmalig **per namespace**, net als je database-Secret

---

## Deployen met Helm

<style scoped>section { font-size: 24px; } pre { font-size: 0.68em; } table { font-size: 21px; }</style>

```bash
helm upgrade --install app ./helm/app \
  --namespace test --create-namespace \
  -f helm/app/values-test.yaml \
  --set images.backend=ghcr.io/vivesmdima/final-jan/backend:$GITHUB_SHA \
  --set images.frontend=ghcr.io/vivesmdima/final-jan/frontend:$GITHUB_SHA \
  --wait --timeout 5m --rollback-on-failure
```

| Optie | Waarom |
|---|---|
| `upgrade --install` | werkt bij de eerste én elke volgende keer |
| `--set images.…` | enkel de tag komt uit de pipeline, de rest uit git |
| `--wait --timeout 5m` | job faalt als de pods niet *ready* worden |
| `--rollback-on-failure` | terug naar vorige revision (Helm 3: `--atomic`) |

---

## Environments: test en production

<style scoped>section { font-size: 27px; } pre { font-size: 0.78em; }</style>

**Settings → Environments**: eigen secrets en variables per omgeving

```yaml
  deploy-prod:
    environment:
      name: production
      url: ${{ vars.APP_URL }}     # klikbare link in de run
```

- `secrets.KUBECONFIG` en `vars.APP_URL` hebben **per environment** een andere waarde
- Overzicht van wat waar draait: tab **Deployments**
- Optioneel: *required reviewers* = iemand moet op "Approve" klikken (niet voor de opdracht)

---

<!-- _class: lead -->

## 8. De pipeline voor je project

advanced · [project-pipeline/deploy.yml](project-pipeline/deploy.yml)

---

## Wat we bouwen

![w:1150](images/9-project.png)

- Frontend en backend **parallel** bouwen (matrix)
- Eerst **test**, en alleen als dat werkt **prod**
- Faalt één stap: rood kruis, de rest gaat niet door

---

## Kop van de workflow

<style scoped>pre { font-size: 0.68em; }</style>

```yaml
name: Build en deploy

on:
  push:
    branches: [main]
    paths: ["frontend/**", "backend/**", "helm/**", ".github/workflows/deploy.yml"]
  workflow_dispatch:

# concurrency staat per job: builds annuleren, deploys wachten (sectie 9)

permissions:
  contents: read
  packages: write

env:
  HELM_VERSION: v4.3.2
  RELEASE: app
  CHART: ./helm/app
```

---

## Job 1: build (matrix)

<style scoped>pre { font-size: 0.57em; }</style>

```yaml
  build:
    name: Build ${{ matrix.service }}
    runs-on: ubuntu-latest
    timeout-minutes: 15
    concurrency: { group: "build-${{ github.ref }}-${{ matrix.service }}", cancel-in-progress: true }
    strategy:
      matrix:
        service: [frontend, backend]      # twee jobs, parallel
    steps:
      - uses: actions/checkout@v7
      - name: Imagenaam bepalen           # ,, = kleine letters (bash)
        run: echo "IMAGE=ghcr.io/${GITHUB_REPOSITORY,,}/${{ matrix.service }}" >> "$GITHUB_ENV"
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with: { registry: ghcr.io, username: "${{ github.actor }}", password: "${{ secrets.GITHUB_TOKEN }}" }
      - uses: docker/build-push-action@v7
        with:
          context: ./${{ matrix.service }}
          push: true
          tags: |
            ${{ env.IMAGE }}:${{ github.sha }}
            ${{ env.IMAGE }}:latest
          cache-from: type=gha,scope=${{ matrix.service }}
          cache-to: type=gha,scope=${{ matrix.service }},mode=max
```

---

## Job 2: deploy-test

<style scoped>pre { font-size: 0.55em; }</style>

```yaml
  deploy-test:
    needs: build
    runs-on: ubuntu-latest
    timeout-minutes: 10
    concurrency: { group: deploy-test, cancel-in-progress: false }
    environment: { name: test, url: "${{ vars.APP_URL }}" }
    steps:
      - uses: actions/checkout@v7
      - uses: azure/setup-helm@v5
        with: { version: "${{ env.HELM_VERSION }}" }
      - name: Kubeconfig
        env: { KUBECONFIG_DATA: "${{ secrets.KUBECONFIG }}" }
        run: |
          mkdir -p ~/.kube && echo "$KUBECONFIG_DATA" > ~/.kube/config && chmod 600 ~/.kube/config
      - name: Helm upgrade (test)
        run: |
          IMAGE=ghcr.io/${GITHUB_REPOSITORY,,}
          helm upgrade --install "$RELEASE" "$CHART" -n test --create-namespace \
            -f "$CHART/values-test.yaml" \
            --set images.frontend="$IMAGE/frontend:$GITHUB_SHA" \
            --set images.backend="$IMAGE/backend:$GITHUB_SHA" \
            --wait --timeout 5m --rollback-on-failure
      - name: Smoke test
        run: curl -fsS --retry 5 --retry-delay 5 --retry-all-errors "${{ vars.APP_URL }}/nodeinfo"
```

---

## Job 3: deploy-prod

<style scoped>section { font-size: 27px; }</style>

Dezelfde stappen, met drie verschillen:

| | test | prod |
|---|---|---|
| `needs` | `build` | **`deploy-test`** |
| `environment` | `test` | `production` |
| namespace + values | `-n test -f values-test.yaml` | `-n prod -f values-prod.yaml` |

Dezelfde **image** (zelfde sha) gaat naar test en prod: wat je test, is wat live gaat

---

## Eenmalig instellen

<style scoped>section { font-size: 26px; }</style>

1. Environments `test` en `production`, elk met
   secret **`KUBECONFIG`** en variable **`APP_URL`**
2. PAT (classic) `read:packages` → Secret **`ghcr-pull`** in `test` én `prod`
3. `imagePullSecrets` in je Deployment-templates
4. Database-Secret in `test` en `prod` (zoals in les 7)
5. `images.frontend` / `images.backend` in je `values.yaml`, of pas de `--set` aan

Stappen en commando's: [project-pipeline/README.md](project-pipeline/README.md)

---

## Wat de automatische controle zoekt (F-R5)

<style scoped>table { font-size: 25px; }</style>

| Eis | In de pipeline |
|---|---|
| trigger op `main` | `on.push.branches: [main]` |
| `paths`-filter | `paths: [...]` of `paths-ignore: [...]` |
| `timeout-minutes` op **elke** job | 15 / 10 / 10 |
| een image-build | `docker/build-push-action` |
| `helm upgrade --install` | in beide deploy-jobs |

En bij de verdediging: **leg elke regel uit**. Kopiëren zonder begrijpen valt op

---

## Demo: een wijziging live zetten

<style scoped>section { font-size: 27px; }</style>

```bash
# wijzig iets zichtbaars in backend/ of frontend/
git commit -am "Nieuwe titel" && git push

# tab Actions: build (2x) → deploy-test → deploy-prod
helm history app -n prod
kubectl get deploy -n prod -o wide        # kolom IMAGES: ...:<sha>
kubectl rollout status deploy/backend -n prod
```

Terug naar de vorige versie:

```bash
helm rollback app -n prod                 # of: git revert + push (beter: git blijft de waarheid)
```

---

<!-- _class: lead -->

## 9. Zuinig met minuten

de flow van je pipeline sturen

---

## Waarom zuinig?

<style scoped>section { font-size: 28px; }</style>

- Minuten in private repos zijn **beperkt**: per maand een vast aantal voor de hele organisatie
- In onze organisatie: **één pot voor alle studenten**. Op = alle pipelines staan stil tot volgende maand
- In een bedrijf: minuten = **geld**, per job, per push, per ontwikkelaar
- Een snelle pipeline is ook een **betere** pipeline: sneller feedback, sneller live

Zuinig zijn is geen besparing achteraf: het is een **ontwerpkeuze** van je pipeline

---

## Hoe GitHub minuten telt

<style scoped>section { font-size: 27px; } table { font-size: 24px; }</style>

- Per **job**, elke job **naar boven afgerond** op een hele minuut
- Wachten in de wachtrij telt niet, wachten **in** een job wel (`--wait`, `sleep`)
- Matrix met 2 waarden = 2 jobs = 2 keer afronden

| Runner | Factor |
|---|---|
| `ubuntu-*` | 1× |
| `windows-*` | 2× |
| `macos-*` | **10×** |

Vier jobs van 10 seconden = **4 minuten**. Eén job van 40 seconden = **1 minuut**

---

## Wat kost één push?

<style scoped>section { font-size: 25px; } table { font-size: 22px; }</style>

| Job | Kwistig | | Zuinig | |
|---|---|---|---|---|
| prepare, validate (aparte jobs) | 2 × 15 s | 2 min | steps in de build-job | 0 |
| tests frontend + backend | 2 × 1m30 | 4 min | in dezelfde job als de build | 0 |
| build (amd64 + arm64, QEMU) | 2 × 2m30 | 6 min | amd64, met cache: 2 × 50 s | 2 min |
| scan (aparte jobs) | 2 × 30 s | 2 min | step na de build | 0 |
| deploy (`--timeout 10m` + `rollout status`) | 3 min | 3 min | test + prod, `--wait --timeout 3m` | 2 min |
| **per push** | | **17 min** | | **4 min** |

En de kwistige versie loopt vaak **twee keer** per wijziging: push naar een `test`-branch, daarna opnieuw bij de merge naar `main`

---

## De grootste verspillers

<style scoped>table { font-size: 22px; }</style>

| Patroon | Waarom duur | Oplossing |
|---|---|---|
| multi-arch build met QEMU | arm64 wordt **geëmuleerd**: 2-5× trager | enkel `linux/amd64` |
| zelfde code 2-3× bouwen | PR, `test`-branch, `main` | **één keer bouwen**, image promoveren |
| elke push start alles | README, docs, tickets | `paths:`, `[skip ci]` |
| 5 pushes na elkaar | 5 volledige runs | `concurrency` + `cancel-in-progress` |
| veel kleine jobs | elke job afgerond | jobs samenvoegen |
| deploy wacht lang | `--wait --timeout 10m` + extra `rollout status` | één keer wachten, korte timeout |
| job hangt | standaard 6 uur | `timeout-minutes` |
| `schedule:` elke 5 min | 288 runs per dag | niet doen |

---

## 1. Niet starten

<style scoped>pre { font-size: 0.7em; }</style>

```yaml
on:
  push:
    branches: [main]                 # niet op elke feature-branch
    paths:                           # enkel als er iets wijzigt dat telt
      - "frontend/**"
      - "backend/**"
      - "helm/**"
    # paths-ignore: ["**.md", "docs/**"]   # of omgekeerd: alles behalve dit
```

`paths` en `paths-ignore` samen op één event mag **niet**: kies er één

Commit-boodschap met **`[skip ci]`** → geen enkele workflow start voor die push

```bash
git commit -m "Typo in analysedossier [skip ci]"
```

---

## 1b. Pull requests: geen drafts

<style scoped>pre { font-size: 0.72em; }</style>

```yaml
on:
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review]

jobs:
  tests:
    if: github.event.pull_request.draft == false
    runs-on: ubuntu-latest
    timeout-minutes: 10
```

- Werk je nog aan een PR? Open hem als **draft**: geen runs
- Klaar? "Ready for review" → de tests lopen één keer

---

## 2. Overbodige runs annuleren

<style scoped>section { font-size: 26px; } pre { font-size: 0.75em; }</style>

```yaml
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true
```

```
10:00  push A  → run A start
10:01  push B  → run A GEANNULEERD, run B start
10:02  push C  → run B GEANNULEERD, run C start      → enkel C kost volledig
```

- `group`: runs met dezelfde naam delen één "slot"
- `github.ref` in de naam: een push op `main` annuleert geen run op een andere branch
- Een geannuleerde job telt enkel de minuten tot hij stopte

---

## Maar nooit midden in een deploy

<style scoped>section { font-size: 26px; }</style>

Een geannuleerde `helm upgrade` laat de release achter als **`pending-upgrade`**:

```
Error: UPGRADE FAILED: another operation (install/upgrade/rollback) is in progress
```

Dus: **builds annuleren, deploys laten wachten**

| Job | `cancel-in-progress` | Gevolg |
|---|---|---|
| build | `true` | oude build stopt meteen |
| deploy | `false` | wacht; staan er meerdere klaar, dan blijft **enkel de nieuwste** over |

Toch vast? `helm history app -n test` en `helm rollback app -n test`

---

## De wachtrij: één bezig, één wachtend

<style scoped>section { font-size: 25px; } pre { font-size: 0.72em; }</style>

Per `group` laat GitHub **max. één run lopen en één run wachten**. Een nieuwere wachtende vervangt de oudere

```
deploy-test, cancel-in-progress: false

10:00  run A  deploy start                   [bezig: A]  [wacht: -]
10:01  run B  klaar met build, wil deployen  [bezig: A]  [wacht: B]
10:02  run C  klaar met build, wil deployen  [bezig: A]  [wacht: C]   ← B geannuleerd
10:03  run A  klaar                          [bezig: C]  [wacht: -]   ← C deployt, B nooit
```

- A wordt **nooit** onderbroken, en daarna gaat meteen de **nieuwste** versie live
- B overslaan is geen verlies: C bevat de code van B al
- Een `group` geldt per **repository**: je blokkeert nooit de pipeline van iemand anders

---

## Concurrency per job

<style scoped>pre { font-size: 0.66em; }</style>

```yaml
jobs:
  build:
    concurrency:
      group: build-${{ github.ref }}-${{ matrix.service }}
      cancel-in-progress: true          # nieuwe push: oude build weg
    strategy:
      matrix:
        service: [frontend, backend]
    ...

  deploy-test:
    needs: build
    concurrency:
      group: deploy-test
      cancel-in-progress: false         # nooit helm onderbreken
    ...
```

Staat zo in [project-pipeline/deploy.yml](project-pipeline/deploy.yml)

---

## 3. Snel falen

<style scoped>section { font-size: 26px; } pre { font-size: 0.75em; }</style>

```yaml
jobs:
  build:
    timeout-minutes: 15        # een normale build duurt 2 min: 15 is ruim
    strategy:
      fail-fast: true          # standaard: faalt frontend, dan stopt backend ook
```

- `timeout-minutes` op **elke** job: zet hem op ~3× de normale duur
- Goedkope controles **eerst**: lint, `helm lint`, unit tests → pas daarna bouwen (`needs:`)
- `helm upgrade --wait --timeout 3m`: een kapotte deploy faalt na 3 min, niet na 10
- Niet dubbel wachten: `--wait` wacht al op de rollout, `kubectl rollout status` erna is overbodig

---

## 4. Eén keer bouwen, dan promoveren

<style scoped>section { font-size: 26px; }</style>

**Fout**: push naar `test` bouwt image, merge naar `main` bouwt **dezelfde code opnieuw**

**Beter**: bouw één keer met tag = commit-hash, en deploy die image overal

```
push main → build :3f9c2a1 → deploy test (:3f9c2a1) → deploy prod (:3f9c2a1)
```

- Wat je getest hebt, is **bit voor bit** wat live gaat
- De tweede omgeving kost enkel een `helm upgrade` (< 1 min)
- Werk je toch met een `test`-branch? Merge dan met **fast-forward**: zelfde commit = zelfde tag, en sla de build over als de image al bestaat

---

## 5. Multi-arch: enkel als het moet

<style scoped>section { font-size: 26px; } pre { font-size: 0.75em; }</style>

```yaml
      - uses: docker/setup-qemu-action@v4          # ← emulatie: weg ermee
      - uses: docker/build-push-action@v7
        with:
          platforms: linux/amd64,linux/arm64       # ← dubbel werk, arm64 geëmuleerd
```

- Je cluster draait op **amd64**: één platform volstaat
- arm64 onder QEMU: een `npm ci` of Maven-build is **2 tot 5 keer** trager
- Lokaal testen op een Mac M? `docker build --platform linux/amd64` of draai de amd64-image (Docker Desktop emuleert)
- Echt arm64 nodig? Gebruik een native runner `ubuntu-24.04-arm`, geen QEMU

---

## 6. Caches en minder jobs

<style scoped>section { font-size: 26px; } table { font-size: 22px; }</style>

| Wat | Hoe |
|---|---|
| Docker-lagen | `cache-from/cache-to: type=gha,scope=<service>` |
| npm / Maven buiten Docker | `actions/setup-node` met `cache: npm`, `actions/setup-java` met `cache: maven` |
| minder jobs | `validate` + `prepare` + `scan` als **steps** in één job i.p.v. drie jobs |
| enkel bouwen wat wijzigde | job `changes` met `dorny/paths-filter`, daarna `if:` |

Elke job start een **nieuwe VM**: checkout, setup, login. Drie mini-jobs = drie keer die overhead + drie keer afronden

---

## 7. Eerst lokaal, dan pushen

<style scoped>section { font-size: 26px; } pre { font-size: 0.75em; }</style>

Elke "fix typo in workflow"-push kost een volledige run. Test vooraf:

```bash
actionlint                                   # YAML en expressies van je workflows
docker build -t test ./backend               # bouwt het?
helm lint helm/app -f helm/app/values-prod.yaml
helm template app helm/app -f helm/app/values-prod.yaml | kubeconform -strict
helm upgrade --install app helm/app -n test --dry-run=server   # tegen je echte cluster
act push                                     # workflow lokaal draaien in Docker (nektos/act)
```

Groen lokaal → **één** push

---

## 8. Een eigen runner: gratis minuten

<style scoped>section { font-size: 27px; } table { font-size: 23px; }</style>

Een **self-hosted runner** = het programma van GitHub op **jouw** machine. Jobs lopen daar, niet op een VM van GitHub

| | GitHub-hosted | Self-hosted |
|---|---|---|
| minuten | tellen mee | **tellen niet mee** (geen GitHub-kosten) |
| machine | elke job een verse VM | altijd dezelfde: Docker-cache blijft staan |
| onderhoud | niets | jij: updates, Docker, schijfruimte |
| beschikbaar | altijd | enkel als jouw machine aanstaat |

Goed voor: een oude laptop, een kleine VM, een Raspberry Pi... **niet** een node van je cluster

---

## Runner installeren (Linux, amd64)

<style scoped>section { font-size: 25px; } pre { font-size: 0.66em; }</style>

Repo → **Settings → Actions → Runners → New self-hosted runner** (admin op de repo nodig). GitHub toont je token:

```bash
mkdir ~/actions-runner && cd ~/actions-runner
curl -L -o runner.tar.gz \
  https://github.com/actions/runner/releases/download/v2.338.2/actions-runner-linux-x64-2.338.2.tar.gz
tar xzf runner.tar.gz

./config.sh --url https://github.com/VivesMDima/<jouw-repo> \
            --token <TOKEN-uit-de-UI> --labels student --unattended

sudo ./svc.sh install && sudo ./svc.sh start     # als service: start mee bij het opstarten
```

Op de machine nodig: **Docker** (gebruiker in de groep `docker`), `curl`, `kubectl`
Status: groen bolletje "Idle" onder Settings → Actions → Runners

---

## In je workflow

<style scoped>pre { font-size: 0.72em; }</style>

```yaml
jobs:
  build:
    runs-on: [self-hosted, linux, x64]     # alle labels moeten passen
    timeout-minutes: 15
```

Wisselen zonder de workflow te wijzigen: een **repository variable** `RUNNER`

```yaml
    runs-on: ${{ vars.RUNNER || 'ubuntu-latest' }}
```

- `RUNNER` leeg → GitHub-hosted (zoals voorheen)
- `RUNNER` = `self-hosted` → jouw machine. Laptop uit? Variable leegmaken

---

## Valkuilen van een eigen runner

<style scoped>section { font-size: 25px; } table { font-size: 22px; }</style>

| Valkuil | Wat doen |
|---|---|
| **Mac M / Raspberry Pi = arm64** → images werken niet op amd64-nodes | runner op een amd64-machine, of `platforms: linux/amd64` (emulatie: traag) |
| machine onderhoudt **toestand**: `~/.kube/config`, oude images, workspace | kubeconfig op het einde wissen, `docker system prune` af en toe |
| geen `kubectl`/tools zoals op `ubuntu-latest` | zelf installeren of `azure/setup-kubectl` |
| machine uit → job blijft **wachten** (tot 24 uur, dan faalt hij) | variable `RUNNER` terug leegmaken |
| **elke** code uit de repo draait met jouw rechten op jouw machine | **enkel private repos**, nooit voor PRs van forks |

Gevorderd: runners als pods in je cluster met **Actions Runner Controller** (Helm chart van GitHub)

---

## Je verbruik bekijken

<style scoped>section { font-size: 27px; }</style>

- Tab **Actions** → een run: duur per job, en welke jobs er écht liepen
- Kijk naar jobs van **< 1 minuut**: die kosten toch een volle minuut
- Met `gh`:

```bash
gh run list --limit 20                      # wat liep er de laatste tijd?
gh run view <run-id>                        # jobs en duur van één run
gh run cancel <run-id>                      # zelf een vastgelopen run stoppen
```

Rekensom voor je eigen pipeline: **jobs × afgeronde minuten × pushes per dag**

---

## Checklist voor je `deploy.yml`

<style scoped>section { font-size: 24px; }</style>

- trigger enkel op `main`, met `paths:` (of `paths-ignore:`)
- `concurrency`: builds `cancel-in-progress: true`, deploys `false`
- `timeout-minutes` op elke job, ~3× de normale duur
- één platform: `linux/amd64`, geen QEMU
- één keer bouwen, dezelfde tag naar test en prod
- `--wait --timeout 3m`, geen extra `rollout status`
- Docker-cache met `scope` per service
- geen jobs van 10 seconden die beter een step zijn
- geen `schedule:`, drafts voor onafgewerkte PRs, `[skip ci]` voor docs
- zware builds? een eigen amd64-runner via `vars.RUNNER`

---

<!-- _class: lead -->

## 10. Fouten zoeken en verder

---

## Veelvoorkomende fouten

<style scoped>table { font-size: 22px; }</style>

| Fout | Oorzaak |
|---|---|
| workflow start niet | bestand niet in `.github/workflows/`, YAML-fout, `paths` matcht niet |
| `permission_denied: write_package` | `packages: write` ontbreekt, of package niet gekoppeld aan deze repo |
| `repository name must be lowercase` | hoofdletters in de imagenaam |
| `Kubernetes cluster unreachable` | secret `KUBECONFIG` leeg of in de verkeerde environment |
| `ImagePullBackOff` | geen `ghcr-pull`-Secret of `imagePullSecrets` ontbreekt |
| `context deadline exceeded` | pods niet ready binnen `--timeout`: `kubectl describe pod`, `kubectl logs` |
| `exec format error` | arm64-image op amd64-node |

Tip: [actionlint](https://github.com/rhysd/actionlint) controleert je workflow vóór je pusht

---

## Verder: tests en minder rechten

<style scoped>section { font-size: 27px; }</style>

**Tests vóór de build** (de *CI* in CI/CD)

```yaml
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: cd backend && npm ci && npm test
  build:
    needs: test
```

**Minder rechten**: geen admin-kubeconfig, maar een ServiceAccount
`deployer` die enkel in `test` en `prod` mag (Role + RoleBinding)

---

## Verder: actions vastzetten op een hash

<style scoped>section { font-size: 26px; } pre { font-size: 0.7em; }</style>

Een tag zoals `@v4` kan de eigenaar **verplaatsen** naar andere code. Een commit-hash niet

```yaml
      - uses: docker/login-action@v4                                          # tag: kan veranderen
      - uses: docker/login-action@8aa5831fb8d48d8f76594c7ddde61ae58019f550 # v4.8.0   # hash: vast
```

- Maart 2025, `tj-actions/changed-files`: tags omgezet naar kwaadaardige code → secrets van duizenden repos gelekt
- In je deploy-job staat `KUBECONFIG` = **cluster-admin**: elke action daar kan hem lezen
- Updates: **Dependabot** opent een PR met nieuwe hash + versie ([dependabot.yml](project-pipeline/dependabot.yml))
- In deze slides: tags, voor de leesbaarheid. In [deploy.yml](project-pipeline/deploy.yml): hashes

---

## Verder: GitOps

<style scoped>section { font-size: 27px; }</style>

| | Push (vandaag) | Pull (GitOps) |
|---|---|---|
| wie deployt? | de pipeline: `helm upgrade` | een tool **in** de cluster |
| pipeline doet | build + push + deploy | build + push + **tag in git aanpassen** |
| cluster-credentials in GitHub | ja | **nee** |
| tools | GitHub Actions | [Argo CD](https://argo-cd.readthedocs.io/), [Flux](https://fluxcd.io/) |

Git is de enige waarheid: wat in de repo staat, draait in de cluster

---

## Samenvatting

<style scoped>section { font-size: 27px; }</style>

- Workflow = YAML in `.github/workflows/`, gestart door een **event**
- Secrets in GitHub, **nooit** in git; `GITHUB_TOKEN` voor GHCR
- GHCR: `ghcr.io/<owner>/<naam>`, kleine letters, private = imagePullSecret
- Deploy met de **commit-hash**, niet met `latest`
- `helm upgrade --install --wait --rollback-on-failure`: fouten zijn zichtbaar
- Zuinig: `paths`, `timeout-minutes`, cache, `concurrency`

---

## Oefeningen

<style scoped>section { font-size: 27px; }</style>

1. **GHCR**: zet [containerizedapp](containerizedapp/) in een nieuwe repo met
   [publish-image.yml](containerizedapp/publish-image.yml). Pull en run de image lokaal
2. Voeg een tweede tag toe (`v1`) en een `workflow_dispatch`-trigger
3. **Project** (advanced): neem [project-pipeline/deploy.yml](project-pipeline/deploy.yml) over in je eindopdracht,
   doe de eenmalige setup, en zet een wijziging live via test naar prod
4. Breek bewust de backend (readinessProbe faalt): wat doet `--rollback-on-failure`?
5. **Minuten**: bereken wat één push in jouw pipeline kost (jobs × afgeronde minuten) en haal het met de checklist uit sectie 9 minstens de helft omlaag
