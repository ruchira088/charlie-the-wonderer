#!/usr/bin/env node
// Puts the game on charlie.ruchij.com. The pipeline runs this without AWS access: the one thing it would look up, the
// hosted zone, is remembered in cdk.context.json.
import { execFileSync } from 'node:child_process';
import { App, Size } from 'aws-cdk-lib';
import { CfnFunction } from 'aws-cdk-lib/aws-lambda';
import { ReactSpaStack } from 'react-app-cdk-deploy';

const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

// The library's deployReactSpa() keeps its stack to itself, and this one needs a change (below), so build it directly.
const stack = new ReactSpaStack(
  new App(),
  'CharlieFrontEndStack',
  'charlie.ruchij.com',
  // playbooks/s3-upload.yml puts it there
  { bucketName: 'charlie-bundles.ruchij.com', zipObjectKey: `${commit}/client.zip` },
  {
    env: { account: '365562660444', region: 'us-east-1' },
    retainContent: true,
    terminationProtection: true,
  },
);

// The function that unpacks the zip into the site's bucket gets 512 MB of disk by default. The zip and its contents
// need about 770 MB together.
const unpackers = stack.node
  .findAll()
  .filter((c): c is CfnFunction => c instanceof CfnFunction && c.node.path.includes('CDKBucketDeployment'));
if (!unpackers.length) throw new Error('No bucket deployment function found: did aws-cdk-lib rename it?');
for (const unpacker of unpackers) unpacker.ephemeralStorage = { size: Size.gibibytes(2).toMebibytes() };
