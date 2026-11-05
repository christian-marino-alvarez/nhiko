export interface OrtEnv {
  allowLocalModels: boolean;
  wasm: {
    numThreads: number;
    simd?: boolean;
    proxy?: boolean;
    wasmPaths?: string | Record<string, string>;
  };
}

export declare const env: OrtEnv;

export declare class Tensor {
  readonly data: Float32Array | BigInt64Array | Int32Array;
  readonly dims: readonly number[];
  readonly type: string;
  constructor(
    type: 'float32' | 'int64' | 'int32',
    data: Float32Array | BigInt64Array | number[] | bigint[],
    dims: readonly number[],
  );
}

export declare class InferenceSession {
  static create(
    buffer: ArrayBuffer | Uint8Array,
    options?: Record<string, unknown>,
  ): Promise<InferenceSession>;
  run(
    feeds: Record<string, Tensor>,
  ): Promise<Record<string, { data: Float32Array }>>;
}

