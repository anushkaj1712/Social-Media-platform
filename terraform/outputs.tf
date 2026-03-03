output "vpc_id" {
  description = "VPC ID"
  value       = module.vpc.vpc_id
}

output "eks_cluster_id" {
  description = "EKS cluster ID"
  value       = module.eks.cluster_id
}

output "eks_cluster_endpoint" {
  description = "EKS cluster endpoint"
  value       = module.eks.cluster_endpoint
}

output "eks_cluster_security_group_id" {
  description = "EKS cluster security group ID"
  value       = module.eks.cluster_security_group_id
}

output "db_cluster_endpoint" {
  description = "DocumentDB cluster endpoint"
  value       = aws_docdb_cluster.social_media.endpoint
}

output "db_cluster_reader_endpoint" {
  description = "DocumentDB cluster reader endpoint"
  value       = aws_docdb_cluster.social_media.reader_endpoint
}

output "redis_endpoint" {
  description = "ElastiCache Redis endpoint"
  value       = aws_elasticache_cluster.redis.cache_nodes[0].address
}

output "redis_port" {
  description = "ElastiCache Redis port"
  value       = aws_elasticache_cluster.redis.cache_nodes[0].port
}

output "s3_bucket_id" {
  description = "S3 bucket ID"
  value       = aws_s3_bucket.uploads.id
}

output "s3_bucket_arn" {
  description = "S3 bucket ARN"
  value       = aws_s3_bucket.uploads.arn
}

output "cloudfront_domain_name" {
  description = "CloudFront distribution domain name"
  value       = try(aws_cloudfront_distribution.cdn[0].domain_name, "")
}

output "alb_dns_name" {
  description = "Application Load Balancer DNS name"
  value       = try(module.alb[0].lb_dns_name, "")
}

output "kubectl_config" {
  description = "kubectl config command"
  value       = "aws eks update-kubeconfig --name ${module.eks.cluster_name} --region ${var.aws_region}"
}

output "grafana_endpoint" {
  description = "Grafana endpoint"
  value       = try("http://${module.alb[0].lb_dns_name}/grafana", "")
}

output "kibana_endpoint" {
  description = "Kibana endpoint"
  value       = try("http://${module.alb[0].lb_dns_name}/kibana", "")
}

output "prometheus_endpoint" {
  description = "Prometheus endpoint"
  value       = try("http://${module.alb[0].lb_dns_name}/prometheus", "")
}