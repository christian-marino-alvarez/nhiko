export interface PiperPhonemizeInstance {
  callMain(args: string[]): void;
}

export interface PiperPhonemizeModuleOptions {
  print?: (output: string) => void;
  printErr?: (error: string) => void;
  locateFile?: (url: string, scriptDirectory: string) => string;
  wasmBinary?: ArrayBuffer;
}

export function createPiperPhonemize(
  options?: PiperPhonemizeModuleOptions,
): Promise<PiperPhonemizeInstance>;

