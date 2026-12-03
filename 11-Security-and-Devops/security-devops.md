# Les 11 - Security & DevSecOps

<!-- {% raw %} -->

## Waar gaat deze les over?

Je PetShelter staat publiek op het internet, met een database, een wachtwoord, een kubeconfig in GitHub en images op
GHCR. Elk van die dingen kan lekken of misbruikt worden. Security is geen aparte stap op het einde: je bouwt ze in
**elke** stap van je pipeline in. Dat heet **DevSecOps**.

Deze les is bewust praktisch. We kijken naar de vijf plaatsen waar het in een project als het jouwe het vaakst
misloopt, en wat je er telkens aan doet:

| Plaats | Wat kan er mislopen? | Wat doe je eraan? | Tool |
|---|---|---|---|
| **Git** | een wachtwoord of token in een commit | geheimen nooit in git, scannen | `.gitignore`, **gitleaks** |
| **Image** | bekende kwetsbaarheden, draaien als root | kleine base image, non-root, scannen | **Trivy** |
| **Pod** | een aanvaller in je container kan te veel | `securityContext`, Pod Security | Kubernetes |
| **Cluster** | iedereen mag alles | rechten beperken | **RBAC**, NetworkPolicy |
| **Pipeline** | je pipeline heeft de sleutels van je cluster | minimale rechten, actions vastzetten | GitHub Actions |

**Na deze les kan je:**
- uitleggen wat *shift left* betekent en waarom DevSecOps vroeg in de pipeline begint;
- geheimen buiten git houden en je repository (en de **hele geschiedenis**) scannen met gitleaks;
- uitleggen waarom een Kubernetes Secret **niet versleuteld** is, en wat je dan wel beschermt;
- een veilige Dockerfile schrijven en een image scannen met Trivy, en de resultaten **beoordelen**;
- een pod beveiligen met een `securityContext` en Pod Security Admission;
- met RBAC een account maken dat enkel mag wat nodig is, en dat testen met `kubectl auth can-i`.

> **Eindopdracht.** Secrets management is een apart onderdeel van je eindopdracht (Stap 4, 8%). De automatische
> controle **F-R4** draait `gitleaks` over je **volledige Git-geschiedenis** en weigert `*.tfstate`-bestanden. Een
> wachtwoord dat je ooit committe en later verwijderde, wordt dus nog altijd gevonden. Sectie 9 is een checklist.

Voorbeeldbestanden: [security-demo/](security-demo/). Voer de commando's uit in de map `11-Security-and-Devops` van de
cursusrepository.

---

## 1. DevSecOps: *shift left*

Vroeger kwam het security-team pas kijken vlak voor de release. Een probleem dat je dan vindt, is duur: de code is af,
de deadline nadert. **Shift left** betekent: security zo vroeg mogelijk (links op de tijdlijn) controleren, automatisch,
bij elke commit.

```
code  -->  commit  -->  build  -->  image  -->  deploy  -->  draait
 |           |            |           |           |            |
 |       gitleaks         |         Trivy     Pod Security   monitoring
 |     (geheimen?)        |     (kwetsbaar?)  RBAC, policies  (Les 12)
 |                    npm audit
 |                  (dependencies?)
 +--> hoe vroeger je een fout vindt, hoe goedkoper
```

Het principe dat in deze hele les terugkomt: **least privilege**. Geef elke persoon, pod en pipeline **enkel** de
rechten die hij nodig heeft. Wordt er dan toch iets gehackt, dan blijft de schade beperkt.

---

## 2. Geheimen: nooit in git

### Waarom is dat zo erg?

Git vergeet niets. Een wachtwoord dat je in commit 12 toevoegt en in commit 13 verwijdert, staat nog altijd in commit
12. Iedereen die de repository kan clonen, kan het terugvinden. Bots scannen publieke GitHub-repositories continu op
tokens: een gelekte cloud-sleutel wordt soms binnen **minuten** misbruikt.

### Wat hoort er niet in?

| Wel in git | Niet in git |
|---|---|
| Helm chart, `values-*.yaml` **zonder** wachtwoorden | database-wachtwoorden, API keys, tokens |
| `compose.yaml` met `${DB_PASSWORD}` | `.env` met de echte waarden |
| workflow met `${{ secrets.KUBECONFIG }}` | de kubeconfig zelf |
| Terraform-code | `*.tfstate` (bevat alle wachtwoorden in platte tekst) |

Zet dat vanaf de eerste commit in je `.gitignore` (zie [security-demo/gitignore-voorbeeld](security-demo/gitignore-voorbeeld)):

```
.env
.env.*
*.pem
*.key
kubeconfig*
*.tfstate
*.tfstate.*
.terraform/
```

### Waar staan de geheimen dan wel?

| Waar | Hoe | Wie kan het lezen |
|---|---|---|
| **in je cluster** | een Kubernetes Secret, met de hand aangemaakt (zie hieronder) | wie `get secrets` mag in die namespace |
| **in je pipeline** | GitHub Actions secrets (*Settings → Secrets and variables → Actions*), per environment | enkel je workflow, in de logs als `***` |
| **lokaal** | `.env` (in `.gitignore`) | enkel jij |

Een Secret maak je met `kubectl`, **buiten** je chart, één keer per namespace (zoals in [Les 7](../07-Helm/helm-petshelter.md)):

```bash
kubectl create secret generic db-credentials -n prod \
  --from-literal=DB_USER=admin \
  --from-literal=DB_PASSWORD="$(openssl rand -base64 24)"
```

`openssl rand` maakt een sterk willekeurig wachtwoord. Je hoeft het zelf niet te kennen: je backend en je database
lezen het allebei uit de Secret.

### Een Secret is niet versleuteld

```bash
kubectl get secret db-credentials -n prod -o yaml
# data:
#   DB_PASSWORD: dTN4Uk5rT2ZpZ0p...
kubectl get secret db-credentials -n prod -o jsonpath='{.data.DB_PASSWORD}' | base64 -d
# u3xRNkOfigJ...        <- daar is het wachtwoord
```

**base64 is geen versleuteling**, enkel een andere schrijfwijze. Een Secret beschermt je wachtwoord omdat:

- het **niet in git** staat (daar zat het grootste risico);
- je met **RBAC** kan bepalen wie `get secrets` mag (sectie 6);
- het niet in je images, je logs of je `values`-bestanden terechtkomt.

Wil je je Secrets toch in git bewaren, dan moet je ze eerst **echt versleutelen**: dat doen tools als Sealed Secrets
of SOPS (zie sectie 10).

### Scannen met gitleaks

[gitleaks](https://github.com/gitleaks/gitleaks) zoekt tokens, sleutels en wachtwoorden in je bestanden én in je
volledige Git-geschiedenis. Dezelfde tool die F-R4 gebruikt.

```bash
brew install gitleaks              # of: docker run --rm -v "$PWD:/repo" zricethezav/gitleaks git /repo

gitleaks git -v .                  # de hele geschiedenis van de repository in deze map
gitleaks dir -v .                  # enkel de bestanden zoals ze nu zijn
```

Probeer het zelf in een lege testrepository:

```bash
mkdir lek && cd lek && git init
echo "GITHUB_TOKEN=ghp_R7hT2kL9mQ4vX8nB3cW6yZ1aD5fG0jK2pS4u" > .env    # nep-token
git add .env && git commit -m "config"
git rm .env && git commit -m "oeps, verwijderd"

gitleaks git -v .
# Finding:     GITHUB_TOKEN=ghp_R7hT2kL9mQ4vX8nB3cW6yZ1aD5fG0jK2pS4u
# RuleID:      github-pat
# File:        .env
# Commit:      9ce17705e9c5...
# WRN leaks found: 1
```

Het bestand is weg, maar gitleaks vindt het token in de oude commit. Merk ook op wat gitleaks **niet** vindt: zet
`MONGO_PASSWORD=devops123` in een bestand en het zegt niets. gitleaks herkent tokens aan hun **vorm** (`ghp_...`,
`AKIA...`, private keys) en aan hun willekeurigheid. Een zelfverzonnen wachtwoord ziet eruit als gewone tekst. Een
groene gitleaks betekent dus niet dat je repository proper is: kijk zelf ook.

### En als het toch gebeurd is?

1. **Maak het geheim ongeldig.** Verander het wachtwoord, trek het token in, maak een nieuwe kubeconfig. Dit is de
   enige stap die echt telt: het oude geheim kan al gekopieerd zijn.
2. Zet het nieuwe geheim in een Secret of GitHub secret, en het bestand in `.gitignore`.
3. Pas daarna eventueel de geschiedenis aan (met `git filter-repo`). Voor F-R4 is dat nodig, want die scant de hele
   geschiedenis. Ben je niet zeker hoe? Vraag het aan de docent voor je `git push --force` doet.

---

## 3. Veilige images

### Een veilige Dockerfile

Veel ken je al uit [Les 2](../02-Dockerfile/Dockerfile-Advanced.md). Samen ([security-demo/backend/Dockerfile](security-demo/backend/Dockerfile)):

```dockerfile
# klein, vaste hoofdversie (niet: node:latest)
FROM node:22-alpine
RUN apk upgrade --no-cache

ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

COPY --chown=node:node . .
USER node

EXPOSE 5000
CMD ["node", "server.js"]
```

Let op: commentaar mag in een Dockerfile enkel op een **eigen regel**. `FROM node:22-alpine # klein` geeft een fout.

| Regel | Waarom |
|---|---|
| kleine base image (`alpine`, `slim`, distroless) | minder pakketten = minder kwetsbaarheden en minder gereedschap voor een aanvaller |
| vaste versie | `latest` kan morgen iets anders zijn: niet reproduceerbaar |
| `apk upgrade` | beveiligingsupdates die nog niet in de base image zitten |
| `--omit=dev`, npm verwijderen | testtools, build-tools en npm zelf zijn niet nodig om je app te draaien (zie Trivy hieronder) |
| `USER node` | breekt een aanvaller in via je app, dan is hij geen root in de container |
| `.dockerignore` | `.env`, `.git` en sleutels komen niet in de image (zie hieronder) |

Een image is een **publiek pakket**: iedereen die hem kan pullen, kan alle lagen uitpakken. Een `.env` die per ongeluk
in de image zit, is gelekt, ook als je hem in een latere laag verwijdert. Daarom een `.dockerignore`
([security-demo/backend/.dockerignore](security-demo/backend/.dockerignore)):

```
.env
.env.*
*.pem
*.key
.git
node_modules
```

### Scannen met Trivy

[Trivy](https://trivy.dev/) vergelijkt elk pakket in je image met databanken van bekende kwetsbaarheden (CVE's).

```bash
brew install trivy                  # of: docker run --rm aquasec/trivy ...

trivy image --severity HIGH,CRITICAL dimilan/pet-shelter-backend:latest
```

Het resultaat voor de PetShelter-backend (december 2026; morgen kan het anders zijn):

| Waar | HIGH/CRITICAL | Wat doe je eraan? |
|---|---|---|
| Alpine-pakketten (`openssl`, `busybox`, `musl`, ...) | 10 | `apk upgrade` in de Dockerfile, of opnieuw bouwen op de nieuwste `node:22-alpine`: de oplossing bestaat al |
| `npm` zelf (`tar`, `cross-spawn`, ...) | 30 | npm is enkel nodig tijdens de build, niet om je app te draaien: verwijderen |
| je eigen dependencies (`mongoose`, `body-parser`) | 3 | `npm update` / `npm audit fix`, en opnieuw bouwen |

Met de Dockerfile hierboven (`apk upgrade` en npm verwijderd) blijven er van de 43 nog **3** over: die in je eigen
dependencies. Dit is typisch: het grootste deel van de "kwetsbaarheden" zit niet in jouw code. De les:

- **Herbouw regelmatig.** Een image van drie maanden oud heeft altijd kwetsbaarheden die al opgelost zijn. Je
  CI/CD-pipeline helpt: bij elke push een nieuwe image.
- **Gebruik `--ignore-unfixed`** om enkel te zien waar al een oplossing voor bestaat.
- **Beoordeel, paniek niet.** Een kwetsbaarheid in `tar` is weinig relevant als je app nooit archieven uitpakt. Nul
  bevindingen is geen haalbaar doel; weten welke ertoe doen wel.

### Je configuratie scannen

Trivy kan ook je **Dockerfile en Kubernetes-YAML** controleren op slechte instellingen:

```bash
trivy config ../06-Kubernetes/6c-minikube-demo/k8s/backend-deployment.yaml
# Failures: 19 (LOW: 11, MEDIUM: 5, HIGH: 3)
# KSV-0012 (MEDIUM): ... should set 'securityContext.runAsNonRoot' to true
# KSV-0014 (HIGH):   ... should set 'securityContext.readOnlyRootFilesystem' to true
# ...

trivy config security-demo/backend-secure.yaml
# Failures: 5 (LOW: 3, MEDIUM: 2)
```

Van 19 naar 5 bevindingen met de `securityContext` uit sectie 4. Werkt ook op je Helm chart: `trivy config helm/app/`.

### Trivy in je pipeline

Een extra stap in de build-job uit [Les 9](../09-CI-CD/project-pipeline/deploy.yml), na *Build en push*:

```yaml
      - name: Image scannen
        run: |
          docker run --rm \
            -e TRIVY_USERNAME=${{ github.actor }} \
            -e TRIVY_PASSWORD=${{ secrets.GITHUB_TOKEN }} \
            aquasec/trivy:0.77.0 image \
              --severity CRITICAL --ignore-unfixed --exit-code 1 \
              "$IMAGE:${{ github.sha }}"
```

`--exit-code 1` laat de pipeline **falen** als er een kritieke kwetsbaarheid met een oplossing in zit: dan wordt er niet
gedeployed. Begin met enkel `CRITICAL`, anders faalt je pipeline bij elke push. Het downloaden van de
kwetsbaarheden-databank kost ongeveer een halve minuut per run: let op je Actions-minuten.

---

## 4. De pod beveiligen

### securityContext

Ook met een goede image kan je in Kubernetes nog afdwingen wat een container **niet** mag
([security-demo/backend-secure.yaml](security-demo/backend-secure.yaml)):

```yaml
spec:
  template:
    spec:
      automountServiceAccountToken: false    # de backend praat niet met de Kubernetes API
      securityContext:                       # voor de hele pod
        runAsNonRoot: true                   # weigert te starten als de image als root draait
        runAsUser: 1000                      # de gebruiker "node"
        seccompProfile:
          type: RuntimeDefault               # blokkeert gevaarlijke systeemaanroepen
      containers:
        - name: backend
          securityContext:                   # voor deze container
            allowPrivilegeEscalation: false  # geen sudo/setuid
            readOnlyRootFilesystem: true     # niemand kan bestanden in de container wijzigen
            capabilities:
              drop: ["ALL"]                  # geen extra Linux-rechten
          volumeMounts:
            - name: tmp
              mountPath: /tmp                # wel een schrijfbare /tmp
      volumes:
        - name: tmp
          emptyDir: {}
```

| Instelling | Wat het tegenhoudt |
|---|---|
| `runAsNonRoot` | een image die (per ongeluk) als root draait |
| `allowPrivilegeEscalation: false` | root worden via `sudo` of een setuid-programma |
| `readOnlyRootFilesystem` | een aanvaller die een script of programma in je container zet |
| `capabilities.drop: ALL` | speciale rechten zoals netwerkverkeer afluisteren |
| `automountServiceAccountToken: false` | het token om de Kubernetes API aan te spreken, dat je app toch niet gebruikt |

Je app moet wel kunnen werken met een alleen-lezen bestandssysteem: daarom de `emptyDir` op `/tmp`.

**De database** is lastiger: de officiële `mongo`-image start als root en schakelt zelf over naar de gebruiker
`mongodb` (uid 999). Met `runAsUser: 999` en `fsGroup: 999` lukt het meestal; test het eerst in je testomgeving.

### Pod Security Admission

Je kan Kubernetes zelf laten **controleren** of elke pod in een namespace aan deze regels voldoet. Dat doe je met een
label op de namespace. Er zijn drie niveaus:

| Niveau | Betekenis |
|---|---|
| `privileged` | alles mag (standaard) |
| `baseline` | de gevaarlijkste dingen zijn verboden (privileged containers, host-netwerk, ...) |
| `restricted` | de strengste: non-root, `drop ALL`, seccomp, ... |

En drie modes: `enforce` (weigeren), `warn` (waarschuwen bij `kubectl apply`) en `audit` (enkel loggen).

```bash
# eerst kijken wat er zou mislopen, zonder iets te breken
kubectl label namespace prod pod-security.kubernetes.io/warn=restricted

kubectl apply -f ../06-Kubernetes/6c-minikube-demo/k8s/backend-deployment.yaml -n prod
# Warning: would violate PodSecurity "restricted:latest": allowPrivilegeEscalation != false ...,
#   unrestricted capabilities ..., runAsNonRoot != true ..., seccompProfile ...

kubectl apply -f security-demo/backend-secure.yaml -n prod
# geen waarschuwing
```

Begin met `warn`, los de waarschuwingen op, en zet pas dan `enforce`. Let op: ook de pods van je ingress controller of
monitoring moeten dan voldoen. Zet het enkel op **je eigen** namespaces (`test`, `prod`), niet op `kube-system`.

---

## 5. Netwerk en toegang van buitenaf

Hier heb je de meeste stukken al gezien:

| Wat | Waar |
|---|---|
| enkel HTTPS naar buiten, geen opengezette NodePorts | [Les 8](../08-Ingress-and-Reverse-Proxies/) |
| enkel de backend mag naar de database (NetworkPolicy) | [Les 10](../10-Service-Mesh-and-Microservices/service-mesh.md) |
| dashboards (Grafana, Traefik) niet zomaar publiek, en geen standaardwachtwoord | [Les 12](../12-Monitoring/) |

Een snelle controle van wat er van buitenaf openstaat:

```bash
kubectl get svc -A | grep -E "NodePort|LoadBalancer"
```

Je verwacht enkel je ingress controller (Traefik) als `LoadBalancer`. Zie je je database of je backend, dan staat er
iets open dat dicht moet.

---

## 6. RBAC: wie mag wat in de cluster?

### Het probleem

De kubeconfig die je van je cloudprovider krijgt, is meestal **cluster-admin**: alles in alle namespaces. Die staat als
secret `KUBECONFIG` in GitHub. Wordt je pipeline misbruikt (een gehackte action, een gelekt token), dan heeft de
aanvaller je volledige cluster.

### De bouwstenen

| Object | Wat |
|---|---|
| **ServiceAccount** | een account voor een programma (je pipeline, een pod), niet voor een persoon |
| **Role** | een lijst rechten **binnen één namespace**: welke objecten, welke acties |
| **RoleBinding** | koppelt een Role aan een account |
| ClusterRole / ClusterRoleBinding | hetzelfde, maar voor de hele cluster |

### Een deployer die enkel in `prod` mag

[security-demo/rbac-deployer.yaml](security-demo/rbac-deployer.yaml) (ingekort):

```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: deployer
  namespace: prod
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: deployer
  namespace: prod
rules:
  - apiGroups: ["apps"]
    resources: ["deployments", "statefulsets", "replicasets"]
    verbs: ["get", "list", "watch", "create", "update", "patch", "delete"]
  # ... ook pods, services, configmaps, secrets, ingresses, HPA's
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: deployer
  namespace: prod
subjects:
  - kind: ServiceAccount
    name: deployer
    namespace: prod
roleRef:
  kind: Role
  name: deployer
  apiGroup: rbac.authorization.k8s.io
```

Testen zonder dat je een nieuwe kubeconfig moet maken, met `kubectl auth can-i` en `--as`:

```bash
kubectl apply -f security-demo/rbac-deployer.yaml

kubectl auth can-i create deployments -n prod --as=system:serviceaccount:prod:deployer   # yes
kubectl auth can-i create deployments -n test --as=system:serviceaccount:prod:deployer   # no
kubectl auth can-i delete nodes            --as=system:serviceaccount:prod:deployer      # no
kubectl auth can-i --list -n prod          --as=system:serviceaccount:prod:deployer      # alles wat hij mag
```

Gelekt? Dan kan een aanvaller "enkel" je productie-app aanpassen, niet je hele cluster, je nodes of je monitoring.

`trivy config` geeft op deze Role nog altijd waarschuwingen ("mag Secrets beheren", "mag Deployments maken"). Dat
klopt: een account dat moet **deployen**, heeft die rechten nodig. Dat is een **bewuste afweging**, en precies het
soort keuze dat je in je analysedossier motiveert.

Een kubeconfig maken voor deze ServiceAccount is optioneel en verschilt per cloudprovider: zie
[Les 9, "Minder rechten"](../09-CI-CD/cicd-slides.md) en de
[Kubernetes-documentatie](https://kubernetes.io/docs/reference/access-authn-authz/service-accounts-admin/).

---

## 7. De pipeline beveiligen

Je pipeline heeft de sleutels van je cluster en je registry. De maatregelen uit [Les 9](../09-CI-CD/) nog eens op een
rij, nu met de reden erbij:

| Maatregel | Waarom |
|---|---|
| `permissions:` bovenaan je workflow, zo weinig mogelijk (`contents: read`, `packages: write`) | de automatische `GITHUB_TOKEN` kan dan niet meer dan nodig |
| actions vastzetten op een **commit-hash** | een tag kan verplaatst worden naar kwaadaardige code (`tj-actions`, maart 2025) |
| **Dependabot** voor actions en npm | updates (en security-fixes) komen vanzelf als pull request |
| secrets per **environment** (`test`, `production`) | een fout in de test-deploy raakt productie niet |
| secrets nooit in `echo` of `run:`-regels zetten, wel via `env:` | GitHub maskeert ze met `***`, maar niet altijd na een bewerking (bv. base64) |
| image-scan met `--exit-code 1` | een kritieke kwetsbaarheid komt niet in productie |

---

## 8. Fouten zoeken

| Wat je ziet | Oorzaak | Oplossing |
|---|---|---|
| `CreateContainerConfigError` | de Secret (of een key erin) bestaat niet in deze namespace | `kubectl get secret -n prod`, key-namen vergelijken. Eén Secret per namespace. |
| `Error: container has runAsNonRoot and image will run as root` | de image heeft geen `USER`, of geen numerieke uid | `USER node` in de Dockerfile, of `runAsUser: 1000` in de pod |
| app crasht met `EROFS: read-only file system` | `readOnlyRootFilesystem` en de app schrijft naar schijf | `emptyDir` op de map waar hij schrijft (`/tmp`, een cache-map) |
| `Warning: would violate PodSecurity "restricted"` | de pod voldoet niet aan het niveau van de namespace | de vermelde velden toevoegen in de `securityContext` |
| pod wordt niet aangemaakt (`kubectl get rs` toont 0) | `enforce` op de namespace weigert de pod | `kubectl describe rs`: de reden staat bij de Events |
| `Error from server (Forbidden): ... cannot create ...` | RBAC: het account mist dat recht | `kubectl auth can-i ... --as=...`, Role uitbreiden |
| F-R4 faalt, maar het bestand is al weg | gitleaks scant de hele geschiedenis | geheim vervangen, daarna geschiedenis opkuisen (sectie 2) |
| gitleaks vindt iets dat geen geheim is | vals alarm (bv. een voorbeeldsleutel in documentatie) | regel `gitleaks:allow` als commentaar erachter, of een `.gitleaksignore` met de fingerprint |
| Trivy toont honderden kwetsbaarheden | oude base image, of npm in de runtime-image | nieuwste base image, `--ignore-unfixed`, multi-stage |

---

## 9. Checklist voor je eindopdracht

| Wat | Controle |
|---|---|
| `.gitignore` met `.env`, kubeconfig, `*.tfstate` vanaf de eerste commit | F-R4 |
| `gitleaks git -v .` geeft niets, ook niet in oude commits | F-R4 |
| wachtwoorden enkel in Kubernetes Secrets (met de hand of in de pipeline aangemaakt) | Stap 4 |
| pipeline gebruikt GitHub Actions secrets, `GITHUB_TOKEN` met minimale `permissions` | Stap 4, Stap 9 |
| geen wachtwoorden in `values-*.yaml`, workflows of logs | Stap 4 |
| images draaien niet als root (`USER` in de Dockerfile) | verdediging |
| geen NodePorts naar buiten, enkel HTTPS | Stap 8 |
| (extra) `securityContext`, Trivy-scan in de pipeline, deployer met RBAC, NetworkPolicy | *Keuzes* in je dossier |

In je analysedossier, kop **Secrets**: welke geheimen je hebt, waar ze staan (cluster, GitHub), hoe je ze aanmaakt, en
een screenshot van `kubectl get secrets -n prod` en je GitHub secrets (**zonder** de waarden).

Mogelijke vragen op de mondelinge verdediging:

- Waar staat het wachtwoord van je database? Toon het, en leg uit waarom het daar staat.
- Is een Kubernetes Secret versleuteld? Wat beschermt het dan wel?
- Wat gebeurt er als iemand je `KUBECONFIG`-secret in handen krijgt? Hoe zou je dat beperken?
- Je hebt per ongeluk een wachtwoord gecommit. Wat doe je, en in welke volgorde?
- Draait je backend als root? Hoe weet je dat? (`kubectl exec deploy/backend -- id`)

---

## 10. Verder kijken

Niet nodig voor je project, wel goed om te kennen:

| Tool | Wat het doet |
|---|---|
| **Sealed Secrets**, **SOPS** | Secrets **versleuteld** in git bewaren; enkel de cluster kan ze ontsleutelen |
| **External Secrets Operator**, **HashiCorp Vault** | geheimen centraal bewaren buiten de cluster en automatisch als Secret aanmaken |
| **Kyverno**, **OPA Gatekeeper** | eigen regels afdwingen ("elke pod heeft limits", "enkel images van ghcr.io") |
| **Falco** | waarschuwt als er iets verdachts gebeurt in een draaiende container (een shell, een gewijzigd bestand) |
| **cosign**, SBOM | images ondertekenen en een lijst van alle onderdelen meeleveren |
| **npm audit**, Dependabot alerts | kwetsbaarheden in je eigen dependencies |

---

## Samenvatting

| Begrip | In één zin |
|---|---|
| **DevSecOps / shift left** | security automatisch en zo vroeg mogelijk in de pipeline |
| **least privilege** | elke persoon, pod en pipeline krijgt enkel de rechten die hij nodig heeft |
| **gitleaks** | zoekt tokens en sleutels in je bestanden en je hele Git-geschiedenis |
| **Secret** | base64, niet versleuteld: beschermd doordat het buiten git blijft en door RBAC |
| **Trivy** | zoekt bekende kwetsbaarheden in images en slechte instellingen in je YAML |
| **securityContext** | wat een container niet mag: root, schrijven, extra rechten |
| **Pod Security Admission** | een label op de namespace dat die regels controleert (`warn`) of afdwingt (`enforce`) |
| **RBAC** | ServiceAccount + Role + RoleBinding: wie mag wat, in welke namespace |

<!-- {% endraw %} -->
