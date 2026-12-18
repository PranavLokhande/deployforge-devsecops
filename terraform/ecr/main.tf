resource "aws_ecr_repository" "releaseguard" {
  name                 = var.repository_name
  image_tag_mutability = "IMMUTABLE"
  force_delete         = false
  image_scanning_configuration {
    scan_on_push = true
  }
  encryption_configuration {
    encryption_type = "AES256"
  }
}
resource "aws_ecr_lifecycle_policy" "releaseguard" {
  repository = aws_ecr_repository.releaseguard.name
  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Retain the most recent 20 images"
      selection = {
        tagStatus   = "any"
        countType   = "imageCountMoreThan"
        countNumber = 20
      }
      action = { type = "expire" }
    }]
  })
}
