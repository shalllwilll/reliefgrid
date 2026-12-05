# Kubernetes

```bash
kubectl apply -f ops/k8s/00-namespace.yaml
kubectl -n reliefgrid create secret generic reliefgrid --from-literal=jwt-secret=change-me
kubectl apply -f ops/k8s/
kubectl -n reliefgrid get hpa -w   # then run: npm run surge -- --url http://<ingress>/api
```

Images are built by the CI workflow (`docker build` for each service). On a local
cluster such as kind or minikube, load them with `kind load docker-image reliefgrid/<name>:latest`.
The HPA needs metrics-server installed.
