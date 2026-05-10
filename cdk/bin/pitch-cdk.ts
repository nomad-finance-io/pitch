#!/usr/bin/env node
import * as path from 'path';
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { PitchSiteStack } from '../lib/pitch-site-stack';

const app = new cdk.App();

new PitchSiteStack(app, 'PitchSiteStack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT ?? '139713842846',
    region: process.env.CDK_DEFAULT_REGION ?? 'us-east-1',
  },
  domainName: 'nomadfinance.io',
  siteSubdomain: 'pitch',
  hostedZoneId: 'Z091724633RFYDHQ5WNFL',
  siteContentPath: path.resolve(__dirname, '..', '..'),
  description: 'Static hosting for pitch.nomadfinance.io (S3 + CloudFront + ACM + Route53)',
});
