export interface PiperPhonemizeInstance {
  callMain(args: string[]): void;
}

export interface PiperPhonemizeModuleOptions {
  print?: (output: string) => void;
  printErr?: (error: string) => void;
  locateFile?: (url: string, scriptDirectory: string) => string;
  wasmBinary?: ArrayBuffer;
  getPreloadedPackage?: (remotePackageName?: string, remotePackageSize?: number) => ArrayBuffer;
}

export function createPiperPhonemize(
  options?: PiperPhonemizeModuleOptions,
): Promise<PiperPhonemizeInstance>;

