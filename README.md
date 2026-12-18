# ReleaseGuard — DevSecOps & SRE Release Engineering Lab

An end-to-end delivery pipeline for a stateless shipping quote API. This is a portfolio lab designed to show how a team builds, tests, scans, ships, observes and recovers an application, without requiring a paid cloud cluster.

## Stack
Node.js 22 (dependency-free HTTP service + web console), Docker, Docker Compose, GitHub Actions, Jenkins, Trivy, Kubernetes (kind), Kustomize, Prometheus, Grafana, Terraform (optional AWS ECR provisioning).

## Architecture

```mermaid
flowchart LR
  A[Developer push] --> B[Unit + HTTP tests]
  B --> C[Container build]
  C --> D[Trivy security scan]
  D --> E[Container smoke test]
  E --> F[kind staging deployment]
  F --> G[Bad-image rollback drill]
  G --> H[Publish tested SHA image to GHCR]
  I[Local Compose API] --> J[Prometheus metrics]
  J --> K[Grafana dashboards]
  J --> L[Alert rules]
  M[Terraform optional] --> N[AWS private ECR]
```

## Quick start (Windows/Linux/macOS)

### 1. Application only — no Docker required
Install Node.js 22 LTS (or 24). In the extracted repository root:
```sh
npm ci
npm test
npm start
```
Open http://localhost:8080. The UI includes the quote form, release metadata, readiness and response inspector.

### 2. Full local observability stack
Install Docker Desktop or Docker Engine + Compose. From the repo root:
```sh
docker compose up --build -d
docker compose ps
node scripts/smoke.mjs
```

| Component | Local URL |
|---|---|
| Service console | http://localhost:8080 |
| Prometheus | http://localhost:9090 |
| Grafana | http://localhost:3000 |

Grafana demo username: `admin`; password: `releaseguard-local` (override GRAFANA_PASSWORD before first launch).
Open **Dashboards → ReleaseGuard → ReleaseGuard • Service reliability**. Run traffic below to populate charts.

```sh
node scripts/load.mjs http://localhost:8080 100 normal
node scripts/load.mjs http://localhost:8080 100 fault
```
The first is a normal workload; the second uses bounded demo-only latency and 503 responses. Check Prometheus > Alerts and runbook. Graphs may initially show no data until multiple scrapes/requests occur.
```sh
docker compose down
```
Use `docker compose down -v` only if you intentionally want to delete local monitoring data.

### 3. Kubernetes deployment (local staging)
Install Docker, kind, kubectl, and Node.js. Bash scripts run via Git Bash or WSL on Windows when the required tools are on PATH.
```sh
bash scripts/kind-up.sh
kubectl --context kind-releaseguard -n releaseguard port-forward svc/releaseguard 8080:8080
```
Use a separate terminal for `node scripts/smoke.mjs`. Stop the Compose stack first if port 8080 is occupied.

Demonstrate a new immutable image rollout:
```sh
docker build --build-arg APP_VERSION=v2 -t releaseguard:v2 .
kind load docker-image releaseguard:v2 --name releaseguard
bash scripts/rollout.sh releaseguard:v2
```
The rollout helper guards against accidentally modifying a non-kind context. Its return code is non-zero if a candidate fails (even if recovery succeeds). A rollback drill:
```sh
ROLLOUT_TIMEOUT=25s bash scripts/rollout.sh releaseguard:does-not-exist
kubectl --context kind-releaseguard -n releaseguard get pods
```
Wait for recovery and restart port-forward if its underlying pod was replaced, then smoke-test. The prior image is restored. The optional HPA requires Metrics Server; it is not applied automatically.

Delete your lab cluster when done:
```sh
kind delete cluster --name releaseguard
```

## API

| Method | Path | Purpose |
|---|---|---|
| GET | / | Service console |
| GET | /livez | Liveness |
| GET | /readyz | Readiness |
| GET | /api/version | Image version, commit and instance |
| POST | /api/quote | Quote with `{"weight_grams":1500,"zone":"local"}` |
| GET | /metrics | Prometheus-format counters and histogram |
| GET | /demo/fault?mode=error | Bounded 503; demo mode only |
| GET | /demo/fault?mode=slow | Bounded latency; demo mode only |

The sample quotes are illustrative and not linked to a shipping provider. Demo mode is enabled only in local Compose. To enable it in a local native PowerShell session: `$env:DEMO_MODE="true"; npm start`.

## CI/CD
The GitHub workflow runs on PRs/main and manual triggers:
1. Install lockfile, syntax-check and run unit/integration tests.
2. Build a SHA-labelled container and scan for fixed HIGH/CRITICAL vulnerabilities with Trivy. Failures block publishing.
3. Smoke-test the container.
4. Deploy two replicas to a disposable kind cluster, test health/API/metrics and verify recovery from an intentionally missing image.
5. Export the exact scanned/tested image and publish on main to GHCR using a unique commit SHA tag. No cloud deployment credentials are needed.

Check **Actions** after pushing. The GHCR package may be private by default; configure access intentionally. Jenkinsfile provides a separate basic CI path for a Linux agent with Node.js, Docker and a Jenkins Pipeline setup; it builds and smoke-tests but does not publish or deploy.

### Optional Terraform cloud registry
The `terraform/ecr` module provisions a private AWS ECR repository with immutable tags, scan on push, encryption and lifecycle retention. This is separate from GHCR and does not deploy a cloud service. AWS credentials and Terraform >=1.6 are required. AWS charges may apply; review the plan before any apply.
```sh
cd terraform/ecr
terraform init
terraform fmt -check
terraform validate
terraform plan
```
Do not commit credentials, state or plan files. No resources are created by this project unless you explicitly apply Terraform. If you apply it, inspect costs and clean up with a reviewed destroy; the repository refuses deletion when images remain by default.

## Reliability and security
- Structured logs with request IDs; no user request bodies logged.
- Fixed route labels prevent unbounded Prometheus cardinality.
- Readiness/liveness separation and graceful SIGTERM shutdown.
- Non-root container, read-only Kubernetes filesystem, no service-account token, all Linux capabilities dropped, CPU/memory requests and limits.
- Rolling update with zero allowed unavailable replicas and a PodDisruptionBudget (voluntary disruptions).
- SLO examples and incident instructions in [docs/incident-runbook.md](docs/incident-runbook.md).
- Demo-only observability endpoints and credentials; local Compose binds to 127.0.0.1. For a real system add public ingress/TLS, auth, network policy, remote metrics, secret management, dependency/base-image patch process, image signatures, centralized logs and alert notifications. These are not implemented. An immutable tag is used by convention on GHCR; registry tag overwrites are not technically prevented.

## GitHub setup
Create an empty public repository called `releaseguard-devops-platform`.
```sh
git init
git add .
git commit -m "Initial ReleaseGuard DevSecOps lab"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/releaseguard-devops-platform.git
git push -u origin main
```
Replace YOUR_USERNAME. Review Actions results and save evidence from your own runs. Do not claim production deployment, a measured uptime SLO, or a performance improvement without measurement.

## Validation status
The Node test suite and code syntax checks are executed in the packaging environment. Full Docker/Kubernetes/Trivy/Jenkins/Terraform execution is not verified there because those tools are not available; CI and the local commands are provided to validate those separately.
