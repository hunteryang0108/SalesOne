把 TLS 憑證放這裡（兩個檔名固定）：

    fullchain.pem   憑證（含中繼憑證）
    privkey.pem     私鑰

## 用 Cloudflare Origin CA（有掛 CF Proxy 時建議）

Cloudflare 儀表板 → SSL/TLS → Origin Server → Create Certificate：

- Hostnames 填 `salesone.hytms.dev`（要涵蓋子網域就再加 `*.hytms.dev`）
- Key format 選 **PEM**
- 產出的 **Origin Certificate** 存成 `fullchain.pem`，**Private Key** 存成 `privkey.pem`
- 私鑰只會顯示一次，離開頁面就看不到了

Origin CA 憑證**不是公開受信任的憑證**，只有 Cloudflare 認得它。所以：

- Cloudflare 的 SSL/TLS 加密模式必須設成 **Full (strict)**
- DNS 記錄必須是 **Proxied（橘色雲）**。改成 DNS only 的話瀏覽器會跳憑證錯誤

## 用 Let's Encrypt（沒有 CF Proxy 時）

    sudo certbot certonly --standalone -d salesone.hytms.dev
    sudo cp /etc/letsencrypt/live/salesone.hytms.dev/{fullchain,privkey}.pem nginx/certs/
    sudo chown $USER nginx/certs/*.pem

換發憑證後複製新的檔案，然後 `docker compose exec nginx nginx -s reload`。
Origin CA 憑證可以簽 15 年，通常不用管。
