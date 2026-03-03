output "docdb_endpoint" {
  value = aws_docdb_cluster.main.endpoint
}

output "docdb_reader_endpoint" {
  value = aws_docdb_cluster.main.reader_endpoint
}

output "docdb_port" {
  value = aws_docdb_cluster.main.port
}

output "redis_endpoint" {
  value = aws_elasticache_cluster.redis.cache_nodes[0].address
}

output "redis_port" {
  value = aws_elasticache_cluster.redis.cache_nodes[0].port
}