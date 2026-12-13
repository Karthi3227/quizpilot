import { createLogger } from '../utils/logger';

const log = createLogger('background');

chrome.runtime.onInstalled.addListener(({ reason }) => {
  log.info('installed', reason);
});
