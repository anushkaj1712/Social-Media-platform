resource "aws_docdb_cluster" "main" {
  cluster_identifier      = "${var.project_name}-${var.environment}"
  engine                  = "docdb"
  master_username         = var.master_username
  master_password         = var.master_password
  backup_retention_period = var.backup_retention_period
  preferred_backup_window = "07:00-09:00"
  skip_final_snapshot     = var.environment != "prod"
  
  vpc_security_group_ids = [var.security_group_id]
  db_subnet_group_name   = aws_docdb_subnet_group.main.name

  tags = {
    Name        = "${var.project_name}-docdb"
    Environment = var.environment
  }
}

resource "aws_docdb_cluster_instance" "cluster_instances" {
  count              = var.instance_count
  identifier         = "${var.project_name}-${var.environment}-${count.index}"
  cluster_identifier = aws_docdb_cluster.main.id
  instance_class     = var.instance_class

  tags = {
    Name        = "${var.project_name}-docdb-${count.index}"
    Environment = var.environment
  }
}

resource "aws_docdb_subnet_group" "main" {
  name        = "${var.project_name}-docdb-subnet-group"
  subnet_ids  = var.subnet_ids

  tags = {
    Name        = "${var.project_name}-docdb-subnet-group"
    Environment = var.environment
  }
}

resource "aws_elasticache_cluster" "redis" {
  cluster_id           = "${var.project_name}-${var.environment}"
  engine              = "redis"
  node_type           = var.redis_node_type
  num_cache_nodes     = var.redis_num_nodes
  parameter_group_name = "default.redis7"
  port                = 6379
  subnet_group_name   = aws_elasticache_subnet_group.redis.name
  security_group_ids  = [var.redis_security_group_id]

  tags = {
    Name        = "${var.project_name}-redis"
    Environment = var.environment
  }
}

resource "aws_elasticache_subnet_group" "redis" {
  name        = "${var.project_name}-redis-subnet-group"
  subnet_ids  = var.subnet_ids

  tags = {
    Name        = "${var.project_name}-redis-subnet-group"
    Environment = var.environment
  }
}