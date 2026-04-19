#!/bin/bash
export PATH="/opt/homebrew/bin:/Users/moe/.bun/bin:$PATH"
export CLOUDFLARE_EMAIL="iamkingori@gmail.com"
export CLOUDFLARE_API_KEY="013dac06d0e4f28ee42433f39a048fb95fe75"
export CLOUDFLARE_ACCOUNT_ID="c61fd30bce61d2d26de34db53b001e3d"

echo "Building UI..."
bun run build

echo "Publishing Edge Secrets (Workers)..."
echo "iamkingori@gmail.com:ATATT3xFfGF0FZWQl0zO3polwBdCTWtI1dp-0W6NkLr4CSSZZ9WFcYucK2Z6_C6IxHdjGQCXbu9WxHEaHQUkn6hUPIl8LjyiLHSr2m_zrNgmwB_ZFG8ZIaE_s9DNoehQfbGGzE69z_ej7qQjdF_avHQYpe8TwX-KWVLEGZGCEq7fIfcvaEdKTRg=EBE0E233" | npx wrangler secret put JIRA_API_TOKEN
echo "oil.moecapital.com" | npx wrangler secret put JIRA_DOMAIN
echo "AIzaSyBVUoTDR-wN2Zy3EfbMQMEDTxt0iqN53wo" | npx wrangler secret put GEMINI_API_KEY

echo "Deploying Cloudflare Worker..."
npx wrangler deploy
