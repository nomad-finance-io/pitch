# pitch.nomadfinance.io — CDK

Static site deploy for `pitch.nomadfinance.io`.

## What it provisions

- Private S3 bucket (origin)
- CloudFront distribution with custom domain + HTTP/2 + HTTP/3
- ACM certificate (DNS-validated against the existing `nomadfinance.io` hosted zone)
- Route53 A + AAAA alias records → CloudFront
- `BucketDeployment` of `pitch/index.html` (excludes `cdk/`, `node_modules/`, `cdk.out`, etc.)
- Cache invalidation on every deploy

The stack pins itself to `us-east-1` (required for the CloudFront ACM cert).

## One-time setup

```bash
cd /Users/angadsingh/frontier/pitch/cdk
npm install

# Bootstrap CDK in this account/region (only once per account+region)
AWS_PROFILE=unnatural-selection npx cdk bootstrap aws://139713842846/us-east-1
```

## Deploy

```bash
cd /Users/angadsingh/frontier/pitch/cdk
AWS_PROFILE=unnatural-selection npx cdk deploy
```

First deploy takes ~10–20 minutes (CloudFront propagation + ACM DNS validation).
Subsequent deploys are fast and only invalidate `/*`.

## Diff / synth

```bash
AWS_PROFILE=unnatural-selection npx cdk diff
AWS_PROFILE=unnatural-selection npx cdk synth
```

## Tear down

```bash
AWS_PROFILE=unnatural-selection npx cdk destroy
```

The bucket is configured with `autoDeleteObjects: true` and `RemovalPolicy.DESTROY`, so
`destroy` will fully clean up. The Route53 hosted zone itself is **not** touched.

## Updating the site

Edit `pitch/index.html`, then re-run `cdk deploy`. The `BucketDeployment` syncs the new
content and triggers a CloudFront invalidation automatically.

## Config reference

| Setting        | Value                                |
|----------------|--------------------------------------|
| Account        | `139713842846`                       |
| Region         | `us-east-1`                          |
| Hosted zone    | `Z091724633RFYDHQ5WNFL`              |
| Apex domain    | `nomadfinance.io`                    |
| Site FQDN      | `pitch.nomadfinance.io`              |
| Content source | `pitch/` (parent of `cdk/`)          |
