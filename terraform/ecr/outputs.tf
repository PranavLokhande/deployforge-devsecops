output "repository_url" {
  description = "Private ECR registry URI"
  value       = aws_ecr_repository.releaseguard.repository_url
}
