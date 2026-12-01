variable "project_name" {
  default = "cloudcase-hub"
  type    = string
}

variable "environment" {
  default = "dev"
  type    = string
}

variable "active_catalog_version" {
  description = "Active published question catalog version"
  type        = string
  default     = "1.0.0"

  validation {
    condition = can(
      regex("^[0-9]+\\.[0-9]+\\.[0-9]+$", var.active_catalog_version)
    )

    error_message = "The catalog version must follow the MAJOR.MINOR.PATCH format."
  }
}