# Incident runbook — ReleaseGuard

## Service-level indicators
- Availability: successful (non-5xx) quote requests / all quote requests; do not include probes or injected faults.
- Latency: p95 quote HTTP request duration.
- Illustrative target: 99.9% availability and p95 < 500 ms over a rolling 30-day window. This repository does not establish that result; collect adequate traffic and evaluate SLOs before making reliability claims.

## Triage
1. Open Prometheus Targets, inspect `up{job="releaseguard"}`; check Grafana error and latency graphs.
2. In local Compose, run `docker compose ps` and `docker compose logs --tail=100 api`.
3. In the dedicated kind cluster: `kubectl --context kind-releaseguard -n releaseguard get pods`, `kubectl --context kind-releaseguard -n releaseguard describe deployment releaseguard`, `kubectl --context kind-releaseguard -n releaseguard logs -l app=releaseguard --tail=100 --prefix`.
4. Check recent image changes: `kubectl --context kind-releaseguard -n releaseguard rollout history deploy/releaseguard`.
5. Verify health and build metadata through the local port-forward, then run `node scripts/smoke.mjs`.
6. For a bad release, restore the previous verified immutable image using `scripts/rollout.sh`; or use `kubectl --context kind-releaseguard -n releaseguard rollout undo deployment/releaseguard` and verify rollout + smoke.
7. Record timeline, user impact, root cause (when confirmed), mitigation and follow-up actions. Do not expose or log secrets.

## Local fault exercise
1. Launch Compose, open the UI, and click "Simulate outage" at least five times after Prometheus has scraped.
2. Wait for scraping and rule evaluation, then inspect Alerting in Prometheus. The dedicated DemoErrors rule should fire if the observed counter increases enough within 2 minutes. A first sample with an already-increased value is not an observed increase; generate more traffic after scraping.
3. Alternatively, run `node scripts/load.mjs http://localhost:8080 100 fault`. Inspect demo-route 5xx and latency panels.
4. Stop generating faults; confirm the alert clears after the lookback window.
5. This bounded fault endpoint deliberately affects only one request, only in demo mode. It is disabled by default and in Kubernetes manifests.

Monitoring is provisioned in Compose; the Kubernetes lab focuses on rollout behavior. Alertmanager notification routing is not included.
