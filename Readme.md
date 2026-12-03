# DevOps & Cloud Infrastructure – Cursusmateriaal

## Auteur

**Milan Dima**  
[milan.dima@vives.be](mailto:milan.dima@vives.be)

## Licentie

Deze cursus valt onder de **Creative Commons BY 4.0-licentie**.  
Iedereen mag dit materiaal **gratis gebruiken, delen en aanpassen**,  
mits correcte bronvermelding naar: _Milan Dima (milan.dima@vives.be)_.

Meer info: [https://creativecommons.org/licenses/by/4.0/](https://creativecommons.org/licenses/by/4.0/)

---

# Inhoudstafel

## [Evaluatie](00-Assessment/)

Dit vak wordt gebruikt voor twee klasgroepen, elk met hun eigen evaluatie:

### [Devops & Cloud Computing](00-Assessment/Devops/)

- [PE 1 – Docker Compose](00-Assessment/Devops/1-PE_Compose-Devops.md) - Projectrepository opzetten + drieservicetoepassing containeriseren met Docker Compose
- [PE 2 – Minikube](00-Assessment/Devops/2-PE_Minikube-Devops.md) - Deployment op Minikube met ConfigMaps en Secrets
- [Final Assessment (80%)](00-Assessment/Devops/3-Final-Assessment.md) - Cloud deployment op een echte multi-node cluster: secrets, Helm, schaalbaarheid, HTTPS, CI/CD, monitoring
- [Mondelinge Verdediging](00-Assessment/Devops/mondelinge-verdediging.md) - Eén verdediging aan het einde voor het volledige project - toetst begrip naast projectkwaliteit

### [Cloud Infrastructure](00-Assessment/CloudInfrastructure/)

- [PE 1 – Minikube](00-Assessment/CloudInfrastructure/1-PE_Minikube-CloudInfra.md) - Projectrepository opzetten + applicatie met drie services deployen op Minikube
- [Final Assessment (80%)](00-Assessment/CloudInfrastructure/2-Final-Assessment-CloudInfra.md) - Terraform/OpenTofu, Ansible, Helm test/prod, HTTPS, extra features en externe monitoring op een echte multi-node cluster
- [Mondelinge Verdediging](00-Assessment/CloudInfrastructure/mondelinge-verdediging.md) - Eén verdediging aan het einde, gating-multiplier

## [Les 1 – Docker Basics](01-Docker/)

- [Docker Fundamentals](01-Docker/docker.md) - Introductie & Motivatie, Wat is Docker?, Containers vs VMs
- [Slides](01-Docker/docker-slides.md) - Marp-slidedeck versie voor in de les
- [Praktische Oefeningen](01-Docker/oefeningen.md) - Hands-on labs en experimenteren
- **Onderwerpen:**
  - Belangrijkste Docker commando's (`docker run`, `docker ps`, `docker stop`, `docker rm`)
  - Opties: `--rm`, `--name`, `-d`, `-p`, `-v`
  - `docker inspect`
  - Data & Volumes: ephemeral, named, bind mounts, `--volumes-from`
  - Networking: bridge, poortmapping, container-naar-container communicatie
  - Eigen images maken met `docker commit`
  - Publiceren naar Docker Hub

## [Les 2 – Dockerfile](02-Dockerfile/)

- [Dockerfile Tutorial](02-Dockerfile/Dockerfile-Intro.md) - Je eigen image bouwen, layers en cache, delen via Docker Hub
- [Dockerfile Cheatsheet](02-Dockerfile/Dockerfile-Cheatsheet.md) - Alle instructies met uitleg: eerst de meest gebruikte, dan de rest
- [Dockerfile Advanced](02-Dockerfile/Dockerfile-Advanced.md) - Multi-stage builds, security, productie, CI/CD en minder gebruikte instructies
- [Dockerfile Multiplatform](02-Dockerfile/Dockerfile-Multiplatform.md) - Multi-platform builds voor ARM en x86 architecturen
- **Onderwerpen:**
  - Images bouwen met Dockerfile
  - Docker layer systeem en caching
  - Dockerfile keywords en best practices
  - Multi-stage builds en optimization
  - Van handmatige containers naar scripted builds
  - Geavanceerde Dockerfile instructies en optimalisatie technieken
  - Security best practices en image hardening
  - Build context optimalisatie en .dockerignore
  - Multi-platform builds voor ARM (macOS M1/M2/M3) en x86_64 architecturen
  - BuildKit en buildx voor cross-platform image creation

## [Les 3 – Docker Compose](03-Compose/)

- [Docker Compose](03-Compose/3-compose.md) - Meerdere containers met één bestand: services, netwerk, .env, healthchecks
- [Compose Advanced](03-Compose/Compose-Advanced.md) - Netwerken onder de motorkap, override-bestanden, profiles, troubleshooting
- [Compose bestanden](03-Compose/compose-files/) - Voorbeelden: `1-fe`, `2-fe-be`, `3-best-practice`
- **Onderwerpen:**
  - Multi-container applicaties
  - YAML configuratie en service definitie
  - Container communicatie via service names
  - Volumes en networking in Compose
  - Van handmatige linking naar geautomatiseerde orchestratie

## [Les 4 – Docker Networking](04-Docker-networking/)

- [Docker Networking Tutorial](04-Docker-networking/docker-networking.md) - Complete netwerkgids
- **Onderwerpen:**
  - Netwerkmodi: bridge, host, overlay, none
  - Container-naar-container communicatie
  - Custom networks aanmaken en beheren
  - Network drivers en gebruik cases
  - Externe toegang en poort forwarding
  - Praktische voorbeelden met netcat

## [Les 5 – Infrastructure as Code (IaC)](05-IaC/)

- [IaC Tutorial](05-IaC/iac.md) - Ansible en Terraform mastery
- [IaC bestanden](05-IaC/iac-files/) - Praktische voorbeelden en templates
- **Onderwerpen:**
  - Van handmatige naar geautomatiseerde infrastructuur
  - **Ansible**: Configuration Management, Playbooks, inventory, modules en roles
  - **Terraform/OpenTofu**: Infrastructure Provisioning, declaratieve vs imperatieve benaderingen
  - State management en lifecycle workflows
  - Resource cleanup en destroy best practices
  - Tool integratie: Terraform + Ansible workflows
  - Praktische cloud deployment (GCP/AWS/Azure)

## [Les 6 – Kubernetes](06-Kubernetes/)

### [Les 6a – Kubernetes Cloud Deployment](06-Kubernetes/6a-kubernetes-cloud.md)
- [Slides](06-Kubernetes/6a-kubernetes-cloud-slides.md) - Marp-slidedeck versie voor in de les
- [Demobestanden](06-Kubernetes/6a-cloud-demo/) - Virtuweb: index.html, Dockerfile, Deployment en Service manifests
- Waarom container orkestratie? Docker Compose vs Kubernetes
- Kubernetes architectuur: control plane, worker nodes, kubelet, kube-proxy, pods
- Website dockerizen en multi-platform pushen (amd64 + arm64)
- Managed Kubernetes cluster aanmaken bij Linode (LKE), kosten
- kubectl en KUBECONFIG
- Deployment (replicas, desired state) en Service van type LoadBalancer (NodeBalancer)
- Schalen, self-healing, rolling updates en rollback
- Correct opruimen zonder verborgen kosten

### [Les 6b – Kubernetes Fundamentals](06-Kubernetes/6b-kubernetes-fundamentals.md)
- [Slides](06-Kubernetes/6b-kubernetes-fundamentals-slides.md) - Marp-slidedeck versie voor in de les
- Wat gebeurt er bij `kubectl apply`? Controle-lus en desired state
- Anatomie van een manifest, imperatief vs declaratief
- **Pods**: levenscyclus, sidecars, requests/limits, readiness/liveness probes
- **Deployments & ReplicaSets**: rolling updates en rollback
- **Services & DNS**: ClusterIP, NodePort, LoadBalancer, headless
- **ConfigMaps & Secrets**: env, envFrom, volumes (base64 ≠ encryptie)
- **Labels & selectors**, **Namespaces** en resource quotas
- **Opslag**: volumes, PersistentVolumeClaims, StorageClasses
- Een 3-tier applicatie uitgedrukt in Kubernetes-objecten

### [Les 6c – Kubernetes met Minikube: 3-tier Pet Shelter](06-Kubernetes/6c-kubernetes-minikube.md)
- [Slides](06-Kubernetes/6c-kubernetes-minikube-slides.md) - Marp-slidedeck versie voor in de les
- **Minikube**: installatie en starten (macOS, Linux, Windows)
- **Pet Shelter**: frontend (Express) + backend (Node.js API) + MongoDB, van Docker Compose naar Kubernetes
- **Manifests**: Secret, ConfigMap, Deployments en Services één voor één uitgelegd
- **Images bouwen in Minikube** (`docker-env` / `minikube image build`, `imagePullPolicy: Never`)
- **Toegang**: `minikube service`, port-forward, NodePort
- **Debugging & troubleshooting**: status → oorzaak → oplossing
- **Schalen, rolling updates en data bewaren** met een PersistentVolumeClaim
- **Repository**: [PetShelter-minimal](https://github.com/MilanVives/PetShelter-minimal), kopie in [minikube-demo](06-Kubernetes/6c-minikube-demo/)

## [Les 7 – Helm Package Management](07-Helm/)

- [Helm](07-Helm/helm.md) - Begrippen, bestaande charts gebruiken, je eigen chart, templates, één chart voor test en productie
- [Slides](07-Helm/helm-slides.md) - Marp-slidedeck versie voor in de les
- [PetShelter naar Helm](07-Helm/helm-petshelter.md) - Stap voor stap de manifests uit les 6 omzetten naar een chart (basis voor de Final)
- [Helm: alle commando's](07-Helm/helm-commands.md) - Naslag: alle Helm-commando's en opties, `helm create`, van Helm 2 naar 3/4
- [Prometheus en Grafana met Helm](07-Helm/helm-prometheus-grafana.md) - Demo van Helm als package manager: zoeken, repo toevoegen, installeren, configureren, upgraden, rollback, verwijderen (StatefulSets, DaemonSet, CRDs, operator)
- [Helm Advanced](07-Helm/helm-advanced.md) - Helpers, values-schema, tests en hooks, dependencies, publiceren, veilig upgraden, Helm in CI/CD, secrets
- Voorbeelden: [hello-chart](07-Helm/hello-chart/) en [petshelter-chart](07-Helm/petshelter-chart/)

## [Les 8 – Ingress & Reverse Proxies](08-Ingress-and-Reverse-Proxies/)

- [Ingress](08-Ingress-and-Reverse-Proxies/ingress.md) - Ingress en Ingress controller, Traefik op Minikube, routeren op pad en hostnaam, HTTPS met een eigen certificaat en met Let's Encrypt, fouten zoeken
- [Slides](08-Ingress-and-Reverse-Proxies/ingress-slides.md) - Marp-slidedeck versie voor in de les
- [Ingress Advanced](08-Ingress-and-Reverse-Proxies/ingress-advanced.md) - Werking van een controller, IngressClass, cert-manager in detail, Traefik in productie, middlewares, Gateway API
- [Ingress-voorbeelden](08-Ingress-and-Reverse-Proxies/ingress-examples/) - Alle YAML-bestanden uit de les
- [Traefik met Docker](08-Ingress-and-Reverse-Proxies/Traefik.md) en [voorbeelden](08-Ingress-and-Reverse-Proxies/traefik-examples/) - Reverse proxy met automatische SSL, buiten Kubernetes: kopiëren naar de server, waarden aanpassen, starten; dashboard via SSH-tunnel
- [Traefik-slides](08-Ingress-and-Reverse-Proxies/traefik-slides.md) - Marp-slidedeck versie voor in de les
- [Nginx](08-Ingress-and-Reverse-Proxies/Nginx.md) en [voorbeelden](08-Ingress-and-Reverse-Proxies/nginx-examples/) - Klassieke reverse proxy configuratie

## [Les 9 – CI/CD](09-CI-CD/)

- [Slides](09-CI-CD/cicd-slides.md) - Marp-slidedeck versie voor in de les
- [GitHub Actions Basics](09-CI-CD/github-actions.md) - GitHub Actions fundamentals en workflow syntax
- [GitHub Container Registry (GHCR)](09-CI-CD/ga-with-ghcr.md) - Container images automatisch pushen naar GHCR met `GITHUB_TOKEN`
- [Projectpipeline (advanced)](09-CI-CD/project-pipeline/) - Bij elke push: images bouwen, pushen naar GHCR en met Helm deployen naar test en prod in je cluster
- [Complete Pipeline Example](09-CI-CD/Example-Pipeline.md) - Docker Hub + deploy via SSH naar een server met Docker Compose
- Voorbeelden: [containerizedapp](09-CI-CD/containerizedapp/) met [publish-image.yml](09-CI-CD/containerizedapp/publish-image.yml)
- **Onderwerpen:**
  - Workflows, events, jobs, steps, runners; triggers met `paths`-filter
  - Secrets, variables, `GITHUB_TOKEN` en environments (test/production)
  - Images bouwen en pushen: Docker Hub en GHCR, naamgeving, PAT vs `GITHUB_TOKEN`
  - Taggen met de commit-hash, build-cache (`type=gha`), amd64 vs arm64
  - Deployen naar Kubernetes: kubeconfig als secret, imagePullSecret, `helm upgrade --install --wait --rollback-on-failure`
  - Zuinig met Actions-minuten: hoe minuten geteld worden, `paths`/`[skip ci]`, `concurrency` (builds annuleren, deploys laten wachten), snel falen, één keer bouwen en promoveren, geen QEMU multi-arch, lokaal testen
  - Verder: tests in de pipeline, least privilege, GitOps (Argo CD, Flux)

## [Les 10 – Service Mesh & Microservices](10-Service-Mesh-and-Microservices/)

- [Service Mesh & Microservices](10-Service-Mesh-and-Microservices/service-mesh.md) - Monoliet vs microservices, Services en DNS, NetworkPolicy, wat een service mesh is en wanneer je hem (niet) gebruikt, demo met Istio op Minikube
- [Slides](10-Service-Mesh-and-Microservices/service-mesh-slides.md) - Marp-slidedeck versie voor in de les
- **Onderwerpen:**
  - Monoliet vs microservices: voor- en nadelen
  - Service discovery met Services en DNS (één chart in test en prod)
  - NetworkPolicy: wie mag met wie praten
  - Service mesh: sidecar-proxy, data plane en control plane, ingress vs mesh
  - Istio en Linkerd, wat een mesh kost
  - Demo: mTLS, AuthorizationPolicy, retries en timeouts, Kiali

## [Les 11 – Security & DevSecOps](11-Security-and-Devops/)

- [Security & DevSecOps](11-Security-and-Devops/security-devops.md) - Geheimen buiten git en gitleaks, veilige images en Trivy, securityContext en Pod Security, RBAC, de pipeline beveiligen, checklist voor de eindopdracht
- [Slides](11-Security-and-Devops/security-slides.md) - Marp-slidedeck versie voor in de les
- **Onderwerpen:**
  - DevSecOps, shift left en least privilege
  - Geheimen: `.gitignore`, Kubernetes Secrets (base64 is geen versleuteling), GitHub Actions secrets
  - gitleaks over de volledige Git-geschiedenis, wat te doen bij een lek
  - Veilige Dockerfile, images en YAML scannen met Trivy, resultaten beoordelen
  - `securityContext` en Pod Security Admission
  - RBAC: een deployer met enkel rechten in één namespace, `kubectl auth can-i`

## [Les 12 – Advanced Monitoring & Observability](12-Monitoring/)

- [Prometheus en Grafana (kube-prometheus-stack)](12-Monitoring/prometheus-grafana-helm.md) - Praktisch: metrics, counter en gauge, de stack installeren met Helm, PromQL, Grafana-dashboards en Ingress, je eigen app monitoren met een ServiceMonitor, alerts
- [Slides](12-Monitoring/monitoring-slides.md) - Marp-slidedeck versie voor in de les
- [Monitoring & Observability](12-Monitoring/monitoring-observability.md) - Verdieping: metrics, logs en traces, golden signals, SLI/SLO en error budgets, je eigen app instrumenteren
- **Onderwerpen:**
  - Observability: metrics, logs, distributed tracing
  - Prometheus voor metrics collection en alerting
  - Grafana voor visualization en dashboards
  - Jaeger voor distributed tracing
  - Application Performance Monitoring (APM)
  - SLA/SLO/SLI definitie en monitoring

## [Les 13 – Schaalbaarheid](13-Scalability/)

- [Schaalbaarheid](13-Scalability/performance-scalability.md) - Replicas, spreiden over nodes, requests en metrics-server, HorizontalPodAutoscaler (ook in Helm), belasten met hey en k6, checklist voor de eindopdracht
- [Slides](13-Scalability/scalability-slides.md) - Marp-slidedeck versie voor in de les
- **Onderwerpen:**
  - Verticaal vs horizontaal schalen, stateless services
  - `topologySpreadConstraints`: replicas over nodes verspreiden
  - Requests, limits en de metrics-server
  - HorizontalPodAutoscaler: demo en integratie in je Helm chart
  - Loadtesten met `hey` en `k6`
  - Fouten zoeken (`<unknown>`, `Pending`, alles op één node)

## [Les 14 – Cloudflare](14-Cloudflare/) *[Komt binnenkort]*

- **Onderwerpen:**
  - Tunneling: Cloudflare Tunnel zonder open inbound poorten
  - App security: WAF, rate limiting, DDoS-bescherming
  - App login: Zero Trust Access (identity-based toegang zonder VPN)
  - App deployment: DNS, SSL/TLS, Cloudflare Pages
  - Workers: serverless functies op de edge

## [Les 15 – Cloud Providers & Cloud Services](15-Cloud-Providers/) *[Komt binnenkort]*

- **Onderwerpen:**
  - Cloud computing basics: on-premise vs cloud, IaaS/PaaS/SaaS
  - Overzicht cloudproviders: AWS, Azure, GCP, Linode, DigitalOcean, Oracle Cloud, Hetzner
  - Kerninfrastructuur: compute, storage, networking, managed databases
  - Regions, availability zones, kostenbeheer, shared responsibility model

---

# Curriculum per opleiding

Dit vak wordt gebruikt voor twee opleidingen met elk hun eigen traject door de lessen hierboven. Zie ook [Evaluatie](00-Assessment/) — elke opleiding heeft er een eigen permanente evaluatie en eindopdracht.

## Devops & Cloud Computing (B-VIV-V3R316)

| # | Les | Verplicht/optioneel |
|---|---|---|
| 1 | [Docker Basics](01-Docker/) | Verplicht |
| 2 | [Dockerfile](02-Dockerfile/) | Verplicht |
| 3 | [Docker Compose](03-Compose/) | Verplicht |
| 4 | [Docker Networking](04-Docker-networking/) | Verplicht |
| 6 | [Kubernetes](06-Kubernetes/) | Verplicht |
| 7 | [Helm](07-Helm/) | Verplicht |
| 8 | [Ingress & Reverse Proxies](08-Ingress-and-Reverse-Proxies/) | Verplicht |
| 14 | [Cloudflare](14-Cloudflare/) *(nieuw, nog te schrijven)* | Verplicht |
| 9 | [CI/CD](09-CI-CD/) | Verplicht |
| 12 | [Monitoring & Observability](12-Monitoring/) | Optioneel, indien tijd |

> Evaluatie: zie [PE1-2 en Final Assessment](00-Assessment/Devops/).

## Cloud Infrastructure (B-VIV-V3R449)

| # | Les | Verplicht/optioneel |
|---|---|---|
| 15 | [Cloud Providers & Cloud Services](15-Cloud-Providers/) *(nieuw, nog te schrijven)* | Verplicht |
| 5 | [Infrastructure as Code](05-IaC/) | Verplicht |
| 6 | [Kubernetes](06-Kubernetes/) | Verplicht |
| 7 | [Helm](07-Helm/) | Verplicht |
| 8 | [Ingress & Reverse Proxies](08-Ingress-and-Reverse-Proxies/) | Verplicht |
| 10 | [Service Mesh & Microservices](10-Service-Mesh-and-Microservices/) | Optioneel, indien tijd |
| 11 | [Security & DevSecOps](11-Security-and-Devops/) | Optioneel, indien tijd |
| 12 | [Monitoring & Observability](12-Monitoring/) | Optioneel, indien tijd |

> Evaluatie: zie [PE1 en Final Assessment](00-Assessment/CloudInfrastructure/).

---

# Introductie

Deze cursus **DevOps & Cloud Infrastructure** biedt een praktijkgerichte inleiding in de moderne manier van software ontwikkelen, uitrollen en beheren.  

We starten met **Docker** als basis van containerisatie, gevolgd door **Dockerfile** en **Docker Compose** voor multi-container applicaties. Vervolgens leren we **Docker Networking** voor complexe communicatie patronen.

Een belangrijke stap is **Infrastructure as Code (IAC)** met **Ansible** en **Terraform**, waarmee we complete infrastructuur automatiseren. Daarna bouwen we verder naar **Kubernetes** voor enterprise orchestratie, **CI/CD** pipelines, en cloud-native tools zoals **Helm, Traefik en monitoring oplossingen**.

### Doelstellingen

- Begrijpen waarom containerisatie en orkestratie essentieel zijn voor moderne software development.
- Leren werken met Docker ecosysteem voor development, testing en productie.
- Infrastructure as Code beheersen voor geautomatiseerd infrastructuur beheer.
- Inzicht krijgen in Kubernetes als standaard voor cloud deployment en orchestratie.
- Kennismaken met CI/CD pipelines, monitoring en enterprise-ready infrastructuurtools.
- Praktische ervaring opbouwen met industry-standard DevOps workflows.

### Voor wie?

- Studenten en professionals die inzicht willen krijgen in **DevOps** en **Cloud Infrastructure**.
- Basiskennis Linux en command line is een pluspunt.
- Interesse in automatisering, cloud platforms en moderne development practices.
- Voorbereiding op DevOps Engineer, Site Reliability Engineer of Cloud Infrastructure rollen.

---