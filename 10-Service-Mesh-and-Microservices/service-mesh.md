# Les 10 - Service Mesh & Microservices

## Waar gaat deze les over?

Je PetShelter bestaat uit drie services: een frontend, een backend en een database. Elk in een eigen container, elk
apart te deployen en te schalen. Dat is, in het klein, een **microservices**-architectuur.

Zodra services over het netwerk met elkaar praten, krijg je nieuwe vragen:

- Hoe vindt de frontend de backend, als pods voortdurend komen en gaan?
- Is het verkeer tussen de pods versleuteld? Mag elke pod zomaar met de database praten?
- Wat als de backend even traag is of een fout geeft?
- Waar gaat een request traag: in de frontend, de backend of de database?

Kubernetes lost een deel daarvan op. Een **service mesh** lost de rest op, zonder dat je je code moet aanpassen. Maar
een mesh kost ook iets: extra geheugen, extra CPU en extra complexiteit.

**Na deze les kan je:**
- de voor- en nadelen van microservices tegenover een monoliet uitleggen;
- uitleggen hoe services elkaar vinden in Kubernetes (Service en DNS) en wat er dan nog ontbreekt;
- uitleggen wat een service mesh is: sidecar-proxy, data plane en control plane;
- het verschil uitleggen tussen een ingress (verkeer **naar** je cluster) en een mesh (verkeer **binnen** je cluster);
- Istio installeren op Minikube en mTLS, een toegangsregel en retries tonen;
- beslissen wanneer een mesh de moeite waard is, en wanneer niet.

> **Eindopdracht.** Een service mesh is **niet** verplicht in je eindopdracht, en op 3 kleine nodes ook af te raden.
> Wat je in deze les leert over Services, DNS en wie met wie mag praten, gebruik je wel: je frontend vindt je backend
> via een Service-naam, in test en productie. Zie sectie 8.

Voorbeeldbestanden: [mesh-demo/](mesh-demo/). Voer de commando's uit in de map `10-Service-Mesh-and-Microservices`
van de cursusrepository.

---

## 1. Monoliet of microservices

**Monoliet**: de hele applicatie is één programma. De webpagina's, de logica en de toegang tot de database zitten in
dezelfde code en roepen elkaar aan als gewone functies.

**Microservices**: de applicatie is opgesplitst in kleine services die elk één taak hebben en via het netwerk (HTTP,
gRPC, een wachtrij) met elkaar praten.

```
Monoliet                          Microservices (PetShelter)

+---------------------+           +----------+  HTTP  +---------+  TCP  +----------+
| UI + logica + data  |           | frontend | -----> | backend | ----> | database |
|  (functie-aanroep)  |           +----------+        +---------+       +----------+
+---------------------+
```

| | Monoliet | Microservices |
|---|---|---|
| Deployen | alles samen | elke service apart |
| Schalen | alles samen | enkel wat druk is (bv. enkel de backend, [Les 13](../13-Scalability/)) |
| Een fout in één deel | kan alles platleggen | blijft (liefst) beperkt tot die service |
| Technologie | één taal, één framework | per service te kiezen |
| Communicatie | functie-aanroep: snel en betrouwbaar | over het netwerk: trager, kan falen |
| Fouten zoeken | één log, één proces | logs en requests verspreid over veel pods |
| Geschikt voor | kleine teams, nieuwe projecten | grote applicaties, meerdere teams |

Microservices zijn **niet automatisch beter**. Je ruilt eenvoud in voor flexibiliteit. Veel bedrijven beginnen met een
monoliet en splitsen pas op als het nodig is. De nadelen in de onderste rijen van de tabel zijn precies waar een service
mesh bij helpt.

---

## 2. Hoe vinden services elkaar in Kubernetes?

Dit ken je al uit [Les 6b](../06-Kubernetes/6b-kubernetes-fundamentals.md). Pods krijgen bij elke herstart een nieuw
IP-adres, dus je verwijst nooit naar een pod-IP. Je zet er een **Service** voor, en die krijgt een vaste **DNS-naam**:

```yaml
# de backend vindt de database via de naam van de Service
env:
  - name: MONGO_HOST
    value: database
```

| Naam | Werkt vanuit |
|---|---|
| `database` | dezelfde namespace |
| `database.prod` | elke namespace |
| `database.prod.svc.cluster.local` | elke namespace (de volledige naam) |

Kubernetes geeft je hiermee al:

- **service discovery**: een vaste naam, ook als de pods veranderen;
- **load balancing**: de Service verdeelt de verbindingen over alle pods die `Ready` zijn;
- **gezondheid**: een pod waarvan de `readinessProbe` faalt, krijgt geen verkeer meer.

> **Eindopdracht.** Daarom kan je dezelfde Helm chart in `test` en `prod` installeren zonder één URL te wijzigen:
> `http://backend:5000` wijst in de namespace `test` naar de test-backend en in `prod` naar de productie-backend.

---

## 3. Wat Kubernetes niet voor je doet

| Probleem | Voorbeeld bij PetShelter |
|---|---|
| **Geen versleuteling** | het verkeer van backend naar database gaat in platte tekst over het netwerk tussen de nodes, wachtwoord inbegrepen |
| **Iedereen mag met iedereen praten** | een gehackte frontend-pod kan rechtstreeks de database aanspreken |
| **Geen retries of timeouts** | de backend herstart even: de frontend krijgt meteen een fout. Of de database hangt: de frontend wacht eindeloos. |
| **Weinig zicht** | de site is traag, maar welke stap? Welke service geeft de meeste fouten? |
| **Geen fijne verkeerssturing** | 10% van de gebruikers naar een nieuwe versie sturen (*canary*) gaat niet met een gewone Service |

### Eerst: wat kan zonder mesh?

Een deel los je op met wat je al hebt:

| Probleem | Zonder mesh |
|---|---|
| wie mag met wie praten | een **NetworkPolicy** (zie hieronder) |
| retries en timeouts | in je eigen code (bv. een timeout op `fetch`) |
| zicht | **Prometheus en Grafana** ([Les 12](../12-Monitoring/)), logs met `kubectl logs` |
| gezondheid | `readinessProbe` en `livenessProbe` |

Een NetworkPolicy die enkel de backend toelaat tot de database
([mesh-demo/networkpolicy-database.yaml](mesh-demo/networkpolicy-database.yaml)):

```yaml
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: database-only-backend
spec:
  podSelector:
    matchLabels:
      app: database          # deze regel geldt voor de database-pods
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: backend   # enkel pods met dit label mogen binnen
      ports:
        - port: 27017
```

Let op: een NetworkPolicy werkt enkel als je **netwerkplugin** ze afdwingt (Calico, Cilium, de ingebouwde in k3s, ...).
Anders wordt ze zonder foutmelding genegeerd. Op Minikube start je daarvoor met `minikube start --cni=calico`.

Voor veel projecten is dit genoeg. Een mesh wordt pas interessant als je veel services hebt, versleuteling **verplicht**
is, of je verkeer fijn wil sturen.

---

## 4. Wat is een service mesh?

### Het idee: een proxy naast elke container

Een service mesh zet naast elke container van je applicatie een kleine **proxy**: een *sidecar*. Al het verkeer van en
naar je container gaat door die proxy. Je app merkt daar niets van: hij praat nog altijd gewoon met
`http://backend:5000`.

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

| Deel | Wat |
|---|---|
| **Data plane** | alle proxies samen. Zij doen het echte werk: versleutelen, retries, metrics, ... |
| **Control plane** | de "baas": deelt certificaten uit en stuurt de regels die jij schrijft naar alle proxies |

Omdat elke request door twee proxies gaat (bij de verzender en bij de ontvanger), kan de mesh:

- **versleutelen** met **mTLS** (*mutual TLS*): beide kanten tonen een certificaat. Zo weet de database ook **wie** er
  belt, niet enkel dat het verkeer versleuteld is;
- **toegang regelen**: "enkel de backend mag met de database praten", op basis van die identiteit;
- **retries en timeouts** toevoegen, zonder code te wijzigen;
- **meten**: requests per seconde, foutpercentage en duur per service, voor elke verbinding;
- **verkeer sturen**: 90% naar versie 1, 10% naar versie 2.

### Ingress of mesh?

Beide zijn proxies, maar ze staan op een andere plaats:

| | Ingress controller (Traefik, [Les 8](../08-Ingress-and-Reverse-Proxies/)) | Service mesh |
|---|---|---|
| Verkeer | van **buiten** naar je cluster (*north-south*) | **tussen** je services (*east-west*) |
| Aantal proxies | een paar, aan de rand van je cluster | één per pod |
| Typisch werk | HTTPS-certificaat, domeinnaam, routes naar Services | mTLS, toegang, retries, metrics per verbinding |

Ze vullen elkaar aan. Een mesh vervangt je ingress niet.

---

## 5. Istio en Linkerd

| | **Istio** | **Linkerd** |
|---|---|---|
| Proxy | Envoy (C++) | eigen proxy in Rust, heel licht |
| Functies | heel veel: mTLS, toegang, verkeerssturing, canary, ... | de basis: mTLS, retries, metrics, verkeerssplitsing |
| Moeilijkheid | veel nieuwe begrippen en YAML | weinig configuratie, snel aan de slag |
| Gebruik | de meest gebruikte mesh | populair voor kleinere setups |
| Let op | | open source enkel nog als *edge*-release, stabiele versies via Buoyant |

Istio heeft sinds 2024 ook een **ambient mode** zonder sidecar in elke pod: één proxy per node doet de versleuteling, en
enkel waar je meer nodig hebt komt er een extra proxy. Dat spaart veel geheugen. In deze les gebruiken we de klassieke
sidecar-mode, omdat je daar goed ziet wat er gebeurt.

### Wat het kost

Een sidecar vraagt standaard **100m CPU en 128Mi geheugen** als request, **per pod**. Met 10 pods is dat een volle CPU
en meer dan 1 GB geheugen, enkel voor de proxies, plus de control plane. Op een cluster met 3 kleine nodes is dat veel.
Herinner je uit [Les 13](../13-Scalability/): requests bepalen hoeveel pods er op een node passen.

---

## 6. Demo: Istio op Minikube

### Installeren

```bash
minikube start --cpus 4 --memory 6g

curl -L https://istio.io/downloadIstio | sh -    # downloadt de laatste versie in een map istio-1.x.y
cd istio-1.*
export PATH=$PWD/bin:$PATH                       # istioctl in je PATH
cd ..
istioctl version

istioctl install --set profile=demo -y           # control plane (istiod) en een ingress gateway
kubectl get pods -n istio-system                 # istiod Running
```

Zeg Istio dat het in de namespace `default` automatisch een sidecar mag toevoegen:

```bash
kubectl label namespace default istio-injection=enabled
```

### PetShelter met sidecars

```bash
kubectl create secret generic db-credentials \
  --from-literal=DB_USER=admin --from-literal=DB_PASSWORD=devops123
kubectl apply -f mesh-demo/petshelter.yaml

kubectl get pods
# NAME                        READY   STATUS    RESTARTS
# backend-6d8f...-x2k9q       2/2     Running   0
# database-5c7b...-q8r4n      2/2     Running   0
# frontend-7f9c...-m3v7p      2/2     Running   0
```

`2/2`: elke pod heeft nu **twee** containers: jouw app en `istio-proxy`. Bestonden de pods al vóór het label? Dan
krijgen ze pas een sidecar na een herstart: `kubectl rollout restart deployment`.

```bash
kubectl port-forward svc/frontend 3000:3000      # http://localhost:3000: voeg een paar dieren toe
```

In [petshelter.yaml](mesh-demo/petshelter.yaml) krijgen frontend en backend elk een eigen **ServiceAccount**. Dat is
hun identiteit in de mesh: het certificaat van de backend zegt "ik ben `cluster.local/ns/default/sa/backend`".

### Kijken: Kiali

Istio levert een paar extra's mee, waaronder Prometheus en **Kiali**, een dashboard dat de mesh tekent:

```bash
kubectl apply -f istio-1.*/samples/addons/prometheus.yaml
kubectl apply -f istio-1.*/samples/addons/kiali.yaml
istioctl dashboard kiali
```

Open *Traffic Graph*, kies de namespace `default` en laad de site een paar keer opnieuw. Je ziet
frontend → backend → database, met requests per seconde en foutpercentage op elke pijl. Zet onder *Display* ook
*Security* aan: een slotje betekent dat de verbinding met mTLS versleuteld is. Dat deed Istio vanzelf, zonder één regel
in je code.

### Enkel nog mTLS

Standaard staat Istio in *permissive*-mode: versleuteld als beide kanten een sidecar hebben, platte tekst als dat niet
zo is. Test het met een pod **zonder** sidecar:

```bash
kubectl run mongo-test --rm -it --restart=Never --image=mongo:7 \
  --labels="sidecar.istio.io/inject=false" -- \
  mongosh mongodb://database:27017 --eval "db.runCommand({ ping: 1 })"
# { ok: 1 }   een pod buiten de mesh kan zomaar met je database praten
```

Zet de namespace nu op *strict* ([mesh-demo/mtls-strict.yaml](mesh-demo/mtls-strict.yaml)):

```yaml
apiVersion: security.istio.io/v1
kind: PeerAuthentication
metadata:
  name: default
  namespace: default
spec:
  mtls:
    mode: STRICT        # enkel nog verkeer met een geldig mesh-certificaat
```

```bash
kubectl apply -f mesh-demo/mtls-strict.yaml
# dezelfde mongo-test nog eens: nu een verbindingsfout
```

De site werkt nog: frontend, backend en database hebben allemaal een sidecar en een certificaat.

### Wie mag met de database praten?

Met mTLS weet de database **wie** er belt. Daarop kan je een regel zetten
([mesh-demo/database-only-backend.yaml](mesh-demo/database-only-backend.yaml)):

```yaml
apiVersion: security.istio.io/v1
kind: AuthorizationPolicy
metadata:
  name: database-only-backend
  namespace: default
spec:
  selector:
    matchLabels:
      app: database                 # geldt voor de database
  action: ALLOW
  rules:
    - from:
        - source:
            principals: ["cluster.local/ns/default/sa/backend"]   # enkel de backend
```

```bash
kubectl apply -f mesh-demo/database-only-backend.yaml
```

Zodra er een `ALLOW`-regel bestaat voor de database, wordt al de rest geweigerd. De backend werkt nog (de site toont
je dieren), maar ook een gehackte frontend-pod kan de database niet meer bereiken. Vergelijk met de NetworkPolicy uit
sectie 3: die kijkt naar **labels** van pods, Istio naar de **identiteit** in het certificaat.

### Retries en een timeout

[mesh-demo/backend-timeout-retry.yaml](mesh-demo/backend-timeout-retry.yaml):

```yaml
apiVersion: networking.istio.io/v1
kind: VirtualService
metadata:
  name: backend
spec:
  hosts:
    - backend
  http:
    - route:
        - destination:
            host: backend
      timeout: 5s               # nooit langer dan 5 s wachten
      retries:
        attempts: 3             # bij een fout tot 3 keer opnieuw proberen
        perTryTimeout: 2s
        retryOn: 5xx,connect-failure
```

```bash
kubectl apply -f mesh-demo/backend-timeout-retry.yaml
```

Elke request van de frontend naar de backend krijgt nu een timeout en tot 3 nieuwe pogingen. De proxy naast de
frontend doet dat, niet je Node.js-code.

Met dezelfde `VirtualService` kan je ook verkeer verdelen over twee versies (bv. 90% naar `v1`, 10% naar `v2`) voor een
*canary release*. Dat vraagt een tweede Deployment en een `DestinationRule`: zie de
[Istio-documentatie](https://istio.io/latest/docs/tasks/traffic-management/traffic-shifting/).

### Opruimen

```bash
kubectl delete -f mesh-demo/
kubectl delete secret db-credentials
kubectl label namespace default istio-injection-
istioctl uninstall --purge -y
kubectl delete namespace istio-system
```

---

## 7. Fouten zoeken

| Wat je ziet | Oorzaak | Oplossing |
|---|---|---|
| pods tonen `1/1` in plaats van `2/2` | namespace niet gelabeld, of pods bestonden al | `kubectl get ns --show-labels`, daarna `kubectl rollout restart deployment` |
| pods blijven `Pending` na het toevoegen van de mesh | de sidecars vragen extra CPU/geheugen, de nodes zijn vol | `kubectl describe pod`: `Insufficient cpu/memory`. Grotere nodes of minder replicas. |
| na `STRICT` werkt een service niet meer | die pod heeft geen sidecar (bv. in een andere namespace) | sidecar toevoegen, of die namespace `PERMISSIVE` laten |
| `RBAC: access denied` of een verbroken verbinding | een `AuthorizationPolicy` weigert het verkeer | `kubectl get authorizationpolicy -A`, klopt de ServiceAccount in `principals`? |
| Kiali toont geen pijlen | geen verkeer, of Prometheus-addon niet geïnstalleerd | de site een paar keer laden, `kubectl get pods -n istio-system` |

Handige commando's:

```bash
istioctl analyze                          # controleert je Istio-configuratie op fouten
istioctl proxy-status                     # hebben alle proxies de laatste config?
kubectl logs deploy/backend -c istio-proxy
```

---

## 8. Moet je een mesh gebruiken?

| Gebruik een mesh als | Laat hem (nog) weg als |
|---|---|
| je veel services hebt (tientallen) | je een paar services hebt |
| versleuteling binnen de cluster verplicht is (bank, overheid, zorg) | je cluster klein is en elke MB telt |
| je verkeer fijn wil sturen (canary, A/B) | je team nog Kubernetes aan het leren is |
| verschillende teams elk hun services beheren | NetworkPolicies en Prometheus volstaan |

> **Eindopdracht.** Je PetShelter heeft 3 services op 3 kleine nodes: een mesh is daar meer last dan winst, en hij is
> niet gevraagd. Wat je wel gebruikt uit deze les:
>
> - **Service-namen en DNS**: je frontend praat met `http://backend:...`, je backend met `database`. Nooit een IP-adres
>   of een NodePort.
> - **Eén chart, meerdere namespaces**: dezelfde namen werken in `test` en `prod`, omdat DNS binnen de namespace zoekt.
> - **Wie mag met wie praten**: een NetworkPolicy op je database is een mooie extra, als je cluster ze afdwingt.
>   Vermeld het in je analysedossier onder *Keuzes*.
> - **Ingress tegenover mesh**: je Traefik of Cloudflare tunnel regelt het verkeer van buiten naar binnen.
>
> Mogelijke vragen op de mondelinge verdediging:
>
> - Hoe vindt je frontend je backend? Wat als de backend-pod herstart en een nieuw IP krijgt?
> - Waarom werkt dezelfde `BACKEND_URL` in test en in productie?
> - Is het verkeer tussen je backend en je database versleuteld? Hoe zou je dat oplossen?
> - Wat is het verschil tussen je ingress en een service mesh?

---

## Samenvatting

| Begrip | In één zin |
|---|---|
| **Microservices** | een applicatie opgesplitst in kleine services die over het netwerk praten: flexibel, maar complexer |
| **Service + DNS** | een vaste naam voor een groep pods, met load balancing. Ingebouwd in Kubernetes. |
| **NetworkPolicy** | Kubernetes-regel "welke pods mogen met welke pods praten", als je netwerkplugin ze afdwingt |
| **Service mesh** | een proxy naast elke container die versleutelt, meet, regelt en stuurt, zonder codewijziging |
| **Data plane / control plane** | de proxies die het werk doen / de component die ze configureert |
| **mTLS** | versleuteling waarbij beide kanten zich met een certificaat bekendmaken |
| **Ingress vs mesh** | verkeer van buiten naar binnen / verkeer tussen je services |
| **Istio / Linkerd** | de twee bekendste meshes: veel functies / licht en eenvoudig |
