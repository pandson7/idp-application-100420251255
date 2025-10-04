#!/usr/bin/env node
import 'source-map-support/register';
import * as cdk from 'aws-cdk-lib';
import { IdpApplication100420251255Stack } from '../lib/idp-application-100420251255-stack';

const app = new cdk.App();
new IdpApplication100420251255Stack(app, 'IdpApplication100420251255Stack', {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION,
  },
});