# Voorbeeldpipeline voor de eindopdracht

[`deploy.yml`](deploy.yml) bouwt bij elke push naar `main` de frontend- en backend-image, pusht ze naar
**GitHub Container Registry (GHCR)** en deployt ze met Helm naar je cluster: eerst naar `test`, daarna naar `prod`.

![Pipeline](../images/9-project.png)

Slides: [cicd-slides.md](../cicd-slides.md) · Basis GHCR: [ga-with-ghcr.md](../ga-with-ghcr.md)

---

## Wat de pipeline verwacht

```
frontend/Dockerfile
backend/Dockerfile
helm/app/
  values.yaml  values-test.yaml  values-prod.yaml
.github/workflows/deploy.yml      ← dit bestand
```

In je chart staan de images als `images.frontend` en `images.backend` (zoals in de
[PetShelter-chart](../../07-Helm/petshelter-chart/values.yaml)). Heten ze bij jou anders, pas dan de `--set`-regels aan.

---

## Eenmalig instellen

### 1. Kubeconfig als secret

Maak in je repository twee **environments**: **Settings → Environments → New environment**: `test` en `production`.
Geef elk:

| Soort | Naam | Waarde |
|---|---|---|
| Secret | `KUBECONFIG` | de volledige inhoud van je kubeconfig-bestand (van je cloudprovider) |
| Variable | `APP_URL` | bv. `https://test.jouwdomein.be` en `https://jouwdomein.be` (zonder `/` op het einde) |

```bash
# Kubeconfig in je klembord (macOS), om te plakken als secret
pbcopy < ~/Downloads/mijn-cluster-kubeconfig.yaml
```

> Commit je kubeconfig **nooit**. `gitleaks` (controle F-R4) vindt hem, ook in oude commits.

### 2. Pull secret voor GHCR in de cluster

De images zijn **private** (zoals je repository). De cluster moet dus inloggen op GHCR om ze te pullen.

1. Maak een **Personal Access Token (classic)** met enkel de scope `read:packages`
   (GHCR werkt niet met fine-grained tokens).
2. Maak in beide namespaces een Secret:

```bash
for ns in test prod; do
  kubectl create namespace $ns --dry-run=client -o yaml | kubectl apply -f -
  kubectl create secret docker-registry ghcr-pull -n $ns \
    --docker-server=ghcr.io \
    --docker-username=<jouw-github-username> \
    --docker-password=<PAT-met-read:packages>
done
```

3. Laat de pods die Secret gebruiken. Ofwel in je chart (aanrader, staat dan in git):

```yaml
# templates/backend.yaml en frontend.yaml, onder spec.template.spec
      imagePullSecrets:
        - name: ghcr-pull
```

Ofwel zonder chart-wijziging, via het default ServiceAccount van de namespace:

```bash
kubectl patch serviceaccount default -n test -p '{"imagePullSecrets":[{"name":"ghcr-pull"}]}'
kubectl patch serviceaccount default -n prod -p '{"imagePullSecrets":[{"name":"ghcr-pull"}]}'
```

### 3. Overige secrets

De database-Secret (`db-credentials` in de PetShelter-chart) maak je ook eenmalig aan in `test` en `prod`, net als in
[les 7](../../07-Helm/helm-petshelter.md). De pipeline maakt geen wachtwoorden aan.

---

## Testen

```bash
git commit --allow-empty -m "Test pipeline"   # start NIET: paths-filter, geen wijziging in frontend/backend/helm
git push

# Wel: wijzig iets in backend/ en push, of gebruik "Run workflow" in het tabblad Actions
```

Volg de run in het tabblad **Actions**. Daarna:

```bash
helm history app -n test               # nieuwe revision
kubectl get deploy -n test -o wide     # IMAGES-kolom: ...:<commit-hash>
```

---

## Concurrency: builds annuleren, deploys laten wachten

Pushen er snel na elkaar meerdere commits, dan regelt `concurrency` per job wat er gebeurt:

- **build** (`cancel-in-progress: true`): een nieuwere push stopt de lopende build. Oude code bouwen is verspilde tijd.
- **deploy-test / deploy-prod** (`cancel-in-progress: false`): een lopende `helm upgrade` wordt nooit onderbroken.
  Afgebroken laat hij de release achter als `pending-upgrade`, en de volgende deploy faalt dan met
  `another operation (install/upgrade/rollback) is in progress`.

Per group laat GitHub maximaal één run lopen en één run wachten. Komt er nog een bij, dan vervangt die de wachtende.
Na de lopende deploy gaat dus meteen de nieuwste versie live, en tussenliggende versies worden overgeslagen.
Een group geldt per repository.

Toch een vastgelopen release? `helm history app -n test`, daarna `helm rollback app -n test`.

---

## Actions vastgezet op een commit-hash

In `deploy.yml` staat elke action op een commit-hash, met de versie als commentaar
(`docker/login-action@8aa5831... # v4.8.0`). Een tag kan de eigenaar verplaatsen, een hash niet.
Kopieer [`dependabot.yml`](dependabot.yml) naar `.github/dependabot.yml`: Dependabot opent dan maandelijks één PR
met de nieuwe hashes. Zo'n PR start je workflows ook, en dat kost minuten: daarom maandelijks en gegroepeerd.

---

## Op een eigen runner (geen Actions-minuten)

Zie de slides, sectie 9.8. Kort: installeer de runner op een **amd64**-Linuxmachine met Docker en `kubectl`, en
vervang in elke job `runs-on: ubuntu-latest` door:

```yaml
    runs-on: ${{ vars.RUNNER || 'ubuntu-latest' }}
```

Zet daarna de repository variable `RUNNER` op `self-hosted`. Maak ze terug leeg als je machine uit staat.
De Kubeconfig-stap schrijft `~/.kube/config` weg: op een eigen runner blijft dat bestand staan.

---

## Als het misloopt

| Symptoom | Oorzaak |
|---|---|
| `denied: permission_denied: write_package` | `permissions: packages: write` ontbreekt, of het package bestaat al en is niet gekoppeld aan deze repo (Package settings → Manage Actions access) |
| `repository name must be lowercase` | imagenaam met hoofdletters: gebruik `${GITHUB_REPOSITORY,,}` |
| pods in `ImagePullBackOff` | geen of verkeerde `ghcr-pull`-Secret, of `imagePullSecrets` ontbreekt (`kubectl describe pod`) |
| `Kubernetes cluster unreachable` | secret `KUBECONFIG` leeg, verkeerd geplakt of in de verkeerde environment |
| `context deadline exceeded` bij `helm upgrade` | pods worden niet ready binnen 5 min: Helm rolt terug. Kijk met `kubectl get pods -n test` en `kubectl logs` |
| smoke test faalt | ingress/DNS voor `APP_URL` werkt niet, of `/nodeinfo` is niet gerouteerd |
