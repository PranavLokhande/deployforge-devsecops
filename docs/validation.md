# Packaging validation

Executed in the packaging workspace with Node.js v24.24.0:

- Syntax checks: passed
- Automated Node tests: **10 passed, 0 failed**
- Live HTTP smoke test against a locally started process: passed
- 25 normal load requests: 0 failures, observed client-side p95 36.95 ms
- 25 mixed demo requests: 3 intentional simulated HTTP 503 responses, observed client-side p95 702.58 ms
- YAML/JSON parsing: passed
- Bash script syntax: passed

The load numbers are a single small local smoke run, not a performance benchmark or a production SLO. Docker, Kubernetes, Trivy, Grafana/Prometheus runtime, Jenkins and Terraform were not available for execution in this workspace. Run the CI pipeline and local lab to validate those environments.
