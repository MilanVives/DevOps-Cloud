---
marp: true
theme: gaia
paginate: true
header: 'Les 13 – Schaalbaarheid'
footer: 'DevOps & Cloud Infrastructure'
---

<!-- {% raw %} -->

<!-- _class: lead -->

# Les 13 — Schaalbaarheid

Meer pods als het druk is, verspreid over je nodes

Notities: [performance-scalability.md](performance-scalability.md) · YAML: [hpa-demo/](hpa-demo/)

---

## Agenda

<style scoped>section { font-size: 28px; }</style>

1. Verticaal of horizontaal
2. Met de hand schalen
3. Verspreiden over nodes
4. Requests en de metrics-server
5. De HorizontalPodAutoscaler
6. HPA in je Helm chart
7. Belasten: `hey` en `k6`
8. Fouten zoeken
9. **Checklist eindopdracht**

---

## Waarom?

<style scoped>section { font-size: 28px; }</style>

Eén pod per service:

- tien keer zoveel bezoekers → **traag** of **plat**
- de node valt uit → **plat**

Wat we willen:

- **meerdere replicas** per service
- verspreid over **verschillende nodes**
- **automatisch** meer pods als het druk is, minder als het rustig is

Dit is letterlijk **Stap 7** en het uitsluitingscriterium **"Schaalbaar"** van je eindopdracht

---

<!-- _class: lead -->

## 1. Verticaal of horizontaal

---

## Scale up of scale out

<style scoped>table { font-size: 24px; }</style>

| | Verticaal (*scale up*) | Horizontaal (*scale out*) |
|---|---|---|
| Wat | **grotere** pod of machine | **meer** pods of machines |
| Voorbeeld | `cpu: 500m` → `cpu: 2` | 2 → 6 replicas |
| Grens | de grootste machine | bijna geen |
| Valt er één uit? | alles plat | de rest neemt over |
| In Kubernetes | requests/limits | `replicas`, **HPA** |

In Kubernetes: bijna altijd **horizontaal**

---

## Stateless of niet?

<style scoped>table { font-size: 25px; }</style>

Horizontaal schalen kan enkel als een pod **zelf niets bewaart**

| PetShelter | Stateless? | Schalen? |
|---|---|---|
| frontend | ja | ja |
| backend | ja, alles zit in MongoDB | ja |
| database | **nee**, data op een volume | **nee**: 2 pods = 2 databases |

Daarom: "elke Deployment **behalve de database**" (F-R2)

---

<!-- _class: lead -->

## 2. Met de hand schalen

---

## `kubectl scale` en values

<style scoped>section { font-size: 27px; }</style>

```bash
kubectl scale deployment backend --replicas=3
kubectl get pods -o wide        # kolom NODE
```

Werkt meteen, maar de volgende `helm upgrade` zet het terug. In je project:

```yaml
# values-prod.yaml
replicas:
  frontend: 2
  backend: 2
```

De **Service** verdeelt vanzelf over alle pods: `backend:5000` blijft werken

---

<!-- _class: lead -->

## 3. Verspreiden over nodes

---

## 2 replicas op 1 node = nutteloos

<style scoped>section { font-size: 26px; } pre { font-size: 0.85em; }</style>

De scheduler zet pods waar plaats is: soms 2 keer dezelfde node

```yaml
spec:
  template:
    spec:
      topologySpreadConstraints:
        - maxSkew: 1                              # max. 1 pod verschil tussen nodes
          topologyKey: kubernetes.io/hostname     # spreiden = over nodes
          whenUnsatisfiable: ScheduleAnyway       # lukt het niet? toch plaatsen
          labelSelector:
            matchLabels:
              app: backend                        # je EIGEN pods
```

3 nodes, 4 pods: 2-1-1 is goed, 3-1-0 niet

---

## ScheduleAnyway of DoNotSchedule?

<style scoped>section { font-size: 27px; }</style>

| | Kan niet gespreid worden? |
|---|---|
| `ScheduleAnyway` | toch plaatsen, zo goed mogelijk gespreid |
| `DoNotSchedule` | pod blijft `Pending` |

- Voor je app: **`ScheduleAnyway`**, anders kan een rolling update vastlopen
- `nodeinfo` in je template: **`DoNotSchedule`**, met opzet. 3 pods **moeten** op 3 nodes, anders zie je het meteen (F-R7)

```bash
kubectl get pods -o wide -l app=backend    # verschillende NODE?
```

---

<!-- _class: lead -->

## 4. Requests en de metrics-server

---

## Requests (herhaling Les 6b)

<style scoped>section { font-size: 26px; }</style>

```yaml
resources:
  requests: { cpu: 100m, memory: 128Mi }   # wat de scheduler reserveert
  limits:   { cpu: 200m, memory: 256Mi }   # het maximum
```

Belangrijk voor schalen:

1. **Scheduler**: past de request nog op een node? Zo niet: `Pending`
2. **HPA**: "70% CPU" = 70% **van de request**. Geen request → `<unknown>`

Begin klein, kijk met `kubectl top pods`, pas aan

---

## De metrics-server

<style scoped>section { font-size: 25px; } table { font-size: 22px; } pre { font-size: 0.8em; }</style>

CPU en geheugen **van nu** voor de HPA en `kubectl top`

| Cluster | metrics-server |
|---|---|
| Minikube | `minikube addons enable metrics-server` |
| k3s, GKE, AKS | standaard aanwezig |
| LKE, EKS, DOKS, kubeadm | zelf installeren met Helm |

```bash
helm repo add metrics-server https://kubernetes-sigs.github.io/metrics-server/
helm upgrade --install metrics-server metrics-server/metrics-server -n kube-system
kubectl top nodes
```

Geen Prometheus: **geen geschiedenis**, enkel nu

---

<!-- _class: lead -->

## 5. De HorizontalPodAutoscaler

---

## Hoe rekent de HPA?

<style scoped>section { font-size: 27px; }</style>

Elke 15 s: gemiddeld CPU-gebruik vergelijken met het doel

```
gewenst = afronden naar boven( huidig x gebruik / doel )
```

2 pods op 150%, doel 50% → 2 x 150 / 50 = **6 pods**

- **Opschalen**: snel, binnen een halve minuut
- **Afschalen**: wacht **5 minuten** (geen op en neer bij elke piek)
- altijd tussen `minReplicas` en `maxReplicas`

---

## De HPA in YAML

<style scoped>pre { font-size: 0.72em; }</style>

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
  minReplicas: 2             # nooit minder
  maxReplicas: 6             # nooit meer (cluster en budget)
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 50   # 50% van de CPU-request
```

---

## Demo: opzetten

<style scoped>pre { font-size: 0.72em; }</style>

`php-apache`: elke request rekent even, dus meer requests = meer CPU

```bash
minikube start --nodes 3
minikube addons enable metrics-server

kubectl apply -f hpa-demo/php-apache.yaml   # Deployment + Service, requests, spreiding
kubectl apply -f hpa-demo/hpa.yaml

kubectl get pods -o wide                    # 2 pods, verschillende nodes
kubectl get hpa                             # cpu: 1%/50% (eerst even <unknown>)
```

---

## Demo: belasten

<style scoped>pre { font-size: 0.85em; } section { font-size: 26px; }</style>

Terminal 2:

```bash
kubectl run load --rm -it --image=busybox:1.36 --restart=Never -- \
  /bin/sh -c "while true; do wget -q -O- http://php-apache > /dev/null; done"
```

Terminal 1:

```bash
kubectl get hpa php-apache -w
# TARGETS         MINPODS   MAXPODS   REPLICAS
# cpu: 1%/50%     2         6         2
# cpu: 176%/50%   2         6         4
# cpu: 88%/50%    2         6         6
# cpu: 58%/50%    2         6         6
```

`Ctrl+C` → na ~5 minuten terug naar 2 · `kubectl describe hpa php-apache`

---

<!-- _class: lead -->

## 6. HPA in je Helm chart

---

## Laat `replicas` weg

<style scoped>section { font-size: 26px; }</style>

Deployment `replicas: 2` + HPA maakt er 5 van → `helm upgrade` zet terug op 2

```yaml
# templates/backend.yaml
spec:
  {{- if not .Values.backend.autoscaling.enabled }}
  replicas: {{ .Values.backend.replicas }}
  {{- end }}
```

`helm create` doet dit al zo. De grader telt dan `minReplicas` van de HPA

`kubectl autoscale deployment backend --cpu-percent=70 --min=2 --max=5`: enkel om te testen

---

## Test klein, productie schaalbaar

<style scoped>pre { font-size: 0.72em; }</style>

```yaml
# templates/backend-hpa.yaml
{{- if .Values.backend.autoscaling.enabled }}
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
...
  minReplicas: {{ .Values.backend.autoscaling.minReplicas }}
  maxReplicas: {{ .Values.backend.autoscaling.maxReplicas }}
{{- end }}
```

```yaml
# values-test.yaml                 # values-prod.yaml
backend:                           backend:
  replicas: 1                        autoscaling:
  autoscaling:                         enabled: true
    enabled: false                     minReplicas: 2
                                       maxReplicas: 5
                                       cpu: 70
```

---

<!-- _class: lead -->

## 7. Belasten: `hey` en `k6`

---

## Van buitenaf, via HTTPS

<style scoped>section { font-size: 25px; } pre { font-size: 0.85em; }</style>

**hey**: één commando

```bash
brew install hey
hey -z 3m -c 20 https://jouw-domein/api/pets     # 3 min, 20 tegelijk
```

**k6**: een scenario in JavaScript, met drempels

```bash
brew install k6
k6 run -e URL=https://jouw-domein/api/pets hpa-demo/load-test.js
```

Opbouwen naar 20 gebruikers, 3 min volhouden, afbouwen. Faalt bij > 1% fouten

---

## Tips

<style scoped>section { font-size: 28px; }</style>

- Belast een endpoint dat **werk doet**: `/api/pets`, niet `/health`
- Schaalt de backend niet? Node.js gebruikt soms weinig CPU:
  langer, meer verbindingen, of tijdelijk `cpu: 30`. **Uitleggen** in je dossier
- Kijk mee in **Grafana** (Les 12): CPU per pod, pods per node
- Belast enkel **je eigen** applicatie

---

<!-- _class: lead -->

## 8. Fouten zoeken

---

## Wat je ziet → oorzaak

<style scoped>table { font-size: 21px; }</style>

| Wat je ziet | Oorzaak |
|---|---|
| `cpu: <unknown>/70%` | geen metrics-server of geen `requests.cpu` (of nog aan het opstarten) |
| `Metrics API not available` | geen metrics-server |
| nieuwe pods `Pending`, `Insufficient cpu` | requests passen niet meer op de nodes |
| alles op één node | geen `topologySpreadConstraints`, of `labelSelector` past niet |
| `didn't match pod topology spread constraints` | `DoNotSchedule` en geen plaats |
| na `helm upgrade` even terug naar 2 | `replicas` in de Deployment én een HPA |
| schaalt niet af | wacht 5 minuten |
| schaalt niet op | app gebruikt weinig CPU, of de load komt niet aan |

---

## Commando's

<style scoped>table { font-size: 23px; }</style>

| Commando | Wat |
|---|---|
| `kubectl get hpa -A` | alle HPA's, doel en huidig gebruik |
| `kubectl get hpa -w` | live meekijken |
| `kubectl describe hpa backend -n prod` | waarom (niet) geschaald? Events onderaan |
| `kubectl top pods -n prod` | CPU en geheugen nu |
| `kubectl get pods -o wide -n prod` | op welke node? |
| `kubectl describe pod <naam>` | waarom `Pending`? |

---

<!-- _class: lead -->

## 9. Checklist eindopdracht

---

## In je chart

<style scoped>table { font-size: 23px; }</style>

| Wat | Waar | Controle |
|---|---|---|
| frontend + backend ≥ 2 replicas in productie (of HPA `minReplicas: 2`) | `values-prod.yaml` | F-R2 |
| `topologySpreadConstraints` op elke Deployment behalve de database | templates | F-R2 |
| minstens één HPA, op de backend | `backend-hpa.yaml` | F-R2 |
| `requests`, `limits`, `readinessProbe` op **elke** container | templates | F-R3 |
| metrics-server in de cluster | `kubectl top nodes` | HPA |
| `nodeinfo` niet verwijderen, 3 nodes | `/nodeinfo` | F-R7 |

---

## In je dossier en op de verdediging

<style scoped>section { font-size: 26px; }</style>

**Analysedossier, kop Schaalbaarheid**
- `kubectl get pods -o wide`: replicas op verschillende nodes
- `kubectl get hpa -w` **tijdens** de loadtest: REPLICAS stijgt
- je `hey`/`k6`-commando + output, liefst een Grafana-grafiek
- **waarom** deze requests, dit doel, dit maximum

**Mogelijke vragen**
- Wat doet een HPA, en wat heeft hij nodig?
- Waarom schaal je de database niet mee?
- "Schaal de backend naar 4. Op welke nodes landen ze?"
- Waarom staat `replicas` niet in je Deployment?

---

## Verder kijken

<style scoped>table { font-size: 24px; }</style>

Niet nodig voor je project:

| Tool | Wat |
|---|---|
| **Cluster Autoscaler** / Karpenter | zet **nodes** bij als pods `Pending` blijven |
| **VPA** | stelt betere `requests` voor |
| **KEDA** | schaalt op wachtrijen of Prometheus-metrics, ook naar 0 |
| **PodDisruptionBudget** | altijd minstens N pods, ook tijdens onderhoud |
| **Caching** (Redis, CDN) | minder werk per request |

<!-- {% endraw %} -->
