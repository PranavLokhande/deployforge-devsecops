variable "aws_region" {
  description = "AWS region for the private ECR repository"
  type        = string
  default     = "ap-south-1"
}
variable "repository_name" {
  description = "Private container registry name"
  type        = string
  default     = "releaseguard-lab"
}
