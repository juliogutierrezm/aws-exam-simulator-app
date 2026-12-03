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

variable "discussion_page_default" {
  description = "Default page size for question discussions"
  type        = number
  default     = 20
  validation {
    condition     = var.discussion_page_default >= 1 && var.discussion_page_default <= 50
    error_message = "The discussion default page size must be between 1 and 50."
  }
}

variable "discussion_page_max" {
  description = "Maximum page size for question discussions"
  type        = number
  default     = 50
  validation {
    condition     = var.discussion_page_max >= var.discussion_page_default && var.discussion_page_max <= 50
    error_message = "The discussion page maximum must be at least the default and no greater than 50."
  }
}

variable "discussion_content_max" {
  description = "Maximum characters in a discussion post"
  type        = number
  default     = 2000
  validation {
    condition     = var.discussion_content_max >= 1 && var.discussion_content_max <= 2000
    error_message = "The discussion content limit must be between 1 and 2000 characters."
  }
}

variable "discussion_post_interval_seconds" {
  description = "Minimum time between discussion posts by one user"
  type        = number
  default     = 5
  validation {
    condition     = var.discussion_post_interval_seconds >= 5 && var.discussion_post_interval_seconds <= 3600
    error_message = "The discussion post interval must be between 5 and 3600 seconds."
  }
}
