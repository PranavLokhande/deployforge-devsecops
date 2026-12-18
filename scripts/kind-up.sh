#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
kind create cluster --name releaseguard --wait 120s
docker build --build-arg APP_VERSION=local -t releaseguard:local .
kind load docker-image releaseguard:local --name releaseguard
kubectl --context kind-releaseguard apply -k k8s/base
kubectl --context kind-releaseguard -n releaseguard rollout status deployment/releaseguard --timeout=150s
echo "Run: kubectl --context kind-releaseguard -n releaseguard port-forward svc/releaseguard 8080:8080"
