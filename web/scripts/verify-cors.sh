#!/bin/bash
# CORS verification script
ORIGIN="http://app.okroot.localhost:5175"
BACKEND="https://app.okroot.co"

echo "Testing preflight OPTIONS to $BACKEND/api/auth/login/"
echo "From origin: $ORIGIN"
echo ""

curl -i -X OPTIONS "$BACKEND/api/auth/login/" \
  -H "Origin: $ORIGIN" \
  -H "Access-Control-Request-Method: POST"

echo ""
echo "---"
echo "Expected headers:"
echo "  Access-Control-Allow-Origin: $ORIGIN"
echo "  Access-Control-Allow-Methods: POST, OPTIONS"
echo ""
echo "If missing → CORS not configured on backend."
