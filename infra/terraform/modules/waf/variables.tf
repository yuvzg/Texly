variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "alb_arn" {
  type    = string
  default = ""
}

variable "auth_rate_limit_5m" {
  type    = number
  default = 100
}

variable "compile_rate_limit_5m" {
  type    = number
  default = 120
}

variable "global_rate_limit_5m" {
  type    = number
  default = 2000
}
