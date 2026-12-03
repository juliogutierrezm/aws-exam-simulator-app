resource "aws_dynamodb_table" "discussions" {
  name         = "${var.project_name}-${var.environment}-discussions"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "PK"
  range_key    = "SK"

  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }

  attribute {
    name = "PK"
    type = "S"
  }

  attribute {
    name = "SK"
    type = "S"
  }

  tags = {
    Project     = var.project_name
    Environment = var.environment
    Purpose     = "question-discussions"
  }
}

resource "aws_iam_role" "discussions_lambda" {
  name = "${var.project_name}-${var.environment}-discussions-lambda-role"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "discussions_lambda_basic_execution" {
  role       = aws_iam_role.discussions_lambda.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "discussions_dynamodb" {
  name = "${var.project_name}-${var.environment}-discussions-dynamodb"
  role = aws_iam_role.discussions_lambda.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["dynamodb:GetItem", "dynamodb:BatchGetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem"]
        Resource = aws_dynamodb_table.discussions.arn
      },
      {
        Effect   = "Allow"
        Action   = ["dynamodb:GetItem"]
        Resource = aws_dynamodb_table.user_data.arn
      },
      {
        Effect   = "Allow"
        Action   = ["dynamodb:GetItem"]
        Resource = aws_dynamodb_table.content.arn
      }
    ]
  })
}

data "archive_file" "discussions_lambda" {
  type        = "zip"
  source_file = "${local.lambda_source_path}/discussions/handler.js"
  output_path = "${local.lambda_artifacts_path}/discussions-lambda.zip"
}

resource "aws_lambda_function" "discussions" {
  function_name    = "${var.project_name}-${var.environment}-discussions"
  filename         = data.archive_file.discussions_lambda.output_path
  source_code_hash = data.archive_file.discussions_lambda.output_base64sha256
  role             = aws_iam_role.discussions_lambda.arn
  handler          = "handler.handler"
  runtime          = "nodejs24.x"
  timeout          = 15
  memory_size      = 256

  environment {
    variables = {
      TABLE_NAME                        = aws_dynamodb_table.user_data.name
      CONTENT_TABLE_NAME                = aws_dynamodb_table.content.name
      DISCUSSIONS_TABLE_NAME            = aws_dynamodb_table.discussions.name
      DISCUSSIONS_PAGE_DEFAULT          = tostring(var.discussion_page_default)
      DISCUSSIONS_PAGE_MAX              = tostring(var.discussion_page_max)
      DISCUSSIONS_CONTENT_MAX           = tostring(var.discussion_content_max)
      DISCUSSIONS_POST_INTERVAL_SECONDS = tostring(var.discussion_post_interval_seconds)
    }
  }
}

resource "aws_apigatewayv2_integration" "discussions" {
  api_id                 = aws_apigatewayv2_api.main.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.discussions.invoke_arn
  integration_method     = "POST"
  payload_format_version = "2.0"
}

locals {
  discussion_routes = {
    summary        = { route_key = "GET /attempts/{attemptId}/discussions/summary", method = "GET", permission_path = "attempts/*/discussions/summary" }
    list_comments  = { route_key = "GET /attempts/{attemptId}/questions/{questionId}/discussions", method = "GET", permission_path = "attempts/*/questions/*/discussions" }
    list_replies   = { route_key = "GET /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/replies", method = "GET", permission_path = "attempts/*/questions/*/discussions/comments/*/replies" }
    create_comment = { route_key = "POST /attempts/{attemptId}/questions/{questionId}/discussions/comments", method = "POST", permission_path = "attempts/*/questions/*/discussions/comments" }
    create_reply   = { route_key = "POST /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/replies", method = "POST", permission_path = "attempts/*/questions/*/discussions/comments/*/replies" }
    edit_comment   = { route_key = "PATCH /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}", method = "PATCH", permission_path = "attempts/*/questions/*/discussions/comments/*" }
    delete_comment = { route_key = "DELETE /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}", method = "DELETE", permission_path = "attempts/*/questions/*/discussions/comments/*" }
    vote_comment   = { route_key = "PUT /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/vote", method = "PUT", permission_path = "attempts/*/questions/*/discussions/comments/*/vote" }
    unvote_comment = { route_key = "DELETE /attempts/{attemptId}/questions/{questionId}/discussions/comments/{commentId}/vote", method = "DELETE", permission_path = "attempts/*/questions/*/discussions/comments/*/vote" }
    edit_reply     = { route_key = "PATCH /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}", method = "PATCH", permission_path = "attempts/*/questions/*/discussions/replies/*" }
    delete_reply   = { route_key = "DELETE /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}", method = "DELETE", permission_path = "attempts/*/questions/*/discussions/replies/*" }
    vote_reply     = { route_key = "PUT /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}/vote", method = "PUT", permission_path = "attempts/*/questions/*/discussions/replies/*/vote" }
    unvote_reply   = { route_key = "DELETE /attempts/{attemptId}/questions/{questionId}/discussions/replies/{replyId}/vote", method = "DELETE", permission_path = "attempts/*/questions/*/discussions/replies/*/vote" }
  }
}

resource "aws_apigatewayv2_route" "discussions" {
  for_each = local.discussion_routes
  api_id   = aws_apigatewayv2_api.main.id

  route_key = each.value.route_key
  target    = "integrations/${aws_apigatewayv2_integration.discussions.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_discussions" {
  for_each = local.discussion_routes

  statement_id  = "AllowDiscussion${each.key}"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.discussions.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/${each.value.method}/${each.value.permission_path}"
}
