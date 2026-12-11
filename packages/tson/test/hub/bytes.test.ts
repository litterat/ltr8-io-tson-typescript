import { BYTES_FORMATS, judgeBytes } from './bytes.judge.js';
import { describeHubSuite } from './suite.js';

describeHubSuite('ltr8-bytes', BYTES_FORMATS, judgeBytes);
