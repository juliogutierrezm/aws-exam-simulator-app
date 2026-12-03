resource "aws_apigatewayv2_api" "main" {
  name          = "${var.project_name}-${var.environment}-api"
  protocol_type = "HTTP"

  cors_configuration {
    allow_origins     = ["http://localhost:4200"]
    allow_methods     = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
    allow_headers     = ["authorization", "content-type"]
    allow_credentials = false
    max_age           = 3600
  }
}

resource "aws_apigatewayv2_stage" "default" {
  api_id = aws_apigatewayv2_api.main.id

  name        = "$default"
  auto_deploy = true
}

resource "aws_apigatewayv2_authorizer" "cognito" {
  api_id = aws_apigatewayv2_api.main.id

  authorizer_type = "JWT"
  name            = "${var.project_name}-${var.environment}-cognito"

  identity_sources = [
    "$request.header.Authorization"
  ]

  jwt_configuration {
    audience = [
      aws_cognito_user_pool_client.web.id
    ]

    issuer = "https://${aws_cognito_user_pool.main.endpoint}"
  }
}

# ============================================================
# POST /attempts
# ============================================================

resource "aws_apigatewayv2_integration" "create_attempt" {
  api_id = aws_apigatewayv2_api.main.id

  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.create_attempt.invoke_arn
  integration_method = "POST"

  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "create_attempt" {
  api_id = aws_apigatewayv2_api.main.id

  route_key = "POST /attempts"
  target    = "integrations/${aws_apigatewayv2_integration.create_attempt.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_create_attempt" {
  statement_id  = "AllowApiGatewayCreateAttempt"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.create_attempt.function_name
  principal     = "apigateway.amazonaws.com"

  source_arn = "${aws_apigatewayv2_api.main.execution_arn}/*/POST/attempts"
}

# ============================================================
# GET /attempts/{attemptId}
# ============================================================

resource "aws_apigatewayv2_integration" "get_attempt" {
  api_id = aws_apigatewayv2_api.main.id

  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.get_attempt.invoke_arn
  integration_method = "POST"

  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "get_attempt" {
  api_id = aws_apigatewayv2_api.main.id

  route_key = "GET /attempts/{attemptId}"
  target    = "integrations/${aws_apigatewayv2_integration.get_attempt.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_get_attempt" {
  statement_id  = "AllowApiGatewayGetAttempt"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.get_attempt.function_name
  principal     = "apigateway.amazonaws.com"

  source_arn = "${aws_apigatewayv2_api.main.execution_arn}/*/GET/attempts/*"
}

# ============================================================
# PUT /attempts/{attemptId}/answers/{questionId}
# ============================================================

resource "aws_apigatewayv2_integration" "update_answer" {
  api_id = aws_apigatewayv2_api.main.id

  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.update_answer.invoke_arn
  integration_method = "POST"

  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "update_answer" {
  api_id = aws_apigatewayv2_api.main.id

  route_key = "PUT /attempts/{attemptId}/answers/{questionId}"
  target    = "integrations/${aws_apigatewayv2_integration.update_answer.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_update_answer" {
  statement_id  = "AllowApiGatewayUpdateAnswer"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.update_answer.function_name
  principal     = "apigateway.amazonaws.com"

  source_arn = "${aws_apigatewayv2_api.main.execution_arn}/*/PUT/attempts/*/answers/*"
}

# ============================================================
# POST /attempts/{attemptId}/complete
# ============================================================

resource "aws_apigatewayv2_integration" "complete_attempt" {
  api_id = aws_apigatewayv2_api.main.id

  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.complete_attempt.invoke_arn
  integration_method = "POST"

  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "complete_attempt" {
  api_id = aws_apigatewayv2_api.main.id

  route_key = "POST /attempts/{attemptId}/complete"
  target    = "integrations/${aws_apigatewayv2_integration.complete_attempt.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_complete_attempt" {
  statement_id  = "AllowApiGatewayCompleteAttempt"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.complete_attempt.function_name
  principal     = "apigateway.amazonaws.com"

  source_arn = "${aws_apigatewayv2_api.main.execution_arn}/*/POST/attempts/*/complete"
}

# ============================================================
# POST /attempts/{attemptId}/cancel
# ============================================================

resource "aws_apigatewayv2_integration" "cancel_attempt" {
  api_id = aws_apigatewayv2_api.main.id

  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.cancel_attempt.invoke_arn
  integration_method = "POST"

  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "cancel_attempt" {
  api_id = aws_apigatewayv2_api.main.id

  route_key = "POST /attempts/{attemptId}/cancel"
  target    = "integrations/${aws_apigatewayv2_integration.cancel_attempt.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_cancel_attempt" {
  statement_id  = "AllowApiGatewayCancelAttempt"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.cancel_attempt.function_name
  principal     = "apigateway.amazonaws.com"

  source_arn = "${aws_apigatewayv2_api.main.execution_arn}/*/POST/attempts/*/cancel"
}

# ============================================================
# GET /users/me/attempts
# ============================================================

resource "aws_apigatewayv2_integration" "get_user_attempts" {
  api_id = aws_apigatewayv2_api.main.id

  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.get_user_attempts.invoke_arn
  integration_method = "POST"

  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "get_user_attempts" {
  api_id = aws_apigatewayv2_api.main.id

  route_key = "GET /users/me/attempts"
  target    = "integrations/${aws_apigatewayv2_integration.get_user_attempts.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_get_user_attempts" {
  statement_id  = "AllowApiGatewayGetUserAttempts"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.get_user_attempts.function_name
  principal     = "apigateway.amazonaws.com"

  source_arn = "${aws_apigatewayv2_api.main.execution_arn}/*/GET/users/me/attempts"
}

# ============================================================
# GET /questions
# ============================================================

resource "aws_apigatewayv2_integration" "query_questions" {
  api_id = aws_apigatewayv2_api.main.id

  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.query_questions.invoke_arn
  integration_method = "POST"

  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "query_questions" {
  api_id = aws_apigatewayv2_api.main.id

  route_key = "GET /questions"
  target    = "integrations/${aws_apigatewayv2_integration.query_questions.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_query_questions" {
  statement_id  = "AllowApiGatewayQueryQuestions"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.query_questions.function_name
  principal     = "apigateway.amazonaws.com"

  source_arn = "${aws_apigatewayv2_api.main.execution_arn}/*/GET/questions"
}

# ============================================================
# GET /questions/availability
# ============================================================

resource "aws_apigatewayv2_integration" "question_availability" {
  api_id                 = aws_apigatewayv2_api.main.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.question_availability.invoke_arn
  integration_method     = "POST"
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "question_availability" {
  api_id             = aws_apigatewayv2_api.main.id
  route_key          = "GET /questions/availability"
  target             = "integrations/${aws_apigatewayv2_integration.question_availability.id}"
  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_question_availability" {
  statement_id  = "AllowApiGatewayQuestionAvailability"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.question_availability.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.main.execution_arn}/*/GET/questions/availability"
}

# ============================================================
# GET /attempts/{attemptId}/result
# ============================================================

resource "aws_apigatewayv2_integration" "get_result" {
  api_id = aws_apigatewayv2_api.main.id

  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.get_result.invoke_arn
  integration_method = "POST"

  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "get_result" {
  api_id = aws_apigatewayv2_api.main.id

  route_key = "GET /attempts/{attemptId}/result"
  target    = "integrations/${aws_apigatewayv2_integration.get_result.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_get_result" {
  statement_id  = "AllowApiGatewayGetResult"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.get_result.function_name
  principal     = "apigateway.amazonaws.com"

  source_arn = "${aws_apigatewayv2_api.main.execution_arn}/*/GET/attempts/*/result"
}

# ============================================================
# GET /attempts/{attemptId}/questions
# ============================================================

resource "aws_apigatewayv2_integration" "get_attempt_questions" {
  api_id = aws_apigatewayv2_api.main.id

  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.get_attempt_questions.invoke_arn
  integration_method = "POST"

  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "get_attempt_questions" {
  api_id = aws_apigatewayv2_api.main.id

  route_key = "GET /attempts/{attemptId}/questions"
  target    = "integrations/${aws_apigatewayv2_integration.get_attempt_questions.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_get_attempt_questions" {
  statement_id  = "AllowApiGatewayGetAttemptQuestions"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.get_attempt_questions.function_name
  principal     = "apigateway.amazonaws.com"

  source_arn = "${aws_apigatewayv2_api.main.execution_arn}/*/GET/attempts/*/questions"
}

# ============================================================
# GET /users/me/statistics
# ============================================================

resource "aws_apigatewayv2_integration" "get_user_statistics" {
  api_id = aws_apigatewayv2_api.main.id

  integration_type   = "AWS_PROXY"
  integration_uri    = aws_lambda_function.get_user_statistics.invoke_arn
  integration_method = "POST"

  payload_format_version = "2.0"
  timeout_milliseconds   = 30000
}

resource "aws_apigatewayv2_route" "get_user_statistics" {
  api_id = aws_apigatewayv2_api.main.id

  route_key = "GET /users/me/statistics"
  target    = "integrations/${aws_apigatewayv2_integration.get_user_statistics.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.cognito.id
}

resource "aws_lambda_permission" "api_gateway_get_user_statistics" {
  statement_id  = "AllowApiGatewayGetUserStatistics"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.get_user_statistics.function_name
  principal     = "apigateway.amazonaws.com"

  source_arn = "${aws_apigatewayv2_api.main.execution_arn}/*/GET/users/me/statistics"
}
