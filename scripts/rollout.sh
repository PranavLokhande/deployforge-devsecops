#!/usr/bin/env bash
set -euo pipefail
if [[ $# != 1 ]]; then echo "Usage: scripts/rollout.sh IMAGE[:TAG|@DIGEST]" >&2; exit 2; fi
ns="${RELEASE_NAMESPACE:-releaseguard}"
image="$1"
timeout="${ROLLOUT_TIMEOUT:-150s}"
context="$(kubectl config current-context)"
if [[ "$context" != kind-releaseguard && "${ALLOW_NON_LAB_CONTEXT:-}" != yes ]]; then
  echo "Refusing rollout on context $context. For a verified non-lab context set ALLOW_NON_LAB_CONTEXT=yes." >&2; exit 2
fi
# Require an existing healthy deployment so rollback has a known-good revision.
kubectl -n "$ns" rollout status deployment/releaseguard --timeout=60s
previous="$(kubectl -n "$ns" get deployment releaseguard -o jsonpath='{.spec.template.spec.containers[?(@.name=="api")].image}')"
if [[ "$image" == "$previous" ]];then echo "Use a unique image tag or digest." >&2;exit 2;fi
echo "Updating $previous -> $image"
kubectl -n "$ns" set image deployment/releaseguard api="$image"
if kubectl -n "$ns" rollout status deployment/releaseguard --timeout="$timeout"; then
  echo "Rollout successful"
else
  echo "Rollout failed; restoring previous image $previous" >&2
  kubectl -n "$ns" set image deployment/releaseguard api="$previous"
  kubectl -n "$ns" rollout status deployment/releaseguard --timeout=150s
  exit 1
fi
