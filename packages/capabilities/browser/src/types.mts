export enum SignalType {
  DETECT = 'browser.detect',
  DETECTED = 'browser.detected',
  CHECK_SUITABILITY = 'browser.check-suitability',
  SUITABILITY = 'browser.suitability',
  ONLINE = 'browser.online',
  OFFLINE = 'browser.offline',
}

export enum DataType {
  DETECT_PAYLOAD = 'browser.detect.payload',
  CHECK_SUITABILITY_PAYLOAD = 'browser.check-suitability.payload',
  CONTEXT = 'browser.context',
  SUITABILITY_RESULT = 'browser.suitability.result',
  CONNECTIVITY = 'browser.connectivity',
}
