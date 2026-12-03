---
marp: true
theme: gaia
paginate: true
header: 'Les 11 – Security & DevSecOps'
footer: 'DevOps & Cloud Infrastructure'
---

<!-- {% raw %} -->

<!-- _class: lead -->

# Les 11 — Security & DevSecOps

Geheimen, images, pods, rechten en je pipeline

Notities: [security-devops.md](security-devops.md) · Voorbeelden: [security-demo/](security-demo/)

---

## Agenda

<style scoped>section { font-size: 28px; }</style>

1. DevSecOps: *shift left*
2. Geheimen: nooit in git
3. Veilige images en Trivy
4. De pod beveiligen
5. Netwerk en toegang van buitenaf
6. RBAC: wie mag wat?
7. De pipeline beveiligen
8. Fouten zoeken
9. **Checklist eindopdracht**

---

## Vijf plaatsen waar het misloopt

<style scoped>table { font-size: 23px; }</style>

| Plaats | Risico | Tool |
|---|---|---|
| **Git** | wachtwoord of token in een commit | `.gitignore`, **gitleaks** |
| **Image** | bekende kwetsbaarheden, root | **Trivy** |
| **Pod** | aanvaller in je container kan te veel | `securityContext` |
| **Cluster** | iedereen mag alles | **RBAC**, NetworkPolicy |
| **Pipeline** | heeft de sleutels van je cluster | `permissions`, hashes |

Eindopdracht: **Stap 4 Secrets (8%)** en **F-R4**: gitleaks over je **hele** geschiedenis

---

<!-- _class: lead -->

## 1. DevSecOps: *shift left*

---

## Zo vroeg mogelijk

<style scoped>section { font-size: 26px; } pre { font-size: 0.8em; }</style>

```
code --> commit --> build --> image --> deploy --> draait
            |          |         |         |          |
        gitleaks   npm audit   Trivy   Pod Security  monitoring
```

- Vroeger: security-team kijkt vlak voor de release → **duur**
- Nu: **automatisch**, bij **elke** commit → **goedkoop**

**Least privilege**: elke persoon, pod en pipeline krijgt **enkel** wat nodig is
Gehackt? Dan blijft de schade beperkt

---

<!-- _class: lead -->

## 2. Geheimen: nooit in git

---

## Git vergeet niets

<style scoped>table { font-size: 23px; }</style>

Toegevoegd in commit 12, verwijderd in 13 → **staat nog in 12**
Bots scannen GitHub continu: een gelekte cloud-sleutel is binnen **minuten** misbruikt

| Wel in git | Niet in git |
|---|---|
| chart, `values-*.yaml` zonder wachtwoorden | wachtwoorden, API keys, tokens |
| `compose.yaml` met `${DB_PASSWORD}` | `.env` met de echte waarden |
| workflow met `${{ secrets.KUBECONFIG }}` | de kubeconfig zelf |
| Terraform-code | `*.tfstate` (wachtwoorden in platte tekst) |

---

## Waar dan wel?

<style scoped>section { font-size: 26px; } table { font-size: 23px; }</style>

| Waar | Hoe |
|---|---|
| cluster | Kubernetes **Secret**, met de hand, per namespace |
| pipeline | **GitHub Actions secrets**, per environment |
| lokaal | `.env`, in `.gitignore` |

```bash
kubectl create secret generic db-credentials -n prod \
  --from-literal=DB_USER=admin \
  --from-literal=DB_PASSWORD="$(openssl rand -base64 24)"
```

Sterk, willekeurig, en je hoeft het zelf niet te kennen

---

## Een Secret is niet versleuteld

<style scoped>section { font-size: 26px; }</style>

```bash
kubectl get secret db-credentials -n prod \
  -o jsonpath='{.data.DB_PASSWORD}' | base64 -d
# u3xRNkOfigJ...
```

**base64 ≠ versleuteling**. Wat beschermt het dan wel?

- het staat **niet in git**
- **RBAC** bepaalt wie `get secrets` mag
- niet in images, logs of values-bestanden

Toch in git? Eerst **echt versleutelen**: Sealed Secrets, SOPS

---

## gitleaks

<style scoped>section { font-size: 25px; } pre { font-size: 0.8em; }</style>

```bash
mkdir lek && cd lek && git init
echo "GITHUB_TOKEN=ghp_R7hT2kL9mQ4vX8nB3cW6yZ1aD5fG0jK2pS4u" > .env   # nep
git add .env && git commit -m "config"
git rm .env && git commit -m "oeps, verwijderd"

gitleaks git -v .
# Finding:  GITHUB_TOKEN=ghp_R7hT2kL9mQ4vX8nB3cW6yZ1aD5fG0jK2pS4u
# RuleID:   github-pat
# Commit:   9ce17705e9c5...
# WRN leaks found: 1
```

Bestand weg, token **gevonden** in de oude commit
`MONGO_PASSWORD=devops123`? **Niet** gevonden: gitleaks kent de **vorm** van tokens, geen wachtwoorden

---

## Toch gelekt?

<style scoped>section { font-size: 28px; }</style>

1. **Geheim ongeldig maken**: nieuw wachtwoord, token intrekken, nieuwe kubeconfig
   Dit is de stap die telt: het oude kan al gekopieerd zijn
2. Nieuw geheim in een Secret of GitHub secret, bestand in `.gitignore`
3. Pas dan de geschiedenis opkuisen (`git filter-repo`)
   Nodig voor F-R4. Twijfel? Vraag het vóór `git push --force`

---

<!-- _class: lead -->

## 3. Veilige images en Trivy

---

## Een veilige Dockerfile

<style scoped>section { font-size: 24px; } pre { font-size: 0.78em; }</style>

```dockerfile
FROM node:22-alpine
RUN apk upgrade --no-cache

ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

COPY --chown=node:node . .
USER node
CMD ["node", "server.js"]
```

Klein + vaste versie · updates · geen devDependencies, geen npm · **niet als root**
`.dockerignore`: `.env`, `.git`, sleutels. Een image is een **publiek pakket**

---

## Trivy: kwetsbaarheden zoeken

<style scoped>section { font-size: 24px; } table { font-size: 21px; }</style>

```bash
trivy image --severity HIGH,CRITICAL dimilan/pet-shelter-backend:latest
```

PetShelter-backend, december 2026: **43** HIGH/CRITICAL

| Waar | # | Oplossing |
|---|---|---|
| Alpine-pakketten (openssl, busybox) | 10 | `apk upgrade` / nieuwste base image |
| **npm zelf** (tar, cross-spawn) | 30 | npm verwijderen: niet nodig om te draaien |
| je dependencies (mongoose) | 3 | `npm update`, `npm audit fix` |

Met de veilige Dockerfile: **3** over

---

## Beoordelen, niet panikeren

<style scoped>section { font-size: 28px; }</style>

- Het meeste zit **niet in jouw code**
- **Herbouw regelmatig**: een oude image heeft altijd opgeloste kwetsbaarheden
- `--ignore-unfixed`: enkel wat al een oplossing heeft
- `tar` kwetsbaar, maar je app pakt nooit archieven uit? **Weinig risico**
- Nul bevindingen is geen doel. **Weten welke ertoe doen** wel

---

## Ook je YAML scannen

<style scoped>section { font-size: 27px; }</style>

```bash
trivy config ../06-Kubernetes/6c-minikube-demo/k8s/backend-deployment.yaml
# Failures: 19 (LOW: 11, MEDIUM: 5, HIGH: 3)
# KSV-0012 (MEDIUM): should set 'securityContext.runAsNonRoot' to true
# KSV-0014 (HIGH):   should set 'securityContext.readOnlyRootFilesystem' ...

trivy config security-demo/backend-secure.yaml
# Failures: 5 (LOW: 3, MEDIUM: 2)
```

Werkt ook op je chart: `trivy config helm/app/`

---

## Trivy in je pipeline

<style scoped>section { font-size: 26px; } pre { font-size: 0.9em; }</style>

Na *Build en push* in de build-job (Les 9):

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

`--exit-code 1`: kritiek en oplosbaar → pipeline **faalt**, geen deploy
Begin met enkel `CRITICAL` · ~30 s per run: let op je minuten

---

<!-- _class: lead -->

## 4. De pod beveiligen

---

## securityContext

<style scoped>section { font-size: 27px; } pre { font-size: 0.9em; }</style>

```yaml
    spec:
      automountServiceAccountToken: false
      securityContext:
        runAsNonRoot: true
        runAsUser: 1000
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: backend
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
          volumeMounts: [{ name: tmp, mountPath: /tmp }]
      volumes: [{ name: tmp, emptyDir: {} }]
```

Geen root · geen sudo · niets wijzigen in de container · geen extra rechten · geen API-token

---

## Wat het tegenhoudt

<style scoped>table { font-size: 23px; }</style>

| Instelling | Houdt tegen |
|---|---|
| `runAsNonRoot` | een image die als root draait |
| `allowPrivilegeEscalation: false` | root worden via `sudo` / setuid |
| `readOnlyRootFilesystem` | een script of programma in je container zetten |
| `capabilities.drop: ALL` | speciale rechten, bv. netwerk afluisteren |
| `automountServiceAccountToken: false` | de Kubernetes API aanspreken |

Schrijft je app naar schijf? `emptyDir` op die map
**Database**: `mongo` start als root → `runAsUser: 999`, eerst in test proberen

---

## Pod Security Admission

<style scoped>section { font-size: 24px; } table { font-size: 22px; }</style>

| Niveau | | Mode | |
|---|---|---|---|
| `privileged` | alles mag | `warn` | waarschuwen |
| `baseline` | gevaarlijkste verboden | `audit` | loggen |
| `restricted` | strengste | `enforce` | **weigeren** |

```bash
kubectl label namespace prod pod-security.kubernetes.io/warn=restricted
kubectl apply -f ../06-Kubernetes/6c-minikube-demo/k8s/backend-deployment.yaml -n prod
# Warning: would violate PodSecurity "restricted:latest": allowPrivilegeEscalation ...
kubectl apply -f security-demo/backend-secure.yaml -n prod    # geen waarschuwing
```

Eerst `warn`, oplossen, dan `enforce`. Enkel op **je eigen** namespaces

---

<!-- _class: lead -->

## 5. Netwerk en toegang

---

## Wat staat er open?

<style scoped>section { font-size: 27px; } table { font-size: 24px; }</style>

| Wat | Les |
|---|---|
| enkel HTTPS, geen NodePorts naar buiten | 8 |
| enkel de backend naar de database (NetworkPolicy) | 10 |
| Grafana en dashboards niet publiek, geen standaardwachtwoord | 12 |

```bash
kubectl get svc -A | grep -E "NodePort|LoadBalancer"
```

Verwacht: enkel Traefik als `LoadBalancer`. Je database? **Dicht**

---

<!-- _class: lead -->

## 6. RBAC: wie mag wat?

---

## Je kubeconfig is cluster-admin

<style scoped>section { font-size: 26px; } table { font-size: 23px; }</style>

Staat als `KUBECONFIG` in GitHub. Pipeline misbruikt → **hele cluster** kwijt

| Object | Wat |
|---|---|
| **ServiceAccount** | account voor een programma (pipeline, pod) |
| **Role** | rechten **binnen één namespace** |
| **RoleBinding** | koppelt Role aan account |
| ClusterRole(Binding) | hetzelfde, voor de hele cluster |

---

## Een deployer enkel voor `prod`

<style scoped>section { font-size: 26px; } pre { font-size: 0.85em; }</style>

```yaml
kind: Role
metadata: { name: deployer, namespace: prod }
rules:
  - apiGroups: ["apps"]
    resources: ["deployments", "statefulsets", "replicasets"]
    verbs: ["get", "list", "watch", "create", "update", "patch", "delete"]
  # ... pods, services, configmaps, secrets, ingresses, HPA's
---
kind: RoleBinding
metadata: { name: deployer, namespace: prod }
subjects: [{ kind: ServiceAccount, name: deployer, namespace: prod }]
roleRef: { kind: Role, name: deployer, apiGroup: rbac.authorization.k8s.io }
```

Volledig: [security-demo/rbac-deployer.yaml](security-demo/rbac-deployer.yaml)

---

## Testen met `auth can-i`

<style scoped>section { font-size: 25px; } pre { font-size: 0.75em; }</style>

```bash
kubectl apply -f security-demo/rbac-deployer.yaml
SA=system:serviceaccount:prod:deployer

kubectl auth can-i create deployments -n prod --as=$SA    # yes
kubectl auth can-i create deployments -n test --as=$SA    # no
kubectl auth can-i delete nodes            --as=$SA       # no
kubectl auth can-i --list -n prod          --as=$SA       # alles wat hij mag
```

Gelekt? Enkel je productie-app, niet je cluster
Trivy waarschuwt nog ("mag Secrets beheren"): een deployer **moet** dat. **Bewuste afweging** → motiveren in je dossier

---

<!-- _class: lead -->

## 7. De pipeline beveiligen

---

## Herhaling Les 9, met het waarom

<style scoped>table { font-size: 21px; }</style>

| Maatregel | Waarom |
|---|---|
| `permissions:` minimaal | `GITHUB_TOKEN` kan niet meer dan nodig |
| actions op **commit-hash** | een tag kan verplaatst worden (`tj-actions`, maart 2025) |
| **Dependabot** | updates en security-fixes als pull request |
| secrets per **environment** | fout in test raakt productie niet |
| secrets via `env:`, nooit in `echo` | `***`-maskering faalt na bv. base64 |
| image-scan met `--exit-code 1` | kritieke kwetsbaarheid komt niet in productie |

---

<!-- _class: lead -->

## 8. Fouten zoeken

---

## Wat je ziet → oorzaak

<style scoped>table { font-size: 19px; }</style>

| Wat je ziet | Oorzaak |
|---|---|
| `CreateContainerConfigError` | Secret of key bestaat niet in deze namespace |
| `container has runAsNonRoot and image will run as root` | geen `USER` in de image → `runAsUser: 1000` |
| `EROFS: read-only file system` | `readOnlyRootFilesystem` → `emptyDir` op die map |
| `would violate PodSecurity "restricted"` | velden in de `securityContext` ontbreken |
| ReplicaSet maakt geen pods | `enforce` weigert ze: `kubectl describe rs` |
| `Forbidden: ... cannot create` | RBAC: `kubectl auth can-i ... --as=...` |
| F-R4 faalt, bestand is al weg | gitleaks scant de geschiedenis |
| vals alarm in gitleaks | `gitleaks:allow` als commentaar of `.gitleaksignore` |
| honderden CVE's | oude base image, npm in de image |

---

<!-- _class: lead -->

## 9. Checklist eindopdracht

---

## In je project

<style scoped>table { font-size: 21px; }</style>

| Wat | Controle |
|---|---|
| `.gitignore`: `.env`, kubeconfig, `*.tfstate`, vanaf commit 1 | F-R4 |
| `gitleaks git -v .` leeg, ook oude commits | F-R4 |
| wachtwoorden enkel in Kubernetes Secrets | Stap 4 |
| GitHub Actions secrets, minimale `permissions` | Stap 4, 9 |
| geen wachtwoorden in values, workflows, logs | Stap 4 |
| images niet als root (`USER`) | verdediging |
| geen NodePorts naar buiten, enkel HTTPS | Stap 8 |
| extra: `securityContext`, Trivy, RBAC-deployer, NetworkPolicy | *Keuzes* |

---

## Dossier en verdediging

<style scoped>section { font-size: 25px; }</style>

**Analysedossier, kop Secrets**
welke geheimen, waar ze staan, hoe je ze aanmaakt, screenshot van `kubectl get secrets` en je GitHub secrets (**zonder** waarden)

**Mogelijke vragen**
- Waar staat het wachtwoord van je database? Waarom daar?
- Is een Kubernetes Secret versleuteld? Wat beschermt het dan?
- Iemand heeft je `KUBECONFIG`-secret. Wat kan hij? Hoe beperk je dat?
- Per ongeluk een wachtwoord gecommit: wat doe je, in welke volgorde?
- Draait je backend als root? (`kubectl exec deploy/backend -- id`)

---

## Verder kijken

<style scoped>table { font-size: 23px; }</style>

| Tool | Wat |
|---|---|
| **Sealed Secrets**, **SOPS** | Secrets versleuteld in git |
| **External Secrets**, **Vault** | geheimen centraal, automatisch als Secret |
| **Kyverno**, **OPA Gatekeeper** | eigen regels afdwingen |
| **Falco** | waarschuwt bij verdacht gedrag in een container |
| **cosign**, SBOM | images ondertekenen, onderdelen oplijsten |

<!-- {% endraw %} -->
