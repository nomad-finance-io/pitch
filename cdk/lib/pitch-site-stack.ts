import { Construct } from 'constructs';
import {
  Stack,
  StackProps,
  RemovalPolicy,
  Duration,
  CfnOutput,
  aws_s3 as s3,
  aws_s3_deployment as s3deploy,
  aws_cloudfront as cloudfront,
  aws_cloudfront_origins as origins,
  aws_certificatemanager as acm,
  aws_route53 as route53,
  aws_route53_targets as targets,
} from 'aws-cdk-lib';

export interface PitchSiteStackProps extends StackProps {
  /** Apex domain that owns the existing Route53 hosted zone, e.g. "nomadfinance.io". */
  readonly domainName: string;
  /** Subdomain to host the site under, e.g. "pitch" → pitch.nomadfinance.io. */
  readonly siteSubdomain: string;
  /** Existing public hosted zone ID for `domainName`. */
  readonly hostedZoneId: string;
  /** Absolute path to the local directory whose contents are uploaded to S3. */
  readonly siteContentPath: string;
}

export class PitchSiteStack extends Stack {
  constructor(scope: Construct, id: string, props: PitchSiteStackProps) {
    super(scope, id, props);

    if (this.region !== 'us-east-1') {
      throw new Error(
        `PitchSiteStack must be deployed to us-east-1 (CloudFront ACM cert requirement). Got: ${this.region}`,
      );
    }

    const fqdn = `${props.siteSubdomain}.${props.domainName}`;

    const hostedZone = route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', {
      hostedZoneId: props.hostedZoneId,
      zoneName: props.domainName,
    });

    const siteBucket = new s3.Bucket(this, 'SiteBucket', {
      bucketName: `${props.siteSubdomain}-${props.domainName.replace(/\./g, '-')}-site`,
      publicReadAccess: false,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: false,
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const certificate = new acm.Certificate(this, 'SiteCertificate', {
      domainName: fqdn,
      validation: acm.CertificateValidation.fromDns(hostedZone),
    });

    const distribution = new cloudfront.Distribution(this, 'SiteDistribution', {
      comment: `pitch site for ${fqdn}`,
      defaultRootObject: 'index.html',
      domainNames: [fqdn],
      certificate,
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
        cachedMethods: cloudfront.CachedMethods.CACHE_GET_HEAD,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
      },
      errorResponses: [
        {
          httpStatus: 403,
          responseHttpStatus: 404,
          responsePagePath: '/index.html',
          ttl: Duration.minutes(5),
        },
        {
          httpStatus: 404,
          responseHttpStatus: 404,
          responsePagePath: '/index.html',
          ttl: Duration.minutes(5),
        },
      ],
    });

    new s3deploy.BucketDeployment(this, 'DeploySite', {
      sources: [
        s3deploy.Source.asset(props.siteContentPath, {
          exclude: [
            'cdk',
            'cdk/**',
            'cdk.out',
            'node_modules',
            'node_modules/**',
            '.git',
            '.git/**',
            '.DS_Store',
            '*.log',
          ],
        }),
      ],
      destinationBucket: siteBucket,
      distribution,
      distributionPaths: ['/*'],
      prune: true,
      cacheControl: [
        s3deploy.CacheControl.setPublic(),
        s3deploy.CacheControl.maxAge(Duration.minutes(5)),
        s3deploy.CacheControl.sMaxAge(Duration.hours(1)),
      ],
    });

    new route53.ARecord(this, 'SiteAliasIpv4', {
      recordName: fqdn,
      zone: hostedZone,
      target: route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution)),
    });

    new route53.AaaaRecord(this, 'SiteAliasIpv6', {
      recordName: fqdn,
      zone: hostedZone,
      target: route53.RecordTarget.fromAlias(new targets.CloudFrontTarget(distribution)),
    });

    new CfnOutput(this, 'SiteUrl', { value: `https://${fqdn}` });
    new CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
    new CfnOutput(this, 'DistributionDomainName', { value: distribution.distributionDomainName });
    new CfnOutput(this, 'BucketName', { value: siteBucket.bucketName });
  }
}
