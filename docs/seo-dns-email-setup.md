# NammaBhoomi — DNS & Email Configuration Guide

**Date:** 11 December 2026  
**Domain:** `nammabhoomi.in`  
**Purpose:** Document required DNS records for email deliverability, domain canonicalisation, and security.

---

## 1. Current DNS State (Audit Findings)

| Record Type | Status | Notes |
|---|---|---|
| **A/AAAA (root)** | ✅ Configured | Points to hosting (Vercel/Netlify/Cloudflare) |
| **CNAME (www)** | ✅ Configured | Points to root or hosting |
| **HTTPS Redirect (www→non-www)** | ⚠️ Next.js only | Needs hosting/CDN enforcement |
| **SPF (TXT)** | ❌ Not detected | **Required** — see Section 2 |
| **DKIM (TXT)** | ❌ Not configured | **Required** — see Section 3 |
| **DMARC (TXT)** | ❌ Not configured | **Required** — see Section 4 |
| **MX** | ⚠️ Unknown | Must match email provider |
| **CAA** | ⚠️ Recommended | Certificate Authority Authorization |

---

## 2. SPF Record (Sender Policy Framework)

### 2.1 Requirement
Single TXT record at root (`nammabhoomi.in`) authorizing all outbound email senders.

### 2.2 Template (Customize per Provider)
```
Type: TXT
Host: @ (or nammabhoomi.in)
Value: v=spf1 include:_spf.google.com include:sendgrid.net include:amazonses.com ~all
TTL: 3600
```

### 2.3 Common Provider Includes
| Provider | Include Mechanism |
|---|---|
| Google Workspace | `include:_spf.google.com` |
| Microsoft 365 | `include:spf.protection.outlook.com` |
| SendGrid | `include:sendgrid.net` |
| Mailgun | `include:mailgun.org` |
| Amazon SES | `include:amazonses.com` |
| Postmark | `include:spf.mtasv.net` |
| Resend | `include:_spf.resend.com` |
| Brevo (Sendinblue) | `include:spf.sendinblue.com` |
| Zoho | `include:zoho.com` |

### 2.4 NammaBhoomi Specifics
- **Business email:** `hello@nammabhoomi.in` (from `BUSINESS_EMAIL` env var)
- **Support email:** To be configured (from `SUPPORT_EMAIL` env var)
- **Transactional emails:** Property enquiries, agency registration, password resets, notifications

**Action Required:** Identify actual email provider(s) and construct single SPF record with all `include:` mechanisms. **Never publish multiple SPF records.**

### 2.5 Validation
```bash
# Check SPF
dig TXT nammabhoomi.in +short
# Should return: "v=spf1 include:... ~all"

# Test with online tool
# https://mxtoolbox.com/spf.aspx
```

---

## 3. DKIM (DomainKeys Identified Mail)

### 3.1 Requirement
Cryptographic signature on outbound emails. Configured per email provider.

### 3.2 Typical Setup
| Provider | DKIM Records |
|---|---|
| Google Workspace | 2 CNAME records (provided in Admin Console) |
| SendGrid | 2 CNAME records (provided in Sender Authentication) |
| Amazon SES | 3 CNAME records (provided in SES Console) |
| Microsoft 365 | 2 CNAME records (provided in Exchange Admin) |
| Resend | 1 CNAME record (provided in dashboard) |

### 3.3 Record Format (Example)
```
Type: CNAME
Host: google._domainkey.nammabhoomi.in
Value: google._domainkey.nammabhoomi.in.googledkim.com
TTL: 3600
```

### 3.4 Alignment
- **DKIM domain** must match `From:` header domain (`nammabhoomi.in`)
- **Selector** varies by provider (e.g., `google`, `s1`, `s2`, `k1`)
- **Rotation:** Providers handle key rotation; CNAME delegation allows seamless updates

---

## 4. DMARC (Domain-based Message Authentication, Reporting, Conformance)

### 4.1 Requirement
Policy for handling emails that fail SPF/DKIM. Start with monitoring, enforce gradually.

### 4.2 Recommended Phased Rollout

#### Phase 1: Monitor Only (Week 1-2)
```
Type: TXT
Host: _dmarc.nammabhoomi.in
Value: v=DMARC1; p=none; rua=mailto:dmarc-reports@nammabhoomi.in; ruf=mailto:dmarc-forensic@nammabhoomi.in; fo=1; adkim=r; aspf=r; pct=100
TTL: 3600
```

#### Phase 2: Quarantine (Week 3-4)
```
Value: v=DMARC1; p=quarantine; rua=mailto:dmarc-reports@nammabhoomi.in; ruf=mailto:dmarc-forensic@nammabhoomi.in; fo=1; adkim=r; aspf=r; pct=50
```

#### Phase 3: Reject (Week 5+)
```
Value: v=DMARC1; p=reject; rua=mailto:dmarc-reports@nammabhoomi.in; ruf=mailto=dmarc-forensic@nammabhoomi.in; fo=1; adkim=s; aspf=s; pct=100
```

### 4.3 Tag Explanations
| Tag | Value | Meaning |
|---|---|---|
| `v` | DMARC1 | Version |
| `p` | none/quarantine/reject | Policy for failing emails |
| `rua` | mailto:... | Aggregate reports (daily XML) |
| `ruf` | mailto:... | Forensic reports (per failure) |
| `fo` | 1 | Generate forensic if any check fails |
| `adkim` | r/s | DKIM alignment: relaxed/strict |
| `aspf` | r/s | SPF alignment: relaxed/strict |
| `pct` | 0-100 | Percentage of mail to apply policy |

### 4.4 Report Processing
- Use a DMARC report analyzer (Valimail, dmarcian, Postmark DMARC, or self-hosted)
- Monitor for unauthorized senders, SPF/DKIM failures
- Investigate before moving to `p=reject`

---

## 5. Domain Canonicalisation (www ↔ non-www)

### 5.1 Current Implementation
**Next.js (`next.config.ts`):**
```typescript
async redirects() {
  return [{
    source: "/:path*",
    has: [{ type: "host", value: "www.nammabhoomi.in" }],
    destination: "https://nammabhoomi.in/:path*",
    permanent: true, // 308
  }];
}
```

### 5.2 Required Hosting/CDN Configuration
**Vercel:** Automatic (Project Settings → Domains → Redirect www to non-www)  
**Cloudflare:** Rules → Redirect `www.nammabhoomi.in/*` → `https://nammabhoomi.in/$1` (301)  
**AWS CloudFront/ALB:** Listener rule for host `www.nammabhoomi.in` → redirect  
**Netlify:** Domain settings → Force HTTPS + www redirect  

### 5.3 HTTPS Enforcement
**Must be configured at hosting/CDN level** (not just Next.js):
- HSTS header: `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
- Automatic HTTP → HTTPS redirect (301)

### 5.4 Verification Checklist
```bash
# Test all 4 combinations
curl -I http://nammabhoomi.in/
curl -I https://nammabhoomi.in/
curl -I http://www.nammabhoomi.in/
curl -I https://www.nammabhoomi.in/

# All should ultimately resolve to:
# HTTP/2 200 (or 308) with Location: https://nammabhoomi.in/
# Single hop, preserve path and query params

# Test deep paths
curl -I https://www.nammabhoomi.in/properties/bengaluru
curl -I https://www.nammabhoomi.in/kaveri-homes/property/prop-123
```

---

## 6. Additional Security Records

### 6.1 CAA (Certificate Authority Authorization)
```
Type: CAA
Host: @
Value: 0 issue "letsencrypt.org"
TTL: 3600

Type: CAA
Host: @
Value: 0 issue "pki.goog"  # If using Google Cloud certs
TTL: 3600

Type: CAA
Host: @
Value: 0 iodef "mailto:security@nammabhoomi.in"
TTL: 3600
```

### 6.2 MTA-STS (Mail Transfer Agent Strict Transport Security)
**File:** `https://nammabhoomi.in/.well-known/mta-sts.txt`
```
version: STSv1
mode: enforce
mx: mail.nammabhoomi.in  # Or provider MX
max_age: 86400
```

**DNS:**
```
Type: TXT
Host: _mta-sts.nammabhoomi.in
Value: v=STSv1; id=20261211001
TTL: 3600
```

### 6.3 TLS-RPT (TLS Reporting)
```
Type: TXT
Host: _smtp._tls.nammabhoomi.in
Value: v=TLSRPTv1; rua=mailto:tls-reports@nammabhoomi.in
TTL: 3600
```

---

## 7. Email Provider Identification

### 7.1 Current Configuration (from codebase)
```typescript
// lib/site-config.ts
export const BUSINESS_EMAIL =
  process.env.NEXT_PUBLIC_BUSINESS_EMAIL?.trim() || "hello@nammabhoomi.in";
```

### 7.2 Action Required
**Determine actual email provider by checking:**
1. **MX records** — `dig MX nammabhoomi.in +short`
2. **Email headers** — Send test email, check `Received:` headers
3. **Environment/Secrets** — Check `NEXT_PUBLIC_BUSINESS_EMAIL` provider
4. **Team knowledge** — Ask DevOps/admin

### 7.3 Common Scenarios
| Scenario | Provider | SPF Include | DKIM Setup |
|---|---|---|---|
| Google Workspace | Google | `_spf.google.com` | Admin Console → Apps → Google Workspace → Gmail → Authenticate email |
| SendGrid | Twilio SendGrid | `sendgrid.net` | Settings → Sender Authentication → Domain Authentication |
| AWS SES | Amazon | `amazonses.com` | SES Console → Verified Identities → DKIM |
| Resend | Resend | `_spf.resend.com` | Dashboard → Domains → Add Domain |
| Self-hosted Postfix | Custom | `ip4:X.X.X.X` | OpenDKIM + DNS TXT |

---

## 8. Environment Variables for Email

### 8.1 Current (Application)
```bash
# .env.local / Vercel / hosting
NEXT_PUBLIC_BUSINESS_EMAIL=hello@nammabhoomi.in
NEXT_PUBLIC_SUPPORT_EMAIL=support@nammabhoomi.in
NEXT_PUBLIC_SUPPORT_PHONE="+91 XXXXX XXXXX"
NEXT_PUBLIC_OFFICE_ADDRESS="[Real address if any]"
NEXT_PUBLIC_SUPPORT_HOURS="Mon-Fri 9am-6pm IST"
```

### 8.2 Email Service Credentials (Server-side only)
```bash
# Never expose in NEXT_PUBLIC_*
# Email provider API keys
SENDGRID_API_KEY=sg.xxx
RESEND_API_KEY=re_xxx
AWS_SES_ACCESS_KEY_ID=xxx
AWS_SES_SECRET_ACCESS_KEY=xxx
GOOGLE_WORKSPACE_SERVICE_ACCOUNT=xxx
```

---

## 9. Testing & Validation Checklist

### 9.1 Pre-Deployment
- [ ] SPF record published and valid (mxtoolbox.com)
- [ ] DKIM records published and verified (provider dashboard)
- [ ] DMARC `p=none` published, reports arriving
- [ ] MX records point to correct provider
- [ ] www → non-www redirect works at hosting level
- [ ] HTTP → HTTPS redirect works at hosting level
- [ ] HSTS header present
- [ ] CAA records configured

### 9.2 Post-Deployment (Week 1)
- [ ] Send test emails to Gmail, Outlook, Yahoo, ProtonMail
- [ ] Check spam folder placement
- [ ] Verify DKIM/SPF pass in email headers (`Authentication-Results:`)
- [ ] Review DMARC aggregate reports for failures
- [ ] Monitor email deliverability metrics (bounce, complaint rates)

### 9.3 Ongoing
- [ ] Weekly DMARC report review
- [ ] Monthly SPF/DKIM alignment check
- [ ] Quarterly DMARC policy escalation (none → quarantine → reject)
- [ ] Annual DNS security audit

---

## 10. Troubleshooting Common Issues

| Symptom | Likely Cause | Fix |
|---|---|---|
| Emails to Gmail go to spam | Missing/invalid SPF, DKIM, DMARC | Complete all three; warm up IP |
| "SPF PermError: too many lookups" | >10 DNS lookups in SPF chain | Flatten includes, use `ip4:`/`ip6:` where possible |
| DKIM fail | Selector mismatch, key rotation | Verify CNAME targets; check provider dashboard |
| DMARC fail but SPF/DKIM pass | Alignment issue (From: domain vs. DKIM/SPF domain) | Ensure `From:` = `nammabhoomi.in`; use relaxed alignment initially |
| Multiple SPF records | Accidental duplicate TXT at root | Consolidate into single `v=spf1 ...` record |
| www redirect loop | Conflicting redirects (Next.js + hosting) | Use only hosting/CDN for www→non-www; remove Next.js redirect or vice versa |

---

## 11. References

- [Google Workspace SPF/DKIM/DMARC Setup](https://support.google.com/a/answer/174124)
- [SendGrid Domain Authentication](https://docs.sendgrid.com/ui/account-and-settings/domain-authentication)
- [AWS SES DKIM Setup](https://docs.aws.amazon.com/ses/latest/dg/easy-dkim.html)
- [DMARC.org Deployment Guide](https://dmarc.org/deployment-guide/)
- [MXToolbox DNS Diagnostics](https://mxtoolbox.com/)
- [Security Headers Scanner](https://securityheaders.com/)