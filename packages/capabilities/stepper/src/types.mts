export type StepState = 'pending' | 'active' | 'loading' | 'completed';

export interface StepDefinition {
  id: string;
  label: string;
  index: number;
  state?: StepState;
  icon?: string;
}

export interface StepperBody {
  containerId?: string;
  activeStep?: number;
  steps?: StepDefinition[];
  isMounted?: boolean;
  lastError?: string;
}

export interface RenderPayload {
  containerId: string;
  afterElementId?: string;
  activeStep?: number;
  allCompleted?: boolean;
  steps?: StepDefinition[];
}

export interface UpdatePayload {
  activeStep?: number;
  allCompleted?: boolean;
  stepId?: string;
  state?: StepState;
  steps?: StepDefinition[];
}

export interface RemovePayload {
  containerId?: string;
}

export interface RenderedResult {
  containerId: string;
  activeStep: number;
}

export interface UpdatedResult {
  activeStep: number;
  steps: StepDefinition[];
}

export interface RemovedResult {
  containerId: string;
}

export interface ErrorPayload {
  message: string;
}

