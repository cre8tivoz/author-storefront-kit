# Security policy

## Reporting a vulnerability

Please do not open a public issue for a security problem. Report it privately through GitHub:

1. Open the **Security** tab of this repository.
2. Choose **Report a vulnerability** to start a private advisory.

That channel is visible to the maintainers only. Include what you found, the steps to reproduce it, and
the impact you think it has. If you cannot use GitHub advisories and the site's contact page lists a
mailbox monitored by the maintainer, email that mailbox and mark the message **security**. If you adopt
this template, replace the placeholder contact address with a monitored maintainer mailbox before
publishing.

We aim to acknowledge a report within three business days and to agree a disclosure timeline with you.
Please give us a reasonable window to ship a fix before publishing details.

## Scope

This template handles payments, ordered personal data, and token-gated downloads. Reports are especially
welcome for:

- checkout and order fulfilment logic, including anything that grants entitlements without a confirmed
  payment
- the gated download route, download tokens, and their expiry or download limits
- magic-link sign-in, session handling, and privilege boundaries between readers and the studio
- origin checks, rate limiting, and abuse controls on the public form endpoints
- secrets or environment values exposed to the browser or committed to the repository

## Not in scope

- Findings that only apply to a fork's own infrastructure, hosting configuration, or third-party account.
- Social engineering, spam, or volumetric denial of service against a deployment.
- Reports about the demo content itself. The demo author, titles, and reviews are fictional by design, and
  the demo deployment is not intended to take live payments or send live email.

## Supported versions

Fixes land on `main`. There are no long-lived release branches; if you run an older clone, merge or rebase
onto `main` to pick up a security fix.
