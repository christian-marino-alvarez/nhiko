export interface PiperPhonemizeInstance {
  callMain(args: string[]): void;
}

export interface PiperPhonemizeModuleOptions {
  getPreloadedPackage?: (
    remotePackageName?: string,
    remotePackageSize?: number,
  ) => ArrayBuffer | null;
  print?: (output: string) => void;
  printErr?: (error: string) => void;
  locateFile?: (url: string, scriptDirectory: string) => string;
  wasmBinary?: ArrayBuffer;
}

export function createPiperPhonemize(
  options?: PiperPhonemizeModuleOptions,
): Promise<PiperPhonemizeInstance>;

