#!/usr/bin/env node
// The AWS roles that .github/workflows/build-pipeline.yml uses, one per job, each allowed only what its job does.
// Deployed by hand (npm run deploy-roles), never by the pipeline, so the pipeline can't widen its own access.
import { App, Duration, Stack } from 'aws-cdk-lib';
import { OpenIdConnectPrincipal, OpenIdConnectProvider, PolicyStatement, Role } from 'aws-cdk-lib/aws-iam';

const ACCOUNT = '365562660444';
const REGION = 'us-east-1';
const GITHUB = 'token.actions.githubusercontent.com';
// GitHub adds the ids so that nobody can take over the name after a rename.
const REPO = 'repo:ruchira088@5546272/charlie-the-wonderer@1513814362';

const stack = new Stack(new App(), 'CharlieGitHubRoles', { env: { account: ACCOUNT, region: REGION } });
const provider = OpenIdConnectProvider.fromOpenIdConnectProviderArn(
  stack,
  'GitHub',
  `arn:aws:iam::${ACCOUNT}:oidc-provider/${GITHUB}`,
);

function role(name: string, subject: string, actions: string[], resources: string[]) {
  new Role(stack, name, {
    roleName: name,
    maxSessionDuration: Duration.hours(1),
    assumedBy: new OpenIdConnectPrincipal(provider, {
      StringEquals: { [`${GITHUB}:aud`]: 'sts.amazonaws.com' },
      StringLike: { [`${GITHUB}:sub`]: `${REPO}:${subject}` },
    }),
  }).addToPolicy(new PolicyStatement({ actions, resources }));
}

role(
  'charlie-github-upload',
  'ref:refs/heads/main',
  ['s3:PutObject', 's3:AbortMultipartUpload'],
  ['arn:aws:s3:::charlie-bundles.ruchij.com/*'],
);

// cdk deploy does its work through the roles that cdk bootstrap made.
role(
  'charlie-github-deploy',
  'environment:Production',
  ['sts:AssumeRole'],
  ['deploy', 'file-publishing'].map(r => `arn:aws:iam::${ACCOUNT}:role/cdk-hnb659fds-${r}-role-${ACCOUNT}-${REGION}`),
);

// Every branch sends notifications, so any run in this repository may use this one.
role(
  'charlie-github-notify',
  '*',
  ['ssm:GetParameter'],
  ['slack/bot-token', 'slack-github-action/read'].map(
    p => `arn:aws:ssm:ap-southeast-2:${ACCOUNT}:parameter/github/${p}`,
  ),
);
