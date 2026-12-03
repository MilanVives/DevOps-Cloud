# Les 13 - Schaalbaarheid

<!-- {% raw %} -->

## Waar gaat deze les over?

Je PetShelter draait in de cloud. Wat gebeurt er als er plots tien keer zoveel bezoekers komen? En als een node
uitvalt? Met één pod per service is het antwoord in beide gevallen: je site wordt traag of ligt plat.

In deze les maak je je applicatie **schaalbaar**:

- meerdere kopieën (replicas) van je services;
- verspreid over **verschillende nodes**, zodat het uitvallen van één node geen probleem is;
- en een **HorizontalPodAutoscaler** die automatisch pods bijzet als het druk wordt, en ze weer weghaalt als het rustig
  is.

**Na deze les kan je:**
- het verschil uitleggen tussen verticaal en horizontaal schalen, en waarom een service stateless moet zijn om horizontaal
  te schalen;
- pods over nodes verspreiden met `topologySpreadConstraints`;
- uitleggen waarom de HPA `resources.requests` en de metrics-server nodig heeft;
- een HPA schrijven, belasten met `hey` of `k6` en zien opschalen;
- de typische fouten herkennen (`<unknown>`, `Pending`, alles op één node).

> **Eindopdracht.** Deze les is rechtstreeks een onderdeel van je eindopdracht. Stap 7 (Schaalbaarheid) en het
> uitsluitingscriterium "Schaalbaar" vragen: frontend en backend met **minstens 2 replicas**, **verspreid over de nodes**
> met `topologySpreadConstraints`, en een **HPA** op de backend die aantoonbaar opschaalt. De automatische controles
> F-R2 en F-R3 kijken dit na. Sectie 8 is een checklist.

Voorbeeldbestanden: [hpa-demo/](hpa-demo/). Voer de commando's uit in de map `13-Scalability` van de
cursusrepository.

---

## 1. Verticaal of horizontaal schalen

| | Verticaal (*scale up*) | Horizontaal (*scale out*) |
|---|---|---|
| Wat | een **grotere** machine of pod: meer CPU en geheugen | **meer** pods of machines |
| Voorbeeld | `cpu: 500m` wordt `cpu: 2` | 2 replicas worden 6 replicas |
| Grens | de grootste machine die je kan kopen | bijna geen |
| Valt er één uit? | alles plat | de andere nemen over |
| In Kubernetes | requests/limits aanpassen (pod herstart) | `replicas`, **HPA** |

In Kubernetes schaal je bijna altijd **horizontaal**. Dat lukt enkel als je service **stateless** is: een pod bewaart
zelf niets, alles staat in de database. Dan maakt het niet uit welke pod een request krijgt.

| PetShelter | Stateless? | Horizontaal schalen? |
|---|---|---|
| frontend | ja | ja |
| backend | ja (alles zit in MongoDB) | ja |
| database (MongoDB) | **nee**: de data staat op een volume | **nee**: twee pods met elk hun eigen data geeft twee verschillende databases |

Daarom zegt de eindopdracht "elke Deployment **behalve de database**". Een database schalen kan wel (replica sets,
een managed database bij je cloudprovider), maar dat valt buiten deze cursus.

---

## 2. Met de hand schalen

```bash
kubectl scale deployment backend --replicas=3
kubectl get pods -o wide        # kolom NODE: waar draaien ze?
```

Dit werkt meteen, maar het is een **manuele wijziging**: de volgende `helm upgrade` (of je CI/CD-pipeline) zet het
aantal terug op wat in je values-bestand staat. In je project hoort het aantal dus in `values-prod.yaml`:

```yaml
# values-prod.yaml
replicas:
  frontend: 2
  backend: 2
```

Kubernetes zet de nieuwe pods achter dezelfde **Service**. Requests naar `backend:5000` worden vanzelf over alle
backend-pods verdeeld. Je hoeft niets te veranderen aan de frontend.

---

## 3. Verspreiden over nodes: `topologySpreadConstraints`

Twee replicas op **dezelfde node** helpen niet als die node uitvalt. De scheduler zet pods standaard waar er plaats is,
en dat kan perfect twee keer dezelfde node zijn. Met `topologySpreadConstraints` vraag je om ze te spreiden:

```yaml
spec:
  template:
    spec:
      topologySpreadConstraints:
        - maxSkew: 1                              # max. 1 pod verschil tussen twee nodes
          topologyKey: kubernetes.io/hostname     # "spreiden" = over verschillende nodes
          whenUnsatisfiable: ScheduleAnyway       # lukt het niet? toch plaatsen
          labelSelector:
            matchLabels:
              app: backend                        # welke pods tellen mee
```

| Veld | Betekenis |
|---|---|
| `topologyKey` | het label op de nodes dat bepaalt wat "een andere plaats" is. `kubernetes.io/hostname` = een andere node. Met `topology.kubernetes.io/zone` spreid je over datacenters. |
| `maxSkew` | het toegelaten verschil. Met 3 nodes en 4 pods is 2-1-1 goed, 3-1-0 niet. |
| `whenUnsatisfiable` | `ScheduleAnyway`: liever gespreid, maar toch plaatsen. `DoNotSchedule`: dan blijft de pod `Pending`. |
| `labelSelector` | moet overeenkomen met de labels van je **eigen** pods (dezelfde als in `selector.matchLabels`). |

Kies `ScheduleAnyway` als je niet zeker bent: met `DoNotSchedule` kan een rolling update vastlopen als een node vol zit.

Controleren:

```bash
kubectl get pods -o wide -l app=backend
# NAME                       READY   STATUS    NODE
# backend-7c9d...-4kq2x      1/1     Running   lke123-pool-a
# backend-7c9d...-p8wzt      1/1     Running   lke123-pool-b
```

> **Eindopdracht.** De `nodeinfo`-service in je template doet precies dit: ze draait verspreid over de nodes en toont
> op `/nodeinfo` de naam van de node die antwoordt. F-R7 roept die URL herhaaldelijk op en verwacht minstens 3
> verschillende namen. Bekijk `templates/nodeinfo.yaml` maar eens: je vindt er dezelfde `topologySpreadConstraints`,
> met `DoNotSchedule`. Daar is dat bewust: 3 pods **moeten** op 3 verschillende nodes staan, anders blijft er één
> `Pending` en zie je meteen dat je cluster geen 3 nodes heeft.

---

## 4. Requests, limits en de metrics-server

### Requests en limits (herhaling uit [Les 6b](../06-Kubernetes/6b-kubernetes-fundamentals.md))

```yaml
resources:
  requests:        # wat de scheduler reserveert op een node
    cpu: 100m      # 100 millicores = 0,1 CPU
    memory: 128Mi
  limits:          # het maximum
    cpu: 200m      # meer: afgeremd
    memory: 256Mi  # meer: OOMKilled
```

Voor schalen zijn requests om twee redenen belangrijk:

1. **De scheduler** plaatst een pod enkel op een node waar zijn requests nog vrij zijn. Te hoge requests en je nodes
   zijn "vol" terwijl ze niets doen: nieuwe pods blijven `Pending`.
2. **De HPA rekent in procent van de request.** "70% CPU" betekent 70% van `requests.cpu`. Zonder request kan hij niet
   rekenen en toont hij `<unknown>`.

Startwaarden voor een kleine Node.js-service: `cpu: 100m`, `memory: 128Mi` als request, het dubbele als limit. Kijk
daarna met `kubectl top pods` wat je pods echt gebruiken en pas aan.

### De metrics-server

De HPA moet weten hoeveel CPU je pods **nu** gebruiken. Die cijfers komen van de **metrics-server**: een kleine
component die elke 15 seconden CPU en geheugen ophaalt bij elke node. Dezelfde cijfers zie je met `kubectl top`.

```bash
kubectl top nodes
kubectl top pods
```

Krijg je `error: Metrics API not available`, dan ontbreekt de metrics-server:

| Cluster | metrics-server |
|---|---|
| Minikube | `minikube addons enable metrics-server` |
| k3s, GKE, AKS | standaard aanwezig |
| andere (LKE, EKS, DOKS, kubeadm, ...) | zelf installeren met Helm, zie hieronder |

```bash
helm repo add metrics-server https://kubernetes-sigs.github.io/metrics-server/
helm upgrade --install metrics-server metrics-server/metrics-server -n kube-system
kubectl top nodes      # na een minuutje
```

> De metrics-server is **niet** Prometheus. Hij bewaart geen geschiedenis: enkel de waarde van dit moment, net genoeg
> voor de HPA en `kubectl top`. Voor grafieken over de tijd heb je Prometheus uit [Les 12](../12-Monitoring/).

---

## 5. De HorizontalPodAutoscaler

### Het idee

De HPA is een controle-lus, net als een Deployment: elke 15 seconden vergelijkt hij het gemiddelde CPU-gebruik van je
pods met het doel, en past het aantal replicas aan.

```
gewenst aantal = afronden naar boven( huidig aantal x huidig gebruik / doel )
```

Voorbeeld: 2 pods op gemiddeld 150% van hun request, doel 50% → 2 x 150 / 50 = **6 pods**.

- **Opschalen** gebeurt snel (binnen een halve minuut).
- **Afschalen** wacht standaard **5 minuten**. Zo gaan pods niet op en neer bij elke piek.
- Nooit minder dan `minReplicas`, nooit meer dan `maxReplicas`.

### Demo op Minikube

We gebruiken `php-apache` uit de Kubernetes-documentatie: elke request rekent even, dus meer requests is meer CPU.
Ideaal om te tonen. Bekijk eerst [hpa-demo/php-apache.yaml](hpa-demo/php-apache.yaml) en
[hpa-demo/hpa.yaml](hpa-demo/hpa.yaml).

```bash
minikube start --nodes 3                     # 3 nodes, om ook het spreiden te zien
minikube addons enable metrics-server

kubectl apply -f hpa-demo/php-apache.yaml
kubectl apply -f hpa-demo/hpa.yaml
kubectl get pods -o wide                     # 2 pods, op verschillende nodes
kubectl get hpa                              # TARGETS: cpu: 1%/50% (eerst even <unknown>)
```

De HPA:

```yaml
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: php-apache
spec:
  scaleTargetRef:            # wat schaal je?
    apiVersion: apps/v1
    kind: Deployment
    name: php-apache
  minReplicas: 2
  maxReplicas: 6
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 50   # doel: gemiddeld 50% van de CPU-request
```

Zet er nu belasting op. Open een **tweede terminal**:

```bash
kubectl run load --rm -it --image=busybox:1.36 --restart=Never -- \
  /bin/sh -c "while true; do wget -q -O- http://php-apache > /dev/null; done"
```

En kijk in de eerste terminal mee:

```bash
kubectl get hpa php-apache -w
# NAME         REFERENCE               TARGETS         MINPODS   MAXPODS   REPLICAS
# php-apache   Deployment/php-apache   cpu: 1%/50%     2         6         2
# php-apache   Deployment/php-apache   cpu: 176%/50%   2         6         2
# php-apache   Deployment/php-apache   cpu: 176%/50%   2         6         4
# php-apache   Deployment/php-apache   cpu: 88%/50%    2         6         6
# php-apache   Deployment/php-apache   cpu: 58%/50%    2         6         6
```

Stop de belasting met `Ctrl+C`. Na ongeveer 5 minuten gaat de HPA terug naar 2 pods.

```bash
kubectl describe hpa php-apache     # onderaan: "New size: 4; reason: cpu resource utilization above target"
kubectl get pods -o wide            # de nieuwe pods zijn ook gespreid
```

Opruimen: `kubectl delete -f hpa-demo/`.

### Snel een HPA maken

Voor een test hoeft het niet in YAML:

```bash
kubectl autoscale deployment backend --cpu-percent=70 --min=2 --max=5
```

In je project hoort hij wel in je Helm chart, anders is hij weg na een nieuwe installatie.

### HPA en Helm samen: laat `replicas` weg

Een Deployment met `replicas: 2` en een HPA die er 5 van maakt: bij de volgende `helm upgrade` zet Helm het terug op 2,
en daarna schaalt de HPA weer op. Laat daarom `replicas` **weg** uit de Deployment als er een HPA is. `helm create`
doet dit al voor je:

```yaml
# templates/backend.yaml
spec:
  {{- if not .Values.backend.autoscaling.enabled }}
  replicas: {{ .Values.backend.replicas }}
  {{- end }}
```

```yaml
# templates/backend-hpa.yaml
{{- if .Values.backend.autoscaling.enabled }}
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: backend
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: backend
  minReplicas: {{ .Values.backend.autoscaling.minReplicas }}
  maxReplicas: {{ .Values.backend.autoscaling.maxReplicas }}
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: {{ .Values.backend.autoscaling.cpu }}
{{- end }}
```

```yaml
# values-test.yaml: klein en zuinig
backend:
  replicas: 1
  autoscaling:
    enabled: false
```

```yaml
# values-prod.yaml
backend:
  autoscaling:
    enabled: true
    minReplicas: 2       # minstens 2, ook als het rustig is
    maxReplicas: 5
    cpu: 70
```

Dat is precies het idee van Helm uit [Les 7](../07-Helm/): één chart, de verschillen tussen test en productie enkel in
de values-bestanden.

---

## 6. Belasten: `hey` en `k6`

`kubectl run ... wget` werkt binnen de cluster. Om je echte site te testen, van buitenaf, via HTTPS en je ingress,
gebruik je een loadtest-tool op je laptop.

### hey: één commando

```bash
brew install hey                    # macOS; Linux: zie github.com/rakyll/hey
hey -z 3m -c 20 https://jouw-domein/api/pets
```

`-z 3m` = 3 minuten lang, `-c 20` = 20 verbindingen tegelijk. Aan het eind krijg je een overzicht: requests per seconde,
de verdeling van de responstijden en de statuscodes.

### k6: een scenario in JavaScript

[hpa-demo/load-test.js](hpa-demo/load-test.js) bouwt op naar 20 gebruikers, houdt dat 3 minuten vol en bouwt af:

```javascript
export const options = {
  stages: [
    { duration: '1m', target: 20 },
    { duration: '3m', target: 20 },
    { duration: '1m', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],    // minder dan 1% fouten
    http_req_duration: ['p(95)<500'],  // 95% onder 500 ms
  },
};
```

```bash
brew install k6
k6 run -e URL=https://jouw-domein/api/pets hpa-demo/load-test.js
```

Haalt de test een `threshold` niet, dan stopt `k6` met een foutcode. Zo kan je hem later ook in een pipeline gebruiken.

### Wat kies je om te belasten?

- Kies een endpoint dat **echt werk** doet: `/api/pets` (backend + database) eerder dan `/health`.
- Schaalt je backend niet op? Een kleine Node.js-app gebruikt soms weinig CPU. Belast langer of met meer verbindingen,
  of zet tijdelijk een lager doel (`cpu: 30`) om het effect te tonen. Leg in je analysedossier uit wat je deed.
- Kijk tegelijk in Grafana ([Les 12](../12-Monitoring/)): CPU per pod en het aantal pods per node. Dat zijn mooie
  screenshots.
- Belast enkel **je eigen** applicatie.

---

## 7. Fouten zoeken

| Wat je ziet | Oorzaak | Oplossing |
|---|---|---|
| `kubectl get hpa`: `cpu: <unknown>/70%` | geen metrics-server, of geen `requests.cpu` op de container | `kubectl top pods` werkt? Anders metrics-server installeren. Requests toevoegen. Na het starten duurt het ook altijd even. |
| `kubectl top`: `Metrics API not available` | geen metrics-server | zie sectie 4 |
| nieuwe pods blijven `Pending` | geen node met genoeg **vrije requests** | `kubectl describe pod`: `Insufficient cpu`. Requests verlagen, `maxReplicas` verlagen of grotere/meer nodes. |
| alle pods op één node | geen `topologySpreadConstraints`, of `labelSelector` past niet bij je pods | labels vergelijken: `kubectl get pods --show-labels` |
| pods `Pending` met `didn't match pod topology spread constraints` | `DoNotSchedule` en geen plaats op de andere nodes | `ScheduleAnyway` gebruiken of plaats maken |
| na `helm upgrade` even terug naar 2 pods | `replicas` staat in de Deployment én er is een HPA | `replicas` weglaten als autoscaling aan staat (sectie 5) |
| HPA schaalt niet af | dat duurt standaard 5 minuten | wachten, `kubectl describe hpa` |
| HPA schaalt niet op onder belasting | je app gebruikt weinig CPU, of de load komt niet aan | `kubectl top pods` tijdens de test. Zwaarder endpoint, meer verbindingen. |

Handige commando's:

```bash
kubectl get hpa -A
kubectl describe hpa backend -n prod      # Conditions en Events onderaan
kubectl top pods -n prod
kubectl get pods -o wide -n prod          # kolom NODE
kubectl describe pod <naam> -n prod       # Events: waarom Pending?
```

---

## 8. Checklist voor je eindopdracht

| Wat | Waar | Controle |
|---|---|---|
| frontend en backend minstens 2 replicas in productie (of via de HPA met `minReplicas: 2`) | `values-prod.yaml` | F-R2 |
| `topologySpreadConstraints` op elke Deployment behalve de database | templates | F-R2 |
| minstens één HPA (op de backend) | `templates/backend-hpa.yaml` | F-R2 |
| `requests`, `limits` en `readinessProbe` op **elke** container | templates | F-R3 |
| metrics-server draait in de cluster | `kubectl top nodes` | nodig voor de HPA |
| 3 verschillende nodes op `/nodeinfo` | `nodeinfo` niet verwijderen | F-R7 |

In je analysedossier, kop **Schaalbaarheid**:

- `kubectl get pods -o wide`: replicas op verschillende nodes;
- `kubectl get hpa -w` **tijdens** een loadtest: REPLICAS gaat omhoog;
- het commando waarmee je belastte (`hey` of `k6`) en een stukje van de output;
- liefst een Grafana-grafiek van CPU en aantal pods tijdens de test;
- waarom je deze `requests`, dit doel (bv. 70%) en dit maximum koos.

Mogelijke vragen op de mondelinge verdediging:

- Wat doet een HPA, en wat heeft hij nodig om te werken?
- Waarom schaal je de database niet mee?
- Wat doet `topologySpreadConstraints`? Wat gebeurt er als een node uitvalt?
- "Schaal de backend naar 4 replicas. Op welke nodes landen ze?"
- Waarom staat `replicas` niet in je Deployment?

---

## 9. Verder kijken

Niet nodig voor je project, wel goed om te kennen:

| Tool | Wat het doet |
|---|---|
| **Cluster Autoscaler** / Karpenter | zet **nodes** bij als pods `Pending` blijven, en haalt lege nodes weg. Bij managed Kubernetes meestal een vinkje "autoscaling" op de node pool. |
| **Vertical Pod Autoscaler** (VPA) | stelt betere `requests` voor (of past ze aan) op basis van het echte gebruik |
| **KEDA** | schaalt op andere signalen: lengte van een wachtrij, aantal requests in Prometheus, ... en kan naar 0 pods |
| **PodDisruptionBudget** | "er moeten altijd minstens 1 backend-pod draaien", ook tijdens onderhoud aan een node |
| **Caching** (Redis, CDN zoals Cloudflare) | minder werk per request, zodat je minder moet schalen |

Officiële documentatie:
[HorizontalPodAutoscaler](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/),
[HPA Walkthrough](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale-walkthrough/),
[Pod Topology Spread Constraints](https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/).

---

## Samenvatting

| Begrip | In één zin |
|---|---|
| **Horizontaal schalen** | meer pods in plaats van grotere pods. Kan enkel met stateless services. |
| **`topologySpreadConstraints`** | verspreid replicas over nodes, zodat één node die uitvalt je site niet platlegt |
| **requests** | wat de scheduler reserveert. Ook de basis waarop de HPA in procent rekent. |
| **metrics-server** | levert het CPU-gebruik van dit moment aan de HPA en `kubectl top` |
| **HPA** | past het aantal replicas automatisch aan, tussen `minReplicas` en `maxReplicas` |
| **hey / k6** | belasting genereren om te tonen dat de HPA werkt |

<!-- {% endraw %} -->
