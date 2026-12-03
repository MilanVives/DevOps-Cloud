---
marp: true
theme: gaia
paginate: true
header: 'Les 10 – Service Mesh & Microservices'
footer: 'DevOps & Cloud Infrastructure'
---

<!-- _class: lead -->

# Les 10 — Service Mesh & Microservices

Hoe je services veilig en betrouwbaar met elkaar praten

Notities: [service-mesh.md](service-mesh.md) · YAML: [mesh-demo/](mesh-demo/)

---

## Agenda

<style scoped>section { font-size: 28px; }</style>

1. Monoliet of microservices
2. Hoe vinden services elkaar?
3. Wat Kubernetes niet doet
4. Wat is een service mesh?
5. Istio en Linkerd
6. Demo: Istio op Minikube
7. Fouten zoeken
8. **Moet je een mesh gebruiken?** (en je eindopdracht)

---

<!-- _class: lead -->

## 1. Monoliet of microservices

---

## Twee manieren om een app te bouwen

<style scoped>section { font-size: 26px; } pre { font-size: 0.9em; }</style>

```
Monoliet                          Microservices (PetShelter)

+---------------------+           +----------+  HTTP  +---------+  TCP  +----------+
| UI + logica + data  |           | frontend | -----> | backend | ----> | database |
|  (functie-aanroep)  |           +----------+        +---------+       +----------+
+---------------------+
```

- **Monoliet**: één programma, delen roepen elkaar aan als functies
- **Microservices**: kleine services met elk één taak, praten **over het netwerk**

Je PetShelter is, in het klein, een microservices-app

---

## Voor- en nadelen

<style scoped>table { font-size: 22px; }</style>

| | Monoliet | Microservices |
|---|---|---|
| Deployen | alles samen | elke service apart |
| Schalen | alles samen | enkel wat druk is (Les 13) |
| Fout in één deel | kan alles platleggen | blijft (liefst) beperkt |
| Technologie | één taal | per service te kiezen |
| Communicatie | functie-aanroep: snel, betrouwbaar | **netwerk: trager, kan falen** |
| Fouten zoeken | één log, één proces | **verspreid over veel pods** |

Niet automatisch beter: je ruilt **eenvoud** in voor **flexibiliteit**

---

<!-- _class: lead -->

## 2. Hoe vinden services elkaar?

---

## Service + DNS (Les 6b)

<style scoped>section { font-size: 26px; } table { font-size: 23px; }</style>

Pod-IP's veranderen → je verwijst naar een **Service-naam**

```yaml
env:
  - name: MONGO_HOST
    value: database
```

| Naam | Werkt vanuit |
|---|---|
| `database` | dezelfde namespace |
| `database.prod` | elke namespace |
| `database.prod.svc.cluster.local` | elke namespace (volledig) |

Gratis: **discovery**, **load balancing**, enkel naar pods die **Ready** zijn

---

## Eindopdracht: één chart, twee namespaces

<style scoped>section { font-size: 28px; }</style>

`http://backend:5000` in je frontend:

- in namespace `test` → de **test**-backend
- in namespace `prod` → de **productie**-backend

DNS zoekt eerst in de **eigen namespace**

Daarom hoeft er geen enkele URL in `values-test.yaml` of `values-prod.yaml`

---

<!-- _class: lead -->

## 3. Wat Kubernetes niet doet

---

## Wat ontbreekt er?

<style scoped>table { font-size: 22px; }</style>

| Probleem | Bij PetShelter |
|---|---|
| **geen versleuteling** | backend → database in platte tekst tussen de nodes, wachtwoord inbegrepen |
| **iedereen mag met iedereen** | een gehackte frontend-pod kan de database aanspreken |
| **geen retries/timeouts** | backend herstart: frontend krijgt meteen een fout |
| **weinig zicht** | de site is traag, maar welke stap? |
| **geen fijne verkeerssturing** | 10% van de gebruikers naar de nieuwe versie (*canary*) |

---

## Eerst zonder mesh

<style scoped>section { font-size: 26px; } pre { font-size: 0.9em; }</style>

Retries in je code · Prometheus (Les 12) · probes · en een **NetworkPolicy**:

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: database-only-backend
spec:
  podSelector:
    matchLabels: { app: database }      # geldt voor de database
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector:
            matchLabels: { app: backend }   # enkel de backend mag binnen
      ports:
        - port: 27017
```

Enkel als je **netwerkplugin** ze afdwingt (Calico, Cilium, k3s). Anders: stil genegeerd

---

<!-- _class: lead -->

## 4. Wat is een service mesh?

---

## Een proxy naast elke container

<style scoped>section { font-size: 25px; } pre { font-size: 0.9em; }</style>

```
            Control plane (istiod)
     configuratie, certificaten, regels
        |               |              |
        v               v              v
+---------------+ +---------------+ +---------------+
| frontend      | | backend       | | database      |
| +-----------+ | | +-----------+ | | +-----------+ |
| |   proxy   |=====|   proxy   |=====|   proxy   | |
| +-----------+ | | +-----------+ | | +-----------+ |
+---------------+ +---------------+ +---------------+
              Data plane: === is versleuteld (mTLS)
```

- **Sidecar**: al het verkeer gaat door de proxy, je app merkt niets
- **Data plane**: de proxies doen het werk · **Control plane**: configureert ze

---

## Wat de mesh je geeft

<style scoped>section { font-size: 28px; }</style>

Zonder één regel code te wijzigen:

- **mTLS**: versleuteld, en beide kanten tonen een certificaat → de database weet **wie** belt
- **toegang**: "enkel de backend mag naar de database"
- **retries en timeouts**
- **metrics** per verbinding: requests/s, fouten, duur
- **verkeer sturen**: 90% naar v1, 10% naar v2

---

## Ingress of mesh?

<style scoped>table { font-size: 24px; }</style>

| | Ingress (Traefik, Les 8) | Service mesh |
|---|---|---|
| Verkeer | **buiten → cluster** (north-south) | **tussen services** (east-west) |
| Proxies | een paar, aan de rand | één per pod |
| Werk | HTTPS, domein, routes | mTLS, toegang, retries, metrics |

Ze vullen elkaar aan: een mesh vervangt je ingress **niet**

---

<!-- _class: lead -->

## 5. Istio en Linkerd

---

## De twee bekendste

<style scoped>table { font-size: 23px; }</style>

| | **Istio** | **Linkerd** |
|---|---|---|
| Proxy | Envoy (C++) | eigen proxy in Rust, heel licht |
| Functies | heel veel | de basis |
| Moeilijkheid | veel begrippen en YAML | snel aan de slag |
| Let op | | open source enkel *edge*-releases |

**Istio ambient mode** (sinds 2024): geen sidecar per pod, één proxy per node. Spaart geheugen

---

## Wat het kost

<style scoped>section { font-size: 28px; }</style>

Een Istio-sidecar vraagt standaard **100m CPU + 128Mi** als request, **per pod**

- 10 pods → een volle CPU en > 1 GB, enkel voor proxies
- plus de control plane
- op 3 kleine nodes: **veel**

Les 13: requests bepalen hoeveel pods er op een node **passen**

---

<!-- _class: lead -->

## 6. Demo: Istio op Minikube

---

## Installeren

<style scoped>pre { font-size: 0.9em; }</style>

```bash
minikube start --cpus 4 --memory 6g

curl -L https://istio.io/downloadIstio | sh -
cd istio-1.*
export PATH=$PWD/bin:$PATH
cd ..

istioctl install --set profile=demo -y
kubectl get pods -n istio-system

# automatisch een sidecar in elke nieuwe pod in "default"
kubectl label namespace default istio-injection=enabled
```

---

## PetShelter met sidecars

<style scoped>pre { font-size: 0.9em; } section { font-size: 26px; }</style>

```bash
kubectl create secret generic db-credentials \
  --from-literal=DB_USER=admin --from-literal=DB_PASSWORD=devops123
kubectl apply -f mesh-demo/petshelter.yaml

kubectl get pods
# backend-6d8f...-x2k9q       2/2     Running
# database-5c7b...-q8r4n      2/2     Running
# frontend-7f9c...-m3v7p      2/2     Running
```

**`2/2`**: jouw app + `istio-proxy`
Pods van vóór het label: `kubectl rollout restart deployment`

Elke service een eigen **ServiceAccount** = zijn identiteit in de mesh

---

## Kijken met Kiali

<style scoped>section { font-size: 27px; }</style>

```bash
kubectl apply -f istio-1.*/samples/addons/prometheus.yaml
kubectl apply -f istio-1.*/samples/addons/kiali.yaml
istioctl dashboard kiali
kubectl port-forward svc/frontend 3000:3000     # andere terminal, site laden
```

*Traffic Graph* → namespace `default`

- frontend → backend → database, met requests/s en fouten per pijl
- *Display → Security*: **slotje** = mTLS, vanzelf

---

## Enkel nog mTLS

<style scoped>pre { font-size: 0.9em; } section { font-size: 25px; }</style>

Standaard *permissive*: platte tekst mag nog. Een pod **zonder** sidecar:

```bash
kubectl run mongo-test --rm -it --restart=Never --image=mongo:7 \
  --labels="sidecar.istio.io/inject=false" -- \
  mongosh mongodb://database:27017 --eval "db.runCommand({ ping: 1 })"
# { ok: 1 }   iedereen kan met je database praten
```

```yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata: { name: default, namespace: default }
spec:
  mtls:
    mode: STRICT
```

`kubectl apply -f mesh-demo/mtls-strict.yaml` → dezelfde test: **verbindingsfout**

---

## Enkel de backend naar de database

<style scoped>pre { font-size: 0.9em; } section { font-size: 26px; }</style>

```yaml
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata:
  name: database-only-backend
spec:
  selector:
    matchLabels: { app: database }
  action: ALLOW
  rules:
    - from:
        - source:
            principals: ["cluster.local/ns/default/sa/backend"]
```

Eén `ALLOW`-regel → al de rest geweigerd. De site werkt nog
NetworkPolicy: **labels** · Istio: **identiteit** uit het certificaat

---

## Retries en timeout

<style scoped>pre { font-size: 0.9em; } section { font-size: 26px; }</style>

```yaml
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata:
  name: backend
spec:
  hosts: [backend]
  http:
    - route:
        - destination: { host: backend }
      timeout: 5s
      retries:
        attempts: 3
        perTryTimeout: 2s
        retryOn: 5xx,connect-failure
```

De proxy naast de frontend doet het, niet je Node.js-code
Zelfde `VirtualService` + `weight`: **canary** (90/10)

---

## Opruimen

```bash
kubectl delete -f mesh-demo/
kubectl delete secret db-credentials
kubectl label namespace default istio-injection-
istioctl uninstall --purge -y
kubectl delete namespace istio-system
```

---

<!-- _class: lead -->

## 7. Fouten zoeken

---

## Wat je ziet → oorzaak

<style scoped>table { font-size: 21px; }</style>

| Wat je ziet | Oorzaak |
|---|---|
| `1/1` in plaats van `2/2` | namespace niet gelabeld, of pods van vóór het label |
| `Pending` na de mesh | sidecars vragen extra CPU/geheugen: nodes vol |
| na `STRICT` werkt iets niet meer | die pod heeft geen sidecar |
| `RBAC: access denied` / verbinding verbroken | `AuthorizationPolicy` weigert: klopt de ServiceAccount? |
| Kiali zonder pijlen | geen verkeer, of geen Prometheus-addon |

```bash
istioctl analyze                  # fouten in je Istio-config
istioctl proxy-status             # hebben alle proxies de laatste config?
kubectl logs deploy/backend -c istio-proxy
```

---

<!-- _class: lead -->

## 8. Moet je een mesh gebruiken?

---

## Ja of (nog) niet

<style scoped>table { font-size: 23px; }</style>

| Gebruik een mesh als | Laat hem weg als |
|---|---|
| tientallen services | een paar services |
| versleuteling binnen de cluster **verplicht** (bank, zorg) | kleine cluster, elke MB telt |
| canary, A/B | team leert nog Kubernetes |
| veel teams, elk hun services | NetworkPolicy + Prometheus volstaan |

---

## Je eindopdracht

<style scoped>section { font-size: 25px; }</style>

3 services op 3 kleine nodes: een mesh is **niet gevraagd** en meer last dan winst

Wat je wel gebruikt:
- **Service-namen**: `http://backend:...`, `database`. Nooit een IP of NodePort
- **Eén chart, twee namespaces**: dezelfde namen werken in test en prod
- **NetworkPolicy** op je database: mooie extra, vermelden onder *Keuzes*
- **Ingress vs mesh**: Traefik/Cloudflare = verkeer van buiten naar binnen

**Mogelijke vragen**
- Hoe vindt je frontend je backend? En als die pod herstart?
- Is het verkeer backend → database versleuteld? Hoe zou je dat oplossen?
- Verschil tussen je ingress en een service mesh?

---

## Samenvatting

<style scoped>table { font-size: 22px; }</style>

| Begrip | In één zin |
|---|---|
| **Microservices** | kleine services over het netwerk: flexibel, maar complexer |
| **Service + DNS** | vaste naam voor een groep pods, met load balancing |
| **NetworkPolicy** | welke pods met welke pods mogen praten |
| **Service mesh** | proxy naast elke container: versleutelt, meet, regelt, stuurt |
| **mTLS** | versleuteling, beide kanten met een certificaat |
| **Ingress vs mesh** | buiten → binnen / tussen services |
| **Istio / Linkerd** | veel functies / licht en eenvoudig |
