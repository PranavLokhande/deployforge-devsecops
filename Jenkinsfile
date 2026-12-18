pipeline {
  agent any
  options { timestamps(); disableConcurrentBuilds() }
  stages {
    stage('Validate') {
      steps { sh 'npm ci && npm run check' }
    }
    stage('Test') {
      steps { sh 'npm test' }
    }
    stage('Build image') {
      steps { sh 'docker build --build-arg APP_VERSION="$BUILD_NUMBER" --build-arg GIT_COMMIT="$GIT_COMMIT" -t releaseguard:jenkins-$BUILD_NUMBER .' }
    }
    stage('Smoke test') {
      steps {
        sh '''
          set -eu
          cid=$(docker run -d -p 127.0.0.1::8080 releaseguard:jenkins-$BUILD_NUMBER)
          trap 'docker rm -f "$cid" >/dev/null 2>&1 || true' EXIT
          address=$(docker port "$cid" 8080/tcp | head -n 1)
          node scripts/smoke.mjs "http://$address"
        '''
      }
    }
  }
}
