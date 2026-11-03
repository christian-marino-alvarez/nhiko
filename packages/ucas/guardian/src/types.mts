export type {
  AuditDispositionPayload,
  AuditResult,
  Body,
  ErrorReportPayload,
  ErrorResolution,
  OptimizedPayload,
  RecoveredPayload,
} from './schema.mts';

export enum SignalType {
  AUDIT_DISPOSITION = 'guardian.audit-disposition',
  HANDLE_ERROR = 'guardian.handle-error',
  OPTIMIZED = 'guardian.optimized',
  RECOVERED = 'guardian.recovered',
}

export enum DataType {
  BODY = 'Body',
  AUDIT_DISPOSITION_PAYLOAD = 'AuditDispositionPayload',
  OPTIMIZED_PAYLOAD = 'OptimizedPayload',
  ERROR_REPORT_PAYLOAD = 'ErrorReportPayload',
  RECOVERED_PAYLOAD = 'RecoveredPayload',
}

